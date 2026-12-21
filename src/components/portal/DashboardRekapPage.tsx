import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  CloudUpload,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  computeSchoolStats,
  Jenjang,
  JENJANG_LIST,
  KABUPATEN_KOTA_SULTRA_RESMI,
  NormalizedMasterSchool,
  PortalSchoolRecord,
  SiswaIndividuRow,
} from '../../types/portal';
import {
  AdminAuthStatus,
  AnnouncementConfig,
  AnnouncementItem,
  DataPullModeConfig,
  DEFAULT_ANNOUNCEMENT_CONFIG,
  DEFAULT_DATA_PULL_MODE_CONFIG,
  DEFAULT_MAINTENANCE_CONFIG,
  exportRowsToCsv,
  exportRowsToExcel,
  fetchAdminAuthStatus,
  fetchKmStudentsForExport,
  fetchKmStudentsPage,
  getActiveAnnouncementItems,
  getLocalMigrationSummary,
  isCurrentUserAdmin,
  KmStudentCounts,
  KmStudentServerRow,
  LocalMigrationSummary,
  loginWithAdminPassword,
  MaintenanceConfig,
  migrateLocalDataToCloud,
  normalizeAnnouncementConfig,
  OperatorPresenceRecord,
  saveAnnouncementConfig,
  saveDataPullModeConfig,
  saveMaintenanceConfig,
  setupInitialAdminCredentials,
  syncAllStudentRecaps,
} from '../../services/portalDataService';
import { ClientAdminRole } from '../../services/portalApiClient';
import { BOOTSTRAPPED_ADMIN_EMAIL, isVerifiedAdminGoogleUser } from '../../firebase';
import { formatNumber } from '../../utils/exportUtils';
import { AdminPasswordModal } from './AdminPasswordModal';
import { AnnouncementTicker } from './AnnouncementTicker';
import { DatabaseExportModal } from './DatabaseExportModal';
import { GoogleSheetsSyncModal } from './GoogleSheetsSyncModal';
import { KabupatenSchoolsModal } from './KabupatenSchoolsModal';
import { MasterPatokanModal } from './MasterPatokanModal';
import { OnlineOperatorsModal } from './OnlineOperatorsModal';
import { SchoolDetailModal, SchoolDetailSubTab } from './SchoolDetailModal';
import { JenjangAnalysisChart } from './JenjangAnalysisChart';

type DetailTabId =
  | 'sekolah'
  | 'rekapSekolah'
  | 'gedung'
  | 'peralatan'
  | 'usulan'
  | 'ekskul'
  | 'tracking'
  | 'siswaKm';

type SortDir = 'asc' | 'desc';

interface DashboardRekapPageProps {
  schools: PortalSchoolRecord[];
  masterSchools: NormalizedMasterSchool[];
  isCustomMaster: boolean;
  onMasterSchoolsUpdated: () => void;
  isAdmin: boolean;
  isPresentationMode?: boolean;
  adminRole?: ClientAdminRole | null;
  activeOperatorNpsn?: string | null;
  authUser: User | null;
  maintenance: MaintenanceConfig;
  onMaintenanceUpdated?: (config: MaintenanceConfig) => void;
  dataPullMode: DataPullModeConfig;
  onDataPullModeUpdated?: (config: DataPullModeConfig) => void;
  announcement: AnnouncementConfig;
  onAnnouncementUpdated: (config: AnnouncementConfig) => void;
  onlineOperators: OperatorPresenceRecord[];
  loadingOnlineOperators: boolean;
  onlineLastCheckedMs: number | null;
  onlineErrorMsg: string | null;
  onRefreshOnlineOperators: () => Promise<void>;
  onSignInGoogle: () => Promise<User | null>;
  onSignOutGoogle: () => Promise<void>;
  onAdminPasswordSessionChange: (role: ClientAdminRole | null) => void;
  onLogoutAdmin: () => void;
  onRefresh: () => Promise<void>;
  onOpenForm: (jenjang?: Jenjang, npsn?: string) => void;
  onOpenChat: () => void;
  onOpenBroadcast: () => void;
  onChatOperator: (op: OperatorPresenceRecord) => void;
  onDeleteSchool: (npsn: string) => Promise<void>;
  setGlobalLoading: (loading: boolean, message?: string) => void;
  adminChatUnreadCount?: number;
  adminChatOpenCount?: number;
  openCreateSchoolNonce?: number;
}

