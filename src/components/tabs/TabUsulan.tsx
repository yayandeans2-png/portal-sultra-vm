import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  JENIS_PENGADAAN_BY_USULAN,
  JenisUsulan,
  JENIS_USULAN_OPTIONS,
  PrioritasUsulan,
  PRIORITAS_OPTIONS,
  Proposal,
  SATUAN_OPTIONS,
} from '../../types/education';
import { normalizeDuplicateKey, type ProposalInput } from '../../services/firestoreService';
import { formatNumber, formatRupiah } from '../../utils/exportUtils';

interface TabUsulanProps {
  items: Proposal[];
  readOnly: boolean;
  onSave: (input: ProposalInput, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const DEFAULT_FORM: ProposalInput = {
  jenisUsulan: 'Gedung / Ruang',
  namaUsulan: '',
  jenisPengadaan: JENIS_PENGADAAN_BY_USULAN['Gedung / Ruang'][0],
  jumlah: 1,
  satuan: 'Ruang',
  prioritas: 'Tinggi',
  estimasiAnggaran: 0,
  alasanKebutuhan: '',
  statusUsulan: 'Diusulkan',
  catatanDinas: '',
};

export function TabUsulan({ items, readOnly, onSave, onDelete }: TabUsulanProps) {
  const [filterJenis, setFilterJenis] = useState<'Semua' | JenisUsulan>('Semua');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState<ProposalInput>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const summary = useMemo(() => {
    return items.reduce(
      (acc, p) => {
        if (p.jenisUsulan === 'Gedung / Ruang') acc.gedung += 1;
        else acc.alat += 1;
        if (p.prioritas === 'Mendesak') acc.mendesak += 1;
        acc.anggaran += p.estimasiAnggaran;
        return acc;
      },
      { gedung: 0, alat: 0, mendesak: 0, anggaran: 0 }
    );
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((p) => {
      if (filterJenis !== 'Semua' && p.jenisUsulan !== filterJenis) return false;
      if (
        q &&
        !p.namaUsulan.toLowerCase().includes(q) &&
        !p.jenisPengadaan.toLowerCase().includes(q) &&
        !p.alasanKebutuhan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, filterJenis, search]);

  const openCreate = () => {
    setEditingId(undefined);
    setForm(DEFAULT_FORM);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (row: Proposal) => {
    setEditingId(row.id);
    setForm({
      jenisUsulan: row.jenisUsulan,
      namaUsulan: row.namaUsulan,
      jenisPengadaan: row.jenisPengadaan,
      jumlah: row.jumlah,
      satuan: row.satuan,
      prioritas: row.prioritas,
      estimasiAnggaran: row.estimasiAnggaran,
      alasanKebutuhan: row.alasanKebutuhan,
      statusUsulan: row.statusUsulan,
      catatanDinas: row.catatanDinas,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleJenisChange = (jenisUsulan: JenisUsulan) => {
    setForm((prev) => ({
      ...prev,
      jenisUsulan,
      jenisPengadaan: JENIS_PENGADAAN_BY_USULAN[jenisUsulan][0],
      satuan: jenisUsulan === 'Gedung / Ruang' ? 'Ruang' : 'Unit',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.namaUsulan.trim().length < 3) {
      setError('Nama usulan kebutuhan minimal 3 karakter.');
      return;
    }
    if (form.alasanKebutuhan.trim().length < 3) {
      setError('Alasan / urgensi kebutuhan wajib diisi minimal 3 karakter.');
      return;
    }

    const normNama = normalizeDuplicateKey(form.namaUsulan);
    const normPengadaan = normalizeDuplicateKey(form.jenisPengadaan);
    const dupProposal = items.find(
      (p) =>
        p.id !== editingId &&
        p.jenisUsulan === form.jenisUsulan &&
        normalizeDuplicateKey(p.namaUsulan) === normNama &&
        normalizeDuplicateKey(p.jenisPengadaan) === normPengadaan
    );
    if (dupProposal) {
      setError(
        `Usulan "${dupProposal.namaUsulan}" (${dupProposal.jenisPengadaan}) sudah diajukan sebelumnya. Silakan edit usulan yang sudah ada agar tidak dobel.`
      );
      return;
    }

    setSaving(true);
    try {
      await onSave(form, editingId);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan usulan kebutuhan.');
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
          <h2 className="text-xl font-bold text-slate-900">05. Usulan Kebutuhan Sarpras</h2>
          <p className="text-sm text-slate-600 mt-1">
            Pengajuan kebutuhan pembangunan/rehabilitasi gedung maupun pengadaan peralatan kepada
            Dinas Pendidikan Provinsi Sulawesi Tenggara.
          </p>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Ajukan Usulan Baru
          </button>
        )}
      </div>

      {/* Ringkasan Usulan */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Usulan</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumber(items.length)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Gedung: {summary.gedung} · Peralatan: {summary.alat}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Usulan Gedung / Ruang</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F4C81] mt-1">
            {formatNumber(summary.gedung)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Pembangunan &amp; rehabilitasi</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Prioritas Mendesak</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#B91C1C] mt-1">
            {formatNumber(summary.mendesak)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Perlu penanganan segera</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Estimasi Anggaran</p>
          <p className="text-lg lg:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {formatRupiah(summary.anggaran)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Perkiraan kebutuhan dana</p>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['Semua', ...JENIS_USULAN_OPTIONS] as const).map((j) => (
            <button
              key={j}
              type="button"
              onClick={() => setFilterJenis(j)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filterJenis === j
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {j}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari usulan kebutuhan..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          />
        </div>
      </div>

      {/* Tabel Usulan */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-900">
              {items.length === 0
                ? 'Belum ada usulan kebutuhan yang diajukan'
                : 'Tidak ada usulan yang sesuai dengan filter'}
            </p>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              Ajukan kebutuhan ruang kelas baru, rehabilitasi gedung rusak berat, maupun pengadaan
              peralatan praktik sekolah.
            </p>
            {!readOnly && items.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Buat Usulan Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="text-left px-4 py-3 whitespace-nowrap">Usulan &amp; Justifikasi</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Jenis</th>
                  <th className="text-right px-3 py-3 whitespace-nowrap">Volume</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Prioritas</th>
                  <th className="text-right px-3 py-3 whitespace-nowrap">Estimasi</th>
                  {!readOnly && (
                    <th className="text-right px-4 py-3 whitespace-nowrap">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 max-w-md">
                      <p className="font-semibold text-slate-900">{row.namaUsulan}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{row.alasanKebutuhan}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-slate-900 font-medium whitespace-nowrap">
                        {row.jenisUsulan}
                      </p>
                      <p className="text-xs text-slate-500">{row.jenisPengadaan}</p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-900">
                      {formatNumber(row.jumlah)} {row.satuan}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          row.prioritas === 'Mendesak'
                            ? 'text-[#B91C1C]'
                            : row.prioritas === 'Tinggi'
                            ? 'text-[#B45309]'
                            : 'text-slate-600'
                        }`}
                      >
                        {row.prioritas}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-800">
                      {row.estimasiAnggaran > 0 ? formatRupiah(row.estimasiAnggaran) : '—'}
                    </td>
                    {!readOnly && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="p-1.5 text-slate-500 hover:text-[#0F4C81] hover:bg-slate-100 rounded-md transition-colors"
                            aria-label={`Ubah usulan ${row.namaUsulan}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === row.id}
                            onClick={() => handleDelete(row.id)}
                            className="p-1.5 text-slate-500 hover:text-[#B91C1C] hover:bg-red-50 rounded-md transition-colors disabled:opacity-50"
                            aria-label={`Hapus usulan ${row.namaUsulan}`}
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

      {/* Modal Tambah / Ubah Usulan */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Ubah Usulan Kebutuhan' : 'Ajukan Usulan Kebutuhan'}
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
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Kategori Usulan *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {JENIS_USULAN_OPTIONS.map((j) => (
                    <button
                      key={j}
                      type="button"
                      onClick={() => handleJenisChange(j)}
                      className={`px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                        form.jenisUsulan === j
                          ? 'bg-[#0F4C81]/10 border-[#0F4C81] text-[#0F4C81]'
                          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {j}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jenis Pengadaan / Pekerjaan
                </label>
                <select
                  value={form.jenisPengadaan}
                  onChange={(e) => setForm({ ...form, jenisPengadaan: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                >
                  {JENIS_PENGADAAN_BY_USULAN[form.jenisUsulan].map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Usulan Kebutuhan *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={form.namaUsulan}
                  onChange={(e) => setForm({ ...form, namaUsulan: e.target.value })}
                  placeholder="Contoh: Rehabilitasi Berat 3 Ruang Kelas / Pengadaan 15 Unit PC Lab"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Jumlah *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    required
                    value={form.jumlah}
                    onChange={(e) =>
                      setForm({ ...form, jumlah: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Satuan
                  </label>
                  <select
                    value={form.satuan}
                    onChange={(e) => setForm({ ...form, satuan: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  >
                    {SATUAN_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Prioritas
                  </label>
                  <select
                    value={form.prioritas}
                    onChange={(e) =>
                      setForm({ ...form, prioritas: e.target.value as PrioritasUsulan })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  >
                    {PRIORITAS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Estimasi Kebutuhan Anggaran (Rupiah, opsional)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000000000}
                  step={100000}
                  value={form.estimasiAnggaran}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      estimasiAnggaran: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Alasan &amp; Urgensi Kebutuhan *
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={600}
                  value={form.alasanKebutuhan}
                  onChange={(e) => setForm({ ...form, alasanKebutuhan: e.target.value })}
                  placeholder="Jelaskan kondisi saat ini, dampak bagi pembelajaran, dan jumlah siswa yang terbantu"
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
                  {saving ? 'Menyimpan...' : 'Simpan Usulan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
