import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Search, X } from 'lucide-react';
import {
  Jenjang,
  JENJANG_OPTIONS,
  KABUPATEN_SULTRA,
  NPSN_REGEX,
  School,
  StatusSekolah,
  STATUS_SEKOLAH_OPTIONS,
} from '../types/education';
import { normalizeDuplicateKey, type SchoolFormInput } from '../services/firestoreService';
import { MASTER_SEKOLAH_SULTRA, MasterSchoolRef } from '../data/masterSekolahSultra';

interface SchoolModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: SchoolFormInput) => Promise<void>;
  defaultOperatorName: string;
  existingSchools: School[];
  onSelectExisting?: (schoolId: string) => void;
}

export function SchoolModal({
  open,
  onClose,
  onSubmit,
  defaultOperatorName,
  existingSchools,
  onSelectExisting,
}: SchoolModalProps) {
  const [refQuery, setRefQuery] = useState('');
  const [selectedRefNpsn, setSelectedRefNpsn] = useState<string | null>(null);
  const [npsn, setNpsn] = useState('');
  const [namaSekolah, setNamaSekolah] = useState('');
  const [jenjang, setJenjang] = useState<Jenjang>('SMA');
  const [statusSekolah, setStatusSekolah] = useState<StatusSekolah>('Negeri');
  const [kabupatenKota, setKabupatenKota] = useState(KABUPATEN_SULTRA[0]);
  const [kecamatan, setKecamatan] = useState('');
  const [namaKepalaSekolah, setNamaKepalaSekolah] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingByNpsn = useMemo(() => {
    const map = new Map<string, School>();
    existingSchools.forEach((s) => {
      const clean = s.npsn.replace(/\D/g, '');
      if (clean) map.set(clean, s);
    });
    return map;
  }, [existingSchools]);

  const duplicateMatch = useMemo(() => {
    const cleanNpsn = npsn.replace(/\D/g, '');
    if (cleanNpsn.length >= 8) {
      const byNpsn = existingByNpsn.get(cleanNpsn);
      if (byNpsn) {
        return {
          school: byNpsn,
          reason: `NPSN ${cleanNpsn} sudah terdaftar atas nama "${byNpsn.namaSekolah}".`,
        };
      }
    }
    const normName = normalizeDuplicateKey(namaSekolah);
    const normKab = normalizeDuplicateKey(kabupatenKota);
    if (normName.length >= 3) {
      const byName = existingSchools.find(
        (s) =>
          normalizeDuplicateKey(s.namaSekolah) === normName &&
          normalizeDuplicateKey(s.kabupatenKota) === normKab
      );
      if (byName) {
        return {
          school: byName,
          reason: `Sekolah "${byName.namaSekolah}" di ${byName.kabupatenKota} (NPSN ${byName.npsn}) sudah terdaftar.`,
        };
      }
    }
    return null;
  }, [npsn, namaSekolah, kabupatenKota, existingByNpsn, existingSchools]);

  const refMatches = useMemo(() => {
    const q = refQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return MASTER_SEKOLAH_SULTRA.filter(
      (s) =>
        s.namaSekolah.toLowerCase().includes(q) ||
        s.npsn.includes(q) ||
        s.kabupatenKota.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [refQuery]);

  if (!open) return null;

  const handlePickReference = (ref: MasterSchoolRef) => {
    const already = existingByNpsn.get(ref.npsn.replace(/\D/g, ''));
    if (already && onSelectExisting) {
      onSelectExisting(already.id);
      onClose();
      return;
    }
    setSelectedRefNpsn(ref.npsn);
    setNpsn(ref.npsn);
    setNamaSekolah(ref.namaSekolah);
    setJenjang(ref.jenjang);
    setStatusSekolah(ref.statusSekolah);
    setKabupatenKota(ref.kabupatenKota);
    setRefQuery('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanNpsn = npsn.replace(/\D/g, '');
    if (!NPSN_REGEX.test(cleanNpsn)) {
      setError('NPSN harus terdiri dari 8 sampai 12 digit angka.');
      return;
    }
    if (namaSekolah.trim().length < 3) {
      setError('Nama sekolah minimal 3 karakter.');
      return;
    }
    if (duplicateMatch) {
      setError(`${duplicateMatch.reason} Tidak dapat membuat input ganda.`);
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        npsn: cleanNpsn,
        namaSekolah: namaSekolah.trim(),
        jenjang,
        statusSekolah,
        kabupatenKota,
        kecamatan: kecamatan.trim(),
        alamat: '',
        kodePos: '',
        namaKepalaSekolah: namaKepalaSekolah.trim(),
        nipKepalaSekolah: '',
        teleponSekolah: '',
        emailSekolah: '',
        namaOperator: defaultOperatorName,
        teleponOperator: '',
        akreditasi: 'B',
        kurikulum: 'Kurikulum Merdeka',
        sumberListrik: 'PLN',
        dayaListrikVa: 13200,
        aksesInternet: 'Fiber Optik',
        kecepatanInternetMbps: 50,
        penyediaInternet: '',
        sumberAir: 'PDAM',
        luasTanahM2: 0,
        statusTanah:
          statusSekolah === 'Negeri' ? 'Milik Pemda / Pemerintah' : 'Yayasan',
        statusPendataan: 'draft',
        catatanVerifikasi: '',
      });
      setRefQuery('');
      setSelectedRefNpsn(null);
      setNpsn('');
      setNamaSekolah('');
      setKecamatan('');
      setNamaKepalaSekolah('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftarkan sekolah.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">Daftarkan Sekolah Baru</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-[#B91C1C]">
              {error}
            </div>
          )}

          {/* Pencarian Cepat Database Acuan Sekolah Sultra */}
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              Pilih dari Database Acuan Sekolah Sultra ({MASTER_SEKOLAH_SULTRA.length} Sekolah)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={refQuery}
                onChange={(e) => setRefQuery(e.target.value)}
                placeholder="Ketik NPSN, nama sekolah, atau kabupaten..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              />
            </div>

            {refMatches.length > 0 && (
              <div className="max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                {refMatches.map((ref) => {
                  const already = existingByNpsn.get(ref.npsn.replace(/\D/g, ''));
                  return (
                    <button
                      key={ref.npsn}
                      type="button"
                      onClick={() => handlePickReference(ref)}
                      className={`w-full text-left px-3 py-2 transition-colors flex items-center justify-between gap-2 ${
                        already ? 'bg-amber-50/70 hover:bg-amber-50' : 'hover:bg-sky-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {ref.namaSekolah}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          <span className="font-mono">{ref.npsn}</span> · {ref.jenjang}{' '}
                          {ref.statusSekolah} · {ref.kabupatenKota}
                        </p>
                      </div>
                      {already ? (
                        <span className="text-[11px] font-semibold text-amber-800 shrink-0 whitespace-nowrap">
                          Sudah Terdaftar · Buka
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#0F4C81] shrink-0">
                          Pilih
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {selectedRefNpsn && refMatches.length === 0 && (
              <p className="text-xs text-[#15803D] flex items-center gap-1.5 font-medium">
                <Check className="w-3.5 h-3.5 shrink-0" />
                Identitas sekolah terisi otomatis dari tabel acuan Sultra (NPSN {selectedRefNpsn}).
              </p>
            )}
          </div>

          {duplicateMatch && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Peringatan Dobel Input</p>
                  <p className="mt-0.5">{duplicateMatch.reason}</p>
                </div>
              </div>
              {onSelectExisting && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectExisting(duplicateMatch.school.id);
                    onClose();
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-amber-950 bg-amber-200/80 hover:bg-amber-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Buka Sekolah Ini
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                NPSN (8 Digit) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={12}
                required
                value={npsn}
                onChange={(e) => setNpsn(e.target.value.replace(/\D/g, ''))}
                placeholder="Contoh: 40402615"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Jenjang Pendidikan *
              </label>
              <select
                value={jenjang}
                onChange={(e) => setJenjang(e.target.value as Jenjang)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              >
                {JENJANG_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Sekolah *
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={namaSekolah}
              onChange={(e) => setNamaSekolah(e.target.value)}
              placeholder="Contoh: SMAN 1 Kendari / SMKN 2 Baubau / SLBN 1 Kolaka"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Status Sekolah
              </label>
              <select
                value={statusSekolah}
                onChange={(e) => setStatusSekolah(e.target.value as StatusSekolah)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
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
                Kabupaten / Kota (Sultra) *
              </label>
              <select
                value={kabupatenKota}
                onChange={(e) => setKabupatenKota(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              >
                {KABUPATEN_SULTRA.map((kab) => (
                  <option key={kab} value={kab}>
                    {kab}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kecamatan
              </label>
              <input
                type="text"
                maxLength={80}
                value={kecamatan}
                onChange={(e) => setKecamatan(e.target.value)}
                placeholder="Contoh: Kemaraya"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                maxLength={120}
                value={namaKepalaSekolah}
                onChange={(e) => setNamaKepalaSekolah(e.target.value)}
                placeholder="Nama lengkap beserta gelar"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              />
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || Boolean(duplicateMatch)}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {saving ? 'Menyimpan...' : 'Simpan & Lanjutkan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
