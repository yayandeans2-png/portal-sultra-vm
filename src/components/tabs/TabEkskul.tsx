import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  Extracurricular,
  KATEGORI_EKSKUL_OPTIONS,
  KONDISI_SARPRAS_EKSKUL_OPTIONS,
  KondisiSarprasEkskul,
  SARPRAS_EKSKUL_SUGGESTIONS,
  StatusEkskul,
  TINDAK_LANJUT_EKSKUL_OPTIONS,
  TindakLanjutEkskul,
} from '../../types/education';
import {
  normalizeDuplicateKey,
  type ExtracurricularInput,
} from '../../services/firestoreService';
import { formatNumber } from '../../utils/exportUtils';

interface TabEkskulProps {
  items: Extracurricular[];
  readOnly: boolean;
  onSave: (input: ExtracurricularInput, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const DEFAULT_FORM: ExtracurricularInput = {
  namaEkskul: '',
  kategori: KATEGORI_EKSKUL_OPTIONS[0],
  pembina: '',
  jumlahPesertaL: 0,
  jumlahPesertaP: 0,
  jadwalLatihan: '',
  statusAktif: 'Aktif',
  prestasiTerakhir: '',
  sarprasTersedia: '',
  jumlahAda: 0,
  kondisiSarpras: '',
  kebutuhanBelumTerpenuhi: '',
  jumlahButuh: 0,
  tindakLanjut: '',
};

function getKondisiColorClass(kondisi?: KondisiSarprasEkskul): string {
  if (kondisi === 'Baik') return 'text-[#15803D]';
  if (kondisi === 'Rusak Ringan') return 'text-[#B45309]';
  if (kondisi === 'Rusak Berat') return 'text-[#B91C1C]';
  return 'text-slate-500';
}

function getTindakLanjutColorClass(tindak?: TindakLanjutEkskul): string {
  if (tindak === 'Pengadaan Baru') return 'text-[#0F4C81]';
  if (tindak === 'Perbaikan') return 'text-[#B45309]';
  if (tindak === 'Penambahan') return 'text-[#15803D]';
  if (tindak === 'Penggantian') return 'text-[#B91C1C]';
  return 'text-slate-400';
}

const CUSTOM_SARPRAS_STORAGE_KEY = 'pendataan_custom_sarpras_ekskul_v1';
const CUSTOM_OPTION_VALUE = '__tambah_baru__';

function loadSavedCustomSarpras(): string[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_SARPRAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim().slice(0, 200));
  } catch {
    return [];
  }
}

