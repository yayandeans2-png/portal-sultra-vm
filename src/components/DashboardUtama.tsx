import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Search,
  UploadCloud,
} from 'lucide-react';
import {
  Jenjang,
  JENJANG_OPTIONS,
  KABUPATEN_SULTRA,
  School,
} from '../types/education';
import { MASTER_SEKOLAH_SULTRA } from '../data/masterSekolahSultra';
import type { SchoolDashboardMetrics } from '../services/firestoreService';
import { downloadCsv, formatNumber, formatRupiah } from '../utils/exportUtils';
import { MasterRekapImporterCard } from './MasterRekapImporterCard';

interface DashboardUtamaProps {
  metrics: SchoolDashboardMetrics[];
  registeredSchools?: School[];
  currentUid?: string;
  loading: boolean;
  isAdmin: boolean;
  onRefresh: () => void;
  onBulkImported?: () => Promise<void>;
  onOpenOperatorInput: (schoolId?: string) => void;
  onOpenSheetsSync?: () => void;
}

interface KabKotaRow {
  kabupatenKota: string;
  targetAcuan: number;
  sekolahMelapor: number;
  totalSiswa: number;
  siswaL: number;
  siswaP: number;
  siswaKurangMampu: number;
  kurangMampuKip: number;
  kurangMampuPip: number;
  kurangMampuBelum: number;
  gedungBaik: number;
  gedungRusakRingan: number;
  gedungRusakBerat: number;
  alatBaik: number;
  alatRusakRingan: number;
  alatRusakBerat: number;
  totalUsulan: number;
  totalEstimasiAnggaran: number;
  schools: SchoolDashboardMetrics[];
}

