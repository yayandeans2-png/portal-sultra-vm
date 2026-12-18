import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  Building,
  Equipment,
  KATEGORI_ALAT_OPTIONS,
  KondisiSarpras,
  KONDISI_OPTIONS,
  SUMBER_DANA_OPTIONS,
} from '../../types/education';
import { normalizeDuplicateKey, type EquipmentInput } from '../../services/firestoreService';
import { formatNumber } from '../../utils/exportUtils';

interface TabPeralatanProps {
  items: Equipment[];
  buildings: Building[];
  initialBuildingFilter: string;
  readOnly: boolean;
  onSave: (input: EquipmentInput, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const DEFAULT_FORM = (buildings: Building[]): EquipmentInput => ({
  buildingId: buildings[0]?.id || '',
  namaGedung: buildings[0]?.namaGedung || 'Umum / Seluruh Sekolah',
  namaAlat: '',
  kategoriAlat: KATEGORI_ALAT_OPTIONS[0],
  jumlahBaik: 1,
  jumlahRusakRingan: 0,
  jumlahRusakBerat: 0,
  tahunPerolehan: 2023,
  sumberDana: SUMBER_DANA_OPTIONS[0],
  keterangan: '',
});

export function TabPeralatan({
  items,
  buildings,
  initialBuildingFilter,
  readOnly,
  onSave,
  onDelete,
}: TabPeralatanProps) {
  const [filterBuilding, setFilterBuilding] = useState<string>(initialBuildingFilter || 'Semua');
  const [filterKondisi, setFilterKondisi] = useState<'Semua' | KondisiSarpras>('Semua');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState<EquipmentInput>(() => DEFAULT_FORM(buildings));
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setFilterBuilding(initialBuildingFilter || 'Semua');
  }, [initialBuildingFilter]);

  const summary = useMemo(() => {
    return items.reduce(
      (acc, e) => {
        acc.baik += e.jumlahBaik;
        acc.ringan += e.jumlahRusakRingan;
        acc.berat += e.jumlahRusakBerat;
        return acc;
      },
      { baik: 0, ringan: 0, berat: 0 }
    );
  }, [items]);

  const totalUnits = summary.baik + summary.ringan + summary.berat;

