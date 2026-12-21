import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  BarChart3,
  ClipboardEdit,
  Database,
  Eye,
  GraduationCap,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  Search,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import {
  auth,
  isVerifiedAdminGoogleUser,
  signInAdminWithGoogleSheets,
  signInWithGoogleWorkspace,
  signOutApp,
} from './firebase';
import {
  clearAdminAuthToken,
  ClientAdminRole,
  getAdminTokenRole,
} from './services/portalApiClient';
import { Jenjang, JENJANG_LIST, NormalizedMasterSchool, PortalSchoolRecord } from './types/portal';
import {
  AnnouncementConfig,
  clearOperatorSession,
  DataPullModeConfig,
  DEFAULT_ANNOUNCEMENT_CONFIG,
  DEFAULT_DATA_PULL_MODE_CONFIG,
  DEFAULT_MAINTENANCE_CONFIG,
  deletePortalSchool,
  fetchActiveOperatorPresence,
  fetchAdminOnlineStatus,
  getActiveMasterSchools,
  getSavedOperatorSession,
  isCustomMasterPatokanActive,
  listPortalSchools,
  loadMasterSchoolsFromCloud,
  MaintenanceConfig,
  OperatorPresenceActivity,
  OperatorPresenceRecord,
  OperatorSession,
  reportAdminPresence,
  reportOperatorPresence,
  saveOperatorSession,
  subscribeAnnouncementConfig,
  subscribeDataPullModeConfig,
  subscribeMaintenanceConfig,
} from './services/portalDataService';
import { ChatAdminWidget, ChatTargetOperator } from './components/portal/ChatAdminWidget';
import { DashboardRekapPage } from './components/portal/DashboardRekapPage';
import { FormOperatorPage } from './components/portal/FormOperatorPage';
import { LoginOperatorPage } from './components/portal/LoginOperatorPage';
import { MaintenanceView } from './components/portal/MaintenanceView';
import { OnlineOperatorsModal } from './components/portal/OnlineOperatorsModal';
import { PortalLoadingOverlay } from './components/portal/PortalLoadingOverlay';
import { SchoolDetailModal } from './components/portal/SchoolDetailModal';

type PortalPageMode = 'login' | 'dashboard' | 'form';

interface RouteState {
  page: PortalPageMode;
  jenjang?: Jenjang;
  npsn?: string;
}

function parseUrlRoute(hasOperatorSession: boolean, hasAdmin: boolean): RouteState {
  if (typeof window === 'undefined') {
    return { page: 'login' };
  }
  const params = new URLSearchParams(window.location.search);
  const rawPage = (params.get('page') || '').toLowerCase();

  const rawJenjang = (params.get('jenjang') || '').toUpperCase() as Jenjang;
  const jenjang = JENJANG_LIST.includes(rawJenjang) ? rawJenjang : undefined;

  const rawNpsn = (params.get('npsn') || '').replace(/\D/g, '').slice(0, 8);
  const npsn = rawNpsn.length > 0 ? rawNpsn : undefined;

  if (rawPage === 'dashboard') {
    return { page: 'dashboard' };
  }
  if (rawPage === 'form') {
    if (hasAdmin || hasOperatorSession) {
      return { page: 'form', jenjang, npsn };
    }
    return { page: 'login' };
  }
  if (rawPage === 'login') {
    return { page: 'login' };
  }

  // Default awal: jika sudah login Admin -> Dashboard; jika sudah login Operator -> Form; selain itu -> Halaman Login!
  if (hasAdmin) return { page: 'dashboard' };
  if (hasOperatorSession) return { page: 'form' };
  return { page: 'login' };
}

function syncUrlQuery(route: RouteState, replace = false): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams();
  params.set('page', route.page);
  if (route.page === 'form') {
    if (route.jenjang) params.set('jenjang', route.jenjang);
    if (route.npsn) params.set('npsn', route.npsn);
  }
  const nextUrl = `${window.location.pathname}?${params.toString()}`;
  try {
    if (replace) {
      window.history.replaceState(null, '', nextUrl);
    } else {
      window.history.pushState(null, '', nextUrl);
    }
  } catch {
    // Abaikan jika pembatasan history di lingkungan iframe tertentu
  }
}

