import React, { useMemo, useState } from 'react';
import { Check, Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  JenisKelamin,
  Jenjang,
  KELAS_SUGGESTIONS_BY_JENJANG,
  School,
  STATUS_BANTUAN_OPTIONS,
  STATUS_EKONOMI_OPTIONS,
  StatusBantuan,
  StatusEkonomi,
  Student,
} from '../../types/education';
import { normalizeDuplicateKey, type StudentInput } from '../../services/firestoreService';
import { exportStudentsCsv, formatNumber, formatTanggalIndo } from '../../utils/exportUtils';

interface TabSiswaProps {
  school: School;
  jenjang: Jenjang;
  items: Student[];
  readOnly: boolean;
  onSave: (input: StudentInput, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const DEFAULT_FORM = (jenjang: Jenjang): StudentInput => ({
  nisn: '',
  nama: '',
  jenisKelamin: 'L',
  tanggalLahir: '',
  kelas: KELAS_SUGGESTIONS_BY_JENJANG[jenjang][0] || '',
  statusEkonomi: 'Mampu',
  statusBantuan: 'Tidak Menerima KIP/PIP',
});

type ViewMode = 'daftar' | 'rekap_kelas';

export function TabSiswa({
  school,
  jenjang,
  items,
  readOnly,
  onSave,
  onDelete,
}: TabSiswaProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('daftar');
  const [filterKelas, setFilterKelas] = useState<string>('Semua');
  const [filterEkonomi, setFilterEkonomi] = useState<'Semua' | StatusEkonomi>('Semua');
  const [filterBantuan, setFilterBantuan] = useState<'Semua' | StatusBantuan>('Semua');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState<StudentInput>(() => DEFAULT_FORM(jenjang));
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const uniqueClasses = useMemo(() => {
    const set = new Set(items.map((s) => s.kelas).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filterKelas !== 'Semua' && item.kelas !== filterKelas) return false;
      if (filterEkonomi !== 'Semua' && item.statusEkonomi !== filterEkonomi) return false;
      if (filterBantuan !== 'Semua' && item.statusBantuan !== filterBantuan) return false;
      if (
        q &&
        !item.nama.toLowerCase().includes(q) &&
        !item.nisn.toLowerCase().includes(q) &&
        !item.kelas.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, filterKelas, filterEkonomi, filterBantuan, search]);

  const totals = useMemo(() => {
    return items.reduce(
      (acc, s) => {
        if (s.jenisKelamin === 'L') acc.l += 1;
        else acc.p += 1;
        if (s.statusEkonomi === 'Mampu') acc.mampu += 1;
        else acc.tidakMampu += 1;
        if (s.statusBantuan === 'Penerima PIP') acc.pip += 1;
        else if (s.statusBantuan === 'Penerima KIP') acc.kip += 1;
        else acc.tidakMenerima += 1;
        if (s.statusEkonomi === 'Tidak Mampu' && s.statusBantuan === 'Tidak Menerima KIP/PIP') {
          acc.tidakMampuBelumBantuan += 1;
        }
        return acc;
      },
      {
        l: 0,
        p: 0,
        mampu: 0,
        tidakMampu: 0,
        pip: 0,
        kip: 0,
        tidakMenerima: 0,
        tidakMampuBelumBantuan: 0,
      }
    );
  }, [items]);

  const classRecap = useMemo(() => {
    const map = new Map<
      string,
      {
        kelas: string;
        l: number;
        p: number;
        mampu: number;
        tidakMampu: number;
        pip: number;
        kip: number;
        tidakMenerima: number;
      }
    >();
    items.forEach((s) => {
      const key = s.kelas || 'Tanpa Kelas';
      const entry = map.get(key) || {
        kelas: key,
        l: 0,
        p: 0,
        mampu: 0,
        tidakMampu: 0,
        pip: 0,
        kip: 0,
        tidakMenerima: 0,
      };
      if (s.jenisKelamin === 'L') entry.l += 1;
      else entry.p += 1;
      if (s.statusEkonomi === 'Mampu') entry.mampu += 1;
      else entry.tidakMampu += 1;
      if (s.statusBantuan === 'Penerima PIP') entry.pip += 1;
      else if (s.statusBantuan === 'Penerima KIP') entry.kip += 1;
      else entry.tidakMenerima += 1;
      map.set(key, entry);
    });
    return Array.from(map.values()).sort((a, b) => a.kelas.localeCompare(b.kelas, 'id'));
  }, [items]);

  const openCreate = () => {
    setEditingId(undefined);
    setForm({
      ...DEFAULT_FORM(jenjang),
      kelas: filterKelas !== 'Semua' ? filterKelas : DEFAULT_FORM(jenjang).kelas,
    });
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (row: Student) => {
    setEditingId(row.id);
    setForm({
      nisn: row.nisn,
      nama: row.nama,
      jenisKelamin: row.jenisKelamin,
      tanggalLahir: row.tanggalLahir,
      kelas: row.kelas,
      statusEkonomi: row.statusEkonomi,
      statusBantuan: row.statusBantuan,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleEkonomiChange = (statusEkonomi: StatusEkonomi) => {
    setForm((prev) => ({
      ...prev,
      statusEkonomi,
      statusBantuan: statusEkonomi === 'Mampu' ? 'Tidak Menerima KIP/PIP' : prev.statusBantuan,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanNisn = form.nisn.trim().replace(/[^0-9A-Za-z-]/g, '');
    if (!cleanNisn) {
      setError('NISN wajib diisi.');
      return;
    }
    if (form.nama.trim().length < 2) {
      setError('Nama siswa minimal 2 karakter.');
      return;
    }
    if (!form.tanggalLahir.trim()) {
      setError('Tanggal lahir wajib diisi.');
      return;
    }
    if (!form.kelas.trim()) {
      setError('Kelas wajib diisi.');
      return;
    }

    const normalizedNisn = cleanNisn.toLowerCase();
    const dupNisn = items.find(
      (s) => s.id !== editingId && s.nisn.trim().toLowerCase() === normalizedNisn
    );
    if (dupNisn) {
      setError(
        `Siswa dengan NISN ${dupNisn.nisn} sudah terdaftar atas nama "${dupNisn.nama}" (Kelas ${dupNisn.kelas}). Silakan edit data yang sudah ada agar tidak dobel.`
      );
      return;
    }

    const normNama = normalizeDuplicateKey(form.nama);
    const normKelas = normalizeDuplicateKey(form.kelas);
    const normTgl = form.tanggalLahir.trim();
    const dupIdentity = items.find(
      (s) =>
        s.id !== editingId &&
        normalizeDuplicateKey(s.nama) === normNama &&
        s.tanggalLahir.trim() === normTgl &&
        normalizeDuplicateKey(s.kelas) === normKelas
    );
    if (dupIdentity) {
      setError(
        `Siswa "${dupIdentity.nama}" (Kelas ${dupIdentity.kelas}, lahir ${formatTanggalIndo(dupIdentity.tanggalLahir)}) sudah terdaftar dengan NISN ${dupIdentity.nisn}. Edit baris tersebut agar tidak dobel.`
      );
      return;
    }

    setSaving(true);
    try {
      await onSave({ ...form, nisn: cleanNisn }, editingId);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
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
          <h2 className="text-xl font-bold text-slate-900">02. Data Siswa</h2>
          <p className="text-sm text-slate-600 mt-1">
            Pendataan peserta didik meliputi NISN, Nama, Tanggal Lahir, Kelas, kondisi ekonomi
            (Mampu / Tidak Mampu), serta status penerima PIP dan KIP.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => exportStudentsCsv(school, filtered)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh CSV Siswa
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Siswa
            </button>
          )}
        </div>
      </div>

      {/* Ringkasan KPI Siswa */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Siswa</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumber(items.length)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-1">
            L: {formatNumber(totals.l)} · P: {formatNumber(totals.p)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Mampu</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumber(totals.mampu)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Tidak Mampu</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1">
            {formatNumber(totals.tidakMampu)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Penerima PIP</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F4C81] mt-1">
            {formatNumber(totals.pip)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Penerima KIP</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
            {formatNumber(totals.kip)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Tidak Menerima KIP/PIP</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#B91C1C] mt-1">
            {formatNumber(totals.tidakMenerima)}
          </p>
          <p className="text-xs text-[#B91C1C] font-mono tabular-nums mt-1">
            {formatNumber(totals.tidakMampuBelumBantuan)} tidak mampu
          </p>
        </div>
      </div>

      {/* Mode Tampilan, Filter & Pencarian */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('daftar')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'daftar'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Siswa
            </button>
            <button
              type="button"
              onClick={() => setViewMode('rekap_kelas')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'rekap_kelas'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rekap per Kelas (L/P)
            </button>
          </div>

          {viewMode === 'daftar' && (
            <>
              <select
                value={filterKelas}
                onChange={(e) => setFilterKelas(e.target.value)}
                aria-label="Filter kelas"
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              >
                <option value="Semua">Semua Kelas</option>
                {uniqueClasses.map((k) => (
                  <option key={k} value={k}>
                    Kelas {k}
                  </option>
                ))}
              </select>

              <select
                value={filterEkonomi}
                onChange={(e) => setFilterEkonomi(e.target.value as 'Semua' | StatusEkonomi)}
                aria-label="Filter kondisi ekonomi"
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              >
                <option value="Semua">Semua Ekonomi</option>
                {STATUS_EKONOMI_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>

              <select
                value={filterBantuan}
                onChange={(e) => setFilterBantuan(e.target.value as 'Semua' | StatusBantuan)}
                aria-label="Filter bantuan KIP atau PIP"
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              >
                <option value="Semua">Semua Status Bantuan</option>
                {STATUS_BANTUAN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        {viewMode === 'daftar' && (
          <div className="relative w-full xl:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari NISN, nama, atau kelas..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
            />
          </div>
        )}
      </div>

      {/* Tabel Utama: Daftar Siswa atau Rekap per Kelas */}
      {viewMode === 'daftar' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-slate-900">
                {items.length === 0
                  ? 'Belum ada data siswa yang tercatat'
                  : 'Tidak ada siswa yang sesuai dengan filter pencarian'}
              </p>
              <p className="text-sm text-slate-500 mt-1 mb-5">
                Masukkan data siswa meliputi NISN, Nama, Tanggal Lahir, Kelas, status Mampu / Tidak
                Mampu, serta penerima PIP, KIP, atau Tidak Menerima KIP/PIP.
              </p>
              {!readOnly && items.length === 0 && (
                <button
                  type="button"
                  onClick={openCreate}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Siswa Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="text-center px-3 py-3 whitespace-nowrap">No.</th>
                    <th className="text-left px-3 py-3 whitespace-nowrap">NISN</th>
                    <th className="text-left px-3 py-3 whitespace-nowrap">Nama</th>
                    <th className="text-center px-2.5 py-3 whitespace-nowrap">L/P</th>
                    <th className="text-left px-3 py-3 whitespace-nowrap">Tanggal Lahir</th>
                    <th className="text-left px-3 py-3 whitespace-nowrap">Kelas</th>
                    <th className="text-center px-2.5 py-3 whitespace-nowrap">Mampu</th>
                    <th className="text-center px-2.5 py-3 whitespace-nowrap text-[#B45309]">
                      Tidak Mampu
                    </th>
                    <th className="text-center px-2.5 py-3 whitespace-nowrap text-[#0F4C81]">
                      Penerima PIP
                    </th>
                    <th className="text-center px-2.5 py-3 whitespace-nowrap text-[#15803D]">
                      Penerima KIP
                    </th>
                    <th className="text-center px-2.5 py-3 whitespace-nowrap text-[#B91C1C]">
                      Tidak Menerima KIP/PIP
                    </th>
                    {!readOnly && (
                      <th className="text-right px-3 py-3 whitespace-nowrap">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums text-xs text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {row.nisn}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                        {row.nama}
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-mono text-xs text-slate-600">
                        {row.jenisKelamin}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatTanggalIndo(row.tanggalLahir)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-800 font-medium whitespace-nowrap">
                        {row.kelas}
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        {row.statusEkonomi === 'Mampu' ? (
                          <Check className="w-4 h-4 text-slate-700 mx-auto" aria-label="Mampu" />
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        {row.statusEkonomi === 'Tidak Mampu' ? (
                          <Check
                            className="w-4 h-4 text-[#B45309] mx-auto"
                            aria-label="Tidak Mampu"
                          />
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        {row.statusBantuan === 'Penerima PIP' ? (
                          <Check
                            className="w-4 h-4 text-[#0F4C81] mx-auto"
                            aria-label="Penerima PIP"
                          />
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        {row.statusBantuan === 'Penerima KIP' ? (
                          <Check
                            className="w-4 h-4 text-[#15803D] mx-auto"
                            aria-label="Penerima KIP"
                          />
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        {row.statusBantuan === 'Tidak Menerima KIP/PIP' ? (
                          <Check
                            className={`w-4 h-4 mx-auto ${
                              row.statusEkonomi === 'Tidak Mampu'
                                ? 'text-[#B91C1C]'
                                : 'text-slate-500'
                            }`}
                            aria-label="Tidak Menerima KIP/PIP"
                          />
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      {!readOnly && (
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="p-1.5 text-slate-500 hover:text-[#0F4C81] hover:bg-slate-100 rounded-md transition-colors"
                              aria-label={`Ubah data ${row.nama}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === row.id}
                              onClick={() => handleDelete(row.id)}
                              className="p-1.5 text-slate-500 hover:text-[#B91C1C] hover:bg-red-50 rounded-md transition-colors disabled:opacity-50"
                              aria-label={`Hapus data ${row.nama}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 border-t border-slate-200 font-semibold text-xs text-slate-900">
                    <td colSpan={6} className="px-3 py-3">
                      Jumlah ({formatNumber(filtered.length)} siswa ditampilkan)
                    </td>
                    <td className="px-2.5 py-3 text-center font-mono tabular-nums">
                      {formatNumber(filtered.filter((r) => r.statusEkonomi === 'Mampu').length)}
                    </td>
                    <td className="px-2.5 py-3 text-center font-mono tabular-nums text-[#B45309]">
                      {formatNumber(
                        filtered.filter((r) => r.statusEkonomi === 'Tidak Mampu').length
                      )}
                    </td>
                    <td className="px-2.5 py-3 text-center font-mono tabular-nums text-[#0F4C81]">
                      {formatNumber(
                        filtered.filter((r) => r.statusBantuan === 'Penerima PIP').length
                      )}
                    </td>
                    <td className="px-2.5 py-3 text-center font-mono tabular-nums text-[#15803D]">
                      {formatNumber(
                        filtered.filter((r) => r.statusBantuan === 'Penerima KIP').length
                      )}
                    </td>
                    <td className="px-2.5 py-3 text-center font-mono tabular-nums text-[#B91C1C]">
                      {formatNumber(
                        filtered.filter((r) => r.statusBantuan === 'Tidak Menerima KIP/PIP').length
                      )}
                    </td>
                    {!readOnly && <td />}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {classRecap.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada data siswa untuk direkap per kelas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="text-center px-3 py-3 whitespace-nowrap">No.</th>
                    <th className="text-left px-4 py-3 whitespace-nowrap">Kelas</th>
                    <th className="text-right px-3 py-3 whitespace-nowrap">Laki-laki</th>
                    <th className="text-right px-3 py-3 whitespace-nowrap">Perempuan</th>
                    <th className="text-right px-3 py-3 whitespace-nowrap">Total</th>
                    <th className="text-right px-3 py-3 whitespace-nowrap">Mampu</th>
                    <th className="text-right px-3 py-3 whitespace-nowrap text-[#B45309]">
                      Tidak Mampu
                    </th>
                    <th className="text-right px-3 py-3 whitespace-nowrap text-[#0F4C81]">
                      Penerima PIP
                    </th>
                    <th className="text-right px-3 py-3 whitespace-nowrap text-[#15803D]">
                      Penerima KIP
                    </th>
                    <th className="text-right px-4 py-3 whitespace-nowrap text-[#B91C1C]">
                      Tidak Menerima KIP/PIP
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classRecap.map((row, idx) => (
                    <tr key={row.kelas} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 text-center font-mono text-xs text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{row.kelas}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatNumber(row.l)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatNumber(row.p)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumber(row.l + row.p)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatNumber(row.mampu)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#B45309]">
                        {formatNumber(row.tidakMampu)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#0F4C81]">
                        {formatNumber(row.pip)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#15803D]">
                        {formatNumber(row.kip)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#B91C1C]">
                        {formatNumber(row.tidakMenerima)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal Tambah / Ubah Siswa */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Ubah Data Siswa' : 'Tambah Data Siswa'}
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    NISN *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={20}
                    value={form.nisn}
                    onChange={(e) =>
                      setForm({ ...form, nisn: e.target.value.replace(/[^0-9A-Za-z-]/g, '') })
                    }
                    placeholder="Contoh: 0094827161"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Jenis Kelamin *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { value: 'L', label: 'Laki-laki (L)' },
                        { value: 'P', label: 'Perempuan (P)' },
                      ] as { value: JenisKelamin; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setForm({ ...form, jenisKelamin: opt.value })}
                        className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                          form.jenisKelamin === opt.value
                            ? 'bg-[#0F4C81]/10 border-[#0F4C81] text-[#0F4C81]'
                            : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Lengkap Siswa *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  placeholder="Nama lengkap sesuai ijazah / akta"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tanggal Lahir *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.tanggalLahir}
                    onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kelas *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    list="kelas-suggestions"
                    value={form.kelas}
                    onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                    placeholder="Contoh: X-1 / XI TKJ 1 / SMALB X"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  />
                  <datalist id="kelas-suggestions">
                    {Array.from(
                      new Set([...uniqueClasses, ...KELAS_SUGGESTIONS_BY_JENJANG[jenjang]])
                    ).map((k) => (
                      <option key={k} value={k} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Kondisi Ekonomi *
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {STATUS_EKONOMI_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleEkonomiChange(opt)}
                      className={`px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                        form.statusEkonomi === opt
                          ? opt === 'Mampu'
                            ? 'bg-slate-100 border-slate-800 text-slate-900'
                            : 'bg-amber-50 border-amber-600 text-[#B45309]'
                          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Status Penerimaan Bantuan (PIP / KIP) *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {STATUS_BANTUAN_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setForm({ ...form, statusBantuan: opt })}
                      className={`px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                        form.statusBantuan === opt
                          ? opt === 'Penerima PIP'
                            ? 'bg-sky-50 border-[#0F4C81] text-[#0F4C81]'
                            : opt === 'Penerima KIP'
                            ? 'bg-emerald-50 border-emerald-600 text-[#15803D]'
                            : 'bg-red-50 border-red-600 text-[#B91C1C]'
                          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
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
                  {saving ? 'Menyimpan...' : 'Simpan Data Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
