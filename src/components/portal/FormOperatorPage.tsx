import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  School as SchoolIcon,
  Search,
  ShieldCheck,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  computeRekapSiswa,
  createDefaultGedungRows,
  createDefaultIdentitas,
  EkstrakurikulerRow,
  GedungRuangRow,
  generateRowId,
  getKelasOptionsByJenjang,
  getSumberTabelPeralatanByJenjang,
  IdentitasSekolahData,
  JenisKelamin,
  Jenjang,
  JENIS_KONEKSI_OPTIONS,
  JENJANG_LIST,
  KABUPATEN_KOTA_SULTRA_RESMI,
  KONDISI_EKSKUL_OPTIONS,
  KondisiEkskul,
  LayananInternet,
  PartisipasiBosp,
  PeralatanRow,
  PortalSchoolRecord,
  PRIORITAS_KEBUTUHAN_OPTIONS,
  PrioritasKebutuhan,
  RekapSiswaSummary,
  SiswaIndividuRow,
  STATUS_KEPEMILIKAN_OPTIONS,
  StatusBantuanSiswa,
  StatusKeluarga,
  StatusSekolah,
  SUMBER_LISTRIK_OPTIONS,
  TINDAK_LANJUT_OPTIONS,
  TindakLanjutEkskul,
  UsulanKebutuhanRow,
} from '../../types/portal';
import {
  AnnouncementConfig,
  bulkImportStudentsToPortal,
  changeOperatorAccountPassword,
  downloadStudentExcelTemplate,
  getPortalSchoolByNpsn,
  getSavedOperatorSession,
  OperatorSession,
  parseStudentImportFile,
  resetOperatorAccountPasswordByAdmin,
  savePortalSchoolRecord,
  verifyOperatorLogin,
} from '../../services/portalDataService';
import { formatNumber } from '../../utils/exportUtils';
import {
  downloadEkskulExcelTemplate,
  downloadGedungExcelTemplate,
  downloadIdentitasExcelTemplate,
  downloadPeralatanExcelTemplate,
  downloadUsulanExcelTemplate,
  parseEkskulImportFile,
  parseGedungImportFile,
  parseIdentitasImportFile,
  parsePeralatanImportFile,
  parseUsulanImportFile,
} from '../../utils/operatorTabExcel';
import { AnnouncementTicker } from './AnnouncementTicker';

type FormTabId = 'identitas' | 'siswa' | 'gedung' | 'peralatan' | 'usulan' | 'ekskul';

function getNisnValidationError(rawNisn: string): string | null {
  const trimmed = (rawNisn || '').trim();
  if (!trimmed) return 'NISN kosong (wajib 10 digit angka)';
  if (!/^\d+$/.test(trimmed)) return 'Wajib angka saja (tanpa huruf/simbol)';
  if (trimmed.length < 10) return `Kurang (${trimmed.length}/10 digit)`;
  if (trimmed.length > 10) return `Lebih (${trimmed.length}/10 digit)`;
  return null;
}

interface FormOperatorPageProps {
  initialJenjang?: Jenjang;
  initialNpsn?: string;
  operatorSession: OperatorSession | null;
  isDefaultOperatorPassword?: boolean;
  onOperatorSessionUpdated?: (session: OperatorSession) => void;
  onLogoutOperator: () => void;
  isAdmin: boolean;
  authUser: User | null;
  announcement: AnnouncementConfig;
  onSignInGoogle: () => Promise<User | null>;
  onDataChanged: (savedRecord?: PortalSchoolRecord) => Promise<void> | void;
  onNavigateDashboard: () => void;
  setGlobalLoading: (loading: boolean, message?: string) => void;
  onActiveSectionChange?: (sectionLabel: string) => void;
}

const FORM_TAB_LABELS: Record<FormTabId, string> = {
  identitas: 'Identitas Sekolah',
  siswa: 'Data Siswa',
  gedung: 'Gedung & Ruang',
  peralatan: 'Peralatan',
  usulan: 'Usulan Kebutuhan',
  ekskul: 'Ekstrakurikuler',
};