export function DashboardUtama({
  metrics,
  registeredSchools = [],
  currentUid,
  loading,
  isAdmin,
  onRefresh,
  onBulkImported,
  onOpenOperatorInput,
  onOpenSheetsSync,
}: DashboardUtamaProps) {
  const [filterJenjang, setFilterJenjang] = useState<'Semua' | Jenjang>('Semua');
  const [searchKab, setSearchKab] = useState('');
  const [onlyWithData, setOnlyWithData] = useState(false);
  const [expandedKab, setExpandedKab] = useState<string | null>(null);
  const [showImporter, setShowImporter] = useState(false);

  const filteredMetrics = useMemo(() => {
    if (filterJenjang === 'Semua') return metrics;
    return metrics.filter((m) => m.school.jenjang === filterJenjang);
  }, [metrics, filterJenjang]);

  const masterCountByKab = useMemo(() => {
    const map: Record<string, number> = {};
    MASTER_SEKOLAH_SULTRA.forEach((ref) => {
      if (filterJenjang !== 'Semua' && ref.jenjang !== filterJenjang) return;
      map[ref.kabupatenKota] = (map[ref.kabupatenKota] || 0) + 1;
    });
    return map;
  }, [filterJenjang]);

  const totalMasterTarget = useMemo(() => {
    if (filterJenjang === 'Semua') return MASTER_SEKOLAH_SULTRA.length;
    return MASTER_SEKOLAH_SULTRA.filter((s) => s.jenjang === filterJenjang).length;
  }, [filterJenjang]);

  const kabRows: KabKotaRow[] = useMemo(() => {
    const grouped = new Map<string, SchoolDashboardMetrics[]>();
    KABUPATEN_SULTRA.forEach((kab) => grouped.set(kab, []));

    filteredMetrics.forEach((m) => {
      const key = KABUPATEN_SULTRA.includes(m.school.kabupatenKota)
        ? m.school.kabupatenKota
        : m.school.kabupatenKota || 'Lainnya';
      const arr = grouped.get(key) || [];
      arr.push(m);
      grouped.set(key, arr);
    });

    const rows: KabKotaRow[] = [];
    grouped.forEach((list, kabupatenKota) => {
      const reportedSchools = list.filter((m) => m.hasOperatorInput);
      const row: KabKotaRow = {
        kabupatenKota,
        targetAcuan: masterCountByKab[kabupatenKota] || 0,
        sekolahMelapor: reportedSchools.length,
        totalSiswa: 0,
        siswaL: 0,
        siswaP: 0,
        siswaKurangMampu: 0,
        kurangMampuKip: 0,
        kurangMampuPip: 0,
        kurangMampuBelum: 0,
        gedungBaik: 0,
        gedungRusakRingan: 0,
        gedungRusakBerat: 0,
        alatBaik: 0,
        alatRusakRingan: 0,
        alatRusakBerat: 0,
        totalUsulan: 0,
        totalEstimasiAnggaran: 0,
        schools: reportedSchools.sort((a, b) =>
          a.school.namaSekolah.localeCompare(b.school.namaSekolah, 'id')
        ),
      };

      for (const m of reportedSchools) {
        row.totalSiswa += m.totalSiswa;
        row.siswaL += m.siswaL;
        row.siswaP += m.siswaP;
        row.siswaKurangMampu += m.siswaKurangMampu;
        row.kurangMampuKip += m.kurangMampuKip;
        row.kurangMampuPip += m.kurangMampuPip;
        row.kurangMampuBelum += m.kurangMampuBelum;
        row.gedungBaik += m.gedungBaik;
        row.gedungRusakRingan += m.gedungRusakRingan;
        row.gedungRusakBerat += m.gedungRusakBerat;
        row.alatBaik += m.alatBaik;
        row.alatRusakRingan += m.alatRusakRingan;
        row.alatRusakBerat += m.alatRusakBerat;
        row.totalUsulan += m.totalUsulan;
        row.totalEstimasiAnggaran += m.totalEstimasiAnggaran;
      }

      rows.push(row);
    });

    return rows;
  }, [filteredMetrics, masterCountByKab]);

  const visibleKabRows = useMemo(() => {
    const q = searchKab.trim().toLowerCase();
    return kabRows.filter((r) => {
      if (onlyWithData && r.sekolahMelapor === 0) return false;
      if (q && !r.kabupatenKota.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [kabRows, searchKab, onlyWithData]);

  const grandTotals = useMemo(() => {
    return kabRows.reduce(
      (acc, r) => {
        acc.sekolahMelapor += r.sekolahMelapor;
        acc.totalSiswa += r.totalSiswa;
        acc.siswaL += r.siswaL;
        acc.siswaP += r.siswaP;
        acc.siswaKurangMampu += r.siswaKurangMampu;
        acc.kurangMampuKip += r.kurangMampuKip;
        acc.kurangMampuPip += r.kurangMampuPip;
        acc.kurangMampuBelum += r.kurangMampuBelum;
        acc.gedungBaik += r.gedungBaik;
        acc.gedungRusakRingan += r.gedungRusakRingan;
        acc.gedungRusakBerat += r.gedungRusakBerat;
        acc.alatBaik += r.alatBaik;
        acc.alatRusakRingan += r.alatRusakRingan;
        acc.alatRusakBerat += r.alatRusakBerat;
        acc.totalUsulan += r.totalUsulan;
        acc.totalEstimasiAnggaran += r.totalEstimasiAnggaran;
        return acc;
      },
      {
        sekolahMelapor: 0,
        totalSiswa: 0,
        siswaL: 0,
        siswaP: 0,
        siswaKurangMampu: 0,
        kurangMampuKip: 0,
        kurangMampuPip: 0,
        kurangMampuBelum: 0,
        gedungBaik: 0,
        gedungRusakRingan: 0,
        gedungRusakBerat: 0,
        alatBaik: 0,
        alatRusakRingan: 0,
        alatRusakBerat: 0,
        totalUsulan: 0,
        totalEstimasiAnggaran: 0,
      }
    );
  }, [kabRows]);

  const pct = (part: number, whole: number) =>
    whole > 0 ? Math.round((part / whole) * 100) : 0;

  const handleExportKabCsv = () => {
    const headers = [
      'No',
      'Kabupaten / Kota',
      'Sekolah Melapor',
      'Total Sekolah Acuan',
      'Jumlah Siswa',
      'Siswa L',
      'Siswa P',
      'Siswa Kurang Mampu',
      'Kurang Mampu Penerima KIP',
      'Kurang Mampu Penerima PIP',
      'Kurang Mampu Belum KIP/PIP',
      'Gedung Baik',
      'Gedung Rusak Ringan',
      'Gedung Rusak Berat',
      'Jumlah Usulan',
      'Estimasi Anggaran (Rp)',
    ];
    const rows = visibleKabRows.map((r, idx) => [
      idx + 1,
      r.kabupatenKota,
      r.sekolahMelapor,
      r.targetAcuan,
      r.totalSiswa,
      r.siswaL,
      r.siswaP,
      r.siswaKurangMampu,
      r.kurangMampuKip,
      r.kurangMampuPip,
      r.kurangMampuBelum,
      r.gedungBaik,
      r.gedungRusakRingan,
      r.gedungRusakBerat,
      r.totalUsulan,
      r.totalEstimasiAnggaran,
    ]);
    downloadCsv(
      `Dashboard_KabKota_Sultra_${filterJenjang}_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Dashboard Utama */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-semibold text-[#0F4C81] mb-1">
            Dinas Pendidikan dan Kebudayaan Provinsi Sulawesi Tenggara
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Utama Pendataan Pendidikan
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>

          <button
            type="button"
            onClick={handleExportKabCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Unduh CSV Kab/Kota
          </button>

          {isAdmin && currentUid && onBulkImported && (
            <button
              type="button"
              onClick={() => setShowImporter((prev) => !prev)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#0F4C81] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <UploadCloud className="w-4 h-4" />
              Unggah Excel / Rekap
            </button>
          )}

          {isAdmin && onOpenSheetsSync && (
            <button
              type="button"
              onClick={onOpenSheetsSync}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#065F46] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Database Google Sheets
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenOperatorInput()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap"
          >
            Input Data Operator
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isAdmin && currentUid && onBulkImported && (
        <MasterRekapImporterCard
          currentUid={currentUid}
          registeredSchools={registeredSchools}
          dashboardMetrics={metrics}
          loading={loading}
          onImported={onBulkImported}
          compact={!showImporter}
        />
      )}

      {/* Filter Jenjang */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(['Semua', ...JENJANG_OPTIONS] as const).map((j) => (
            <button
              key={j}
              type="button"
              onClick={() => setFilterJenjang(j)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                filterJenjang === j
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {j === 'Semua' ? 'Semua Jenjang' : j}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500 font-mono tabular-nums">
          Sekolah melapor:{' '}
          <strong className="text-slate-900">{formatNumber(grandTotals.sekolahMelapor)}</strong> /{' '}
          {formatNumber(totalMasterTarget)} sekolah acuan Sultra
        </p>
      </div>

      {/* 5 Kartu KPI Utama (Jumlah Siswa & Bantuan Kurang Mampu) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Jumlah Siswa</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {loading ? '...' : formatNumber(grandTotals.totalSiswa)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            L: {formatNumber(grandTotals.siswaL)} · P: {formatNumber(grandTotals.siswaP)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Siswa Kurang Mampu</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1">
            {loading ? '...' : formatNumber(grandTotals.siswaKurangMampu)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            {pct(grandTotals.siswaKurangMampu, grandTotals.totalSiswa)}% dari total siswa
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Kurang Mampu · KIP</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
            {loading ? '...' : formatNumber(grandTotals.kurangMampuKip)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            {pct(grandTotals.kurangMampuKip, grandTotals.siswaKurangMampu)}% dari kurang mampu
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Kurang Mampu · PIP</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F4C81] mt-1">
            {loading ? '...' : formatNumber(grandTotals.kurangMampuPip)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            {pct(grandTotals.kurangMampuPip, grandTotals.siswaKurangMampu)}% dari kurang mampu
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-[#B91C1C]">Belum Menerima KIP/PIP</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#B91C1C] mt-1">
            {loading ? '...' : formatNumber(grandTotals.kurangMampuBelum)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            {pct(grandTotals.kurangMampuBelum, grandTotals.siswaKurangMampu)}% prioritas bantuan
          </p>
        </div>
      </div>

      {/* Ringkasan Visual Proporsi Bantuan & Sarpras */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Cakupan Bantuan Siswa Kurang Mampu
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              Total {formatNumber(grandTotals.siswaKurangMampu)} siswa
            </span>
          </div>

          {grandTotals.siswaKurangMampu > 0 ? (
            <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                style={{
                  width: `${
                    (grandTotals.kurangMampuKip / grandTotals.siswaKurangMampu) * 100
                  }%`,
                }}
                className="bg-[#16A34A] h-full"
                title={`Penerima KIP: ${grandTotals.kurangMampuKip}`}
              />
              <div
                style={{
                  width: `${
                    (grandTotals.kurangMampuPip / grandTotals.siswaKurangMampu) * 100
                  }%`,
                }}
                className="bg-[#0F4C81] h-full"
                title={`Penerima PIP: ${grandTotals.kurangMampuPip}`}
              />
              <div
                style={{
                  width: `${
                    (grandTotals.kurangMampuBelum / grandTotals.siswaKurangMampu) * 100
                  }%`,
                }}
                className="bg-[#DC2626] h-full"
                title={`Belum Menerima KIP/PIP: ${grandTotals.kurangMampuBelum}`}
              />
            </div>
          ) : (
            <div className="h-3 w-full rounded-full bg-slate-100" />
          )}

          <div className="grid grid-cols-3 gap-3 text-xs pt-1">
            <div>
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-[#16A34A] mr-1.5 align-middle" />
              <span className="text-slate-600">Penerima KIP</span>
              <p className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                {formatNumber(grandTotals.kurangMampuKip)} (
                {pct(grandTotals.kurangMampuKip, grandTotals.siswaKurangMampu)}%)
              </p>
            </div>
            <div>
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-[#0F4C81] mr-1.5 align-middle" />
              <span className="text-slate-600">Penerima PIP</span>
              <p className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                {formatNumber(grandTotals.kurangMampuPip)} (
                {pct(grandTotals.kurangMampuPip, grandTotals.siswaKurangMampu)}%)
              </p>
            </div>
            <div>
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-[#DC2626] mr-1.5 align-middle" />
              <span className="text-slate-600">Belum KIP/PIP</span>
              <p className="font-mono tabular-nums font-bold text-[#B91C1C] mt-0.5">
                {formatNumber(grandTotals.kurangMampuBelum)} (
                {pct(grandTotals.kurangMampuBelum, grandTotals.siswaKurangMampu)}%)
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Ringkasan Kondisi Sarpras &amp; Usulan Kebutuhan
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#0F4C81] font-semibold">
              {formatNumber(grandTotals.totalUsulan)} usulan
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <p className="text-slate-500">Gedung / Ruang</p>
              <p className="font-mono tabular-nums font-bold text-slate-900 text-base mt-0.5">
                {formatNumber(
                  grandTotals.gedungBaik +
                    grandTotals.gedungRusakRingan +
                    grandTotals.gedungRusakBerat
                )}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-slate-600 mt-1">
                <span className="text-[#15803D]">B:{grandTotals.gedungBaik}</span> ·{' '}
                <span className="text-[#B45309]">RR:{grandTotals.gedungRusakRingan}</span> ·{' '}
                <span className="text-[#B91C1C]">RB:{grandTotals.gedungRusakBerat}</span>
              </p>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <p className="text-slate-500">Unit Peralatan</p>
              <p className="font-mono tabular-nums font-bold text-slate-900 text-base mt-0.5">
                {formatNumber(
                  grandTotals.alatBaik +
                    grandTotals.alatRusakRingan +
                    grandTotals.alatRusakBerat
                )}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-slate-600 mt-1">
                <span className="text-[#15803D]">B:{grandTotals.alatBaik}</span> ·{' '}
                <span className="text-[#B45309]">RR:{grandTotals.alatRusakRingan}</span> ·{' '}
                <span className="text-[#B91C1C]">RB:{grandTotals.alatRusakBerat}</span>
              </p>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <p className="text-slate-500">Estimasi Usulan</p>
              <p className="font-mono tabular-nums font-bold text-[#0F4C81] text-sm mt-1 truncate">
                {formatRupiah(grandTotals.totalEstimasiAnggaran)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {formatNumber(grandTotals.totalUsulan)} item diajukan
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Tabel Rekapitulasi Seluruh 17 Kabupaten / Kota */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Rekapitulasi Data Siswa &amp; KIP/PIP per Kabupaten / Kota
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik baris Kabupaten / Kota untuk melihat rincian sekolah yang sudah melapor.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={onlyWithData}
                onChange={(e) => setOnlyWithData(e.target.checked)}
                className="rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
              />
              Hanya yang sudah melapor
            </label>

            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchKab}
                onChange={(e) => setSearchKab(e.target.value)}
                placeholder="Cari kabupaten / kota..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="text-center px-3 py-3 whitespace-nowrap w-10">No.</th>
                <th className="text-left px-3 py-3 whitespace-nowrap">Kabupaten / Kota</th>
                <th className="text-right px-3 py-3 whitespace-nowrap">Sekolah</th>
                <th className="text-right px-3 py-3 whitespace-nowrap">Jumlah Siswa</th>
                <th className="text-right px-3 py-3 whitespace-nowrap text-[#B45309]">
                  Kurang Mampu
                </th>
                <th className="text-right px-3 py-3 whitespace-nowrap text-[#15803D]">
                  Kurang Mampu (KIP)
                </th>
                <th className="text-right px-3 py-3 whitespace-nowrap text-[#0F4C81]">
                  Kurang Mampu (PIP)
                </th>
                <th className="text-right px-3 py-3 whitespace-nowrap text-[#B91C1C]">
                  Belum KIP/PIP
                </th>
                <th className="text-right px-4 py-3 whitespace-nowrap">Usulan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleKabRows.map((row, idx) => {
                const isExpanded = expandedKab === row.kabupatenKota;
                const canExpand = row.schools.length > 0;
                return (
                  <React.Fragment key={row.kabupatenKota}>
                    <tr
                      onClick={() => {
                        if (!canExpand) return;
                        setExpandedKab(isExpanded ? null : row.kabupatenKota);
                      }}
                      className={`transition-colors ${
                        canExpand ? 'cursor-pointer hover:bg-slate-50' : 'hover:bg-slate-50/40'
                      } ${isExpanded ? 'bg-sky-50/40' : ''}`}
                    >
                      <td className="px-3 py-3 text-center font-mono tabular-nums text-xs text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {canExpand ? (
                            isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-[#0F4C81] shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            )
                          ) : (
                            <span className="w-4 inline-block shrink-0" />
                          )}
                          <span className="font-semibold text-slate-900">
                            {row.kabupatenKota}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        <span className="font-semibold text-slate-900">
                          {formatNumber(row.sekolahMelapor)}
                        </span>
                        <span className="text-slate-400"> / {formatNumber(row.targetAcuan)}</span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatNumber(row.totalSiswa)}
                        {row.totalSiswa > 0 && (
                          <span className="block text-[11px] font-normal text-slate-500">
                            L:{row.siswaL} · P:{row.siswaP}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-[#B45309] whitespace-nowrap">
                        {formatNumber(row.siswaKurangMampu)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-[#15803D] whitespace-nowrap">
                        {formatNumber(row.kurangMampuKip)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-[#0F4C81] whitespace-nowrap">
                        {formatNumber(row.kurangMampuPip)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-bold text-[#B91C1C] whitespace-nowrap">
                        {formatNumber(row.kurangMampuBelum)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatNumber(row.totalUsulan)}
                      </td>
                    </tr>

                    {isExpanded &&
                      row.schools.map((sm) => (
                        <tr key={sm.school.id} className="bg-slate-50/70 text-xs">
                          <td className="px-3 py-2" />
                          <td className="px-3 py-2 pl-9">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800 truncate">
                                  {sm.school.namaSekolah}
                                </p>
                                <p className="text-[11px] font-mono text-slate-500">
                                  NPSN {sm.school.npsn} · {sm.school.jenjang} {sm.school.statusSekolah}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenOperatorInput(sm.school.id);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F4C81] hover:underline whitespace-nowrap shrink-0"
                              >
                                Buka Input
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right text-[11px] font-medium text-[#15803D] whitespace-nowrap">
                            Terdata
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">
                            {formatNumber(sm.totalSiswa)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[#B45309]">
                            {formatNumber(sm.siswaKurangMampu)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[#15803D]">
                            {formatNumber(sm.kurangMampuKip)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[#0F4C81]">
                            {formatNumber(sm.kurangMampuPip)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#B91C1C]">
                            {formatNumber(sm.kurangMampuBelum)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-600">
                            {formatNumber(sm.totalUsulan)}
                          </td>
                        </tr>
                      ))}
                  </React.Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-200 font-bold text-xs text-slate-900">
                <td className="px-3 py-3" />
                <td className="px-3 py-3 whitespace-nowrap">
                  Total Provinsi Sulawesi Tenggara
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatNumber(grandTotals.sekolahMelapor)} / {formatNumber(totalMasterTarget)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatNumber(grandTotals.totalSiswa)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-[#B45309] whitespace-nowrap">
                  {formatNumber(grandTotals.siswaKurangMampu)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-[#15803D] whitespace-nowrap">
                  {formatNumber(grandTotals.kurangMampuKip)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-[#0F4C81] whitespace-nowrap">
                  {formatNumber(grandTotals.kurangMampuPip)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-[#B91C1C] whitespace-nowrap">
                  {formatNumber(grandTotals.kurangMampuBelum)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatNumber(grandTotals.totalUsulan)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