export function TabEkskul({ items, readOnly, onSave, onDelete }: TabEkskulProps) {
  const [filterStatus, setFilterStatus] = useState<'Semua' | StatusEkskul>('Semua');
  const [filterTindakLanjut, setFilterTindakLanjut] = useState<'Semua' | Exclude<TindakLanjutEkskul, ''>>('Semua');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState<ExtracurricularInput>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [customSarprasList, setCustomSarprasList] = useState<string[]>(() =>
    loadSavedCustomSarpras()
  );
  const [addingSarpras, setAddingSarpras] = useState(false);
  const [newSarprasText, setNewSarprasText] = useState('');
  const [addingKebutuhan, setAddingKebutuhan] = useState(false);
  const [newKebutuhanText, setNewKebutuhanText] = useState('');

  const sarprasOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushUnique = (val?: string) => {
      const clean = (val ?? '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(clean);
    };
    SARPRAS_EKSKUL_SUGGESTIONS.forEach(pushUnique);
    customSarprasList.forEach(pushUnique);
    items.forEach((ek) => {
      pushUnique(ek.sarprasTersedia);
      pushUnique(ek.kebutuhanBelumTerpenuhi);
    });
    pushUnique(form.sarprasTersedia);
    pushUnique(form.kebutuhanBelumTerpenuhi);
    return list;
  }, [customSarprasList, items, form.sarprasTersedia, form.kebutuhanBelumTerpenuhi]);

  const persistCustomSarpras = (rawValue: string): string => {
    const clean = rawValue.trim().slice(0, 200);
    if (!clean) return '';
    setCustomSarprasList((prev) => {
      const exists =
        prev.some((v) => v.toLowerCase() === clean.toLowerCase()) ||
        SARPRAS_EKSKUL_SUGGESTIONS.some((v) => v.toLowerCase() === clean.toLowerCase());
      if (exists) return prev;
      const next = [...prev, clean];
      try {
        window.localStorage.setItem(CUSTOM_SARPRAS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
    return clean;
  };

  const handleConfirmAddSarpras = () => {
    const clean = persistCustomSarpras(newSarprasText);
    if (!clean) return;
    setForm((prev) => ({ ...prev, sarprasTersedia: clean }));
    setNewSarprasText('');
    setAddingSarpras(false);
  };

  const handleConfirmAddKebutuhan = () => {
    const clean = persistCustomSarpras(newKebutuhanText);
    if (!clean) return;
    setForm((prev) => ({ ...prev, kebutuhanBelumTerpenuhi: clean }));
    setNewKebutuhanText('');
    setAddingKebutuhan(false);
  };

  const summary = useMemo(() => {
    return items.reduce(
      (acc, ek) => {
        if (ek.statusAktif === 'Aktif') acc.aktif += 1;
        acc.l += ek.jumlahPesertaL;
        acc.p += ek.jumlahPesertaP;
        acc.totalAda += ek.jumlahAda ?? 0;
        acc.totalButuh += ek.jumlahButuh ?? 0;
        if (
          (ek.kebutuhanBelumTerpenuhi || '').trim().length > 0 ||
          (ek.jumlahButuh ?? 0) > 0 ||
          Boolean(ek.tindakLanjut)
        ) {
          acc.butuhTindakLanjut += 1;
        }
        return acc;
      },
      { aktif: 0, l: 0, p: 0, totalAda: 0, totalButuh: 0, butuhTindakLanjut: 0 }
    );
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((ek) => {
      if (filterStatus !== 'Semua' && ek.statusAktif !== filterStatus) return false;
      if (filterTindakLanjut !== 'Semua' && (ek.tindakLanjut || '') !== filterTindakLanjut) {
        return false;
      }
      if (
        q &&
        !ek.namaEkskul.toLowerCase().includes(q) &&
        !ek.kategori.toLowerCase().includes(q) &&
        !ek.pembina.toLowerCase().includes(q) &&
        !(ek.sarprasTersedia || '').toLowerCase().includes(q) &&
        !(ek.kebutuhanBelumTerpenuhi || '').toLowerCase().includes(q) &&
        !(ek.tindakLanjut || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, filterStatus, filterTindakLanjut, search]);

  const openCreate = () => {
    setEditingId(undefined);
    setForm(DEFAULT_FORM);
    setAddingSarpras(false);
    setNewSarprasText('');
    setAddingKebutuhan(false);
    setNewKebutuhanText('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (row: Extracurricular) => {
    setEditingId(row.id);
    setForm({
      namaEkskul: row.namaEkskul,
      kategori: row.kategori,
      pembina: row.pembina,
      jumlahPesertaL: row.jumlahPesertaL,
      jumlahPesertaP: row.jumlahPesertaP,
      jadwalLatihan: row.jadwalLatihan,
      statusAktif: row.statusAktif,
      prestasiTerakhir: row.prestasiTerakhir,
      sarprasTersedia: row.sarprasTersedia ?? '',
      jumlahAda: row.jumlahAda ?? 0,
      kondisiSarpras: row.kondisiSarpras ?? '',
      kebutuhanBelumTerpenuhi: row.kebutuhanBelumTerpenuhi ?? '',
      jumlahButuh: row.jumlahButuh ?? 0,
      tindakLanjut: row.tindakLanjut ?? '',
    });
    setAddingSarpras(false);
    setNewSarprasText('');
    setAddingKebutuhan(false);
    setNewKebutuhanText('');
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.namaEkskul.trim().length < 2) {
      setError('Nama ekstrakurikuler minimal 2 karakter.');
      return;
    }

    const normNama = normalizeDuplicateKey(form.namaEkskul);
    const dupEkskul = items.find(
      (ek) => ek.id !== editingId && normalizeDuplicateKey(ek.namaEkskul) === normNama
    );
    if (dupEkskul) {
      setError(
        `Ekstrakurikuler "${dupEkskul.namaEkskul}" sudah terdaftar di sekolah ini. Silakan edit data yang sudah ada agar tidak dobel.`
      );
      return;
    }

    const payload: ExtracurricularInput = { ...form };
    if (addingSarpras && newSarprasText.trim()) {
      payload.sarprasTersedia = persistCustomSarpras(newSarprasText);
    }
    if (addingKebutuhan && newKebutuhanText.trim()) {
      payload.kebutuhanBelumTerpenuhi = persistCustomSarpras(newKebutuhanText);
    }

    setSaving(true);
    try {
      await onSave(payload, editingId);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data ekstrakurikuler.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900">06. Ekstrakurikuler</h2>
          <p className="text-sm text-slate-600 mt-1">
            Daftar kegiatan ekstrakurikuler beserta sarpras tersedia, kondisi, kebutuhan belum
            terpenuhi, dan tindak lanjut pengadaannya.
          </p>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Ekstrakurikuler
          </button>
        )}
      </div>

      {/* Ringkasan Ekskul */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Ekstrakurikuler</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumber(items.length)}
          </p>
          <p className="text-xs text-[#15803D] mt-1">{summary.aktif} kegiatan aktif</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Partisipasi Peserta</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumber(summary.l + summary.p)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-1">
            L: {formatNumber(summary.l)} · P: {formatNumber(summary.p)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Sarpras Tersedia</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F4C81] mt-1">
            {formatNumber(summary.totalAda)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Total unit sarpras ekskul ada</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Kebutuhan &amp; Tindak Lanjut</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1">
            {formatNumber(summary.totalButuh)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {formatNumber(summary.butuhTindakLanjut)} ekskul butuh tindak lanjut
          </p>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(['Semua', 'Aktif', 'Tidak Aktif'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filterStatus === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <select
            value={filterTindakLanjut}
            onChange={(e) =>
              setFilterTindakLanjut(
                e.target.value as 'Semua' | Exclude<TindakLanjutEkskul, ''>
              )
            }
            aria-label="Filter tindak lanjut"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          >
            <option value="Semua">Semua Tindak Lanjut</option>
            {TINDAK_LANJUT_EKSKUL_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ekskul, sarpras, atau kebutuhan..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          />
        </div>
      </div>

      {/* Tabel Ekstrakurikuler */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-900">
              {items.length === 0
                ? 'Belum ada ekstrakurikuler yang didata'
                : 'Tidak ada ekstrakurikuler yang sesuai dengan filter'}
            </p>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              Tambahkan kegiatan Pramuka, Paskibra, PMR, olahraga, seni tradisional Sulawesi
              Tenggara, beserta data sarpras dan tindak lanjutnya.
            </p>
            {!readOnly && items.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Catat Ekstrakurikuler Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="text-left px-4 py-3 whitespace-nowrap">Ekstrakurikuler</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Pembina &amp; Jadwal</th>
                  <th className="text-right px-3 py-3 whitespace-nowrap">Peserta</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Sarpras Tersedia</th>
                  <th className="text-right px-3 py-3 whitespace-nowrap">Jml Ada</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Kondisi</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">
                    Kebutuhan Belum Terpenuhi
                  </th>
                  <th className="text-right px-3 py-3 whitespace-nowrap">Jml Butuh</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Tindak Lanjut</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Status</th>
                  {!readOnly && (
                    <th className="text-right px-4 py-3 whitespace-nowrap">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors align-top">
                    <td className="px-4 py-3 min-w-[180px]">
                      <p className="font-semibold text-slate-900">{row.namaEkskul}</p>
                      <p className="text-xs text-slate-500">{row.kategori}</p>
                      {row.prestasiTerakhir && (
                        <p className="text-xs text-[#0F4C81] mt-1">
                          Prestasi: {row.prestasiTerakhir}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 min-w-[150px]">
                      <p className="text-slate-800">{row.pembina || '—'}</p>
                      <p className="text-xs text-slate-500">
                        {row.jadwalLatihan || 'Jadwal fleksibel'}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <p className="font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumber(row.jumlahPesertaL + row.jumlahPesertaP)}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500">
                        L:{formatNumber(row.jumlahPesertaL)} · P:{formatNumber(row.jumlahPesertaP)}
                      </p>
                    </td>
                    <td className="px-3 py-3 min-w-[160px] text-slate-800">
                      {row.sarprasTersedia || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatNumber(row.jumlahAda ?? 0)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${getKondisiColorClass(
                          row.kondisiSarpras
                        )}`}
                      >
                        {row.kondisiSarpras || '—'}
                      </span>
                    </td>
                    <td className="px-3 py-3 min-w-[170px] text-slate-800">
                      {row.kebutuhanBelumTerpenuhi || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatNumber(row.jumlahButuh ?? 0)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${getTindakLanjutColorClass(
                          row.tindakLanjut
                        )}`}
                      >
                        {row.tindakLanjut || '—'}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          row.statusAktif === 'Aktif' ? 'text-[#15803D]' : 'text-slate-500'
                        }`}
                      >
                        {row.statusAktif}
                      </span>
                    </td>
                    {!readOnly && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="p-1.5 text-slate-500 hover:text-[#0F4C81] hover:bg-slate-100 rounded-md transition-colors"
                            aria-label={`Ubah ${row.namaEkskul}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === row.id}
                            onClick={() => handleDelete(row.id)}
                            className="p-1.5 text-slate-500 hover:text-[#B91C1C] hover:bg-red-50 rounded-md transition-colors disabled:opacity-50"
                            aria-label={`Hapus ${row.namaEkskul}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Ubah Ekskul */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Ubah Data Ekstrakurikuler' : 'Tambah Ekstrakurikuler'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-[#B91C1C]">
                  {error}
                </div>
              )}

              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nama Ekstrakurikuler *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={form.namaEkskul}
                      onChange={(e) => setForm({ ...form, namaEkskul: e.target.value })}
                      placeholder="Contoh: Pramuka, Paskibra, Tari Lulo, Robotika"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kategori
                    </label>
                    <select
                      value={form.kategori}
                      onChange={(e) => setForm({ ...form, kategori: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    >
                      {KATEGORI_EKSKUL_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nama Pembina / Pelatih
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={form.pembina}
                      onChange={(e) => setForm({ ...form, pembina: e.target.value })}
                      placeholder="Nama guru pembina"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Jadwal Latihan
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={form.jadwalLatihan}
                      onChange={(e) => setForm({ ...form, jadwalLatihan: e.target.value })}
                      placeholder="Contoh: Jumat & Sabtu, 15.30 WITA"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Peserta Laki-laki
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      value={form.jumlahPesertaL}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          jumlahPesertaL: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Peserta Perempuan
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      value={form.jumlahPesertaP}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          jumlahPesertaP: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Status Kegiatan
                    </label>
                    <select
                      value={form.statusAktif}
                      onChange={(e) =>
                        setForm({ ...form, statusAktif: e.target.value as StatusEkskul })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    >
                      <option value="Aktif">Aktif</option>
                      <option value="Tidak Aktif">Tidak Aktif</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Prestasi Terakhir (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={form.prestasiTerakhir}
                    onChange={(e) => setForm({ ...form, prestasiTerakhir: e.target.value })}
                    placeholder="Contoh: Juara 2 O2SN Tingkat Provinsi Sultra 2025"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  />
                </div>
              </div>

              {/* Bagian Sarpras & Tindak Lanjut */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Sarpras Tersedia, Kebutuhan &amp; Tindak Lanjut
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih dari daftar atau klik tombol <strong>+ Tambah</strong> untuk menginput
                    sendiri sarpras yang belum ada di daftar.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                  <div className="sm:col-span-7 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Sarpras Tersedia
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={form.sarprasTersedia ?? ''}
                        onChange={(e) => {
                          if (e.target.value === CUSTOM_OPTION_VALUE) {
                            setAddingSarpras(true);
                            return;
                          }
                          setForm({ ...form, sarprasTersedia: e.target.value });
                        }}
                        className="w-full min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                      >
                        <option value="">— Pilih Sarpras Tersedia —</option>
                        {sarprasOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                        <option value={CUSTOM_OPTION_VALUE}>
                          + Input Sarpras Lainnya (Tidak Ada di Daftar)...
                        </option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingSarpras((prev) => !prev);
                          setNewSarprasText('');
                        }}
                        title="Tambah sarpras baru yang tidak ada di daftar"
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-[#0F4C81] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah
                      </button>
                    </div>

                    {addingSarpras && (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          maxLength={200}
                          value={newSarprasText}
                          onChange={(e) => setNewSarprasText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleConfirmAddSarpras();
                            }
                          }}
                          placeholder="Ketik nama sarpras tersedia baru..."
                          className="flex-1 min-w-0 px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={handleConfirmAddSarpras}
                            disabled={!newSarprasText.trim()}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                          >
                            Tambahkan
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAddingSarpras(false);
                              setNewSarprasText('');
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Jml Ada
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={form.jumlahAda ?? 0}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          jumlahAda: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kondisi
                    </label>
                    <select
                      value={form.kondisiSarpras ?? ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          kondisiSarpras: e.target.value as KondisiSarprasEkskul,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    >
                      <option value="">— Pilih Kondisi —</option>
                      {KONDISI_SARPRAS_EKSKUL_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                  <div className="sm:col-span-7 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kebutuhan Belum Terpenuhi
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={form.kebutuhanBelumTerpenuhi ?? ''}
                        onChange={(e) => {
                          if (e.target.value === CUSTOM_OPTION_VALUE) {
                            setAddingKebutuhan(true);
                            return;
                          }
                          setForm({ ...form, kebutuhanBelumTerpenuhi: e.target.value });
                        }}
                        className="w-full min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                      >
                        <option value="">— Pilih Kebutuhan Belum Terpenuhi —</option>
                        {sarprasOptions
                          .filter((opt) => opt !== 'Belum Ada Sarpras')
                          .map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        <option value={CUSTOM_OPTION_VALUE}>
                          + Input Kebutuhan Lainnya (Tidak Ada di Daftar)...
                        </option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingKebutuhan((prev) => !prev);
                          setNewKebutuhanText('');
                        }}
                        title="Tambah kebutuhan baru yang tidak ada di daftar"
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-[#0F4C81] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah
                      </button>
                    </div>

                    {addingKebutuhan && (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          maxLength={200}
                          value={newKebutuhanText}
                          onChange={(e) => setNewKebutuhanText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleConfirmAddKebutuhan();
                            }
                          }}
                          placeholder="Ketik kebutuhan sarpras baru (mis. Tenda regu, seragam tari)..."
                          className="flex-1 min-w-0 px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={handleConfirmAddKebutuhan}
                            disabled={!newKebutuhanText.trim()}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                          >
                            Tambahkan
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAddingKebutuhan(false);
                              setNewKebutuhanText('');
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Jml Butuh
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={form.jumlahButuh ?? 0}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          jumlahButuh: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tindak Lanjut
                    </label>
                    <select
                      value={form.tindakLanjut ?? ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          tindakLanjut: e.target.value as TindakLanjutEkskul,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    >
                      <option value="">— Pilih Tindak Lanjut —</option>
                      {TINDAK_LANJUT_EKSKUL_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Ekstrakurikuler'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
