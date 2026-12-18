import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  isAdminEmail,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  Building,
  clampNumber,
  clampString,
  computeDominantCondition,
  Equipment,
  Extracurricular,
  Proposal,
  School,
  Student,
  UserProfile,
} from '../types/education';

function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

// =============================================================================
// ADMIN & USER PROFILE
// =============================================================================

export async function checkIsAdminUser(uid: string, email: string | null): Promise<boolean> {
  if (isAdminEmail(email)) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(
  uid: string,
  displayName: string | null,
  email: string | null,
  isAdmin: boolean
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      return {
        ...existing,
        role: isAdmin ? 'admin' : existing.role,
      };
    }
    const safeName = clampString(displayName || email?.split('@')[0] || 'Operator Sekolah', 120);
    const safeEmail = clampString(email || 'operator@sultra.go.id', 200);
    const payload = {
      uid,
      displayName: safeName,
      email: safeEmail,
      role: isAdmin ? 'admin' : 'operator',
      activeSchoolId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      uid,
      displayName: safeName,
      email: safeEmail,
      role: isAdmin ? 'admin' : 'operator',
      activeSchoolId: '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateActiveSchoolId(uid: string, activeSchoolId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeSchoolId: clampString(activeSchoolId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// =============================================================================
// TAB 1: SCHOOLS (IDENTITAS SEKOLAH)
// =============================================================================

export async function listSchools(uid: string, isAdmin: boolean): Promise<School[]> {
  const path = 'schools';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(1000))
      : query(collection(db, path), where('ownerId', '==', uid), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<School, 'id'>) }))
      .sort((a, b) => a.namaSekolah.localeCompare(b.namaSekolah, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export type SchoolFormInput = Omit<School, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export interface NpsnRegistryEntry {
  npsn: string;
  schoolId: string;
  ownerId: string;
  namaSekolah: string;
  kabupatenKota: string;
}

export function normalizeDuplicateKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function checkNpsnRegistry(npsn: string): Promise<NpsnRegistryEntry | null> {
  const cleanNpsn = clampString(npsn.replace(/\D/g, ''), 12);
  if (!/^[0-9]{8,12}$/.test(cleanNpsn)) return null;
  try {
    const snap = await getDoc(doc(db, 'npsnIndex', cleanNpsn));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      npsn: String(data.npsn || cleanNpsn),
      schoolId: String(data.schoolId || ''),
      ownerId: String(data.ownerId || ''),
      namaSekolah: String(data.namaSekolah || ''),
      kabupatenKota: String(data.kabupatenKota || ''),
    };
  } catch {
    return null;
  }
}

export async function createSchool(
  uid: string,
  input: SchoolFormInput,
  existingSchools: School[] = []
): Promise<School> {
  const id = generateDocId('sch');
  const path = `schools/${id}`;
  const cleanNpsn = clampString(input.npsn.replace(/\D/g, ''), 12);
  const cleanName = clampString(input.namaSekolah, 160);
  const cleanKab = clampString(input.kabupatenKota, 80);

  // 1. Cek duplikasi di daftar sekolah yang sudah dimuat (NPSN atau Nama + Kab/Kota)
  const dupByNpsn = existingSchools.find((s) => s.npsn.replace(/\D/g, '') === cleanNpsn);
  if (dupByNpsn) {
    throw new Error(
      `Sekolah dengan NPSN ${cleanNpsn} (${dupByNpsn.namaSekolah}) sudah terdaftar. Pilih sekolah tersebut dari daftar agar tidak terjadi dobel input.`
    );
  }
  const normalizedTargetName = normalizeDuplicateKey(cleanName);
  const normalizedTargetKab = normalizeDuplicateKey(cleanKab);
  const dupByName = existingSchools.find(
    (s) =>
      normalizeDuplicateKey(s.namaSekolah) === normalizedTargetName &&
      normalizeDuplicateKey(s.kabupatenKota) === normalizedTargetKab
  );
  if (dupByName) {
    throw new Error(
      `Sekolah "${dupByName.namaSekolah}" di ${dupByName.kabupatenKota} (NPSN ${dupByName.npsn}) sudah terdaftar. Tidak dapat mendaftarkan sekolah yang sama dua kali.`
    );
  }

  // 2. Cek indeks NPSN global lintas operator di Firestore
  const globalExisting = await checkNpsnRegistry(cleanNpsn);
  if (globalExisting) {
    throw new Error(
      `NPSN ${cleanNpsn} sudah terdaftar atas nama "${globalExisting.namaSekolah}" (${globalExisting.kabupatenKota}) oleh operator lain. Tidak dapat melakukan dobel input.`
    );
  }

  const now = serverTimestamp();
  const sanitized = {
    ownerId: uid,
    npsn: cleanNpsn,
    namaSekolah: cleanName,
    jenjang: input.jenjang,
    statusSekolah: input.statusSekolah,
    kabupatenKota: cleanKab,
    kecamatan: clampString(input.kecamatan, 80),
    alamat: clampString(input.alamat, 300),
    kodePos: clampString(input.kodePos, 10),
    namaKepalaSekolah: clampString(input.namaKepalaSekolah, 120),
    nipKepalaSekolah: clampString(input.nipKepalaSekolah, 30),
    teleponSekolah: clampString(input.teleponSekolah, 30),
    emailSekolah: clampString(input.emailSekolah, 150),
    namaOperator: clampString(input.namaOperator, 120),
    teleponOperator: clampString(input.teleponOperator, 30),
    akreditasi: input.akreditasi,
    kurikulum: input.kurikulum,
    sumberListrik: input.sumberListrik,
    dayaListrikVa: clampNumber(input.dayaListrikVa, 0, 1000000),
    aksesInternet: input.aksesInternet,
    kecepatanInternetMbps: clampNumber(input.kecepatanInternetMbps, 0, 10000),
    penyediaInternet: clampString(input.penyediaInternet, 80),
    sumberAir: input.sumberAir,
    luasTanahM2: clampNumber(input.luasTanahM2, 0, 5000000),
    statusTanah: clampString(input.statusTanah, 100),
    statusPendataan: input.statusPendataan === 'verified' ? 'draft' : input.statusPendataan,
    catatanVerifikasi: '',
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'schools', id), sanitized);
    batch.set(doc(db, 'npsnIndex', cleanNpsn), {
      npsn: cleanNpsn,
      schoolId: id,
      ownerId: uid,
      namaSekolah: cleanName,
      kabupatenKota: cleanKab,
      createdAt: now,
      updatedAt: now,
    });
    await batch.commit();
    const created = await getDoc(doc(db, 'schools', id));
    return { id, ...(created.data() as Omit<School, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSchool(
  schoolId: string,
  input: SchoolFormInput,
  isAdmin: boolean,
  existingSchools: School[] = [],
  previousNpsn?: string
): Promise<School> {
  const path = `schools/${schoolId}`;
  const cleanNpsn = clampString(input.npsn.replace(/\D/g, ''), 12);
  const cleanName = clampString(input.namaSekolah, 160);
  const cleanKab = clampString(input.kabupatenKota, 80);

  // 1. Cek duplikasi di daftar sekolah yang dimuat (kecuali sekolah ini sendiri)
  const dupByNpsn = existingSchools.find(
    (s) => s.id !== schoolId && s.npsn.replace(/\D/g, '') === cleanNpsn
  );
  if (dupByNpsn) {
    throw new Error(
      `NPSN ${cleanNpsn} sudah digunakan oleh sekolah lain (${dupByNpsn.namaSekolah}). Gunakan NPSN yang berbeda.`
    );
  }
  const normalizedTargetName = normalizeDuplicateKey(cleanName);
  const normalizedTargetKab = normalizeDuplicateKey(cleanKab);
  const dupByName = existingSchools.find(
    (s) =>
      s.id !== schoolId &&
      normalizeDuplicateKey(s.namaSekolah) === normalizedTargetName &&
      normalizeDuplicateKey(s.kabupatenKota) === normalizedTargetKab
  );
  if (dupByName) {
    throw new Error(
      `Sekolah "${dupByName.namaSekolah}" di ${dupByName.kabupatenKota} sudah terdaftar (NPSN ${dupByName.npsn}).`
    );
  }

  // 2. Cek indeks NPSN global lintas operator
  const globalExisting = await checkNpsnRegistry(cleanNpsn);
  if (globalExisting && globalExisting.schoolId !== schoolId) {
    throw new Error(
      `NPSN ${cleanNpsn} sudah terdaftar pada sekolah lain (${globalExisting.namaSekolah} - ${globalExisting.kabupatenKota}).`
    );
  }

  const basePatch: Record<string, unknown> = {
    npsn: cleanNpsn,
    namaSekolah: cleanName,
    jenjang: input.jenjang,
    statusSekolah: input.statusSekolah,
    kabupatenKota: cleanKab,
    kecamatan: clampString(input.kecamatan, 80),
    alamat: clampString(input.alamat, 300),
    kodePos: clampString(input.kodePos, 10),
    namaKepalaSekolah: clampString(input.namaKepalaSekolah, 120),
    nipKepalaSekolah: clampString(input.nipKepalaSekolah, 30),
    teleponSekolah: clampString(input.teleponSekolah, 30),
    emailSekolah: clampString(input.emailSekolah, 150),
    namaOperator: clampString(input.namaOperator, 120),
    teleponOperator: clampString(input.teleponOperator, 30),
    akreditasi: input.akreditasi,
    kurikulum: input.kurikulum,
    sumberListrik: input.sumberListrik,
    dayaListrikVa: clampNumber(input.dayaListrikVa, 0, 1000000),
    aksesInternet: input.aksesInternet,
    kecepatanInternetMbps: clampNumber(input.kecepatanInternetMbps, 0, 10000),
    penyediaInternet: clampString(input.penyediaInternet, 80),
    sumberAir: input.sumberAir,
    luasTanahM2: clampNumber(input.luasTanahM2, 0, 5000000),
    statusTanah: clampString(input.statusTanah, 100),
    statusPendataan: isAdmin
      ? input.statusPendataan
      : input.statusPendataan === 'verified'
      ? 'submitted'
      : input.statusPendataan,
    updatedAt: serverTimestamp(),
  };

  if (isAdmin) {
    basePatch.catatanVerifikasi = clampString(input.catatanVerifikasi, 500);
  }

  try {
    await updateDoc(doc(db, 'schools', schoolId), basePatch);
    const updated = await getDoc(doc(db, 'schools', schoolId));
    const updatedSchool = { id: schoolId, ...(updated.data() as Omit<School, 'id'>) };

    // Sinkronisasi indeks NPSN global (best-effort)
    try {
      const now = serverTimestamp();
      if (globalExisting && globalExisting.schoolId === schoolId) {
        await updateDoc(doc(db, 'npsnIndex', cleanNpsn), {
          namaSekolah: cleanName,
          kabupatenKota: cleanKab,
          updatedAt: now,
        });
      } else if (!globalExisting) {
        await setDoc(doc(db, 'npsnIndex', cleanNpsn), {
          npsn: cleanNpsn,
          schoolId,
          ownerId: updatedSchool.ownerId,
          namaSekolah: cleanName,
          kabupatenKota: cleanKab,
          createdAt: now,
          updatedAt: now,
        });
      }
      const cleanPrevNpsn = previousNpsn ? previousNpsn.replace(/\D/g, '') : '';
      if (cleanPrevNpsn && cleanPrevNpsn !== cleanNpsn) {
        const prevEntry = await checkNpsnRegistry(cleanPrevNpsn);
        if (prevEntry && prevEntry.schoolId === schoolId) {
          await deleteDoc(doc(db, 'npsnIndex', cleanPrevNpsn));
        }
      }
    } catch {
      // Non-critical index sync fallback
    }

    return updatedSchool;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSchool(
  schoolId: string,
  ownerId?: string,
  isAdmin = false,
  npsn?: string
): Promise<void> {
  const path = `schools/${schoolId}`;
  try {
    // Hapus semua subkoleksi sekolah agar tidak meninggalkan data yatim
    const subNames = ['students', 'buildings', 'equipment', 'proposals', 'extracurriculars'];
    for (const subName of subNames) {
      const colRef = collection(db, 'schools', schoolId, subName);
      const q =
        isAdmin || !ownerId
          ? query(colRef, limit(500))
          : query(colRef, where('ownerId', '==', ownerId), limit(500));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const docs = snap.docs;
        for (let i = 0; i < docs.length; i += 200) {
          const batch = writeBatch(db);
          docs.slice(i, i + 200).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
    }

    await deleteDoc(doc(db, 'schools', schoolId));

    // Lepaskan kunci NPSN global jika milik sekolah ini
    const cleanNpsn = npsn ? npsn.replace(/\D/g, '') : '';
    if (cleanNpsn && /^[0-9]{8,12}$/.test(cleanNpsn)) {
      try {
        const entry = await checkNpsnRegistry(cleanNpsn);
        if (entry && entry.schoolId === schoolId) {
          await deleteDoc(doc(db, 'npsnIndex', cleanNpsn));
        }
      } catch {
        // Ignore if index entry does not exist
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// SUBCOLLECTION LOADER (ALL 5 SUBCOLLECTIONS FOR ONE SCHOOL)
// =============================================================================

export interface SchoolBundle {
  students: Student[];
  buildings: Building[];
  equipment: Equipment[];
  proposals: Proposal[];
  extracurriculars: Extracurricular[];
}

export async function loadSchoolSubcollections(
  schoolId: string,
  ownerId: string,
  isAdmin: boolean
): Promise<SchoolBundle> {
  const fetchSub = async <T extends { id: string }>(subName: string): Promise<T[]> => {
    const path = `schools/${schoolId}/${subName}`;
    try {
      const colRef = collection(db, 'schools', schoolId, subName);
      const q = isAdmin
        ? query(colRef, limit(500))
        : query(colRef, where('ownerId', '==', ownerId), limit(500));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  };

  const [students, buildings, equipment, proposals, extracurriculars] = await Promise.all([
    fetchSub<Student>('students'),
    fetchSub<Building>('buildings'),
    fetchSub<Equipment>('equipment'),
    fetchSub<Proposal>('proposals'),
    fetchSub<Extracurricular>('extracurriculars'),
  ]);

  return {
    students: students.sort((a, b) =>
      `${a.kelas} ${a.nama}`.localeCompare(`${b.kelas} ${b.nama}`, 'id')
    ),
    buildings: buildings.sort((a, b) => a.namaGedung.localeCompare(b.namaGedung, 'id')),
    equipment: equipment.sort((a, b) =>
      `${a.namaGedung} ${a.namaAlat}`.localeCompare(`${b.namaGedung} ${b.namaAlat}`, 'id')
    ),
    proposals,
    extracurriculars: extracurriculars.sort((a, b) => a.namaEkskul.localeCompare(b.namaEkskul, 'id')),
  };
}

// =============================================================================
// TAB 2: STUDENTS (DATA INDIVIDU SISWA)
// =============================================================================

export type StudentInput = Omit<
  Student,
  'id' | 'ownerId' | 'schoolId' | 'createdAt' | 'updatedAt'
>;

export async function saveStudent(
  schoolId: string,
  ownerId: string,
  input: StudentInput,
  existingId?: string
): Promise<Student> {
  const id = existingId || generateDocId('sis');
  const path = `schools/${schoolId}/students/${id}`;
  const cleanNisn = clampString(input.nisn.replace(/[^0-9A-Za-z-]/g, ''), 20);
  const fields = {
    nisn: cleanNisn || '0000000000',
    nama: clampString(input.nama, 140),
    jenisKelamin: input.jenisKelamin,
    tanggalLahir: clampString(input.tanggalLahir, 20),
    kelas: clampString(input.kelas, 60),
    statusEkonomi: input.statusEkonomi,
    statusBantuan: input.statusBantuan,
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'schools', schoolId, 'students', id);
    if (existingId) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        ...fields,
        ownerId,
        schoolId,
        createdAt: serverTimestamp(),
      });
    }
    const snap = await getDoc(ref);
    return { id, ...(snap.data() as Omit<Student, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteStudent(schoolId: string, studentId: string): Promise<void> {
  const path = `schools/${schoolId}/students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// TAB 3: BUILDINGS (DATA GEDUNG / RUANG)
// =============================================================================

export type BuildingInput = Omit<
  Building,
  'id' | 'ownerId' | 'schoolId' | 'createdAt' | 'updatedAt'
>;

export async function saveBuilding(
  schoolId: string,
  ownerId: string,
  input: BuildingInput,
  existingId?: string
): Promise<Building> {
  const id = existingId || generateDocId('gdg');
  const path = `schools/${schoolId}/buildings/${id}`;
  const fields = {
    kodeGedung: clampString(input.kodeGedung, 40),
    namaGedung: clampString(input.namaGedung, 120),
    jenisRuang: clampString(input.jenisRuang, 80),
    jumlahUnit: clampNumber(input.jumlahUnit, 1, 500),
    luasM2: clampNumber(input.luasM2, 0, 100000),
    tahunBangun: clampNumber(input.tahunBangun, 1945, 2035),
    kondisi: input.kondisi,
    keterangan: clampString(input.keterangan, 400),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'schools', schoolId, 'buildings', id);
    if (existingId) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        ...fields,
        ownerId,
        schoolId,
        createdAt: serverTimestamp(),
      });
    }
    const snap = await getDoc(ref);
    return { id, ...(snap.data() as Omit<Building, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteBuilding(schoolId: string, buildingId: string): Promise<void> {
  const path = `schools/${schoolId}/buildings/${buildingId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'buildings', buildingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// TAB 4: EQUIPMENT (DATA PERALATAN DALAM GEDUNG)
// =============================================================================

export type EquipmentInput = Omit<
  Equipment,
  'id' | 'ownerId' | 'schoolId' | 'kondisiDominan' | 'createdAt' | 'updatedAt'
>;

export async function saveEquipment(
  schoolId: string,
  ownerId: string,
  input: EquipmentInput,
  existingId?: string
): Promise<Equipment> {
  const id = existingId || generateDocId('alt');
  const path = `schools/${schoolId}/equipment/${id}`;
  const baik = clampNumber(input.jumlahBaik, 0, 100000);
  const ringan = clampNumber(input.jumlahRusakRingan, 0, 100000);
  const berat = clampNumber(input.jumlahRusakBerat, 0, 100000);
  const fields = {
    buildingId: clampString(input.buildingId, 128),
    namaGedung: clampString(input.namaGedung || 'Umum / Seluruh Sekolah', 120),
    namaAlat: clampString(input.namaAlat, 140),
    kategoriAlat: clampString(input.kategoriAlat, 80),
    jumlahBaik: baik,
    jumlahRusakRingan: ringan,
    jumlahRusakBerat: berat,
    kondisiDominan: computeDominantCondition(baik, ringan, berat),
    tahunPerolehan: clampNumber(input.tahunPerolehan, 1970, 2035),
    sumberDana: clampString(input.sumberDana, 60),
    keterangan: clampString(input.keterangan, 400),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'schools', schoolId, 'equipment', id);
    if (existingId) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        ...fields,
        ownerId,
        schoolId,
        createdAt: serverTimestamp(),
      });
    }
    const snap = await getDoc(ref);
    return { id, ...(snap.data() as Omit<Equipment, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteEquipment(schoolId: string, equipmentId: string): Promise<void> {
  const path = `schools/${schoolId}/equipment/${equipmentId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'equipment', equipmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// TAB 5: PROPOSALS (USULAN KEBUTUHAN)
// =============================================================================

export type ProposalInput = Omit<
  Proposal,
  'id' | 'ownerId' | 'schoolId' | 'createdAt' | 'updatedAt'
>;

export async function saveProposal(
  schoolId: string,
  ownerId: string,
  input: ProposalInput,
  isAdmin: boolean,
  existingId?: string
): Promise<Proposal> {
  const id = existingId || generateDocId('usl');
  const path = `schools/${schoolId}/proposals/${id}`;
  const baseFields: Record<string, unknown> = {
    jenisUsulan: input.jenisUsulan,
    namaUsulan: clampString(input.namaUsulan, 160),
    jenisPengadaan: clampString(input.jenisPengadaan, 80),
    jumlah: clampNumber(input.jumlah, 1, 100000),
    satuan: clampString(input.satuan, 30),
    prioritas: input.prioritas,
    estimasiAnggaran: clampNumber(input.estimasiAnggaran, 0, 100000000000),
    alasanKebutuhan: clampString(input.alasanKebutuhan, 600),
    updatedAt: serverTimestamp(),
  };

  if (isAdmin) {
    baseFields.statusUsulan = input.statusUsulan;
    baseFields.catatanDinas = clampString(input.catatanDinas, 400);
  }

  try {
    const ref = doc(db, 'schools', schoolId, 'proposals', id);
    if (existingId) {
      await updateDoc(ref, baseFields);
    } else {
      await setDoc(ref, {
        ...baseFields,
        statusUsulan: isAdmin ? input.statusUsulan : 'Diusulkan',
        catatanDinas: isAdmin ? clampString(input.catatanDinas, 400) : '',
        ownerId,
        schoolId,
        createdAt: serverTimestamp(),
      });
    }
    const snap = await getDoc(ref);
    return { id, ...(snap.data() as Omit<Proposal, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteProposal(schoolId: string, proposalId: string): Promise<void> {
  const path = `schools/${schoolId}/proposals/${proposalId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'proposals', proposalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// TAB 6: EXTRACURRICULARS (EKSTRAKURIKULER)
// =============================================================================

export type ExtracurricularInput = Omit<
  Extracurricular,
  'id' | 'ownerId' | 'schoolId' | 'createdAt' | 'updatedAt'
>;

export async function saveExtracurricular(
  schoolId: string,
  ownerId: string,
  input: ExtracurricularInput,
  existingId?: string
): Promise<Extracurricular> {
  const id = existingId || generateDocId('eks');
  const path = `schools/${schoolId}/extracurriculars/${id}`;
  const allowedKondisi = new Set(['', 'Baik', 'Rusak Ringan', 'Rusak Berat', 'Tidak Ada']);
  const allowedTindakLanjut = new Set([
    '',
    'Pengadaan Baru',
    'Perbaikan',
    'Penambahan',
    'Penggantian',
  ]);
  const kondisiSarpras = allowedKondisi.has(input.kondisiSarpras ?? '')
    ? (input.kondisiSarpras ?? '')
    : '';
  const tindakLanjut = allowedTindakLanjut.has(input.tindakLanjut ?? '')
    ? (input.tindakLanjut ?? '')
    : '';

  const fields = {
    namaEkskul: clampString(input.namaEkskul, 120),
    kategori: clampString(input.kategori, 80),
    pembina: clampString(input.pembina, 120),
    jumlahPesertaL: clampNumber(input.jumlahPesertaL, 0, 5000),
    jumlahPesertaP: clampNumber(input.jumlahPesertaP, 0, 5000),
    jadwalLatihan: clampString(input.jadwalLatihan, 120),
    statusAktif: input.statusAktif,
    prestasiTerakhir: clampString(input.prestasiTerakhir, 300),
    sarprasTersedia: clampString(input.sarprasTersedia ?? '', 200),
    jumlahAda: clampNumber(input.jumlahAda ?? 0, 0, 100000),
    kondisiSarpras,
    kebutuhanBelumTerpenuhi: clampString(input.kebutuhanBelumTerpenuhi ?? '', 200),
    jumlahButuh: clampNumber(input.jumlahButuh ?? 0, 0, 100000),
    tindakLanjut,
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'schools', schoolId, 'extracurriculars', id);
    if (existingId) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        ...fields,
        ownerId,
        schoolId,
        createdAt: serverTimestamp(),
      });
    }
    const snap = await getDoc(ref);
    return { id, ...(snap.data() as Omit<Extracurricular, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteExtracurricular(schoolId: string, ekskulId: string): Promise<void> {
  const path = `schools/${schoolId}/extracurriculars/${ekskulId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'extracurriculars', ekskulId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// EXPLICIT USER ACTION: MUAT CONTOH DATA SEKOLAH SULTRA (<= 10 DOCS)
// =============================================================================

export async function seedSampleSchoolSultra(uid: string, operatorName: string): Promise<School> {
  const schoolId = generateDocId('sch');
  const buildingLabId = generateDocId('gdg');
  const buildingRkbId = generateDocId('gdg');

  // Create school first so Master Gate exists() passes for subcollection writes
  const schoolRef = doc(db, 'schools', schoolId);
  try {
    await setDoc(schoolRef, {
      ownerId: uid,
      npsn: '40402615',
      namaSekolah: 'SMAN 1 Kendari (Contoh Data)',
      jenjang: 'SMA',
      statusSekolah: 'Negeri',
      kabupatenKota: 'Kota Kendari',
      kecamatan: 'Kemaraya',
      alamat: 'Jl. Mayjen Sutoyo No. 102, Tipulu, Kota Kendari',
      kodePos: '93122',
      namaKepalaSekolah: 'Drs. H. Ruslan, M.Pd.',
      nipKepalaSekolah: '196805141994031008',
      teleponSekolah: '0401-3121456',
      emailSekolah: 'sman1kendari@sultraprov.sch.id',
      namaOperator: clampString(operatorName || 'Operator Sekolah', 120),
      teleponOperator: '0812-4567-8910',
      akreditasi: 'A',
      kurikulum: 'Kurikulum Merdeka',
      sumberListrik: 'PLN',
      dayaListrikVa: 33000,
      aksesInternet: 'Fiber Optik',
      kecepatanInternetMbps: 100,
      penyediaInternet: 'IndiHome / Telkom',
      sumberAir: 'PDAM',
      luasTanahM2: 14500,
      statusTanah: 'Milik Pemda / Pemerintah',
      statusPendataan: 'draft',
      catatanVerifikasi: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `schools/${schoolId}`);
  }

  // Batch write 8 compact sample docs across Tabs 2-6 (total 9 docs <= 10 limit)
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'schools', schoolId, 'students', generateDocId('sis')), {
    ownerId: uid,
    schoolId,
    nisn: '0094827161',
    nama: 'La Ode Muhammad Fajar',
    jenisKelamin: 'L',
    tanggalLahir: '2009-04-14',
    kelas: 'X-1',
    statusEkonomi: 'Tidak Mampu',
    statusBantuan: 'Penerima KIP',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'schools', schoolId, 'students', generateDocId('sis')), {
    ownerId: uid,
    schoolId,
    nisn: '0095128342',
    nama: 'Wa Ode Nurul Aisyah',
    jenisKelamin: 'P',
    tanggalLahir: '2009-08-22',
    kelas: 'X-1',
    statusEkonomi: 'Tidak Mampu',
    statusBantuan: 'Tidak Menerima KIP/PIP',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'schools', schoolId, 'students', generateDocId('sis')), {
    ownerId: uid,
    schoolId,
    nisn: '0083910455',
    nama: 'Andi Pratama Putra',
    jenisKelamin: 'L',
    tanggalLahir: '2008-11-05',
    kelas: 'XI IPA 1',
    statusEkonomi: 'Mampu',
    statusBantuan: 'Tidak Menerima KIP/PIP',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'schools', schoolId, 'buildings', buildingRkbId), {
    ownerId: uid,
    schoolId,
    kodeGedung: '',
    namaGedung: 'Gedung Ruang Kelas Sayap Utara',
    jenisRuang: 'Ruang Kelas',
    jumlahUnit: 6,
    luasM2: 432,
    tahunBangun: 2016,
    kondisi: 'Rusak Ringan',
    keterangan: 'Plafon koridor dan cat dinding perlu perbaikan ringan',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'schools', schoolId, 'buildings', buildingLabId), {
    ownerId: uid,
    schoolId,
    kodeGedung: '',
    namaGedung: 'Laboratorium Komputer Utama',
    jenisRuang: 'Laboratorium Komputer / TIK',
    jumlahUnit: 1,
    luasM2: 96,
    tahunBangun: 2019,
    kondisi: 'Baik',
    keterangan: 'Ruang ber-AC, digunakan untuk ANBK dan praktik informatika',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'schools', schoolId, 'equipment', generateDocId('alt')), {
    ownerId: uid,
    schoolId,
    buildingId: buildingLabId,
    namaGedung: 'Laboratorium Komputer Utama',
    namaAlat: 'Komputer PC All-in-One ANBK',
    kategoriAlat: 'TIK & Komputer',
    jumlahBaik: 24,
    jumlahRusakRingan: 4,
    jumlahRusakBerat: 2,
    kondisiDominan: 'Baik',
    tahunPerolehan: 2022,
    sumberDana: 'DAK Fisik',
    keterangan: '2 unit rusak berat pada motherboard/layar',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'schools', schoolId, 'equipment', generateDocId('alt')), {
    ownerId: uid,
    schoolId,
    buildingId: buildingRkbId,
    namaGedung: 'Gedung Ruang Kelas Sayap Utara',
    namaAlat: 'Meja & Kursi Siswa Standar SMA',
    kategoriAlat: 'Mebelair (Meja, Kursi, Lemari)',
    jumlahBaik: 160,
    jumlahRusakRingan: 32,
    jumlahRusakBerat: 18,
    kondisiDominan: 'Baik',
    tahunPerolehan: 2018,
    sumberDana: 'APBD Provinsi Sultra',
    keterangan: '18 set patah rangka besi dan papan rusak berat',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'schools', schoolId, 'proposals', generateDocId('usl')), {
    ownerId: uid,
    schoolId,
    jenisUsulan: 'Peralatan',
    namaUsulan: 'Pengadaan 20 Unit PC Lab Komputer & 20 Set Mebelair',
    jenisPengadaan: 'Pengadaan Peralatan TIK / Komputer',
    jumlah: 20,
    satuan: 'Unit',
    prioritas: 'Mendesak',
    estimasiAnggaran: 185000000,
    alasanKebutuhan: 'Mendukung pelaksanaan ANBK mandiri satu sesi untuk 350+ siswa kelas XI',
    statusUsulan: 'Diusulkan',
    catatanDinas: '',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'schools', schoolId, 'extracurriculars', generateDocId('eks')), {
    ownerId: uid,
    schoolId,
    namaEkskul: 'Seni Tari Tradisional Sultra (Lulo & Mondotambe)',
    kategori: 'Seni & Budaya Daerah',
    pembina: 'Wa Ode Siti Rahmawati, S.Pd.',
    jumlahPesertaL: 12,
    jumlahPesertaP: 28,
    jadwalLatihan: 'Rabu & Sabtu, 15.30 WITA',
    statusAktif: 'Aktif',
    prestasiTerakhir: 'Juara 1 FLS2N Tari Kreasi Tingkat Provinsi Sulawesi Tenggara 2025',
    sarprasTersedia: 'Kostum & Alat Musik Seni Daerah',
    jumlahAda: 12,
    kondisiSarpras: 'Baik',
    kebutuhanBelumTerpenuhi: 'Kostum tari tradisional & gong/gendang tambahan',
    jumlahButuh: 10,
    tindakLanjut: 'Penambahan',
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    const snap = await getDoc(schoolRef);
    return { id: schoolId, ...(snap.data() as Omit<School, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `schools/${schoolId}`);
  }
}

// =============================================================================
// GOOGLE SHEETS BULK IMPORT & CROSS-SCHOOL RECAP HELPERS
// =============================================================================

export interface BulkSchoolImportResult {
  created: number;
  updated: number;
  failed: number;
  errors: string[];
}

export async function bulkUpsertSchoolsFromSheets(
  uid: string,
  existingSchools: School[],
  inputs: SchoolFormInput[],
  isAdmin: boolean,
  onProgress?: (done: number, total: number) => void
): Promise<BulkSchoolImportResult> {
  const byNpsn = new Map<string, School>();
  existingSchools.forEach((s) => byNpsn.set(s.npsn.replace(/\D/g, ''), s));

  let created = 0;
  let updated = 0;
  let failed = 0;
  const errors: string[] = [];

  // Process in Firestore writeBatch chunks of 100 for speed & safety
  const CHUNK_SIZE = 100;
  for (let start = 0; start < inputs.length; start += CHUNK_SIZE) {
    const chunk = inputs.slice(start, start + CHUNK_SIZE);
    const batch = writeBatch(db);
    const now = serverTimestamp();
    let chunkCreated = 0;
    let chunkUpdated = 0;

    for (const input of chunk) {
      const cleanNpsn = clampString(input.npsn.replace(/\D/g, ''), 12);
      const existing = byNpsn.get(cleanNpsn);

      if (existing) {
        if (!isAdmin && (existing.ownerId !== uid || existing.statusPendataan === 'verified')) {
          failed += 1;
          errors.push(`NPSN ${cleanNpsn} (${input.namaSekolah}): tidak dapat diubah (terkunci/milik operator lain).`);
          continue;
        }
        const patch: Record<string, unknown> = {
          npsn: cleanNpsn,
          namaSekolah: clampString(input.namaSekolah, 160),
          jenjang: input.jenjang,
          statusSekolah: input.statusSekolah,
          kabupatenKota: clampString(input.kabupatenKota, 80),
          kecamatan: clampString(input.kecamatan || existing.kecamatan, 80),
          alamat: clampString(input.alamat || existing.alamat, 300),
          kodePos: clampString(existing.kodePos, 10),
          namaKepalaSekolah: clampString(
            input.namaKepalaSekolah || existing.namaKepalaSekolah,
            120
          ),
          nipKepalaSekolah: clampString(existing.nipKepalaSekolah, 30),
          teleponSekolah: clampString(input.teleponSekolah || existing.teleponSekolah, 30),
          emailSekolah: clampString(existing.emailSekolah, 150),
          namaOperator: clampString(existing.namaOperator || input.namaOperator, 120),
          teleponOperator: clampString(existing.teleponOperator, 30),
          akreditasi: input.akreditasi || existing.akreditasi,
          kurikulum: existing.kurikulum,
          sumberListrik: input.sumberListrik || existing.sumberListrik,
          dayaListrikVa: existing.dayaListrikVa,
          aksesInternet: input.aksesInternet || existing.aksesInternet,
          kecepatanInternetMbps: existing.kecepatanInternetMbps,
          penyediaInternet: existing.penyediaInternet,
          sumberAir: existing.sumberAir,
          luasTanahM2: existing.luasTanahM2,
          statusTanah: clampString(existing.statusTanah, 100),
          statusPendataan: existing.statusPendataan,
          updatedAt: now,
        };
        if (isAdmin) {
          patch.catatanVerifikasi = existing.catatanVerifikasi;
        }
        batch.update(doc(db, 'schools', existing.id), patch);
        chunkUpdated += 1;
      } else {
        const id = generateDocId('sch');
        batch.set(doc(db, 'schools', id), {
          ownerId: uid,
          npsn: cleanNpsn,
          namaSekolah: clampString(input.namaSekolah, 160),
          jenjang: input.jenjang,
          statusSekolah: input.statusSekolah,
          kabupatenKota: clampString(input.kabupatenKota, 80),
          kecamatan: clampString(input.kecamatan, 80),
          alamat: clampString(input.alamat, 300),
          kodePos: clampString(input.kodePos, 10),
          namaKepalaSekolah: clampString(input.namaKepalaSekolah, 120),
          nipKepalaSekolah: clampString(input.nipKepalaSekolah, 30),
          teleponSekolah: clampString(input.teleponSekolah, 30),
          emailSekolah: clampString(input.emailSekolah, 150),
          namaOperator: clampString(input.namaOperator, 120),
          teleponOperator: clampString(input.teleponOperator, 30),
          akreditasi: input.akreditasi,
          kurikulum: input.kurikulum,
          sumberListrik: input.sumberListrik,
          dayaListrikVa: clampNumber(input.dayaListrikVa, 0, 1000000),
          aksesInternet: input.aksesInternet,
          kecepatanInternetMbps: clampNumber(input.kecepatanInternetMbps, 0, 10000),
          penyediaInternet: clampString(input.penyediaInternet, 80),
          sumberAir: input.sumberAir,
          luasTanahM2: clampNumber(input.luasTanahM2, 0, 5000000),
          statusTanah: clampString(input.statusTanah, 100),
          statusPendataan: 'draft',
          catatanVerifikasi: '',
          createdAt: now,
          updatedAt: now,
        });
        batch.set(doc(db, 'npsnIndex', cleanNpsn), {
          npsn: cleanNpsn,
          schoolId: id,
          ownerId: uid,
          namaSekolah: clampString(input.namaSekolah, 160),
          kabupatenKota: clampString(input.kabupatenKota, 80),
          createdAt: now,
          updatedAt: now,
        });
        // Prevent duplicate NPSN within same import batch
        byNpsn.set(cleanNpsn, {
          ...input,
          id,
          ownerId: uid,
          npsn: cleanNpsn,
          statusPendataan: 'draft',
          catatanVerifikasi: '',
        });
        chunkCreated += 1;
      }
    }

    if (chunkCreated > 0 || chunkUpdated > 0) {
      try {
        await batch.commit();
        created += chunkCreated;
        updated += chunkUpdated;
      } catch (err) {
        failed += chunkCreated + chunkUpdated;
        errors.push(err instanceof Error ? err.message : 'Gagal menyimpan sebagian data sekolah.');
      }
    }

    onProgress?.(Math.min(start + chunk.length, inputs.length), inputs.length);
  }

  return { created, updated, failed, errors };
}

export interface BulkProposalImportItem {
  school: School;
  input: ProposalInput;
}

export interface BulkProposalImportResult {
  created: number;
  failed: number;
  errors: string[];
}

export async function bulkImportProposalsFromSheets(
  items: BulkProposalImportItem[],
  currentUid: string,
  isAdmin: boolean,
  onProgress?: (done: number, total: number) => void
): Promise<BulkProposalImportResult> {
  let created = 0;
  let failed = 0;
  const errors: string[] = [];

  // Deduplikasi terhadap usulan yang sudah ada di tiap sekolah + dalam batch impor ini
  const existingKeysBySchool = new Map<string, Set<string>>();
  const uniqueSchoolMap = new Map<string, School>();
  items.forEach(({ school }) => uniqueSchoolMap.set(school.id, school));

  await Promise.all(
    Array.from(uniqueSchoolMap.values()).map(async (school) => {
      const keys = new Set<string>();
      try {
        const colRef = collection(db, 'schools', school.id, 'proposals');
        const q = isAdmin
          ? query(colRef, limit(500))
          : query(colRef, where('ownerId', '==', currentUid), limit(500));
        const snap = await getDocs(q);
        snap.docs.forEach((d) => {
          const data = d.data() as Proposal;
          const k = [
            normalizeDuplicateKey(data.jenisUsulan || ''),
            normalizeDuplicateKey(data.namaUsulan || ''),
            normalizeDuplicateKey(data.jenisPengadaan || ''),
          ].join('|');
          keys.add(k);
        });
      } catch {
        // Fallback to in-batch deduplication
      }
      existingKeysBySchool.set(school.id, keys);
    })
  );

  const CHUNK_SIZE = 100;
  for (let start = 0; start < items.length; start += CHUNK_SIZE) {
    const chunk = items.slice(start, start + CHUNK_SIZE);
    const batch = writeBatch(db);
    const now = serverTimestamp();
    let chunkCount = 0;

    for (const { school, input } of chunk) {
      if (!isAdmin && school.ownerId !== currentUid) {
        failed += 1;
        errors.push(`Sekolah ${school.namaSekolah}: bukan milik akun ini.`);
        continue;
      }
      const key = [
        normalizeDuplicateKey(input.jenisUsulan || ''),
        normalizeDuplicateKey(input.namaUsulan || ''),
        normalizeDuplicateKey(input.jenisPengadaan || ''),
      ].join('|');
      const schoolKeys = existingKeysBySchool.get(school.id) || new Set<string>();
      if (schoolKeys.has(key)) {
        failed += 1;
        errors.push(
          `Sekolah ${school.namaSekolah}: usulan "${input.namaUsulan}" dilewati karena sudah ada (hindari dobel).`
        );
        continue;
      }
      schoolKeys.add(key);
      existingKeysBySchool.set(school.id, schoolKeys);

      const id = generateDocId('usl');
      batch.set(doc(db, 'schools', school.id, 'proposals', id), {
        ownerId: school.ownerId,
        schoolId: school.id,
        jenisUsulan: input.jenisUsulan,
        namaUsulan: clampString(input.namaUsulan, 160),
        jenisPengadaan: clampString(input.jenisPengadaan, 80),
        jumlah: clampNumber(input.jumlah, 1, 100000),
        satuan: clampString(input.satuan, 30),
        prioritas: input.prioritas,
        estimasiAnggaran: clampNumber(input.estimasiAnggaran, 0, 100000000000),
        alasanKebutuhan: clampString(input.alasanKebutuhan, 600),
        statusUsulan: isAdmin ? input.statusUsulan : 'Diusulkan',
        catatanDinas: isAdmin ? clampString(input.catatanDinas, 400) : '',
        createdAt: now,
        updatedAt: now,
      });
      chunkCount += 1;
    }

    if (chunkCount > 0) {
      try {
        await batch.commit();
        created += chunkCount;
      } catch (err) {
        failed += chunkCount;
        errors.push(err instanceof Error ? err.message : 'Gagal menyimpan sebagian usulan kebutuhan.');
      }
    }

    onProgress?.(Math.min(start + chunk.length, items.length), items.length);
  }

  return { created, failed, errors };
}

export async function loadProposalsAcrossSchools(
  schools: School[],
  currentUid: string,
  isAdmin: boolean
): Promise<{ school: School; proposal: Proposal }[]> {
  const results: { school: School; proposal: Proposal }[] = [];
  const batchSize = 10;
  for (let i = 0; i < schools.length; i += batchSize) {
    const slice = schools.slice(i, i + batchSize);
    const settled = await Promise.all(
      slice.map(async (school) => {
        try {
          const colRef = collection(db, 'schools', school.id, 'proposals');
          const q = isAdmin
            ? query(colRef, limit(200))
            : query(colRef, where('ownerId', '==', currentUid), limit(200));
          const snap = await getDocs(q);
          return snap.docs.map((d) => ({
            school,
            proposal: { id: d.id, ...(d.data() as Omit<Proposal, 'id'>) },
          }));
        } catch {
          return [];
        }
      })
    );
    settled.forEach((arr) => results.push(...arr));
  }
  return results;
}

// =============================================================================
// DASHBOARD UTAMA AGGREGATION (PER-SCHOOL & PER-KABUPATEN/KOTA METRICS)
// =============================================================================

export function hasSchoolIdentityInput(school: School): boolean {
  return Boolean(
    school.namaKepalaSekolah.trim() ||
      school.nipKepalaSekolah.trim() ||
      school.alamat.trim() ||
      school.kecamatan.trim() ||
      school.teleponSekolah.trim() ||
      school.emailSekolah.trim() ||
      school.teleponOperator.trim() ||
      (school.luasTanahM2 || 0) > 0
  );
}

export interface SchoolDashboardMetrics {
  school: School;
  totalSiswa: number;
  siswaL: number;
  siswaP: number;
  siswaMampu: number;
  siswaKurangMampu: number;
  kurangMampuKip: number;
  kurangMampuPip: number;
  kurangMampuBelum: number;
  totalGedung: number;
  gedungBaik: number;
  gedungRusakRingan: number;
  gedungRusakBerat: number;
  totalAlat: number;
  alatBaik: number;
  alatRusakRingan: number;
  alatRusakBerat: number;
  totalUsulan: number;
  totalEstimasiAnggaran: number;
  totalEkskul: number;
  hasOperatorInput: boolean;
}

export async function loadDashboardMetrics(
  schools: School[],
  currentUid: string,
  isAdmin: boolean
): Promise<SchoolDashboardMetrics[]> {
  const results: SchoolDashboardMetrics[] = [];
  const batchSize = 8;

  for (let i = 0; i < schools.length; i += batchSize) {
    const slice = schools.slice(i, i + batchSize);
    const settled = await Promise.all(
      slice.map(async (school): Promise<SchoolDashboardMetrics> => {
        const queryOwnerId = isAdmin ? school.ownerId : currentUid;
        try {
          const bundle = await loadSchoolSubcollections(school.id, queryOwnerId, isAdmin);
          let siswaL = 0;
          let siswaP = 0;
          let siswaMampu = 0;
          let siswaKurangMampu = 0;
          let kurangMampuKip = 0;
          let kurangMampuPip = 0;
          let kurangMampuBelum = 0;

          for (const st of bundle.students) {
            if (st.jenisKelamin === 'L') siswaL += 1;
            else siswaP += 1;
            if (st.statusEkonomi === 'Mampu') {
              siswaMampu += 1;
            } else {
              siswaKurangMampu += 1;
              if (st.statusBantuan === 'Penerima KIP') kurangMampuKip += 1;
              else if (st.statusBantuan === 'Penerima PIP') kurangMampuPip += 1;
              else kurangMampuBelum += 1;
            }
          }

          let gedungBaik = 0;
          let gedungRusakRingan = 0;
          let gedungRusakBerat = 0;
          for (const b of bundle.buildings) {
            if (b.kondisi === 'Baik') gedungBaik += b.jumlahUnit;
            else if (b.kondisi === 'Rusak Ringan') gedungRusakRingan += b.jumlahUnit;
            else gedungRusakBerat += b.jumlahUnit;
          }

          let alatBaik = 0;
          let alatRusakRingan = 0;
          let alatRusakBerat = 0;
          for (const e of bundle.equipment) {
            alatBaik += e.jumlahBaik;
            alatRusakRingan += e.jumlahRusakRingan;
            alatRusakBerat += e.jumlahRusakBerat;
          }

          const totalUsulan = bundle.proposals.length;
          const totalEstimasiAnggaran = bundle.proposals.reduce(
            (sum, p) => sum + p.estimasiAnggaran,
            0
          );
          const totalGedung = bundle.buildings.length;
          const totalAlat = bundle.equipment.length;
          const totalEkskul = bundle.extracurriculars.length;
          const hasOperatorInput =
            bundle.students.length > 0 ||
            totalGedung > 0 ||
            totalAlat > 0 ||
            totalUsulan > 0 ||
            totalEkskul > 0 ||
            hasSchoolIdentityInput(school);

          return {
            school,
            totalSiswa: bundle.students.length,
            siswaL,
            siswaP,
            siswaMampu,
            siswaKurangMampu,
            kurangMampuKip,
            kurangMampuPip,
            kurangMampuBelum,
            totalGedung,
            gedungBaik,
            gedungRusakRingan,
            gedungRusakBerat,
            totalAlat,
            alatBaik,
            alatRusakRingan,
            alatRusakBerat,
            totalUsulan,
            totalEstimasiAnggaran,
            totalEkskul,
            hasOperatorInput,
          };
        } catch {
          return {
            school,
            totalSiswa: 0,
            siswaL: 0,
            siswaP: 0,
            siswaMampu: 0,
            siswaKurangMampu: 0,
            kurangMampuKip: 0,
            kurangMampuPip: 0,
            kurangMampuBelum: 0,
            totalGedung: 0,
            gedungBaik: 0,
            gedungRusakRingan: 0,
            gedungRusakBerat: 0,
            totalAlat: 0,
            alatBaik: 0,
            alatRusakRingan: 0,
            alatRusakBerat: 0,
            totalUsulan: 0,
            totalEstimasiAnggaran: 0,
            totalEkskul: 0,
            hasOperatorInput: hasSchoolIdentityInput(school),
          };
        }
      })
    );
    results.push(...settled);
  }

  return results;
}

export async function bulkDeleteEmptySchools(
  emptySchools: School[],
  onProgress?: (done: number, total: number) => void
): Promise<{ deleted: number; failed: number }> {
  let deleted = 0;
  let failed = 0;
  const CHUNK_SIZE = 100;

  for (let start = 0; start < emptySchools.length; start += CHUNK_SIZE) {
    const chunk = emptySchools.slice(start, start + CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((s) => {
      batch.delete(doc(db, 'schools', s.id));
    });
    try {
      await batch.commit();
      deleted += chunk.length;
    } catch {
      failed += chunk.length;
    }
    onProgress?.(Math.min(start + chunk.length, emptySchools.length), emptySchools.length);
  }

  // Lepaskan indeks NPSN milik sekolah kosong yang dihapus (best-effort)
  const npsnChunkSize = 50;
  for (let start = 0; start < emptySchools.length; start += npsnChunkSize) {
    const slice = emptySchools.slice(start, start + npsnChunkSize);
    await Promise.all(
      slice.map(async (s) => {
        const cleanNpsn = s.npsn.replace(/\D/g, '');
        if (!/^[0-9]{8,12}$/.test(cleanNpsn)) return;
        try {
          const entry = await checkNpsnRegistry(cleanNpsn);
          if (entry && entry.schoolId === s.id) {
            await deleteDoc(doc(db, 'npsnIndex', cleanNpsn));
          }
        } catch {
          // Non-critical cleanup
        }
      })
    );
  }

  return { deleted, failed };
}

// =============================================================================
// FULL PROVINCE DATABASE SNAPSHOT (FOR 7-SHEET GOOGLE SPREADSHEET DATABASE SYNC)
// =============================================================================

export interface FullProvinceDatabase {
  schools: School[];
  students: { school: School; item: Student }[];
  buildings: { school: School; item: Building }[];
  equipment: { school: School; item: Equipment }[];
  proposals: { school: School; item: Proposal }[];
  extracurriculars: { school: School; item: Extracurricular }[];
  metrics: SchoolDashboardMetrics[];
}

export async function loadFullProvinceDatabase(
  schools: School[],
  currentUid: string,
  isAdmin: boolean
): Promise<FullProvinceDatabase> {
  const students: { school: School; item: Student }[] = [];
  const buildings: { school: School; item: Building }[] = [];
  const equipment: { school: School; item: Equipment }[] = [];
  const proposals: { school: School; item: Proposal }[] = [];
  const extracurriculars: { school: School; item: Extracurricular }[] = [];
  const metrics: SchoolDashboardMetrics[] = [];

  const batchSize = 8;
  for (let i = 0; i < schools.length; i += batchSize) {
    const slice = schools.slice(i, i + batchSize);
    const settled = await Promise.all(
      slice.map(async (school) => {
        const queryOwnerId = isAdmin ? school.ownerId : currentUid;
        try {
          const bundle = await loadSchoolSubcollections(school.id, queryOwnerId, isAdmin);
          return { school, bundle };
        } catch {
          return {
            school,
            bundle: {
              students: [] as Student[],
              buildings: [] as Building[],
              equipment: [] as Equipment[],
              proposals: [] as Proposal[],
              extracurriculars: [] as Extracurricular[],
            },
          };
        }
      })
    );

    for (const { school, bundle } of settled) {
      let siswaL = 0;
      let siswaP = 0;
      let siswaMampu = 0;
      let siswaKurangMampu = 0;
      let kurangMampuKip = 0;
      let kurangMampuPip = 0;
      let kurangMampuBelum = 0;

      for (const st of bundle.students) {
        students.push({ school, item: st });
        if (st.jenisKelamin === 'L') siswaL += 1;
        else siswaP += 1;
        if (st.statusEkonomi === 'Mampu') {
          siswaMampu += 1;
        } else {
          siswaKurangMampu += 1;
          if (st.statusBantuan === 'Penerima KIP') kurangMampuKip += 1;
          else if (st.statusBantuan === 'Penerima PIP') kurangMampuPip += 1;
          else kurangMampuBelum += 1;
        }
      }

      let gedungBaik = 0;
      let gedungRusakRingan = 0;
      let gedungRusakBerat = 0;
      for (const b of bundle.buildings) {
        buildings.push({ school, item: b });
        if (b.kondisi === 'Baik') gedungBaik += b.jumlahUnit;
        else if (b.kondisi === 'Rusak Ringan') gedungRusakRingan += b.jumlahUnit;
        else gedungRusakBerat += b.jumlahUnit;
      }

      let alatBaik = 0;
      let alatRusakRingan = 0;
      let alatRusakBerat = 0;
      for (const e of bundle.equipment) {
        equipment.push({ school, item: e });
        alatBaik += e.jumlahBaik;
        alatRusakRingan += e.jumlahRusakRingan;
        alatRusakBerat += e.jumlahRusakBerat;
      }

      let totalEstimasiAnggaran = 0;
      for (const p of bundle.proposals) {
        proposals.push({ school, item: p });
        totalEstimasiAnggaran += p.estimasiAnggaran;
      }

      for (const ek of bundle.extracurriculars) {
        extracurriculars.push({ school, item: ek });
      }

      const totalGedung = bundle.buildings.length;
      const totalAlat = bundle.equipment.length;
      const totalUsulan = bundle.proposals.length;
      const totalEkskul = bundle.extracurriculars.length;
      const hasOperatorInput =
        bundle.students.length > 0 ||
        totalGedung > 0 ||
        totalAlat > 0 ||
        totalUsulan > 0 ||
        totalEkskul > 0 ||
        hasSchoolIdentityInput(school);

      metrics.push({
        school,
        totalSiswa: bundle.students.length,
        siswaL,
        siswaP,
        siswaMampu,
        siswaKurangMampu,
        kurangMampuKip,
        kurangMampuPip,
        kurangMampuBelum,
        totalGedung,
        gedungBaik,
        gedungRusakRingan,
        gedungRusakBerat,
        totalAlat,
        alatBaik,
        alatRusakRingan,
        alatRusakBerat,
        totalUsulan,
        totalEstimasiAnggaran,
        totalEkskul,
        hasOperatorInput,
      });
    }
  }

  return {
    schools,
    students,
    buildings,
    equipment,
    proposals,
    extracurriculars,
    metrics,
  };
}

// =============================================================================
// REKAP MASTER SULTRA BUNDLE IMPORTER (ALL 6 TABS WITH ANTI-DOBEL INPUT)
// =============================================================================

export interface RekapMasterImportProgress {
  stage: string;
  done: number;
  total: number;
}

export interface RekapMasterImportResult {
  schoolsCreated: number;
  schoolsUpdated: number;
  schoolsSkipped: number;
  studentsAdded: number;
  buildingsAdded: number;
  equipmentAdded: number;
  proposalsAdded: number;
  ekskulsAdded: number;
  skippedDuplicates: number;
  errors: string[];
}

export interface RekapMasterBundleInput {
  schools: SchoolFormInput[];
  studentsByNpsn: Record<string, StudentInput[]>;
  buildingsByNpsn: Record<string, BuildingInput[]>;
  equipmentByNpsn: Record<string, EquipmentInput[]>;
  proposalsByNpsn: Record<string, ProposalInput[]>;
  ekskulByNpsn: Record<string, ExtracurricularInput[]>;
}

export async function importRekapMasterBundle(
  currentUid: string,
  existingSchools: School[],
  bundle: RekapMasterBundleInput,
  onProgress?: (progress: RekapMasterImportProgress) => void
): Promise<RekapMasterImportResult> {
  const result: RekapMasterImportResult = {
    schoolsCreated: 0,
    schoolsUpdated: 0,
    schoolsSkipped: 0,
    studentsAdded: 0,
    buildingsAdded: 0,
    equipmentAdded: 0,
    proposalsAdded: 0,
    ekskulsAdded: 0,
    skippedDuplicates: 0,
    errors: [],
  };

  // Selalu baca daftar sekolah terbaru dari Firestore agar anti-dobel NPSN 100% akurat
  // meskipun tombol diklik saat state dashboard masih memuat
  onProgress?.({ stage: 'Memeriksa data sekolah eksisting di database...', done: 0, total: bundle.schools.length });
  let liveSchools = existingSchools;
  try {
    liveSchools = await listSchools(currentUid, true);
  } catch {
    liveSchools = existingSchools;
  }

  // Map sekolah eksisting berdasarkan NPSN
  const schoolByNpsn = new Map<string, { id: string; ownerId: string; existing?: School }>();
  [...existingSchools, ...liveSchools].forEach((s) => {
    const clean = s.npsn.replace(/\D/g, '');
    if (clean) {
      schoolByNpsn.set(clean, { id: s.id, ownerId: s.ownerId, existing: s });
    }
  });

  // ---------------------------------------------------------------------------
  // TAHAP 1: SEKOLAH & INDEKS NPSN (WAJIB COMMIT DULU UNTUK MASTER GATE)
  // ---------------------------------------------------------------------------
  const totalSchools = bundle.schools.length;
  onProgress?.({ stage: 'Menyinkronkan Identitas Sekolah (Tab 1)', done: 0, total: totalSchools });

  const SCHOOL_CHUNK = 40; // max 80 writes per batch (schools + npsnIndex)
  for (let start = 0; start < totalSchools; start += SCHOOL_CHUNK) {
    const chunk = bundle.schools.slice(start, start + SCHOOL_CHUNK);
    const batch = writeBatch(db);
    const now = serverTimestamp();
    let chunkCreated = 0;
    let chunkUpdated = 0;
    let ops = 0;

    for (const input of chunk) {
      const cleanNpsn = clampString(input.npsn.replace(/\D/g, ''), 12);
      if (!/^[0-9]{8,12}$/.test(cleanNpsn)) continue;

      const found = schoolByNpsn.get(cleanNpsn);
      if (found?.existing) {
        const ex = found.existing;
        const isEmptyShell = !hasSchoolIdentityInput(ex);
        // Lengkapi field yang masih kosong tanpa menimpa isian operator yang sudah ada
        const mergedNamaKepsek = clampString(ex.namaKepalaSekolah || input.namaKepalaSekolah, 120);
        const mergedAlamat = clampString(ex.alamat || input.alamat, 300);
        const mergedKec = clampString(ex.kecamatan || input.kecamatan, 80);
        const mergedOp = clampString(
          (isEmptyShell ? input.namaOperator : ex.namaOperator) || input.namaOperator || ex.namaOperator,
          120
        );
        const mergedTelpOp = clampString(ex.teleponOperator || input.teleponOperator, 30);
        const mergedPenyedia = clampString(ex.penyediaInternet || input.penyediaInternet, 80);
        const mergedListrik = isEmptyShell ? input.sumberListrik : ex.sumberListrik || input.sumberListrik;
        const mergedDaya = isEmptyShell
          ? clampNumber(input.dayaListrikVa, 0, 1000000)
          : ex.dayaListrikVa > 0
          ? ex.dayaListrikVa
          : clampNumber(input.dayaListrikVa, 0, 1000000);
        const mergedInternet = isEmptyShell ? input.aksesInternet : ex.aksesInternet || input.aksesInternet;
        const mergedSpeed = isEmptyShell
          ? clampNumber(input.kecepatanInternetMbps, 0, 10000)
          : ex.kecepatanInternetMbps > 0
          ? ex.kecepatanInternetMbps
          : clampNumber(input.kecepatanInternetMbps, 0, 10000);
        const mergedCatatan = clampString(ex.catatanVerifikasi || input.catatanVerifikasi, 500);
        const mergedStatus = ex.statusPendataan === 'verified' ? 'verified' : 'submitted';

        const needsUpdate =
          mergedNamaKepsek !== ex.namaKepalaSekolah ||
          mergedAlamat !== ex.alamat ||
          mergedKec !== ex.kecamatan ||
          mergedOp !== ex.namaOperator ||
          mergedTelpOp !== ex.teleponOperator ||
          mergedPenyedia !== ex.penyediaInternet ||
          mergedListrik !== ex.sumberListrik ||
          mergedDaya !== ex.dayaListrikVa ||
          mergedInternet !== ex.aksesInternet ||
          mergedSpeed !== ex.kecepatanInternetMbps ||
          mergedCatatan !== ex.catatanVerifikasi ||
          mergedStatus !== ex.statusPendataan;

        if (needsUpdate) {
          batch.update(doc(db, 'schools', ex.id), {
            npsn: cleanNpsn,
            namaSekolah: clampString(ex.namaSekolah || input.namaSekolah, 160),
            jenjang: ex.jenjang,
            statusSekolah: ex.statusSekolah,
            kabupatenKota: clampString(ex.kabupatenKota || input.kabupatenKota, 80),
            kecamatan: mergedKec,
            alamat: mergedAlamat,
            kodePos: clampString(ex.kodePos || input.kodePos, 10),
            namaKepalaSekolah: mergedNamaKepsek,
            nipKepalaSekolah: clampString(ex.nipKepalaSekolah || input.nipKepalaSekolah, 30),
            teleponSekolah: clampString(ex.teleponSekolah || input.teleponSekolah, 30),
            emailSekolah: clampString(ex.emailSekolah || input.emailSekolah, 150),
            namaOperator: mergedOp,
            teleponOperator: mergedTelpOp,
            akreditasi: ex.akreditasi,
            kurikulum: ex.kurikulum,
            sumberListrik: mergedListrik,
            dayaListrikVa: mergedDaya,
            aksesInternet: mergedInternet,
            kecepatanInternetMbps: mergedSpeed,
            penyediaInternet: mergedPenyedia,
            sumberAir: ex.sumberAir || input.sumberAir,
            luasTanahM2: ex.luasTanahM2,
            statusTanah: clampString(
              isEmptyShell ? input.statusTanah : ex.statusTanah || input.statusTanah,
              100
            ),
            statusPendataan: mergedStatus,
            catatanVerifikasi: mergedCatatan,
            updatedAt: now,
          });
          chunkUpdated += 1;
          ops += 1;
        } else {
          result.schoolsSkipped += 1;
        }
      } else {
        const id = generateDocId('sch');
        batch.set(doc(db, 'schools', id), {
          ownerId: currentUid,
          npsn: cleanNpsn,
          namaSekolah: clampString(input.namaSekolah, 160),
          jenjang: input.jenjang,
          statusSekolah: input.statusSekolah,
          kabupatenKota: clampString(input.kabupatenKota, 80),
          kecamatan: clampString(input.kecamatan, 80),
          alamat: clampString(input.alamat, 300),
          kodePos: clampString(input.kodePos, 10),
          namaKepalaSekolah: clampString(input.namaKepalaSekolah, 120),
          nipKepalaSekolah: clampString(input.nipKepalaSekolah, 30),
          teleponSekolah: clampString(input.teleponSekolah, 30),
          emailSekolah: clampString(input.emailSekolah, 150),
          namaOperator: clampString(input.namaOperator, 120),
          teleponOperator: clampString(input.teleponOperator, 30),
          akreditasi: input.akreditasi,
          kurikulum: input.kurikulum,
          sumberListrik: input.sumberListrik,
          dayaListrikVa: clampNumber(input.dayaListrikVa, 0, 1000000),
          aksesInternet: input.aksesInternet,
          kecepatanInternetMbps: clampNumber(input.kecepatanInternetMbps, 0, 10000),
          penyediaInternet: clampString(input.penyediaInternet, 80),
          sumberAir: input.sumberAir,
          luasTanahM2: clampNumber(input.luasTanahM2, 0, 5000000),
          statusTanah: clampString(input.statusTanah, 100),
          statusPendataan: 'submitted',
          catatanVerifikasi: clampString(input.catatanVerifikasi, 500),
          createdAt: now,
          updatedAt: now,
        });
        // Pastikan indeks NPSN terdaftar untuk cegah dobel lintas operator
        const reg = await checkNpsnRegistry(cleanNpsn);
        if (!reg) {
          batch.set(doc(db, 'npsnIndex', cleanNpsn), {
            npsn: cleanNpsn,
            schoolId: id,
            ownerId: currentUid,
            namaSekolah: clampString(input.namaSekolah, 160),
            kabupatenKota: clampString(input.kabupatenKota, 80),
            createdAt: now,
            updatedAt: now,
          });
          ops += 1;
        }
        schoolByNpsn.set(cleanNpsn, { id, ownerId: currentUid });
        chunkCreated += 1;
        ops += 1;
      }
    }

    if (ops > 0) {
      try {
        await batch.commit();
        result.schoolsCreated += chunkCreated;
        result.schoolsUpdated += chunkUpdated;
      } catch (err) {
        result.errors.push(
          `Batch sekolah (${start + 1}-${Math.min(start + chunk.length, totalSchools)}): ${
            err instanceof Error ? err.message : 'Gagal menyimpan'
          }`
        );
      }
    }

    onProgress?.({
      stage: 'Menyinkronkan Identitas Sekolah (Tab 1)',
      done: Math.min(start + chunk.length, totalSchools),
      total: totalSchools,
    });
  }

  // Helper commit operasi subkoleksi per 180 dokumen agar cepat & aman
  type PendingWrite = {
    path: string[];
    payload: Record<string, unknown>;
    kind: 'student' | 'building' | 'equipment' | 'proposal' | 'ekskul';
  };
  const pendingWrites: PendingWrite[] = [];

  // Kumpulkan semua NPSN yang punya data subkoleksi untuk dicek anti-dobelnya sekali saja
  const npsnsWithSubs = Array.from(
    new Set([
      ...Object.keys(bundle.studentsByNpsn),
      ...Object.keys(bundle.buildingsByNpsn),
      ...Object.keys(bundle.equipmentByNpsn),
      ...Object.keys(bundle.proposalsByNpsn),
      ...Object.keys(bundle.ekskulByNpsn),
    ])
  );

  onProgress?.({
    stage: 'Memeriksa anti-dobel pada subkoleksi (Tab 2–6)',
    done: 0,
    total: npsnsWithSubs.length,
  });

  const allowedKondisiEkskul = new Set(['', 'Baik', 'Rusak Ringan', 'Rusak Berat', 'Tidak Ada']);
  const allowedTindakLanjut = new Set([
    '',
    'Pengadaan Baru',
    'Perbaikan',
    'Penambahan',
    'Penggantian',
  ]);

  let checkedCount = 0;
  for (const npsn of npsnsWithSubs) {
    const target = schoolByNpsn.get(npsn);
    if (!target) {
      checkedCount += 1;
      continue;
    }

    // Muat subkoleksi eksisting sekolah ini untuk deduplikasi 100% akurat
    let existingSub: SchoolBundle = {
      students: [],
      buildings: [],
      equipment: [],
      proposals: [],
      extracurriculars: [],
    };
    try {
      existingSub = await loadSchoolSubcollections(target.id, target.ownerId, true);
    } catch {
      // Tetap lanjut jika subkoleksi belum ada
    }

    // --- Tab 2: Siswa ---
    const incomingStudents = bundle.studentsByNpsn[npsn] || [];
    if (incomingStudents.length > 0) {
      const seenNisn = new Set(existingSub.students.map((s) => normalizeDuplicateKey(s.nisn)));
      const seenNameDob = new Set(
        existingSub.students.map(
          (s) => `${normalizeDuplicateKey(s.nama)}|${normalizeDuplicateKey(s.tanggalLahir)}`
        )
      );
      for (const st of incomingStudents) {
        const cleanNisn = clampString(st.nisn.replace(/[^0-9A-Za-z-]/g, ''), 20) || '0000000000';
        const kNisn = normalizeDuplicateKey(cleanNisn);
        const kName = `${normalizeDuplicateKey(st.nama)}|${normalizeDuplicateKey(st.tanggalLahir)}`;
        if (seenNisn.has(kNisn) || seenNameDob.has(kName)) {
          result.skippedDuplicates += 1;
          continue;
        }
        seenNisn.add(kNisn);
        seenNameDob.add(kName);
        pendingWrites.push({
          path: ['schools', target.id, 'students', generateDocId('sis')],
          kind: 'student',
          payload: {
            ownerId: target.ownerId,
            schoolId: target.id,
            nisn: cleanNisn,
            nama: clampString(st.nama, 140),
            jenisKelamin: st.jenisKelamin,
            tanggalLahir: clampString(st.tanggalLahir, 20),
            kelas: clampString(st.kelas, 60),
            statusEkonomi: st.statusEkonomi,
            statusBantuan: st.statusBantuan,
          },
        });
      }
    }

    // --- Tab 3: Gedung / Ruang ---
    const incomingBuildings = bundle.buildingsByNpsn[npsn] || [];
    if (incomingBuildings.length > 0) {
      const seenBld = new Set(
        existingSub.buildings.map(
          (b) =>
            `${normalizeDuplicateKey(b.namaGedung)}|${normalizeDuplicateKey(b.jenisRuang)}|${normalizeDuplicateKey(b.kondisi)}`
        )
      );
      for (const b of incomingBuildings) {
        const key = `${normalizeDuplicateKey(b.namaGedung)}|${normalizeDuplicateKey(b.jenisRuang)}|${normalizeDuplicateKey(b.kondisi)}`;
        if (seenBld.has(key)) {
          result.skippedDuplicates += 1;
          continue;
        }
        seenBld.add(key);
        pendingWrites.push({
          path: ['schools', target.id, 'buildings', generateDocId('gdg')],
          kind: 'building',
          payload: {
            ownerId: target.ownerId,
            schoolId: target.id,
            kodeGedung: clampString(b.kodeGedung, 40),
            namaGedung: clampString(b.namaGedung, 120),
            jenisRuang: clampString(b.jenisRuang, 80),
            jumlahUnit: clampNumber(b.jumlahUnit, 1, 500),
            luasM2: clampNumber(b.luasM2, 0, 100000),
            tahunBangun: clampNumber(b.tahunBangun, 1945, 2035),
            kondisi: b.kondisi,
            keterangan: clampString(b.keterangan, 400),
          },
        });
      }
    }

    // --- Tab 4: Peralatan ---
    const incomingEquipment = bundle.equipmentByNpsn[npsn] || [];
    if (incomingEquipment.length > 0) {
      const seenEq = new Set(
        existingSub.equipment.map(
          (e) => `${normalizeDuplicateKey(e.namaGedung)}|${normalizeDuplicateKey(e.namaAlat)}`
        )
      );
      for (const e of incomingEquipment) {
        const namaGedung = clampString(e.namaGedung || 'Umum / Seluruh Sekolah', 120);
        const key = `${normalizeDuplicateKey(namaGedung)}|${normalizeDuplicateKey(e.namaAlat)}`;
        if (seenEq.has(key)) {
          result.skippedDuplicates += 1;
          continue;
        }
        seenEq.add(key);
        const baik = clampNumber(e.jumlahBaik, 0, 100000);
        const ringan = clampNumber(e.jumlahRusakRingan, 0, 100000);
        const berat = clampNumber(e.jumlahRusakBerat, 0, 100000);
        pendingWrites.push({
          path: ['schools', target.id, 'equipment', generateDocId('alt')],
          kind: 'equipment',
          payload: {
            ownerId: target.ownerId,
            schoolId: target.id,
            buildingId: clampString(e.buildingId, 128),
            namaGedung,
            namaAlat: clampString(e.namaAlat, 140),
            kategoriAlat: clampString(e.kategoriAlat, 80),
            jumlahBaik: baik,
            jumlahRusakRingan: ringan,
            jumlahRusakBerat: berat,
            kondisiDominan: computeDominantCondition(baik, ringan, berat),
            tahunPerolehan: clampNumber(e.tahunPerolehan, 1970, 2035),
            sumberDana: clampString(e.sumberDana, 60),
            keterangan: clampString(e.keterangan, 400),
          },
        });
      }
    }

    // --- Tab 5: Usulan Kebutuhan ---
    const incomingProposals = bundle.proposalsByNpsn[npsn] || [];
    if (incomingProposals.length > 0) {
      const seenProp = new Set(
        existingSub.proposals.map(
          (p) => `${normalizeDuplicateKey(p.jenisUsulan)}|${normalizeDuplicateKey(p.namaUsulan)}`
        )
      );
      for (const p of incomingProposals) {
        const key = `${normalizeDuplicateKey(p.jenisUsulan)}|${normalizeDuplicateKey(p.namaUsulan)}`;
        if (seenProp.has(key)) {
          result.skippedDuplicates += 1;
          continue;
        }
        seenProp.add(key);
        pendingWrites.push({
          path: ['schools', target.id, 'proposals', generateDocId('usl')],
          kind: 'proposal',
          payload: {
            ownerId: target.ownerId,
            schoolId: target.id,
            jenisUsulan: p.jenisUsulan,
            namaUsulan: clampString(p.namaUsulan, 160),
            jenisPengadaan: clampString(p.jenisPengadaan, 80),
            jumlah: clampNumber(p.jumlah, 1, 100000),
            satuan: clampString(p.satuan, 30),
            prioritas: p.prioritas,
            estimasiAnggaran: clampNumber(p.estimasiAnggaran, 0, 100000000000),
            alasanKebutuhan: clampString(p.alasanKebutuhan, 600),
            statusUsulan: p.statusUsulan,
            catatanDinas: clampString(p.catatanDinas, 400),
          },
        });
      }
    }

    // --- Tab 6: Ekstrakurikuler ---
    const incomingEkskuls = bundle.ekskulByNpsn[npsn] || [];
    if (incomingEkskuls.length > 0) {
      const seenEk = new Set(
        existingSub.extracurriculars.map((ek) => normalizeDuplicateKey(ek.namaEkskul))
      );
      for (const ek of incomingEkskuls) {
        const key = normalizeDuplicateKey(ek.namaEkskul);
        if (seenEk.has(key)) {
          result.skippedDuplicates += 1;
          continue;
        }
        seenEk.add(key);
        const kondisiSarpras = allowedKondisiEkskul.has(ek.kondisiSarpras ?? '')
          ? (ek.kondisiSarpras ?? '')
          : '';
        const tindakLanjut = allowedTindakLanjut.has(ek.tindakLanjut ?? '')
          ? (ek.tindakLanjut ?? '')
          : '';
        pendingWrites.push({
          path: ['schools', target.id, 'extracurriculars', generateDocId('eks')],
          kind: 'ekskul',
          payload: {
            ownerId: target.ownerId,
            schoolId: target.id,
            namaEkskul: clampString(ek.namaEkskul, 120),
            kategori: clampString(ek.kategori, 80),
            pembina: clampString(ek.pembina, 120),
            jumlahPesertaL: clampNumber(ek.jumlahPesertaL, 0, 5000),
            jumlahPesertaP: clampNumber(ek.jumlahPesertaP, 0, 5000),
            jadwalLatihan: clampString(ek.jadwalLatihan, 120),
            statusAktif: ek.statusAktif,
            prestasiTerakhir: clampString(ek.prestasiTerakhir, 300),
            sarprasTersedia: clampString(ek.sarprasTersedia ?? '', 200),
            jumlahAda: clampNumber(ek.jumlahAda ?? 0, 0, 100000),
            kondisiSarpras,
            kebutuhanBelumTerpenuhi: clampString(ek.kebutuhanBelumTerpenuhi ?? '', 200),
            jumlahButuh: clampNumber(ek.jumlahButuh ?? 0, 0, 100000),
            tindakLanjut,
          },
        });
      }
    }

    checkedCount += 1;
    onProgress?.({
      stage: 'Memeriksa anti-dobel pada subkoleksi (Tab 2–6)',
      done: checkedCount,
      total: npsnsWithSubs.length,
    });
  }

  // ---------------------------------------------------------------------------
  // TAHAP 2: TULIS SEMUA SUBKOLEKSI PER SEKOLAH (1 SCHOOL PER BATCH)
  // Menghindari batas maksimal 20 panggilan get()/exists() per writeBatch di Firestore Rules
  // ---------------------------------------------------------------------------
  const totalWrites = pendingWrites.length;
  const writesBySchool = new Map<string, PendingWrite[]>();
  for (const item of pendingWrites) {
    const schoolId = item.path[1];
    const list = writesBySchool.get(schoolId) || [];
    list.push(item);
    writesBySchool.set(schoolId, list);
  }

  let committedCount = 0;
  const SUB_CHUNK = 150;
  for (const [schoolId, schoolWrites] of writesBySchool.entries()) {
    for (let start = 0; start < schoolWrites.length; start += SUB_CHUNK) {
      const chunk = schoolWrites.slice(start, start + SUB_CHUNK);
      const batch = writeBatch(db);
      const now = serverTimestamp();

      for (const item of chunk) {
        const [c1, d1, c2, d2] = item.path;
        batch.set(doc(db, c1, d1, c2, d2), {
          ...item.payload,
          createdAt: now,
          updatedAt: now,
        });
      }

      try {
        await batch.commit();
        for (const item of chunk) {
          if (item.kind === 'student') result.studentsAdded += 1;
          else if (item.kind === 'building') result.buildingsAdded += 1;
          else if (item.kind === 'equipment') result.equipmentAdded += 1;
          else if (item.kind === 'proposal') result.proposalsAdded += 1;
          else if (item.kind === 'ekskul') result.ekskulsAdded += 1;
        }
      } catch (err) {
        result.errors.push(
          `Sekolah ${schoolId} (${start + 1}-${Math.min(start + chunk.length, schoolWrites.length)}): ${
            err instanceof Error ? err.message : 'Gagal menyimpan'
          }`
        );
      }

      committedCount += chunk.length;
      onProgress?.({
        stage: 'Menyimpan Data Siswa, Gedung, Peralatan, Usulan & Ekskul',
        done: committedCount,
        total: totalWrites,
      });
    }
  }

  return result;
}




