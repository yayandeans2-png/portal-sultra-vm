import React, { useMemo, useState } from 'react';
import { Building2, CheckCircle2, GraduationCap } from 'lucide-react';
import { Jenjang } from '../../types/portal';
import { formatNumber } from '../../utils/exportUtils';

export type ChartAnalysisMode = 'bantuan' | 'ruang' | 'cakupan';

export interface JenjangRowMetrics {
  jenjang: Jenjang;
  sekolah: number;
  totalSiswa: number;
  pip: number;
  kip: number;
  belum: number;
  totalKm: number;
  mampuPip: number;
  mampuKip: number;
  mampuBantuan: number;
  mampuTidak: number;
  ruang: number;
  baik: number;
  rusakRingan: number;
  rusakSedang: number;
  rusakBerat: number;
  rusak: number;
  usulanKurang: number;
}

export interface JenjangTotalMetrics {
  sekolah: number;
  totalSiswa: number;
  pip: number;
  kip: number;
  belum: number;
  totalKm: number;
  mampuPip: number;
  mampuKip: number;
  mampuBantuan: number;
  mampuTidak: number;
  ruang: number;
  baik: number;
  rusakRingan: number;
  rusakSedang: number;
  rusakBerat: number;
  rusak: number;
  usulanKurang: number;
}

interface JenjangAnalysisChartProps {
  chartMode: ChartAnalysisMode;
  onChangeMode: (mode: ChartAnalysisMode) => void;
  rows: JenjangRowMetrics[];
  total: JenjangTotalMetrics;
  masterCountByJenjang: Record<Jenjang, number> & { total: number };
}

interface SeriesDefinition {
  key: string;
  label: string;
  shortLabel: string;
  color: string;
  textClass: string;
  dotClass: string;
  barClass: string;
}

interface DonutSegment {
  key: string;
  label: string;
  count: number;
  pct: number;
  color: string;
  textClass: string;
  dotClass: string;
}

interface ColumnBarDatum {
  seriesKey: string;
  label: string;
  count: number;
  pct: number;
  barClass: string;
  textClass: string;
}

interface ColumnGroupDatum {
  jenjang: Jenjang;
  subtitle: string;
  extraNote: string;
  bars: ColumnBarDatum[];
}

const BANTUAN_SERIES: SeriesDefinition[] = [
  {
    key: 'mampuTidak',
    label: 'Keluarga Mampu (Non KIP/PIP)',
    shortLabel: 'Mampu Non',
    color: '#94A3B8',
    textClass: 'text-slate-700',
    dotClass: 'bg-slate-400',
    barClass: 'bg-slate-400',
  },
  {
    key: 'mampuPip',
    label: 'Keluarga Mampu · Penerima PIP',
    shortLabel: 'Mampu PIP',
    color: '#7C3AED',
    textClass: 'text-violet-700',
    dotClass: 'bg-violet-600',
    barClass: 'bg-violet-600',
  },
  {
    key: 'mampuKip',
    label: 'Keluarga Mampu · Penerima KIP',
    shortLabel: 'Mampu KIP',
    color: '#DB2777',
    textClass: 'text-pink-700',
    dotClass: 'bg-pink-600',
    barClass: 'bg-pink-600',
  },
  {
    key: 'pip',
    label: 'Kurang Mampu · Penerima PIP',
    shortLabel: 'KM PIP',
    color: '#0D6EFD',
    textClass: 'text-[#0D6EFD]',
    dotClass: 'bg-[#0D6EFD]',
    barClass: 'bg-[#0D6EFD]',
  },
  {
    key: 'kip',
    label: 'Kurang Mampu · Penerima KIP',
    shortLabel: 'KM KIP',
    color: '#059669',
    textClass: 'text-emerald-700',
    dotClass: 'bg-emerald-600',
    barClass: 'bg-emerald-600',
  },
  {
    key: 'belum',
    label: 'Kurang Mampu Belum KIP/PIP',
    shortLabel: 'KM Belum',
    color: '#F59E0B',
    textClass: 'text-amber-700',
    dotClass: 'bg-amber-500',
    barClass: 'bg-amber-500',
  },
];