export function DashboardRekapPage({
  schools,
  masterSchools,
  isCustomMaster,
  onMasterSchoolsUpdated,
  isAdmin,
  isPresentationMode = false,
  adminRole = null,
  activeOperatorNpsn = null,
  authUser,
  maintenance,
  onMaintenanceUpdated,
  dataPullMode,
  onDataPullModeUpdated,
  announcement,
  onAnnouncementUpdated,
  onlineOperators,
  loadingOnlineOperators,
  onlineLastCheckedMs,
  onlineErrorMsg,
  onRefreshOnlineOperators,
  onSignInGoogle,
  onAdminPasswordSessionChange,
  onLogoutAdmin,
  onRefresh,
  onOpenForm,
  onOpenChat,
  onOpenBroadcast,
  onChatOperator,
  onDeleteSchool,
  setGlobalLoading,
  adminChatUnreadCount = 0,
  adminChatOpenCount = 0,
  openCreateSchoolNonce = 0,
}: DashboardRekapPageProps) {
  // Admin PIN Modal, Kelola Sandi Modal, Database Satuan Pendidikan Modal, Google Sheets Sync, Export Database & Maintenance Modal
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [adminPasswordModalOpen, setAdminPasswordModalOpen] = useState(false);
  const [patokanModalOpen, setPatokanModalOpen] = useState(false);
  const [patokanInitialTab, setPatokanInitialTab] = useState<'manual' | 'upload' | 'list'>('manual');
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const [dbExportModalOpen, setDbExportModalOpen] = useState(false);
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);
  const [maintenanceModalOpen, setMaintenanceModalOpen] = useState(false);
  const [maintDraftEnabled, setMaintDraftEnabled] = useState(false);
  const [maintDraftTitle, setMaintDraftTitle] = useState(DEFAULT_MAINTENANCE_CONFIG.title);
  const [maintDraftMessage, setMaintDraftMessage] = useState(DEFAULT_MAINTENANCE_CONFIG.message);
  const [maintDraftEstimate, setMaintDraftEstimate] = useState('');
  const [maintSaving, setMaintSaving] = useState(false);
  const [maintError, setMaintError] = useState<string | null>(null);
  const [dataPullModalOpen, setDataPullModalOpen] = useState(false);
  const [dataPullDraftEnabled, setDataPullDraftEnabled] = useState(false);
  const [dataPullDraftTitle, setDataPullDraftTitle] = useState(DEFAULT_DATA_PULL_MODE_CONFIG.title);
  const [dataPullDraftMessage, setDataPullDraftMessage] = useState(
    DEFAULT_DATA_PULL_MODE_CONFIG.message
  );
  const [dataPullDraftEstimate, setDataPullDraftEstimate] = useState('');
  const [dataPullSaving, setDataPullSaving] = useState(false);
  const [dataPullError, setDataPullError] = useState<string | null>(null);
  const isOperatorInputLocked = !isAdmin && (maintenance.enabled || dataPullMode.enabled);
  const operatorLockTitle = dataPullMode.enabled
    ? 'Pengisian dan edit data ditutup sementara selama Mode Penarikan Data'
    : 'Input dan edit ditutup sementara selama Mode Maintenance';
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [annDraftEnabled, setAnnDraftEnabled] = useState(DEFAULT_ANNOUNCEMENT_CONFIG.enabled);
  const [annDraftItems, setAnnDraftItems] = useState<AnnouncementItem[]>(() =>
    DEFAULT_ANNOUNCEMENT_CONFIG.items.map((it) => ({ ...it }))
  );
  const [annSaving, setAnnSaving] = useState(false);
  const [annError, setAnnError] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [showPinInput, setShowPinInput] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [adminAuthStatus, setAdminAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [loadingAdminAuthStatus, setLoadingAdminAuthStatus] = useState(false);
  const [setupAdminPass, setSetupAdminPass] = useState('');
  const [setupAdminConfirm, setSetupAdminConfirm] = useState('');
  const [setupPresentationPass, setSetupPresentationPass] = useState('');
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [googleAuthBusy, setGoogleAuthBusy] = useState(false);

  // Migrasi satu-klik data lokal lama -> database cloud
  const [localMigration, setLocalMigration] = useState<LocalMigrationSummary>(() =>
    getLocalMigrationSummary()
  );
  const [migratingLocal, setMigratingLocal] = useState(false);

  // Server-side paginasi cepat untuk Tab Siswa Kurang Mampu & Bantuan (1 query SQL terindeks)
  const [kmServerRows, setKmServerRows] = useState<KmStudentServerRow[]>([]);
  const [kmServerCounts, setKmServerCounts] = useState<KmStudentCounts>({
    total: 0,
    pip: 0,
    kip: 0,
    belum: 0,
    mampuBantuan: 0,
    mampuTidak: 0,
  });
  const [kmServerFilteredTotal, setKmServerFilteredTotal] = useState(0);
  const [loadingAdminStudents, setLoadingAdminStudents] = useState(false);
  const [exportingKmStudents, setExportingKmStudents] = useState(false);
  const [debouncedKmSearch, setDebouncedKmSearch] = useState('');
  const kmRequestSeqRef = useRef(0);
  const [deleteSchoolTarget, setDeleteSchoolTarget] = useState<{
    npsn: string;
    namaSekolah: string;
    jenjang: Jenjang;
  } | null>(null);
  const [deletingSchool, setDeletingSchool] = useState(false);

  // Sort Rekap Tingkat Provinsi (SMA • SMK • SLB)
  const [provSort, setProvSort] = useState<{ key: string | null; dir: SortDir }>({
    key: null,
    dir: 'desc',
  });
  const [provRuangSort, setProvRuangSort] = useState<{ key: string | null; dir: SortDir }>({
    key: null,
    dir: 'desc',
  });

  // Filter & Sort Rekap 17 Kab/Kota
  const [kabFilterJenjang, setKabFilterJenjang] = useState<'Semua' | Jenjang>('Semua');
  const [kabSearch, setKabSearch] = useState('');
  const [kabSort, setKabSort] = useState<{ key: string; dir: SortDir }>({
    key: 'kabupatenKota',
    dir: 'asc',
  });
  const [kabRuangSort, setKabRuangSort] = useState<{ key: string; dir: SortDir }>({
    key: 'kabupatenKota',
    dir: 'asc',
  });
  const [selectedKabModal, setSelectedKabModal] = useState<string | null>(null);
  const [selectedKabModalMode, setSelectedKabModalMode] = useState<'siswa' | 'ruang'>('siswa');

  // Modal Detail Sekolah
  const [detailSchoolNpsn, setDetailSchoolNpsn] = useState<string | null>(null);
  const [detailInitialTab, setDetailInitialTab] = useState<SchoolDetailSubTab>('identitas');

  // Mode Grafik Perbandingan Per Jenjang
  const [chartMode, setChartMode] = useState<'bantuan' | 'ruang' | 'cakupan'>('bantuan');

  // 8 Tab Data Rinci
  const [activeDetailTab, setActiveDetailTab] = useState<DetailTabId>('sekolah');
  const [detailJenjang, setDetailJenjang] = useState<'Semua' | Jenjang>('Semua');
  const [detailSearch, setDetailSearch] = useState('');
  const [sekolahStatusFilter, setSekolahStatusFilter] = useState<'semua' | 'sudah' | 'belum'>('semua');
  const [sekolahKabFilter, setSekolahKabFilter] = useState<string>('Semua');
  const [sekolahExportScope, setSekolahExportScope] = useState<'aktif' | 'sudah' | 'belum' | 'semua'>('aktif');
  const [sortState, setSortState] = useState<{ key: string; dir: SortDir }>({
    key: 'namaSekolah',
    dir: 'asc',
  });

  useEffect(() => {
    if (isAdmin && openCreateSchoolNonce > 0) {
      setPatokanInitialTab('manual');
      setPatokanModalOpen(true);
    }
  }, [isAdmin, openCreateSchoolNonce]);

  // Checkbox selection & Export mode per tab
  const [selectedIds, setSelectedIds] = useState<Record<string, Set<string>>>({
    rekapSekolah: new Set(),
    gedung: new Set(),
    peralatan: new Set(),
    usulan: new Set(),
    ekskul: new Set(),
    tracking: new Set(),
  });
  const [exportMode, setExportMode] = useState<'all' | 'selected'>('all');

  // Filter khusus Tab Tracking Rusak & Kebutuhan
  const [trackingJenis, setTrackingJenis] = useState<
    'semua' | 'gedung_rusak' | 'peralatan_rusak' | 'barang_butuh'
  >('semua');
  const [trackingKab, setTrackingKab] = useState<string>('Semua');
  const [trackingSort, setTrackingSort] = useState<'terbanyak' | 'sekolah' | 'kab'>('terbanyak');

  // Filter & paginasi khusus Tab Siswa Kurang Mampu & Bantuan (Admin Dinas)
  const [kmBantuanFilter, setKmBantuanFilter] = useState<
    'Semua' | 'PIP' | 'KIP' | 'Tidak' | 'MampuBantuan' | 'MampuTidak'
  >('Semua');
  const [kmKabFilter, setKmKabFilter] = useState<string>('Semua');
  const [kmPage, setKmPage] = useState<number>(1);
  const KM_PAGE_SIZE = 100;

  const isVerifiedAdminGoogle = isVerifiedAdminGoogleUser(authUser);
  const canViewAdminData = isAdmin || isPresentationMode;
  const hasFullServerAdminAuth = isAdmin && (isVerifiedAdminGoogle || isCurrentUserAdmin());

  useEffect(() => {
    if (!pinModalOpen) return;
    let cancelled = false;
    setLoadingAdminAuthStatus(true);
    void fetchAdminAuthStatus()
      .then((status) => {
        if (!cancelled) setAdminAuthStatus(status);
      })
      .catch(() => {
        // Biarkan form login tetap bisa dicoba
      })
      .finally(() => {
        if (!cancelled) setLoadingAdminAuthStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pinModalOpen]);

  // Debounce pencarian pada Tab Siswa Kurang Mampu agar tidak query di setiap ketikan huruf
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKmSearch(detailSearch.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [detailSearch]);

  // Reset halaman ke 1 saat filter/sort Tab Siswa Kurang Mampu berubah
  useEffect(() => {
    setKmPage(1);
  }, [detailJenjang, kmKabFilter, kmBantuanFilter, debouncedKmSearch, sortState]);

  // Muat halaman aktif Tab Siswa Kurang Mampu & Bantuan via 1 query SQL server-side (instan < 0,5 detik!)
  // Dapat diakses oleh Admin Penuh (Sandi maupun Google) serta Mode Presentasi (Baca Saja)
  useEffect(() => {
    if (!canViewAdminData || activeDetailTab !== 'siswaKm') return;

    const reqSeq = ++kmRequestSeqRef.current;
    setLoadingAdminStudents(true);

    void fetchKmStudentsPage({
      jenjang: detailJenjang,
      kab: kmKabFilter,
      bantuan: kmBantuanFilter,
      q: debouncedKmSearch,
      sortKey: sortState.key,
      sortDir: sortState.dir,
      page: kmPage,
      pageSize: KM_PAGE_SIZE,
    })
      .then((res) => {
        if (reqSeq !== kmRequestSeqRef.current) return;
        setKmServerRows(res.items);
        setKmServerCounts(res.counts);
        setKmServerFilteredTotal(res.filteredTotal);
      })
      .catch((err) => {
        if (reqSeq !== kmRequestSeqRef.current) return;
        console.error('Gagal memuat daftar siswa kurang mampu:', err);
      })
      .finally(() => {
        if (reqSeq === kmRequestSeqRef.current) {
          setLoadingAdminStudents(false);
        }
      });
  }, [
    canViewAdminData,
    adminRole,
    activeDetailTab,
    detailJenjang,
    kmKabFilter,
    kmBantuanFilter,
    debouncedKmSearch,
    sortState,
    kmPage,
    schools,
  ]);

  // Precompute stats per school
  const enrichedSchools = useMemo(() => {
    return schools.map((rec) => ({
      rec,
      stats: computeSchoolStats(rec),
    }));
  }, [schools]);

  const schoolByNpsn = useMemo(() => {
    const map = new Map<string, PortalSchoolRecord>();
    schools.forEach((s) => map.set(s.npsn, s));
    return map;
  }, [schools]);

  const savedSchoolNpsns = useMemo(() => new Set(schools.map((s) => s.npsn)), [schools]);

  const onlineByNpsn = useMemo(() => {
    const map = new Map<string, OperatorPresenceRecord>();
    for (const op of onlineOperators) {
      map.set(op.npsn, op);
    }
    return map;
  }, [onlineOperators]);

  const onlineStats = useMemo(() => {
    let inputting = 0;
    let onlineOnly = 0;
    for (const op of onlineOperators) {
      if (op.activity === 'inputting') inputting += 1;
      else onlineOnly += 1;
    }
    return { total: onlineOperators.length, inputting, onlineOnly };
  }, [onlineOperators]);

  const activeDetailRecord = detailSchoolNpsn ? schoolByNpsn.get(detailSchoolNpsn) || null : null;

  // Jumlah referensi satuan pendidikan per jenjang (patokan provinsi)
  const masterCountByJenjang = useMemo(() => {
    const counts: Record<Jenjang, number> = { SMA: 0, SMK: 0, SLB: 0 };
    for (const m of masterSchools) {
      counts[m.jenjang] = (counts[m.jenjang] || 0) + 1;
    }
    return {
      ...counts,
      total: counts.SMA + counts.SMK + counts.SLB,
    };
  }, [masterSchools]);

  // ===========================================================================
  // B & C. KPI UTAMA + REKAP PROVINSI PER JENJANG
  // ===========================================================================
  const provByJenjang = useMemo(() => {
    const makeEmpty = (jenjang: Jenjang) => ({
      jenjang,
      sekolah: 0,
      belumInput: 0,
      totalSiswa: 0,
      pip: 0,
      kip: 0,
      belum: 0,
      totalKm: 0,
      mampuPip: 0,
      mampuKip: 0,
      mampuBantuan: 0,
      mampuTidak: 0,
      totalMampu: 0,
      ruang: 0,
      baik: 0,
      rusakRingan: 0,
      rusakSedang: 0,
      rusakBerat: 0,
      rusak: 0,
      usulanKurang: 0,
    });

    const map: Record<Jenjang, ReturnType<typeof makeEmpty>> = {
      SMA: makeEmpty('SMA'),
      SMK: makeEmpty('SMK'),
      SLB: makeEmpty('SLB'),
    };

    for (const { rec, stats } of enrichedSchools) {
      const target = map[rec.identitas.jenjang];
      const siswaMampuTotal = Math.max(
        0,
        stats.rekapSiswa.totalSiswa - stats.rekapSiswa.totalKurangMampu
      );
      const mampuPip = Math.min(
        siswaMampuTotal,
        Math.max(0, Number(stats.rekapSiswa.mampuPip) || 0)
      );
      const mampuKip = Math.min(
        Math.max(0, siswaMampuTotal - mampuPip),
        Math.max(0, Number(stats.rekapSiswa.mampuKip) || 0)
      );
      const mampuBantuan = Math.min(
        siswaMampuTotal,
        Math.max(mampuPip + mampuKip, Number(stats.rekapSiswa.mampuBantuan) || 0)
      );
      const mampuTidak = Math.max(0, siswaMampuTotal - mampuBantuan);

      target.sekolah += 1;
      target.totalSiswa += stats.rekapSiswa.totalSiswa;
      target.pip += stats.rekapSiswa.kurangMampuPip;
      target.kip += stats.rekapSiswa.kurangMampuKip;
      target.belum += stats.rekapSiswa.kurangMampuBelum;
      target.totalKm += stats.rekapSiswa.totalKurangMampu;
      target.mampuPip += mampuPip;
      target.mampuKip += mampuKip;
      target.mampuBantuan += mampuBantuan;
      target.mampuTidak += mampuTidak;
      target.totalMampu += siswaMampuTotal;
      target.ruang += stats.totalRuang;
      target.baik += stats.ruangBaik;
      target.rusakRingan += stats.ruangRusakRingan;
      target.rusakSedang += stats.ruangRusakSedang;
      target.rusakBerat += stats.ruangRusakBerat;
      target.rusak += stats.ruangRusakTotal;
      target.usulanKurang += stats.totalUsulanKurang;
    }

    (['SMA', 'SMK', 'SLB'] as Jenjang[]).forEach((j) => {
      map[j].belumInput = Math.max(0, (masterCountByJenjang[j] || 0) - map[j].sekolah);
    });

    const rows = [map.SMA, map.SMK, map.SLB];
    const total = rows.reduce(
      (acc, r) => ({
        sekolah: acc.sekolah + r.sekolah,
        belumInput: acc.belumInput + r.belumInput,
        totalSiswa: acc.totalSiswa + r.totalSiswa,
        pip: acc.pip + r.pip,
        kip: acc.kip + r.kip,
        belum: acc.belum + r.belum,
        totalKm: acc.totalKm + r.totalKm,
        mampuPip: acc.mampuPip + r.mampuPip,
        mampuKip: acc.mampuKip + r.mampuKip,
        mampuBantuan: acc.mampuBantuan + r.mampuBantuan,
        mampuTidak: acc.mampuTidak + r.mampuTidak,
        totalMampu: acc.totalMampu + r.totalMampu,
        ruang: acc.ruang + r.ruang,
        baik: acc.baik + r.baik,
        rusakRingan: acc.rusakRingan + r.rusakRingan,
        rusakSedang: acc.rusakSedang + r.rusakSedang,
        rusakBerat: acc.rusakBerat + r.rusakBerat,
        rusak: acc.rusak + r.rusak,
        usulanKurang: acc.usulanKurang + r.usulanKurang,
      }),
      {
        sekolah: 0,
        belumInput: 0,
        totalSiswa: 0,
        pip: 0,
        kip: 0,
        belum: 0,
        totalKm: 0,
        mampuPip: 0,
        mampuKip: 0,
        mampuBantuan: 0,
        mampuTidak: 0,
        totalMampu: 0,
        ruang: 0,
        baik: 0,
        rusakRingan: 0,
        rusakSedang: 0,
        rusakBerat: 0,
        rusak: 0,
        usulanKurang: 0,
      }
    );

    return { map, rows, total };
  }, [enrichedSchools, masterCountByJenjang]);

  // ===========================================================================
  // D. REKAP 17 KABUPATEN / KOTA
  // ===========================================================================
  const kabRows = useMemo(() => {
    const q = kabSearch.trim().toLowerCase();
    const reportedNpsnSet = new Set(
      enrichedSchools.map(({ rec }) => rec.npsn.replace(/\D/g, ''))
    );

    return KABUPATEN_KOTA_SULTRA_RESMI.map((kab) => {
      const masterInKab = masterSchools.filter(
        (m) =>
          m.kabupatenKota === kab &&
          (kabFilterJenjang === 'Semua' || m.jenjang === kabFilterJenjang)
      );
      const patSMA = masterInKab.filter((m) => m.jenjang === 'SMA').length;
      const patSMK = masterInKab.filter((m) => m.jenjang === 'SMK').length;
      const patSLB = masterInKab.filter((m) => m.jenjang === 'SLB').length;

      const sentInKab = enrichedSchools.filter(
        ({ rec }) =>
          rec.identitas.kabupatenKota === kab &&
          (kabFilterJenjang === 'Semua' || rec.identitas.jenjang === kabFilterJenjang)
      );
      const kirSMA = sentInKab.filter(({ rec }) => rec.identitas.jenjang === 'SMA').length;
      const kirSMK = sentInKab.filter(({ rec }) => rec.identitas.jenjang === 'SMK').length;
      const kirSLB = sentInKab.filter(({ rec }) => rec.identitas.jenjang === 'SLB').length;
      const belumKirim = masterInKab.filter(
        (m) => !reportedNpsnSet.has(m.npsn.replace(/\D/g, ''))
      ).length;

      let totalSiswa = 0;
      let mampuTidak = 0;
      let mampuPip = 0;
      let mampuKip = 0;
      let mampuBantuan = 0;
      let totalMampu = 0;
      let pip = 0;
      let kip = 0;
      let belum = 0;
      let totalKm = 0;
      let ruang = 0;
      let baik = 0;
      let rusakRingan = 0;
      let rusakSedang = 0;
      let rusakBerat = 0;
      let rusak = 0;
      let usulanKurang = 0;

      for (const { stats } of sentInKab) {
        const siswaMampu = Math.max(
          0,
          stats.rekapSiswa.totalSiswa - stats.rekapSiswa.totalKurangMampu
        );
        const mPip = Math.min(siswaMampu, Math.max(0, Number(stats.rekapSiswa.mampuPip) || 0));
        const mKip = Math.min(
          Math.max(0, siswaMampu - mPip),
          Math.max(0, Number(stats.rekapSiswa.mampuKip) || 0)
        );
        const mBantuan = Math.min(
          siswaMampu,
          Math.max(mPip + mKip, Number(stats.rekapSiswa.mampuBantuan) || 0)
        );
        const mTidak = Math.max(0, siswaMampu - mBantuan);
        totalSiswa += stats.rekapSiswa.totalSiswa;
        mampuTidak += mTidak;
        mampuPip += mPip;
        mampuKip += mKip;
        mampuBantuan += mBantuan;
        totalMampu += siswaMampu;
        pip += stats.rekapSiswa.kurangMampuPip;
        kip += stats.rekapSiswa.kurangMampuKip;
        belum += stats.rekapSiswa.kurangMampuBelum;
        totalKm += stats.rekapSiswa.totalKurangMampu;
        ruang += stats.totalRuang;
        baik += stats.ruangBaik;
        rusakRingan += stats.ruangRusakRingan;
        rusakSedang += stats.ruangRusakSedang;
        rusakBerat += stats.ruangRusakBerat;
        rusak += stats.ruangRusakTotal;
        usulanKurang += stats.totalUsulanKurang;
      }

      return {
        kabupatenKota: kab,
        patokan: masterInKab.length,
        kirimData: sentInKab.length,
        belumKirim,
        rincianPatokan: `SMA ${patSMA} · SMK ${patSMK} · SLB ${patSLB}`,
        rincianKirim: `SMA ${kirSMA} · SMK ${kirSMK} · SLB ${kirSLB}`,
        totalSiswa,
        mampuTidak,
        mampuPip,
        mampuKip,
        mampuBantuan,
        totalMampu,
        pip,
        kip,
        belum,
        totalKm,
        ruang,
        baik,
        rusakRingan,
        rusakSedang,
        rusakBerat,
        rusak,
        usulanKurang,
        schools: sentInKab.map((x) => x.rec),
      };
    }).filter((r) => !q || r.kabupatenKota.toLowerCase().includes(q));
  }, [enrichedSchools, kabFilterJenjang, kabSearch, masterSchools]);

  const toggleProvSort = (key: string, defaultDir: SortDir = 'desc') => {
    setProvSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  const renderProvSortIcon = (key: string) => {
    if (provSort.key !== key) {
      return <ArrowUpDown className="w-3 h-3 opacity-65 inline-block ml-1 shrink-0 align-middle" />;
    }
    return provSort.dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    ) : (
      <ArrowDown className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    );
  };

  const sortedProvRows = useMemo(() => {
    if (!provSort.key) return provByJenjang.rows;
    const key = provSort.key as keyof (typeof provByJenjang.rows)[number];
    const mult = provSort.dir === 'asc' ? 1 : -1;
    return [...provByJenjang.rows].sort((a, b) => {
      const va = a[key];
      const vb = b[key];
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * mult;
      }
      return String(va).localeCompare(String(vb), 'id') * mult;
    });
  }, [provByJenjang.rows, provSort]);

  const toggleProvRuangSort = (key: string, defaultDir: SortDir = 'desc') => {
    setProvRuangSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  const renderProvRuangSortIcon = (key: string) => {
    if (provRuangSort.key !== key) {
      return <ArrowUpDown className="w-3 h-3 opacity-65 inline-block ml-1 shrink-0 align-middle" />;
    }
    return provRuangSort.dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    ) : (
      <ArrowDown className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    );
  };

  const sortedProvRuangRows = useMemo(() => {
    if (!provRuangSort.key) return provByJenjang.rows;
    const key = provRuangSort.key as keyof (typeof provByJenjang.rows)[number];
    const mult = provRuangSort.dir === 'asc' ? 1 : -1;
    return [...provByJenjang.rows].sort((a, b) => {
      const va = a[key];
      const vb = b[key];
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * mult;
      }
      return String(va).localeCompare(String(vb), 'id') * mult;
    });
  }, [provByJenjang.rows, provRuangSort]);

  const toggleKabSort = (key: string, defaultDir: SortDir = 'desc') => {
    setKabSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  const renderKabSortIcon = (key: string) => {
    if (kabSort.key !== key) {
      return <ArrowUpDown className="w-3 h-3 opacity-65 inline-block ml-1 shrink-0 align-middle" />;
    }
    return kabSort.dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    ) : (
      <ArrowDown className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    );
  };

  const sortedKabRows = useMemo(() => {
    const key = kabSort.key as keyof (typeof kabRows)[number];
    const mult = kabSort.dir === 'asc' ? 1 : -1;
    return [...kabRows].sort((a, b) => {
      const va = a[key];
      const vb = b[key];
      if (typeof va === 'number' && typeof vb === 'number') {
        if (va !== vb) return (va - vb) * mult;
        return a.kabupatenKota.localeCompare(b.kabupatenKota, 'id');
      }
      return String(va).localeCompare(String(vb), 'id') * mult;
    });
  }, [kabRows, kabSort]);

  const toggleKabRuangSort = (key: string, defaultDir: SortDir = 'desc') => {
    setKabRuangSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  const renderKabRuangSortIcon = (key: string) => {
    if (kabRuangSort.key !== key) {
      return <ArrowUpDown className="w-3 h-3 opacity-65 inline-block ml-1 shrink-0 align-middle" />;
    }
    return kabRuangSort.dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    ) : (
      <ArrowDown className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    );
  };

  const sortedKabRuangRows = useMemo(() => {
    const key = kabRuangSort.key as keyof (typeof kabRows)[number];
    const mult = kabRuangSort.dir === 'asc' ? 1 : -1;
    return [...kabRows].sort((a, b) => {
      const va = a[key];
      const vb = b[key];
      if (typeof va === 'number' && typeof vb === 'number') {
        if (va !== vb) return (va - vb) * mult;
        return a.kabupatenKota.localeCompare(b.kabupatenKota, 'id');
      }
      return String(va).localeCompare(String(vb), 'id') * mult;
    });
  }, [kabRows, kabRuangSort]);

  const kabGrandTotal = useMemo(() => {
    return kabRows.reduce(
      (acc, r) => ({
        patokan: acc.patokan + r.patokan,
        kirimData: acc.kirimData + r.kirimData,
        belumKirim: acc.belumKirim + r.belumKirim,
        totalSiswa: acc.totalSiswa + r.totalSiswa,
        mampuTidak: acc.mampuTidak + r.mampuTidak,
        mampuPip: acc.mampuPip + r.mampuPip,
        mampuKip: acc.mampuKip + r.mampuKip,
        mampuBantuan: acc.mampuBantuan + r.mampuBantuan,
        totalMampu: acc.totalMampu + r.totalMampu,
        pip: acc.pip + r.pip,
        kip: acc.kip + r.kip,
        belum: acc.belum + r.belum,
        totalKm: acc.totalKm + r.totalKm,
        ruang: acc.ruang + r.ruang,
        baik: acc.baik + r.baik,
        rusakRingan: acc.rusakRingan + r.rusakRingan,
        rusakSedang: acc.rusakSedang + r.rusakSedang,
        rusakBerat: acc.rusakBerat + r.rusakBerat,
        rusak: acc.rusak + r.rusak,
        usulanKurang: acc.usulanKurang + r.usulanKurang,
      }),
      {
        patokan: 0,
        kirimData: 0,
        belumKirim: 0,
        totalSiswa: 0,
        mampuTidak: 0,
        mampuPip: 0,
        mampuKip: 0,
        mampuBantuan: 0,
        totalMampu: 0,
        pip: 0,
        kip: 0,
        belum: 0,
        totalKm: 0,
        ruang: 0,
        baik: 0,
        rusakRingan: 0,
        rusakSedang: 0,
        rusakBerat: 0,
        rusak: 0,
        usulanKurang: 0,
      }
    );
  }, [kabRows]);

  // ===========================================================================
  // HELPER SORTING & CHECKBOX SELECTION
  // ===========================================================================
  const toggleSort = (key: string) => {
    setSortState((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    );
  };

  const renderSortIcon = (key: string) => {
    if (sortState.key !== key) {
      return <ArrowUpDown className="w-3 h-3 opacity-70 inline-block ml-1 shrink-0 align-middle" />;
    }
    return sortState.dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    ) : (
      <ArrowDown className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    );
  };

  const sortArray = <T,>(items: T[], getter: (item: T, key: string) => string | number): T[] => {
    const dirMult = sortState.dir === 'asc' ? 1 : -1;
    return [...items].sort((a, b) => {
      const va = getter(a, sortState.key);
      const vb = getter(b, sortState.key);
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * dirMult;
      }
      return String(va).localeCompare(String(vb), 'id') * dirMult;
    });
  };

  const toggleRowCheckbox = (tabKey: string, rowId: string) => {
    setSelectedIds((prev) => {
      const nextSet = new Set(prev[tabKey] || []);
      if (nextSet.has(rowId)) nextSet.delete(rowId);
      else nextSet.add(rowId);
      return { ...prev, [tabKey]: nextSet };
    });
  };

  const toggleAllCheckboxes = (tabKey: string, allRowIds: string[]) => {
    setSelectedIds((prev) => {
      const curr = prev[tabKey] || new Set<string>();
      const allChecked = allRowIds.length > 0 && allRowIds.every((id) => curr.has(id));
      return {
        ...prev,
        [tabKey]: allChecked ? new Set<string>() : new Set<string>(allRowIds),
      };
    });
  };

  // ===========================================================================
  // FLAT DATA SETS FOR TABS 1–8
  // ===========================================================================
  const qDetail = detailSearch.trim().toLowerCase();

  // Tab 1 & 2: Sekolah & Rekap per Sekolah
  const filteredSchoolsTab = useMemo(() => {
    const base = enrichedSchools.filter(({ rec }) => {
      if (detailJenjang !== 'Semua' && rec.identitas.jenjang !== detailJenjang) return false;
      if (
        qDetail &&
        !rec.identitas.namaSekolah.toLowerCase().includes(qDetail) &&
        !rec.npsn.includes(qDetail) &&
        !rec.identitas.kabupatenKota.toLowerCase().includes(qDetail) &&
        !(rec.identitas.namaKepalaSekolah || '').toLowerCase().includes(qDetail) &&
        !(rec.identitas.alamatLengkap || '').toLowerCase().includes(qDetail) &&
        !(rec.identitas.internetProvider || '').toLowerCase().includes(qDetail) &&
        !(rec.identitas.statusKepemilikan || '').toLowerCase().includes(qDetail) &&
        !(rec.identitas.skPendirian || '').toLowerCase().includes(qDetail) &&
        !(rec.identitas.skIzinOperasional || '').toLowerCase().includes(qDetail)
      ) {
        return false;
      }
      return true;
    });
    return sortArray(base, (x, k) => {
      switch (k) {
        case 'npsn':
          return x.rec.npsn;
        case 'jenjang':
          return x.rec.identitas.jenjang;
        case 'kab':
          return x.rec.identitas.kabupatenKota;
        case 'kepemilikan':
          return x.rec.identitas.statusKepemilikan || '';
        case 'kepsek':
          return x.rec.identitas.namaKepalaSekolah || '';
        case 'skPendirian':
          return x.rec.identitas.skPendirian || '';
        case 'skIzin':
          return x.rec.identitas.skIzinOperasional || '';
        case 'listrik':
          return x.rec.identitas.dayaListrikWatt || 0;
        case 'internet':
          return x.rec.identitas.layananInternet === 'Ada'
            ? `${x.rec.identitas.jenisKoneksi} ${x.rec.identitas.internetProvider || ''} ${x.rec.identitas.bandwidthInternet || ''}`
            : 'Tidak Ada';
        case 'bosp':
          return x.rec.identitas.partisipasiBosp || '';
        case 'alamat':
          return x.rec.identitas.alamatLengkap || '';
        case 'koordinat':
          return x.rec.identitas.koordinat || '';
        case 'siswa':
          return x.stats.rekapSiswa.totalSiswa;
        case 'mampuTidak': {
          const sMampu = Math.max(0, Number(x.stats.rekapSiswa.siswaMampu) || 0);
          const mBantuan = Math.min(sMampu, Math.max(0, Number(x.stats.rekapSiswa.mampuBantuan) || 0));
          return Math.max(0, sMampu - mBantuan);
        }
        case 'mampuPip': {
          const sMampu = Math.max(0, Number(x.stats.rekapSiswa.siswaMampu) || 0);
          return Math.min(sMampu, Math.max(0, Number(x.stats.rekapSiswa.mampuPip) || 0));
        }
        case 'mampuKip': {
          const sMampu = Math.max(0, Number(x.stats.rekapSiswa.siswaMampu) || 0);
          const mPip = Math.min(sMampu, Math.max(0, Number(x.stats.rekapSiswa.mampuPip) || 0));
          return Math.min(
            Math.max(0, sMampu - mPip),
            Math.max(0, Number(x.stats.rekapSiswa.mampuKip) || 0)
          );
        }
        case 'mampuBantuan': {
          const sMampu = Math.max(0, Number(x.stats.rekapSiswa.siswaMampu) || 0);
          return Math.min(sMampu, Math.max(0, Number(x.stats.rekapSiswa.mampuBantuan) || 0));
        }
        case 'pip':
          return x.stats.rekapSiswa.kurangMampuPip;
        case 'kip':
          return x.stats.rekapSiswa.kurangMampuKip;
        case 'belum':
          return x.stats.rekapSiswa.kurangMampuBelum;
        case 'km':
          return x.stats.rekapSiswa.totalKurangMampu;
        case 'ruang':
          return x.stats.totalRuang;
        case 'baik':
          return x.stats.ruangBaik;
        case 'rusakRingan':
          return x.stats.ruangRusakRingan;
        case 'rusakSedang':
          return x.stats.ruangRusakSedang;
        case 'rusakBerat':
          return x.stats.ruangRusakBerat;
        case 'rusak':
          return x.stats.ruangRusakTotal;
        case 'usulan':
          return x.stats.totalUsulanKurang;
        case 'updated':
          return x.rec.updatedAt;
        default:
          return x.rec.identitas.namaSekolah;
      }
    });
  }, [enrichedSchools, detailJenjang, qDetail, sortState]);

  const reportedNpsnSet = useMemo(
    () => new Set(schools.map((s) => s.npsn.replace(/\D/g, ''))),
    [schools]
  );

  const unreportedMasterSchools = useMemo(
    () => masterSchools.filter((m) => !reportedNpsnSet.has(m.npsn.replace(/\D/g, ''))),
    [masterSchools, reportedNpsnSet]
  );

  const filteredSudahSekolahTab = useMemo(() => {
    if (sekolahKabFilter === 'Semua') return filteredSchoolsTab;
    return filteredSchoolsTab.filter(
      ({ rec }) => rec.identitas.kabupatenKota === sekolahKabFilter
    );
  }, [filteredSchoolsTab, sekolahKabFilter]);

  const filteredBelumSekolahTab = useMemo(() => {
    const base = unreportedMasterSchools.filter((m) => {
      if (detailJenjang !== 'Semua' && m.jenjang !== detailJenjang) return false;
      if (sekolahKabFilter !== 'Semua' && m.kabupatenKota !== sekolahKabFilter) return false;
      if (
        qDetail &&
        !m.namaSekolah.toLowerCase().includes(qDetail) &&
        !m.npsn.includes(qDetail) &&
        !m.kabupatenKota.toLowerCase().includes(qDetail)
      ) {
        return false;
      }
      return true;
    });
    return sortArray(base, (x, k) => {
      switch (k) {
        case 'npsn':
          return x.npsn;
        case 'jenjang':
          return x.jenjang;
        case 'kab':
          return x.kabupatenKota;
        case 'status':
          return x.statusSekolah;
        default:
          return x.namaSekolah;
      }
    });
  }, [unreportedMasterSchools, detailJenjang, sekolahKabFilter, qDetail, sortState]);

  const filteredSemuaSekolahTab = useMemo(() => {
    type CombinedSchoolRow =
      | {
          kind: 'sudah';
          rec: PortalSchoolRecord;
          stats: ReturnType<typeof computeSchoolStats>;
        }
      | {
          kind: 'belum';
          master: NormalizedMasterSchool;
        };

    const combined: CombinedSchoolRow[] = [
      ...filteredSudahSekolahTab.map(({ rec, stats }) => ({
        kind: 'sudah' as const,
        rec,
        stats,
      })),
      ...filteredBelumSekolahTab.map((master) => ({
        kind: 'belum' as const,
        master,
      })),
    ];

    return sortArray(combined, (item, k) => {
      if (item.kind === 'sudah') {
        switch (k) {
          case 'npsn':
            return item.rec.npsn;
          case 'jenjang':
            return item.rec.identitas.jenjang;
          case 'kab':
            return item.rec.identitas.kabupatenKota;
          case 'statusPengiriman':
            return 0;
          case 'kepemilikan':
            return item.rec.identitas.statusKepemilikan || '';
          case 'kepsek':
            return item.rec.identitas.namaKepalaSekolah || '';
          case 'skPendirian':
            return item.rec.identitas.skPendirian || '';
          case 'skIzin':
            return item.rec.identitas.skIzinOperasional || '';
          case 'listrik':
            return item.rec.identitas.dayaListrikWatt || 0;
          case 'internet':
            return item.rec.identitas.layananInternet === 'Ada'
              ? `${item.rec.identitas.jenisKoneksi} ${item.rec.identitas.internetProvider || ''} ${item.rec.identitas.bandwidthInternet || ''}`
              : 'Tidak Ada';
          case 'bosp':
            return item.rec.identitas.partisipasiBosp || '';
          case 'alamat':
            return item.rec.identitas.alamatLengkap || '';
          case 'koordinat':
            return item.rec.identitas.koordinat || '';
          case 'updated':
            return item.rec.updatedAt;
          default:
            return item.rec.identitas.namaSekolah;
        }
      }
      switch (k) {
        case 'npsn':
          return item.master.npsn;
        case 'jenjang':
          return item.master.jenjang;
        case 'kab':
          return item.master.kabupatenKota;
        case 'statusPengiriman':
          return 1;
        case 'kepemilikan':
        case 'kepsek':
        case 'skPendirian':
        case 'skIzin':
        case 'internet':
        case 'bosp':
        case 'alamat':
        case 'koordinat':
        case 'updated':
          return '';
        case 'listrik':
          return -1;
        default:
          return item.master.namaSekolah;
      }
    });
  }, [filteredSudahSekolahTab, filteredBelumSekolahTab, sortState]);

  // Tab 3: Gedung & Ruang
  const flatGedung = useMemo(() => {
    const list: {
      rowId: string;
      rec: PortalSchoolRecord;
      jenisRuang: string;
      baik: number;
      rusakRingan: number;
      rusakSedang: number;
      rusakBerat: number;
      total: number;
      rusakTotal: number;
      keterangan: string;
      linkFotoGdrive: string;
    }[] = [];
    for (const rec of schools) {
      if (detailJenjang !== 'Semua' && rec.identitas.jenjang !== detailJenjang) continue;
      for (const g of rec.gedung) {
        const total = g.baik + g.rusakRingan + g.rusakSedang + g.rusakBerat;
        const linkDrive = (g.linkFotoGdrive || '').trim();
        if (total === 0 && !g.keterangan.trim() && !linkDrive) continue;
        if (
          qDetail &&
          !rec.identitas.namaSekolah.toLowerCase().includes(qDetail) &&
          !rec.npsn.includes(qDetail) &&
          !rec.identitas.kabupatenKota.toLowerCase().includes(qDetail) &&
          !g.jenisRuang.toLowerCase().includes(qDetail) &&
          !linkDrive.toLowerCase().includes(qDetail)
        ) {
          continue;
        }
        list.push({
          rowId: `${rec.npsn}::${g.id}`,
          rec,
          jenisRuang: g.jenisRuang,
          baik: g.baik,
          rusakRingan: g.rusakRingan,
          rusakSedang: g.rusakSedang,
          rusakBerat: g.rusakBerat,
          total,
          rusakTotal: g.rusakRingan + g.rusakSedang + g.rusakBerat,
          keterangan: g.keterangan,
          linkFotoGdrive: linkDrive,
        });
      }
    }
    return sortArray(list, (x, k) => {
      switch (k) {
        case 'kab':
          return x.rec.identitas.kabupatenKota;
        case 'jenisRuang':
          return x.jenisRuang;
        case 'baik':
          return x.baik;
        case 'rusakRingan':
          return x.rusakRingan;
        case 'rusakSedang':
          return x.rusakSedang;
        case 'rusakBerat':
          return x.rusakBerat;
        case 'rusak':
          return x.rusakTotal;
        case 'total':
          return x.total;
        case 'keterangan':
          return x.keterangan || '';
        case 'linkFotoGdrive':
          return x.linkFotoGdrive ? 1 : 0;
        default:
          return x.rec.identitas.namaSekolah;
      }
    });
  }, [schools, detailJenjang, qDetail, sortState]);

  // Tab 4: Peralatan
  const flatPeralatan = useMemo(() => {
    const list: {
      rowId: string;
      rec: PortalSchoolRecord;
      sumberTabel: string;
      ruangInduk: string;
      kelompokKeahlian: string;
      namaPeralatan: string;
      baik: number;
      rusakSedang: number;
      rusakBerat: number;
      jumlah: number;
      keterangan: string;
    }[] = [];
    for (const rec of schools) {
      if (detailJenjang !== 'Semua' && rec.identitas.jenjang !== detailJenjang) continue;
      for (const p of rec.peralatan) {
        if (
          qDetail &&
          !rec.identitas.namaSekolah.toLowerCase().includes(qDetail) &&
          !rec.npsn.includes(qDetail) &&
          !p.namaPeralatan.toLowerCase().includes(qDetail) &&
          !p.ruangInduk.toLowerCase().includes(qDetail)
        ) {
          continue;
        }
        list.push({
          rowId: `${rec.npsn}::${p.id}`,
          rec,
          sumberTabel: p.sumberTabel,
          ruangInduk: p.ruangInduk,
          kelompokKeahlian: p.kelompokKeahlian,
          namaPeralatan: p.namaPeralatan,
          baik: p.baik,
          rusakSedang: p.rusakSedang,
          rusakBerat: p.rusakBerat,
          jumlah: p.baik + p.rusakSedang + p.rusakBerat,
          keterangan: p.keterangan,
        });
      }
    }
    return sortArray(list, (x, k) => {
      switch (k) {
        case 'ruangInduk':
          return `${x.ruangInduk} ${x.sumberTabel}`;
        case 'namaPeralatan':
          return x.namaPeralatan;
        case 'jumlah':
          return x.jumlah;
        case 'baik':
          return x.baik;
        case 'rusakSedang':
          return x.rusakSedang;
        case 'rusakBerat':
          return x.rusakBerat;
        case 'rusak':
          return x.rusakSedang + x.rusakBerat;
        case 'keterangan':
          return x.keterangan || '';
        default:
          return x.rec.identitas.namaSekolah;
      }
    });
  }, [schools, detailJenjang, qDetail, sortState]);

  // Tab 5: Usulan Kebutuhan
  const flatUsulan = useMemo(() => {
    const list: {
      rowId: string;
      rec: PortalSchoolRecord;
      kelompok: string;
      ruangPenggunaan: string;
      namaBarang: string;
      spesifikasi: string;
      butuh: number;
      tersedia: number;
      kekurangan: number;
      prioritas: string;
      alasan: string;
    }[] = [];
    for (const rec of schools) {
      if (detailJenjang !== 'Semua' && rec.identitas.jenjang !== detailJenjang) continue;
      for (const u of rec.usulan) {
        if (
          qDetail &&
          !rec.identitas.namaSekolah.toLowerCase().includes(qDetail) &&
          !rec.npsn.includes(qDetail) &&
          !u.namaBarang.toLowerCase().includes(qDetail) &&
          !u.kelompok.toLowerCase().includes(qDetail)
        ) {
          continue;
        }
        list.push({
          rowId: `${rec.npsn}::${u.id}`,
          rec,
          kelompok: u.kelompok,
          ruangPenggunaan: u.ruangPenggunaan,
          namaBarang: u.namaBarang,
          spesifikasi: u.spesifikasi,
          butuh: u.butuh,
          tersedia: u.tersedia,
          kekurangan: Math.max(0, u.butuh - u.tersedia),
          prioritas: u.prioritas,
          alasan: u.alasan,
        });
      }
    }
    return sortArray(list, (x, k) => {
      switch (k) {
        case 'namaBarang':
          return x.namaBarang;
        case 'butuh':
          return x.butuh;
        case 'tersedia':
          return x.tersedia;
        case 'kekurangan':
          return x.kekurangan;
        case 'prioritas':
          return x.prioritas;
        default:
          return x.rec.identitas.namaSekolah;
      }
    });
  }, [schools, detailJenjang, qDetail, sortState]);

  // Tab 6: Ekstrakurikuler
  const flatEkskul = useMemo(() => {
    const list: {
      rowId: string;
      rec: PortalSchoolRecord;
      namaEkskul: string;
      sarprasTersedia: string;
      jumlahAda: number;
      kondisi: string;
      kebutuhanBelumTerpenuhi: string;
      jumlahButuh: number;
      tindakLanjut: string;
    }[] = [];
    for (const rec of schools) {
      if (detailJenjang !== 'Semua' && rec.identitas.jenjang !== detailJenjang) continue;
      for (const e of rec.ekskul) {
        if (
          qDetail &&
          !rec.identitas.namaSekolah.toLowerCase().includes(qDetail) &&
          !rec.npsn.includes(qDetail) &&
          !e.namaEkskul.toLowerCase().includes(qDetail) &&
          !e.kebutuhanBelumTerpenuhi.toLowerCase().includes(qDetail)
        ) {
          continue;
        }
        list.push({
          rowId: `${rec.npsn}::${e.id}`,
          rec,
          namaEkskul: e.namaEkskul,
          sarprasTersedia: e.sarprasTersedia,
          jumlahAda: e.jumlahAda,
          kondisi: e.kondisi,
          kebutuhanBelumTerpenuhi: e.kebutuhanBelumTerpenuhi,
          jumlahButuh: e.jumlahButuh,
          tindakLanjut: e.tindakLanjut,
        });
      }
    }
    return sortArray(list, (x, k) => {
      switch (k) {
        case 'namaEkskul':
          return x.namaEkskul;
        case 'sarpras':
          return x.sarprasTersedia || '';
        case 'jumlahAda':
          return x.jumlahAda;
        case 'kebutuhan':
          return x.kebutuhanBelumTerpenuhi || '';
        case 'jumlahButuh':
          return x.jumlahButuh;
        case 'tindakLanjut':
          return x.tindakLanjut;
        default:
          return x.rec.identitas.namaSekolah;
      }
    });
  }, [schools, detailJenjang, qDetail, sortState]);

  // Tab 7: Tracking Rusak & Kebutuhan
  const trackingRows = useMemo(() => {
    type TrackingItem = {
      id: string;
      rec: PortalSchoolRecord;
      kategori: string;
      namaItem: string;
      rincian: string;
      jumlahRusak: number;
      jumlahButuh: number;
      targetSubTab: SchoolDetailSubTab;
    };
    const items: TrackingItem[] = [];

    for (const rec of schools) {
      if (detailJenjang !== 'Semua' && rec.identitas.jenjang !== detailJenjang) continue;
      if (trackingKab !== 'Semua' && rec.identitas.kabupatenKota !== trackingKab) continue;

      if (trackingJenis === 'semua' || trackingJenis === 'gedung_rusak') {
        for (const g of rec.gedung) {
          const rusak = g.rusakRingan + g.rusakSedang + g.rusakBerat;
          if (rusak <= 0) continue;
          items.push({
            id: `trk_gdg_${rec.npsn}_${g.id}`,
            rec,
            kategori: 'Gedung & Ruang Rusak',
            namaItem: g.jenisRuang,
            rincian: `RR: ${g.rusakRingan} · RS: ${g.rusakSedang} · RB: ${g.rusakBerat}${
              g.keterangan ? ` (${g.keterangan})` : ''
            }`,
            jumlahRusak: rusak,
            jumlahButuh: 0,
            targetSubTab: 'gedung',
          });
        }
      }

      if (trackingJenis === 'semua' || trackingJenis === 'peralatan_rusak') {
        for (const p of rec.peralatan) {
          const rusak = p.rusakSedang + p.rusakBerat;
          if (rusak <= 0) continue;
          items.push({
            id: `trk_alt_${rec.npsn}_${p.id}`,
            rec,
            kategori:
              trackingJenis === 'semua'
                ? `Peralatan Rusak · ${p.sumberTabel}`
                : p.sumberTabel,
            namaItem: p.namaPeralatan,
            rincian: `${p.ruangInduk || '-'} · RS: ${p.rusakSedang} · RB: ${p.rusakBerat}`,
            jumlahRusak: rusak,
            jumlahButuh: 0,
            targetSubTab: 'peralatan',
          });
        }
      }

      if (trackingJenis === 'semua' || trackingJenis === 'barang_butuh') {
        for (const u of rec.usulan) {
          const kurang = Math.max(0, u.butuh - u.tersedia);
          if (kurang <= 0) continue;
          items.push({
            id: `trk_usl_${rec.npsn}_${u.id}`,
            rec,
            kategori:
              trackingJenis === 'semua'
                ? `Barang Dibutuhkan · ${u.kelompok} (${u.prioritas})`
                : `${u.kelompok} (${u.prioritas})`,
            namaItem: u.namaBarang,
            rincian: `${u.ruangPenggunaan || '-'} · Butuh ${u.butuh}, Ada ${u.tersedia}`,
            jumlahRusak: 0,
            jumlahButuh: kurang,
            targetSubTab: 'usulan',
          });
        }
      }
    }

    const filtered = items.filter(
      (it) =>
        !qDetail ||
        it.rec.identitas.namaSekolah.toLowerCase().includes(qDetail) ||
        it.rec.npsn.includes(qDetail) ||
        it.namaItem.toLowerCase().includes(qDetail) ||
        it.kategori.toLowerCase().includes(qDetail) ||
        it.rec.identitas.kabupatenKota.toLowerCase().includes(qDetail)
    );

    if (sortState.key.startsWith('trk')) {
      return sortArray(filtered, (x, k) => {
        switch (k) {
          case 'trkKab':
            return x.rec.identitas.kabupatenKota;
          case 'trkKategori':
            return x.kategori;
          case 'trkItem':
            return x.namaItem;
          case 'trkRusak':
            return x.jumlahRusak;
          case 'trkButuh':
            return x.jumlahButuh;
          default:
            return x.rec.identitas.namaSekolah;
        }
      });
    }

    return filtered.sort((a, b) => {
      if (trackingSort === 'sekolah') {
        return a.rec.identitas.namaSekolah.localeCompare(b.rec.identitas.namaSekolah, 'id');
      }
      if (trackingSort === 'kab') {
        return a.rec.identitas.kabupatenKota.localeCompare(b.rec.identitas.kabupatenKota, 'id');
      }
      const valA = a.jumlahRusak + a.jumlahButuh;
      const valB = b.jumlahRusak + b.jumlahButuh;
      return valB - valA;
    });
  }, [schools, detailJenjang, trackingKab, trackingJenis, trackingSort, qDetail, sortState]);

  const trackingTotals = useMemo(
    () =>
      trackingRows.reduce(
        (acc, r) => ({
          rusak: acc.rusak + r.jumlahRusak,
          butuh: acc.butuh + r.jumlahButuh,
          gabungan: acc.gabungan + r.jumlahRusak + r.jumlahButuh,
        }),
        { rusak: 0, butuh: 0, gabungan: 0 }
      ),
    [trackingRows]
  );

  // Tab 8: Siswa Kurang Mampu & Jenis Bantuan + Siswa Mampu Penerima PIP/KIP (Admin Dinas — Server-Side)
  const siswaKmCounts = kmServerCounts;
  const kmTotalPages = Math.max(1, Math.ceil(kmServerFilteredTotal / KM_PAGE_SIZE));
  const safeKmPage = Math.min(kmPage, kmTotalPages);
  const pagedSiswaKm = kmServerRows;

  const handleExportSiswaKm = async (format: 'xlsx' | 'csv') => {
    if (!isAdmin || exportingKmStudents) return;
    if (kmServerFilteredTotal === 0) {
      setBannerMsg('Belum ada data siswa yang sesuai filter untuk diekspor.');
      return;
    }
    setExportingKmStudents(true);
    setGlobalLoading(
      true,
      `Menyiapkan ekspor ${formatNumber(kmServerFilteredTotal)} siswa ke ${format.toUpperCase()}...`
    );
    try {
      const compactRows = await fetchKmStudentsForExport({
        jenjang: detailJenjang,
        kab: kmKabFilter,
        bantuan: kmBantuanFilter,
        q: debouncedKmSearch,
        sortKey: sortState.key,
        sortDir: sortState.dir,
      });
      if (compactRows.length === 0) {
        setBannerMsg('Belum ada data siswa yang sesuai filter untuk diekspor.');
        return;
      }
      const dateTag = new Date().toISOString().slice(0, 10);
      const bantuanTag =
        kmBantuanFilter === 'Semua'
          ? 'Semua'
          : kmBantuanFilter === 'Tidak'
            ? 'Kurang_Mampu_Belum_KIP_PIP'
            : kmBantuanFilter === 'MampuBantuan'
              ? 'Mampu_Penerima_PIP_KIP'
              : kmBantuanFilter === 'MampuTidak'
                ? 'Mampu_Tidak_KIP_PIP'
                : kmBantuanFilter;
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Satuan Pendidikan',
        'Kabupaten / Kota',
        'NISN',
        'Nama Siswa',
        'Tanggal Lahir',
        'JK',
        'Kelas',
        'Status Keluarga',
        'Jenis Bantuan',
        'Mampu Penerima PIP/KIP',
      ];
      const rows = compactRows.map((r, idx) => {
        const [
          npsn,
          namaSekolah,
          jenjang,
          kabupatenKota,
          nisn,
          namaSiswa,
          tanggalLahir,
          jenisKelamin,
          kelas,
          statusKeluarga,
          statusBantuan,
        ] = r;
        const isMampuBantuan =
          statusKeluarga === 'Mampu' && (statusBantuan === 'PIP' || statusBantuan === 'KIP');
        const bantuanLabel =
          statusBantuan === 'Tidak'
            ? statusKeluarga === 'Mampu'
              ? 'Tidak KIP/PIP'
              : 'Belum KIP/PIP'
            : `Penerima ${statusBantuan}`;
        return [
          idx + 1,
          npsn,
          namaSekolah,
          jenjang,
          kabupatenKota,
          nisn,
          namaSiswa,
          tanggalLahir || '-',
          jenisKelamin,
          kelas,
          statusKeluarga,
          bantuanLabel,
          isMampuBantuan ? `Ya (${statusBantuan})` : '-',
        ];
      });
      if (format === 'xlsx') {
        exportRowsToExcel(
          `Siswa_Bantuan_${bantuanTag}_Sultra_${dateTag}.xlsx`,
          'Siswa_Bantuan',
          headers,
          rows
        );
      } else {
        exportRowsToCsv(`Siswa_Bantuan_${bantuanTag}_Sultra_${dateTag}.csv`, headers, rows);
      }
    } catch (err) {
      setBannerMsg(
        err instanceof Error ? err.message : 'Gagal mengekspor daftar siswa kurang mampu.'
      );
    } finally {
      setExportingKmStudents(false);
      setGlobalLoading(false);
    }
  };

  const handleExportStatusSekolah = (format: 'xlsx' | 'csv') => {
    if (!canViewAdminData) return;
    const effectiveScope =
      sekolahExportScope === 'aktif' ? sekolahStatusFilter : sekolahExportScope;
    const dateTag = new Date().toISOString().slice(0, 10);
    const jenjangTag = detailJenjang === 'Semua' ? 'Semua' : detailJenjang;
    const kabTag =
      sekolahKabFilter === 'Semua'
        ? 'Sultra'
        : sekolahKabFilter.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

    if (effectiveScope === 'sudah') {
      if (filteredSudahSekolahTab.length === 0) {
        setBannerMsg('Belum ada data sekolah yang sudah mengirim sesuai filter untuk diekspor.');
        return;
      }
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Satuan Pendidikan',
        'Status Sekolah',
        'Status Kepemilikan',
        'Kabupaten / Kota',
        'Status Pengiriman',
        'Kepala Sekolah',
        'SK Pendirian',
        'Tgl SK Pendirian',
        'SK Izin Operasional',
        'Tgl SK Izin Operasional',
        'Sumber Listrik',
        'Daya Listrik (W)',
        'Layanan Internet',
        'Jenis Koneksi',
        'Provider Internet',
        'Bandwidth Internet',
        'Partisipasi BOSP',
        'Alamat Lengkap',
        'Koordinat',
        'Total Siswa',
        'Total Ruang',
        'Ruang Rusak',
        'Terakhir Diperbarui',
      ];
      const rows = filteredSudahSekolahTab.map(({ rec, stats }, idx) => [
        idx + 1,
        rec.npsn,
        rec.identitas.namaSekolah,
        rec.identitas.jenjang,
        rec.identitas.statusSekolah,
        rec.identitas.statusKepemilikan || '-',
        rec.identitas.kabupatenKota,
        'Sudah Mengirim',
        rec.identitas.namaKepalaSekolah || '-',
        rec.identitas.skPendirian || '-',
        rec.identitas.tglSkPendirian || '-',
        rec.identitas.skIzinOperasional || '-',
        rec.identitas.tglSkIzinOperasional || '-',
        rec.identitas.sumberListrik || '-',
        rec.identitas.dayaListrikWatt || 0,
        rec.identitas.layananInternet || '-',
        rec.identitas.layananInternet === 'Ada' ? rec.identitas.jenisKoneksi || '-' : '-',
        rec.identitas.layananInternet === 'Ada' ? rec.identitas.internetProvider || '-' : '-',
        rec.identitas.layananInternet === 'Ada' ? rec.identitas.bandwidthInternet || '-' : '-',
        rec.identitas.partisipasiBosp || '-',
        rec.identitas.alamatLengkap || '-',
        rec.identitas.koordinat || '-',
        stats.rekapSiswa.totalSiswa,
        stats.totalRuang,
        stats.ruangRusakTotal,
        rec.updatedAt ? new Date(rec.updatedAt).toLocaleString('id-ID') : '-',
      ]);
      if (format === 'xlsx') {
        exportRowsToExcel(
          `Sekolah_Sudah_Mengirim_${jenjangTag}_${kabTag}_${dateTag}.xlsx`,
          'Sudah_Mengirim',
          headers,
          rows
        );
      } else {
        exportRowsToCsv(
          `Sekolah_Sudah_Mengirim_${jenjangTag}_${kabTag}_${dateTag}.csv`,
          headers,
          rows
        );
      }
      return;
    }

    if (effectiveScope === 'belum') {
      if (filteredBelumSekolahTab.length === 0) {
        setBannerMsg('Tidak ada sekolah yang belum mengirim sesuai filter untuk diekspor.');
        return;
      }
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Satuan Pendidikan',
        'Status Sekolah',
        'Kabupaten / Kota',
        'Status Pengiriman',
      ];
      const rows = filteredBelumSekolahTab.map((m, idx) => [
        idx + 1,
        m.npsn,
        m.namaSekolah,
        m.jenjang,
        m.statusSekolah,
        m.kabupatenKota,
        'Belum Mengirim',
      ]);
      if (format === 'xlsx') {
        exportRowsToExcel(
          `Sekolah_Belum_Mengirim_${jenjangTag}_${kabTag}_${dateTag}.xlsx`,
          'Belum_Mengirim',
          headers,
          rows
        );
      } else {
        exportRowsToCsv(
          `Sekolah_Belum_Mengirim_${jenjangTag}_${kabTag}_${dateTag}.csv`,
          headers,
          rows
        );
      }
      return;
    }

    // Gabungan Sudah & Belum
    if (filteredSudahSekolahTab.length === 0 && filteredBelumSekolahTab.length === 0) {
      setBannerMsg('Belum ada data sekolah yang sesuai filter untuk diekspor.');
      return;
    }
    const headers = [
      'No',
      'NPSN',
      'Nama Sekolah',
      'Satuan Pendidikan',
      'Status Sekolah',
      'Status Kepemilikan',
      'Kabupaten / Kota',
      'Status Pengiriman',
      'Kepala Sekolah',
      'SK Pendirian',
      'Tgl SK Pendirian',
      'SK Izin Operasional',
      'Tgl SK Izin Operasional',
      'Sumber Listrik',
      'Daya Listrik (W)',
      'Layanan Internet',
      'Jenis Koneksi',
      'Provider Internet',
      'Bandwidth Internet',
      'Partisipasi BOSP',
      'Alamat Lengkap',
      'Koordinat',
      'Total Siswa',
      'Total Ruang',
      'Ruang Rusak',
      'Terakhir Diperbarui',
    ];
    const rows: (string | number)[][] = [];
    let no = 1;
    for (const { rec, stats } of filteredSudahSekolahTab) {
      rows.push([
        no++,
        rec.npsn,
        rec.identitas.namaSekolah,
        rec.identitas.jenjang,
        rec.identitas.statusSekolah,
        rec.identitas.statusKepemilikan || '-',
        rec.identitas.kabupatenKota,
        'Sudah Mengirim',
        rec.identitas.namaKepalaSekolah || '-',
        rec.identitas.skPendirian || '-',
        rec.identitas.tglSkPendirian || '-',
        rec.identitas.skIzinOperasional || '-',
        rec.identitas.tglSkIzinOperasional || '-',
        rec.identitas.sumberListrik || '-',
        rec.identitas.dayaListrikWatt || 0,
        rec.identitas.layananInternet || '-',
        rec.identitas.layananInternet === 'Ada' ? rec.identitas.jenisKoneksi || '-' : '-',
        rec.identitas.layananInternet === 'Ada' ? rec.identitas.internetProvider || '-' : '-',
        rec.identitas.layananInternet === 'Ada' ? rec.identitas.bandwidthInternet || '-' : '-',
        rec.identitas.partisipasiBosp || '-',
        rec.identitas.alamatLengkap || '-',
        rec.identitas.koordinat || '-',
        stats.rekapSiswa.totalSiswa,
        stats.totalRuang,
        stats.ruangRusakTotal,
        rec.updatedAt ? new Date(rec.updatedAt).toLocaleString('id-ID') : '-',
      ]);
    }
    for (const m of filteredBelumSekolahTab) {
      rows.push([
        no++,
        m.npsn,
        m.namaSekolah,
        m.jenjang,
        m.statusSekolah,
        '-',
        m.kabupatenKota,
        'Belum Mengirim',
        '-',
        '-',
        '-',
        '-',
        '-',
        '-',
        0,
        '-',
        '-',
        '-',
        '-',
        '-',
        '-',
        '-',
        0,
        0,
        0,
        '-',
      ]);
    }
    if (format === 'xlsx') {
      exportRowsToExcel(
        `Status_Pengiriman_Sekolah_${jenjangTag}_${kabTag}_${dateTag}.xlsx`,
        'Status_Pengiriman',
        headers,
        rows
      );
    } else {
      exportRowsToCsv(
        `Status_Pengiriman_Sekolah_${jenjangTag}_${kabTag}_${dateTag}.csv`,
        headers,
        rows
      );
    }
  };

  const handleExportRekapSekolah = (format: 'xlsx' | 'csv') => {
    if (!canViewAdminData) return;
    const sel = selectedIds.rekapSekolah || new Set<string>();
    const target =
      exportMode === 'selected'
        ? filteredSchoolsTab.filter(({ rec }) => sel.has(rec.npsn))
        : filteredSchoolsTab;

    if (target.length === 0) {
      setBannerMsg(
        exportMode === 'selected'
          ? 'Belum ada sekolah yang dicentang pada tab Rekap per Sekolah untuk diekspor.'
          : 'Belum ada data rekap sekolah yang dapat diekspor.'
      );
      return;
    }
    const dateTag = new Date().toISOString().slice(0, 10);
    const jenjangTag = detailJenjang === 'Semua' ? 'Semua' : detailJenjang;
    const scopeTag =
      exportMode === 'selected'
        ? target.length === 1
          ? `NPSN_${target[0].rec.npsn}`
          : `Terpilih_${target.length}_Sekolah`
        : `${jenjangTag}_Sultra`;

    const headers = [
      'No',
      'NPSN',
      'Nama Sekolah',
      'Satuan Pendidikan',
      'Status',
      'Kabupaten / Kota',
      'Kepala Sekolah',
      'Total Siswa',
      'Siswa L',
      'Siswa P',
      'Mampu (Non PIP/KIP)',
      'Mampu Penerima PIP',
      'Mampu Penerima KIP',
      'Total Keluarga Mampu',
      'Kurang Mampu Penerima PIP',
      'Kurang Mampu Penerima KIP',
      'Kurang Mampu Belum KIP/PIP',
      'Total Kurang Mampu',
      'Total Ruang',
      'Ruang Baik',
      'Rusak Ringan',
      'Rusak Sedang',
      'Rusak Berat',
      'Total Ruang Rusak',
      'Usulan Kurang',
    ];
    const rows = target.map(({ rec, stats }, idx) => {
      const sMampu = Math.max(0, Number(stats.rekapSiswa.siswaMampu) || 0);
      const mPip = Math.min(sMampu, Math.max(0, Number(stats.rekapSiswa.mampuPip) || 0));
      const mKip = Math.min(
        Math.max(0, sMampu - mPip),
        Math.max(0, Number(stats.rekapSiswa.mampuKip) || 0)
      );
      const mBantuan = Math.min(
        sMampu,
        Math.max(mPip + mKip, Number(stats.rekapSiswa.mampuBantuan) || 0)
      );
      const mTidak = Math.max(0, sMampu - mBantuan);
      return [
        idx + 1,
        rec.npsn,
        rec.identitas.namaSekolah,
        rec.identitas.jenjang,
        rec.identitas.statusSekolah,
        rec.identitas.kabupatenKota,
        rec.identitas.namaKepalaSekolah || '-',
        stats.rekapSiswa.totalSiswa,
        stats.rekapSiswa.siswaL,
        stats.rekapSiswa.siswaP,
        mTidak,
        mPip,
        mKip,
        sMampu,
        stats.rekapSiswa.kurangMampuPip,
        stats.rekapSiswa.kurangMampuKip,
        stats.rekapSiswa.kurangMampuBelum,
        stats.rekapSiswa.totalKurangMampu,
        stats.totalRuang,
        stats.ruangBaik,
        stats.ruangRusakRingan,
        stats.ruangRusakSedang,
        stats.ruangRusakBerat,
        stats.ruangRusakTotal,
        stats.totalUsulanKurang,
      ];
    });
    if (format === 'xlsx') {
      exportRowsToExcel(
        `Rekap_Per_Sekolah_${scopeTag}_${dateTag}.xlsx`,
        'Rekap_Per_Sekolah',
        headers,
        rows
      );
    } else {
      exportRowsToCsv(`Rekap_Per_Sekolah_${scopeTag}_${dateTag}.csv`, headers, rows);
    }
  };

  // ===========================================================================
  // EXPORT HANDLERS PER TAB
  // ===========================================================================
  const handleExportTab = (
    tabKey: 'gedung' | 'peralatan' | 'usulan' | 'ekskul',
    format: 'xlsx' | 'csv'
  ) => {
    if (!canViewAdminData) return;
    const sel = selectedIds[tabKey] || new Set<string>();
    const pick = <T extends { rowId: string }>(arr: T[]) =>
      exportMode === 'selected' ? arr.filter((x) => sel.has(x.rowId)) : arr;

    const dateTag = new Date().toISOString().slice(0, 10);
    if (tabKey === 'gedung') {
      const target = pick(flatGedung);
      if (target.length === 0) {
        setBannerMsg('Belum ada baris Gedung & Ruang yang dipilih untuk diekspor.');
        return;
      }
      const headers = [
        'NPSN',
        'Nama Sekolah',
        'Satuan Pendidikan',
        'Kabupaten / Kota',
        'Jenis Gedung / Ruang',
        'Baik',
        'Rusak Ringan',
        'Rusak Sedang',
        'Rusak Berat',
        'Total',
        'Keterangan',
        'Link Drive Foto',
      ];
      const rows = target.map((x) => [
        x.rec.npsn,
        x.rec.identitas.namaSekolah,
        x.rec.identitas.jenjang,
        x.rec.identitas.kabupatenKota,
        x.jenisRuang,
        x.baik,
        x.rusakRingan,
        x.rusakSedang,
        x.rusakBerat,
        x.total,
        x.keterangan,
        x.linkFotoGdrive || '',
      ]);
      if (format === 'xlsx') {
        exportRowsToExcel(`Gedung_Ruang_Sultra_${dateTag}.xlsx`, 'Gedung_Ruang', headers, rows);
      } else {
        exportRowsToCsv(`Gedung_Ruang_Sultra_${dateTag}.csv`, headers, rows);
      }
    } else if (tabKey === 'peralatan') {
      const target = pick(flatPeralatan);
      if (target.length === 0) {
        setBannerMsg('Belum ada baris Peralatan yang dipilih untuk diekspor.');
        return;
      }
      const headers = [
        'NPSN',
        'Nama Sekolah',
        'Satuan Pendidikan',
        'Kabupaten / Kota',
        'Sumber Tabel',
        'Ruang Induk / RPS',
        'Kelompok / Keahlian',
        'Nama Peralatan',
        'Baik',
        'Rusak Sedang',
        'Rusak Berat',
        'Jumlah',
        'Keterangan',
      ];
      const rows = target.map((x) => [
        x.rec.npsn,
        x.rec.identitas.namaSekolah,
        x.rec.identitas.jenjang,
        x.rec.identitas.kabupatenKota,
        x.sumberTabel,
        x.ruangInduk,
        x.kelompokKeahlian,
        x.namaPeralatan,
        x.baik,
        x.rusakSedang,
        x.rusakBerat,
        x.jumlah,
        x.keterangan,
      ]);
      if (format === 'xlsx') {
        exportRowsToExcel(`Peralatan_Sultra_${dateTag}.xlsx`, 'Peralatan', headers, rows);
      } else {
        exportRowsToCsv(`Peralatan_Sultra_${dateTag}.csv`, headers, rows);
      }
    } else if (tabKey === 'usulan') {
      const target = pick(flatUsulan);
      if (target.length === 0) {
        setBannerMsg('Belum ada baris Usulan Kebutuhan yang dipilih untuk diekspor.');
        return;
      }
      const headers = [
        'NPSN',
        'Nama Sekolah',
        'Satuan Pendidikan',
        'Kabupaten / Kota',
        'Kelompok',
        'Ruang Penggunaan',
        'Nama Barang',
        'Spesifikasi',
        'Dibutuhkan',
        'Tersedia',
        'Kekurangan',
        'Prioritas',
        'Alasan',
      ];
      const rows = target.map((x) => [
        x.rec.npsn,
        x.rec.identitas.namaSekolah,
        x.rec.identitas.jenjang,
        x.rec.identitas.kabupatenKota,
        x.kelompok,
        x.ruangPenggunaan,
        x.namaBarang,
        x.spesifikasi,
        x.butuh,
        x.tersedia,
        x.kekurangan,
        x.prioritas,
        x.alasan,
      ]);
      if (format === 'xlsx') {
        exportRowsToExcel(`Usulan_Kebutuhan_Sultra_${dateTag}.xlsx`, 'Usulan', headers, rows);
      } else {
        exportRowsToCsv(`Usulan_Kebutuhan_Sultra_${dateTag}.csv`, headers, rows);
      }
    } else {
      const target = pick(flatEkskul);
      if (target.length === 0) {
        setBannerMsg('Belum ada baris Ekstrakurikuler yang dipilih untuk diekspor.');
        return;
      }
      const headers = [
        'NPSN',
        'Nama Sekolah',
        'Satuan Pendidikan',
        'Kabupaten / Kota',
        'Kegiatan Ekskul',
        'Sarpras Tersedia',
        'Jml Ada',
        'Kondisi',
        'Kebutuhan Belum Terpenuhi',
        'Jml Butuh',
        'Tindak Lanjut',
      ];
      const rows = target.map((x) => [
        x.rec.npsn,
        x.rec.identitas.namaSekolah,
        x.rec.identitas.jenjang,
        x.rec.identitas.kabupatenKota,
        x.namaEkskul,
        x.sarprasTersedia,
        x.jumlahAda,
        x.kondisi,
        x.kebutuhanBelumTerpenuhi,
        x.jumlahButuh,
        x.tindakLanjut,
      ]);
      if (format === 'xlsx') {
        exportRowsToExcel(`Ekstrakurikuler_Sultra_${dateTag}.xlsx`, 'Ekskul', headers, rows);
      } else {
        exportRowsToCsv(`Ekstrakurikuler_Sultra_${dateTag}.csv`, headers, rows);
      }
    }
  };

  const handleExportTracking = (format: 'xlsx' | 'csv') => {
    if (!canViewAdminData) return;
    const sel = selectedIds.tracking || new Set<string>();
    const target =
      exportMode === 'selected' ? trackingRows.filter((x) => sel.has(x.id)) : trackingRows;
    if (target.length === 0) {
      setBannerMsg(
        exportMode === 'selected'
          ? 'Belum ada baris Rusak & Kebutuhan yang dicentang untuk diekspor.'
          : 'Belum ada data Rusak & Kebutuhan yang dapat diekspor.'
      );
      return;
    }
    const dateTag = new Date().toISOString().slice(0, 10);
    const scopeTag =
      exportMode === 'selected' ? `Terpilih_${target.length}_Item` : 'Sultra';
    const headers = [
      'NPSN',
      'Nama Sekolah',
      'Satuan Pendidikan',
      'Kabupaten / Kota',
      'Kategori',
      'Nama Item',
      'Rincian',
      'Total Rusak',
      'Total Dibutuhkan',
    ];
    const rows = target.map((x) => [
      x.rec.npsn,
      x.rec.identitas.namaSekolah,
      x.rec.identitas.jenjang,
      x.rec.identitas.kabupatenKota,
      x.kategori,
      x.namaItem,
      x.rincian,
      x.jumlahRusak,
      x.jumlahButuh,
    ]);
    if (format === 'xlsx') {
      exportRowsToExcel(
        `Tracking_Rusak_Kebutuhan_${scopeTag}_${dateTag}.xlsx`,
        'Rusak_Kebutuhan',
        headers,
        rows
      );
    } else {
      exportRowsToCsv(`Tracking_Rusak_Kebutuhan_${scopeTag}_${dateTag}.csv`, headers, rows);
    }
  };

  // ===========================================================================
  // ADMIN LOGIN (SANDI ADMIN / PRESENTASI / GOOGLE), MIGRASI & SINKRON REKAP
  // ===========================================================================
  const handleAdminGoogleSignIn = async () => {
    setPinError(null);
    setGoogleAuthBusy(true);
    try {
      const signedUser = await onSignInGoogle();
      if (isVerifiedAdminGoogleUser(signedUser)) {
        setPinModalOpen(false);
        setBannerMsg(
          `Terhubung ke database cloud sebagai ${signedUser?.email || signedUser?.displayName}. Mode Admin Penuh Aktif.`
        );
      } else if (signedUser?.email) {
        setPinError(
          `Akun Google ${signedUser.email} bukan akun Admin Dinas. Silakan pilih akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}).`
        );
        setBannerMsg(
          `Akun Google ${signedUser.email} bukan akun Admin Dinas. Gunakan Sandi Admin / Presentasi atau pilih akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}).`
        );
      }
    } catch (err) {
      setPinError(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google. Silakan coba lagi.'
      );
    } finally {
      setGoogleAuthBusy(false);
    }
  };

  const handleAdminPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    if (!pinInput.trim()) {
      setPinError('Masukkan Sandi Admin Penuh atau Sandi Presentasi terlebih dahulu.');
      return;
    }
    setPinBusy(true);
    try {
      const res = await loginWithAdminPassword(pinInput, 'auto');
      if (res.ok && res.role) {
        onAdminPasswordSessionChange(res.role);
        setPinModalOpen(false);
        setPinInput('');
        setPinError(null);
        setBannerMsg(
          res.role === 'admin'
            ? 'Mode Admin Penuh Aktif (tanpa akun Google). Semua menu pengelolaan, operator online, dan export terbuka — sesi otomatis keluar saat tab ditutup.'
            : 'Mode Presentasi (Baca Saja) Aktif. Anda dapat mempresentasikan seluruh rekap, data siswa, operator online, dan export Excel secara aman tanpa tombol ubah/hapus.'
        );
      } else {
        if (res.code === 'ADMIN_PASSWORD_NOT_CONFIGURED') {
          const fresh = await fetchAdminAuthStatus().catch(() => null);
          if (fresh) setAdminAuthStatus(fresh);
        }
        setPinError(res.error || 'Sandi Admin / Presentasi tidak sesuai.');
      }
    } finally {
      setPinBusy(false);
    }
  };

  const handleInitialAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const cleanAdmin = setupAdminPass.trim();
    const cleanPres = setupPresentationPass.trim();
    if (cleanAdmin.length < 6) {
      setPinError('Sandi Admin Penuh minimal 6 karakter.');
      return;
    }
    if (cleanAdmin !== setupAdminConfirm.trim()) {
      setPinError('Konfirmasi Sandi Admin Penuh tidak cocok.');
      return;
    }
    if (cleanPres && cleanPres.length < 6) {
      setPinError('Sandi Presentasi minimal 6 karakter (atau kosongkan jika belum diperlukan).');
      return;
    }
    if (cleanPres && cleanPres === cleanAdmin) {
      setPinError('Sandi Presentasi harus berbeda dengan Sandi Admin Penuh.');
      return;
    }

    setPinBusy(true);
    try {
      const res = await setupInitialAdminCredentials({
        adminPassword: cleanAdmin,
        presentationPassword: cleanPres || undefined,
      });
      if (res.ok) {
        onAdminPasswordSessionChange('admin');
        setSetupAdminPass('');
        setSetupAdminConfirm('');
        setSetupPresentationPass('');
        setPinModalOpen(false);
        setBannerMsg(
          res.presentationConfigured
            ? 'Sandi Admin Penuh & Sandi Presentasi berhasil disimpan aman di server. Mode Admin Penuh kini aktif.'
            : 'Sandi Admin Penuh berhasil disimpan aman di server. Anda dapat menambahkan Sandi Presentasi kapan saja lewat menu Daftar Akun & Sandi.'
        );
      } else {
        setPinError(res.error || 'Gagal menyimpan pengaturan sandi awal.');
      }
    } finally {
      setPinBusy(false);
    }
  };

  const handleMigrateLocalToCloud = async () => {
    setMigratingLocal(true);
    try {
      if (!hasFullServerAdminAuth) {
        const signed = await onSignInGoogle();
        if (!isVerifiedAdminGoogleUser(signed)) {
          setBannerMsg(
            `Silakan masuk dengan Sandi Admin Penuh atau akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) untuk memigrasi data ke database cloud.`
          );
          return;
        }
      }
      setGlobalLoading(true, 'Memigrasi data lokal ke database cloud...');
      const res = await migrateLocalDataToCloud((msg) => setGlobalLoading(true, msg));
      setLocalMigration(getLocalMigrationSummary());
      await onRefresh();
      onMasterSchoolsUpdated();
      setBannerMsg(
        `Migrasi selesai! ${formatNumber(res.schoolsMigrated)} sekolah${
          res.masterMigrated > 0
            ? ` dan ${formatNumber(res.masterMigrated)} referensi satuan pendidikan`
            : ''
        } kini tersimpan permanen di database cloud.`
      );
    } catch (err) {
      setBannerMsg(
        err instanceof Error ? err.message : 'Gagal memigrasi data lokal ke database cloud.'
      );
    } finally {
      setMigratingLocal(false);
      setGlobalLoading(false);
    }
  };

  const handleSyncRecapStudents = async () => {
    try {
      if (!hasFullServerAdminAuth) {
        const signed = await onSignInGoogle();
        if (!isVerifiedAdminGoogleUser(signed)) {
          setBannerMsg(
            `Silakan masuk dengan Sandi Admin Penuh atau akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) untuk menyinkronkan rekap siswa.`
          );
          return;
        }
      }
      setGlobalLoading(true, 'Menyinkronkan rekap siswa seluruh sekolah...');
      const res = await syncAllStudentRecaps();
      await onRefresh();
      setBannerMsg(
        `Sinkronisasi rekap siswa selesai: ${formatNumber(res.syncedSchools)} sekolah (${formatNumber(res.totalSiswa)} total siswa).`
      );
    } catch (err) {
      setBannerMsg(
        err instanceof Error ? err.message : 'Gagal menyinkronkan rekap siswa di database cloud.'
      );
    } finally {
      setGlobalLoading(false);
    }
  };

  const openMaintenanceModal = () => {
    setMaintDraftEnabled(maintenance.enabled);
    setMaintDraftTitle(maintenance.title || DEFAULT_MAINTENANCE_CONFIG.title);
    setMaintDraftMessage(maintenance.message || DEFAULT_MAINTENANCE_CONFIG.message);
    setMaintDraftEstimate(maintenance.estimatedUntil || '');
    setMaintError(null);
    setMaintenanceModalOpen(true);
  };

  const handleSaveMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    setMaintError(null);
    setMaintSaving(true);
    try {
      if (!hasFullServerAdminAuth) {
        const signed = await onSignInGoogle();
        if (!isVerifiedAdminGoogleUser(signed)) {
          setMaintError(
            `Silakan masuk dengan Sandi Admin Penuh atau akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) untuk menyimpan pengaturan Mode Maintenance.`
          );
          return;
        }
      }
      const res = await saveMaintenanceConfig({
        enabled: maintDraftEnabled,
        title: maintDraftTitle,
        message: maintDraftMessage,
        estimatedUntil: maintDraftEstimate,
      });
      if (!res.ok) {
        setMaintError(res.error || 'Gagal menyimpan pengaturan Mode Maintenance.');
        return;
      }
      if (res.config) {
        onMaintenanceUpdated?.(res.config);
      }
      setMaintenanceModalOpen(false);
      setBannerMsg(
        maintDraftEnabled
          ? 'Mode Maintenance DIAKTIFKAN. Operator sekolah kini tidak dapat login atau menginput data sampai Anda menonaktifkannya.'
          : 'Mode Maintenance DINONAKTIFKAN. Operator sekolah kini dapat kembali login dan menginput data seperti biasa.'
      );
    } catch (err) {
      setMaintError(
        err instanceof Error
          ? err.message
          : 'Terjadi kendala saat menyimpan pengaturan Mode Maintenance.'
      );
    } finally {
      setMaintSaving(false);
    }
  };

  const openDataPullModal = () => {
    setDataPullDraftEnabled(dataPullMode.enabled);
    setDataPullDraftTitle(dataPullMode.title || DEFAULT_DATA_PULL_MODE_CONFIG.title);
    setDataPullDraftMessage(dataPullMode.message || DEFAULT_DATA_PULL_MODE_CONFIG.message);
    setDataPullDraftEstimate(dataPullMode.estimatedUntil || '');
    setDataPullError(null);
    setDataPullModalOpen(true);
  };

  const handleSaveDataPullMode = async (e: React.FormEvent) => {
    e.preventDefault();
    setDataPullError(null);
    setDataPullSaving(true);
    try {
      if (!hasFullServerAdminAuth) {
        const signed = await onSignInGoogle();
        if (!isVerifiedAdminGoogleUser(signed)) {
          setDataPullError(
            `Silakan masuk dengan Sandi Admin Penuh atau akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) untuk menyimpan pengaturan Mode Penarikan Data.`
          );
          return;
        }
      }
      const res = await saveDataPullModeConfig({
        enabled: dataPullDraftEnabled,
        title: dataPullDraftTitle,
        message: dataPullDraftMessage,
        estimatedUntil: dataPullDraftEstimate,
      });
      if (!res.ok) {
        setDataPullError(res.error || 'Gagal menyimpan pengaturan Mode Penarikan Data.');
        return;
      }
      if (res.config) {
        onDataPullModeUpdated?.(res.config);
      }
      setDataPullModalOpen(false);
      setBannerMsg(
        dataPullDraftEnabled
          ? 'Mode Penarikan Data DIAKTIFKAN. Operator sekolah tidak dapat lagi mengisi atau mengubah data hingga Anda menonaktifkannya.'
          : 'Mode Penarikan Data DINONAKTIFKAN. Operator sekolah kini dapat kembali mengisi dan memperbarui data.'
      );
    } catch (err) {
      setDataPullError(
        err instanceof Error
          ? err.message
          : 'Terjadi kendala saat menyimpan pengaturan Mode Penarikan Data.'
      );
    } finally {
      setDataPullSaving(false);
    }
  };

  const activeAnnouncementCount = getActiveAnnouncementItems(announcement).length;

  const openAnnouncementModal = () => {
    const normalized = normalizeAnnouncementConfig(announcement);
    setAnnDraftEnabled(normalized.enabled);
    setAnnDraftItems(
      normalized.items.length > 0
        ? normalized.items.map((it) => ({ ...it }))
        : [
            {
              id: `ann_${Date.now()}`,
              enabled: true,
              label: 'Pengumuman',
              message: '',
            },
          ]
    );
    setAnnError(null);
    setAnnouncementModalOpen(true);
  };

  const handleAddAnnouncementRow = () => {
    if (annDraftItems.length >= 15) return;
    setAnnDraftItems((prev) => [
      ...prev,
      {
        id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        enabled: true,
        label: 'Info Penting',
        message: '',
      },
    ]);
  };

  const handleUpdateAnnouncementRow = (
    id: string,
    patch: Partial<Pick<AnnouncementItem, 'enabled' | 'label' | 'message'>>
  ) => {
    setAnnDraftItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleRemoveAnnouncementRow = (id: string) => {
    setAnnDraftItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnnError(null);
    setAnnSaving(true);
    try {
      if (!hasFullServerAdminAuth) {
        const signed = await onSignInGoogle();
        if (!isVerifiedAdminGoogleUser(signed)) {
          setAnnError(
            `Silakan masuk dengan Sandi Admin Penuh atau akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) untuk menyimpan pengumuman running text.`
          );
          return;
        }
      }
      const res = await saveAnnouncementConfig({
        enabled: annDraftEnabled,
        items: annDraftItems,
      });
      if (!res.ok) {
        setAnnError(res.error || 'Gagal menyimpan pengumuman running text.');
        return;
      }
      if (res.config) {
        onAnnouncementUpdated(res.config);
      }
      const savedActiveCount = res.config ? getActiveAnnouncementItems(res.config).length : 0;
      setAnnouncementModalOpen(false);
      setBannerMsg(
        savedActiveCount > 0
          ? `Pengumuman Running Text AKTIF (${savedActiveCount} baris aktif) dan langsung tampil di halaman Login & Form Operator.`
          : 'Pengumuman Running Text saat ini Nonaktif (tidak ada baris aktif yang ditampilkan di halaman Operator).'
      );
    } catch (err) {
      setAnnError(
        err instanceof Error
          ? err.message
          : 'Terjadi kendala saat menyimpan pengumuman running text.'
      );
    } finally {
      setAnnSaving(false);
    }
  };

  const openDetailModal = (rec: PortalSchoolRecord, initialTab: SchoolDetailSubTab = 'identitas') => {
    setDetailInitialTab(initialTab);
    setDetailSchoolNpsn(rec.npsn);
  };

  // (masterCountByJenjang telah dihitung lebih awal di atas provByJenjang)

  const activeKabModalData = useMemo(() => {
    if (!selectedKabModal) return null;
    const found = kabRows.find((r) => r.kabupatenKota === selectedKabModal);
    if (found) return found;
    return {
      kabupatenKota: selectedKabModal,
      patokan: masterSchools.filter((m) => m.kabupatenKota === selectedKabModal).length,
      schools: schools.filter((s) => s.identitas.kabupatenKota === selectedKabModal),
    };
  }, [selectedKabModal, kabRows, schools, masterSchools]);

  const detailTabsList: { id: DetailTabId; label: string; adminOnly?: boolean }[] = [
    {
      id: 'sekolah',
      label: `Daftar Sekolah (${formatNumber(schools.length)} Sudah · ${formatNumber(unreportedMasterSchools.length)} Belum)`,
    },
    { id: 'rekapSekolah', label: 'Rekap per Sekolah' },
    { id: 'gedung', label: 'Gedung & Ruang' },
    { id: 'peralatan', label: 'Peralatan' },
    { id: 'usulan', label: 'Usulan Kebutuhan' },
    { id: 'ekskul', label: 'Ekstrakurikuler' },
    { id: 'tracking', label: 'Rusak & Kebutuhan' },
    { id: 'siswaKm', label: 'Siswa Kurang Mampu & Bantuan', adminOnly: true },
  ];

  const renderExportToolbar = (tabKey: 'gedung' | 'peralatan' | 'usulan' | 'ekskul', totalRows: number) => {
    if (!canViewAdminData) return null;
    const selectedCount = (selectedIds[tabKey] || new Set()).size;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-600 font-mono tabular-nums">
          Terpilih: <strong className="text-[#1F4E78]">{formatNumber(selectedCount)}</strong> /{' '}
          {formatNumber(totalRows)}
        </span>
        <select
          value={exportMode}
          onChange={(e) => setExportMode(e.target.value as 'all' | 'selected')}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
        >
          <option value="all">Semua Data (Sesuai Filter)</option>
          <option value="selected">Hanya Data Dicentang ({formatNumber(selectedCount)})</option>
        </select>
        <button
          type="button"
          onClick={() => handleExportTab(tabKey, 'xlsx')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#173B5B] rounded-lg transition-colors whitespace-nowrap"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Export Excel (.xlsx)
        </button>
        <button
          type="button"
          onClick={() => handleExportTab(tabKey, 'csv')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1F4E78] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          CSV
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Banner Status Mode Maintenance Real-Time */}
      {maintenance.enabled && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isAdmin
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-300 flex items-center justify-center shrink-0 mt-0.5">
              <Wrench className="w-4 h-4 text-amber-800" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-sm text-amber-950">
                  {isAdmin
                    ? 'Mode Maintenance Sedang AKTIF (Input Operator Ditutup)'
                    : maintenance.title}
                </p>
                {maintenance.estimatedUntil && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900 bg-white/80 border border-amber-200 px-2 py-0.5 rounded-md">
                    <Clock className="w-3 h-3" />
                    {maintenance.estimatedUntil}
                  </span>
                )}
              </div>
              <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                {isAdmin
                  ? 'Operator sekolah tidak dapat masuk maupun mengubah data di database. Akun Admin Dinas tetap memiliki akses penuh untuk mengedit data dan sinkronisasi.'
                  : maintenance.message}
              </p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={openMaintenanceModal}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Wrench className="w-3.5 h-3.5" />
              Atur / Nonaktifkan
            </button>
          )}
        </div>
      )}

      {/* Banner Mode Penarikan Data Aktif */}
      {dataPullMode.enabled && (
        <div className="p-4 rounded-xl border bg-indigo-50 border-indigo-300 text-indigo-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/15 border border-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
              <Database className="w-4 h-4 text-indigo-800" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-sm text-indigo-950">
                  {isAdmin
                    ? 'Mode Penarikan Data Sedang AKTIF (Pengisian Operator Ditutup)'
                    : dataPullMode.title}
                </p>
                {dataPullMode.estimatedUntil && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-900 bg-white/80 border border-indigo-200 px-2 py-0.5 rounded-md">
                    <Clock className="w-3 h-3" />
                    {dataPullMode.estimatedUntil}
                  </span>
                )}
              </div>
              <p className="text-xs text-indigo-900 mt-1 leading-relaxed">
                {isAdmin
                  ? 'Operator sekolah saat ini tidak dapat mengisi atau mengubah data sehingga data aman ditarik dan direkap. Akun Admin Dinas tetap memiliki akses penuh.'
                  : dataPullMode.message}
              </p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={openDataPullModal}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5" />
              Atur / Nonaktifkan
            </button>
          )}
        </div>
      )}

      {/* A. HEADER & MODE ADMIN */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
        {/* Baris 1: Judul Utama + Aksi Cepat */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-semibold text-[#1F4E78]">
                Dinas Pendidikan dan Kebudayaan Provinsi Sulawesi Tenggara
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-semibold ${
                  isAdmin
                    ? 'text-emerald-700'
                    : isPresentationMode
                      ? 'text-amber-700'
                      : 'text-slate-600'
                }`}
              >
                {isAdmin
                  ? 'Mode Admin Aktif'
                  : isPresentationMode
                    ? 'Mode Presentasi (Baca Saja)'
                    : 'Mode Publik'}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 tracking-tight">
              Dashboard Rekapitulasi Pendidikan (SMA • SMK • SLB)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!canViewAdminData ? (
              <>
                <button
                  type="button"
                  onClick={onOpenChat}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1F4E78] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Chat Admin
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPinError(null);
                    setPinModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1F4E78] bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Login Admin / Presentasi
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onLogoutAdmin();
                  setSheetsModalOpen(false);
                  setDbExportModalOpen(false);
                  setPatokanModalOpen(false);
                  setAdminPasswordModalOpen(false);
                  setMaintenanceModalOpen(false);
                  setOnlineModalOpen(false);
                  if (activeDetailTab === 'siswaKm') setActiveDetailTab('sekolah');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                {isPresentationMode ? 'Keluar Presentasi' : 'Keluar Admin'}
              </button>
            )}

            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Data
            </button>

            {!isPresentationMode &&
              (isOperatorInputLocked ? (
                <button
                  type="button"
                  disabled
                  title={operatorLockTitle}
                  className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl cursor-not-allowed whitespace-nowrap border ${
                    dataPullMode.enabled
                      ? 'text-indigo-900 bg-indigo-100 border-indigo-300'
                      : 'text-amber-900 bg-amber-100 border-amber-300'
                  }`}
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  {dataPullMode.enabled
                    ? 'Input Ditutup (Penarikan Data)'
                    : 'Input Ditutup (Maintenance)'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenForm()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-xl shadow-xs transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  Input Data Sekolah
                </button>
              ))}
          </div>
        </div>

        {/* Baris 2A (Mode Presentasi / Pimpinan): Toolbar Baca Saja yang Bersih & Aman */}
        {isPresentationMode && (
          <div className="pt-3.5 border-t border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-amber-950">
              <Eye className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold">Mode Presentasi (Baca Saja)</span> — Seluruh rekap,
                daftar siswa kurang mampu, operator online, dan export Excel terbuka. Tombol ubah /
                hapus dinonaktifkan dan sesi otomatis keluar saat tab browser ditutup.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDbExportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export Database Excel
              </button>
              <button
                type="button"
                onClick={() => setOnlineModalOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                  onlineStats.total > 0
                    ? 'text-emerald-900 bg-emerald-50 border-emerald-300 hover:bg-emerald-100'
                    : 'text-[#1F4E78] bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    onlineStats.total > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-400'
                  }`}
                />
                <Activity className="w-3.5 h-3.5" />
                Operator Online ({formatNumber(onlineStats.total)})
              </button>
            </div>
          </div>
        )}

        {/* Baris 2B (Khusus Admin Penuh): Toolbar Pengelolaan yang Rapi */}
        {isAdmin && (
          <div className="pt-3.5 border-t border-slate-100 flex flex-col gap-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Menu Pengelolaan Admin Dinas
            </div>
            <div className="flex flex-wrap items-center gap-2">

              <button
                type="button"
                onClick={() => setDbExportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export Database Excel
              </button>

              <button
                type="button"
                onClick={() => setSheetsModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Sinkron Google Sheets
              </button>

              <button
                type="button"
                onClick={() => {
                  setPatokanInitialTab('manual');
                  setPatokanModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg shadow-xs transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Buat Sekolah Baru
              </button>

              <button
                type="button"
                onClick={() => {
                  setPatokanInitialTab('list');
                  setPatokanModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1F4E78] bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                Database Satuan Pendidikan ({formatNumber(masterSchools.length)})
              </button>

              <button
                type="button"
                onClick={() => void handleSyncRecapStudents()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1F4E78] bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                Sinkron Rekap Siswa
              </button>

              <button
                type="button"
                onClick={() => setAdminPasswordModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5" />
                Daftar Akun &amp; Sandi Operator
              </button>

              <button
                type="button"
                onClick={onOpenBroadcast}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs transition-colors whitespace-nowrap"
              >
                <Megaphone className="w-3.5 h-3.5" />
                Broadcast Operator
              </button>

              <button
                type="button"
                onClick={onOpenChat}
                className="relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1F4E78] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Inbox Chat Admin
                {adminChatUnreadCount > 0 && (
                  <>
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono tabular-nums">
                      {adminChatUnreadCount > 99 ? '99+' : adminChatUnreadCount}
                    </span>
                    <span
                      className="absolute -top-1 -right-1 flex h-3 w-3"
                      title={`${adminChatUnreadCount} pesan belum dibaca`}
                    >
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600 ring-2 ring-white" />
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setOnlineModalOpen(true);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                  onlineStats.total > 0
                    ? 'text-emerald-900 bg-emerald-50 border-emerald-300 hover:bg-emerald-100'
                    : 'text-[#1F4E78] bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    onlineStats.total > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-400'
                  }`}
                />
                <Activity className="w-3.5 h-3.5" />
                Operator Online ({formatNumber(onlineStats.total)})
              </button>

              <button
                type="button"
                onClick={openAnnouncementModal}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                  activeAnnouncementCount > 0
                    ? 'text-amber-950 bg-amber-100 border-amber-300 hover:bg-amber-200/80 shadow-xs'
                    : 'text-slate-700 bg-slate-50 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <Megaphone className="w-3.5 h-3.5" />
                {activeAnnouncementCount > 0
                  ? `Pengumuman: AKTIF (${activeAnnouncementCount})`
                  : 'Pengumuman: Nonaktif'}
              </button>

              <button
                type="button"
                onClick={openDataPullModal}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                  dataPullMode.enabled
                    ? 'text-white bg-indigo-700 border-indigo-800 hover:bg-indigo-800 shadow-xs'
                    : 'text-indigo-900 bg-indigo-50 border-indigo-200 hover:bg-indigo-100'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                {dataPullMode.enabled
                  ? 'Mode Penarikan Data: AKTIF'
                  : 'Mode Penarikan Data: Nonaktif'}
              </button>

              <button
                type="button"
                onClick={openMaintenanceModal}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                  maintenance.enabled
                    ? 'text-white bg-amber-700 border-amber-800 hover:bg-amber-800 shadow-xs'
                    : 'text-slate-700 bg-slate-50 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                {maintenance.enabled ? 'Mode Maintenance: AKTIF' : 'Mode Maintenance: Nonaktif'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Panel Pantau Operator Online & Sedang Menginput (Admin & Mode Presentasi — Tanpa Wajib Google) */}
      {canViewAdminData && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    onlineStats.total > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-400'
                  }`}
                />
                <h3 className="text-sm font-bold text-[#1F4E78] truncate">
                  Pantau Operator Online &amp; Menginput
                </h3>
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                  Live
                </span>
              </div>

              {onlineLastCheckedMs !== null && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0D6EFD]" />
                    <strong className="font-mono tabular-nums text-[#0D6EFD]">
                      {formatNumber(onlineStats.inputting)}
                    </strong>{' '}
                    Sedang Menginput
                  </span>
                  <span className="text-slate-300">&bull;</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <strong className="font-mono tabular-nums text-emerald-700">
                      {formatNumber(onlineStats.onlineOnly)}
                    </strong>{' '}
                    Online Dashboard
                  </span>
                  <span className="text-slate-300 hidden sm:inline">&bull;</span>
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                    Update{' '}
                    {new Date(onlineLastCheckedMs).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setOnlineModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] rounded-lg transition-colors whitespace-nowrap"
              >
                <Activity className="w-3.5 h-3.5" />
                Lihat Daftar ({formatNumber(onlineStats.total)})
              </button>
              <button
                type="button"
                disabled={loadingOnlineOperators}
                onClick={() => void onRefreshOnlineOperators()}
                title="Segarkan sekarang"
                className="inline-flex items-center justify-center p-1.5 text-[#1F4E78] bg-slate-50 border border-slate-200 hover:bg-slate-100 disabled:opacity-60 rounded-lg transition-colors"
                aria-label="Segarkan daftar operator online"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingOnlineOperators ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3.5 bg-slate-50/40">
            {onlineErrorMsg ? (
              <p className="text-xs text-red-700">{onlineErrorMsg}</p>
            ) : onlineLastCheckedMs === null ? (
              <p className="text-xs text-slate-500">
                Memuat status kehadiran operator sekolah secara real-time...
              </p>
            ) : onlineOperators.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada operator sekolah yang sedang online saat ini. Daftar ini diperbarui
                otomatis secara real-time tanpa perlu refresh.
              </p>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {onlineOperators.slice(0, 6).map((op) => {
                    const isInputting = op.activity === 'inputting';
                    return (
                      <div
                        key={op.npsn}
                        className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-white border border-slate-200 border-l-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 transition-colors ${
                          isInputting ? 'border-l-[#0D6EFD]' : 'border-l-emerald-500'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setOnlineModalOpen(true)}
                          className="min-w-0 flex-1 text-left group"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isInputting ? 'bg-[#0D6EFD]' : 'bg-emerald-500'
                              }`}
                            />
                            <span className="text-xs font-bold text-slate-900 truncate group-hover:text-[#1F4E78] transition-colors">
                              {op.namaSekolah || op.npsn}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] min-w-0">
                            <span
                              className={`font-semibold truncate ${
                                isInputting ? 'text-[#0D6EFD]' : 'text-emerald-700'
                              }`}
                            >
                              {isInputting
                                ? `Menginput · ${op.currentSection || 'Formulir'}`
                                : `Online · ${op.currentSection || 'Dashboard'}`}
                            </span>
                            {op.kabupatenKota && (
                              <span className="text-slate-400 truncate hidden sm:inline">
                                ({op.kabupatenKota.replace(/^Kabupaten\s+/i, 'Kab. ')})
                              </span>
                            )}
                          </div>
                        </button>

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => onChatOperator(op)}
                            title={`Chat langsung dengan operator ${op.namaSekolah || op.npsn}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 transition-colors"
                          >
                            <MessageSquare className="w-3 h-3" />
                            Chat
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {onlineOperators.length > 6 && (
                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={() => setOnlineModalOpen(true)}
                      className="text-xs font-semibold text-[#1F4E78] hover:text-[#0D6EFD] hover:underline transition-colors"
                    >
                      Lihat semua {formatNumber(onlineOperators.length)} operator online &rarr;
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Banner Migrasi Data Lokal -> Cloud (Muncul di Mode Admin jika masih ada data di browser lokal) */}
      {isAdmin && localMigration.hasLocalData && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <CloudUpload className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">
                Data Browser Lokal Siap Dipindahkan ke Database Cloud
              </p>
              <p className="mt-0.5 leading-relaxed">
                Ditemukan{' '}
                <strong>{formatNumber(localMigration.schoolCount)} sekolah</strong> (
                {formatNumber(localMigration.studentCount)} siswa)
                {localMigration.hasCustomMaster
                  ? ` dan ${formatNumber(localMigration.masterCount)} referensi satuan pendidikan`
                  : ''}{' '}
                tersimpan di perangkat ini. Pindahkan sekarang agar dapat diakses dari semua perangkat.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={migratingLocal}
            onClick={() => void handleMigrateLocalToCloud()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] disabled:opacity-60 rounded-lg shadow-xs whitespace-nowrap shrink-0"
          >
            {migratingLocal ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CloudUpload className="w-4 h-4" />
            )}
            {migratingLocal ? 'Memigrasi Data...' : 'Migrasi ke Database Cloud'}
          </button>
        </div>
      )}

      {bannerMsg && (
        <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-[#1F4E78] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{bannerMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-slate-500 hover:text-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* B. 4 KARTU KPI UTAMA */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">Sekolah Sudah Input</p>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {masterCountByJenjang.total > 0
                ? `${Math.min(100, (provByJenjang.total.sekolah / masterCountByJenjang.total) * 100).toFixed(1)}%`
                : '0%'}
            </span>
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#1F4E78] mt-1.5">
            {formatNumber(provByJenjang.total.sekolah)}
            <span className="text-sm font-normal text-slate-400 ml-1">
              / {formatNumber(masterCountByJenjang.total)}
            </span>
          </p>
          <p className="text-xs text-slate-600 font-mono tabular-nums mt-2">
            SMA {formatNumber(provByJenjang.map.SMA.sekolah)} · SMK{' '}
            {formatNumber(provByJenjang.map.SMK.sekolah)} · SLB{' '}
            {formatNumber(provByJenjang.map.SLB.sekolah)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
            <span className="text-red-700 font-semibold">
              Belum Input{' '}
              {formatNumber(Math.max(0, masterCountByJenjang.total - provByJenjang.total.sekolah))}
            </span>{' '}
            (SMA {formatNumber(Math.max(0, masterCountByJenjang.SMA - provByJenjang.map.SMA.sekolah))}{' '}
            · SMK {formatNumber(Math.max(0, masterCountByJenjang.SMK - provByJenjang.map.SMK.sekolah))}{' '}
            · SLB {formatNumber(Math.max(0, masterCountByJenjang.SLB - provByJenjang.map.SLB.sekolah))})
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5">
          <p className="text-xs font-semibold text-slate-500">Total Peserta Didik</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#0D6EFD] mt-1.5">
            {formatNumber(provByJenjang.total.totalSiswa)}
          </p>
          <p className="text-xs text-slate-600 font-mono tabular-nums mt-2">
            SMA {formatNumber(provByJenjang.map.SMA.totalSiswa)} · SMK{' '}
            {formatNumber(provByJenjang.map.SMK.totalSiswa)} · SLB{' '}
            {formatNumber(provByJenjang.map.SLB.totalSiswa)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-1 leading-relaxed">
            <span className="text-emerald-700 font-semibold">
              Mampu {formatNumber(provByJenjang.total.totalMampu)}
            </span>{' '}
            (SMA {formatNumber(provByJenjang.map.SMA.totalMampu)} · SMK{' '}
            {formatNumber(provByJenjang.map.SMK.totalMampu)} · SLB{' '}
            {formatNumber(provByJenjang.map.SLB.totalMampu)})
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5 leading-relaxed">
            <span className="text-amber-700 font-semibold">
              Kurang Mampu {formatNumber(provByJenjang.total.totalKm)}
            </span>{' '}
            (SMA {formatNumber(provByJenjang.map.SMA.totalKm)} · SMK{' '}
            {formatNumber(provByJenjang.map.SMK.totalKm)} · SLB{' '}
            {formatNumber(provByJenjang.map.SLB.totalKm)})
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5">
          <p className="text-xs font-semibold text-slate-500">Gedung &amp; Ruang</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {formatNumber(provByJenjang.total.ruang)}
          </p>
          <p className="text-xs text-slate-600 font-mono tabular-nums mt-2">
            <span className="text-emerald-700 font-semibold">
              Baik {formatNumber(provByJenjang.total.baik)}
            </span>{' '}
            ·{' '}
            <span className="text-red-700 font-semibold">
              Rusak {formatNumber(provByJenjang.total.rusak)}
            </span>
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
            <span className="text-amber-700 font-semibold">
              Ringan {formatNumber(provByJenjang.total.rusakRingan)}
            </span>{' '}
            ·{' '}
            <span className="text-orange-700 font-semibold">
              Sedang {formatNumber(provByJenjang.total.rusakSedang)}
            </span>{' '}
            ·{' '}
            <span className="text-red-700 font-semibold">
              Berat {formatNumber(provByJenjang.total.rusakBerat)}
            </span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5">
          <p className="text-xs font-semibold text-slate-500">Usulan Kekurangan</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-amber-700 mt-1.5">
            {formatNumber(provByJenjang.total.usulanKurang)}
          </p>
          <p className="text-xs text-slate-600 font-mono tabular-nums mt-2">
            SMA {formatNumber(provByJenjang.map.SMA.usulanKurang)} · SMK{' '}
            {formatNumber(provByJenjang.map.SMK.usulanKurang)} · SLB{' '}
            {formatNumber(provByJenjang.map.SLB.usulanKurang)}
          </p>
        </div>
      </section>

      {/* C. REKAP PROVINSI (FULL-WIDTH) & GRAFIK ANALISIS PER SATUAN PENDIDIKAN */}
      <section className="space-y-5">
        {/* Tabel 1: Rekapitulasi Peserta Didik Tingkat Provinsi */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1F4E78]">
              Rekapitulasi Peserta Didik Tingkat Provinsi (SMA • SMK • SLB)
            </h3>
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              Klik judul kolom untuk sortir
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0">
                <tr>
                  <th
                    onClick={() => toggleProvSort('jenjang', 'asc')}
                    className="py-2.5 px-2.5 font-semibold leading-tight cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan{renderProvSortIcon('jenjang')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('sekolah')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[110px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan Sudah Input{renderProvSortIcon('sekolah')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('belumInput')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[110px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan Belum Input{renderProvSortIcon('belumInput')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('totalSiswa')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Total Siswa{renderProvSortIcon('totalSiswa')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('mampuTidak')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[100px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Siswa Mampu Non KIP/PIP{renderProvSortIcon('mampuTidak')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('mampuKip')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[88px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Siswa Mampu KIP{renderProvSortIcon('mampuKip')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('mampuPip')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[88px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Siswa Mampu PIP{renderProvSortIcon('mampuPip')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('totalMampu')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[92px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Total Siswa Mampu{renderProvSortIcon('totalMampu')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('kip')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[92px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kurang Mampu KIP{renderProvSortIcon('kip')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('pip')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[92px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kurang Mampu PIP{renderProvSortIcon('pip')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('belum')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[104px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kurang Mampu Belum KIP/PIP{renderProvSortIcon('belum')}
                  </th>
                  <th
                    onClick={() => toggleProvSort('totalKm')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[96px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Total Kurang Mampu{renderProvSortIcon('totalKm')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedProvRows.map((r) => (
                  <tr key={r.jenjang} className="hover:bg-slate-50">
                    <td className="py-2.5 px-2.5 font-bold text-[#1F4E78]">{r.jenjang}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-[#0D6EFD]">
                      {formatNumber(r.sekolah)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums font-semibold ${
                        r.belumInput > 0 ? 'text-red-600' : 'text-emerald-600'
                      }`}
                    >
                      {formatNumber(r.belumInput)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold">
                      {formatNumber(r.totalSiswa)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                      {formatNumber(r.mampuTidak)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-pink-700">
                      {formatNumber(r.mampuKip)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-violet-700">
                      {formatNumber(r.mampuPip)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatNumber(r.totalMampu)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700">
                      {formatNumber(r.kip)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0D6EFD]">
                      {formatNumber(r.pip)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-amber-700">
                      {formatNumber(r.belum)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatNumber(r.totalKm)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-100/90 font-bold text-slate-900 border-t-2 border-slate-300">
                  <td className="py-2.5 px-2.5 text-[#1F4E78]">TOTAL</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0D6EFD]">
                    {formatNumber(provByJenjang.total.sekolah)}
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                      provByJenjang.total.belumInput > 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatNumber(provByJenjang.total.belumInput)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(provByJenjang.total.totalSiswa)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                    {formatNumber(provByJenjang.total.mampuTidak)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-pink-800">
                    {formatNumber(provByJenjang.total.mampuKip)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-violet-800">
                    {formatNumber(provByJenjang.total.mampuPip)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-800">
                    {formatNumber(provByJenjang.total.totalMampu)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(provByJenjang.total.kip)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(provByJenjang.total.pip)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                    {formatNumber(provByJenjang.total.belum)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(provByJenjang.total.totalKm)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Tabel 2: Rekapitulasi Gedung & Ruang Tingkat Provinsi (Dipisahkan dari Tabel Siswa) */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1F4E78]">
              Rekapitulasi Gedung &amp; Ruang Tingkat Provinsi (SMA • SMK • SLB)
            </h3>
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              Klik judul kolom untuk sortir
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0">
                <tr>
                  <th
                    onClick={() => toggleProvRuangSort('jenjang', 'asc')}
                    className="py-2.5 px-2.5 font-semibold leading-tight cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan{renderProvRuangSortIcon('jenjang')}
                  </th>
                  <th
                    onClick={() => toggleProvRuangSort('sekolah')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[110px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan Sudah Input{renderProvRuangSortIcon('sekolah')}
                  </th>
                  <th
                    onClick={() => toggleProvRuangSort('belumInput')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[110px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan Belum Input{renderProvRuangSortIcon('belumInput')}
                  </th>
                  <th
                    onClick={() => toggleProvRuangSort('ruang')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                  >
                    Total Ruang{renderProvRuangSortIcon('ruang')}
                  </th>
                  <th
                    onClick={() => toggleProvRuangSort('baik')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                  >
                    Baik{renderProvRuangSortIcon('baik')}
                  </th>
                  <th
                    onClick={() => toggleProvRuangSort('rusakRingan')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                  >
                    Rusak Ringan{renderProvRuangSortIcon('rusakRingan')}
                  </th>
                  <th
                    onClick={() => toggleProvRuangSort('rusakSedang')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                  >
                    Rusak Sedang{renderProvRuangSortIcon('rusakSedang')}
                  </th>
                  <th
                    onClick={() => toggleProvRuangSort('rusakBerat')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                  >
                    Rusak Berat{renderProvRuangSortIcon('rusakBerat')}
                  </th>
                  <th
                    onClick={() => toggleProvRuangSort('rusak')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    title="Total Rusak (Ringan + Sedang + Berat)"
                  >
                    Total Rusak{renderProvRuangSortIcon('rusak')}
                  </th>
                  <th
                    onClick={() => toggleProvRuangSort('usulanKurang')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Usulan Kekurangan{renderProvRuangSortIcon('usulanKurang')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedProvRuangRows.map((r) => (
                  <tr key={r.jenjang} className="hover:bg-slate-50">
                    <td className="py-2.5 px-2.5 font-bold text-[#1F4E78]">{r.jenjang}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-[#0D6EFD]">
                      {formatNumber(r.sekolah)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums font-semibold ${
                        r.belumInput > 0 ? 'text-red-600' : 'text-emerald-600'
                      }`}
                    >
                      {formatNumber(r.belumInput)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold">
                      {formatNumber(r.ruang)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700">
                      {formatNumber(r.baik)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-700">
                      {formatNumber(r.rusakRingan)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-orange-700">
                      {formatNumber(r.rusakSedang)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-700">
                      {formatNumber(r.rusakBerat)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-red-800">
                      {formatNumber(r.rusak)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-amber-700">
                      {formatNumber(r.usulanKurang)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-100/90 font-bold text-slate-900 border-t-2 border-slate-300">
                  <td className="py-2.5 px-2.5 text-[#1F4E78]">TOTAL</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0D6EFD]">
                    {formatNumber(provByJenjang.total.sekolah)}
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                      provByJenjang.total.belumInput > 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatNumber(provByJenjang.total.belumInput)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(provByJenjang.total.ruang)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-800">
                    {formatNumber(provByJenjang.total.baik)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                    {formatNumber(provByJenjang.total.rusakRingan)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-orange-800">
                    {formatNumber(provByJenjang.total.rusakSedang)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-700">
                    {formatNumber(provByJenjang.total.rusakBerat)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-900">
                    {formatNumber(provByJenjang.total.rusak)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                    {formatNumber(provByJenjang.total.usulanKurang)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Grafik Perbandingan Per Satuan Pendidikan (Donut Ring Provinsi + Grafik Kolom SMA/SMK/SLB) */}
        <JenjangAnalysisChart
          chartMode={chartMode}
          onChangeMode={setChartMode}
          rows={provByJenjang.rows}
          total={provByJenjang.total}
          masterCountByJenjang={masterCountByJenjang}
        />
      </section>

      {/* D. REKAP 17 KABUPATEN / KOTA (DIPISAHKAN: TABEL PESERTA DIDIK & TABEL GEDUNG/RUANG) */}
      <section className="space-y-5">
        {/* Tabel 1: Rekapitulasi Peserta Didik 17 Kabupaten / Kota */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#1F4E78]">
                Rekapitulasi Peserta Didik 17 Kabupaten / Kota Provinsi Sulawesi Tenggara
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik baris Kabupaten / Kota mana saja untuk melihat daftar sekolah di wilayah
                tersebut.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={kabFilterJenjang}
                onChange={(e) => setKabFilterJenjang(e.target.value as 'Semua' | Jenjang)}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
              >
                <option value="Semua">Semua Satuan Pendidikan</option>
                <option value="SMA">Khusus SMA</option>
                <option value="SMK">Khusus SMK</option>
                <option value="SLB">Khusus SLB</option>
              </select>

              <div className="relative w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={kabSearch}
                  onChange={(e) => setKabSearch(e.target.value)}
                  placeholder="Cari kabupaten/kota..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                />
              </div>
            </div>
          </div>

          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  <th
                    onClick={() => toggleKabSort('kabupatenKota', 'asc')}
                    className="py-2.5 px-2.5 font-semibold min-w-[140px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kabupaten / Kota{renderKabSortIcon('kabupatenKota')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('patokan')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[96px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan{renderKabSortIcon('patokan')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('kirimData')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[110px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan Sudah Input{renderKabSortIcon('kirimData')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('belumKirim')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[110px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan Belum Input{renderKabSortIcon('belumKirim')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('totalSiswa')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Total Siswa{renderKabSortIcon('totalSiswa')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('mampuTidak')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[100px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Siswa Mampu Non KIP/PIP{renderKabSortIcon('mampuTidak')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('mampuKip')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[88px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Siswa Mampu KIP{renderKabSortIcon('mampuKip')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('mampuPip')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[88px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Siswa Mampu PIP{renderKabSortIcon('mampuPip')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('totalMampu')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[92px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Total Siswa Mampu{renderKabSortIcon('totalMampu')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('kip')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[92px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kurang Mampu KIP{renderKabSortIcon('kip')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('pip')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[92px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kurang Mampu PIP{renderKabSortIcon('pip')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('belum')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[104px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kurang Mampu Belum KIP/PIP{renderKabSortIcon('belum')}
                  </th>
                  <th
                    onClick={() => toggleKabSort('totalKm')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[96px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Total Kurang Mampu{renderKabSortIcon('totalKm')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {sortedKabRows.map((r) => (
                  <tr
                    key={r.kabupatenKota}
                    onClick={() => {
                      setSelectedKabModalMode('siswa');
                      setSelectedKabModal(r.kabupatenKota);
                    }}
                    className="hover:bg-sky-50/70 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-2.5 font-semibold text-[#1F4E78] hover:underline whitespace-nowrap">
                      {r.kabupatenKota}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600"
                      title={r.rincianPatokan}
                    >
                      {formatNumber(r.patokan)}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-[#0D6EFD]"
                      title={r.rincianKirim}
                    >
                      {formatNumber(r.kirimData)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums font-bold ${
                        r.belumKirim > 0 ? 'text-red-600' : 'text-emerald-600'
                      }`}
                    >
                      {formatNumber(r.belumKirim)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold">
                      {formatNumber(r.totalSiswa)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                      {formatNumber(r.mampuTidak)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-pink-700">
                      {formatNumber(r.mampuKip)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-violet-700">
                      {formatNumber(r.mampuPip)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatNumber(r.totalMampu)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700">
                      {formatNumber(r.kip)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0D6EFD]">
                      {formatNumber(r.pip)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-amber-700">
                      {formatNumber(r.belum)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatNumber(r.totalKm)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300 sticky bottom-0">
                  <td className="py-2.5 px-2.5 text-[#1F4E78]">TOTAL PROVINSI</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(kabGrandTotal.patokan)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0D6EFD]">
                    {formatNumber(kabGrandTotal.kirimData)}
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                      kabGrandTotal.belumKirim > 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatNumber(kabGrandTotal.belumKirim)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(kabGrandTotal.totalSiswa)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                    {formatNumber(kabGrandTotal.mampuTidak)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-pink-800">
                    {formatNumber(kabGrandTotal.mampuKip)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-violet-800">
                    {formatNumber(kabGrandTotal.mampuPip)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-800">
                    {formatNumber(kabGrandTotal.totalMampu)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(kabGrandTotal.kip)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(kabGrandTotal.pip)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                    {formatNumber(kabGrandTotal.belum)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(kabGrandTotal.totalKm)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Tabel 2: Rekapitulasi Gedung & Ruang 17 Kabupaten / Kota (Dipisahkan dari Tabel Siswa) */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1F4E78]">
                Rekapitulasi Gedung &amp; Ruang 17 Kabupaten / Kota Provinsi Sulawesi Tenggara
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {kabFilterJenjang === 'Semua'
                  ? 'Semua Satuan Pendidikan (SMA • SMK • SLB) · Klik baris wilayah untuk melihat daftar sekolah.'
                  : `Filter aktif: Khusus ${kabFilterJenjang} · Klik baris wilayah untuk melihat daftar sekolah.`}
              </p>
            </div>
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              Klik judul kolom untuk sortir
            </span>
          </div>

          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  <th
                    onClick={() => toggleKabRuangSort('kabupatenKota', 'asc')}
                    className="py-2.5 px-2.5 font-semibold min-w-[140px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kabupaten / Kota{renderKabRuangSortIcon('kabupatenKota')}
                  </th>
                  <th
                    onClick={() => toggleKabRuangSort('patokan')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[96px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan{renderKabRuangSortIcon('patokan')}
                  </th>
                  <th
                    onClick={() => toggleKabRuangSort('kirimData')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[110px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan Sudah Input{renderKabRuangSortIcon('kirimData')}
                  </th>
                  <th
                    onClick={() => toggleKabRuangSort('belumKirim')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[110px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan Belum Input{renderKabRuangSortIcon('belumKirim')}
                  </th>
                  <th
                    onClick={() => toggleKabRuangSort('ruang')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                  >
                    Total Ruang{renderKabRuangSortIcon('ruang')}
                  </th>
                  <th
                    onClick={() => toggleKabRuangSort('baik')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                  >
                    Baik{renderKabRuangSortIcon('baik')}
                  </th>
                  <th
                    onClick={() => toggleKabRuangSort('rusakRingan')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                  >
                    Rusak Ringan{renderKabRuangSortIcon('rusakRingan')}
                  </th>
                  <th
                    onClick={() => toggleKabRuangSort('rusakSedang')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                  >
                    Rusak Sedang{renderKabRuangSortIcon('rusakSedang')}
                  </th>
                  <th
                    onClick={() => toggleKabRuangSort('rusakBerat')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                  >
                    Rusak Berat{renderKabRuangSortIcon('rusakBerat')}
                  </th>
                  <th
                    onClick={() => toggleKabRuangSort('rusak')}
                    className="py-2.5 px-2 font-semibold text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    title="Total Rusak (Ringan + Sedang + Berat)"
                  >
                    Total Rusak{renderKabRuangSortIcon('rusak')}
                  </th>
                  <th
                    onClick={() => toggleKabRuangSort('usulanKurang')}
                    className="py-2.5 px-2 font-semibold text-right leading-tight cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Usulan Kekurangan{renderKabRuangSortIcon('usulanKurang')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {sortedKabRuangRows.map((r) => (
                  <tr
                    key={r.kabupatenKota}
                    onClick={() => {
                      setSelectedKabModalMode('ruang');
                      setSelectedKabModal(r.kabupatenKota);
                    }}
                    className="hover:bg-sky-50/70 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-2.5 font-semibold text-[#1F4E78] hover:underline whitespace-nowrap">
                      {r.kabupatenKota}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600"
                      title={r.rincianPatokan}
                    >
                      {formatNumber(r.patokan)}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-[#0D6EFD]"
                      title={r.rincianKirim}
                    >
                      {formatNumber(r.kirimData)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums font-bold ${
                        r.belumKirim > 0 ? 'text-red-600' : 'text-emerald-600'
                      }`}
                    >
                      {formatNumber(r.belumKirim)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold">
                      {formatNumber(r.ruang)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700">
                      {formatNumber(r.baik)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-700">
                      {formatNumber(r.rusakRingan)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-orange-700">
                      {formatNumber(r.rusakSedang)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-700">
                      {formatNumber(r.rusakBerat)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-red-800">
                      {formatNumber(r.rusak)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-amber-700">
                      {formatNumber(r.usulanKurang)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300 sticky bottom-0">
                  <td className="py-2.5 px-2.5 text-[#1F4E78]">TOTAL PROVINSI</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(kabGrandTotal.patokan)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0D6EFD]">
                    {formatNumber(kabGrandTotal.kirimData)}
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                      kabGrandTotal.belumKirim > 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatNumber(kabGrandTotal.belumKirim)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatNumber(kabGrandTotal.ruang)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-800">
                    {formatNumber(kabGrandTotal.baik)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                    {formatNumber(kabGrandTotal.rusakRingan)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-orange-800">
                    {formatNumber(kabGrandTotal.rusakSedang)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-700">
                    {formatNumber(kabGrandTotal.rusakBerat)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-900">
                    {formatNumber(kabGrandTotal.rusak)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                    {formatNumber(kabGrandTotal.usulanKurang)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* E. TAB DATA RINCI & INTERAKSI KLIK SEKOLAH */}
      <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Baris Tab (Wrap Rapi Tanpa Scrollbar Samping) */}
        <div className="px-3 pt-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1">
          {detailTabsList
            .filter((t) => !t.adminOnly || canViewAdminData)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveDetailTab(t.id)}
                className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap rounded-t-lg ${
                  activeDetailTab === t.id
                    ? 'border-[#0D6EFD] text-[#1F4E78] bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
        </div>

        {/* Filter Bar Bersama */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={detailJenjang}
              onChange={(e) => setDetailJenjang(e.target.value as 'Semua' | Jenjang)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
            >
              <option value="Semua">Semua Satuan Pendidikan</option>
              {JENJANG_LIST.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>

            {activeDetailTab === 'sekolah' && (
              <>
                <select
                  value={sekolahStatusFilter}
                  onChange={(e) =>
                    setSekolahStatusFilter(e.target.value as 'semua' | 'sudah' | 'belum')
                  }
                  aria-label="Filter status pengiriman sekolah"
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                >
                  <option value="semua">
                    Semua ({formatNumber(filteredSudahSekolahTab.length + filteredBelumSekolahTab.length)})
                  </option>
                  <option value="sudah">
                    Sudah Mengirim ({formatNumber(filteredSudahSekolahTab.length)})
                  </option>
                  <option value="belum">
                    Belum Mengirim ({formatNumber(filteredBelumSekolahTab.length)})
                  </option>
                </select>
                <select
                  value={sekolahKabFilter}
                  onChange={(e) => setSekolahKabFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                >
                  <option value="Semua">Semua Kabupaten/Kota</option>
                  {KABUPATEN_KOTA_SULTRA_RESMI.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </>
            )}

            {activeDetailTab === 'tracking' && (
              <>
                <select
                  value={trackingJenis}
                  onChange={(e) =>
                    setTrackingJenis(
                      e.target.value as
                        | 'semua'
                        | 'gedung_rusak'
                        | 'peralatan_rusak'
                        | 'barang_butuh'
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                >
                  <option value="semua">Semua (Rusak &amp; Dibutuhkan)</option>
                  <option value="gedung_rusak">Gedung &amp; Ruang Rusak</option>
                  <option value="peralatan_rusak">Peralatan Rusak</option>
                  <option value="barang_butuh">Barang Dibutuhkan</option>
                </select>
                <select
                  value={trackingKab}
                  onChange={(e) => setTrackingKab(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                >
                  <option value="Semua">Semua Kabupaten/Kota</option>
                  {KABUPATEN_KOTA_SULTRA_RESMI.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <select
                  value={trackingSort}
                  onChange={(e) => {
                    setTrackingSort(e.target.value as 'terbanyak' | 'sekolah' | 'kab');
                    if (sortState.key.startsWith('trk')) {
                      setSortState({ key: 'namaSekolah', dir: 'asc' });
                    }
                  }}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                >
                  <option value="terbanyak">Urutkan: Terbanyak</option>
                  <option value="sekolah">Urutkan: Nama Sekolah A-Z</option>
                  <option value="kab">Urutkan: Kabupaten/Kota A-Z</option>
                </select>
              </>
            )}

            {activeDetailTab === 'siswaKm' && canViewAdminData && (
              <>
                <select
                  value={kmKabFilter}
                  onChange={(e) => setKmKabFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                >
                  <option value="Semua">Semua Kabupaten/Kota</option>
                  {KABUPATEN_KOTA_SULTRA_RESMI.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <select
                  value={kmBantuanFilter}
                  onChange={(e) =>
                    setKmBantuanFilter(
                      e.target.value as
                        | 'Semua'
                        | 'PIP'
                        | 'KIP'
                        | 'Tidak'
                        | 'MampuBantuan'
                        | 'MampuTidak'
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                >
                  <option value="Semua">Semua Kategori</option>
                  <option value="PIP">Kurang Mampu · Penerima PIP</option>
                  <option value="KIP">Kurang Mampu · Penerima KIP</option>
                  <option value="Tidak">Kurang Mampu · Belum KIP &amp; PIP</option>
                  <option value="MampuBantuan">Mampu · Penerima PIP/KIP</option>
                  <option value="MampuTidak">Mampu · Tidak KIP/PIP</option>
                </select>
              </>
            )}

            <div className="relative w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={detailSearch}
                onChange={(e) => setDetailSearch(e.target.value)}
                placeholder={
                  activeDetailTab === 'siswaKm'
                    ? 'Cari nama siswa, NISN, sekolah...'
                    : 'Cari sekolah, NPSN, item...'
                }
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeDetailTab === 'sekolah' && canViewAdminData && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sekolahExportScope}
                  onChange={(e) =>
                    setSekolahExportScope(
                      e.target.value as 'aktif' | 'sudah' | 'belum' | 'semua'
                    )
                  }
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                >
                  <option value="aktif">
                    Tab Aktif (
                    {sekolahStatusFilter === 'semua'
                      ? 'Semua'
                      : sekolahStatusFilter === 'sudah'
                      ? 'Sudah Mengirim'
                      : 'Belum Mengirim'}
                    )
                  </option>
                  <option value="sudah">
                    Hanya Sudah Mengirim ({formatNumber(filteredSudahSekolahTab.length)})
                  </option>
                  <option value="belum">
                    Hanya Belum Mengirim ({formatNumber(filteredBelumSekolahTab.length)})
                  </option>
                  <option value="semua">
                    Gabungan Sudah &amp; Belum (
                    {formatNumber(filteredSudahSekolahTab.length + filteredBelumSekolahTab.length)})
                  </option>
                </select>
                <button
                  type="button"
                  onClick={() => handleExportStatusSekolah('xlsx')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#173B5B] rounded-lg transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Export Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => handleExportStatusSekolah('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1F4E78] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>
            )}
            {activeDetailTab === 'rekapSekolah' && canViewAdminData && (() => {
              const selectedCount = (selectedIds.rekapSekolah || new Set()).size;
              return (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-600 font-mono tabular-nums">
                    Terpilih:{' '}
                    <strong className="text-[#1F4E78]">{formatNumber(selectedCount)}</strong> /{' '}
                    {formatNumber(filteredSchoolsTab.length)}
                  </span>
                  <select
                    value={exportMode}
                    onChange={(e) => setExportMode(e.target.value as 'all' | 'selected')}
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                  >
                    <option value="all">Semua Sekolah (Sesuai Filter)</option>
                    <option value="selected">
                      Hanya Sekolah Dicentang ({formatNumber(selectedCount)})
                    </option>
                  </select>
                  <button
                    type="button"
                    disabled={
                      filteredSchoolsTab.length === 0 ||
                      (exportMode === 'selected' && selectedCount === 0)
                    }
                    onClick={() => handleExportRekapSekolah('xlsx')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#173B5B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Export Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    disabled={
                      filteredSchoolsTab.length === 0 ||
                      (exportMode === 'selected' && selectedCount === 0)
                    }
                    onClick={() => handleExportRekapSekolah('csv')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1F4E78] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                </div>
              );
            })()}
            {activeDetailTab === 'gedung' && renderExportToolbar('gedung', flatGedung.length)}
            {activeDetailTab === 'peralatan' &&
              renderExportToolbar('peralatan', flatPeralatan.length)}
            {activeDetailTab === 'usulan' && renderExportToolbar('usulan', flatUsulan.length)}
            {activeDetailTab === 'ekskul' && renderExportToolbar('ekskul', flatEkskul.length)}
            {activeDetailTab === 'siswaKm' && canViewAdminData && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  Hasil:{' '}
                  <strong className="text-[#1F4E78]">
                    {formatNumber(kmServerFilteredTotal)}
                  </strong>{' '}
                  siswa
                </span>
                <button
                  type="button"
                  disabled={loadingAdminStudents || exportingKmStudents || kmServerFilteredTotal === 0}
                  onClick={() => void handleExportSiswaKm('xlsx')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#173B5B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Export Excel (.xlsx)
                </button>
                <button
                  type="button"
                  disabled={loadingAdminStudents || exportingKmStudents || kmServerFilteredTotal === 0}
                  onClick={() => void handleExportSiswaKm('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1F4E78] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>
            )}
            {activeDetailTab === 'tracking' && (() => {
              const selTracking = selectedIds.tracking || new Set<string>();
              const selectedVisibleCount = trackingRows.filter((x) => selTracking.has(x.id)).length;
              return (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-xs font-mono tabular-nums text-slate-700 mr-1">
                    Item <strong>{formatNumber(trackingRows.length)}</strong> · Total Rusak{' '}
                    <strong className="text-red-700">{formatNumber(trackingTotals.rusak)}</strong> ·
                    Total Dibutuhkan{' '}
                    <strong className="text-amber-700">{formatNumber(trackingTotals.butuh)}</strong>
                    {trackingJenis === 'semua' && (
                      <>
                        {' '}
                        · Total Gabungan{' '}
                        <strong className="text-[#1F4E78]">
                          {formatNumber(trackingTotals.gabungan)}
                        </strong>
                      </>
                    )}
                  </div>
                  {canViewAdminData && (
                    <>
                      <span className="text-xs text-slate-600 font-mono tabular-nums">
                        Terpilih:{' '}
                        <strong className="text-[#1F4E78]">
                          {formatNumber(selectedVisibleCount)}
                        </strong>{' '}
                        / {formatNumber(trackingRows.length)}
                      </span>
                      <select
                        value={exportMode}
                        onChange={(e) => setExportMode(e.target.value as 'all' | 'selected')}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                      >
                        <option value="all">Semua Data (Sesuai Filter)</option>
                        <option value="selected">
                          Hanya Data Dicentang ({formatNumber(selectedVisibleCount)})
                        </option>
                      </select>
                      <button
                        type="button"
                        disabled={
                          trackingRows.length === 0 ||
                          (exportMode === 'selected' && selectedVisibleCount === 0)
                        }
                        onClick={() => handleExportTracking('xlsx')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#173B5B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Export Excel (.xlsx)
                      </button>
                      <button
                        type="button"
                        disabled={
                          trackingRows.length === 0 ||
                          (exportMode === 'selected' && selectedVisibleCount === 0)
                        }
                        onClick={() => handleExportTracking('csv')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1F4E78] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>
                    </>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* TAB 1: DAFTAR SEKOLAH SEMUA, SUDAH & BELUM MENGIRIM */}
        {activeDetailTab === 'sekolah' && sekolahStatusFilter === 'semua' && (
          <div className="max-h-[520px] overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  <th
                    onClick={() => toggleSort('npsn')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    NPSN {renderSortIcon('npsn')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[220px]"
                  >
                    Nama Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('kab')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[140px]"
                  >
                    Kabupaten / Kota {renderSortIcon('kab')}
                  </th>
                  <th
                    onClick={() => toggleSort('statusPengiriman')}
                    className="py-2.5 px-2.5 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Status {renderSortIcon('statusPengiriman')}
                  </th>
                  <th
                    onClick={() => toggleSort('kepemilikan')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[130px]"
                  >
                    Kepemilikan {renderSortIcon('kepemilikan')}
                  </th>
                  <th
                    onClick={() => toggleSort('kepsek')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[160px]"
                  >
                    Kepala Sekolah {renderSortIcon('kepsek')}
                  </th>
                  <th
                    onClick={() => toggleSort('skPendirian')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[155px]"
                  >
                    SK Pendirian {renderSortIcon('skPendirian')}
                  </th>
                  <th
                    onClick={() => toggleSort('skIzin')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[155px]"
                  >
                    SK Izin Operasional {renderSortIcon('skIzin')}
                  </th>
                  <th
                    onClick={() => toggleSort('listrik')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[135px]"
                  >
                    Listrik &amp; Daya {renderSortIcon('listrik')}
                  </th>
                  <th
                    onClick={() => toggleSort('internet')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[165px]"
                  >
                    Internet &amp; Provider {renderSortIcon('internet')}
                  </th>
                  <th
                    onClick={() => toggleSort('bosp')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[125px]"
                  >
                    Partisipasi BOSP {renderSortIcon('bosp')}
                  </th>
                  <th
                    onClick={() => toggleSort('alamat')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[210px]"
                  >
                    Alamat Lengkap {renderSortIcon('alamat')}
                  </th>
                  <th
                    onClick={() => toggleSort('koordinat')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[140px]"
                  >
                    Koordinat {renderSortIcon('koordinat')}
                  </th>
                  <th
                    onClick={() => toggleSort('updated')}
                    className="py-2.5 px-2.5 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Update {renderSortIcon('updated')}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSemuaSekolahTab.length === 0 ? (
                  <tr>
                    <td colSpan={15} className="py-10 text-center text-slate-500">
                      Tidak ada satuan pendidikan yang sesuai pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredSemuaSekolahTab.map((item) => {
                    if (item.kind === 'sudah') {
                      const { rec } = item;
                      const id = rec.identitas;
                      const updatedDate = new Date(rec.updatedAt);
                      const livePresence = canViewAdminData ? onlineByNpsn.get(rec.npsn) : undefined;
                      const coordClean = (id.koordinat || '').trim();
                      const isLatLng = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(coordClean);
                      return (
                        <tr
                          key={`sudah-${rec.npsn}`}
                          onClick={() => openDetailModal(rec, 'identitas')}
                          className="hover:bg-sky-50/50 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3 align-top whitespace-nowrap">
                            <div className="font-mono tabular-nums font-semibold text-[#1F4E78]">
                              {rec.npsn}
                            </div>
                            <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                              {id.jenjang} · {id.statusSekolah}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900 leading-snug">
                                {id.namaSekolah}
                              </span>
                              {livePresence && (
                                <>
                                  <span
                                    title={
                                      livePresence.activity === 'inputting'
                                        ? `Operator sedang menginput (${livePresence.currentSection || 'Formulir'})`
                                        : `Operator sedang online (${livePresence.currentSection || 'Dashboard'})`
                                    }
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${
                                      livePresence.activity === 'inputting'
                                        ? 'bg-blue-50 text-[#0D6EFD] border-blue-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                                        livePresence.activity === 'inputting'
                                          ? 'bg-[#0D6EFD]'
                                          : 'bg-emerald-500'
                                      }`}
                                    />
                                    {livePresence.activity === 'inputting'
                                      ? `Menginput: ${livePresence.currentSection || 'Form'}`
                                      : 'Online'}
                                  </span>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onChatOperator(livePresence);
                                      }}
                                      title={`Chat langsung dengan operator ${id.namaSekolah}`}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap transition-colors"
                                    >
                                      <MessageSquare className="w-2.5 h-2.5" />
                                      Chat
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top text-slate-700 whitespace-nowrap">
                            {id.kabupatenKota}
                          </td>
                          <td className="py-2.5 px-2.5 align-top whitespace-nowrap">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                              Sudah Mengirim
                            </span>
                          </td>
                          <td className="py-2.5 px-3 align-top text-slate-700">
                            {id.statusKepemilikan || '-'}
                          </td>
                          <td className="py-2.5 px-3 align-top text-slate-800 font-medium">
                            {id.namaKepalaSekolah || '-'}
                          </td>
                          <td className="py-2.5 px-3 align-top text-slate-700">
                            <div className="font-mono text-[11px] break-all">
                              {id.skPendirian || '-'}
                            </div>
                            {id.tglSkPendirian && (
                              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                {id.tglSkPendirian}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 align-top text-slate-700">
                            <div className="font-mono text-[11px] break-all">
                              {id.skIzinOperasional || '-'}
                            </div>
                            {id.tglSkIzinOperasional && (
                              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                {id.tglSkIzinOperasional}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 align-top whitespace-nowrap">
                            <div className="text-slate-800 font-medium">{id.sumberListrik || '-'}</div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                              {formatNumber(id.dayaListrikWatt || 0)} Watt
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            {id.layananInternet === 'Ada' ? (
                              <>
                                <div className="text-slate-800 font-medium">
                                  {id.jenisKoneksi || 'Ada'}
                                  {id.bandwidthInternet ? ` · ${id.bandwidthInternet}` : ''}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {id.internetProvider || '-'}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-500">Tidak Ada</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 align-top text-slate-700 whitespace-nowrap">
                            {id.partisipasiBosp || '-'}
                          </td>
                          <td className="py-2.5 px-3 align-top text-slate-700 leading-snug max-w-[260px]">
                            {id.alamatLengkap || '-'}
                          </td>
                          <td
                            className="py-2.5 px-3 align-top font-mono text-[11px] whitespace-nowrap"
                            onClick={(e) => {
                              if (isLatLng) e.stopPropagation();
                            }}
                          >
                            {isLatLng ? (
                              <a
                                href={`https://www.google.com/maps?q=${encodeURIComponent(coordClean)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#0D6EFD] hover:underline"
                                title="Buka di Google Maps"
                              >
                                {coordClean}
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span className="text-slate-600">{coordClean || '-'}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 align-top font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                            <div>{updatedDate.toLocaleDateString('id-ID')}</div>
                            <div>
                              {updatedDate.toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </td>
                          <td
                            className="py-2.5 px-3 align-top text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openDetailModal(rec, 'identitas')}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1F4E78] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-md"
                              >
                                <Eye className="w-3 h-3" />
                                Detail
                              </button>
                              {!isPresentationMode &&
                                (isOperatorInputLocked ? (
                                  <span
                                    title={operatorLockTitle}
                                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md cursor-not-allowed border ${
                                      dataPullMode.enabled
                                        ? 'text-indigo-800 bg-indigo-50 border-indigo-200'
                                        : 'text-amber-800 bg-amber-50 border-amber-200'
                                    }`}
                                  >
                                    <Lock className="w-3 h-3" />
                                    Terkunci
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onOpenForm(id.jenjang, rec.npsn)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    Edit
                                  </button>
                                ))}
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onChatOperator({
                                        npsn: rec.npsn,
                                        namaSekolah: id.namaSekolah,
                                        jenjang: id.jenjang,
                                        kabupatenKota: id.kabupatenKota,
                                        activity: livePresence?.activity || 'online',
                                        currentSection: livePresence?.currentSection || '',
                                        sessionId: livePresence?.sessionId || '',
                                        lastActiveMs: livePresence?.lastActiveMs || Date.now(),
                                      })
                                    }
                                    title={`Kirim pesan ke ${id.namaSekolah}`}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    Chat
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteSchoolTarget({
                                        npsn: rec.npsn,
                                        namaSekolah: id.namaSekolah,
                                        jenjang: id.jenjang,
                                      })
                                    }
                                    title={`Hapus data laporan ${id.namaSekolah}`}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-md"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    Hapus
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    const m = item.master;
                    const livePresenceBelum = canViewAdminData ? onlineByNpsn.get(m.npsn) : undefined;
                    return (
                      <tr key={`belum-${m.npsn}`} className="hover:bg-amber-50/40 transition-colors">
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <div className="font-mono tabular-nums font-semibold text-[#1F4E78]">
                            {m.npsn}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                            {m.jenjang} · {m.statusSekolah}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div className="font-semibold text-slate-900 leading-snug">
                            {m.namaSekolah}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-700 whitespace-nowrap">
                          {m.kabupatenKota}
                        </td>
                        <td className="py-2.5 px-2.5 align-top whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                            Belum Mengirim
                          </span>
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-400">-</td>
                        <td className="py-2.5 px-3 align-top text-slate-400">-</td>
                        <td className="py-2.5 px-3 align-top text-slate-400">-</td>
                        <td className="py-2.5 px-3 align-top text-slate-400">-</td>
                        <td className="py-2.5 px-3 align-top text-slate-400">-</td>
                        <td className="py-2.5 px-3 align-top text-slate-400">-</td>
                        <td className="py-2.5 px-3 align-top text-slate-400">-</td>
                        <td className="py-2.5 px-3 align-top text-slate-400">-</td>
                        <td className="py-2.5 px-3 align-top text-slate-400">-</td>
                        <td className="py-2.5 px-2.5 align-top text-slate-400">-</td>
                        <td className="py-2.5 px-3 align-top text-right whitespace-nowrap">
                          {isAdmin ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenForm(m.jenjang, m.npsn)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md whitespace-nowrap"
                              >
                                <Plus className="w-3 h-3" />
                                Input
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onChatOperator({
                                    npsn: m.npsn,
                                    namaSekolah: m.namaSekolah,
                                    jenjang: m.jenjang,
                                    kabupatenKota: m.kabupatenKota,
                                    activity: livePresenceBelum?.activity || 'online',
                                    currentSection: livePresenceBelum?.currentSection || '',
                                    sessionId: livePresenceBelum?.sessionId || '',
                                    lastActiveMs: livePresenceBelum?.lastActiveMs || Date.now(),
                                  })
                                }
                                title={`Kirim pesan ke ${m.namaSekolah}`}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                              >
                                <MessageSquare className="w-3 h-3" />
                                Chat
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeDetailTab === 'sekolah' && sekolahStatusFilter === 'sudah' && (
          <div className="max-h-[520px] overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  <th
                    onClick={() => toggleSort('npsn')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    NPSN {renderSortIcon('npsn')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[220px]"
                  >
                    Nama Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('kab')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[140px]"
                  >
                    Kabupaten / Kota {renderSortIcon('kab')}
                  </th>
                  <th
                    onClick={() => toggleSort('kepemilikan')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[130px]"
                  >
                    Kepemilikan {renderSortIcon('kepemilikan')}
                  </th>
                  <th
                    onClick={() => toggleSort('kepsek')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[160px]"
                  >
                    Kepala Sekolah {renderSortIcon('kepsek')}
                  </th>
                  <th
                    onClick={() => toggleSort('skPendirian')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[155px]"
                  >
                    SK Pendirian {renderSortIcon('skPendirian')}
                  </th>
                  <th
                    onClick={() => toggleSort('skIzin')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[155px]"
                  >
                    SK Izin Operasional {renderSortIcon('skIzin')}
                  </th>
                  <th
                    onClick={() => toggleSort('listrik')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[135px]"
                  >
                    Listrik &amp; Daya {renderSortIcon('listrik')}
                  </th>
                  <th
                    onClick={() => toggleSort('internet')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[165px]"
                  >
                    Internet &amp; Provider {renderSortIcon('internet')}
                  </th>
                  <th
                    onClick={() => toggleSort('bosp')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[125px]"
                  >
                    Partisipasi BOSP {renderSortIcon('bosp')}
                  </th>
                  <th
                    onClick={() => toggleSort('alamat')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[210px]"
                  >
                    Alamat Lengkap {renderSortIcon('alamat')}
                  </th>
                  <th
                    onClick={() => toggleSort('koordinat')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[140px]"
                  >
                    Koordinat {renderSortIcon('koordinat')}
                  </th>
                  <th
                    onClick={() => toggleSort('updated')}
                    className="py-2.5 px-2.5 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Update {renderSortIcon('updated')}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSudahSekolahTab.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="py-10 text-center text-slate-500">
                      Belum ada satuan pendidikan yang sudah menginput data pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredSudahSekolahTab.map(({ rec }) => {
                    const id = rec.identitas;
                    const updatedDate = new Date(rec.updatedAt);
                    const livePresence = canViewAdminData ? onlineByNpsn.get(rec.npsn) : undefined;
                    const coordClean = (id.koordinat || '').trim();
                    const isLatLng = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(coordClean);
                    return (
                      <tr
                        key={rec.npsn}
                        onClick={() => openDetailModal(rec, 'identitas')}
                        className="hover:bg-sky-50/50 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <div className="font-mono tabular-nums font-semibold text-[#1F4E78]">
                            {rec.npsn}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                            {id.jenjang} · {id.statusSekolah}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900 leading-snug">
                              {id.namaSekolah}
                            </span>
                            {livePresence && (
                              <>
                                <span
                                  title={
                                    livePresence.activity === 'inputting'
                                      ? `Operator sedang menginput (${livePresence.currentSection || 'Formulir'})`
                                      : `Operator sedang online (${livePresence.currentSection || 'Dashboard'})`
                                  }
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${
                                    livePresence.activity === 'inputting'
                                      ? 'bg-blue-50 text-[#0D6EFD] border-blue-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                                      livePresence.activity === 'inputting'
                                        ? 'bg-[#0D6EFD]'
                                        : 'bg-emerald-500'
                                    }`}
                                  />
                                  {livePresence.activity === 'inputting'
                                    ? `Menginput: ${livePresence.currentSection || 'Form'}`
                                    : 'Online'}
                                </span>
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onChatOperator(livePresence);
                                    }}
                                    title={`Chat langsung dengan operator ${id.namaSekolah}`}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap transition-colors"
                                  >
                                    <MessageSquare className="w-2.5 h-2.5" />
                                    Chat
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-700 whitespace-nowrap">
                          {id.kabupatenKota}
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-700">
                          {id.statusKepemilikan || '-'}
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-800 font-medium">
                          {id.namaKepalaSekolah || '-'}
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-700">
                          <div className="font-mono text-[11px] break-all">
                            {id.skPendirian || '-'}
                          </div>
                          {id.tglSkPendirian && (
                            <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                              {id.tglSkPendirian}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-700">
                          <div className="font-mono text-[11px] break-all">
                            {id.skIzinOperasional || '-'}
                          </div>
                          {id.tglSkIzinOperasional && (
                            <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                              {id.tglSkIzinOperasional}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <div className="text-slate-800 font-medium">{id.sumberListrik || '-'}</div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                            {formatNumber(id.dayaListrikWatt || 0)} Watt
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          {id.layananInternet === 'Ada' ? (
                            <>
                              <div className="text-slate-800 font-medium">
                                {id.jenisKoneksi || 'Ada'}
                                {id.bandwidthInternet ? ` · ${id.bandwidthInternet}` : ''}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {id.internetProvider || '-'}
                              </div>
                            </>
                          ) : (
                            <span className="text-slate-500">Tidak Ada</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-700 whitespace-nowrap">
                          {id.partisipasiBosp || '-'}
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-700 leading-snug max-w-[260px]">
                          {id.alamatLengkap || '-'}
                        </td>
                        <td
                          className="py-2.5 px-3 align-top font-mono text-[11px] whitespace-nowrap"
                          onClick={(e) => {
                            if (isLatLng) e.stopPropagation();
                          }}
                        >
                          {isLatLng ? (
                            <a
                              href={`https://www.google.com/maps?q=${encodeURIComponent(coordClean)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#0D6EFD] hover:underline"
                              title="Buka di Google Maps"
                            >
                              {coordClean}
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <span className="text-slate-600">{coordClean || '-'}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 align-top font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                          <div>{updatedDate.toLocaleDateString('id-ID')}</div>
                          <div>
                            {updatedDate.toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>
                        <td
                          className="py-2.5 px-3 align-top text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openDetailModal(rec, 'identitas')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1F4E78] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-md"
                            >
                              <Eye className="w-3 h-3" />
                              Detail
                            </button>
                            {!isPresentationMode &&
                              (isOperatorInputLocked ? (
                                <span
                                  title={operatorLockTitle}
                                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md cursor-not-allowed border ${
                                    dataPullMode.enabled
                                      ? 'text-indigo-800 bg-indigo-50 border-indigo-200'
                                      : 'text-amber-800 bg-amber-50 border-amber-200'
                                  }`}
                                >
                                  <Lock className="w-3 h-3" />
                                  Terkunci
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onOpenForm(id.jenjang, rec.npsn)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md"
                                >
                                  <Pencil className="w-3 h-3" />
                                  Edit
                                </button>
                              ))}
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChatOperator({
                                      npsn: rec.npsn,
                                      namaSekolah: id.namaSekolah,
                                      jenjang: id.jenjang,
                                      kabupatenKota: id.kabupatenKota,
                                      activity: livePresence?.activity || 'online',
                                      currentSection: livePresence?.currentSection || '',
                                      sessionId: livePresence?.sessionId || '',
                                      lastActiveMs: livePresence?.lastActiveMs || Date.now(),
                                    })
                                  }
                                  title={`Kirim pesan ke ${id.namaSekolah}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  Chat
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteSchoolTarget({
                                      npsn: rec.npsn,
                                      namaSekolah: id.namaSekolah,
                                      jenjang: id.jenjang,
                                    })
                                  }
                                  title={`Hapus data laporan ${id.namaSekolah}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-md"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Hapus
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 1B: DAFTAR SEKOLAH BELUM MENGIRIM */}
        {activeDetailTab === 'sekolah' && sekolahStatusFilter === 'belum' && (
          <div className="max-h-[480px] overflow-y-auto">
            <table className="w-full table-fixed text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  <th className="w-[6%] py-2.5 px-3 font-semibold text-center">No</th>
                  <th
                    onClick={() => toggleSort('npsn')}
                    className="w-[13%] py-2.5 px-3 font-semibold cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    NPSN {renderSortIcon('npsn')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="w-[33%] py-2.5 px-3 font-semibold cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Nama Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('kab')}
                    className="w-[20%] py-2.5 px-3 font-semibold cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kabupaten / Kota {renderSortIcon('kab')}
                  </th>
                  <th className="w-[15%] py-2.5 px-3 font-semibold">Status Pengiriman</th>
                  {isAdmin && (
                    <th className="w-[13%] py-2.5 px-3 font-semibold text-right">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBelumSekolahTab.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isAdmin ? 6 : 5}
                      className="py-10 text-center text-emerald-700 font-medium"
                    >
                      Semua satuan pendidikan pada filter ini sudah mengirim data.
                    </td>
                  </tr>
                ) : (
                  filteredBelumSekolahTab.map((m, idx) => (
                    <tr key={m.npsn} className="hover:bg-amber-50/40 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <div className="font-mono tabular-nums font-semibold text-[#1F4E78]">
                          {m.npsn}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                          {m.jenjang}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-top break-words">
                        <div className="font-semibold text-slate-900 leading-snug">
                          {m.namaSekolah}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{m.statusSekolah}</div>
                      </td>
                      <td className="py-2.5 px-3 align-top text-slate-700 break-words leading-snug">
                        {m.kabupatenKota}
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                          Belum Mengirim
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="py-2.5 px-3 align-top text-right">
                          <div className="inline-flex flex-wrap justify-end items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenForm(m.jenjang, m.npsn)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md whitespace-nowrap"
                            >
                              <Plus className="w-3 h-3" />
                              Input
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onChatOperator({
                                  npsn: m.npsn,
                                  namaSekolah: m.namaSekolah,
                                  jenjang: m.jenjang,
                                  kabupatenKota: m.kabupatenKota,
                                  activity: onlineByNpsn.get(m.npsn)?.activity || 'online',
                                  currentSection: onlineByNpsn.get(m.npsn)?.currentSection || '',
                                  sessionId: onlineByNpsn.get(m.npsn)?.sessionId || '',
                                  lastActiveMs: onlineByNpsn.get(m.npsn)?.lastActiveMs || Date.now(),
                                })
                              }
                              title={`Kirim pesan ke ${m.namaSekolah}`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                            >
                              <MessageSquare className="w-3 h-3" />
                              Chat
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: REKAP PER SEKOLAH */}
        {activeDetailTab === 'rekapSekolah' && (
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  {canViewAdminData && (
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua sekolah pada halaman rekap"
                        checked={
                          filteredSchoolsTab.length > 0 &&
                          filteredSchoolsTab.every(({ rec }) =>
                            selectedIds.rekapSekolah?.has(rec.npsn)
                          )
                        }
                        onChange={() =>
                          toggleAllCheckboxes(
                            'rekapSekolah',
                            filteredSchoolsTab.map(({ rec }) => rec.npsn)
                          )
                        }
                      />
                    </th>
                  )}
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors min-w-[200px]"
                  >
                    Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('siswa')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Siswa {renderSortIcon('siswa')}
                  </th>
                  <th
                    onClick={() => toggleSort('mampuTidak')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Mampu {renderSortIcon('mampuTidak')}
                  </th>
                  <th
                    onClick={() => toggleSort('mampuPip')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer leading-tight max-w-[88px] select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Mampu PIP {renderSortIcon('mampuPip')}
                  </th>
                  <th
                    onClick={() => toggleSort('mampuKip')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer leading-tight max-w-[88px] select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Mampu KIP {renderSortIcon('mampuKip')}
                  </th>
                  <th
                    onClick={() => toggleSort('pip')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer leading-tight max-w-[96px] select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kurang Mampu PIP {renderSortIcon('pip')}
                  </th>
                  <th
                    onClick={() => toggleSort('kip')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer leading-tight max-w-[96px] select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kurang Mampu KIP {renderSortIcon('kip')}
                  </th>
                  <th
                    onClick={() => toggleSort('belum')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer leading-tight max-w-[105px] select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kurang Mampu Belum KIP/PIP {renderSortIcon('belum')}
                  </th>
                  <th
                    onClick={() => toggleSort('km')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Total KM {renderSortIcon('km')}
                  </th>
                  <th
                    onClick={() => toggleSort('ruang')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Ruang {renderSortIcon('ruang')}
                  </th>
                  <th
                    onClick={() => toggleSort('baik')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Baik {renderSortIcon('baik')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusakRingan')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    title="Rusak Ringan"
                  >
                    R. Ringan {renderSortIcon('rusakRingan')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusakSedang')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    title="Rusak Sedang"
                  >
                    R. Sedang {renderSortIcon('rusakSedang')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusakBerat')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    title="Rusak Berat"
                  >
                    R. Berat {renderSortIcon('rusakBerat')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusak')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    title="Total Rusak (Ringan + Sedang + Berat)"
                  >
                    Total Rusak {renderSortIcon('rusak')}
                  </th>
                  <th
                    onClick={() => toggleSort('usulan')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Usulan Kurang {renderSortIcon('usulan')}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSchoolsTab.length === 0 ? (
                  <tr>
                    <td colSpan={canViewAdminData ? 18 : 17} className="py-10 text-center text-slate-500">
                      Belum ada data sekolah.
                    </td>
                  </tr>
                ) : (
                  filteredSchoolsTab.map(({ rec, stats }) => {
                    const sMampu = Math.max(0, Number(stats.rekapSiswa.siswaMampu) || 0);
                    const mPip = Math.min(
                      sMampu,
                      Math.max(0, Number(stats.rekapSiswa.mampuPip) || 0)
                    );
                    const mKip = Math.min(
                      Math.max(0, sMampu - mPip),
                      Math.max(0, Number(stats.rekapSiswa.mampuKip) || 0)
                    );
                    const mBantuan = Math.min(
                      sMampu,
                      Math.max(mPip + mKip, Number(stats.rekapSiswa.mampuBantuan) || 0)
                    );
                    const mTidak = Math.max(0, sMampu - mBantuan);
                    return (
                    <tr
                      key={rec.npsn}
                      onClick={() => openDetailModal(rec, 'rekapSiswa')}
                      className="hover:bg-sky-50/50 cursor-pointer"
                    >
                      {canViewAdminData && (
                        <td
                          className="py-2.5 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Pilih ${rec.identitas.namaSekolah}`}
                            checked={selectedIds.rekapSekolah?.has(rec.npsn) || false}
                            onChange={() => toggleRowCheckbox('rekapSekolah', rec.npsn)}
                          />
                        </td>
                      )}
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {rec.identitas.namaSekolah}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {rec.npsn} · {rec.identitas.jenjang} · {rec.identitas.kabupatenKota}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                        {formatNumber(stats.rekapSiswa.totalSiswa)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-600">
                        {formatNumber(mTidak)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-violet-700">
                        {formatNumber(mPip)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-pink-700">
                        {formatNumber(mKip)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#0D6EFD]">
                        {formatNumber(stats.rekapSiswa.kurangMampuPip)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-emerald-700">
                        {formatNumber(stats.rekapSiswa.kurangMampuKip)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-amber-700">
                        {formatNumber(stats.rekapSiswa.kurangMampuBelum)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                        {formatNumber(stats.rekapSiswa.totalKurangMampu)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                        {formatNumber(stats.totalRuang)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-emerald-700">
                        {formatNumber(stats.ruangBaik)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-amber-700">
                        {formatNumber(stats.ruangRusakRingan)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-orange-700">
                        {formatNumber(stats.ruangRusakSedang)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-red-700">
                        {formatNumber(stats.ruangRusakBerat)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-red-800">
                        {formatNumber(stats.ruangRusakTotal)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-amber-700">
                        {formatNumber(stats.totalUsulanKurang)}
                      </td>
                      <td
                        className="py-2.5 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isPresentationMode ? (
                          <button
                            type="button"
                            onClick={() => openDetailModal(rec, 'rekapSiswa')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1F4E78] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-md"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Detail
                          </button>
                        ) : isOperatorInputLocked ? (
                          <span
                            title={operatorLockTitle}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md cursor-not-allowed border ${
                              dataPullMode.enabled
                                ? 'text-indigo-800 bg-indigo-50 border-indigo-200'
                                : 'text-amber-800 bg-amber-50 border-amber-200'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" />
                            Terkunci
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenForm(rec.identitas.jenjang, rec.npsn)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: GEDUNG & RUANG */}
        {activeDetailTab === 'gedung' && (
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  {canViewAdminData && (
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          flatGedung.length > 0 &&
                          flatGedung.every((x) => selectedIds.gedung?.has(x.rowId))
                        }
                        onChange={() =>
                          toggleAllCheckboxes(
                            'gedung',
                            flatGedung.map((x) => x.rowId)
                          )
                        }
                      />
                    </th>
                  )}
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('jenisRuang')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Jenis Gedung / Ruang {renderSortIcon('jenisRuang')}
                  </th>
                  <th
                    onClick={() => toggleSort('baik')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Baik {renderSortIcon('baik')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusakRingan')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    R. Ringan {renderSortIcon('rusakRingan')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusakSedang')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    R. Sedang {renderSortIcon('rusakSedang')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusakBerat')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    R. Berat {renderSortIcon('rusakBerat')}
                  </th>
                  <th
                    onClick={() => toggleSort('total')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Total {renderSortIcon('total')}
                  </th>
                  <th
                    onClick={() => toggleSort('keterangan')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Keterangan {renderSortIcon('keterangan')}
                  </th>
                  <th
                    onClick={() => toggleSort('linkFotoGdrive')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Link Drive {renderSortIcon('linkFotoGdrive')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {flatGedung.length === 0 ? (
                  <tr>
                    <td colSpan={canViewAdminData ? 10 : 9} className="py-10 text-center text-slate-500">
                      Belum ada data gedung &amp; ruang yang terisi.
                    </td>
                  </tr>
                ) : (
                  flatGedung.map((row) => {
                    const safeHref = /^https?:\/\//i.test(row.linkFotoGdrive)
                      ? row.linkFotoGdrive
                      : null;
                    return (
                      <tr
                        key={row.rowId}
                        onClick={() => openDetailModal(row.rec, 'gedung')}
                        className="hover:bg-sky-50/50 cursor-pointer"
                      >
                        {canViewAdminData && (
                          <td
                            className="py-2 px-3 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={selectedIds.gedung?.has(row.rowId) || false}
                              onChange={() => toggleRowCheckbox('gedung', row.rowId)}
                            />
                          </td>
                        )}
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">
                            {row.rec.identitas.namaSekolah}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {row.rec.npsn} · {row.rec.identitas.kabupatenKota}
                          </div>
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-800">{row.jenisRuang}</td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-emerald-700">
                          {formatNumber(row.baik)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-amber-700">
                          {formatNumber(row.rusakRingan)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-orange-700">
                          {formatNumber(row.rusakSedang)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-red-700">
                          {formatNumber(row.rusakBerat)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-[#1F4E78]">
                          {formatNumber(row.total)}
                        </td>
                        <td className="py-2 px-3 text-slate-600">{row.keterangan || '-'}</td>
                        <td
                          className="py-2 px-3 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {safeHref ? (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={safeHref}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#0D6EFD] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-md transition-colors"
                            >
                              Buka Drive
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : row.linkFotoGdrive ? (
                            <span
                              title={row.linkFotoGdrive}
                              className="text-[11px] text-slate-500 font-mono truncate inline-block max-w-[140px] align-bottom"
                            >
                              {row.linkFotoGdrive}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 4: PERALATAN */}
        {activeDetailTab === 'peralatan' && (
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  {canViewAdminData && (
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          flatPeralatan.length > 0 &&
                          flatPeralatan.every((x) => selectedIds.peralatan?.has(x.rowId))
                        }
                        onChange={() =>
                          toggleAllCheckboxes(
                            'peralatan',
                            flatPeralatan.map((x) => x.rowId)
                          )
                        }
                      />
                    </th>
                  )}
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('ruangInduk')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Sumber / Ruang Induk {renderSortIcon('ruangInduk')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaPeralatan')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Nama Peralatan {renderSortIcon('namaPeralatan')}
                  </th>
                  <th
                    onClick={() => toggleSort('baik')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Baik {renderSortIcon('baik')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusakSedang')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    R. Sedang {renderSortIcon('rusakSedang')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusakBerat')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    R. Berat {renderSortIcon('rusakBerat')}
                  </th>
                  <th
                    onClick={() => toggleSort('jumlah')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Jumlah {renderSortIcon('jumlah')}
                  </th>
                  <th
                    onClick={() => toggleSort('keterangan')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Keterangan {renderSortIcon('keterangan')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {flatPeralatan.length === 0 ? (
                  <tr>
                    <td colSpan={canViewAdminData ? 9 : 8} className="py-10 text-center text-slate-500">
                      Belum ada data peralatan.
                    </td>
                  </tr>
                ) : (
                  flatPeralatan.map((row) => (
                    <tr
                      key={row.rowId}
                      onClick={() => openDetailModal(row.rec, 'peralatan')}
                      className="hover:bg-sky-50/50 cursor-pointer"
                    >
                      {canViewAdminData && (
                        <td
                          className="py-2 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selectedIds.peralatan?.has(row.rowId) || false}
                            onChange={() => toggleRowCheckbox('peralatan', row.rowId)}
                          />
                        </td>
                      )}
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">
                          {row.rec.identitas.namaSekolah}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {row.rec.npsn} · {row.rec.identitas.kabupatenKota}
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <div className="text-slate-800">{row.ruangInduk || '-'}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.sumberTabel} · {row.kelompokKeahlian || '-'}
                        </div>
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900">{row.namaPeralatan}</td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-emerald-700">
                        {formatNumber(row.baik)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-amber-700">
                        {formatNumber(row.rusakSedang)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-red-700">
                        {formatNumber(row.rusakBerat)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-[#1F4E78]">
                        {formatNumber(row.jumlah)}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{row.keterangan || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 5: USULAN KEBUTUHAN */}
        {activeDetailTab === 'usulan' && (
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  {canViewAdminData && (
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          flatUsulan.length > 0 &&
                          flatUsulan.every((x) => selectedIds.usulan?.has(x.rowId))
                        }
                        onChange={() =>
                          toggleAllCheckboxes(
                            'usulan',
                            flatUsulan.map((x) => x.rowId)
                          )
                        }
                      />
                    </th>
                  )}
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaBarang')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Nama Barang &amp; Kelompok {renderSortIcon('namaBarang')}
                  </th>
                  <th
                    onClick={() => toggleSort('butuh')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Dibutuhkan {renderSortIcon('butuh')}
                  </th>
                  <th
                    onClick={() => toggleSort('tersedia')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Tersedia {renderSortIcon('tersedia')}
                  </th>
                  <th
                    onClick={() => toggleSort('kekurangan')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kekurangan {renderSortIcon('kekurangan')}
                  </th>
                  <th
                    onClick={() => toggleSort('prioritas')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Keterangan / Prioritas {renderSortIcon('prioritas')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {flatUsulan.length === 0 ? (
                  <tr>
                    <td colSpan={canViewAdminData ? 7 : 6} className="py-10 text-center text-slate-500">
                      Belum ada data usulan kebutuhan.
                    </td>
                  </tr>
                ) : (
                  flatUsulan.map((row) => (
                    <tr
                      key={row.rowId}
                      onClick={() => openDetailModal(row.rec, 'usulan')}
                      className="hover:bg-sky-50/50 cursor-pointer"
                    >
                      {canViewAdminData && (
                        <td
                          className="py-2 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selectedIds.usulan?.has(row.rowId) || false}
                            onChange={() => toggleRowCheckbox('usulan', row.rowId)}
                          />
                        </td>
                      )}
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">
                          {row.rec.identitas.namaSekolah}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {row.rec.npsn} · {row.rec.identitas.kabupatenKota}
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-slate-900">{row.namaBarang}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.kelompok} · {row.ruangPenggunaan || '-'}{' '}
                          {row.spesifikasi ? `· ${row.spesifikasi}` : ''}
                        </div>
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {formatNumber(row.butuh)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {formatNumber(row.tersedia)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-amber-700">
                        {formatNumber(row.kekurangan)}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-800">{row.prioritas}</div>
                        <div className="text-[11px] text-slate-500">{row.alasan || '-'}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 6: EKSTRAKURIKULER */}
        {activeDetailTab === 'ekskul' && (
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  {canViewAdminData && (
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          flatEkskul.length > 0 &&
                          flatEkskul.every((x) => selectedIds.ekskul?.has(x.rowId))
                        }
                        onChange={() =>
                          toggleAllCheckboxes(
                            'ekskul',
                            flatEkskul.map((x) => x.rowId)
                          )
                        }
                      />
                    </th>
                  )}
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaEkskul')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kegiatan Ekskul {renderSortIcon('namaEkskul')}
                  </th>
                  <th
                    onClick={() => toggleSort('sarpras')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Sarpras Ada {renderSortIcon('sarpras')}
                  </th>
                  <th
                    onClick={() => toggleSort('jumlahAda')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Jml Ada {renderSortIcon('jumlahAda')}
                  </th>
                  <th
                    onClick={() => toggleSort('kebutuhan')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kebutuhan {renderSortIcon('kebutuhan')}
                  </th>
                  <th
                    onClick={() => toggleSort('jumlahButuh')}
                    className="py-2.5 px-2.5 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Jml Butuh {renderSortIcon('jumlahButuh')}
                  </th>
                  <th
                    onClick={() => toggleSort('tindakLanjut')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Tindak Lanjut {renderSortIcon('tindakLanjut')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {flatEkskul.length === 0 ? (
                  <tr>
                    <td colSpan={canViewAdminData ? 8 : 7} className="py-10 text-center text-slate-500">
                      Belum ada data ekstrakurikuler.
                    </td>
                  </tr>
                ) : (
                  flatEkskul.map((row) => (
                    <tr
                      key={row.rowId}
                      onClick={() => openDetailModal(row.rec, 'ekskul')}
                      className="hover:bg-sky-50/50 cursor-pointer"
                    >
                      {canViewAdminData && (
                        <td
                          className="py-2 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selectedIds.ekskul?.has(row.rowId) || false}
                            onChange={() => toggleRowCheckbox('ekskul', row.rowId)}
                          />
                        </td>
                      )}
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">
                          {row.rec.identitas.namaSekolah}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {row.rec.npsn} · {row.rec.identitas.kabupatenKota}
                        </div>
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900">{row.namaEkskul}</td>
                      <td className="py-2 px-3 text-slate-700">
                        {row.sarprasTersedia || '-'}
                        {row.kondisi ? ` (${row.kondisi})` : ''}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {formatNumber(row.jumlahAda)}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {row.kebutuhanBelumTerpenuhi || '-'}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums font-semibold text-[#1F4E78]">
                        {formatNumber(row.jumlahButuh)}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        {row.tindakLanjut || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 7: RUSAK & KEBUTUHAN (TRACKING) */}
        {activeDetailTab === 'tracking' && (
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  {canViewAdminData && (
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua item Rusak & Kebutuhan"
                        checked={
                          trackingRows.length > 0 &&
                          trackingRows.every((x) => selectedIds.tracking?.has(x.id))
                        }
                        onChange={() =>
                          toggleAllCheckboxes(
                            'tracking',
                            trackingRows.map((x) => x.id)
                          )
                        }
                      />
                    </th>
                  )}
                  <th
                    onClick={() => toggleSort('trkSekolah')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Sekolah {renderSortIcon('trkSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('trkKab')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kabupaten / Kota {renderSortIcon('trkKab')}
                  </th>
                  <th
                    onClick={() => toggleSort('trkKategori')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Kategori {renderSortIcon('trkKategori')}
                  </th>
                  <th
                    onClick={() => toggleSort('trkItem')}
                    className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Item &amp; Rincian {renderSortIcon('trkItem')}
                  </th>
                  <th
                    onClick={() => toggleSort('trkRusak')}
                    className="py-2.5 px-3 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Total Rusak {renderSortIcon('trkRusak')}
                  </th>
                  <th
                    onClick={() => toggleSort('trkButuh')}
                    className="py-2.5 px-3 font-semibold text-right cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Total Dibutuhkan {renderSortIcon('trkButuh')}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trackingRows.length === 0 ? (
                  <tr>
                    <td colSpan={canViewAdminData ? 8 : 7} className="py-10 text-center text-slate-500">
                      Tidak ada temuan kerusakan atau kebutuhan pada filter ini.
                    </td>
                  </tr>
                ) : (
                  trackingRows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => openDetailModal(row.rec, row.targetSubTab)}
                      className="hover:bg-sky-50/50 cursor-pointer"
                    >
                      {canViewAdminData && (
                        <td
                          className="py-2.5 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Pilih ${row.namaItem} - ${row.rec.identitas.namaSekolah}`}
                            checked={selectedIds.tracking?.has(row.id) || false}
                            onChange={() => toggleRowCheckbox('tracking', row.id)}
                          />
                        </td>
                      )}
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {row.rec.identitas.namaSekolah}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {row.rec.npsn} · {row.rec.identitas.jenjang}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {row.rec.identitas.kabupatenKota}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{row.kategori}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{row.namaItem}</div>
                        <div className="text-[11px] text-slate-500">{row.rincian}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-red-700">
                        {formatNumber(row.jumlahRusak)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-amber-700">
                        {formatNumber(row.jumlahButuh)}
                      </td>
                      <td
                        className="py-2.5 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openDetailModal(row.rec, row.targetSubTab)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1F4E78] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-md"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))
                )}
                {trackingRows.length > 0 && (
                  <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300 sticky bottom-0">
                    <td colSpan={canViewAdminData ? 5 : 4} className="py-2.5 px-3 text-[#1F4E78]">
                      TOTAL ({formatNumber(trackingRows.length)} item)
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-800">
                      {formatNumber(trackingTotals.rusak)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-800">
                      {formatNumber(trackingTotals.butuh)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1F4E78] whitespace-nowrap">
                      {formatNumber(trackingTotals.gabungan)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 8: SISWA KURANG MAMPU & JENIS BANTUAN (ADMIN DINAS & MODE PRESENTASI) */}
        {activeDetailTab === 'siswaKm' && canViewAdminData && (
          <div>
            {/* Ringkasan Cepat & Filter 1-Klik per Kategori (Seluruh Siswa = Total Peserta Didik) */}
            <div className="px-5 py-3 bg-[#F4F7FA] border-b border-slate-200 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <button
                type="button"
                onClick={() => setKmBantuanFilter('Semua')}
                className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                  kmBantuanFilter === 'Semua'
                    ? 'bg-[#1F4E78] text-white border-[#1F4E78] shadow-xs'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-[#1F4E78]/40'
                }`}
              >
                <div
                  className={`text-[11px] font-medium ${
                    kmBantuanFilter === 'Semua' ? 'text-blue-100' : 'text-slate-500'
                  }`}
                >
                  Total Semua Kategori
                </div>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                  {formatNumber(siswaKmCounts.total)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setKmBantuanFilter('PIP')}
                className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                  kmBantuanFilter === 'PIP'
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-400'
                }`}
              >
                <div
                  className={`text-[11px] font-medium ${
                    kmBantuanFilter === 'PIP' ? 'text-emerald-100' : 'text-emerald-700'
                  }`}
                >
                  Kurang Mampu · PIP
                </div>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                  {formatNumber(siswaKmCounts.pip)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setKmBantuanFilter('KIP')}
                className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                  kmBantuanFilter === 'KIP'
                    ? 'bg-[#0D6EFD] text-white border-[#0D6EFD] shadow-xs'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-blue-400'
                }`}
              >
                <div
                  className={`text-[11px] font-medium ${
                    kmBantuanFilter === 'KIP' ? 'text-blue-100' : 'text-[#0D6EFD]'
                  }`}
                >
                  Kurang Mampu · KIP
                </div>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                  {formatNumber(siswaKmCounts.kip)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setKmBantuanFilter('Tidak')}
                className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                  kmBantuanFilter === 'Tidak'
                    ? 'bg-amber-700 text-white border-amber-700 shadow-xs'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-amber-400'
                }`}
              >
                <div
                  className={`text-[11px] font-medium ${
                    kmBantuanFilter === 'Tidak' ? 'text-amber-100' : 'text-amber-800'
                  }`}
                >
                  Kurang Mampu · Belum KIP/PIP
                </div>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                  {formatNumber(siswaKmCounts.belum)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setKmBantuanFilter('MampuBantuan')}
                className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                  kmBantuanFilter === 'MampuBantuan'
                    ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-purple-400'
                }`}
              >
                <div
                  className={`text-[11px] font-medium ${
                    kmBantuanFilter === 'MampuBantuan' ? 'text-purple-100' : 'text-purple-700'
                  }`}
                >
                  Mampu · Penerima PIP/KIP
                </div>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                  {formatNumber(siswaKmCounts.mampuBantuan)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setKmBantuanFilter('MampuTidak')}
                className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                  kmBantuanFilter === 'MampuTidak'
                    ? 'bg-slate-700 text-white border-slate-700 shadow-xs'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                }`}
              >
                <div
                  className={`text-[11px] font-medium ${
                    kmBantuanFilter === 'MampuTidak' ? 'text-slate-200' : 'text-slate-600'
                  }`}
                >
                  Mampu · Tidak KIP/PIP
                </div>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                  {formatNumber(siswaKmCounts.mampuTidak)}
                </div>
              </button>
            </div>

            <div className="max-h-[480px] overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 w-12 text-center whitespace-nowrap">No</th>
                    <th
                      onClick={() => toggleSort('nisn')}
                      className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    >
                      NISN {renderSortIcon('nisn')}
                    </th>
                    <th
                      onClick={() => toggleSort('namaSiswa')}
                      className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    >
                      Nama Siswa {renderSortIcon('namaSiswa')}
                    </th>
                    <th
                      onClick={() => toggleSort('jkKelas')}
                      className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    >
                      JK / Kelas {renderSortIcon('jkKelas')}
                    </th>
                    <th
                      onClick={() => toggleSort('namaSekolah')}
                      className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    >
                      Sekolah {renderSortIcon('namaSekolah')}
                    </th>
                    <th
                      onClick={() => toggleSort('kab')}
                      className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    >
                      Kabupaten / Kota {renderSortIcon('kab')}
                    </th>
                    <th
                      onClick={() => toggleSort('statusKeluarga')}
                      className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    >
                      Status Keluarga {renderSortIcon('statusKeluarga')}
                    </th>
                    <th
                      onClick={() => toggleSort('statusBantuan')}
                      className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    >
                      Jenis Bantuan {renderSortIcon('statusBantuan')}
                    </th>
                    <th
                      onClick={() => toggleSort('mampuBantuan')}
                      className="py-2.5 px-3 font-semibold cursor-pointer whitespace-nowrap select-none hover:bg-[#173B5B] transition-colors"
                    >
                      Mampu Penerima PIP/KIP {renderSortIcon('mampuBantuan')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingAdminStudents ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-600">
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-[#0D6EFD]" />
                          Memuat daftar siswa dari database...
                        </span>
                      </td>
                    </tr>
                  ) : pagedSiswaKm.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-500">
                        Tidak ada data siswa yang sesuai filter ini.
                      </td>
                    </tr>
                  ) : (
                    pagedSiswaKm.map((row, idx) => (
                      <tr
                        key={row.rowId}
                        onClick={() => {
                          const targetSchool = schoolByNpsn.get(row.npsn);
                          if (targetSchool) openDetailModal(targetSchool, 'siswa');
                        }}
                        className={
                          row.isMampuPenerimaBantuan
                            ? 'bg-purple-50/40 hover:bg-purple-50/80 cursor-pointer'
                            : 'hover:bg-sky-50/50 cursor-pointer'
                        }
                      >
                        <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-500">
                          {formatNumber((safeKmPage - 1) * KM_PAGE_SIZE + idx + 1)}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-800">
                          {row.nisn}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900">{row.namaSiswa}</td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {row.jenisKelamin} · {row.kelas}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-medium text-slate-900">{row.namaSekolah}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {row.npsn} · {row.jenjang}
                          </div>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">{row.kabupatenKota}</td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {row.statusKeluarga === 'Mampu' ? (
                            <span
                              className={
                                row.isMampuPenerimaBantuan
                                  ? 'font-semibold text-purple-800'
                                  : 'font-medium text-slate-700'
                              }
                            >
                              Mampu
                            </span>
                          ) : (
                            <span className="text-slate-700">Kurang Mampu</span>
                          )}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {row.statusBantuan === 'PIP' ? (
                            <span className="font-semibold text-emerald-800">Penerima PIP</span>
                          ) : row.statusBantuan === 'KIP' ? (
                            <span className="font-semibold text-[#0D6EFD]">Penerima KIP</span>
                          ) : row.statusKeluarga === 'Mampu' ? (
                            <span className="text-slate-600">Tidak KIP/PIP</span>
                          ) : (
                            <span className="font-semibold text-amber-800">Belum KIP &amp; PIP</span>
                          )}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {row.isMampuPenerimaBantuan ? (
                            <span className="font-semibold text-purple-700">
                              Ya ({row.statusBantuan})
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Kontrol Paginasi server-side agar 50.000+ baris langsung tampil instan */}
            {!loadingAdminStudents && kmServerFilteredTotal > KM_PAGE_SIZE && (
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span className="font-mono tabular-nums">
                  Menampilkan{' '}
                  <strong>{formatNumber((safeKmPage - 1) * KM_PAGE_SIZE + 1)}</strong>–
                  <strong>
                    {formatNumber(Math.min(safeKmPage * KM_PAGE_SIZE, kmServerFilteredTotal))}
                  </strong>{' '}
                  dari <strong>{formatNumber(kmServerFilteredTotal)}</strong> siswa
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeKmPage <= 1}
                    onClick={() => setKmPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-40"
                  >
                    Sebelumnya
                  </button>
                  <span className="px-2 font-mono tabular-nums text-slate-700">
                    Hal {formatNumber(safeKmPage)} / {formatNumber(kmTotalPages)}
                  </span>
                  <button
                    type="button"
                    disabled={safeKmPage >= kmTotalPages}
                    onClick={() => setKmPage((p) => Math.min(kmTotalPages, p + 1))}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-40"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* MODAL DAFTAR SEKOLAH PER KABUPATEN/KOTA */}
      <KabupatenSchoolsModal
        kabupatenKota={activeKabModalData?.kabupatenKota || null}
        viewMode={selectedKabModalMode}
        onViewModeChange={setSelectedKabModalMode}
        schools={activeKabModalData?.schools || []}
        masterSchools={
          activeKabModalData
            ? masterSchools.filter((m) => m.kabupatenKota === activeKabModalData.kabupatenKota)
            : []
        }
        patokanCount={activeKabModalData?.patokan || 0}
        isAdmin={isAdmin}
        onClose={() => setSelectedKabModal(null)}
        onOpenDetail={(rec) => {
          setSelectedKabModal(null);
          openDetailModal(rec, selectedKabModalMode === 'ruang' ? 'gedung' : 'rekapSiswa');
        }}
        onEditSchool={(jenjang, npsn) => {
          setSelectedKabModal(null);
          onOpenForm(jenjang, npsn);
        }}
        onChatSchool={
          isAdmin
            ? (school) => {
                setSelectedKabModal(null);
                const live = onlineByNpsn.get(school.npsn);
                onChatOperator({
                  npsn: school.npsn,
                  namaSekolah: school.namaSekolah,
                  jenjang: school.jenjang,
                  kabupatenKota: school.kabupatenKota,
                  activity: live?.activity || 'online',
                  currentSection: live?.currentSection || '',
                  sessionId: live?.sessionId || '',
                  lastActiveMs: live?.lastActiveMs || Date.now(),
                });
              }
            : undefined
        }
        onDeleteSchool={isAdmin ? onDeleteSchool : undefined}
      />

      {/* MODAL DETAIL LENGKAP SEKOLAH */}
      <SchoolDetailModal
        record={activeDetailRecord}
        initialSubTab={detailInitialTab}
        isAdmin={isAdmin}
        isPresentationMode={isPresentationMode || isOperatorInputLocked}
        activeOperatorNpsn={activeOperatorNpsn}
        onClose={() => setDetailSchoolNpsn(null)}
        onEditSchool={(jenjang, npsn) => {
          setDetailSchoolNpsn(null);
          onOpenForm(jenjang, npsn);
        }}
        onChatSchool={
          isAdmin
            ? (school) => {
                setDetailSchoolNpsn(null);
                const live = onlineByNpsn.get(school.npsn);
                onChatOperator({
                  npsn: school.npsn,
                  namaSekolah: school.namaSekolah,
                  jenjang: school.jenjang,
                  kabupatenKota: school.kabupatenKota,
                  activity: live?.activity || 'online',
                  currentSection: live?.currentSection || '',
                  sessionId: live?.sessionId || '',
                  lastActiveMs: live?.lastActiveMs || Date.now(),
                });
              }
            : undefined
        }
        onDeleteSchool={onDeleteSchool}
      />

      {/* MODAL KONFIRMASI HAPUS DATA SEKOLAH (KHUSUS ADMIN) */}
      {isAdmin && deleteSchoolTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => {
            if (!deletingSchool) setDeleteSchoolTarget(null);
          }}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-red-600 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <h3 className="text-sm font-bold">Konfirmasi Hapus Data Sekolah</h3>
              </div>
              <button
                type="button"
                disabled={deletingSchool}
                onClick={() => setDeleteSchoolTarget(null)}
                className="p-1 text-white/80 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm text-slate-700">
              <p>
                Anda yakin ingin menghapus seluruh data laporan sekolah berikut dari database
                portal?
              </p>
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs space-y-1">
                <div className="font-bold text-slate-900">{deleteSchoolTarget.namaSekolah}</div>
                <div className="font-mono text-red-800">
                  NPSN: {deleteSchoolTarget.npsn} · {deleteSchoolTarget.jenjang}
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Seluruh data identitas, daftar siswa individu, gedung, peralatan, usulan, dan
                ekstrakurikuler sekolah ini akan terhapus permanen.
              </p>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingSchool}
                onClick={() => setDeleteSchoolTarget(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingSchool}
                onClick={async () => {
                  const target = deleteSchoolTarget;
                  if (!target) return;
                  setDeletingSchool(true);
                  try {
                    await onDeleteSchool(target.npsn);
                    setDeleteSchoolTarget(null);
                    setBannerMsg(
                      `Data laporan ${target.namaSekolah} (NPSN ${target.npsn}) berhasil dihapus dari database.`
                    );
                  } catch (err) {
                    setBannerMsg(
                      err instanceof Error
                        ? `Gagal menghapus sekolah: ${err.message}`
                        : 'Gagal menghapus data sekolah.'
                    );
                  } finally {
                    setDeletingSchool(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50"
              >
                {deletingSchool ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                {deletingSchool ? 'Menghapus...' : 'Ya, Hapus Sekolah'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DATABASE SATUAN PENDIDIKAN (KHUSUS ADMIN) */}
      <MasterPatokanModal
        open={isAdmin && patokanModalOpen}
        initialTab={patokanInitialTab}
        masterSchools={masterSchools}
        isCustomMaster={isCustomMaster}
        reportedSchools={schools}
        onClose={() => setPatokanModalOpen(false)}
        onMasterUpdated={(msg) => {
          onMasterSchoolsUpdated();
          setBannerMsg(msg);
        }}
        onOpenForm={(jenjang, npsn) => {
          setPatokanModalOpen(false);
          onOpenForm(jenjang, npsn);
        }}
      />

      {/* MODAL SINKRONISASI GOOGLE SHEETS (KHUSUS ADMIN) */}
      <GoogleSheetsSyncModal
        open={isAdmin && sheetsModalOpen}
        schools={schools}
        masterSchools={masterSchools}
        onClose={() => setSheetsModalOpen(false)}
        onPortalDataSynced={async (msg) => {
          await onRefresh();
          setBannerMsg(msg);
        }}
        onMasterSchoolsSynced={(msg) => {
          onMasterSchoolsUpdated();
          setBannerMsg(msg);
        }}
      />

      {/* MODAL DAFTAR AKUN & RESET SANDI OPERATOR + GANTI PIN ADMIN (KHUSUS ADMIN) */}
      <AdminPasswordModal
        open={isAdmin && adminPasswordModalOpen}
        schools={schools}
        masterSchools={masterSchools}
        authUser={authUser}
        onSignInGoogle={onSignInGoogle}
        onClose={() => setAdminPasswordModalOpen(false)}
        onPasswordChanged={async (msg) => {
          await onRefresh();
          setBannerMsg(msg);
        }}
      />

      {/* MODAL LOGIN ADMIN & MODE PRESENTASI (SANDI SERVER + OPSI GOOGLE) */}
      {pinModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => {
            if (!pinBusy && !googleAuthBusy) setPinModalOpen(false);
          }}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#1F4E78] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4" />
                <h3 className="text-sm font-bold">Login Admin &amp; Mode Presentasi</h3>
              </div>
              <button
                type="button"
                disabled={pinBusy || googleAuthBusy}
                onClick={() => setPinModalOpen(false)}
                className="text-white/80 hover:text-white disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Masuk <strong>tanpa akun Google</strong> menggunakan{' '}
                <strong>Sandi Admin Penuh</strong> (kelola semua data &amp; operator) atau{' '}
                <strong>Sandi Presentasi</strong> (baca saja, aman di laptop pimpinan). Sesi
                otomatis berakhir saat tab ditutup.
              </p>

              {pinError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {pinError}
                </div>
              )}

              {loadingAdminAuthStatus ? (
                <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1F4E78]" />
                  Memeriksa status sandi server...
                </div>
              ) : adminAuthStatus?.requiresInitialSetup ? (
                <form
                  onSubmit={(e) => void handleInitialAdminSetupSubmit(e)}
                  className="space-y-3"
                >
                  <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-[#1F4E78] leading-relaxed">
                    <strong>Pengaturan Awal Sandi:</strong> Belum ada sandi admin yang diatur di
                    server. Silakan buat <strong>Sandi Admin Penuh</strong> dan (opsional){' '}
                    <strong>Sandi Presentasi</strong> sekarang.
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sandi Admin Penuh (Min. 6 Karakter)
                    </label>
                    <input
                      type={showPinInput ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={setupAdminPass}
                      onChange={(e) => {
                        setSetupAdminPass(e.target.value);
                        setPinError(null);
                      }}
                      placeholder="Buat sandi admin penuh..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ulangi Sandi Admin Penuh
                    </label>
                    <input
                      type={showPinInput ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={setupAdminConfirm}
                      onChange={(e) => {
                        setSetupAdminConfirm(e.target.value);
                        setPinError(null);
                      }}
                      placeholder="Ketik ulang sandi admin penuh..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sandi Presentasi / Pimpinan — Baca Saja (Opsional)
                    </label>
                    <input
                      type={showPinInput ? 'text' : 'password'}
                      value={setupPresentationPass}
                      onChange={(e) => {
                        setSetupPresentationPass(e.target.value);
                        setPinError(null);
                      }}
                      placeholder="Buat sandi khusus presentasi (berbeda dari admin)..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showPinInput}
                      onChange={(e) => setShowPinInput(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Tampilkan sandi
                  </label>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={pinBusy}
                      onClick={() => setPinModalOpen(false)}
                      className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={pinBusy}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] disabled:opacity-60 rounded-lg"
                    >
                      {pinBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Simpan &amp; Masuk Admin
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={(e) => void handleAdminPinSubmit(e)} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sandi Admin Penuh / Sandi Presentasi
                    </label>
                    <div className="relative">
                      <input
                        type={showPinInput ? 'text' : 'password'}
                        required
                        autoFocus
                        autoComplete="current-password"
                        value={pinInput}
                        onChange={(e) => {
                          setPinInput(e.target.value);
                          setPinError(null);
                        }}
                        placeholder="Masukkan sandi admin atau sandi presentasi..."
                        className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPinInput((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                        aria-label={showPinInput ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                      >
                        {showPinInput ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={pinBusy}
                      onClick={() => setPinModalOpen(false)}
                      className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={pinBusy}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] disabled:opacity-60 rounded-lg"
                    >
                      {pinBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <KeyRound className="w-3.5 h-3.5" />
                      )}
                      {pinBusy ? 'Memverifikasi...' : 'Masuk dengan Sandi'}
                    </button>
                  </div>
                </form>
              )}

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-slate-200" />
                <span className="px-2.5 text-[11px] text-slate-400">
                  opsi alternatif (untuk Sync Google Sheets)
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                disabled={googleAuthBusy || pinBusy}
                onClick={() => void handleAdminGoogleSignIn()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#1F4E78] bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors"
              >
                {googleAuthBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5" />
                )}
                {googleAuthBusy ? 'Menghubungkan Akun...' : 'Masuk dengan Google Admin'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pengaturan Mode Maintenance (Khusus Admin Dinas) */}
      {isAdmin && maintenanceModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => {
            if (!maintSaving) setMaintenanceModalOpen(false);
          }}
        >
          <div
            className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#1F4E78] text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Wrench className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    Pengaturan Mode Maintenance Portal
                  </h3>
                  <p className="text-[11px] text-blue-100/90 truncate">
                    Tutup sementara input operator sekolah secara real-time di semua perangkat
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={maintSaving}
                onClick={() => setMaintenanceModalOpen(false)}
                className="text-white/80 hover:text-white disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveMaintenance(e)} className="p-5 space-y-4">
              {maintError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {maintError}
                </div>
              )}

              {/* Saklar Aktif / Nonaktif */}
              <div
                className={`p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                  maintDraftEnabled
                    ? 'bg-amber-50 border-amber-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {maintDraftEnabled
                      ? 'Mode Maintenance: AKTIF (Input Operator Ditutup)'
                      : 'Mode Maintenance: Nonaktif (Normal)'}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {maintDraftEnabled
                      ? 'Operator tidak dapat login, membuka formulir, atau menyimpan perubahan ke database. Admin Dinas tetap bebas mengakses dan mengedit seluruh data.'
                      : 'Seluruh operator sekolah dapat login dan menginput/memperbarui data secara normal.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={maintDraftEnabled}
                  onClick={() => setMaintDraftEnabled((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/40 ${
                    maintDraftEnabled ? 'bg-amber-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                      maintDraftEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Judul Pengumuman Maintenance
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={maintDraftTitle}
                    onChange={(e) => setMaintDraftTitle(e.target.value)}
                    placeholder="Contoh: Sistem Sedang Dalam Pemeliharaan"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pesan Pemberitahuan untuk Operator Sekolah
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={600}
                    value={maintDraftMessage}
                    onChange={(e) => setMaintDraftMessage(e.target.value)}
                    placeholder="Jelaskan alasan penutupan sementara atau informasi penting bagi operator..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none resize-y"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Perkiraan Selesai / Dibuka Kembali{' '}
                    <span className="font-normal text-slate-400">(opsional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={maintDraftEstimate}
                    onChange={(e) => setMaintDraftEstimate(e.target.value)}
                    placeholder="Contoh: Senin, 18 Mei 2026 pukul 08.00 WITA"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                  />
                </div>
              </div>

              {!hasFullServerAdminAuth && (
                <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-[11px] text-[#1F4E78]">
                  Saat klik <strong>Simpan Pengaturan</strong>, sistem akan memverifikasi sesi Admin
                  terlebih dahulu agar perubahan tersimpan aman di database cloud.
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={maintSaving}
                  onClick={() => setMaintenanceModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={maintSaving}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg shadow-xs disabled:opacity-60 transition-colors ${
                    maintDraftEnabled
                      ? 'bg-amber-700 hover:bg-amber-800'
                      : 'bg-[#1F4E78] hover:bg-[#163A59]'
                  }`}
                >
                  {maintSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wrench className="w-3.5 h-3.5" />
                  )}
                  {maintSaving
                    ? 'Menyimpan...'
                    : maintDraftEnabled
                      ? 'Aktifkan Mode Maintenance'
                      : 'Simpan & Buka Akses Operator'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pengaturan Mode Penarikan Data (Khusus Admin Dinas) */}
      {isAdmin && dataPullModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => {
            if (!dataPullSaving) setDataPullModalOpen(false);
          }}
        >
          <div
            className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#1F4E78] text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Database className="w-4 h-4 text-indigo-200 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    Pengaturan Mode Penarikan Data
                  </h3>
                  <p className="text-[11px] text-blue-100/90 truncate">
                    Kunci pengisian data operator saat Dinas melakukan penarikan &amp; rekapitulasi
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={dataPullSaving}
                onClick={() => setDataPullModalOpen(false)}
                className="text-white/80 hover:text-white disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveDataPullMode(e)} className="p-5 space-y-4">
              {dataPullError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {dataPullError}
                </div>
              )}

              {/* Saklar Aktif / Nonaktif */}
              <div
                className={`p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                  dataPullDraftEnabled
                    ? 'bg-indigo-50 border-indigo-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {dataPullDraftEnabled
                      ? 'Mode Penarikan Data: AKTIF (Operator Tidak Dapat Mengisi)'
                      : 'Mode Penarikan Data: Nonaktif (Normal)'}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {dataPullDraftEnabled
                      ? 'Operator sekolah tidak dapat lagi mengisi, mengedit, atau menyimpan data sekolah. Admin Dinas tetap bebas mengakses, export Excel, dan sinkronisasi.'
                      : 'Seluruh operator sekolah dapat login dan mengisi/memperbarui data secara normal.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={dataPullDraftEnabled}
                  onClick={() => setDataPullDraftEnabled((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                    dataPullDraftEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                      dataPullDraftEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Judul Pemberitahuan Penarikan Data
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={dataPullDraftTitle}
                    onChange={(e) => setDataPullDraftTitle(e.target.value)}
                    placeholder="Contoh: Mode Penarikan Data Sedang Berlangsung"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pesan untuk Operator Sekolah
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={600}
                    value={dataPullDraftMessage}
                    onChange={(e) => setDataPullDraftMessage(e.target.value)}
                    placeholder="Informasi bahwa pengisian data ditutup sementara karena proses penarikan/rekapitulasi data Dinas..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 outline-none resize-y"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Perkiraan Selesai / Dibuka Kembali{' '}
                    <span className="font-normal text-slate-400">(opsional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={dataPullDraftEstimate}
                    onChange={(e) => setDataPullDraftEstimate(e.target.value)}
                    placeholder="Contoh: Rabu, 23 Desember 2026 pukul 16.00 WITA"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 outline-none"
                  />
                </div>
              </div>

              {!hasFullServerAdminAuth && (
                <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-[11px] text-[#1F4E78]">
                  Saat klik <strong>Simpan Pengaturan</strong>, sistem akan memverifikasi sesi Admin
                  terlebih dahulu agar perubahan tersimpan aman di database cloud.
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={dataPullSaving}
                  onClick={() => setDataPullModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={dataPullSaving}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg shadow-xs disabled:opacity-60 transition-colors ${
                    dataPullDraftEnabled
                      ? 'bg-indigo-700 hover:bg-indigo-800'
                      : 'bg-[#1F4E78] hover:bg-[#163A59]'
                  }`}
                >
                  {dataPullSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Database className="w-3.5 h-3.5" />
                  )}
                  {dataPullSaving
                    ? 'Menyimpan...'
                    : dataPullDraftEnabled
                      ? 'Aktifkan Mode Penarikan Data'
                      : 'Simpan & Buka Akses Operator'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pengaturan Running Text Pengumuman Operator Multi-Baris (Khusus Admin Dinas) */}
      {isAdmin && announcementModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => {
            if (!annSaving) setAnnouncementModalOpen(false);
          }}
        >
          <div
            className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#1F4E78] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Megaphone className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    Pengaturan Pengumuman Running Text Operator
                  </h3>
                  <p className="text-[11px] text-blue-100/90 truncate">
                    Tambahkan lebih dari 1 baris pengumuman &amp; atur status aktif/nonaktif tiap barisnya
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={annSaving}
                onClick={() => setAnnouncementModalOpen(false)}
                className="text-white/80 hover:text-white disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveAnnouncement(e)}
              className="p-5 space-y-4 overflow-y-auto flex-1"
            >
              {annError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {annError}
                </div>
              )}

              {/* Saklar Utama Semua Pengumuman */}
              <div
                className={`p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                  annDraftEnabled
                    ? 'bg-amber-50 border-amber-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {annDraftEnabled
                      ? 'Status Utama Pengumuman: AKTIF'
                      : 'Status Utama Pengumuman: Nonaktif (Semua Disembunyikan)'}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {annDraftEnabled
                      ? 'Setiap baris yang saklarnya AKTIF di bawah akan tampil berurutan di halaman Login & Form Operator.'
                      : 'Seluruh baris pengumuman sementara disembunyikan tanpa menghapus teks yang sudah Anda tulis.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={annDraftEnabled}
                  onClick={() => setAnnDraftEnabled((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/40 ${
                    annDraftEnabled ? 'bg-amber-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                      annDraftEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Daftar Baris Pengumuman */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Daftar Baris Pengumuman ({annDraftItems.length})
                  </h4>
                  <button
                    type="button"
                    disabled={annDraftItems.length >= 15}
                    onClick={handleAddAnnouncementRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1F4E78] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Baris Pengumuman
                  </button>
                </div>

                {annDraftItems.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center text-xs text-slate-500">
                    Belum ada baris pengumuman. Klik <strong>Tambah Baris Pengumuman</strong> untuk membuat pesan baru.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {annDraftItems.map((item, index) => (
                      <div
                        key={item.id}
                        className={`p-3.5 rounded-xl border space-y-2.5 transition-colors ${
                          item.enabled
                            ? 'bg-white border-amber-300/80 shadow-xs'
                            : 'bg-slate-50/80 border-slate-200 opacity-80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-slate-700 font-mono">
                              Baris #{index + 1}
                            </span>
                            <span
                              className={`text-[11px] font-semibold ${
                                item.enabled ? 'text-amber-800' : 'text-slate-500'
                              }`}
                            >
                              {item.enabled ? 'Aktif (Tampil)' : 'Nonaktif (Disembunyikan)'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={item.enabled}
                              title={item.enabled ? 'Nonaktifkan baris ini' : 'Aktifkan baris ini'}
                              onClick={() =>
                                handleUpdateAnnouncementRow(item.id, { enabled: !item.enabled })
                              }
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/40 ${
                                item.enabled ? 'bg-amber-600' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                                  item.enabled ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>

                            <button
                              type="button"
                              title="Hapus baris pengumuman ini"
                              onClick={() => handleRemoveAnnouncementRow(item.id)}
                              className="inline-flex items-center justify-center p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Label Badge
                            </label>
                            <input
                              type="text"
                              maxLength={30}
                              value={item.label}
                              onChange={(e) =>
                                handleUpdateAnnouncementRow(item.id, { label: e.target.value })
                              }
                              placeholder="Contoh: Pengumuman / Batas Waktu"
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none bg-white"
                            />
                          </div>
                          <div className="sm:col-span-8">
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[11px] font-semibold text-slate-600">
                                Isi Pesan Running Text
                              </label>
                              <span className="text-[10px] font-mono text-slate-400">
                                {item.message.length}/1000
                              </span>
                            </div>
                            <textarea
                              rows={2}
                              maxLength={1000}
                              value={item.message}
                              onChange={(e) =>
                                handleUpdateAnnouncementRow(item.id, { message: e.target.value })
                              }
                              placeholder="Tulis isi pengumuman untuk baris ini..."
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none resize-y bg-white"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pratinjau Langsung Semua Baris Aktif */}
              {annDraftEnabled &&
                annDraftItems.some((it) => it.enabled && it.message.trim().length > 0) && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Pratinjau Tampilan di Halaman Operator (
                      {
                        annDraftItems.filter((it) => it.enabled && it.message.trim().length > 0)
                          .length
                      }{' '}
                      baris aktif):
                    </p>
                    <AnnouncementTicker
                      compact
                      config={{
                        enabled: annDraftEnabled,
                        label: 'Pengumuman',
                        message: '',
                        items: annDraftItems,
                        updatedAt: '',
                      }}
                    />
                  </div>
                )}

              {!hasFullServerAdminAuth && (
                <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-[11px] text-[#1F4E78]">
                  Saat klik <strong>Simpan Pengumuman</strong>, sistem akan memverifikasi sesi Admin
                  terlebih dahulu agar perubahan tersimpan aman di database cloud.
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={annSaving}
                  onClick={() => setAnnouncementModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={annSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] rounded-lg shadow-xs disabled:opacity-60 transition-colors"
                >
                  {annSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Megaphone className="w-3.5 h-3.5" />
                  )}
                  {annSaving ? 'Menyimpan...' : 'Simpan Pengumuman'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pantau Operator Online & Sedang Menginput (Admin & Mode Presentasi — Tanpa Wajib Google) */}
      {canViewAdminData && (
        <OnlineOperatorsModal
          open={onlineModalOpen}
          onClose={() => setOnlineModalOpen(false)}
          onlineOperators={onlineOperators}
          loading={loadingOnlineOperators}
          lastCheckedMs={onlineLastCheckedMs}
          errorMsg={onlineErrorMsg}
          onRefresh={() => void onRefreshOnlineOperators()}
          isAdmin={isAdmin}
          isPresentationMode={isPresentationMode}
          onOpenSchoolForm={isAdmin ? (jenjang, npsn) => onOpenForm(jenjang, npsn) : undefined}
          onOpenSchoolDetail={(npsn) => {
            const clean = npsn.replace(/\D/g, '');
            const found =
              schoolByNpsn.get(npsn) ||
              schools.find((s) => s.npsn.replace(/\D/g, '') === clean);
            if (found) openDetailModal(found, 'identitas');
          }}
          onChatOperator={isAdmin ? onChatOperator : undefined}
          savedSchoolNpsns={savedSchoolNpsns}
        />
      )}

      {/* Modal Export Seluruh Database ke Excel Multi-Sheet (.xlsx) — Admin & Mode Presentasi */}
      {canViewAdminData && (
        <DatabaseExportModal
          open={dbExportModalOpen}
          onClose={() => setDbExportModalOpen(false)}
          schools={schools}
          masterSchools={masterSchools}
          canExportDatabase={canViewAdminData}
          googleAuthBusy={googleAuthBusy}
          onConnectGoogleAdmin={async () => {
            await handleAdminGoogleSignIn();
          }}
        />
      )}
    </div>
  );
}