export function App() {
  const [operatorSession, setOperatorSession] = useState<OperatorSession | null>(() =>
    getSavedOperatorSession()
  );
  const [isDefaultOperatorPassword, setIsDefaultOperatorPassword] = useState(false);

  const [authUser, setAuthUser] = useState<User | null>(() => auth.currentUser);
  const [passwordAdminRole, setPasswordAdminRole] = useState<ClientAdminRole | null>(() =>
    getAdminTokenRole()
  );

  const isVerifiedAdminGoogle = isVerifiedAdminGoogleUser(authUser);
  const adminRole: ClientAdminRole | null = isVerifiedAdminGoogle ? 'admin' : passwordAdminRole;
  const isAdmin = adminRole === 'admin';
  const isPresentationMode = adminRole === 'viewer';
  const hasAdminViewAccess = isAdmin || isPresentationMode;

  const [route, setRoute] = useState<RouteState>(() =>
    parseUrlRoute(
      Boolean(getSavedOperatorSession()),
      isVerifiedAdminGoogleUser(auth.currentUser) || Boolean(getAdminTokenRole())
    )
  );
  const [formLaunchKey, setFormLaunchKey] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [operatorOnlineModalOpen, setOperatorOnlineModalOpen] = useState(false);
  const [chatTargetOperator, setChatTargetOperator] = useState<ChatTargetOperator | null>(null);
  const [adminChatStats, setAdminChatStats] = useState<{ unreadCount: number; openCount: number }>({
    unreadCount: 0,
    openCount: 0,
  });
  const [openCreateSchoolNonce, setOpenCreateSchoolNonce] = useState(0);
  const [openBroadcastNonce, setOpenBroadcastNonce] = useState(0);
  const [schools, setSchools] = useState<PortalSchoolRecord[]>([]);
  const [masterSchools, setMasterSchools] = useState<NormalizedMasterSchool[]>(() =>
    getActiveMasterSchools()
  );
  const [isCustomMaster, setIsCustomMaster] = useState<boolean>(() =>
    isCustomMasterPatokanActive()
  );
  const [maintenance, setMaintenance] = useState<MaintenanceConfig>(() => ({
    ...DEFAULT_MAINTENANCE_CONFIG,
  }));
  const [dataPullMode, setDataPullMode] = useState<DataPullModeConfig>(() => ({
    ...DEFAULT_DATA_PULL_MODE_CONFIG,
  }));
  const [announcement, setAnnouncement] = useState<AnnouncementConfig>(() => ({
    ...DEFAULT_ANNOUNCEMENT_CONFIG,
  }));
  const activeFormSectionRef = useRef<string>('Identitas Sekolah');
  const [activeFormSection, setActiveFormSection] = useState<string>('Identitas Sekolah');
  const [onlineOperators, setOnlineOperators] = useState<OperatorPresenceRecord[]>([]);
  const [loadingOnlineOperators, setLoadingOnlineOperators] = useState(false);
  const [onlineLastCheckedMs, setOnlineLastCheckedMs] = useState<number | null>(null);
  const [onlineErrorMsg, setOnlineErrorMsg] = useState<string | null>(null);
  const [adminOnline, setAdminOnline] = useState(false);
  const [headerSearchQuery, setHeaderSearchQuery] = useState('');
  const [headerSearchOpen, setHeaderSearchOpen] = useState(false);
  const [mobileHeaderSearchOpen, setMobileHeaderSearchOpen] = useState(false);
  const [quickDetailNpsn, setQuickDetailNpsn] = useState<string | null>(null);
  const headerSearchBoxRef = useRef<HTMLDivElement | null>(null);
  const mobileHeaderSearchRef = useRef<HTMLDivElement | null>(null);
  const savedSchoolNpsns = useMemo(() => new Set(schools.map((s) => s.npsn)), [schools]);

  // Hemat kuota pembacaan database cloud: muat daftar semua sekolah hanya saat berada di Dashboard
  const schoolsLoadedRef = useRef(false);
  const schoolsDirtyRef = useRef(false);
  const masterLoadedRef = useRef(false);
  const lastSchoolsLoadedAtRef = useRef(0);

  const reloadMasterSchools = useCallback(async () => {
    const res = await loadMasterSchoolsFromCloud();
    masterLoadedRef.current = true;
    setMasterSchools(res.schools);
    setIsCustomMaster(res.isCustom);
  }, []);

  const [loadingState, setLoadingState] = useState<{
    visible: boolean;
    message: string;
  }>(() => ({
    visible: route.page === 'dashboard',
    message: 'Memuat data portal pendidikan provinsi...',
  }));

  const setGlobalLoading = useCallback((visible: boolean, message = 'Memproses data...') => {
    setLoadingState({ visible, message });
  }, []);

  const loadSchools = useCallback(async (showOverlay = false) => {
    if (showOverlay) {
      setLoadingState({
        visible: true,
        message: 'Menyegarkan data dari database provinsi...',
      });
    }
    const needMaster = !masterLoadedRef.current || showOverlay;
    try {
      let schoolList: PortalSchoolRecord[];
      let masterRes: Awaited<ReturnType<typeof loadMasterSchoolsFromCloud>> | null = null;
      const runFetch = async () => {
        if (needMaster) {
          const [s, m] = await Promise.all([listPortalSchools(), loadMasterSchoolsFromCloud()]);
          schoolList = s;
          masterRes = m;
        } else {
          schoolList = await listPortalSchools();
        }
      };
      try {
        await runFetch();
      } catch {
        // Coba ulang otomatis 1x bila jaringan/server sedang padat
        await new Promise((r) => window.setTimeout(r, 700));
        await runFetch();
      }
      schoolsLoadedRef.current = true;
      schoolsDirtyRef.current = false;
      lastSchoolsLoadedAtRef.current = Date.now();
      setSchools(schoolList!);
      if (masterRes) {
        masterLoadedRef.current = true;
        setMasterSchools((masterRes as Awaited<ReturnType<typeof loadMasterSchoolsFromCloud>>).schools);
        setIsCustomMaster((masterRes as Awaited<ReturnType<typeof loadMasterSchoolsFromCloud>>).isCustom);
      }
    } catch (err) {
      console.error('Gagal memuat data cloud:', err);
    } finally {
      setLoadingState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    }
  }, []);

  // Dengarkan status autentikasi Google (Firebase Auth)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setAuthUser(u);
    });
    return () => unsub();
  }, []);

  // Pantau status Mode Maintenance, Mode Penarikan Data & Running Text Pengumuman secara real-time
  useEffect(() => {
    const unsubMaint = subscribeMaintenanceConfig((cfg) => {
      setMaintenance(cfg);
    });
    const unsubDataPull = subscribeDataPullModeConfig((cfg) => {
      setDataPullMode(cfg);
    });
    const unsubAnn = subscribeAnnouncementConfig((cfg) => {
      setAnnouncement(cfg);
    });
    return () => {
      unsubMaint();
      unsubDataPull();
      unsubAnn();
    };
  }, []);

  const operatorInputLocked = !isAdmin && (maintenance.enabled || dataPullMode.enabled);

  const handleActiveFormSectionChange = useCallback((sectionLabel: string) => {
    const nextLabel = sectionLabel || 'Identitas Sekolah';
    activeFormSectionRef.current = nextLabel;
    setActiveFormSection(nextLabel);
  }, []);

  // Kirim sinyal kehadiran real-time (tiap 30 detik saat tab aktif & langsung saat berpindah tab formulir)
  useEffect(() => {
    if (isAdmin || !operatorSession) return;

    const activity: OperatorPresenceActivity =
      route.page === 'form' && !maintenance.enabled && !dataPullMode.enabled ? 'inputting' : 'online';

    const resolveSection = () =>
      route.page === 'form'
        ? dataPullMode.enabled
          ? 'Mode Penarikan Data'
          : maintenance.enabled
            ? 'Halaman Maintenance'
            : activeFormSection || activeFormSectionRef.current || 'Identitas Sekolah'
        : route.page === 'dashboard'
          ? 'Dashboard Rekap'
          : 'Halaman Portal';

    const sendHeartbeat = (overrideActivity?: OperatorPresenceActivity) => {
      void reportOperatorPresence({
        npsn: operatorSession.npsn,
        namaSekolah: operatorSession.namaSekolah || `Sekolah ${operatorSession.npsn}`,
        jenjang: operatorSession.jenjang,
        kabupatenKota: operatorSession.kabupatenKota || '',
        activity: overrideActivity ?? activity,
        currentSection: overrideActivity === 'offline' ? '' : resolveSection(),
      });
    };

    // Kirim segera saat login, berpindah halaman, atau berpindah tab formulir
    sendHeartbeat();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    }, 30_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };

    const handlePageHide = () => {
      sendHeartbeat('offline');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [isAdmin, operatorSession, route.page, maintenance.enabled, dataPullMode.enabled, activeFormSection]);

  // Fungsi muat daftar operator online (dipakai otomatis oleh polling real-time maupun klik manual)
  // Bisa diakses Admin Penuh (via Sandi maupun Google), Mode Presentasi, maupun Operator aktif!
  const fetchOnlineOperators = useCallback(
    async (silent = false) => {
      const canAsAdmin = hasAdminViewAccess;
      const canAsOperator = !hasAdminViewAccess && Boolean(operatorSession);
      if (!canAsAdmin && !canAsOperator) return;
      if (!silent) {
        setLoadingOnlineOperators(true);
      }
      try {
        const items = await fetchActiveOperatorPresence();
        setOnlineOperators(items);
        setOnlineLastCheckedMs(Date.now());
        setOnlineErrorMsg(null);
      } catch (err) {
        if (!silent) {
          setOnlineErrorMsg(
            err instanceof Error ? err.message : 'Gagal memuat daftar operator online.'
          );
        }
      } finally {
        if (!silent) {
          setLoadingOnlineOperators(false);
        }
      }
    },
    [hasAdminViewAccess, operatorSession]
  );

  const handleRefreshOnlineOperators = useCallback(async () => {
    await fetchOnlineOperators(false);
  }, [fetchOnlineOperators]);

  // Pantau operator online secara real-time otomatis (Admin/Presentasi tiap 8 detik, Operator tiap 20 detik agar hemat egress)
  useEffect(() => {
    const canAsAdmin = hasAdminViewAccess;
    const canAsOperator = !hasAdminViewAccess && Boolean(operatorSession);
    if (!canAsAdmin && !canAsOperator) {
      setOnlineOperators([]);
      setOnlineLastCheckedMs(null);
      setOnlineErrorMsg(null);
      return;
    }

    let cancelled = false;

    const runSync = async (silent: boolean) => {
      if (cancelled) return;
      await fetchOnlineOperators(silent);
    };

    // Untuk operator, beri jeda singkat agar heartbeat kehadiran dirinya sudah tercatat lebih dulu
    const initialTimer = canAsOperator
      ? window.setTimeout(() => {
          void runSync(false);
        }, 700)
      : null;

    if (canAsAdmin) {
      void runSync(false);
    }

    const pollIntervalMs = canAsAdmin ? 8_000 : 20_000;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void runSync(true);
      }
    }, pollIntervalMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void runSync(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      if (initialTimer !== null) window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [hasAdminViewAccess, operatorSession, fetchOnlineOperators]);

  // Kirim status kehadiran Admin Dinas secara real-time (Admin Penuh via Sandi maupun Google)
  useEffect(() => {
    if (!isAdmin) return;

    void reportAdminPresence(true);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void reportAdminPresence(true);
      }
    }, 30_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void reportAdminPresence(true);
      }
    };

    const handlePageHide = () => {
      void reportAdminPresence(false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [isAdmin]);

  // Pantau status Admin Dinas Online dari akun Operator (tiap 15 detik saat tab aktif)
  useEffect(() => {
    if (isAdmin || (!operatorSession && !chatOpen)) {
      setAdminOnline(false);
      return;
    }

    let cancelled = false;

    const checkAdmin = async () => {
      const res = await fetchAdminOnlineStatus();
      if (!cancelled) {
        setAdminOnline(res.adminOnline);
      }
    };

    void checkAdmin();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkAdmin();
      }
    }, 15_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkAdmin();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAdmin, operatorSession, chatOpen]);

  const handleChatOnlineOperator = useCallback((op: OperatorPresenceRecord) => {
    setChatTargetOperator({
      npsn: op.npsn,
      namaSekolah: op.namaSekolah || `Sekolah ${op.npsn}`,
      jenjang: op.jenjang,
      kabupatenKota: op.kabupatenKota,
      activity: op.activity === 'inputting' ? 'inputting' : 'online',
      currentSection: op.currentSection,
    });
    setChatOpen(true);
  }, []);

  const handleSignInGoogle = useCallback(async (): Promise<User | null> => {
    const res = await signInWithGoogleWorkspace();
    setAuthUser(res.user);
    return res.user;
  }, []);

  const handleSignInAdminGoogle = useCallback(async (): Promise<User | null> => {
    if (isVerifiedAdminGoogleUser(auth.currentUser)) {
      setAuthUser(auth.currentUser);
      return auth.currentUser;
    }
    const res = await signInAdminWithGoogleSheets();
    setAuthUser(res.user);
    return res.user;
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    if (isAdmin && !passwordAdminRole) {
      void reportAdminPresence(false);
    }
    await signOutApp();
    setAuthUser(null);
  }, [isAdmin, passwordAdminRole]);

  const handleLogoutAdmin = useCallback(async () => {
    if (isAdmin) {
      void reportAdminPresence(false);
    }
    clearAdminAuthToken();
    setPasswordAdminRole(null);
    try {
      if (auth.currentUser) {
        await signOutApp();
      }
    } catch {
      // Abaikan jika sesi Firebase sudah kosong
    }
    setAuthUser(null);
    setChatOpen(false);
    setChatTargetOperator(null);
    if (route.page === 'form' && !operatorSession) {
      const next: RouteState = { page: 'login' };
      setRoute(next);
      syncUrlQuery(next, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [isAdmin, route.page, operatorSession]);

  // Muat awal & pastikan query ?page=... selalu tersinkronisasi
  useEffect(() => {
    syncUrlQuery(route, true);
    if (route.page === 'dashboard') {
      void loadSchools(false);
    } else if (!masterLoadedRef.current) {
      // Hemat kuota: saat di Login atau Form, cukup muat daftar referensi NPSN (2 dokumen)
      void reloadMasterSchools();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dengarkan navigasi back/forward browser
  useEffect(() => {
    const handlePopState = () => {
      const next = parseUrlRoute(Boolean(operatorSession), isAdmin);
      setRoute(next);
      setFormLaunchKey((k) => k + 1);
      if (next.page === 'dashboard' && (!schoolsLoadedRef.current || schoolsDirtyRef.current)) {
        void loadSchools(true);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [loadSchools, operatorSession, isAdmin]);

  const handleNavigateLogin = useCallback(() => {
    const next: RouteState = { page: 'login' };
    setRoute(next);
    syncUrlQuery(next, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleNavigateDashboard = useCallback(() => {
    const next: RouteState = { page: 'dashboard' };
    setRoute(next);
    syncUrlQuery(next, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (!schoolsLoadedRef.current || schoolsDirtyRef.current) {
      void loadSchools(true);
    } else if (Date.now() - lastSchoolsLoadedAtRef.current >= 45_000) {
      void loadSchools(false);
    }
  }, [loadSchools]);

  const handleOpenForm = useCallback(
    (jenjang?: Jenjang, npsn?: string) => {
      if (!isAdmin && !operatorSession) {
        handleNavigateLogin();
        return;
      }
      const cleanNpsn =
        !isAdmin && operatorSession
          ? operatorSession.npsn
          : npsn
            ? npsn.replace(/\D/g, '').slice(0, 8)
            : undefined;
      const targetJenjang =
        !isAdmin && operatorSession ? operatorSession.jenjang : jenjang;

      const next: RouteState = {
        page: 'form',
        jenjang: targetJenjang,
        npsn: cleanNpsn,
      };
      setRoute(next);
      setFormLaunchKey((k) => k + 1);
      syncUrlQuery(next, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isAdmin, operatorSession, handleNavigateLogin]
  );

  const handleOperatorLoggedIn = useCallback(
    (session: OperatorSession, isDefaultPass: boolean) => {
      setOperatorSession(session);
      setIsDefaultOperatorPassword(isDefaultPass);
      const next: RouteState = {
        page: 'form',
        jenjang: session.jenjang,
        npsn: session.npsn,
      };
      setRoute(next);
      setFormLaunchKey((k) => k + 1);
      syncUrlQuery(next, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleUpdateOperatorSession = useCallback((updated: OperatorSession) => {
    saveOperatorSession(updated);
    setOperatorSession(updated);
  }, []);

  const handleLogoutOperator = useCallback(() => {
    if (operatorSession) {
      void reportOperatorPresence({
        npsn: operatorSession.npsn,
        namaSekolah: operatorSession.namaSekolah || `Sekolah ${operatorSession.npsn}`,
        jenjang: operatorSession.jenjang,
        kabupatenKota: operatorSession.kabupatenKota || '',
        activity: 'offline',
        currentSection: '',
      });
    }
    clearOperatorSession();
    setOperatorSession(null);
    setIsDefaultOperatorPassword(false);
    handleNavigateLogin();
  }, [handleNavigateLogin, operatorSession]);

  const handleAdminLoggedInFromLoginPage = useCallback(
    (role: ClientAdminRole = 'admin') => {
      if (role === 'admin' || role === 'viewer') {
        setPasswordAdminRole(role);
      }
      handleNavigateDashboard();
    },
    [handleNavigateDashboard]
  );

  const handleAdminPasswordSessionChange = useCallback((role: ClientAdminRole | null) => {
    if (!role) {
      clearAdminAuthToken();
    }
    setPasswordAdminRole(role);
  }, []);

  const handleRefresh = useCallback(async () => {
    await loadSchools(true);
  }, [loadSchools]);

  const handleDataChanged = useCallback(
    async (savedRecord?: PortalSchoolRecord) => {
      // Langsung perbarui state lokal Dashboard dengan rekaman terbaru dari server agar status "Sudah Mengirim" langsung tampil tanpa menunggu refresh
      if (savedRecord?.npsn) {
        const cleanSavedNpsn = savedRecord.npsn.replace(/\D/g, '');
        setSchools((prev) => {
          const exists = prev.some((s) => s.npsn.replace(/\D/g, '') === cleanSavedNpsn);
          const next = exists
            ? prev.map((s) => (s.npsn.replace(/\D/g, '') === cleanSavedNpsn ? savedRecord : s))
            : [...prev, savedRecord];
          return next.sort((a, b) => {
            const kabCmp = a.identitas.kabupatenKota.localeCompare(b.identitas.kabupatenKota, 'id');
            if (kabCmp !== 0) return kabCmp;
            return a.identitas.namaSekolah.localeCompare(b.identitas.namaSekolah, 'id');
          });
        });
      }
      // Tandai agar Dashboard tetap menyegarkan daftar lengkap dari server saat dibuka
      schoolsDirtyRef.current = true;
      if (isAdmin) {
        await reloadMasterSchools();
      }
    },
    [isAdmin, reloadMasterSchools]
  );

  const handleOpenCreateSchoolFromAnywhere = useCallback(() => {
    if (!isAdmin) return;
    if (route.page !== 'dashboard') {
      handleNavigateDashboard();
    }
    setOpenCreateSchoolNonce((n) => n + 1);
  }, [isAdmin, route.page, handleNavigateDashboard]);

  const handleDeleteSchool = useCallback(
    async (npsn: string) => {
      setGlobalLoading(true, 'Menghapus data sekolah dari database...');
      try {
        await deletePortalSchool(npsn);
        const data = await listPortalSchools();
        schoolsLoadedRef.current = true;
        schoolsDirtyRef.current = false;
        setSchools(data);
      } finally {
        setGlobalLoading(false);
      }
    },
    [setGlobalLoading]
  );

  const effectiveFormNpsn = !isAdmin && operatorSession ? operatorSession.npsn : route.npsn;
  const effectiveFormJenjang = !isAdmin && operatorSession ? operatorSession.jenjang : route.jenjang;
  const activeChatNpsn = isAdmin
    ? route.page === 'form'
      ? route.npsn
      : undefined
    : operatorSession?.npsn || (route.page === 'form' ? route.npsn : undefined);

  // Tutup dropdown cari sekolah di header saat klik di luar
  useEffect(() => {
    if (!headerSearchOpen && !mobileHeaderSearchOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !headerSearchBoxRef.current?.contains(target) &&
        !mobileHeaderSearchRef.current?.contains(target)
      ) {
        setHeaderSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [headerSearchOpen, mobileHeaderSearchOpen]);

  // Hasil pencarian cepat sekolah di header (Admin, Mode Presentasi, Operator, & Pengunjung)
  const headerSearchMatches = useMemo(() => {
    const raw = headerSearchQuery.trim().toLowerCase();
    if (!raw) return { items: [], total: 0 };
    const tokens = raw.split(/\s+/).filter(Boolean);

    type QuickSearchEntry =
      | {
          kind: 'sudah';
          npsn: string;
          namaSekolah: string;
          jenjang: Jenjang;
          statusSekolah: string;
          kabupatenKota: string;
          rec: PortalSchoolRecord;
          score: number;
        }
      | {
          kind: 'belum';
          npsn: string;
          namaSekolah: string;
          jenjang: Jenjang;
          statusSekolah: string;
          kabupatenKota: string;
          master: NormalizedMasterSchool;
          score: number;
        };

    const byNpsn = new Map<string, PortalSchoolRecord>();
    for (const s of schools) {
      byNpsn.set(s.npsn.replace(/\D/g, ''), s);
    }

    const matched: QuickSearchEntry[] = [];
    const seen = new Set<string>();

    const computeScore = (
      npsn: string,
      nama: string,
      kab: string,
      jenjang: string,
      isSudah: boolean
    ): number | null => {
      const hay = `${npsn} ${nama} ${kab} ${jenjang}`.toLowerCase();
      for (const t of tokens) {
        if (!hay.includes(t)) return null;
      }
      let score = isSudah ? 10 : 0;
      const lowerNama = nama.toLowerCase();
      if (npsn === raw) score += 100;
      else if (npsn.startsWith(raw)) score += 60;
      if (lowerNama === raw) score += 80;
      else if (lowerNama.startsWith(raw)) score += 40;
      else if (lowerNama.includes(raw)) score += 20;
      return score;
    };

    for (const s of schools) {
      const clean = s.npsn.replace(/\D/g, '');
      seen.add(clean);
      const score = computeScore(
        s.npsn,
        s.identitas.namaSekolah,
        s.identitas.kabupatenKota,
        s.identitas.jenjang,
        true
      );
      if (score !== null) {
        matched.push({
          kind: 'sudah',
          npsn: s.npsn,
          namaSekolah: s.identitas.namaSekolah,
          jenjang: s.identitas.jenjang,
          statusSekolah: s.identitas.statusSekolah,
          kabupatenKota: s.identitas.kabupatenKota,
          rec: s,
          score,
        });
      }
    }

    for (const m of masterSchools) {
      const clean = m.npsn.replace(/\D/g, '');
      if (seen.has(clean) || byNpsn.has(clean)) continue;
      seen.add(clean);
      const score = computeScore(m.npsn, m.namaSekolah, m.kabupatenKota, m.jenjang, false);
      if (score !== null) {
        matched.push({
          kind: 'belum',
          npsn: m.npsn,
          namaSekolah: m.namaSekolah,
          jenjang: m.jenjang,
          statusSekolah: m.statusSekolah,
          kabupatenKota: m.kabupatenKota,
          master: m,
          score,
        });
      }
    }

    matched.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.namaSekolah.localeCompare(b.namaSekolah, 'id');
    });

    return {
      items: matched.slice(0, 14),
      total: matched.length,
    };
  }, [headerSearchQuery, schools, masterSchools]);

  const quickDetailRecord = useMemo(() => {
    if (!quickDetailNpsn) return null;
    const clean = quickDetailNpsn.replace(/\D/g, '');
    return schools.find((s) => s.npsn.replace(/\D/g, '') === clean) || null;
  }, [quickDetailNpsn, schools]);

  const handleHeaderSearchFocus = () => {
    setHeaderSearchOpen(true);
    if (!schoolsLoadedRef.current || schoolsDirtyRef.current) {
      void loadSchools(false);
    }
  };

  const canOpenFormForSearchItem = (npsn: string) => {
    if (isAdmin) return true;
    if (!hasAdminViewAccess && operatorSession && !maintenance.enabled && !dataPullMode.enabled) {
      return npsn.replace(/\D/g, '') === operatorSession.npsn.replace(/\D/g, '');
    }
    return false;
  };

  const handleSelectHeaderSearchItem = (
    item: (typeof headerSearchMatches.items)[number],
    action: 'default' | 'form' | 'chat' = 'default'
  ) => {
    setHeaderSearchOpen(false);
    setMobileHeaderSearchOpen(false);
    if (action === 'chat') {
      if (isAdmin) {
        const cleanNpsn = item.npsn.replace(/\D/g, '');
        const live = onlineOperators.find((op) => op.npsn.replace(/\D/g, '') === cleanNpsn);
        handleChatOnlineOperator({
          npsn: item.npsn,
          namaSekolah: item.namaSekolah,
          jenjang: item.jenjang,
          kabupatenKota: item.kabupatenKota,
          activity: live?.activity || 'online',
          currentSection: live?.currentSection || '',
          sessionId: live?.sessionId || '',
          lastActiveMs: live?.lastActiveMs || Date.now(),
        });
      }
      return;
    }
    if (action === 'form') {
      if (canOpenFormForSearchItem(item.npsn)) {
        handleOpenForm(item.jenjang, item.npsn);
      }
      return;
    }
    if (item.kind === 'sudah') {
      setQuickDetailNpsn(item.rec.npsn);
    } else if (canOpenFormForSearchItem(item.npsn)) {
      handleOpenForm(item.jenjang, item.npsn);
    }
  };

  const renderHeaderSearchDropdown = () => {
    if (!headerSearchOpen || !headerSearchQuery.trim()) return null;
    const ownNpsnClean = !hasAdminViewAccess && operatorSession
      ? operatorSession.npsn.replace(/\D/g, '')
      : '';
    return (
      <div className="absolute right-0 top-full mt-1.5 w-[350px] sm:w-[440px] max-w-[94vw] bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50">
        {headerSearchMatches.items.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500">
            Sekolah <strong className="text-slate-700">&ldquo;{headerSearchQuery.trim()}&rdquo;</strong> tidak ditemukan.
          </div>
        ) : (
          <>
            <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
              {headerSearchMatches.items.map((item) => {
                const isOwnSchool =
                  Boolean(ownNpsnClean) && item.npsn.replace(/\D/g, '') === ownNpsnClean;
                const canForm = canOpenFormForSearchItem(item.npsn);
                return (
                  <div
                    key={`${item.kind}-${item.npsn}`}
                    onClick={() => handleSelectHeaderSearchItem(item, 'default')}
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                      item.kind === 'sudah' || canForm
                        ? 'hover:bg-sky-50/70 cursor-pointer'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {item.namaSekolah}
                        </span>
                        {isOwnSchool && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-50 text-[#1F4E78] border border-sky-200 whitespace-nowrap">
                            Sekolah Anda
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${
                            item.kind === 'sudah'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {item.kind === 'sudah' ? 'Sudah Mengirim' : 'Belum Mengirim'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                        {item.npsn} · {item.jenjang} · {item.kabupatenKota}
                      </div>
                    </div>
                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.kind === 'sudah' && (
                        <button
                          type="button"
                          onClick={() => handleSelectHeaderSearchItem(item, 'default')}
                          className="px-2 py-1 text-[11px] font-semibold text-[#1F4E78] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md whitespace-nowrap"
                        >
                          Detail
                        </button>
                      )}
                      {canForm && (
                        <button
                          type="button"
                          onClick={() => handleSelectHeaderSearchItem(item, 'form')}
                          className="px-2 py-1 text-[11px] font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md whitespace-nowrap"
                        >
                          {item.kind === 'sudah' ? 'Form' : 'Input'}
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleSelectHeaderSearchItem(item, 'chat')}
                          title={`Chat dengan ${item.namaSekolah}`}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md whitespace-nowrap transition-colors"
                        >
                          <MessageSquare className="w-3 h-3 shrink-0" />
                          Chat
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>
                Menampilkan <strong>{headerSearchMatches.items.length}</strong> dari{' '}
                <strong>{headerSearchMatches.total}</strong> sekolah
              </span>
              <span>Klik baris untuk lihat detail</span>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-slate-900 flex flex-col">
      {/* Header Instansi Utama (disembunyikan pada halaman Login penuh agar bersih) */}
      {route.page !== 'login' && (
        <header className="sticky top-0 z-30 bg-[#1F4E78] text-white shadow-sm border-b border-[#163A59]">
          <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 py-2.5 sm:py-0 sm:h-16 flex items-center justify-between gap-2.5 sm:gap-4">
            {/* Identitas Instansi */}
            <button
              type="button"
              onClick={handleNavigateDashboard}
              className="flex items-center gap-2.5 sm:gap-3 text-left min-w-0 group focus:outline-none"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0D6EFD] flex items-center justify-center shadow-sm shrink-0 group-hover:bg-[#0B5ED7] transition-colors">
                <GraduationCap className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0 hidden sm:block">
                <h1 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                  Portal Pendataan Pendidikan
                </h1>
                <p className="text-[11px] sm:text-xs text-blue-100/90 truncate">
                  Provinsi Sulawesi Tenggara &bull; SMA &bull; SMK &bull; SLB
                </p>
              </div>
              <div className="min-w-0 sm:hidden">
                <h1 className="text-[12.5px] font-bold tracking-tight text-white leading-tight">
                  Portal Pendataan Pendidikan
                </h1>
                <p className="text-[10px] text-blue-100/90 leading-tight mt-0.5">
                  SMA • SMK • SLB
                </p>
              </div>
            </button>

            {/* Navigasi Utama & Status Akun */}
            <div className="flex items-center gap-2 shrink-0">
              {isAdmin && dataPullMode.enabled && (
                <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/30 border border-indigo-300/45 text-indigo-100 text-xs font-semibold whitespace-nowrap">
                  <Database className="w-3.5 h-3.5" />
                  Penarikan Data Aktif
                </span>
              )}

              {isAdmin && maintenance.enabled && (
                <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/25 border border-amber-300/40 text-amber-100 text-xs font-semibold whitespace-nowrap">
                  <Wrench className="w-3.5 h-3.5" />
                  Maintenance Aktif
                </span>
              )}

              {isAdmin && (
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-100 text-xs font-semibold whitespace-nowrap">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Admin Aktif
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleLogoutAdmin()}
                    title="Keluar dari akun Admin"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 border border-red-300/35 text-red-100 hover:text-white text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Keluar Admin</span>
                    <span className="sm:hidden">Keluar</span>
                  </button>
                </div>
              )}

              {isPresentationMode && (
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-300/40 text-amber-100 text-xs font-semibold whitespace-nowrap">
                    <Eye className="w-3.5 h-3.5" />
                    Mode Presentasi (Baca Saja)
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleLogoutAdmin()}
                    title="Keluar dari Mode Presentasi"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 border border-red-300/35 text-red-100 hover:text-white text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Keluar Presentasi</span>
                    <span className="sm:hidden">Keluar</span>
                  </button>
                </div>
              )}

              {!isAdmin && operatorSession && adminOnline && (
                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  title="Admin Dinas Pendidikan sedang online — klik untuk membuka Chat Admin"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors"
                >
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                  </span>
                  <span className="hidden md:inline">Admin Dinas Online</span>
                  <span className="md:hidden">Admin Online</span>
                </button>
              )}

              {!isAdmin && operatorSession && (
                <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-xs text-blue-50 max-w-[220px]">
                  <span className="font-mono font-semibold text-sky-200 shrink-0">
                    {operatorSession.npsn}
                  </span>
                  <span className="truncate">
                    {operatorSession.namaSekolah || 'Sekolah Baru'}
                  </span>
                  <button
                    type="button"
                    onClick={handleLogoutOperator}
                    title="Keluar akun operator"
                    className="p-1 text-blue-200 hover:text-white rounded shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <nav
                aria-label="Navigasi Mode Portal"
                className="flex items-center bg-[#163A59] p-1 rounded-xl border border-white/10"
              >
                <button
                  type="button"
                  onClick={handleNavigateDashboard}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-sm font-semibold transition-all whitespace-nowrap ${
                    route.page === 'dashboard'
                      ? 'bg-[#0D6EFD] text-white shadow-sm'
                      : 'text-blue-100 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span className="sm:hidden">Dashboard</span>
                  <span className="hidden sm:inline">Dashboard Rekap</span>
                </button>

                {isAdmin || (!isPresentationMode && operatorSession) ? (
                  <button
                    type="button"
                    onClick={() => handleOpenForm(route.jenjang, undefined)}
                    className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-sm font-semibold transition-all whitespace-nowrap ${
                      route.page === 'form'
                        ? operatorInputLocked
                          ? dataPullMode.enabled
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-amber-600 text-white shadow-sm'
                          : 'bg-[#0D6EFD] text-white shadow-sm'
                        : operatorInputLocked
                          ? dataPullMode.enabled
                            ? 'text-indigo-200 hover:text-white hover:bg-white/10'
                            : 'text-amber-200 hover:text-white hover:bg-white/10'
                          : 'text-blue-100 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {operatorInputLocked ? (
                      <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    ) : (
                      <ClipboardEdit className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    )}
                    <span className="sm:hidden">
                      {operatorInputLocked ? 'Terkunci' : 'Form Input'}
                    </span>
                    <span className="hidden sm:inline">
                      {operatorInputLocked
                        ? dataPullMode.enabled
                          ? 'Penarikan Data'
                          : 'Input Ditutup'
                        : 'Form Input Operator'}
                    </span>
                  </button>
                ) : !isPresentationMode ? (
                  <button
                    type="button"
                    onClick={handleNavigateLogin}
                    className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-sm font-semibold text-blue-100 hover:text-white hover:bg-white/10 transition-all whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span className="sm:hidden">Login</span>
                    <span className="hidden sm:inline">Login Operator</span>
                  </button>
                ) : null}
              </nav>

              {/* Kolom Cari Sekolah Cepat di samping navigasi utama (Admin, Presentasi, Operator & Pengunjung) */}
              <div ref={headerSearchBoxRef} className="relative shrink-0">
                  {/* Input desktop/tablet */}
                  <div className="hidden md:flex items-center relative">
                    <Search className="w-3.5 h-3.5 text-blue-200/80 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={headerSearchQuery}
                      onFocus={handleHeaderSearchFocus}
                      onChange={(e) => {
                        setHeaderSearchQuery(e.target.value);
                        setHeaderSearchOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setHeaderSearchOpen(false);
                        } else if (e.key === 'Enter' && headerSearchMatches.items.length > 0) {
                          e.preventDefault();
                          handleSelectHeaderSearchItem(headerSearchMatches.items[0], 'default');
                        }
                      }}
                      placeholder="Cari sekolah / NPSN..."
                      aria-label="Cari sekolah atau NPSN"
                      className="w-40 lg:w-48 xl:w-56 pl-8 pr-7 py-1.5 text-xs rounded-xl bg-[#163A59] border border-white/15 text-white placeholder:text-blue-200/75 focus:bg-white focus:text-slate-900 focus:placeholder:text-slate-400 focus:border-sky-300 outline-none transition-all"
                    />
                    {headerSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderSearchQuery('');
                          setHeaderSearchOpen(false);
                        }}
                        aria-label="Bersihkan pencarian sekolah"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-blue-200 hover:text-white focus:text-slate-600 rounded"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Tombol buka pencarian di layar HP */}
                  <button
                    type="button"
                    onClick={() => {
                      const next = !mobileHeaderSearchOpen;
                      setMobileHeaderSearchOpen(next);
                      if (next) handleHeaderSearchFocus();
                    }}
                    title="Cari sekolah atau NPSN"
                    aria-label="Cari sekolah atau NPSN"
                    className={`md:hidden inline-flex items-center justify-center p-2 rounded-xl border transition-colors ${
                      mobileHeaderSearchOpen || headerSearchQuery
                        ? 'bg-[#0D6EFD] border-sky-300/60 text-white'
                        : 'bg-[#163A59] border-white/15 text-blue-100 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Search className="w-4 h-4" />
                  </button>

                  {/* Dropdown hasil desktop/tablet */}
                  <div className="hidden md:block">{renderHeaderSearchDropdown()}</div>
                </div>
            </div>
          </div>

          {/* Baris Cari Sekolah di layar HP saat tombol kaca pembesar aktif */}
          {mobileHeaderSearchOpen && (
            <div
              ref={mobileHeaderSearchRef}
              className="md:hidden px-3.5 pb-2.5 bg-[#1F4E78] border-t border-white/10"
            >
              <div className="relative pt-2">
                <Search className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-[calc(50%+4px)] -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={headerSearchQuery}
                  onFocus={handleHeaderSearchFocus}
                  onChange={(e) => {
                    setHeaderSearchQuery(e.target.value);
                    setHeaderSearchOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setHeaderSearchOpen(false);
                      setMobileHeaderSearchOpen(false);
                    } else if (e.key === 'Enter' && headerSearchMatches.items.length > 0) {
                      e.preventDefault();
                      handleSelectHeaderSearchItem(headerSearchMatches.items[0], 'default');
                    }
                  }}
                  placeholder="Cari nama sekolah, NPSN, atau kab/kota..."
                  aria-label="Cari sekolah atau NPSN"
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-white text-slate-900 placeholder:text-slate-400 border border-sky-200 outline-none"
                />
                {headerSearchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderSearchQuery('');
                      setHeaderSearchOpen(false);
                    }}
                    aria-label="Bersihkan pencarian"
                    className="absolute right-2.5 top-[calc(50%+4px)] -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                {renderHeaderSearchDropdown()}
              </div>
            </div>
          )}
        </header>
      )}

      {/* Konten Utama */}
      {route.page === 'login' ? (
        <LoginOperatorPage
          masterSchools={masterSchools}
          maintenance={maintenance}
          dataPullMode={dataPullMode}
          announcement={announcement}
          onOperatorLoggedIn={handleOperatorLoggedIn}
          onAdminLoggedIn={handleAdminLoggedInFromLoginPage}
          onSignInGoogle={handleSignInAdminGoogle}
          onNavigateDashboard={handleNavigateDashboard}
          onOpenChat={() => setChatOpen(true)}
        />
      ) : (
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {route.page === 'dashboard' ? (
            <DashboardRekapPage
              schools={schools}
              masterSchools={masterSchools}
              isCustomMaster={isCustomMaster}
              onMasterSchoolsUpdated={() => void reloadMasterSchools()}
              isAdmin={isAdmin}
              isPresentationMode={isPresentationMode}
              adminRole={adminRole}
              activeOperatorNpsn={hasAdminViewAccess ? null : operatorSession?.npsn || null}
              authUser={authUser}
              maintenance={maintenance}
              onMaintenanceUpdated={setMaintenance}
              dataPullMode={dataPullMode}
              onDataPullModeUpdated={setDataPullMode}
              announcement={announcement}
              onAnnouncementUpdated={setAnnouncement}
              onlineOperators={onlineOperators}
              loadingOnlineOperators={loadingOnlineOperators}
              onlineLastCheckedMs={onlineLastCheckedMs}
              onlineErrorMsg={onlineErrorMsg}
              onRefreshOnlineOperators={handleRefreshOnlineOperators}
              onSignInGoogle={handleSignInAdminGoogle}
              onSignOutGoogle={handleSignOutGoogle}
              onAdminPasswordSessionChange={handleAdminPasswordSessionChange}
              onLogoutAdmin={() => void handleLogoutAdmin()}
              onRefresh={handleRefresh}
              onOpenForm={handleOpenForm}
              onOpenChat={() => {
                setChatTargetOperator(null);
                setChatOpen(true);
              }}
              onOpenBroadcast={() => {
                setChatTargetOperator(null);
                setOpenBroadcastNonce((n) => n + 1);
                setChatOpen(true);
              }}
              onChatOperator={handleChatOnlineOperator}
              onDeleteSchool={handleDeleteSchool}
              setGlobalLoading={setGlobalLoading}
              adminChatUnreadCount={adminChatStats.unreadCount}
              adminChatOpenCount={adminChatStats.openCount}
              openCreateSchoolNonce={openCreateSchoolNonce}
            />
          ) : dataPullMode.enabled && !isAdmin ? (
            <MaintenanceView
              config={dataPullMode}
              variant="data_pull"
              operatorSession={operatorSession}
              onNavigateDashboard={handleNavigateDashboard}
              onOpenChat={() => setChatOpen(true)}
              onNavigateLogin={handleNavigateLogin}
              onLogoutOperator={operatorSession ? handleLogoutOperator : undefined}
            />
          ) : maintenance.enabled && !isAdmin ? (
            <MaintenanceView
              config={maintenance}
              variant="maintenance"
              operatorSession={operatorSession}
              onNavigateDashboard={handleNavigateDashboard}
              onOpenChat={() => setChatOpen(true)}
              onNavigateLogin={handleNavigateLogin}
              onLogoutOperator={operatorSession ? handleLogoutOperator : undefined}
            />
          ) : (
            <FormOperatorPage
              key={`form-${formLaunchKey}-${effectiveFormNpsn || 'new'}`}
              initialJenjang={effectiveFormJenjang}
              initialNpsn={effectiveFormNpsn}
              operatorSession={isAdmin ? null : operatorSession}
              isDefaultOperatorPassword={isDefaultOperatorPassword}
              onOperatorSessionUpdated={handleUpdateOperatorSession}
              onLogoutOperator={handleLogoutOperator}
              isAdmin={isAdmin}
              authUser={authUser}
              announcement={announcement}
              onSignInGoogle={handleSignInAdminGoogle}
              onDataChanged={handleDataChanged}
              onNavigateDashboard={handleNavigateDashboard}
              setGlobalLoading={setGlobalLoading}
              onActiveSectionChange={handleActiveFormSectionChange}
            />
          )}
        </main>
      )}

      {/* Footer Instansi */}
      {route.page !== 'login' && (
        <footer className="border-t border-slate-200 bg-white/80 py-4 mt-8 no-print">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <p className="font-medium text-slate-600">
              Portal Pendataan Kondisi Pendidikan &mdash; Provinsi Sulawesi Tenggara (SMA &bull; SMK &bull; SLB)
            </p>
            <p>
              17 Kabupaten / Kota &bull; {masterSchools.length.toLocaleString('id-ID')} Satuan Pendidikan
            </p>
          </div>
        </footer>
      )}

      {/* Kolom Chat Admin Real-Time (Operator & Inbox Admin — Mode Presentasi hanya tampilkan tombol Operator Online) */}
      <ChatAdminWidget
        open={chatOpen}
        onOpenChange={(nextOpen) => {
          setChatOpen(nextOpen);
          if (!nextOpen) setChatTargetOperator(null);
        }}
        isAdmin={isAdmin}
        isPresentationMode={isPresentationMode}
        authUser={authUser}
        onSignInGoogle={handleSignInGoogle}
        masterSchools={masterSchools}
        operatorSession={hasAdminViewAccess ? null : operatorSession}
        targetOperator={isAdmin ? chatTargetOperator : null}
        onClearTargetOperator={() => setChatTargetOperator(null)}
        onlineNpsns={onlineOperators.map((o) => o.npsn)}
        reportedNpsns={schools.map((s) => s.npsn)}
        openBroadcastNonce={openBroadcastNonce}
        adminOnline={adminOnline}
        activeNpsn={activeChatNpsn}
        isFormPage={route.page === 'form'}
        onOpenSchoolForm={handleOpenForm}
        onOpenSchoolDetail={
          isAdmin
            ? (npsn) => {
                setQuickDetailNpsn(npsn);
                void loadSchools(false);
              }
            : undefined
        }
        onAdminInboxStatsChange={setAdminChatStats}
        onOpenCreateSchool={isAdmin ? handleOpenCreateSchoolFromAnywhere : undefined}
        onOpenOnlineOperators={
          hasAdminViewAccess || operatorSession
            ? () => {
                setOperatorOnlineModalOpen(true);
                if (!schoolsLoadedRef.current || schoolsDirtyRef.current) {
                  void loadSchools(false);
                }
              }
            : undefined
        }
      />

      {/* Modal Daftar Operator Online (untuk Admin, Mode Presentasi, & Operator — tanpa perlu login Google) */}
      {(hasAdminViewAccess || Boolean(operatorSession)) && (
        <OnlineOperatorsModal
          open={operatorOnlineModalOpen}
          onClose={() => setOperatorOnlineModalOpen(false)}
          onlineOperators={onlineOperators}
          loading={loadingOnlineOperators}
          lastCheckedMs={onlineLastCheckedMs}
          errorMsg={onlineErrorMsg}
          onRefresh={() => void handleRefreshOnlineOperators()}
          isAdmin={isAdmin}
          isPresentationMode={isPresentationMode}
          currentOperatorNpsn={hasAdminViewAccess ? null : operatorSession?.npsn || null}
          onOpenSchoolForm={isAdmin ? handleOpenForm : undefined}
          onOpenSchoolDetail={(npsn) => {
            setQuickDetailNpsn(npsn);
            if (!schoolsLoadedRef.current || schoolsDirtyRef.current) {
              void loadSchools(false);
            }
          }}
          onChatOperator={isAdmin ? handleChatOnlineOperator : undefined}
          savedSchoolNpsns={savedSchoolNpsns}
        />
      )}

      {/* Modal Detail Sekolah Cepat dari Pencarian Header */}
      {quickDetailRecord && (
        <SchoolDetailModal
          record={quickDetailRecord}
          initialSubTab="identitas"
          isAdmin={isAdmin}
          isPresentationMode={
            isPresentationMode ||
            (!isAdmin &&
              (!operatorSession ||
                quickDetailRecord.npsn.replace(/\D/g, '') !==
                  operatorSession.npsn.replace(/\D/g, '') ||
                maintenance.enabled ||
                dataPullMode.enabled))
          }
          activeOperatorNpsn={hasAdminViewAccess ? null : operatorSession?.npsn || null}
          onClose={() => setQuickDetailNpsn(null)}
          onEditSchool={(jenjang, npsn) => {
            setQuickDetailNpsn(null);
            handleOpenForm(jenjang, npsn);
          }}
          onChatSchool={
            isAdmin
              ? (school) => {
                  setQuickDetailNpsn(null);
                  const cleanNpsn = school.npsn.replace(/\D/g, '');
                  const live = onlineOperators.find(
                    (op) => op.npsn.replace(/\D/g, '') === cleanNpsn
                  );
                  handleChatOnlineOperator({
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
          onDeleteSchool={async (npsn) => {
            await handleDeleteSchool(npsn);
            setQuickDetailNpsn(null);
          }}
        />
      )}

      {/* Overlay Loading Global */}
      <PortalLoadingOverlay
        visible={loadingState.visible}
        message={loadingState.message}
      />
    </div>
  );
}

export default App;