const RUANG_SERIES: SeriesDefinition[] = [
  {
    key: 'baik',
    label: 'Ruang Baik',
    shortLabel: 'Baik',
    color: '#059669',
    textClass: 'text-emerald-700',
    dotClass: 'bg-emerald-600',
    barClass: 'bg-emerald-600',
  },
  {
    key: 'rusakRingan',
    label: 'Rusak Ringan',
    shortLabel: 'R. Ringan',
    color: '#F59E0B',
    textClass: 'text-amber-700',
    dotClass: 'bg-amber-500',
    barClass: 'bg-amber-500',
  },
  {
    key: 'rusakSedang',
    label: 'Rusak Sedang',
    shortLabel: 'R. Sedang',
    color: '#EA580C',
    textClass: 'text-orange-700',
    dotClass: 'bg-orange-600',
    barClass: 'bg-orange-600',
  },
  {
    key: 'rusakBerat',
    label: 'Rusak Berat',
    shortLabel: 'R. Berat',
    color: '#DC2626',
    textClass: 'text-red-700',
    dotClass: 'bg-red-600',
    barClass: 'bg-red-600',
  },
];

const CAKUPAN_SERIES: SeriesDefinition[] = [
  {
    key: 'sudah',
    label: 'Sudah Input',
    shortLabel: 'Sudah',
    color: '#1F4E78',
    textClass: 'text-[#1F4E78]',
    dotClass: 'bg-[#1F4E78]',
    barClass: 'bg-[#1F4E78]',
  },
  {
    key: 'sisa',
    label: 'Belum Input',
    shortLabel: 'Belum',
    color: '#CBD5E1',
    textClass: 'text-slate-600',
    dotClass: 'bg-slate-300',
    barClass: 'bg-slate-300',
  },
];

