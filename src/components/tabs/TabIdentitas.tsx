import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Save, Trash2 } from 'lucide-react';
import {
  AksesInternet,
  AKSES_INTERNET_OPTIONS,
  Jenjang,
  JENJANG_OPTIONS,
  KABUPATEN_SULTRA,
  NPSN_REGEX,
  School,
  StatusSekolah,
  STATUS_SEKOLAH_OPTIONS,
  SumberAir,
  SUMBER_AIR_OPTIONS,
  SumberListrik,
  SUMBER_LISTRIK_OPTIONS,
} from '../../types/education';
import { normalizeDuplicateKey, type SchoolFormInput } from '../../services/firestoreService';

interface TabIdentitasProps {
  school: School;
  existingSchools: School[];
  onSave: (data: SchoolFormInput) => Promise<void>;
  onDeleteSchool?: (school: School) => Promise<void>;
}

export function TabIdentitas({
  school,
  existingSchools,
  onSave,
  onDeleteSchool,
}: TabIdentitasProps) {
  const [form, setForm] = useState<SchoolFormInput>(() => toFormInput(school));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setForm(toFormInput(school));
    setError(null);
    setSavedToast(null);
    setConfirmDelete(false);
  }, [school]);

  const duplicateSibling = useMemo(() => {
    const cleanNpsn = school.npsn.replace(/\D/g, '');
    const normName = normalizeDuplicateKey(school.namaSekolah);
    const normKab = normalizeDuplicateKey(school.kabupatenKota);
    return existingSchools.find(
      (s) =>
        s.id !== school.id &&
        ((cleanNpsn && s.npsn.replace(/\D/g, '') === cleanNpsn) ||
          (normName &&
            normalizeDuplicateKey(s.namaSekolah) === normName &&
            normalizeDuplicateKey(s.kabupatenKota) === normKab))
    );
  }, [existingSchools, school]);

  const setField = <K extends keyof SchoolFormInput>(key: K, value: SchoolFormInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSavedToast(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedToast(null);

    const cleanNpsn = form.npsn.replace(/\D/g, '');
    if (!NPSN_REGEX.test(cleanNpsn)) {
      setError('NPSN harus terdiri dari 8 sampai 12 digit angka.');
      return;
    }
    if (form.namaSekolah.trim().length < 3) {
      setError('Nama sekolah minimal 3 karakter.');
      return;
    }

    const dupNpsn = existingSchools.find(
      (s) => s.id !== school.id && s.npsn.replace(/\D/g, '') === cleanNpsn
    );
    if (dupNpsn) {
      setError(
        `NPSN ${cleanNpsn} sudah digunakan oleh "${dupNpsn.namaSekolah}". Ubah NPSN atau hapus entri sekolah duplikat agar tidak dobel.`
      );
      return;
    }

    const normName = normalizeDuplicateKey(form.namaSekolah);
    const normKab = normalizeDuplicateKey(form.kabupatenKota);
    const dupName = existingSchools.find(
      (s) =>
        s.id !== school.id &&
        normalizeDuplicateKey(s.namaSekolah) === normName &&
        normalizeDuplicateKey(s.kabupatenKota) === normKab
    );
    if (dupName) {
      setError(
        `Sekolah "${dupName.namaSekolah}" di ${dupName.kabupatenKota} (NPSN ${dupName.npsn}) sudah ada di daftar. Hapus salah satu jika merupakan entri dobel.`
      );
      return;
    }

    setSaving(true);
    try {
      const payload: SchoolFormInput = {
        ...form,
        npsn: cleanNpsn,
        statusPendataan: 'draft',
      };
      await onSave(payload);
      setSavedToast('Perubahan identitas sekolah berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteSchool = async () => {
    if (!onDeleteSchool) return;
    setDeleting(true);
    setError(null);
    try {
      await onDeleteSchool(school);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data sekolah.');
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900">01. Identitas Sekolah</h2>
          <p className="text-sm text-slate-600 mt-1">
            Data pokok satuan pendidikan, pimpinan, kontak operator, listrik, internet, dan lahan.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </div>

      {duplicateSibling && (
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Terdeteksi Data Sekolah Dobel</p>
            <p className="text-xs mt-0.5">
              Sekolah ini memiliki NPSN atau nama yang sama dengan{' '}
              <span className="font-semibold">{duplicateSibling.namaSekolah}</span> (NPSN{' '}
              <span className="font-mono">{duplicateSibling.npsn}</span>). Jika entri ini ganda,
              Anda dapat menghapusnya pada bagian Hapus Sekolah di bawah halaman.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      {savedToast && (
        <div className="flex items-center gap-2 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedToast}</span>
        </div>
      )}

      {/* Bagian A: Identitas Pokok */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-bold text-slate-900 pb-3 mb-5 border-b border-slate-100">
          A. Profil &amp; Lokasi Satuan Pendidikan
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">NPSN *</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={12}
              value={form.npsn}
              onChange={(e) => setField('npsn', e.target.value.replace(/\D/g, ''))}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Sekolah *
            </label>
            <input
              type="text"
              maxLength={160}
              value={form.namaSekolah}
              onChange={(e) => setField('namaSekolah', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Jenjang *</label>
            <select
              value={form.jenjang}
              onChange={(e) => setField('jenjang', e.target.value as Jenjang)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            >
              {JENJANG_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Status</label>
            <select
              value={form.statusSekolah}
              onChange={(e) => setField('statusSekolah', e.target.value as StatusSekolah)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            >
              {STATUS_SEKOLAH_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Kabupaten / Kota *
            </label>
            <select
              value={form.kabupatenKota}
              onChange={(e) => setField('kabupatenKota', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            >
              {KABUPATEN_SULTRA.map((kab) => (
                <option key={kab} value={kab}>
                  {kab}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kecamatan</label>
            <input
              type="text"
              maxLength={80}
              value={form.kecamatan}
              onChange={(e) => setField('kecamatan', e.target.value)}
              placeholder="Nama kecamatan"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Alamat Lengkap Sekolah
            </label>
            <input
              type="text"
              maxLength={300}
              value={form.alamat}
              onChange={(e) => setField('alamat', e.target.value)}
              placeholder="Jalan, nomor, kelurahan/desa"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>
        </div>
      </section>

      {/* Bagian B: Kepala Sekolah & Operator */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-bold text-slate-900 pb-3 mb-5 border-b border-slate-100">
          B. Kepala Sekolah &amp; Kontak Operator
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Kepala Sekolah
            </label>
            <input
              type="text"
              maxLength={120}
              value={form.namaKepalaSekolah}
              onChange={(e) => setField('namaKepalaSekolah', e.target.value)}
              placeholder="Nama lengkap dan gelar"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              NIP Kepala Sekolah
            </label>
            <input
              type="text"
              maxLength={30}
              value={form.nipKepalaSekolah}
              onChange={(e) => setField('nipKepalaSekolah', e.target.value)}
              placeholder="18 digit NIP (jika ASN)"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Resmi Sekolah
            </label>
            <input
              type="email"
              maxLength={150}
              value={form.emailSekolah}
              onChange={(e) => setField('emailSekolah', e.target.value)}
              placeholder="sekolah@domain.sch.id"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Telepon Sekolah
            </label>
            <input
              type="text"
              maxLength={30}
              value={form.teleponSekolah}
              onChange={(e) => setField('teleponSekolah', e.target.value)}
              placeholder="0401-xxxxxx"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Operator Sekolah
            </label>
            <input
              type="text"
              maxLength={120}
              value={form.namaOperator}
              onChange={(e) => setField('namaOperator', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              No. HP / WhatsApp Operator
            </label>
            <input
              type="text"
              maxLength={30}
              value={form.teleponOperator}
              onChange={(e) => setField('teleponOperator', e.target.value)}
              placeholder="08xx-xxxx-xxxx"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>
        </div>
      </section>

      {/* Bagian C: Listrik, Internet, Air & Lahan */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-bold text-slate-900 pb-3 mb-5 border-b border-slate-100">
          C. Utilitas Sekolah (Listrik, Internet, Air Bersih &amp; Lahan)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Sumber Listrik
            </label>
            <select
              value={form.sumberListrik}
              onChange={(e) => setField('sumberListrik', e.target.value as SumberListrik)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            >
              {SUMBER_LISTRIK_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Daya Listrik (VA / Watt)
            </label>
            <input
              type="number"
              min={0}
              max={1000000}
              value={form.dayaListrikVa}
              onChange={(e) => setField('dayaListrikVa', Number(e.target.value) || 0)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Sumber Air Bersih
            </label>
            <select
              value={form.sumberAir}
              onChange={(e) => setField('sumberAir', e.target.value as SumberAir)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            >
              {SUMBER_AIR_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Akses Internet
            </label>
            <select
              value={form.aksesInternet}
              onChange={(e) => setField('aksesInternet', e.target.value as AksesInternet)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            >
              {AKSES_INTERNET_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Kecepatan Internet (Mbps)
            </label>
            <input
              type="number"
              min={0}
              max={10000}
              value={form.kecepatanInternetMbps}
              onChange={(e) => setField('kecepatanInternetMbps', Number(e.target.value) || 0)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Penyedia Layanan Internet
            </label>
            <input
              type="text"
              maxLength={80}
              value={form.penyediaInternet}
              onChange={(e) => setField('penyediaInternet', e.target.value)}
              placeholder="Contoh: IndiHome, Starlink, Telkomsel"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Luas Tanah (m²)
            </label>
            <input
              type="number"
              min={0}
              max={5000000}
              value={form.luasTanahM2}
              onChange={(e) => setField('luasTanahM2', Number(e.target.value) || 0)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Status Kepemilikan Tanah
            </label>
            <input
              type="text"
              maxLength={100}
              value={form.statusTanah}
              onChange={(e) => setField('statusTanah', e.target.value)}
              placeholder="Contoh: Milik Pemda / Sertifikat Hak Pakai / Hibah / Yayasan"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>
        </div>
      </section>

      {onDeleteSchool && (
        <section className="bg-white border border-red-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[#B91C1C]">
                Hapus Entri Sekolah (Bersihkan Data Dobel)
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Menghapus <span className="font-semibold text-slate-900">{school.namaSekolah}</span>{' '}
                (NPSN <span className="font-mono">{school.npsn}</span>) beserta seluruh data siswa,
                gedung, peralatan, usulan, dan ekstrakurikuler di dalamnya.
              </p>
            </div>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#B91C1C] bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                Hapus Sekolah Ini
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteSchool}
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-red-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deleting ? 'Menghapus...' : 'Ya, Hapus Permanen'}
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </form>
  );
}

function toFormInput(s: School): SchoolFormInput {
  return {
    npsn: s.npsn,
    namaSekolah: s.namaSekolah,
    jenjang: s.jenjang,
    statusSekolah: s.statusSekolah,
    kabupatenKota: s.kabupatenKota,
    kecamatan: s.kecamatan,
    alamat: s.alamat,
    kodePos: s.kodePos,
    namaKepalaSekolah: s.namaKepalaSekolah,
    nipKepalaSekolah: s.nipKepalaSekolah,
    teleponSekolah: s.teleponSekolah,
    emailSekolah: s.emailSekolah,
    namaOperator: s.namaOperator,
    teleponOperator: s.teleponOperator,
    akreditasi: s.akreditasi,
    kurikulum: s.kurikulum,
    sumberListrik: s.sumberListrik,
    dayaListrikVa: s.dayaListrikVa,
    aksesInternet: s.aksesInternet,
    kecepatanInternetMbps: s.kecepatanInternetMbps,
    penyediaInternet: s.penyediaInternet,
    sumberAir: s.sumberAir,
    luasTanahM2: s.luasTanahM2,
    statusTanah: s.statusTanah,
    statusPendataan: s.statusPendataan,
    catatanVerifikasi: s.catatanVerifikasi,
  };
}
