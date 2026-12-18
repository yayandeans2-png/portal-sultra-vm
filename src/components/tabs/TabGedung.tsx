import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  Building,
  Equipment,
  JENIS_RUANG_OPTIONS,
  KondisiSarpras,
  KONDISI_OPTIONS,
} from '../../types/education';
import { normalizeDuplicateKey, type BuildingInput } from '../../services/firestoreService';
import { formatNumber } from '../../utils/exportUtils';

interface TabGedungProps {
  items: Building[];
  equipment: Equipment[];
  readOnly: boolean;
  onSave: (input: BuildingInput, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onInspectEquipment: (buildingId: string) => void;
}

const DEFAULT_FORM: BuildingInput = {
  kodeGedung: '',
  namaGedung: '',
  jenisRuang: JENIS_RUANG_OPTIONS[0],
  jumlahUnit: 1,
  luasM2: 0,
  tahunBangun: 2020,
  kondisi: 'Baik',
  keterangan: '',
};

export function TabGedung({
  items,
  equipment,
  readOnly,
  onSave,
  onDelete,
  onInspectEquipment,
}: TabGedungProps) {
  const [filterKondisi, setFilterKondisi] = useState<'Semua' | KondisiSarpras>('Semua');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState<BuildingInput>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const equipmentCountByBuilding = useMemo(() => {
    const map: Record<string, number> = {};
    equipment.forEach((eq) => {
      if (eq.buildingId) {
        map[eq.buildingId] = (map[eq.buildingId] || 0) + 1;
      }
    });
    return map;
  }, [equipment]);

  const summary = useMemo(() => {
    return items.reduce(
      (acc, b) => {
        acc.totalUnit += b.jumlahUnit;
        if (b.kondisi === 'Baik') acc.baik += b.jumlahUnit;
        if (b.kondisi === 'Rusak Ringan') acc.ringan += b.jumlahUnit;
        if (b.kondisi === 'Rusak Berat') acc.berat += b.jumlahUnit;
        return acc;
      },
      { totalUnit: 0, baik: 0, ringan: 0, berat: 0 }
    );
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((b) => {
      if (filterKondisi !== 'Semua' && b.kondisi !== filterKondisi) return false;
      if (
        q &&
        !b.namaGedung.toLowerCase().includes(q) &&
        !b.jenisRuang.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, filterKondisi, search]);

  const openCreate = () => {
    setEditingId(undefined);
    setForm(DEFAULT_FORM);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (row: Building) => {
    setEditingId(row.id);
    setForm({
      kodeGedung: '',
      namaGedung: row.namaGedung,
      jenisRuang: row.jenisRuang,
      jumlahUnit: row.jumlahUnit,
      luasM2: row.luasM2,
      tahunBangun: row.tahunBangun,
      kondisi: row.kondisi,
      keterangan: row.keterangan,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.namaGedung.trim().length < 2) {
      setError('Nama gedung atau ruang minimal 2 karakter.');
      return;
    }

    const normNama = normalizeDuplicateKey(form.namaGedung);
    const normJenis = normalizeDuplicateKey(form.jenisRuang);
    const dupBuilding = items.find(
      (b) =>
        b.id !== editingId &&
        normalizeDuplicateKey(b.namaGedung) === normNama &&
        normalizeDuplicateKey(b.jenisRuang) === normJenis
    );
    if (dupBuilding) {
      setError(
        `Gedung / Ruang "${dupBuilding.namaGedung}" (${dupBuilding.jenisRuang}) sudah tercatat. Silakan edit baris yang sudah ada atau gunakan nama ruang berbeda agar tidak dobel.`
      );
      return;
    }

    setSaving(true);
    try {
      await onSave(form, editingId);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data gedung.');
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

  const pct = (val: number) =>
    summary.totalUnit > 0 ? Math.round((val / summary.totalUnit) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900">03. Data Gedung &amp; Ruang</h2>
          <p className="text-sm text-slate-600 mt-1">
            Inventarisasi gedung, ruang kelas, laboratorium, bengkel, dan sanitasi berdasarkan tiga
            kategori kondisi.
          </p>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Gedung / Ruang
          </button>
        )}
      </div>

      {/* Ringkasan Kondisi Gedung */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Ruang / Unit</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatNumber(summary.totalUnit)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {formatNumber(items.length)} data gedung/ruang
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Kondisi Baik</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
              {formatNumber(summary.baik)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {pct(summary.baik)}% layak pakai
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Rusak Ringan</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1">
              {formatNumber(summary.ringan)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {pct(summary.ringan)}% perlu pemeliharaan
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Rusak Berat</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#B91C1C] mt-1">
              {formatNumber(summary.berat)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {pct(summary.berat)}% prioritas rehabilitasi
            </p>
          </div>
        </div>

        {summary.totalUnit > 0 && (
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
            <div
              style={{ width: `${(summary.baik / summary.totalUnit) * 100}%` }}
              className="bg-[#16A34A] h-full"
              title={`Baik: ${summary.baik}`}
            />
            <div
              style={{ width: `${(summary.ringan / summary.totalUnit) * 100}%` }}
              className="bg-[#D97706] h-full"
              title={`Rusak Ringan: ${summary.ringan}`}
            />
            <div
              style={{ width: `${(summary.berat / summary.totalUnit) * 100}%` }}
              className="bg-[#DC2626] h-full"
              title={`Rusak Berat: ${summary.berat}`}
            />
          </div>
        )}
      </div>

      {/* Filter & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['Semua', ...KONDISI_OPTIONS] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterKondisi(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filterKondisi === k
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama gedung atau jenis ruang..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          />
        </div>
      </div>

      {/* Tabel Gedung / Ruang */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-900">
              {items.length === 0
                ? 'Belum ada gedung atau ruang yang didata'
                : 'Tidak ada gedung yang sesuai dengan filter'}
            </p>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              Catat seluruh ruang kelas, laboratorium, bengkel praktik, perpustakaan, dan fasilitas
              lainnya agar peralatan pada Tab 4 dapat dipetakan ke gedung terkait.
            </p>
            {!readOnly && items.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Catat Gedung Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="text-left px-4 py-3 whitespace-nowrap">Gedung / Ruang</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Jenis Ruang</th>
                  <th className="text-right px-3 py-3 whitespace-nowrap">Jumlah</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Kondisi</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Alat Terdata</th>
                  {!readOnly && (
                    <th className="text-right px-4 py-3 whitespace-nowrap">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((row) => {
                  const eqCount = equipmentCountByBuilding[row.id] || 0;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{row.namaGedung}</p>
                        {row.keterangan && (
                          <p className="text-xs text-slate-500">{row.keterangan}</p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{row.jenisRuang}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumber(row.jumlahUnit)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            row.kondisi === 'Baik'
                              ? 'text-[#15803D]'
                              : row.kondisi === 'Rusak Ringan'
                              ? 'text-[#B45309]'
                              : 'text-[#B91C1C]'
                          }`}
                        >
                          {row.kondisi}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onInspectEquipment(row.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C81] hover:underline whitespace-nowrap"
                        >
                          <span className="font-mono tabular-nums">{eqCount}</span> jenis alat
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                      {!readOnly && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="p-1.5 text-slate-500 hover:text-[#0F4C81] hover:bg-slate-100 rounded-md transition-colors"
                              aria-label={`Ubah ${row.namaGedung}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === row.id}
                              onClick={() => handleDelete(row.id)}
                              className="p-1.5 text-slate-500 hover:text-[#B91C1C] hover:bg-red-50 rounded-md transition-colors disabled:opacity-50"
                              aria-label={`Hapus ${row.namaGedung}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Ubah Gedung */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Ubah Data Gedung / Ruang' : 'Tambah Data Gedung / Ruang'}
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

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-[#B91C1C]">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Gedung / Ruang *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.namaGedung}
                  onChange={(e) => setForm({ ...form, namaGedung: e.target.value })}
                  placeholder="Contoh: Laboratorium Komputer 1 / Gedung RKB A"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Jenis / Fungsi Ruang *
                  </label>
                  <select
                    value={form.jenisRuang}
                    onChange={(e) => setForm({ ...form, jenisRuang: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  >
                    {JENIS_RUANG_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Jumlah Ruang *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={form.jumlahUnit}
                    onChange={(e) =>
                      setForm({ ...form, jumlahUnit: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Kondisi Fisik Bangunan *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {KONDISI_OPTIONS.map((k) => {
                    const active = form.kondisi === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setForm({ ...form, kondisi: k })}
                        className={`px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                          active
                            ? k === 'Baik'
                              ? 'bg-emerald-50 border-emerald-600 text-[#15803D]'
                              : k === 'Rusak Ringan'
                              ? 'bg-amber-50 border-amber-600 text-[#B45309]'
                              : 'bg-red-50 border-red-600 text-[#B91C1C]'
                            : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {k}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Keterangan Kondisi / Kerusakan
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={form.keterangan}
                  onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                  placeholder="Jelaskan kondisi atap, plafon, lantai, dinding, atau kebutuhan perbaikan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                />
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
                  {saving ? 'Menyimpan...' : 'Simpan Gedung'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