export function FormOperatorPage({
  initialJenjang,
  initialNpsn,
  operatorSession,
  isDefaultOperatorPassword = false,
  onOperatorSessionUpdated,
  onLogoutOperator,
  isAdmin,
  authUser,
  announcement,
  onSignInGoogle,
  onDataChanged,
  onNavigateDashboard,
  setGlobalLoading,
  onActiveSectionChange,
}: FormOperatorPageProps) {
  const isLockedOperator = Boolean(!isAdmin && operatorSession);
  const isNewUnregisteredOperator = Boolean(
    isLockedOperator && operatorSession && operatorSession.isRegisteredInDatabase === false
  );
  const [activeTab, setActiveTab] = useState<FormTabId>('identitas');

  useEffect(() => {
    if (!isAdmin && operatorSession && onActiveSectionChange) {
      onActiveSectionChange(FORM_TAB_LABELS[activeTab] || 'Identitas Sekolah');
    }
  }, [activeTab, isAdmin, operatorSession, onActiveSectionChange]);

  const ensureGoogleSignedIn = useCallback(async (): Promise<boolean> => {
    if (authUser?.emailVerified) return true;
    try {
      const signed = await onSignInGoogle();
      if (signed?.emailVerified) return true;
      setStatusAlert({
        type: 'error',
        text: 'Akun Google Anda belum terverifikasi. Gunakan akun Google aktif untuk menyimpan data ke database cloud.',
      });
      return false;
    } catch {
      setStatusAlert({
        type: 'error',
        text: 'Silakan masuk dengan akun Google terlebih dahulu untuk menyimpan data ke database cloud.',
      });
      return false;
    }
  }, [authUser, onSignInGoogle]);

  // Identitas & Blok Utama (otomatis terisi dari sesi login operator bila aktif)
  const [identitas, setIdentitas] = useState<IdentitasSekolahData>(() =>
    createDefaultIdentitas(
      isLockedOperator && operatorSession
        ? operatorSession.jenjang
        : initialJenjang || 'SMA',
      isLockedOperator && operatorSession
        ? operatorSession.npsn
        : initialNpsn || '',
      isLockedOperator && operatorSession ? operatorSession.namaSekolah : '',
      isLockedOperator && operatorSession ? operatorSession.kabupatenKota : 'Kota Kendari',
      isLockedOperator && operatorSession ? operatorSession.statusSekolah : 'Negeri'
    )
  );
  const [siswa, setSiswa] = useState<SiswaIndividuRow[]>([]);
  const [savedRekapSiswa, setSavedRekapSiswa] = useState<RekapSiswaSummary | null>(null);
  const [studentsLockedByAuth, setStudentsLockedByAuth] = useState(false);
  const [gedung, setGedung] = useState<GedungRuangRow[]>(() => createDefaultGedungRows());
  const [peralatan, setPeralatan] = useState<PeralatanRow[]>([]);
  const [usulan, setUsulan] = useState<UsulanKebutuhanRow[]>([]);
  const [ekskul, setEkskul] = useState<EkstrakurikulerRow[]>([]);

  // Password Operator Sekolah
  const [schoolHasPassword, setSchoolHasPassword] = useState(false);
  const [operatorPasswordInput, setOperatorPasswordInput] = useState('');
  const [enablePasswordOnSave, setEnablePasswordOnSave] = useState(false);
  const [newPasswordOnSave, setNewPasswordOnSave] = useState('');
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [oldPassField, setOldPassField] = useState('');
  const [newPassField, setNewPassField] = useState('');
  const [confirmPassField, setConfirmPassField] = useState('');
  const [passModalMessage, setPassModalMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Status feedback global form
  const [statusAlert, setStatusAlert] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Popup sukses terkirim
  const [saveSuccessPopup, setSaveSuccessPopup] = useState<{
    namaSekolah: string;
    npsn: string;
    jenjang: Jenjang;
    kabupatenKota: string;
    totalSiswa: number;
    totalRuang: number;
    totalPeralatan: number;
    totalUsulan: number;
    totalEkskul: number;
    waktu: string;
  } | null>(null);

  // Popup gagal simpan (agar tidak terlewat di bagian atas halaman) + verifikasi ulang tanpa hilang data
  const [saveErrorPopup, setSaveErrorPopup] = useState<{
    title: string;
    message: string;
    isSessionExpired?: boolean;
    isNisnValidation?: boolean;
  } | null>(null);
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthBusy, setReauthBusy] = useState(false);
  const [reauthError, setReauthError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Tab 2: Import Excel & Input Satu per Satu + Sortir Kolom
  const studentFileRef = useRef<HTMLInputElement | null>(null);
  const studentTableSectionRef = useRef<HTMLDivElement | null>(null);
  const identitasFileRef = useRef<HTMLInputElement | null>(null);
  const gedungFileRef = useRef<HTMLInputElement | null>(null);
  const peralatanFileRef = useRef<HTMLInputElement | null>(null);
  const usulanFileRef = useRef<HTMLInputElement | null>(null);
  const ekskulFileRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [pendingExcelStudents, setPendingExcelStudents] = useState<SiswaIndividuRow[]>([]);
  const [excelFileName, setExcelFileName] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [showOnlyInvalidNisn, setShowOnlyInvalidNisn] = useState(false);
  const [singleStudentTriedSubmit, setSingleStudentTriedSubmit] = useState(false);
  const [siswaSort, setSiswaSort] = useState<{
    key:
      | 'nisn'
      | 'namaSiswa'
      | 'tanggalLahir'
      | 'jenisKelamin'
      | 'kelas'
      | 'statusKeluarga'
      | 'statusBantuan'
      | null;
    dir: 'asc' | 'desc';
  }>({ key: null, dir: 'asc' });

  const kelasOptions = useMemo(
    () => getKelasOptionsByJenjang(identitas.jenjang),
    [identitas.jenjang]
  );
  const sumberTabelOptions = useMemo(
    () => getSumberTabelPeralatanByJenjang(identitas.jenjang),
    [identitas.jenjang]
  );

  const [singleStudent, setSingleStudent] = useState<{
    nisn: string;
    namaSiswa: string;
    tanggalLahir: string;
    jenisKelamin: JenisKelamin;
    kelas: string;
    statusKeluarga: StatusKeluarga;
    statusBantuan: StatusBantuanSiswa;
  }>({
    nisn: '',
    namaSiswa: '',
    tanggalLahir: '',
    jenisKelamin: 'L',
    kelas: kelasOptions[0],
    statusKeluarga: 'Mampu',
    statusBantuan: 'Tidak',
  });

  // Pastikan opsi kelas pada input single student mengikuti perubahan jenjang
  useEffect(() => {
    setSingleStudent((prev) => ({
      ...prev,
      kelas: kelasOptions.includes(prev.kelas) ? prev.kelas : kelasOptions[0],
    }));
  }, [kelasOptions]);

  // Real-time rekap siswa (gunakan rekap tersimpan bila belum ada baris individu agar angka sekolah tidak tampil 0)
  const rekapSiswa = useMemo(() => {
    if (siswa.length > 0) return computeRekapSiswa(siswa);
    if (savedRekapSiswa && savedRekapSiswa.totalSiswa > 0) return savedRekapSiswa;
    return computeRekapSiswa([]);
  }, [siswa, savedRekapSiswa]);

  const hasRecapOnlyStudents = Boolean(
    siswa.length === 0 && !studentsLockedByAuth && savedRekapSiswa && savedRekapSiswa.totalSiswa > 0
  );

  const invalidNisnCount = useMemo(
    () => siswa.reduce((acc, s) => acc + (getNisnValidationError(s.nisn) ? 1 : 0), 0),
    [siswa]
  );

  useEffect(() => {
    if (invalidNisnCount === 0 && showOnlyInvalidNisn) {
      setShowOnlyInvalidNisn(false);
    }
  }, [invalidNisnCount, showOnlyInvalidNisn]);

  const toggleSiswaSort = (
    key:
      | 'nisn'
      | 'namaSiswa'
      | 'tanggalLahir'
      | 'jenisKelamin'
      | 'kelas'
      | 'statusKeluarga'
      | 'statusBantuan'
  ) => {
    setSiswaSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    );
  };

  const renderSiswaSortIcon = (
    key:
      | 'nisn'
      | 'namaSiswa'
      | 'tanggalLahir'
      | 'jenisKelamin'
      | 'kelas'
      | 'statusKeluarga'
      | 'statusBantuan'
  ) => {
    if (siswaSort.key !== key) {
      return <ArrowUpDown className="w-3 h-3 opacity-70 inline-block ml-1 shrink-0 align-middle" />;
    }
    return siswaSort.dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    ) : (
      <ArrowDown className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    );
  };

  const filteredSiswa = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const base = siswa.filter((s) => {
      if (showOnlyInvalidNisn && !getNisnValidationError(s.nisn)) return false;
      if (!q) return true;
      return (
        s.nisn.toLowerCase().includes(q) ||
        s.namaSiswa.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q)
      );
    });
    if (!siswaSort.key) return base;
    const key = siswaSort.key;
    const mult = siswaSort.dir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) =>
      String(a[key] || '').localeCompare(String(b[key] || ''), 'id', { numeric: true }) * mult
    );
  }, [siswa, studentSearch, showOnlyInvalidNisn, siswaSort]);

  const handleImportIdentitasExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { next, updatedFields } = await parseIdentitasImportFile(
        file,
        identitas,
        isLockedOperator
      );
      setIdentitas(next);
      setStatusAlert({
        type: 'success',
        text: `Berhasil mengimpor ${updatedFields} kolom identitas dari "${file.name}". Periksa kembali lalu klik Simpan Semua Data.`,
      });
    } catch (err) {
      setStatusAlert({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel Identitas Sekolah.',
      });
    }
  };

  const handleImportGedungExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rows = await parseGedungImportFile(file);
      setGedung(rows);
      setStatusAlert({
        type: 'success',
        text: `Berhasil mengimpor ${formatNumber(rows.length)} jenis gedung/ruang dari "${file.name}". Klik Simpan Semua Data untuk menyimpan ke database.`,
      });
    } catch (err) {
      setStatusAlert({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel Gedung & Ruang.',
      });
    }
  };

  const handleImportPeralatanExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rows = await parsePeralatanImportFile(file, identitas.jenjang);
      setPeralatan((prev) => [...prev, ...rows]);
      setStatusAlert({
        type: 'success',
        text: `Berhasil menambahkan ${formatNumber(rows.length)} baris peralatan dari "${file.name}". Klik Simpan Semua Data untuk menyimpan ke database.`,
      });
    } catch (err) {
      setStatusAlert({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel Peralatan.',
      });
    }
  };

  const handleImportUsulanExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rows = await parseUsulanImportFile(file);
      setUsulan((prev) => [...prev, ...rows]);
      setStatusAlert({
        type: 'success',
        text: `Berhasil menambahkan ${formatNumber(rows.length)} usulan kebutuhan dari "${file.name}". Klik Simpan Semua Data untuk menyimpan ke database.`,
      });
    } catch (err) {
      setStatusAlert({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel Usulan Kebutuhan.',
      });
    }
  };

  const handleImportEkskulExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rows = await parseEkskulImportFile(file);
      setEkskul((prev) => [...prev, ...rows]);
      setStatusAlert({
        type: 'success',
        text: `Berhasil menambahkan ${formatNumber(rows.length)} baris ekstrakurikuler dari "${file.name}". Klik Simpan Semua Data untuk menyimpan ke database.`,
      });
    } catch (err) {
      setStatusAlert({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel Ekstrakurikuler.',
      });
    }
  };

  // Muat data tersimpan berdasarkan NPSN + Jenjang
  const handleLoadByNpsn = useCallback(
    async (npsnRaw?: string, jenjangRaw?: Jenjang, silentIfEmpty = false) => {
      const targetNpsn = (npsnRaw ?? identitas.npsn).replace(/\D/g, '');
      const targetJenjang = jenjangRaw ?? identitas.jenjang;
      if (!targetNpsn) {
        if (!silentIfEmpty) {
          setStatusAlert({
            type: 'error',
            text: 'Masukkan 8 digit NPSN terlebih dahulu untuk memuat data tersimpan.',
          });
        }
        return;
      }
      if (targetNpsn.length < 8) {
        if (!silentIfEmpty) {
          setStatusAlert({
            type: 'error',
            text: 'NPSN harus terdiri dari 8 digit angka.',
          });
        }
        return;
      }

      setLoadError(null);
      setGlobalLoading(true, `Memuat data NPSN ${targetNpsn}...`);
      try {
        let res: Awaited<ReturnType<typeof getPortalSchoolByNpsn>>;
        try {
          res = await getPortalSchoolByNpsn(targetNpsn, targetJenjang);
        } catch {
          // Coba ulang otomatis 1x bila jaringan atau server sedang padat
          await new Promise((r) => window.setTimeout(r, 650));
          res = await getPortalSchoolByNpsn(targetNpsn, targetJenjang);
        }

        if (res.record) {
          const loadedRekap = res.record.rekapSiswa;
          const lockedByAuth =
            (res.record.studentChunkCount ?? 0) > 0 && res.record.siswa.length === 0;
          setIdentitas({ ...res.record.identitas });
          setSiswa([...res.record.siswa]);
          setSavedRekapSiswa(loadedRekap);
          setStudentsLockedByAuth(lockedByAuth);
          setLastSavedAt(res.record.updatedAt || null);
          setGedung(
            res.record.gedung.length > 0 ? [...res.record.gedung] : createDefaultGedungRows()
          );
          setPeralatan([...res.record.peralatan]);
          setUsulan([...res.record.usulan]);
          setEkskul([...res.record.ekskul]);
          setSchoolHasPassword(Boolean(res.record.passwordEnabled));
          setPendingExcelStudents([]);
          setExcelFileName(null);
          const studentSummaryText =
            res.record.siswa.length > 0
              ? `${formatNumber(res.record.siswa.length)} siswa individu`
              : lockedByAuth
                ? isAdmin
                  ? `${formatNumber(loadedRekap.totalSiswa)} siswa tersimpan — klik "Masuk Google Admin" untuk menampilkan daftar nama siswa`
                  : `${formatNumber(loadedRekap.totalSiswa)} siswa tersimpan — klik "Muat Ulang Data" atau login ulang untuk menampilkan daftar nama siswa`
                : loadedRekap.totalSiswa > 0
                  ? `${formatNumber(loadedRekap.totalSiswa)} siswa (rekap jumlah tersimpan; daftar nama individu belum diunggah)`
                  : '0 siswa';
          setStatusAlert({
            type: lockedByAuth ? 'info' : 'success',
            text: res.jenjangMismatch
              ? `Data tersimpan untuk NPSN ${targetNpsn} (${res.record.identitas.namaSekolah}) berhasil dimuat (${studentSummaryText}). Satuan pendidikan disesuaikan ke ${res.jenjangMismatch}.`
              : `Data tersimpan untuk NPSN ${targetNpsn} (${res.record.identitas.namaSekolah}) berhasil dimuat (${studentSummaryText}).`,
          });
        } else if (res.masterRef) {
          setIdentitas(
            createDefaultIdentitas(
              res.masterRef.jenjang,
              res.masterRef.npsn,
              res.masterRef.namaSekolah,
              res.masterRef.kabupatenKota,
              res.masterRef.statusSekolah
            )
          );
          setSiswa([]);
          setSavedRekapSiswa(null);
          setStudentsLockedByAuth(false);
          setLastSavedAt(null);
          setGedung(createDefaultGedungRows());
          setPeralatan([]);
          setUsulan([]);
          setEkskul([]);
          setSchoolHasPassword(false);
          setPendingExcelStudents([]);
          setExcelFileName(null);
          setStatusAlert({
            type: 'info',
            text: `NPSN ${targetNpsn} belum tersimpan di database, namun cocok dengan referensi master (${res.masterRef.namaSekolah} · ${res.masterRef.kabupatenKota}). Siap diinput sebagai data baru.`,
          });
        } else {
          setSavedRekapSiswa(null);
          setStudentsLockedByAuth(false);
          setLastSavedAt(null);
          setSchoolHasPassword(false);
          setStatusAlert({
            type: 'info',
            text: `NPSN ${targetNpsn} belum tersimpan di database maupun referensi master. Silakan lengkapi nama sekolah dan identitas untuk mendaftarkan data baru.`,
          });
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Koneksi ke server database terganggu saat memuat data sekolah.';
        setLoadError(msg);
        setStatusAlert({
          type: 'error',
          text: `Gagal memuat data tersimpan dari server (${msg}). Data di database tidak hilang — klik "Muat Ulang Data" untuk mencoba lagi sebelum mengubah formulir.`,
        });
      } finally {
        setGlobalLoading(false);
      }
    },
    [identitas.npsn, identitas.jenjang, isAdmin, setGlobalLoading]
  );

  // Auto-load ketika dipanggil via URL atau sesi login operator
  const lastLoadedParamRef = useRef<string>('');
  useEffect(() => {
    const clean = (
      isLockedOperator && operatorSession ? operatorSession.npsn : initialNpsn || ''
    ).replace(/\D/g, '');
    const targetJenjang =
      isLockedOperator && operatorSession ? operatorSession.jenjang : initialJenjang;
    const key = `${targetJenjang || ''}|${clean}`;
    if (clean.length === 8 && key !== lastLoadedParamRef.current) {
      lastLoadedParamRef.current = key;
      void handleLoadByNpsn(clean, targetJenjang, true);
    }
  }, [isLockedOperator, operatorSession, initialNpsn, initialJenjang, handleLoadByNpsn]);

  // Jika daftar siswa individu sebelumnya tertahan karena sesi Google Admin belum aktif, muat ulang otomatis begitu akun Google Admin terverifikasi
  useEffect(() => {
    const clean = identitas.npsn.replace(/\D/g, '');
    if (isAdmin && authUser?.emailVerified && studentsLockedByAuth && clean.length === 8) {
      void handleLoadByNpsn(clean, identitas.jenjang, true);
    }
  }, [isAdmin, authUser?.emailVerified, studentsLockedByAuth, identitas.npsn, identitas.jenjang, handleLoadByNpsn]);

  const handleJenjangChange = (nextJenjang: Jenjang) => {
    setIdentitas((prev) => ({ ...prev, jenjang: nextJenjang }));
    // Perbarui sumber tabel peralatan jika tidak lagi valid
    const allowedSources = getSumberTabelPeralatanByJenjang(nextJenjang);
    setPeralatan((prev) =>
      prev.map((row) =>
        allowedSources.includes(row.sumberTabel)
          ? row
          : { ...row, sumberTabel: allowedSources[0] }
      )
    );
  };

  // ===========================================================================
  // HANDLERS TAB 2: SISWA & EXCEL IMPORT
  // ===========================================================================
  const handleStudentExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setGlobalLoading(true, `Membaca file ${file.name}...`);
    try {
      const parsed = await parseStudentImportFile(file, identitas.jenjang);
      setPendingExcelStudents(parsed.rows);
      setExcelFileName(file.name);

      // Langsung tampilkan preview ke tabel siswa sesuai mode import
      if (importMode === 'replace') {
        setSiswa(parsed.rows);
      } else {
        setSiswa((prev) => {
          const seen = new Set(prev.map((s) => s.nisn.trim().toLowerCase()).filter(Boolean));
          const toAdd = parsed.rows.filter((s) => {
            const k = s.nisn.trim().toLowerCase();
            if (k && seen.has(k)) return false;
            if (k) seen.add(k);
            return true;
          });
          return [...prev, ...toAdd];
        });
      }

      const invalidUploadedCount = parsed.rows.filter(
        (s) => getNisnValidationError(s.nisn) !== null
      ).length;

      if (invalidUploadedCount > 0) {
        setShowOnlyInvalidNisn(true);
        setStatusAlert({
          type: 'error',
          text: `File "${file.name}" terbaca (${formatNumber(parsed.rows.length)} siswa), namun ditemukan ${formatNumber(invalidUploadedCount)} baris dengan NISN tidak sesuai (kurang/lebih dari 10 digit atau bukan angka). Kolom yang tidak sesuai ditandai merah — perbaiki terlebih dahulu sebelum menyimpan data.`,
        });
      } else {
        setShowOnlyInvalidNisn(false);
        setStatusAlert({
          type: 'info',
          text: `Berhasil membaca ${formatNumber(parsed.rows.length)} baris siswa dari "${file.name}"${
            parsed.skippedInvalid > 0 ? ` (${parsed.skippedInvalid} baris kosong dilewati)` : ''
          }. Pratinjau telah dimasukkan ke tabel siswa. Klik "Import Langsung ke Database" atau tombol Simpan Utama untuk menyimpan permanen.`,
        });
      }
    } catch (err) {
      setStatusAlert({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV siswa.',
      });
    } finally {
      setGlobalLoading(false);
    }
  };

  const handleImportStudentsDirectToDb = async () => {
    const sourceRows = siswa;
    if (sourceRows.length === 0) {
      setStatusAlert({
        type: 'error',
        text: 'Belum ada data siswa di tabel atau file Excel untuk diimpor ke database.',
      });
      return;
    }

    const invalidRows = sourceRows.filter((s) => getNisnValidationError(s.nisn) !== null);
    if (invalidRows.length > 0) {
      setActiveTab('siswa');
      setShowOnlyInvalidNisn(true);
      setStatusAlert({
        type: 'error',
        text: `Data siswa tidak dapat disimpan! Ditemukan ${formatNumber(invalidRows.length)} siswa dengan NISN tidak sesuai (kurang/lebih dari 10 digit atau bukan angka). Perbaiki semua kolom NISN yang ditandai merah terlebih dahulu.`,
      });
      setTimeout(() => {
        studentTableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
      return;
    }

    if (!/^[0-9]{8}$/.test(identitas.npsn.replace(/\D/g, '')) || !identitas.namaSekolah.trim()) {
      setStatusAlert({
        type: 'error',
        text: 'Isi Satuan Pendidikan, NPSN (8 digit), dan Nama Sekolah terlebih dahulu.',
      });
      return;
    }

    if (isAdmin && !(await ensureGoogleSignedIn())) return;

    const normalizedSourceRows = sourceRows.map((s) => ({
      ...s,
      nisn: s.nisn.trim(),
    }));

    setGlobalLoading(true, 'Mengimpor daftar siswa ke database...');
    try {
      const res = await bulkImportStudentsToPortal(
        identitas.npsn,
        normalizedSourceRows,
        importMode,
        identitas,
        {
          operatorPasswordInput,
          isAdmin,
          useCurrentFormTabs: true,
          currentGedung: gedung,
          currentPeralatan: peralatan,
          currentUsulan: usulan,
          currentEkskul: ekskul,
        }
      );
      if (!res.ok) {
        setStatusAlert({ type: 'error', text: res.error || 'Gagal mengimpor siswa.' });
        return;
      }
      if (res.record) {
        setIdentitas({ ...res.record.identitas });
        setSiswa([...res.record.siswa]);
        setSavedRekapSiswa(res.record.rekapSiswa);
        setStudentsLockedByAuth(false);
        setLastSavedAt(res.record.updatedAt || new Date().toISOString());
        setLoadError(null);
      }
      setPendingExcelStudents([]);
      setExcelFileName(null);
      await onDataChanged(res.record);
      setStatusAlert({
        type: 'success',
        text: `Import siswa berhasil: ${formatNumber(res.addedCount)} siswa masuk ke database${
          res.skippedCount > 0 ? ` (${formatNumber(res.skippedCount)} NISN ganda dilewati)` : ''
        }.`,
      });
    } catch (err) {
      setStatusAlert({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengimpor data siswa ke database.',
      });
    } finally {
      setGlobalLoading(false);
    }
  };

  const handleAddSingleStudentToList = () => {
    const trimmedNisn = singleStudent.nisn.trim();
    const nisnErr = getNisnValidationError(trimmedNisn);
    if (nisnErr) {
      setSingleStudentTriedSubmit(true);
      setStatusAlert({
        type: 'error',
        text: `NISN tidak valid (${nisnErr}). NISN wajib terdiri dari tepat 10 digit angka (contoh: 0098201778).`,
      });
      return;
    }
    if (!singleStudent.namaSiswa.trim()) {
      setSingleStudentTriedSubmit(true);
      setStatusAlert({ type: 'error', text: 'Nama Siswa wajib diisi.' });
      return;
    }
    const existsIdx = siswa.findIndex(
      (s) => s.nisn.trim().toLowerCase() === trimmedNisn.toLowerCase()
    );
    const nextRow: SiswaIndividuRow = {
      id: existsIdx >= 0 ? siswa[existsIdx].id : generateRowId('sis'),
      ...singleStudent,
      nisn: trimmedNisn,
      namaSiswa: singleStudent.namaSiswa.trim(),
    };
    if (existsIdx >= 0) {
      setSiswa((prev) => prev.map((r, i) => (i === existsIdx ? nextRow : r)));
    } else {
      setSiswa((prev) => [...prev, nextRow]);
    }
    setSingleStudentTriedSubmit(false);
    setSingleStudent({
      nisn: '',
      namaSiswa: '',
      tanggalLahir: '',
      jenisKelamin: 'L',
      kelas: kelasOptions[0],
      statusKeluarga: 'Mampu',
      statusBantuan: 'Tidak',
    });
    setStatusAlert({
      type: 'info',
      text: `Siswa ${nextRow.namaSiswa} (${nextRow.nisn}) ditambahkan ke daftar pratinjau.`,
    });
  };

  // ===========================================================================
  // HANDLER SIMPAN UTAMA SELURUH 6 TAB
  // ===========================================================================
  const handleSaveAll = async () => {
    const cleanNpsn = identitas.npsn.replace(/\D/g, '');
    if (!identitas.jenjang) {
      const msg = 'Pilih Satuan Pendidikan (SMA / SMK / SLB).';
      setStatusAlert({ type: 'error', text: msg });
      setSaveErrorPopup({ title: 'Data Belum Lengkap', message: msg });
      return;
    }
    if (!/^[0-9]{8}$/.test(cleanNpsn)) {
      const msg = 'NPSN wajib terdiri dari 8 digit angka.';
      setStatusAlert({ type: 'error', text: msg });
      setSaveErrorPopup({ title: 'NPSN Tidak Valid', message: msg });
      return;
    }
    if (!identitas.namaSekolah.trim()) {
      const msg = 'Nama Sekolah wajib diisi.';
      setStatusAlert({ type: 'error', text: msg });
      setSaveErrorPopup({ title: 'Data Belum Lengkap', message: msg });
      return;
    }

    // Validasi ketat NISN seluruh siswa sebelum menyimpan
    const invalidSiswa = siswa.filter((s) => getNisnValidationError(s.nisn) !== null);
    if (invalidSiswa.length > 0) {
      setActiveTab('siswa');
      setShowOnlyInvalidNisn(true);
      const msg = `Penyimpanan dibatalkan! Ditemukan ${formatNumber(invalidSiswa.length)} data siswa dengan NISN tidak sesuai (kurang/lebih dari 10 digit atau bukan angka). Perbaiki kolom NISN yang ditandai merah pada Tab Data Siswa terlebih dahulu sebelum menyimpan.`;
      setStatusAlert({
        type: 'error',
        text: msg,
      });
      setSaveErrorPopup({
        title: 'NISN Siswa Belum Valid',
        message: msg,
        isNisnValidation: true,
      });
      setTimeout(() => {
        studentTableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
      return;
    }

    if (isAdmin && !(await ensureGoogleSignedIn())) return;

    const normalizedSiswa = siswa.map((s) => ({
      ...s,
      nisn: s.nisn.trim(),
    }));

    setSaveErrorPopup(null);
    setGlobalLoading(true, `Menyimpan seluruh data ${identitas.namaSekolah}...`);
    try {
      const res = await savePortalSchoolRecord(
        {
          npsn: cleanNpsn,
          identitas: { ...identitas, npsn: cleanNpsn },
          siswa: normalizedSiswa,
          gedung,
          peralatan,
          usulan,
          ekskul,
        },
        {
          operatorPasswordInput,
          isAdmin,
          enablePassword: enablePasswordOnSave,
          newPasswordToSet: newPasswordOnSave,
          preserveExistingStudents: studentsLockedByAuth && normalizedSiswa.length === 0,
        }
      );

      if (!res.ok) {
        const errMsg = res.error || 'Gagal menyimpan data sekolah.';
        const isSessionExpired =
          res.status === 401 || /sesi operator berakhir/i.test(errMsg);
        setStatusAlert({ type: 'error', text: errMsg });
        setReauthPassword('');
        setReauthError(null);
        setSaveErrorPopup({
          title: isSessionExpired ? 'Sesi Operator Perlu Diverifikasi Ulang' : 'Penyimpanan Gagal',
          message: errMsg,
          isSessionExpired: isSessionExpired && !isAdmin,
        });
        return;
      }

      if (res.record) {
        const savedRec = res.record;
        // Perbarui kunci auto-load SEBELUM memperbarui sesi operator agar perubahan jenjang tidak memicu muat ulang ganda
        lastLoadedParamRef.current = `${savedRec.identitas.jenjang}|${cleanNpsn}`;
        setIdentitas({ ...savedRec.identitas });
        if (savedRec.siswa.length > 0 || !studentsLockedByAuth) {
          setSiswa([...savedRec.siswa]);
          setStudentsLockedByAuth(false);
        }
        setGedung(
          savedRec.gedung.length > 0 ? [...savedRec.gedung] : createDefaultGedungRows()
        );
        setPeralatan([...savedRec.peralatan]);
        setUsulan([...savedRec.usulan]);
        setEkskul([...savedRec.ekskul]);
        setSavedRekapSiswa(savedRec.rekapSiswa);
        setLastSavedAt(savedRec.updatedAt || new Date().toISOString());
        setLoadError(null);
        setSchoolHasPassword(Boolean(savedRec.passwordEnabled));
        setEnablePasswordOnSave(false);
        setNewPasswordOnSave('');
        setPendingExcelStudents([]);
        setExcelFileName(null);
        if (isLockedOperator && operatorSession && onOperatorSessionUpdated) {
          onOperatorSessionUpdated({
            ...operatorSession,
            npsn: cleanNpsn,
            namaSekolah: savedRec.identitas.namaSekolah,
            jenjang: savedRec.identitas.jenjang,
            kabupatenKota: savedRec.identitas.kabupatenKota,
            statusSekolah: savedRec.identitas.statusSekolah,
            isRegisteredInDatabase: true,
          });
        }
      }

      await onDataChanged(res.record);
      const savedGedung = res.record?.gedung ?? gedung;
      const savedPeralatan = res.record?.peralatan ?? peralatan;
      const savedUsulan = res.record?.usulan ?? usulan;
      const savedEkskul = res.record?.ekskul ?? ekskul;
      const totalRuangSaved = savedGedung.reduce(
        (acc, g) => acc + g.baik + g.rusakRingan + g.rusakSedang + g.rusakBerat,
        0
      );
      setStatusAlert({
        type: 'success',
        text: `Seluruh data ${res.record?.identitas.namaSekolah || identitas.namaSekolah} (NPSN ${cleanNpsn}) berhasil disimpan dan dikirim!`,
      });
      setSaveSuccessPopup({
        namaSekolah: res.record?.identitas.namaSekolah || identitas.namaSekolah,
        npsn: cleanNpsn,
        jenjang: res.record?.identitas.jenjang || identitas.jenjang,
        kabupatenKota: res.record?.identitas.kabupatenKota || identitas.kabupatenKota,
        totalSiswa: res.record?.rekapSiswa?.totalSiswa ?? rekapSiswa.totalSiswa,
        totalRuang: totalRuangSaved,
        totalPeralatan: savedPeralatan.length,
        totalUsulan: savedUsulan.length,
        totalEkskul: savedEkskul.length,
        waktu: new Date(res.record?.updatedAt || Date.now()).toLocaleString('id-ID'),
      });
    } finally {
      setGlobalLoading(false);
    }
  };

  // Verifikasi ulang sesi operator di dalam modal tanpa kehilangan data yang sudah diketik
  const handleReauthAndRetrySave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNpsn = (operatorSession?.npsn || identitas.npsn || '').replace(/\D/g, '');
    if (!/^[0-9]{8}$/.test(cleanNpsn)) {
      setReauthError('NPSN sekolah tidak ditemukan.');
      return;
    }
    if (!reauthPassword.trim()) {
      setReauthError('Masukkan password/PIN operator sekolah Anda.');
      return;
    }
    setReauthBusy(true);
    setReauthError(null);
    try {
      const loginRes = await verifyOperatorLogin(cleanNpsn, reauthPassword.trim(), []);
      if (!loginRes.ok) {
        setReauthError(loginRes.error || 'Password/PIN salah. Silakan periksa kembali.');
        return;
      }
      if (loginRes.session && onOperatorSessionUpdated) {
        onOperatorSessionUpdated(loginRes.session);
      }
      setSaveErrorPopup(null);
      setReauthPassword('');
      await handleSaveAll();
    } finally {
      setReauthBusy(false);
    }
  };

  // Handler Modal Ganti / Reset Password Akun Operator
  const handleSubmitChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassModalMessage(null);
    if (newPassField.trim() !== confirmPassField.trim()) {
      setPassModalMessage({ type: 'error', text: 'Konfirmasi password baru tidak sama.' });
      return;
    }
    const res = await changeOperatorAccountPassword(identitas.npsn, oldPassField, newPassField);
    if (!res.ok) {
      setPassModalMessage({ type: 'error', text: res.message });
      return;
    }
    const freshSession = getSavedOperatorSession();
    if (freshSession && onOperatorSessionUpdated) {
      onOperatorSessionUpdated(freshSession);
    }
    setSchoolHasPassword(true);
    setOperatorPasswordInput(newPassField.trim());
    setOldPassField('');
    setNewPassField('');
    setConfirmPassField('');
    setPassModalMessage({ type: 'success', text: res.message });
  };

  const handleAdminResetPassword = async () => {
    if (!(await ensureGoogleSignedIn())) return;
    const res = await resetOperatorAccountPasswordByAdmin(identitas.npsn);
    setPassModalMessage({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) {
      setSchoolHasPassword(false);
      setOperatorPasswordInput('');
    }
  };

  const tabs: { id: FormTabId; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: 'identitas', label: '1. Identitas', icon: <SchoolIcon className="w-4 h-4" /> },
    {
      id: 'siswa',
      label: '2. Data Siswa & Excel',
      count: rekapSiswa.totalSiswa,
      icon: <GraduationCap className="w-4 h-4" />,
    },
    {
      id: 'gedung',
      label: '3. Gedung & Ruang',
      count: gedung.reduce(
        (acc, g) => acc + g.baik + g.rusakRingan + g.rusakSedang + g.rusakBerat,
        0
      ),
      icon: <Building2 className="w-4 h-4" />,
    },
    {
      id: 'peralatan',
      label: '4. Peralatan',
      count: peralatan.length,
      icon: <Wrench className="w-4 h-4" />,
    },
    {
      id: 'usulan',
      label: '5. Usulan Kebutuhan',
      count: usulan.length,
      icon: <ClipboardList className="w-4 h-4" />,
    },
    {
      id: 'ekskul',
      label: '6. Ekstrakurikuler',
      count: ekskul.length,
      icon: <Trophy className="w-4 h-4" />,
    },
  ];

  return (
    <div className="space-y-5 pb-24">
      {/* Header Judul Halaman Form */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#1F4E78]">
            Mode Form Input Operator · Entri &amp; Pengelolaan Data Satuan Pendidikan
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Formulir Pendataan Kondisi Pendidikan Sultra
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start md:self-auto">
          {isAdmin && !authUser?.emailVerified && (
            <button
              type="button"
              onClick={() => void ensureGoogleSignedIn()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] rounded-xl shadow-xs transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Masuk Google Admin
            </button>
          )}

          <button
            type="button"
            onClick={onNavigateDashboard}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm sm:text-[15px] font-semibold text-[#1F4E78] bg-white border-2 border-[#1F4E78]/25 hover:border-[#1F4E78] hover:bg-sky-50/70 rounded-xl shadow-xs transition-colors whitespace-nowrap"
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            Lihat Dashboard Rekap
          </button>
        </div>
      </div>

      {/* Alert Status */}
      {statusAlert && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-start justify-between gap-3 ${
            statusAlert.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : statusAlert.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-sky-50 border-sky-200 text-[#1F4E78]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {statusAlert.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{statusAlert.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusAlert(null)}
            className="text-slate-400 hover:text-slate-700 shrink-0"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Running Text Pengumuman dari Admin Dinas di Atas Akun Operator */}
      <AnnouncementTicker config={announcement} />

      {/* A. BLOK IDENTITAS SATUAN PENDIDIKAN */}
      {isLockedOperator && operatorSession ? (
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-[#1F4E78]">
                  {isNewUnregisteredOperator
                    ? 'Akun Operator Sekolah Baru'
                    : 'Akun Operator Terverifikasi'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-slate-700">
                  NPSN {identitas.npsn}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#0D6EFD]">{identitas.jenjang}</span>
                <span aria-hidden="true">·</span>
                <span>{identitas.kabupatenKota}</span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 mt-1 truncate">
                {identitas.namaSekolah.trim() || `Sekolah Baru (NPSN ${identitas.npsn})`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isNewUnregisteredOperator
                  ? 'NPSN Anda belum ada di daftar referensi master. Silakan pilih Satuan Pendidikan dan isi Nama Sekolah Anda di bawah ini, lalu lengkapi seluruh tab formulir.'
                  : 'NPSN, Nama Sekolah, dan Satuan Pendidikan otomatis terbaca dari login Anda. Silakan langsung melengkapi tab data di bawah.'}
              </p>
              {lastSavedAt ? (
                <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    Data Tersimpan di Database · Pembaruan terakhir:{' '}
                    <span className="font-mono">{new Date(lastSavedAt).toLocaleString('id-ID')}</span>
                  </span>
                </div>
              ) : loadError ? (
                <div className="mt-2 inline-flex flex-wrap items-center gap-2 text-xs font-semibold text-red-800 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                  <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>Gagal memuat data dari server.</span>
                  <button
                    type="button"
                    onClick={() => void handleLoadByNpsn(identitas.npsn, identitas.jenjang, false)}
                    className="underline font-bold text-red-900 hover:text-red-700"
                  >
                    Coba Muat Ulang
                  </button>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleLoadByNpsn(identitas.npsn, identitas.jenjang, false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Muat Ulang Data
              </button>
              <button
                type="button"
                onClick={() => {
                  setPassModalMessage(null);
                  setPasswordModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1F4E78] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Ganti Password
              </button>
              <button
                type="button"
                onClick={onLogoutOperator}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar Akun
              </button>
            </div>
          </div>

          {isNewUnregisteredOperator && (
            <div className="pt-3.5 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  1. NPSN (Otomatis dari Login)
                </label>
                <input
                  type="text"
                  readOnly
                  value={identitas.npsn}
                  className="w-full px-3 py-2 text-sm font-mono font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="new-op-jenjang"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  2. Satuan Pendidikan <span className="text-red-500">*</span>
                </label>
                <select
                  id="new-op-jenjang"
                  value={identitas.jenjang}
                  onChange={(e) => handleJenjangChange(e.target.value as Jenjang)}
                  className="w-full px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                >
                  {JENJANG_LIST.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-6">
                <label
                  htmlFor="new-op-nama"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  3. Nama Sekolah <span className="text-red-500">*</span>
                </label>
                <input
                  id="new-op-nama"
                  type="text"
                  required
                  value={identitas.namaSekolah}
                  onChange={(e) =>
                    setIdentitas((prev) => ({ ...prev, namaSekolah: e.target.value }))
                  }
                  placeholder="Ketik nama resmi satuan pendidikan Anda (Contoh: SMAN 12 KENDARI)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                />
              </div>
            </div>
          )}

          {isDefaultOperatorPassword && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Anda masih menggunakan <strong>password awal (NPSN)</strong>. Disarankan mengganti
                password untuk menjaga keamanan data sekolah Anda.
              </span>
              <button
                type="button"
                onClick={() => {
                  setPassModalMessage(null);
                  setPasswordModalOpen(true);
                }}
                className="font-semibold text-[#1F4E78] hover:underline whitespace-nowrap"
              >
                Ganti Password Sekarang
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-[#1F4E78]">
                Identifikasi Satuan Pendidikan (Mode Admin)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih satuan pendidikan dan masukkan 8 digit NPSN, lalu klik Muat Data Tersimpan untuk
                mengedit data sekolah mana pun.
              </p>
            </div>
            <div className="text-xs text-slate-600 flex items-center gap-2">
              {schoolHasPassword ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#1F4E78]">
                  <Lock className="w-3.5 h-3.5" />
                  Sandi Sekolah Aktif
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Unlock className="w-3.5 h-3.5" />
                  Akses Penuh Admin
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* 1. Satuan Pendidikan */}
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                1. Satuan Pendidikan <span className="text-red-600">*</span>
              </label>
              <select
                value={identitas.jenjang}
                onChange={(e) => handleJenjangChange(e.target.value as Jenjang)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
              >
                {JENJANG_LIST.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. NPSN + Muat Data Tersimpan */}
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                2. NPSN (8 Digit) <span className="text-red-600">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Contoh: 40402615"
                  value={identitas.npsn}
                  onChange={(e) =>
                    setIdentitas((prev) => ({
                      ...prev,
                      npsn: e.target.value.replace(/\D/g, '').slice(0, 8),
                    }))
                  }
                  onPaste={(e) => {
                    e.preventDefault();
                    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 8);
                    if (pasted) {
                      setIdentitas((prev) => ({
                        ...prev,
                        npsn: pasted,
                      }));
                    }
                  }}
                  onBlur={() => {
                    if (identitas.npsn.replace(/\D/g, '').length === 8) {
                      void handleLoadByNpsn(identitas.npsn, identitas.jenjang, true);
                    }
                  }}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                />
                <button
                  type="button"
                  onClick={() => void handleLoadByNpsn()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#173B5B] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Muat Data Tersimpan
                </button>
              </div>
            </div>

            {/* 3. Nama Sekolah */}
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                3. Nama Sekolah <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                placeholder="Otomatis terisi dari NPSN atau ketik nama sekolah"
                value={identitas.namaSekolah}
                onChange={(e) =>
                  setIdentitas((prev) => ({ ...prev, namaSekolah: e.target.value }))
                }
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPassModalMessage(null);
                setPasswordModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1F4E78] bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Ganti Password Operator
            </button>
            {isAdmin && identitas.npsn.length === 8 && (
              <button
                type="button"
                onClick={() => void handleAdminResetPassword()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Reset Password ke NPSN (Admin)
              </button>
            )}
          </div>
        </section>
      )}

      {/* NAVIGASI 6 TAB INPUT DATA */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="bg-[#1F4E78] px-3 sm:px-4 pt-3 border-b-2 border-[#0D6EFD]">
          <div className="flex items-center justify-between gap-2 pb-2 px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-200">
              Menu Pengisian Data — Lengkapi 6 Tab Berikut
            </span>
            <span className="hidden sm:inline text-[11px] text-blue-100/80">
              Klik tab untuk berpindah bagian
            </span>
          </div>
          <div className="flex items-end gap-1.5 overflow-x-auto overflow-y-hidden">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              const hasItems = typeof tab.count === 'number' && tab.count > 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 rounded-t-lg border border-b-0 ${
                    active
                      ? 'bg-white text-[#1F4E78] border-white shadow-sm'
                      : 'bg-white/10 text-blue-50 border-white/15 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  <span className={active ? 'text-[#0D6EFD]' : 'text-sky-200'}>{tab.icon}</span>
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`font-mono tabular-nums text-[11px] font-bold ${
                        active
                          ? hasItems
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                          : hasItems
                            ? 'text-emerald-300'
                            : 'text-blue-200/80'
                      }`}
                    >
                      ({formatNumber(tab.count)})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-5">
          {/* =============================================================== */}
          {/* TAB 1 — IDENTITAS                                               */}
          {/* =============================================================== */}
          {activeTab === 'identitas' && (
            <div className="space-y-6">
              <div className="bg-[#F4F7FA] border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="text-xs text-slate-600">
                  <strong className="text-[#1F4E78]">Pengisian Cepat via Excel:</strong> Unduh
                  template Identitas Sekolah, isi di Excel, lalu impor langsung ke formulir ini.
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadIdentitasExcelTemplate(identitas)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-sm ring-1 ring-amber-700/20 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Template Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => identitasFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import Excel
                  </button>
                  <input
                    ref={identitasFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => void handleImportIdentitasExcel(e)}
                  />
                </div>
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#1F4E78] mb-3">
                  Profil Umum &amp; Legalitas Satuan Pendidikan
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Status Sekolah
                    </label>
                    <select
                      value={identitas.statusSekolah}
                      onChange={(e) =>
                        setIdentitas((p) => ({
                          ...p,
                          statusSekolah: e.target.value as StatusSekolah,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    >
                      <option value="Negeri">Negeri</option>
                      <option value="Swasta">Swasta</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Status Kepemilikan
                    </label>
                    <select
                      value={identitas.statusKepemilikan}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, statusKepemilikan: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    >
                      {STATUS_KEPEMILIKAN_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kabupaten / Kota (17 Wilayah Sultra)
                    </label>
                    <select
                      value={identitas.kabupatenKota}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, kabupatenKota: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    >
                      {KABUPATEN_KOTA_SULTRA_RESMI.map((kab) => (
                        <option key={kab} value={kab}>
                          {kab}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Kepala Sekolah
                    </label>
                    <input
                      type="text"
                      value={identitas.namaKepalaSekolah}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, namaKepalaSekolah: e.target.value }))
                      }
                      placeholder="Nama lengkap beserta gelar"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      SK Pendirian
                    </label>
                    <input
                      type="text"
                      value={identitas.skPendirian}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, skPendirian: e.target.value }))
                      }
                      placeholder="Nomor SK Pendirian"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Tgl SK Pendirian
                    </label>
                    <input
                      type="date"
                      value={identitas.tglSkPendirian}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, tglSkPendirian: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      SK Izin Operasional
                    </label>
                    <input
                      type="text"
                      value={identitas.skIzinOperasional}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, skIzinOperasional: e.target.value }))
                      }
                      placeholder="Nomor SK Izin Operasional"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Tgl SK Izin Operasional
                    </label>
                    <input
                      type="date"
                      value={identitas.tglSkIzinOperasional}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, tglSkIzinOperasional: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Partisipasi BOSP
                    </label>
                    <select
                      value={identitas.partisipasiBosp}
                      onChange={(e) =>
                        setIdentitas((p) => ({
                          ...p,
                          partisipasiBosp: e.target.value as PartisipasiBosp,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    >
                      <option value="Bersedia Menerima">Bersedia Menerima</option>
                      <option value="Tidak">Tidak</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-sm font-bold text-[#1F4E78] mb-3">
                  Listrik &amp; Layanan Internet
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Sumber Listrik
                    </label>
                    <select
                      value={identitas.sumberListrik}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, sumberListrik: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    >
                      {SUMBER_LISTRIK_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Daya Listrik (Watt)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      value={identitas.dayaListrikWatt === 0 ? '' : identitas.dayaListrikWatt}
                      onChange={(e) =>
                        setIdentitas((p) => ({
                          ...p,
                          dayaListrikWatt:
                            e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums placeholder:text-slate-400 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Layanan Internet
                    </label>
                    <select
                      value={identitas.layananInternet}
                      onChange={(e) =>
                        setIdentitas((p) => ({
                          ...p,
                          layananInternet: e.target.value as LayananInternet,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    >
                      <option value="Ada">Ada</option>
                      <option value="Tidak Ada">Tidak Ada</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Jenis Koneksi
                    </label>
                    <select
                      disabled={identitas.layananInternet === 'Tidak Ada'}
                      value={identitas.jenisKoneksi}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, jenisKoneksi: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    >
                      {JENIS_KONEKSI_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Internet Provider
                    </label>
                    <input
                      type="text"
                      disabled={identitas.layananInternet === 'Tidak Ada'}
                      value={identitas.internetProvider}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, internetProvider: e.target.value }))
                      }
                      placeholder="Contoh: Telkom IndiHome / Starlink / Telkomsel"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100 focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Bandwidth Internet
                    </label>
                    <input
                      type="text"
                      disabled={identitas.layananInternet === 'Tidak Ada'}
                      value={identitas.bandwidthInternet}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, bandwidthInternet: e.target.value }))
                      }
                      placeholder="Contoh: 50 Mbps / 100 Mbps"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100 focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-sm font-bold text-[#1F4E78] mb-3">
                  Alamat, Koordinat &amp; Kontak Operator Sekolah
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Alamat Lengkap
                    </label>
                    <input
                      type="text"
                      value={identitas.alamatLengkap}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, alamatLengkap: e.target.value }))
                      }
                      placeholder="Jalan, Desa/Kelurahan, Kecamatan"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Koordinat (Lintang, Bujur)
                    </label>
                    <input
                      type="text"
                      value={identitas.koordinat}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, koordinat: e.target.value }))
                      }
                      placeholder="Contoh: -3.9985, 122.5129"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Operator Sekolah
                    </label>
                    <input
                      type="text"
                      value={identitas.namaOperator}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, namaOperator: e.target.value }))
                      }
                      placeholder="Nama lengkap operator"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      No. WA Operator Sekolah
                    </label>
                    <input
                      type="text"
                      value={identitas.noWaOperator}
                      onChange={(e) =>
                        setIdentitas((p) => ({ ...p, noWaOperator: e.target.value }))
                      }
                      placeholder="Contoh: 0812xxxxxxxx"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2 — DATA SISWA & IMPORT EXCEL                               */}
          {/* =============================================================== */}
          {activeTab === 'siswa' && (
            <div className="space-y-5">
              {/* Kartu Ringkasan Real-time */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-[#1F4E78] text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] flex items-center">
                    Total Siswa
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-xl font-bold font-mono tabular-nums text-[#1F4E78]">
                      {formatNumber(rekapSiswa.totalSiswa)}
                    </p>
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-[#1F4E78] text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] flex items-center">
                    Laki-laki / Perempuan
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-xl font-bold font-mono tabular-nums text-slate-900">
                      {formatNumber(rekapSiswa.siswaL)} / {formatNumber(rekapSiswa.siswaP)}
                    </p>
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-[#1F4E78] text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] flex items-center leading-tight">
                    Mampu · PIP / KIP
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-xl font-bold font-mono tabular-nums text-violet-700">
                      {formatNumber(rekapSiswa.mampuPip || 0)}{' '}
                      <span className="text-slate-400 font-normal">/</span>{' '}
                      <span className="text-pink-700">{formatNumber(rekapSiswa.mampuKip || 0)}</span>
                    </p>
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-[#1F4E78] text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] flex items-center">
                    Kurang Mampu · PIP
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-xl font-bold font-mono tabular-nums text-[#0D6EFD]">
                      {formatNumber(rekapSiswa.kurangMampuPip)}
                    </p>
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-[#1F4E78] text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] flex items-center">
                    Kurang Mampu · KIP
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-xl font-bold font-mono tabular-nums text-emerald-700">
                      {formatNumber(rekapSiswa.kurangMampuKip)}
                    </p>
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-[#1F4E78] text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] flex items-center leading-tight">
                    Kurang Mampu Belum KIP/PIP
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-xl font-bold font-mono tabular-nums text-amber-700">
                      {formatNumber(rekapSiswa.kurangMampuBelum)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Keterangan bila data tersimpan masih berupa Rekap Jumlah Siswa atau tertahan autentikasi */}
              {studentsLockedByAuth && (
                <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs text-amber-950">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        {isAdmin
                          ? `Daftar nama siswa individu (${formatNumber(rekapSiswa.totalSiswa)} siswa) dilindungi autentikasi Admin.`
                          : `Data ${formatNumber(rekapSiswa.totalSiswa)} siswa sekolah Anda sudah tersimpan, namun sesi login operator perlu dimuat ulang untuk menampilkan daftar nama siswa.`}
                      </p>
                      <p className="text-amber-800 mt-0.5">
                        {isAdmin
                          ? 'Hubungkan akun Google Admin terlebih dahulu agar daftar lengkap NISN & nama siswa dapat ditampilkan dan diedit. Menyimpan tab lain tidak akan menghapus data siswa yang tersimpan.'
                          : 'Klik tombol "Muat Ulang Data" di bagian atas atau keluar lalu login kembali dengan NPSN & password sekolah Anda. Menyimpan tab lain tidak akan menghapus data siswa yang tersimpan.'}
                      </p>
                    </div>
                  </div>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => void ensureGoogleSignedIn()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] rounded-lg whitespace-nowrap shrink-0"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Masuk Google Admin
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleLoadByNpsn(identitas.npsn, identitas.jenjang, false)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] rounded-lg whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Muat Ulang Data
                    </button>
                  )}
                </div>
              )}

              {hasRecapOnlyStudents && (
                <div className="p-4 rounded-xl border border-sky-200 bg-sky-50/80 text-xs text-[#1F4E78] flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-[#0D6EFD] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">
                      Tersimpan Data Rekap Jumlah Siswa ({formatNumber(rekapSiswa.totalSiswa)} siswa: L{' '}
                      {formatNumber(rekapSiswa.siswaL)} · P {formatNumber(rekapSiswa.siswaP)}), namun rincian nama/NISN siswa individu belum diunggah ke database.
                    </p>
                    <p className="text-slate-700 leading-relaxed">
                      Mengedit dan menyimpan tab lain (Identitas, Gedung, Peralatan, Usulan, Ekskul) <strong>tidak akan menghapus</strong> angka rekap {formatNumber(rekapSiswa.totalSiswa)} siswa ini. Untuk menampilkan atau mengedit daftar siswa per nama/NISN, unggah file Excel/CSV siswa sekolah ini di bawah, atau Admin dapat mengimpor file/tab <strong>DB_SISWA_INDIVIDU</strong> melalui menu <strong>Sinkron Google Sheets</strong> di Dashboard (mode Gabungkan per NPSN).
                    </p>
                  </div>
                </div>
              )}

              {/* Import Massal Excel / CSV */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#1F4E78]">
                      Import Massal Siswa dari Excel / CSV
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Unduh template resmi, isi daftar siswa, lalu unggah (
                      <strong className="font-mono">.xlsx</strong>,{' '}
                      <strong className="font-mono">.xls</strong>,{' '}
                      <strong className="font-mono">.csv</strong>). Format tanggal Excel dan kolom
                      fleksibel dinormalisasi otomatis.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => downloadStudentExcelTemplate(identitas.jenjang)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-sm ring-1 ring-amber-700/20 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh Template Excel Siswa
                    </button>
                    <input
                      ref={studentFileRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => void handleStudentExcelUpload(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => studentFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#173B5B] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Upload File Excel / CSV
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200/80">
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <span className="font-semibold text-slate-700">Mode Import:</span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                      <input
                        type="radio"
                        name="importMode"
                        checked={importMode === 'append'}
                        onChange={() => setImportMode('append')}
                        className="text-[#0D6EFD] focus:ring-[#0D6EFD]"
                      />
                      Tambahkan / Lewati NISN ganda
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                      <input
                        type="radio"
                        name="importMode"
                        checked={importMode === 'replace'}
                        onChange={() => setImportMode('replace')}
                        className="text-[#0D6EFD] focus:ring-[#0D6EFD]"
                      />
                      Timpa Data Siswa Sekolah Ini
                    </label>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {excelFileName && (
                      <span className="text-xs text-slate-600 font-mono">
                        {excelFileName} ({formatNumber(pendingExcelStudents.length)} baris)
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleImportStudentsDirectToDb()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Import Langsung ke Database
                    </button>
                  </div>
                </div>
              </div>

              {/* Input Siswa Satu per Satu */}
              <div className="space-y-2.5">
                <div>
                  <h4 className="text-sm font-bold text-[#1F4E78]">Input Siswa Satu per Satu</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Lengkapi kolom di bawah ini (NISN wajib tepat 10 digit angka) lalu klik
                    Tambahkan Siswa ke Daftar.
                  </p>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#1F4E78] text-white">
                        <tr>
                          <th className="py-2.5 px-2.5 font-semibold w-44 whitespace-nowrap">
                            NISN (10 Digit Angka)
                          </th>
                          <th className="py-2.5 px-2.5 font-semibold min-w-[200px] whitespace-nowrap">
                            Nama Siswa
                          </th>
                          <th className="py-2.5 px-2.5 font-semibold w-36 whitespace-nowrap">
                            Tanggal Lahir
                          </th>
                          <th className="py-2.5 px-2.5 font-semibold w-20 text-center whitespace-nowrap">
                            JK
                          </th>
                          <th className="py-2.5 px-2.5 font-semibold w-28 whitespace-nowrap">
                            Kelas ({identitas.jenjang})
                          </th>
                          <th className="py-2.5 px-2.5 font-semibold w-36 whitespace-nowrap">
                            Status Keluarga
                          </th>
                          <th className="py-2.5 px-2.5 font-semibold w-32 whitespace-nowrap">
                            Status Bantuan
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white">
                        {(() => {
                          const singleNisnErr =
                            singleStudent.nisn.length > 0 || singleStudentTriedSubmit
                              ? getNisnValidationError(singleStudent.nisn)
                              : null;
                          return (
                            <tr>
                              <td
                                className={`py-2.5 px-2 align-top transition-colors ${
                                  singleNisnErr ? 'bg-red-50' : ''
                                }`}
                              >
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  maxLength={25}
                                  value={singleStudent.nisn}
                                  onChange={(e) =>
                                    setSingleStudent((p) => ({
                                      ...p,
                                      nisn: e.target.value,
                                    }))
                                  }
                                  placeholder="10 digit angka NISN"
                                  className={`w-full px-2.5 py-2 text-xs font-mono rounded-lg outline-none transition-colors ${
                                    singleNisnErr
                                      ? 'border-2 border-red-500 bg-red-50 text-red-900 placeholder:text-red-400 focus:ring-2 focus:ring-red-200 focus:border-red-600'
                                      : 'border border-slate-300 bg-white focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]'
                                  }`}
                                />
                                {singleNisnErr && (
                                  <div className="text-[10px] font-semibold text-red-600 mt-1 leading-tight">
                                    {singleNisnErr}
                                  </div>
                                )}
                              </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="text"
                              value={singleStudent.namaSiswa}
                              onChange={(e) =>
                                setSingleStudent((p) => ({ ...p, namaSiswa: e.target.value }))
                              }
                              placeholder="Nama lengkap siswa"
                              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="date"
                              value={singleStudent.tanggalLahir}
                              onChange={(e) =>
                                setSingleStudent((p) => ({ ...p, tanggalLahir: e.target.value }))
                              }
                              className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <select
                              value={singleStudent.jenisKelamin}
                              onChange={(e) =>
                                setSingleStudent((p) => ({
                                  ...p,
                                  jenisKelamin: e.target.value as JenisKelamin,
                                }))
                              }
                              className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                            >
                              <option value="L">L</option>
                              <option value="P">P</option>
                            </select>
                          </td>
                          <td className="py-2.5 px-2">
                            <select
                              value={singleStudent.kelas}
                              onChange={(e) =>
                                setSingleStudent((p) => ({ ...p, kelas: e.target.value }))
                              }
                              className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                            >
                              {kelasOptions.map((k) => (
                                <option key={k} value={k}>
                                  {k}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-2">
                            <select
                              value={singleStudent.statusKeluarga}
                              onChange={(e) =>
                                setSingleStudent((p) => ({
                                  ...p,
                                  statusKeluarga: e.target.value as StatusKeluarga,
                                }))
                              }
                              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                            >
                              <option value="Mampu">Mampu</option>
                              <option value="Kurang Mampu">Kurang Mampu</option>
                            </select>
                          </td>
                          <td className="py-2.5 px-2">
                            <select
                              value={singleStudent.statusBantuan}
                              onChange={(e) =>
                                setSingleStudent((p) => ({
                                  ...p,
                                  statusBantuan: e.target.value as StatusBantuanSiswa,
                                }))
                              }
                              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                            >
                              <option value="Tidak">Tidak</option>
                              <option value="PIP">PIP</option>
                              <option value="KIP">KIP</option>
                            </select>
                          </td>
                            </tr>
                          );
                        })()}
                      </tbody>
                    </table>
                  </div>

                  <div className="px-3.5 py-3 bg-slate-50/80 border-t border-slate-200 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddSingleStudentToList}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1F4E78] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambahkan Siswa ke Daftar
                    </button>
                  </div>
                </div>
              </div>

              {/* Tabel Preview Siswa (Editable Inline) */}
              <div ref={studentTableSectionRef} className="space-y-2.5">
                {invalidNisnCount > 0 && (
                  <div className="bg-red-50 border border-red-300 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 text-xs text-red-900">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          {formatNumber(invalidNisnCount)} baris siswa memiliki NISN tidak valid
                          (kurang/lebih dari 10 digit atau bukan angka).
                        </p>
                        <p className="text-red-700 mt-0.5">
                          Data tidak dapat disimpan sebelum seluruh kolom NISN yang berwarna merah
                          diperbaiki menjadi tepat 10 digit angka.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowOnlyInvalidNisn((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        showOnlyInvalidNisn
                          ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
                          : 'bg-white text-red-700 border-red-300 hover:bg-red-100'
                      }`}
                    >
                      {showOnlyInvalidNisn
                        ? `Tampilkan Semua Siswa (${formatNumber(siswa.length)})`
                        : `Filter Hanya NISN Merah (${formatNumber(invalidNisnCount)})`}
                    </button>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#1F4E78]">
                    Daftar Siswa ({formatNumber(siswa.length)} siswa — dapat diedit langsung per
                    baris)
                  </h4>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Cari NISN, nama, kelas..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="max-h-96 overflow-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                        <tr>
                          <th className="py-2.5 px-2.5 font-semibold w-10 text-center whitespace-nowrap">
                            No
                          </th>
                          <th
                            onClick={() => toggleSiswaSort('nisn')}
                            className="py-2.5 px-2.5 font-semibold w-44 whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                          >
                            NISN (10 Digit) {renderSiswaSortIcon('nisn')}
                          </th>
                          <th
                            onClick={() => toggleSiswaSort('namaSiswa')}
                            className="py-2.5 px-2.5 font-semibold min-w-[180px] whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                          >
                            Nama Siswa {renderSiswaSortIcon('namaSiswa')}
                          </th>
                          <th
                            onClick={() => toggleSiswaSort('tanggalLahir')}
                            className="py-2.5 px-2.5 font-semibold w-36 whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                          >
                            Tanggal Lahir {renderSiswaSortIcon('tanggalLahir')}
                          </th>
                          <th
                            onClick={() => toggleSiswaSort('jenisKelamin')}
                            className="py-2.5 px-2.5 font-semibold w-16 text-center whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                          >
                            JK {renderSiswaSortIcon('jenisKelamin')}
                          </th>
                          <th
                            onClick={() => toggleSiswaSort('kelas')}
                            className="py-2.5 px-2.5 font-semibold w-24 whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                          >
                            Kelas {renderSiswaSortIcon('kelas')}
                          </th>
                          <th
                            onClick={() => toggleSiswaSort('statusKeluarga')}
                            className="py-2.5 px-2.5 font-semibold w-36 whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                          >
                            Status Keluarga {renderSiswaSortIcon('statusKeluarga')}
                          </th>
                          <th
                            onClick={() => toggleSiswaSort('statusBantuan')}
                            className="py-2.5 px-2.5 font-semibold w-28 whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                          >
                            Status Bantuan {renderSiswaSortIcon('statusBantuan')}
                          </th>
                          <th className="py-2.5 px-2.5 font-semibold w-14 text-center whitespace-nowrap">
                            Hapus
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {filteredSiswa.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-slate-500">
                              {showOnlyInvalidNisn
                                ? 'Semua NISN siswa sudah valid (10 digit angka).'
                                : 'Belum ada data siswa. Tambahkan satu per satu atau impor melalui Excel/CSV di atas.'}
                            </td>
                          </tr>
                        ) : (
                          filteredSiswa.map((row, idx) => {
                            const nisnErr = getNisnValidationError(row.nisn);
                            return (
                              <tr
                                key={row.id}
                                className={
                                  nisnErr
                                    ? 'bg-red-50/40 hover:bg-red-50/70'
                                    : 'hover:bg-slate-50/80'
                                }
                              >
                                <td className="py-1.5 px-2.5 text-center font-mono tabular-nums text-slate-500">
                                  {idx + 1}
                                </td>
                                <td
                                  className={`py-1.5 px-2 align-top transition-colors ${
                                    nisnErr ? 'bg-red-100/70' : ''
                                  }`}
                                >
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={25}
                                    value={row.nisn}
                                    title={nisnErr || 'NISN 10 digit valid'}
                                    onChange={(e) =>
                                      setSiswa((prev) =>
                                        prev.map((item) =>
                                          item.id === row.id
                                            ? {
                                                ...item,
                                                nisn: e.target.value,
                                              }
                                            : item
                                        )
                                      )
                                    }
                                    className={`w-full px-2 py-1 text-xs font-mono rounded outline-none transition-colors ${
                                      nisnErr
                                        ? 'border-2 border-red-500 bg-red-50 text-red-900 font-semibold focus:border-red-600 focus:ring-2 focus:ring-red-200'
                                        : 'border border-slate-200 bg-white focus:border-[#0D6EFD]'
                                    }`}
                                  />
                                  {nisnErr && (
                                    <div className="text-[10px] font-semibold text-red-600 mt-0.5 leading-tight">
                                      {nisnErr}
                                    </div>
                                  )}
                                </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={row.namaSiswa}
                                  onChange={(e) =>
                                    setSiswa((prev) =>
                                      prev.map((item) =>
                                        item.id === row.id
                                          ? { ...item, namaSiswa: e.target.value }
                                          : item
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="date"
                                  value={row.tanggalLahir}
                                  onChange={(e) =>
                                    setSiswa((prev) =>
                                      prev.map((item) =>
                                        item.id === row.id
                                          ? { ...item, tanggalLahir: e.target.value }
                                          : item
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1 text-xs font-mono border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-2">
                                <select
                                  value={row.jenisKelamin}
                                  onChange={(e) =>
                                    setSiswa((prev) =>
                                      prev.map((item) =>
                                        item.id === row.id
                                          ? {
                                              ...item,
                                              jenisKelamin: e.target.value as JenisKelamin,
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  className="w-full px-1.5 py-1 text-xs border border-slate-200 rounded bg-white outline-none"
                                >
                                  <option value="L">L</option>
                                  <option value="P">P</option>
                                </select>
                              </td>
                              <td className="py-1.5 px-2">
                                <select
                                  value={row.kelas}
                                  onChange={(e) =>
                                    setSiswa((prev) =>
                                      prev.map((item) =>
                                        item.id === row.id
                                          ? { ...item, kelas: e.target.value }
                                          : item
                                      )
                                    )
                                  }
                                  className="w-full px-1.5 py-1 text-xs border border-slate-200 rounded bg-white outline-none"
                                >
                                  {kelasOptions.map((k) => (
                                    <option key={k} value={k}>
                                      {k}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-1.5 px-2">
                                <select
                                  value={row.statusKeluarga}
                                  onChange={(e) =>
                                    setSiswa((prev) =>
                                      prev.map((item) =>
                                        item.id === row.id
                                          ? {
                                              ...item,
                                              statusKeluarga: e.target.value as StatusKeluarga,
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  className="w-full px-1.5 py-1 text-xs border border-slate-200 rounded bg-white outline-none"
                                >
                                  <option value="Mampu">Mampu</option>
                                  <option value="Kurang Mampu">Kurang Mampu</option>
                                </select>
                              </td>
                              <td className="py-1.5 px-2">
                                <select
                                  value={row.statusBantuan}
                                  onChange={(e) =>
                                    setSiswa((prev) =>
                                      prev.map((item) =>
                                        item.id === row.id
                                          ? {
                                              ...item,
                                              statusBantuan: e.target.value as StatusBantuanSiswa,
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  className="w-full px-1.5 py-1 text-xs border border-slate-200 rounded bg-white outline-none"
                                >
                                  <option value="Tidak">Tidak</option>
                                  <option value="PIP">PIP</option>
                                  <option value="KIP">KIP</option>
                                </select>
                              </td>
                              <td className="py-1.5 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSiswa((prev) => prev.filter((item) => item.id !== row.id))
                                  }
                                  className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                                  aria-label="Hapus baris siswa"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3 — GEDUNG & RUANG                                          */}
          {/* =============================================================== */}
          {activeTab === 'gedung' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[#1F4E78]">
                    Inventarisasi Gedung &amp; Ruang ({formatNumber(gedung.length)} jenis ruang)
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    16 jenis ruang standar telah disiapkan otomatis. Isi jumlah ruang sesuai
                    kondisi; kolom Total dihitung otomatis.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadGedungExcelTemplate(identitas.jenjang)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-sm ring-1 ring-amber-700/20 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Template Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => gedungFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import Excel
                  </button>
                  <input
                    ref={gedungFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => void handleImportGedungExcel(e)}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setGedung((prev) => [
                        ...prev,
                        {
                          id: generateRowId('gdg'),
                          jenisRuang: '',
                          baik: 0,
                          rusakRingan: 0,
                          rusakSedang: 0,
                          rusakBerat: 0,
                          keterangan: '',
                          linkFotoGdrive: '',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Jenis Ruang
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-[480px] overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold min-w-[210px]">
                          Jenis Gedung / Ruang
                        </th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">Baik</th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">R. Ringan</th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">R. Sedang</th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">R. Berat</th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">Total</th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[160px]">Keterangan</th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[180px]">
                          Link GDrive Foto
                        </th>
                        <th className="py-2.5 px-2 font-semibold w-12 text-center">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {gedung.map((row) => {
                        const total =
                          (Number(row.baik) || 0) +
                          (Number(row.rusakRingan) || 0) +
                          (Number(row.rusakSedang) || 0) +
                          (Number(row.rusakBerat) || 0);
                        return (
                          <tr key={row.id} className="hover:bg-slate-50/70">
                            <td className="py-1.5 px-2.5">
                              <input
                                type="text"
                                value={row.jenisRuang}
                                onChange={(e) =>
                                  setGedung((prev) =>
                                    prev.map((g) =>
                                      g.id === row.id ? { ...g, jenisRuang: e.target.value } : g
                                    )
                                  )
                                }
                                placeholder="Nama jenis ruang..."
                                className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                              />
                            </td>
                            {(['baik', 'rusakRingan', 'rusakSedang', 'rusakBerat'] as const).map(
                              (field) => (
                                <td key={field} className="py-1.5 px-1.5">
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    placeholder="0"
                                    value={row[field] === 0 ? '' : row[field]}
                                    onChange={(e) =>
                                      setGedung((prev) =>
                                        prev.map((g) =>
                                          g.id === row.id
                                            ? {
                                                ...g,
                                                [field]:
                                                  e.target.value === ''
                                                    ? 0
                                                    : Math.max(0, parseInt(e.target.value, 10) || 0),
                                              }
                                            : g
                                        )
                                      )
                                    }
                                    className="w-full px-1.5 py-1.5 text-xs text-center font-mono tabular-nums placeholder:text-slate-400 border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                  />
                                </td>
                              )
                            )}
                            <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-[#1F4E78] bg-slate-50">
                              {formatNumber(total)}
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                value={row.keterangan}
                                onChange={(e) =>
                                  setGedung((prev) =>
                                    prev.map((g) =>
                                      g.id === row.id ? { ...g, keterangan: e.target.value } : g
                                    )
                                  )
                                }
                                placeholder="Catatan kondisi..."
                                className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="url"
                                value={row.linkFotoGdrive}
                                onChange={(e) =>
                                  setGedung((prev) =>
                                    prev.map((g) =>
                                      g.id === row.id
                                        ? { ...g, linkFotoGdrive: e.target.value }
                                        : g
                                    )
                                  )
                                }
                                placeholder="https://drive.google.com/..."
                                className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setGedung((prev) => prev.filter((g) => g.id !== row.id))
                                }
                                className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                                aria-label="Hapus baris ruang"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4 — PERALATAN                                               */}
          {/* =============================================================== */}
          {activeTab === 'peralatan' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[#1F4E78]">
                    Inventarisasi Peralatan ({identitas.jenjang})
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sumber tabel tersedia untuk {identitas.jenjang}:{' '}
                    <strong>{sumberTabelOptions.join(' · ')}</strong>. Kolom Jumlah dihitung
                    otomatis.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadPeralatanExcelTemplate(identitas.jenjang)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-sm ring-1 ring-amber-700/20 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Template Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => peralatanFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import Excel
                  </button>
                  <input
                    ref={peralatanFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => void handleImportPeralatanExcel(e)}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPeralatan((prev) => [
                        ...prev,
                        {
                          id: generateRowId('alt'),
                          sumberTabel: sumberTabelOptions[0],
                          ruangInduk: '',
                          kelompokKeahlian: '',
                          namaPeralatan: '',
                          baik: 0,
                          rusakSedang: 0,
                          rusakBerat: 0,
                          keterangan: '',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Baris Peralatan
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-[460px] overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-2.5 font-semibold w-40">Sumber Tabel</th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[150px]">
                          Ruang Induk / RPS
                        </th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[150px]">
                          Kelompok / Keahlian
                        </th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[170px]">
                          Nama Peralatan
                        </th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">Baik</th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">R. Sedang</th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">R. Berat</th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">Jumlah</th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[150px]">Keterangan</th>
                        <th className="py-2.5 px-2 font-semibold w-12 text-center">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {peralatan.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-8 text-center text-slate-500">
                            Belum ada baris peralatan. Klik <strong>+ Tambah Baris Peralatan</strong>{' '}
                            untuk mulai menginput.
                          </td>
                        </tr>
                      ) : (
                        peralatan.map((row) => {
                          const jumlah =
                            (Number(row.baik) || 0) +
                            (Number(row.rusakSedang) || 0) +
                            (Number(row.rusakBerat) || 0);
                          return (
                            <tr key={row.id} className="hover:bg-slate-50/70">
                              <td className="py-1.5 px-2">
                                <select
                                  value={row.sumberTabel}
                                  onChange={(e) =>
                                    setPeralatan((prev) =>
                                      prev.map((p) =>
                                        p.id === row.id
                                          ? { ...p, sumberTabel: e.target.value }
                                          : p
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded bg-white outline-none"
                                >
                                  {sumberTabelOptions.map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={row.ruangInduk}
                                  onChange={(e) =>
                                    setPeralatan((prev) =>
                                      prev.map((p) =>
                                        p.id === row.id ? { ...p, ruangInduk: e.target.value } : p
                                      )
                                    )
                                  }
                                  placeholder="Lab Komputer / RPS..."
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={row.kelompokKeahlian}
                                  onChange={(e) =>
                                    setPeralatan((prev) =>
                                      prev.map((p) =>
                                        p.id === row.id
                                          ? { ...p, kelompokKeahlian: e.target.value }
                                          : p
                                      )
                                    )
                                  }
                                  placeholder="TIK / TKJ / Umum..."
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={row.namaPeralatan}
                                  onChange={(e) =>
                                    setPeralatan((prev) =>
                                      prev.map((p) =>
                                        p.id === row.id
                                          ? { ...p, namaPeralatan: e.target.value }
                                          : p
                                      )
                                    )
                                  }
                                  placeholder="Komputer PC, Proyektor..."
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              {(['baik', 'rusakSedang', 'rusakBerat'] as const).map((field) => (
                                <td key={field} className="py-1.5 px-1.5">
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    placeholder="0"
                                    value={row[field] === 0 ? '' : row[field]}
                                    onChange={(e) =>
                                      setPeralatan((prev) =>
                                        prev.map((p) =>
                                          p.id === row.id
                                            ? {
                                                ...p,
                                                [field]:
                                                  e.target.value === ''
                                                    ? 0
                                                    : Math.max(0, parseInt(e.target.value, 10) || 0),
                                              }
                                            : p
                                        )
                                      )
                                    }
                                    className="w-full px-1.5 py-1.5 text-xs text-center font-mono tabular-nums placeholder:text-slate-400 border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                  />
                                </td>
                              ))}
                              <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-[#1F4E78] bg-slate-50">
                                {formatNumber(jumlah)}
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={row.keterangan}
                                  onChange={(e) =>
                                    setPeralatan((prev) =>
                                      prev.map((p) =>
                                        p.id === row.id ? { ...p, keterangan: e.target.value } : p
                                      )
                                    )
                                  }
                                  placeholder="Catatan..."
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPeralatan((prev) => prev.filter((p) => p.id !== row.id))
                                  }
                                  className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                                  aria-label="Hapus baris peralatan"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 5 — USULAN KEBUTUHAN                                        */}
          {/* =============================================================== */}
          {activeTab === 'usulan' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[#1F4E78]">
                    Usulan Kebutuhan Sarana &amp; Prasarana
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Catat kebutuhan barang/ruang beserta jumlah butuh, tersedia, prioritas, dan
                    alasan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadUsulanExcelTemplate(identitas.jenjang)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-sm ring-1 ring-amber-700/20 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Template Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => usulanFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import Excel
                  </button>
                  <input
                    ref={usulanFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => void handleImportUsulanExcel(e)}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setUsulan((prev) => [
                        ...prev,
                        {
                          id: generateRowId('usl'),
                          kelompok: 'Gedung / Ruang',
                          ruangPenggunaan: '',
                          namaBarang: '',
                          spesifikasi: '',
                          butuh: 1,
                          tersedia: 0,
                          prioritas: 'Tinggi',
                          alasan: '',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Usulan
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-[460px] overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-2.5 font-semibold w-36">Kelompok</th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[140px]">
                          Ruang Penggunaan
                        </th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[160px]">Nama Barang</th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[150px]">Spesifikasi</th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">Butuh</th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">Tersedia</th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">Kurang</th>
                        <th className="py-2.5 px-2 font-semibold w-28">Prioritas</th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[160px]">Alasan</th>
                        <th className="py-2.5 px-2 font-semibold w-12 text-center">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {usulan.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-8 text-center text-slate-500">
                            Belum ada usulan kebutuhan. Klik <strong>+ Tambah Usulan</strong> untuk
                            menambahkan.
                          </td>
                        </tr>
                      ) : (
                        usulan.map((row) => {
                          const kurang = Math.max(
                            0,
                            (Number(row.butuh) || 0) - (Number(row.tersedia) || 0)
                          );
                          return (
                            <tr key={row.id} className="hover:bg-slate-50/70">
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={row.kelompok}
                                  onChange={(e) =>
                                    setUsulan((prev) =>
                                      prev.map((u) =>
                                        u.id === row.id ? { ...u, kelompok: e.target.value } : u
                                      )
                                    )
                                  }
                                  placeholder="Gedung / Peralatan"
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={row.ruangPenggunaan}
                                  onChange={(e) =>
                                    setUsulan((prev) =>
                                      prev.map((u) =>
                                        u.id === row.id
                                          ? { ...u, ruangPenggunaan: e.target.value }
                                          : u
                                      )
                                    )
                                  }
                                  placeholder="Ruang Kelas / Lab..."
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={row.namaBarang}
                                  onChange={(e) =>
                                    setUsulan((prev) =>
                                      prev.map((u) =>
                                        u.id === row.id ? { ...u, namaBarang: e.target.value } : u
                                      )
                                    )
                                  }
                                  placeholder="Nama barang / ruang"
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={row.spesifikasi}
                                  onChange={(e) =>
                                    setUsulan((prev) =>
                                      prev.map((u) =>
                                        u.id === row.id ? { ...u, spesifikasi: e.target.value } : u
                                      )
                                    )
                                  }
                                  placeholder="Ukuran / spek teknis"
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-1.5">
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  placeholder="0"
                                  value={row.butuh === 0 ? '' : row.butuh}
                                  onChange={(e) =>
                                    setUsulan((prev) =>
                                      prev.map((u) =>
                                        u.id === row.id
                                          ? {
                                              ...u,
                                              butuh:
                                                e.target.value === ''
                                                  ? 0
                                                  : Math.max(0, parseInt(e.target.value, 10) || 0),
                                            }
                                          : u
                                      )
                                    )
                                  }
                                  className="w-full px-1.5 py-1.5 text-xs text-center font-mono tabular-nums placeholder:text-slate-400 border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-1.5">
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  placeholder="0"
                                  value={row.tersedia === 0 ? '' : row.tersedia}
                                  onChange={(e) =>
                                    setUsulan((prev) =>
                                      prev.map((u) =>
                                        u.id === row.id
                                          ? {
                                              ...u,
                                              tersedia:
                                                e.target.value === ''
                                                  ? 0
                                                  : Math.max(0, parseInt(e.target.value, 10) || 0),
                                            }
                                          : u
                                      )
                                    )
                                  }
                                  className="w-full px-1.5 py-1.5 text-xs text-center font-mono tabular-nums placeholder:text-slate-400 border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-amber-700 bg-amber-50/60">
                                {formatNumber(kurang)}
                              </td>
                              <td className="py-1.5 px-2">
                                <select
                                  value={row.prioritas}
                                  onChange={(e) =>
                                    setUsulan((prev) =>
                                      prev.map((u) =>
                                        u.id === row.id
                                          ? {
                                              ...u,
                                              prioritas: e.target.value as PrioritasKebutuhan,
                                            }
                                          : u
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded bg-white outline-none"
                                >
                                  {PRIORITAS_KEBUTUHAN_OPTIONS.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={row.alasan}
                                  onChange={(e) =>
                                    setUsulan((prev) =>
                                      prev.map((u) =>
                                        u.id === row.id ? { ...u, alasan: e.target.value } : u
                                      )
                                    )
                                  }
                                  placeholder="Alasan kebutuhan..."
                                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                                />
                              </td>
                              <td className="py-1.5 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setUsulan((prev) => prev.filter((u) => u.id !== row.id))
                                  }
                                  className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                                  aria-label="Hapus baris usulan"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 6 — EKSTRAKURIKULER                                         */}
          {/* =============================================================== */}
          {activeTab === 'ekskul' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[#1F4E78]">
                    Kegiatan Ekstrakurikuler &amp; Sarpras Pendukung
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Isi kegiatan ekskul, sarpras tersedia, kondisi, kebutuhan belum terpenuhi, dan
                    tindak lanjut.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadEkskulExcelTemplate(identitas.jenjang)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-sm ring-1 ring-amber-700/20 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Template Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => ekskulFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import Excel
                  </button>
                  <input
                    ref={ekskulFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => void handleImportEkskulExcel(e)}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEkskul((prev) => [
                        ...prev,
                        {
                          id: generateRowId('eks'),
                          namaEkskul: '',
                          sarprasTersedia: '',
                          jumlahAda: 0,
                          kondisi: 'Baik',
                          kebutuhanBelumTerpenuhi: '',
                          jumlahButuh: 0,
                          tindakLanjut: 'Pengadaan Baru',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Ekskul
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-[460px] overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[160px]">Nama Ekskul</th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[170px]">
                          Sarpras Tersedia
                        </th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">Jml Ada</th>
                        <th className="py-2.5 px-2 font-semibold w-32">Kondisi</th>
                        <th className="py-2.5 px-2.5 font-semibold min-w-[180px]">
                          Kebutuhan Belum Terpenuhi
                        </th>
                        <th className="py-2.5 px-2 font-semibold w-20 text-center">Jml Butuh</th>
                        <th className="py-2.5 px-2 font-semibold w-36">Tindak Lanjut</th>
                        <th className="py-2.5 px-2 font-semibold w-12 text-center">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {ekskul.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-500">
                            Belum ada data ekstrakurikuler. Klik <strong>+ Tambah Ekskul</strong>{' '}
                            untuk menambahkan.
                          </td>
                        </tr>
                      ) : (
                        ekskul.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50/70">
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                value={row.namaEkskul}
                                onChange={(e) =>
                                  setEkskul((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? { ...item, namaEkskul: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                placeholder="Pramuka, Voli, Seni Tari..."
                                className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                value={row.sarprasTersedia}
                                onChange={(e) =>
                                  setEkskul((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? { ...item, sarprasTersedia: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                placeholder="Tenda, Bola, Kostum..."
                                className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-1.5">
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                placeholder="0"
                                value={row.jumlahAda === 0 ? '' : row.jumlahAda}
                                onChange={(e) =>
                                  setEkskul((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? {
                                            ...item,
                                            jumlahAda:
                                              e.target.value === ''
                                                ? 0
                                                : Math.max(0, parseInt(e.target.value, 10) || 0),
                                          }
                                        : item
                                    )
                                  )
                                }
                                className="w-full px-1.5 py-1.5 text-xs text-center font-mono tabular-nums placeholder:text-slate-400 border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <select
                                value={row.kondisi}
                                onChange={(e) =>
                                  setEkskul((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? { ...item, kondisi: e.target.value as KondisiEkskul }
                                        : item
                                    )
                                  )
                                }
                                className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded bg-white outline-none"
                              >
                                <option value="">- Pilih -</option>
                                {KONDISI_EKSKUL_OPTIONS.map((k) => (
                                  <option key={k} value={k}>
                                    {k}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                value={row.kebutuhanBelumTerpenuhi}
                                onChange={(e) =>
                                  setEkskul((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? { ...item, kebutuhanBelumTerpenuhi: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                placeholder="Alat/sarpras yang dibutuhkan..."
                                className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-1.5">
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                placeholder="0"
                                value={row.jumlahButuh === 0 ? '' : row.jumlahButuh}
                                onChange={(e) =>
                                  setEkskul((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? {
                                            ...item,
                                            jumlahButuh:
                                              e.target.value === ''
                                                ? 0
                                                : Math.max(0, parseInt(e.target.value, 10) || 0),
                                          }
                                        : item
                                    )
                                  )
                                }
                                className="w-full px-1.5 py-1.5 text-xs text-center font-mono tabular-nums placeholder:text-slate-400 border border-slate-200 rounded focus:border-[#0D6EFD] outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <select
                                value={row.tindakLanjut}
                                onChange={(e) =>
                                  setEkskul((prev) =>
                                    prev.map((item) =>
                                      item.id === row.id
                                        ? {
                                            ...item,
                                            tindakLanjut: e.target.value as TindakLanjutEkskul,
                                          }
                                        : item
                                    )
                                  )
                                }
                                className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded bg-white outline-none"
                              >
                                <option value="">- Pilih -</option>
                                {TINDAK_LANJUT_OPTIONS.map((t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setEkskul((prev) => prev.filter((item) => item.id !== row.id))
                                }
                                className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                                aria-label="Hapus baris ekstrakurikuler"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* TOMBOL SIMPAN UTAMA (STICKY BOTTOM BAR — POSISI TENGAH AGAR TIDAK TERTIMPA CHAT ADMIN) */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:grid sm:grid-cols-[1fr_auto_1fr] items-center gap-2.5">
          <div className="text-xs text-slate-600 truncate w-full text-center sm:text-left">
            {identitas.namaSekolah ? (
              <>
                <span className="font-semibold text-[#1F4E78]">{identitas.namaSekolah}</span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="font-mono">{identitas.npsn || 'NPSN belum diisi'}</span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span>{identitas.jenjang}</span>
              </>
            ) : (
              <span>Lengkapi Satuan Pendidikan, NPSN, dan Nama Sekolah sebelum mengirim.</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleSaveAll()}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-sm sm:justify-self-center"
          >
            <Save className="w-4 h-4 shrink-0" />
            Simpan &amp; Kirim Seluruh Data
          </button>
          <div className="hidden sm:block" aria-hidden="true" />
        </div>
      </div>

      {/* MODAL GANTI / KELOLA PASSWORD OPERATOR */}
      {passwordModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#1F4E78] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4" />
                <h3 className="text-sm font-bold">Kelola Password Operator Sekolah</h3>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="text-white/80 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSubmitChangePassword(e)} className="p-5 space-y-3.5">
              <p className="text-xs text-slate-600">
                NPSN Aktif:{' '}
                <strong className="font-mono text-slate-900">
                  {identitas.npsn || '(Belum diisi)'}
                </strong>
              </p>

              {passModalMessage && (
                <div
                  className={`p-3 rounded-lg text-xs border ${
                    passModalMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {passModalMessage.text}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password Lama (atau NPSN jika belum pernah diganti)
                </label>
                <input
                  type="password"
                  required
                  value={oldPassField}
                  onChange={(e) => setOldPassField(e.target.value)}
                  placeholder="Masukkan password saat ini / NPSN"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                />
                {!isAdmin && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Lupa password lama? Hubungi Admin Dinas melalui <strong>Chat Admin</strong> agar sandi direset kembali ke NPSN.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password Baru (min. 4 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={newPassField}
                  onChange={(e) => setNewPassField(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Konfirmasi Password Baru
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={confirmPassField}
                  onChange={(e) => setConfirmPassField(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                {isAdmin && schoolHasPassword ? (
                  <button
                    type="button"
                    onClick={() => void handleAdminResetPassword()}
                    className="text-xs font-semibold text-red-700 hover:underline"
                  >
                    Reset Password (Admin)
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPasswordModalOpen(false)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg"
                  >
                    Simpan Password
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* POPUP SUKSES TERKIRIM */}
      {saveSuccessPopup && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSaveSuccessPopup(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-slate-900">Data Berhasil Terkirim!</h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Seluruh data satuan pendidikan telah berhasil disimpan ke database.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-left space-y-2">
                <div>
                  <p className="text-sm font-bold text-[#1F4E78]">
                    {saveSuccessPopup.namaSekolah}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    NPSN {saveSuccessPopup.npsn} &bull; {saveSuccessPopup.jenjang} &bull;{' '}
                    {saveSuccessPopup.kabupatenKota}
                  </p>
                </div>
                <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-slate-200 text-center">
                  <div className="bg-white rounded-lg py-1.5 px-1 border border-slate-100">
                    <p className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatNumber(saveSuccessPopup.totalSiswa)}
                    </p>
                    <p className="text-[10px] text-slate-500">Siswa</p>
                  </div>
                  <div className="bg-white rounded-lg py-1.5 px-1 border border-slate-100">
                    <p className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatNumber(saveSuccessPopup.totalRuang)}
                    </p>
                    <p className="text-[10px] text-slate-500">Ruang</p>
                  </div>
                  <div className="bg-white rounded-lg py-1.5 px-1 border border-slate-100">
                    <p className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatNumber(saveSuccessPopup.totalPeralatan)}
                    </p>
                    <p className="text-[10px] text-slate-500">Alat</p>
                  </div>
                  <div className="bg-white rounded-lg py-1.5 px-1 border border-slate-100">
                    <p className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatNumber(saveSuccessPopup.totalUsulan)}
                    </p>
                    <p className="text-[10px] text-slate-500">Usulan</p>
                  </div>
                  <div className="bg-white rounded-lg py-1.5 px-1 border border-slate-100">
                    <p className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatNumber(saveSuccessPopup.totalEkskul)}
                    </p>
                    <p className="text-[10px] text-slate-500">Ekskul</p>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 text-right">
                  Tersimpan: {saveSuccessPopup.waktu}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSaveSuccessPopup(null)}
                  className="w-full sm:flex-1 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveSuccessPopup(null);
                    onNavigateDashboard();
                  }}
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-xl transition-colors shadow-xs"
                >
                  <BarChart3 className="w-4 h-4 shrink-0" />
                  Lihat Dashboard Rekap
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* POPUP GAGAL SIMPAN (AGAR TIDAK TERLEWAT & BISA VERIFIKASI ULANG TANPA HILANG DATA) */}
      {saveErrorPopup && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !reauthBusy && setSaveErrorPopup(null)}
        >
          <div
            className="bg-white border border-red-200 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-slate-900">{saveErrorPopup.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                    {saveErrorPopup.message}
                  </p>
                </div>
              </div>

              {saveErrorPopup.isSessionExpired ? (
                <form onSubmit={(e) => void handleReauthAndRetrySave(e)} className="space-y-3 pt-1">
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                    <strong>Data yang sudah Anda ketik masih aman di halaman ini.</strong> Masukkan
                    password/PIN operator sekolah (NPSN{' '}
                    <span className="font-mono font-bold">
                      {operatorSession?.npsn || identitas.npsn}
                    </span>
                    ) untuk memverifikasi sesi lalu otomatis menyimpan kembali.
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password / PIN Operator
                    </label>
                    <input
                      type="password"
                      autoFocus
                      value={reauthPassword}
                      onChange={(e) => setReauthPassword(e.target.value)}
                      placeholder="Masukkan password atau 8 digit NPSN..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                    />
                  </div>
                  {reauthError && (
                    <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {reauthError}
                    </p>
                  )}
                  <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={reauthBusy}
                      onClick={() => setSaveErrorPopup(null)}
                      className="w-full sm:flex-1 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={reauthBusy}
                      className="w-full sm:flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] disabled:opacity-60 rounded-xl transition-colors"
                    >
                      <Save className="w-4 h-4 shrink-0" />
                      {reauthBusy ? 'Memverifikasi...' : 'Verifikasi & Simpan'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setSaveErrorPopup(null)}
                    className="w-full sm:flex-1 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors"
                  >
                    Tutup &amp; Perbaiki
                  </button>
                  {!saveErrorPopup.isNisnValidation && (
                    <button
                      type="button"
                      onClick={() => {
                        setSaveErrorPopup(null);
                        void handleSaveAll();
                      }}
                      className="w-full sm:flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-xl transition-colors"
                    >
                      <RefreshCw className="w-4 h-4 shrink-0" />
                      Coba Simpan Lagi
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