export const JenjangAnalysisChart: React.FC<JenjangAnalysisChartProps> = ({
  chartMode,
  onChangeMode,
  rows,
  total,
  masterCountByJenjang,
}) => {
  const [hoveredSeries, setHoveredSeries] = useState<string | null>(null);

  const viewData = useMemo(() => {
    if (chartMode === 'bantuan') {
      const denom = Math.max(1, total.totalSiswa);
      const pctBelum = (total.belum / denom) * 100;
      const pctPip = (total.pip / denom) * 100;
      const pctKip = (total.kip / denom) * 100;
      const pctMampuPip = (total.mampuPip / denom) * 100;
      const pctMampuKip = (total.mampuKip / denom) * 100;
      const pctMampuTidak = (total.mampuTidak / denom) * 100;
      const pctTotalKm = (total.totalKm / denom) * 100;

      const totalMampu = total.mampuTidak + total.mampuPip + total.mampuKip;
      const pctTotalMampu = (totalMampu / denom) * 100;

      const donutSegments: DonutSegment[] = [
        {
          key: 'mampuTidak',
          label: 'Keluarga Mampu (Non KIP/PIP)',
          count: total.mampuTidak,
          pct: pctMampuTidak,
          color: '#94A3B8',
          textClass: 'text-slate-700',
          dotClass: 'bg-slate-400',
        },
        {
          key: 'mampuPip',
          label: 'Keluarga Mampu · Penerima PIP',
          count: total.mampuPip,
          pct: pctMampuPip,
          color: '#7C3AED',
          textClass: 'text-violet-700',
          dotClass: 'bg-violet-600',
        },
        {
          key: 'mampuKip',
          label: 'Keluarga Mampu · Penerima KIP',
          count: total.mampuKip,
          pct: pctMampuKip,
          color: '#DB2777',
          textClass: 'text-pink-700',
          dotClass: 'bg-pink-600',
        },
        {
          key: 'pip',
          label: 'Kurang Mampu · Penerima PIP',
          count: total.pip,
          pct: pctPip,
          color: '#0D6EFD',
          textClass: 'text-[#0D6EFD]',
          dotClass: 'bg-[#0D6EFD]',
        },
        {
          key: 'kip',
          label: 'Kurang Mampu · Penerima KIP',
          count: total.kip,
          pct: pctKip,
          color: '#059669',
          textClass: 'text-emerald-700',
          dotClass: 'bg-emerald-600',
        },
        {
          key: 'belum',
          label: 'Kurang Mampu Belum KIP/PIP',
          count: total.belum,
          pct: pctBelum,
          color: '#F59E0B',
          textClass: 'text-amber-700',
          dotClass: 'bg-amber-500',
        },
      ];

      const groups: ColumnGroupDatum[] = rows.map((r) => {
        const d = Math.max(1, r.totalSiswa);
        const rBelum = (r.belum / d) * 100;
        const rPip = (r.pip / d) * 100;
        const rKip = (r.kip / d) * 100;
        const rMampuPip = (r.mampuPip / d) * 100;
        const rMampuKip = (r.mampuKip / d) * 100;
        const rMampuTidak = (r.mampuTidak / d) * 100;
        const rKmPct = (r.totalKm / d) * 100;
        return {
          jenjang: r.jenjang,
          subtitle: `${formatNumber(r.totalSiswa)} siswa`,
          extraNote: `Total KM ${formatNumber(r.totalKm)} (${rKmPct.toFixed(1)}%)`,
          bars: [
            {
              seriesKey: 'mampuTidak',
              label: 'Keluarga Mampu (Non KIP/PIP)',
              count: r.mampuTidak,
              pct: rMampuTidak,
              barClass: 'bg-slate-400',
              textClass: 'text-slate-700',
            },
            {
              seriesKey: 'mampuPip',
              label: 'Keluarga Mampu · Penerima PIP',
              count: r.mampuPip,
              pct: rMampuPip,
              barClass: 'bg-violet-600',
              textClass: 'text-violet-700',
            },
            {
              seriesKey: 'mampuKip',
              label: 'Keluarga Mampu · Penerima KIP',
              count: r.mampuKip,
              pct: rMampuKip,
              barClass: 'bg-pink-600',
              textClass: 'text-pink-700',
            },
            {
              seriesKey: 'pip',
              label: 'Kurang Mampu · Penerima PIP',
              count: r.pip,
              pct: rPip,
              barClass: 'bg-[#0D6EFD]',
              textClass: 'text-[#0D6EFD]',
            },
            {
              seriesKey: 'kip',
              label: 'Kurang Mampu · Penerima KIP',
              count: r.kip,
              pct: rKip,
              barClass: 'bg-emerald-600',
              textClass: 'text-emerald-700',
            },
            {
              seriesKey: 'belum',
              label: 'Kurang Mampu Belum KIP/PIP',
              count: r.belum,
              pct: rBelum,
              barClass: 'bg-amber-500',
              textClass: 'text-amber-700',
            },
          ],
        };
      });

      const maxPct = Math.max(
        10,
        ...groups.flatMap((g) => g.bars.map((b) => b.pct))
      );
      const yMax = Math.min(100, Math.max(40, Math.ceil(maxPct / 10) * 10));
      const yTicks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax];

      return {
        subtitle:
          'Distribusi Keluarga Mampu (Non KIP/PIP, Penerima PIP, & Penerima KIP) serta Kurang Mampu (Penerima PIP, Penerima KIP, & Belum KIP/PIP).',
        unit: 'siswa',
        series: BANTUAN_SERIES,
        donutSegments,
        defaultCenterKey: 'belum',
        subtotalsAfterKey: {
          mampuKip: {
            label: 'Total Keluarga Mampu',
            count: totalMampu,
            pct: pctTotalMampu,
            valueClass: 'text-emerald-700',
          },
          belum: {
            label: 'Total Kurang Mampu',
            count: total.totalKm,
            pct: pctTotalKm,
            valueClass: 'text-amber-700',
          },
        } as Record<string, { label: string; count: number; pct: number; valueClass: string }>,
        footerLeft: 'Total Peserta Didik',
        footerRight: `${formatNumber(total.totalSiswa)} siswa`,
        groups,
        yMax,
        yTicks,
        isDenseBars: true,
      };
    }

    if (chartMode === 'ruang') {
      const totalR = total.baik + total.rusakRingan + total.rusakSedang + total.rusakBerat;
      const denom = Math.max(1, totalR);
      const pctBaik = totalR > 0 ? (total.baik / denom) * 100 : 0;
      const pctRingan = totalR > 0 ? (total.rusakRingan / denom) * 100 : 0;
      const pctSedang = totalR > 0 ? (total.rusakSedang / denom) * 100 : 0;
      const pctBerat = totalR > 0 ? (total.rusakBerat / denom) * 100 : 0;

      const donutSegments: DonutSegment[] = [
        {
          key: 'baik',
          label: 'Ruang Baik',
          count: total.baik,
          pct: pctBaik,
          color: '#059669',
          textClass: 'text-emerald-700',
          dotClass: 'bg-emerald-600',
        },
        {
          key: 'rusakRingan',
          label: 'Rusak Ringan',
          count: total.rusakRingan,
          pct: pctRingan,
          color: '#F59E0B',
          textClass: 'text-amber-700',
          dotClass: 'bg-amber-500',
        },
        {
          key: 'rusakSedang',
          label: 'Rusak Sedang',
          count: total.rusakSedang,
          pct: pctSedang,
          color: '#EA580C',
          textClass: 'text-orange-700',
          dotClass: 'bg-orange-600',
        },
        {
          key: 'rusakBerat',
          label: 'Rusak Berat',
          count: total.rusakBerat,
          pct: pctBerat,
          color: '#DC2626',
          textClass: 'text-red-700',
          dotClass: 'bg-red-600',
        },
      ];

      const groups: ColumnGroupDatum[] = rows.map((r) => {
        const rTotal = r.baik + r.rusakRingan + r.rusakSedang + r.rusakBerat;
        const rBaik = rTotal > 0 ? (r.baik / rTotal) * 100 : 0;
        const rRingan = rTotal > 0 ? (r.rusakRingan / rTotal) * 100 : 0;
        const rSedang = rTotal > 0 ? (r.rusakSedang / rTotal) * 100 : 0;
        const rBerat = rTotal > 0 ? (r.rusakBerat / rTotal) * 100 : 0;
        return {
          jenjang: r.jenjang,
          subtitle: `${formatNumber(rTotal)} ruang`,
          extraNote: `Total Rusak ${formatNumber(r.rusak)} · Usulan ${formatNumber(r.usulanKurang)}`,
          bars: [
            {
              seriesKey: 'baik',
              label: 'Ruang Baik',
              count: r.baik,
              pct: rBaik,
              barClass: 'bg-emerald-600',
              textClass: 'text-emerald-700',
            },
            {
              seriesKey: 'rusakRingan',
              label: 'Rusak Ringan',
              count: r.rusakRingan,
              pct: rRingan,
              barClass: 'bg-amber-500',
              textClass: 'text-amber-700',
            },
            {
              seriesKey: 'rusakSedang',
              label: 'Rusak Sedang',
              count: r.rusakSedang,
              pct: rSedang,
              barClass: 'bg-orange-600',
              textClass: 'text-orange-700',
            },
            {
              seriesKey: 'rusakBerat',
              label: 'Rusak Berat',
              count: r.rusakBerat,
              pct: rBerat,
              barClass: 'bg-red-600',
              textClass: 'text-red-700',
            },
          ],
        };
      });

      return {
        subtitle:
          'Proporsi kondisi ruang baik dibanding rusak ringan, rusak sedang, dan rusak berat beserta total usulan kekurangan.',
        unit: 'ruang',
        series: RUANG_SERIES,
        donutSegments,
        defaultCenterKey: 'baik',
        footerLeft: `Total Rusak ${formatNumber(total.rusak)} · Usulan ${formatNumber(total.usulanKurang)}`,
        footerRight: `${formatNumber(totalR)} ruang`,
        groups,
        yMax: 100,
        yTicks: [0, 25, 50, 75, 100],
        isDenseBars: true,
      };
    }

    // chartMode === 'cakupan'
    const targetAll = masterCountByJenjang.total || 0;
    const sudahAll = total.sekolah;
    const sisaAll = Math.max(0, targetAll - sudahAll);
    const pctSudahAll = targetAll > 0 ? Math.min(100, (sudahAll / targetAll) * 100) : 0;
    const pctSisaAll = Math.max(0, 100 - pctSudahAll);

    const donutSegments: DonutSegment[] = [
      {
        key: 'sudah',
        label: 'Sudah Input',
        count: sudahAll,
        pct: pctSudahAll,
        color: '#1F4E78',
        textClass: 'text-[#1F4E78]',
        dotClass: 'bg-[#1F4E78]',
      },
      {
        key: 'sisa',
        label: 'Belum Input',
        count: sisaAll,
        pct: pctSisaAll,
        color: '#CBD5E1',
        textClass: 'text-slate-600',
        dotClass: 'bg-slate-300',
      },
    ];

    const groups: ColumnGroupDatum[] = rows.map((r) => {
      const target = masterCountByJenjang[r.jenjang] || 0;
      const sisa = Math.max(0, target - r.sekolah);
      const pctSudah = target > 0 ? Math.min(100, (r.sekolah / target) * 100) : 0;
      const pctSisa = Math.max(0, 100 - pctSudah);
      return {
        jenjang: r.jenjang,
        subtitle: `${formatNumber(r.sekolah)} / ${formatNumber(target)} sekolah`,
        extraNote: `Belum Input ${formatNumber(sisa)}`,
        bars: [
          {
            seriesKey: 'sudah',
            label: 'Sudah Input',
            count: r.sekolah,
            pct: pctSudah,
            barClass: 'bg-[#1F4E78]',
            textClass: 'text-[#1F4E78]',
          },
          {
            seriesKey: 'sisa',
            label: 'Belum Input',
            count: sisa,
            pct: pctSisa,
            barClass: 'bg-slate-300',
            textClass: 'text-slate-600',
          },
        ],
      };
    });

    return {
      subtitle:
        'Persentase satuan pendidikan yang telah menginput data terhadap total database satuan pendidikan.',
      unit: 'sekolah',
      series: CAKUPAN_SERIES,
      donutSegments,
      defaultCenterKey: 'sudah',
      footerLeft: `Target ${formatNumber(targetAll)} sekolah`,
      footerRight: `${formatNumber(sudahAll)} masuk`,
      groups,
      yMax: 100,
      yTicks: [0, 25, 50, 75, 100],
      isDenseBars: false,
    };
  }, [chartMode, rows, total, masterCountByJenjang]);

  const activeDonutSegment =
    viewData.donutSegments.find((s) => s.key === hoveredSeries) ||
    viewData.donutSegments.find((s) => s.key === viewData.defaultCenterKey) ||
    viewData.donutSegments[0];

  // SVG Donut geometry
  const radius = 64;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  const donutArcs = useMemo(() => {
    let cumulative = 0;
    return viewData.donutSegments.map((seg) => {
      const ratio = Math.max(0, Math.min(100, seg.pct)) / 100;
      const length = ratio * circumference;
      const offset = -cumulative * circumference;
      cumulative += ratio;
      return { ...seg, length, offset };
    });
  }, [viewData.donutSegments, circumference]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5">
      {/* Header 1 baris bersih */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-bold text-[#1F4E78]">
            Grafik Analisis Per Satuan Pendidikan
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">{viewData.subtitle}</p>
        </div>

        <div className="flex flex-col sm:items-end gap-1 self-start sm:self-auto shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#1F4E78]/80">
            Pilih Grafik Analisis
          </span>
          <div
            role="tablist"
            aria-label="Pilih mode grafik analisis"
            className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-sky-50 border border-sky-200 p-1 shadow-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={chartMode === 'bantuan'}
              onClick={() => {
                setHoveredSeries(null);
                onChangeMode('bantuan');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'bantuan'
                  ? 'bg-[#0D6EFD] text-white shadow-md ring-2 ring-[#0D6EFD]/25'
                  : 'bg-white text-[#1F4E78] border border-sky-200/80 hover:bg-sky-100/70 hover:border-[#0D6EFD]/50 hover:text-[#0D6EFD]'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              Bantuan KIP/PIP
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chartMode === 'ruang'}
              onClick={() => {
                setHoveredSeries(null);
                onChangeMode('ruang');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'ruang'
                  ? 'bg-[#0D6EFD] text-white shadow-md ring-2 ring-[#0D6EFD]/25'
                  : 'bg-white text-[#1F4E78] border border-sky-200/80 hover:bg-sky-100/70 hover:border-[#0D6EFD]/50 hover:text-[#0D6EFD]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              Kondisi Ruang
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chartMode === 'cakupan'}
              onClick={() => {
                setHoveredSeries(null);
                onChangeMode('cakupan');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'cakupan'
                  ? 'bg-[#0D6EFD] text-white shadow-md ring-2 ring-[#0D6EFD]/25'
                  : 'bg-white text-[#1F4E78] border border-sky-200/80 hover:bg-sky-100/70 hover:border-[#0D6EFD]/50 hover:text-[#0D6EFD]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Cakupan Input
            </button>
          </div>
        </div>
      </div>

      {/* Konten Utama: Kiri Donut Ring Total Provinsi | Kanan Grafik Kolom SMA • SMK • SLB */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 items-center">
        {/* Panel Kiri: Total Provinsi (Donut Ring + Ringkasan Rapi) */}
        <div className="lg:col-span-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-800">Total Provinsi</span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {viewData.footerRight}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-center gap-5">
            {/* Donut SVG */}
            <div className="relative w-40 h-40 shrink-0">
              <svg
                viewBox="0 0 160 160"
                className="w-full h-full -rotate-90"
                role="img"
                aria-label="Ringkasan proporsi total provinsi"
              >
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke="#F1F5F9"
                  strokeWidth={strokeWidth}
                />
                {donutArcs.map((arc) => {
                  if (arc.length <= 0) return null;
                  const isDimmed = hoveredSeries !== null && hoveredSeries !== arc.key;
                  const isActive = hoveredSeries === arc.key;
                  return (
                    <circle
                      key={arc.key}
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke={arc.color}
                      strokeWidth={isActive ? strokeWidth + 3 : strokeWidth}
                      strokeDasharray={`${Math.max(0, arc.length - 1.2)} ${circumference}`}
                      strokeDashoffset={arc.offset}
                      className="transition-opacity duration-150 cursor-pointer"
                      style={{ opacity: isDimmed ? 0.28 : 1 }}
                      onMouseEnter={() => setHoveredSeries(arc.key)}
                      onMouseLeave={() => setHoveredSeries(null)}
                    />
                  );
                })}
              </svg>

              {/* Nilai Utama di Tengah Donut */}
              {activeDonutSegment && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-5">
                  <span
                    className={`text-xl font-bold font-mono tabular-nums leading-none ${activeDonutSegment.textClass}`}
                  >
                    {activeDonutSegment.pct.toFixed(1)}%
                  </span>
                  <span className="text-[10px] font-semibold text-slate-700 mt-1 leading-tight line-clamp-2">
                    {activeDonutSegment.label}
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
                    {formatNumber(activeDonutSegment.count)} {viewData.unit}
                  </span>
                </div>
              )}
            </div>

            {/* Daftar Angka Bersih (tanpa kartu bertumpuk) */}
            <div className="w-full flex-1 divide-y divide-slate-100">
              {viewData.donutSegments.map((seg) => {
                const isDimmed = hoveredSeries !== null && hoveredSeries !== seg.key;
                const isActive = hoveredSeries === seg.key;
                const subtotalAfter =
                  'subtotalsAfterKey' in viewData && viewData.subtotalsAfterKey
                    ? viewData.subtotalsAfterKey[seg.key]
                    : undefined;
                return (
                  <React.Fragment key={seg.key}>
                    <div
                      onMouseEnter={() => setHoveredSeries(seg.key)}
                      onMouseLeave={() => setHoveredSeries(null)}
                      className={`flex items-center justify-between gap-2 py-1.5 px-1.5 -mx-1.5 rounded-md transition-colors cursor-pointer ${
                        isActive ? 'bg-slate-50' : ''
                      } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                    >
                      <span className="inline-flex items-center gap-2 text-[11px] text-slate-700 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${seg.dotClass}`} />
                        <span className={`truncate ${isActive ? 'font-semibold text-slate-900' : ''}`}>
                          {seg.label}
                        </span>
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-700 whitespace-nowrap shrink-0">
                        <strong className={seg.textClass}>{formatNumber(seg.count)}</strong>{' '}
                        <span className="text-slate-400">({seg.pct.toFixed(1)}%)</span>
                      </span>
                    </div>
                    {subtotalAfter && (
                      <div className="flex items-center justify-between gap-2 py-1.5 px-1.5 -mx-1.5 bg-slate-50/80 text-[11px]">
                        <span className="font-semibold text-slate-800 pl-4">
                          {subtotalAfter.label}
                        </span>
                        <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                          <strong className={subtotalAfter.valueClass}>
                            {formatNumber(subtotalAfter.count)}
                          </strong>{' '}
                          <span className="text-slate-500 font-medium">
                            ({subtotalAfter.pct.toFixed(1)}%)
                          </span>
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}

              <div className="flex items-center justify-between gap-2 pt-2.5 text-[11px] font-mono tabular-nums">
                <span className="font-bold text-[#1F4E78] font-sans">{viewData.footerLeft}</span>
                <span className="font-bold text-slate-900">{viewData.footerRight}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Panel Kanan: Grafik Kolom Vertikal SMA • SMK • SLB */}
        <div className="lg:col-span-8 lg:border-l lg:border-slate-100 lg:pl-6">
          {/* Header & Legenda Interaktif */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <span className="text-xs font-bold text-slate-800">
              Perbandingan SMA · SMK · SLB
            </span>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
              {viewData.series.map((s) => {
                const isDimmed = hoveredSeries !== null && hoveredSeries !== s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onMouseEnter={() => setHoveredSeries(s.key)}
                    onMouseLeave={() => setHoveredSeries(null)}
                    onClick={() =>
                      setHoveredSeries((prev) => (prev === s.key ? null : s.key))
                    }
                    className={`inline-flex items-center gap-1.5 text-[11px] text-slate-600 hover:text-slate-900 transition-opacity cursor-pointer whitespace-nowrap ${
                      isDimmed ? 'opacity-40' : 'opacity-100'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-xs ${s.dotClass}`} />
                    <span className="font-medium">{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Area Grafik Kolom Vertikal */}
          <div className="overflow-x-auto pb-1">
            <div className={`${viewData.isDenseBars ? 'min-w-[700px]' : 'min-w-[460px]'} pt-9`}>
              <div className="relative h-52 pl-10 pr-2">
                {/* Garis Grid Horizontal + Label Sumbu Y */}
                {viewData.yTicks.map((tick) => {
                  const bottomPct = (tick / viewData.yMax) * 100;
                  return (
                    <div
                      key={tick}
                      className="pointer-events-none absolute left-0 right-2 flex items-center"
                      style={{ bottom: `${bottomPct}%` }}
                    >
                      <span className="w-8 text-right pr-2 text-[10px] font-mono tabular-nums text-slate-400 leading-none">
                        {Math.round(tick)}%
                      </span>
                      <div
                        className={`flex-1 border-t ${
                          tick === 0
                            ? 'border-slate-300'
                            : 'border-dashed border-slate-200/80'
                        }`}
                      />
                    </div>
                  );
                })}

                {/* Kelompok Kolom per Jenjang */}
                <div
                  className={`relative z-10 h-full grid grid-cols-3 pl-2 ${
                    viewData.isDenseBars ? 'gap-4 sm:gap-6' : 'gap-4 sm:gap-6'
                  }`}
                >
                  {viewData.groups.map((group) => (
                    <div
                      key={group.jenjang}
                      className={`h-full flex items-end justify-center ${
                        viewData.isDenseBars ? 'gap-1 sm:gap-1.5' : 'gap-2 sm:gap-3'
                      }`}
                    >
                      {group.bars.map((bar) => {
                        const heightPct = Math.min(
                          100,
                          Math.max(bar.count > 0 ? 2 : 0, (bar.pct / viewData.yMax) * 100)
                        );
                        const isDimmed =
                          hoveredSeries !== null && hoveredSeries !== bar.seriesKey;
                        const isActive = hoveredSeries === bar.seriesKey;

                        return (
                          <div
                            key={bar.seriesKey}
                            onMouseEnter={() => setHoveredSeries(bar.seriesKey)}
                            onMouseLeave={() => setHoveredSeries(null)}
                            title={`${group.jenjang} · ${bar.label}: ${formatNumber(bar.count)} ${viewData.unit} (${bar.pct.toFixed(1)}%)`}
                            className={`relative flex-1 ${
                              viewData.isDenseBars ? 'max-w-[34px]' : 'max-w-[52px]'
                            } h-full cursor-pointer transition-opacity duration-150 ${
                              isDimmed ? 'opacity-30' : 'opacity-100'
                            }`}
                          >
                            {/* Batang Vertikal + Label Persis di Atas Puncak Batang */}
                            <div
                              className={`absolute bottom-0 inset-x-0 rounded-t-md ${bar.barClass} transition-[filter] duration-150 ${
                                isActive ? 'brightness-105' : ''
                              }`}
                              style={{
                                height: `${heightPct}%`,
                                minHeight: bar.count > 0 ? '4px' : '2px',
                              }}
                            >
                              <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1 text-center leading-tight whitespace-nowrap">
                                <div
                                  className={`${
                                    viewData.isDenseBars ? 'text-[10px]' : 'text-[11px]'
                                  } font-bold font-mono tabular-nums tracking-tight ${bar.textClass}`}
                                >
                                  {bar.pct.toFixed(1)}%
                                </div>
                                <div
                                  className={`${
                                    viewData.isDenseBars ? 'text-[9px]' : 'text-[10px]'
                                  } font-mono tabular-nums tracking-tight text-slate-500`}
                                >
                                  {formatNumber(bar.count)}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {/* Label X-Axis (SMA • SMK • SLB + Ringkasan Singkat) */}
              <div
                className={`grid grid-cols-3 pl-12 pr-2 pt-3 ${
                  viewData.isDenseBars ? 'gap-5 sm:gap-7' : 'gap-4 sm:gap-6'
                }`}
              >
                {viewData.groups.map((group) => (
                  <div key={group.jenjang} className="text-center">
                    <div className="text-xs font-bold text-[#1F4E78]">{group.jenjang}</div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-600 mt-0.5">
                      {group.subtitle}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-slate-400 mt-0.5">
                      {group.extraNote}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