  const selectedFilterBuildingObj = useMemo(
    () => (filterBuilding !== 'Semua' && filterBuilding !== '' ? buildings.find((b) => b.id === filterBuilding) : undefined),
    [buildings, filterBuilding]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const targetBuildingName = selectedFilterBuildingObj
      ? normalizeDuplicateKey(selectedFilterBuildingObj.namaGedung)
      : '';
    return items.filter((e) => {
      if (filterBuilding !== 'Semua') {
        const matchesId = e.buildingId === filterBuilding;
        const matchesName =
          Boolean(targetBuildingName) &&
          normalizeDuplicateKey(e.namaGedung) === targetBuildingName;
        if (!matchesId && !matchesName) return false;
      }
      if (filterKondisi === 'Baik' && e.jumlahBaik === 0) return false;
      if (filterKondisi === 'Rusak Ringan' && e.jumlahRusakRingan === 0) return false;
      if (filterKondisi === 'Rusak Berat' && e.jumlahRusakBerat === 0) return false;
      if (
        q &&
        !e.namaAlat.toLowerCase().includes(q) &&
        !e.namaGedung.toLowerCase().includes(q) &&
        !e.kategoriAlat.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, filterBuilding, selectedFilterBuildingObj, filterKondisi, search]);

  const openCreate = () => {
    const preselectedBuilding =
      filterBuilding !== 'Semua'
        ? buildings.find((b) => b.id === filterBuilding)
        : buildings[0];
    setEditingId(undefined);
    setForm({
      ...DEFAULT_FORM(buildings),
      buildingId: preselectedBuilding?.id || '',
      namaGedung: preselectedBuilding?.namaGedung || 'Umum / Seluruh Sekolah',
    });
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (row: Equipment) => {
    setEditingId(row.id);
    setForm({
      buildingId: row.buildingId,
      namaGedung: row.namaGedung,
      namaAlat: row.namaAlat,
      kategoriAlat: row.kategoriAlat,
      jumlahBaik: row.jumlahBaik,
      jumlahRusakRingan: row.jumlahRusakRingan,
      jumlahRusakBerat: row.jumlahRusakBerat,
      tahunPerolehan: row.tahunPerolehan,
      sumberDana: row.sumberDana,
      keterangan: row.keterangan,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleBuildingChange = (buildingId: string) => {
    const found = buildings.find((b) => b.id === buildingId);
    setForm((prev) => ({
      ...prev,
      buildingId,
      namaGedung: found ? found.namaGedung : 'Umum / Seluruh Sekolah',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.namaAlat.trim().length < 2) {
      setError('Nama peralatan minimal 2 karakter.');
      return;
    }
    if (form.jumlahBaik + form.jumlahRusakRingan + form.jumlahRusakBerat <= 0) {
      setError('Total jumlah peralatan minimal 1 unit pada salah satu kondisi.');
      return;
    }

    const normAlat = normalizeDuplicateKey(form.namaAlat);
    const normGedung = normalizeDuplicateKey(form.namaGedung || 'Umum / Seluruh Sekolah');
    const dupEquip = items.find(
      (eq) =>
        eq.id !== editingId &&
        eq.buildingId === form.buildingId &&
        normalizeDuplicateKey(eq.namaGedung) === normGedung &&
        normalizeDuplicateKey(eq.namaAlat) === normAlat &&
        eq.tahunPerolehan === form.tahunPerolehan
    );
    if (dupEquip) {
      setError(
        `Peralatan "${dupEquip.namaAlat}" di ${dupEquip.namaGedung} (tahun ${dupEquip.tahunPerolehan}) sudah tercatat. Silakan edit jumlah unit pada data yang sudah ada agar tidak dobel.`
      );
      return;
    }

    setSaving(true);
    try {
      await onSave(form, editingId);
      // Pastikan data yang baru disimpan langsung terlihat di tabel (tidak tersembunyi oleh filter gedung/kondisi/pencarian aktif)
      if (filterBuilding !== 'Semua' && filterBuilding !== form.buildingId) {
        setFilterBuilding('Semua');
      }
      if (
        (filterKondisi === 'Baik' && form.jumlahBaik === 0) ||
        (filterKondisi === 'Rusak Ringan' && form.jumlahRusakRingan === 0) ||
        (filterKondisi === 'Rusak Berat' && form.jumlahRusakBerat === 0)
      ) {
        setFilterKondisi('Semua');
      }
      if (
        search.trim() &&
        !form.namaAlat.toLowerCase().includes(search.trim().toLowerCase()) &&
        !form.namaGedung.toLowerCase().includes(search.trim().toLowerCase())
      ) {
        setSearch('');
      }
      setSavedNotice(
        `Data peralatan "${form.namaAlat.trim()}" pada ${
          form.namaGedung || 'Umum / Seluruh Sekolah'
        } berhasil disimpan.`
      );
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data peralatan.');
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
          <h2 className="text-xl font-bold text-slate-900">04. Data Peralatan dalam Gedung</h2>
          <p className="text-sm text-slate-600 mt-1">
            Daftar peralatan, mebelair, dan sarana praktik di setiap gedung/ruang beserta rincian
            jumlah kondisi Baik, Rusak Ringan, dan Rusak Berat.
          </p>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Peralatan
          </button>
        )}
      </div>

      {/* Ringkasan Kondisi Peralatan */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Unit Peralatan</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatNumber(totalUnits)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">{items.length} jenis peralatan</p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Kondisi Baik</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
              {formatNumber(summary.baik)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {totalUnits > 0 ? `${Math.round((summary.baik / totalUnits) * 100)}%` : '0%'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Rusak Ringan</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1">
              {formatNumber(summary.ringan)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {totalUnits > 0 ? `${Math.round((summary.ringan / totalUnits) * 100)}%` : '0%'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Rusak Berat</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#B91C1C] mt-1">
              {formatNumber(summary.berat)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {totalUnits > 0 ? `${Math.round((summary.berat / totalUnits) * 100)}%` : '0%'}
            </p>
          </div>
        </div>

        {totalUnits > 0 && (
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
            <div
              style={{ width: `${(summary.baik / totalUnits) * 100}%` }}
              className="bg-[#16A34A] h-full"
            />
            <div
              style={{ width: `${(summary.ringan / totalUnits) * 100}%` }}
              className="bg-[#D97706] h-full"
            />
            <div
              style={{ width: `${(summary.berat / totalUnits) * 100}%` }}
              className="bg-[#DC2626] h-full"
            />
          </div>
        )}
      </div>

      {/* Filter Gedung, Kondisi & Pencarian */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={filterBuilding}
            onChange={(e) => setFilterBuilding(e.target.value)}
            aria-label="Filter gedung"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          >
            <option value="Semua">Semua Gedung / Ruang</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.namaGedung}
              </option>
            ))}
            <option value="">Umum / Seluruh Sekolah</option>
          </select>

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
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama peralatan..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          />
        </div>
      </div>

      {savedNotice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-[#15803D] flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {savedNotice}
          </span>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded-md"
            aria-label="Tutup pemberitahuan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {(filterBuilding !== 'Semua' || filterKondisi !== 'Semua' || search.trim() !== '') && (
        <div className="px-4 py-2.5 rounded-lg bg-sky-50 border border-sky-200 text-xs text-[#0F4C81] flex flex-wrap items-center justify-between gap-2">
          <span>
            Menampilkan{' '}
            <strong className="font-mono">{formatNumber(filtered.length)}</strong> dari{' '}
            <strong className="font-mono">{formatNumber(items.length)}</strong> jenis peralatan
            {filterBuilding !== 'Semua'
              ? ` khusus untuk "${
                  selectedFilterBuildingObj?.namaGedung || 'Umum / Seluruh Sekolah'
                }"`
              : ''}
            .
          </span>
          <button
            type="button"
            onClick={() => {
              setFilterBuilding('Semua');
              setFilterKondisi('Semua');
              setSearch('');
            }}
            className="font-semibold underline hover:text-[#0B3B66] whitespace-nowrap"
          >
            Tampilkan Semua Gedung
          </button>
        </div>
      )}

      {/* Tabel Data Peralatan */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-900">
              {items.length === 0
                ? 'Belum ada peralatan yang tercatat'
                : 'Tidak ada peralatan yang sesuai dengan filter'}
            </p>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              Catat peralatan praktik, komputer, mebelair, atau alat bantu SLB beserta lokasinya di
              dalam gedung/ruang.
            </p>
            {!readOnly && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Catat Peralatan
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="text-left px-4 py-3 whitespace-nowrap">Nama Peralatan</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Lokasi Gedung / Ruang</th>
                  <th className="text-right px-3 py-3 whitespace-nowrap">Total</th>
                  <th className="text-right px-3 py-3 whitespace-nowrap text-[#15803D]">Baik</th>
                  <th className="text-right px-3 py-3 whitespace-nowrap text-[#B45309]">
                    Rusak Ringan
                  </th>
                  <th className="text-right px-3 py-3 whitespace-nowrap text-[#B91C1C]">
                    Rusak Berat
                  </th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Perolehan</th>
                  {!readOnly && (
                    <th className="text-right px-4 py-3 whitespace-nowrap">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((row) => {
                  const rowTotal =
                    row.jumlahBaik + row.jumlahRusakRingan + row.jumlahRusakBerat;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{row.namaAlat}</p>
                        <p className="text-xs text-slate-500">
                          {row.kategoriAlat}
                          {row.keterangan ? ` · ${row.keterangan}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-slate-700">{row.namaGedung}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumber(rowTotal)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#15803D]">
                        {formatNumber(row.jumlahBaik)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#B45309]">
                        {formatNumber(row.jumlahRusakRingan)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-[#B91C1C]">
                        {formatNumber(row.jumlahRusakBerat)}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {row.sumberDana} · <span className="font-mono">{row.tahunPerolehan}</span>
                      </td>
                      {!readOnly && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="p-1.5 text-slate-500 hover:text-[#0F4C81] hover:bg-slate-100 rounded-md transition-colors"
                              aria-label={`Ubah ${row.namaAlat}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === row.id}
                              onClick={() => handleDelete(row.id)}
                              className="p-1.5 text-slate-500 hover:text-[#B91C1C] hover:bg-red-50 rounded-md transition-colors disabled:opacity-50"
                              aria-label={`Hapus ${row.namaAlat}`}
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

      {/* Modal Tambah / Ubah Peralatan */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Ubah Data Peralatan' : 'Tambah Data Peralatan'}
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
                  Lokasi Gedung / Ruang (Dari Tab 3) *
                </label>
                <select
                  value={form.buildingId}
                  onChange={(e) => handleBuildingChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                >
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.namaGedung} ({b.jenisRuang})
                    </option>
                  ))}
                  <option value="">Umum / Seluruh Sekolah</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Peralatan *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={form.namaAlat}
                    onChange={(e) => setForm({ ...form, namaAlat: e.target.value })}
                    placeholder="Contoh: PC Komputer / Mesin Bubut / Proyektor"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kategori Peralatan
                  </label>
                  <select
                    value={form.kategoriAlat}
                    onChange={(e) => setForm({ ...form, kategoriAlat: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  >
                    {KATEGORI_ALAT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-bold text-slate-900">
                    Jumlah Unit Berdasarkan 3 Kondisi
                  </p>
                  <span className="text-xs font-mono tabular-nums text-slate-600">
                    Total:{' '}
                    <strong className="text-slate-900">
                      {formatNumber(
                        form.jumlahBaik + form.jumlahRusakRingan + form.jumlahRusakBerat
                      )}
                    </strong>{' '}
                    unit
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#15803D] mb-1.5">
                      Baik
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={form.jumlahBaik}
                      onChange={(e) =>
                        setForm({ ...form, jumlahBaik: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#B45309] mb-1.5">
                      Rusak Ringan
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={form.jumlahRusakRingan}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          jumlahRusakRingan: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#B91C1C] mb-1.5">
                      Rusak Berat
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={form.jumlahRusakBerat}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          jumlahRusakBerat: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Sumber Dana
                  </label>
                  <select
                    value={form.sumberDana}
                    onChange={(e) => setForm({ ...form, sumberDana: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  >
                    {SUMBER_DANA_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tahun Perolehan
                  </label>
                  <input
                    type="number"
                    min={1970}
                    max={2035}
                    value={form.tahunPerolehan}
                    onChange={(e) =>
                      setForm({ ...form, tahunPerolehan: Number(e.target.value) || 2023 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Keterangan / Spesifikasi
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={form.keterangan}
                  onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                  placeholder="Contoh: Merk, kerusakan komponen, atau catatan inventaris"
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
                  {saving ? 'Menyimpan...' : 'Simpan Peralatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
