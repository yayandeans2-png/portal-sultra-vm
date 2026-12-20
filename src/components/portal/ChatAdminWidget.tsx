import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ExternalLink,
  Eye,
  Loader2,
  Megaphone,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../../firebase';
import {
  Jenjang,
  JENJANG_LIST,
  KABUPATEN_KOTA_SULTRA_RESMI,
  NormalizedMasterSchool,
} from '../../types/portal';
import { OperatorSession } from '../../services/portalDataService';
import {
  BroadcastLogEntry,
  BroadcastTargetType,
  fetchAdminBroadcastHistory,
  getOperatorNpsnThreadId,
  markThreadReadByAdmin,
  markThreadReadByOperator,
  PortalChatMessage,
  PortalChatThread,
  sendAdminBroadcastMessage,
  sendAdminChatReply,
  sendAdminDirectMessageToOperator,
  sendNpsnOperatorChatMessage,
  sendOperatorChatMessage,
  subscribeAdminThreads,
  subscribeOperatorThread,
  subscribeThreadMessages,
  updateThreadStatusByAdmin,
} from '../../services/portalChatService';

export interface ChatTargetOperator {
  npsn: string;
  namaSekolah: string;
  jenjang?: Jenjang;
  kabupatenKota?: string;
  activity?: 'online' | 'inputting';
  currentSection?: string;
}

interface ChatAdminWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin: boolean;
  isPresentationMode?: boolean;
  authUser: User | null;
  onSignInGoogle: () => Promise<User | null>;
  masterSchools: NormalizedMasterSchool[];
  operatorSession?: OperatorSession | null;
  targetOperator?: ChatTargetOperator | null;
  onClearTargetOperator?: () => void;
  onlineNpsns?: string[];
  reportedNpsns?: string[];
  openBroadcastNonce?: number;
  adminOnline?: boolean;
  activeNpsn?: string;
  isFormPage?: boolean;
  onOpenSchoolForm: (jenjang?: Jenjang, npsn?: string) => void;
  onOpenSchoolDetail?: (npsn: string) => void;
  onAdminInboxStatsChange?: (stats: { unreadCount: number; openCount: number }) => void;
  onOpenCreateSchool?: () => void;
  onOpenOnlineOperators?: () => void;
}

const OPERATOR_QUICK_PROMPTS = [
  'NPSN sekolah kami belum terdaftar di database. Mohon bantu daftarkan — NPSN: ..., Nama Sekolah: ..., Satuan Pendidikan (SMA/SMK/SLB): ..., Kabupaten/Kota: ...',
  'Mohon bantu reset sandi akun operator sekolah kami.',
  'Saya dari masyarakat umum, ingin bertanya terkait informasi pendidikan Sultra.',
];

const NPSN_OPERATOR_QUICK_PROMPTS = [
  'Halo Admin, kami mengalami kendala saat menginput data siswa / sarpras.',
  'Halo Admin, mohon bantu cek data sekolah kami yang baru saja disimpan.',
  'Siap Admin, terima kasih atas arahannya. Akan segera kami perbaiki.',
];

const ADMIN_DIRECT_QUICK_PROMPTS = [
  'Halo Operator, mohon periksa kembali data yang sedang diinput agar lengkap sebelum disimpan.',
  'Halo Operator, apakah ada kendala pada pengisian data siswa atau sarpras? Silakan balas pesan ini.',
];

const ADMIN_BROADCAST_QUICK_PROMPTS = [
  'Yth. Bapak/Ibu Operator Sekolah, mohon segera menyelesaikan dan memeriksa kelengkapan penginputan seluruh tab (Identitas, Data Siswa, Gedung, Peralatan, Usulan, Ekskul) lalu klik Simpan Data.',
  'Yth. Bapak/Ibu Operator Sekolah yang belum mengirimkan data, mohon segera melakukan penginputan pada Portal Pendataan Pendidikan Provinsi Sultra. Jika ada kendala silakan balas pesan ini.',
  'Informasi dari Admin Dinas Pendidikan Sultra: Sistem berjalan normal dan Admin sedang online. Silakan balas chat ini apabila sekolah Anda memerlukan bantuan.',
];

const CHAT_TIME_FMT = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
});

const CHAT_DATE_TIME_FMT = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

function formatChatTime(date: Date | null): string {
  if (!date) return 'Baru saja';
  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (sameDay) {
    return CHAT_TIME_FMT.format(date);
  }
  return CHAT_DATE_TIME_FMT.format(date);
}

interface AdminReplyFormProps {
  placeholder: string;
  sending: boolean;
  prefill: { text: string; nonce: number } | null;
  onSend: (text: string) => Promise<boolean>;
}

const AdminReplyForm = React.memo(function AdminReplyForm({
  placeholder,
  sending,
  prefill,
  onSend,
}: AdminReplyFormProps) {
  const [text, setText] = useState('');

  useEffect(() => {
    if (prefill && prefill.nonce > 0) {
      setText(prefill.text);
    }
  }, [prefill]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const ok = await onSend(trimmed);
    if (ok) {
      setText('');
    }
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="bg-white border-t border-slate-200 p-3 flex items-end gap-2 shrink-0"
    >
      <textarea
        rows={2}
        maxLength={1000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            void submit();
          }
        }}
        placeholder={placeholder}
        className="flex-1 resize-none px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] outline-none"
      />
      <button
        type="submit"
        disabled={sending || !text.trim()}
        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-[#0B5ED7] text-white text-xs sm:text-sm font-semibold disabled:opacity-50 transition-colors shrink-0 h-11"
      >
        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        <span className="hidden sm:inline">Kirim</span>
      </button>
    </form>
  );
});

function getFriendlyChatError(
  err: unknown,
  mode: 'admin' | 'npsn-operator' | 'google-visitor' = 'google-visitor'
): string {
  const raw = err instanceof Error ? err.message : String(err);
  const hint =
    mode === 'admin'
      ? ` Pastikan Anda masuk menggunakan akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}).`
      : mode === 'npsn-operator'
        ? ' Silakan muat ulang halaman atau coba kirim pesan kembali.'
        : ' Pastikan Anda telah masuk menggunakan akun Google yang terverifikasi.';
  if (raw.includes('permission-denied') || raw.includes('PERMISSION_DENIED')) {
    return `Akses chat ditolak.${hint}`;
  }
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (
        parsed.error?.includes('permission-denied') ||
        parsed.error?.includes('Missing or insufficient permissions')
      ) {
        return `Izin akses database belum terpenuhi.${hint}`;
      }
      return parsed.error || 'Terjadi gangguan saat memuat percakapan.';
    } catch {
      return 'Terjadi gangguan saat menghubungkan ke layanan chat.';
    }
  }
  return raw || 'Terjadi gangguan saat mengirim pesan.';
}

export function ChatAdminWidget({
  open,
  onOpenChange,
  isAdmin,
  isPresentationMode = false,
  authUser,
  onSignInGoogle,
  masterSchools,
  operatorSession = null,
  targetOperator = null,
  onClearTargetOperator,
  onlineNpsns = [],
  reportedNpsns = [],
  openBroadcastNonce = 0,
  adminOnline = false,
  isFormPage = false,
  onOpenSchoolForm,
  onOpenSchoolDetail,
  onAdminInboxStatsChange,
  onOpenCreateSchool,
  onOpenOnlineOperators,
}: ChatAdminWidgetProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Pengirim state (operator sesi NPSN atau pengunjung/masyarakat login Google)
  const [operatorThread, setOperatorThread] = useState<PortalChatThread | null>(null);
  const [operatorMessages, setOperatorMessages] = useState<PortalChatMessage[]>([]);
  const [loadingOperator, setLoadingOperator] = useState(false);
  const [schoolNameInput, setSchoolNameInput] = useState('');
  const [operatorText, setOperatorText] = useState('');
  const [sendingOperator, setSendingOperator] = useState(false);
  const [showSchoolContext, setShowSchoolContext] = useState(false);
  const [dismissedBannerKey, setDismissedBannerKey] = useState<string>('');

  // Admin state
  const [adminThreads, setAdminThreads] = useState<PortalChatThread[]>([]);
  const [loadingAdminThreads, setLoadingAdminThreads] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [adminMessages, setAdminMessages] = useState<PortalChatMessage[]>([]);
  const [loadingAdminMessages, setLoadingAdminMessages] = useState(false);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminStatusFilter, setAdminStatusFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [visibleAdminThreadsCount, setVisibleAdminThreadsCount] = useState(40);
  const [adminReplyPrefill, setAdminReplyPrefill] = useState<{ text: string; nonce: number } | null>(null);
  const [sendingAdmin, setSendingAdmin] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [showSchoolPicker, setShowSchoolPicker] = useState(false);
  const [schoolPickerQuery, setSchoolPickerQuery] = useState('');
  const [pickedDirectTarget, setPickedDirectTarget] = useState<ChatTargetOperator | null>(null);

  // Broadcast state (khusus Admin)
  const [showBroadcastComposer, setShowBroadcastComposer] = useState(false);
  const [broadcastTarget, setBroadcastTarget] = useState<BroadcastTargetType>('all');
  const [broadcastJenjang, setBroadcastJenjang] = useState<'Semua' | Jenjang>('Semua');
  const [broadcastKab, setBroadcastKab] = useState<string>('Semua');
  const [broadcastText, setBroadcastText] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [broadcastHistory, setBroadcastHistory] = useState<BroadcastLogEntry[]>([]);
  const [loadingBroadcastHistory, setLoadingBroadcastHistory] = useState(false);

  const operatorBottomRef = useRef<HTMLDivElement | null>(null);
  const adminBottomRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const hasAdminChatAccess = isAdmin;

  const onlineNpsnSet = useMemo(() => new Set(onlineNpsns), [onlineNpsns]);
  const reportedNpsnSet = useMemo(() => new Set(reportedNpsns), [reportedNpsns]);

  const masterByNpsn = useMemo(() => {
    const map = new Map<string, NormalizedMasterSchool>();
    masterSchools.forEach((m) => map.set(m.npsn, m));
    return map;
  }, [masterSchools]);

  // Buka panel broadcast otomatis saat dipicu dari tombol toolbar Dashboard
  useEffect(() => {
    if (!isAdmin || openBroadcastNonce <= 0) return;
    setShowBroadcastComposer(true);
    setShowSchoolPicker(false);
    setSelectedThreadId(null);
    setPickedDirectTarget(null);
    setBroadcastFeedback(null);
  }, [isAdmin, openBroadcastNonce]);

  // Muat riwayat broadcast ketika panel broadcast dibuka
  useEffect(() => {
    if (!open || !hasAdminChatAccess || !showBroadcastComposer) return;
    let cancelled = false;
    setLoadingBroadcastHistory(true);
    void fetchAdminBroadcastHistory()
      .then((items) => {
        if (!cancelled) setBroadcastHistory(items);
      })
      .finally(() => {
        if (!cancelled) setLoadingBroadcastHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, hasAdminChatAccess, showBroadcastComposer]);

  const broadcastRecipientEstimate = useMemo(() => {
    return masterSchools.filter((m) => {
      if (broadcastJenjang !== 'Semua' && m.jenjang !== broadcastJenjang) return false;
      if (broadcastKab !== 'Semua' && m.kabupatenKota !== broadcastKab) return false;
      if (broadcastTarget === 'reported' && !reportedNpsnSet.has(m.npsn)) return false;
      if (broadcastTarget === 'unreported' && reportedNpsnSet.has(m.npsn)) return false;
      if (broadcastTarget === 'online' && !onlineNpsnSet.has(m.npsn)) return false;
      return true;
    }).length;
  }, [
    masterSchools,
    broadcastJenjang,
    broadcastKab,
    broadcastTarget,
    reportedNpsnSet,
    onlineNpsnSet,
  ]);

  // Identitas utas chat untuk sisi Operator:
  // 1) Jika sedang login dengan sesi NPSN -> langsung pakai op_<npsn> tanpa wajib Google Sign-In
  // 2) Jika tidak login NPSN (pengunjung / sekolah belum terdaftar) -> pakai authUser.uid (Google)
  const npsnThreadId = useMemo(
    () => (!isAdmin && operatorSession ? getOperatorNpsnThreadId(operatorSession.npsn) : ''),
    [isAdmin, operatorSession]
  );
  const isUsingNpsnChat = Boolean(npsnThreadId);
  const effectiveOperatorThreadId = isUsingNpsnChat
    ? npsnThreadId
    : authUser?.emailVerified
      ? authUser.uid
      : '';

  // Bersihkan state percakapan operator ketika identitas berganti atau logout
  useEffect(() => {
    if (!effectiveOperatorThreadId) {
      setOperatorThread(null);
      setOperatorMessages([]);
      setLoadingOperator(false);
      return;
    }
    setOperatorThread(null);
    setOperatorMessages([]);
  }, [effectiveOperatorThreadId]);

  // Sinkronkan asal sekolah/instansi dari thread tersimpan saat pertama dimuat (mode pengunjung Google)
  useEffect(() => {
    if (!operatorThread || isUsingNpsnChat) return;
    if (operatorThread.namaSekolah && !schoolNameInput) {
      setSchoolNameInput(operatorThread.namaSekolah);
    }
  }, [operatorThread, schoolNameInput, isUsingNpsnChat]);

  // Listener 1 dokumen ringan untuk OPERATOR SESI NPSN (aktif di background agar notifikasi pesan Admin langsung muncul!)
  useEffect(() => {
    if (isAdmin || !isUsingNpsnChat || !npsnThreadId) return;

    const unsubThread = subscribeOperatorThread(
      npsnThreadId,
      (thread) => {
        setOperatorThread(thread);
        if (openRef.current && thread && thread.unreadByOperator > 0) {
          void markThreadReadByOperator(npsnThreadId).catch(() => {});
        }
      },
      (err) => {
        if (openRef.current) {
          setErrorMsg(getFriendlyChatError(err, 'npsn-operator'));
        }
      }
    );

    return () => {
      unsubThread();
    };
  }, [isAdmin, isUsingNpsnChat, npsnThreadId]);

  // Listener dokumen thread untuk PENGUNJUNG GOOGLE (hanya saat drawer terbuka agar hemat kuota)
  useEffect(() => {
    if (!open || isAdmin || isUsingNpsnChat || !authUser?.emailVerified) return;

    setErrorMsg(null);
    const unsubThread = subscribeOperatorThread(
      authUser.uid,
      (thread) => {
        setOperatorThread(thread);
        if (thread && thread.unreadByOperator > 0) {
          void markThreadReadByOperator(authUser.uid).catch(() => {});
        }
      },
      (err) => {
        setErrorMsg(getFriendlyChatError(err, 'google-visitor'));
      }
    );

    return () => {
      unsubThread();
    };
  }, [open, isAdmin, isUsingNpsnChat, authUser]);

  // Listener daftar pesan utas operator (HANYA aktif saat drawer terbuka!)
  useEffect(() => {
    if (!open || isAdmin || !effectiveOperatorThreadId) return;

    setErrorMsg(null);
    setLoadingOperator(true);

    const unsubMsgs = subscribeThreadMessages(
      effectiveOperatorThreadId,
      (msgs) => {
        setOperatorMessages(msgs);
        setLoadingOperator(false);
      },
      (err) => {
        setLoadingOperator(false);
        setErrorMsg(getFriendlyChatError(err, isUsingNpsnChat ? 'npsn-operator' : 'google-visitor'));
      }
    );

    return () => {
      unsubMsgs();
    };
  }, [open, isAdmin, effectiveOperatorThreadId, isUsingNpsnChat]);

  // Tandai pesan sudah dibaca saat operator membuka drawer chat
  useEffect(() => {
    if (!open || isAdmin || !effectiveOperatorThreadId) return;
    if (operatorThread && operatorThread.unreadByOperator > 0) {
      void markThreadReadByOperator(effectiveOperatorThreadId).catch(() => {});
    }
  }, [open, isAdmin, effectiveOperatorThreadId, operatorThread]);

  // Reset thread terpilih ketika modal ditutup
  useEffect(() => {
    if (!open) {
      setSelectedThreadId(null);
    }
  }, [open]);

  // Pantau daftar utas Admin di latar belakang (PostgreSQL tanpa kuota harian) agar titik merah notifikasi selalu akurat
  useEffect(() => {
    if (!hasAdminChatAccess) {
      setAdminThreads([]);
      setSelectedThreadId(null);
      setLoadingAdminThreads(false);
      return;
    }

    if (openRef.current) {
      setErrorMsg(null);
      setLoadingAdminThreads(true);
    }

    const unsub = subscribeAdminThreads(
      (threads) => {
        setAdminThreads(threads);
        setLoadingAdminThreads(false);
      },
      (err) => {
        setLoadingAdminThreads(false);
        if (openRef.current) {
          setErrorMsg(getFriendlyChatError(err, 'admin'));
        }
      }
    );

    return () => {
      unsub();
    };
  }, [hasAdminChatAccess]);

  // Jika Admin mengklik tombol "Chat" pada operator yang sedang online, langsung buka utas op_<npsn> tersebut
  const effectiveTargetOperator = targetOperator || pickedDirectTarget;

  const targetOperatorThreadId = useMemo(
    () => (effectiveTargetOperator ? getOperatorNpsnThreadId(effectiveTargetOperator.npsn) : ''),
    [effectiveTargetOperator]
  );

  useEffect(() => {
    if (!open || !hasAdminChatAccess || !targetOperatorThreadId) return;
    setSelectedThreadId(targetOperatorThreadId);
    setShowSchoolPicker(false);
    setShowBroadcastComposer(false);
    setErrorMsg(null);
  }, [open, hasAdminChatAccess, targetOperatorThreadId]);

  const selectedAdminThread = useMemo(
    () => adminThreads.find((t) => t.threadId === selectedThreadId) || null,
    [adminThreads, selectedThreadId]
  );

  const activeDirectTarget = useMemo(() => {
    if (!effectiveTargetOperator || !targetOperatorThreadId) return null;
    if (selectedAdminThread) return null;
    if (selectedThreadId !== targetOperatorThreadId) return null;
    return effectiveTargetOperator;
  }, [effectiveTargetOperator, targetOperatorThreadId, selectedAdminThread, selectedThreadId]);

  const filteredPickerSchools = useMemo(() => {
    const q = schoolPickerQuery.trim().toLowerCase();
    const list = masterSchools.filter((m) => {
      if (!q) return true;
      return (
        m.npsn.includes(q) ||
        m.namaSekolah.toLowerCase().includes(q) ||
        m.kabupatenKota.toLowerCase().includes(q) ||
        m.jenjang.toLowerCase().includes(q)
      );
    });
    return [...list]
      .sort((a, b) => {
        const aOn = onlineNpsnSet.has(a.npsn) ? 0 : 1;
        const bOn = onlineNpsnSet.has(b.npsn) ? 0 : 1;
        if (aOn !== bOn) return aOn - bOn;
        return a.namaSekolah.localeCompare(b.namaSekolah, 'id');
      })
      .slice(0, 80);
  }, [masterSchools, schoolPickerQuery, onlineNpsnSet]);

  const handlePickSchoolForDirectChat = (school: NormalizedMasterSchool) => {
    const threadId = getOperatorNpsnThreadId(school.npsn);
    const existing = adminThreads.find((t) => t.threadId === threadId);
    onClearTargetOperator?.();
    if (existing) {
      setPickedDirectTarget(null);
      setSelectedThreadId(existing.threadId);
    } else {
      setPickedDirectTarget({
        npsn: school.npsn,
        namaSekolah: school.namaSekolah,
        jenjang: school.jenjang,
        kabupatenKota: school.kabupatenKota,
        activity: onlineNpsnSet.has(school.npsn) ? 'online' : undefined,
      });
      setSelectedThreadId(threadId);
    }
    setShowSchoolPicker(false);
    setSchoolPickerQuery('');
    setErrorMsg(null);
  };

  // Real-time listener pesan utas terpilih untuk Admin
  useEffect(() => {
    if (!open || !hasAdminChatAccess || !selectedThreadId) {
      setAdminMessages([]);
      return;
    }

    setLoadingAdminMessages(true);
    const unsub = subscribeThreadMessages(
      selectedThreadId,
      (msgs) => {
        setAdminMessages(msgs);
        setLoadingAdminMessages(false);
      },
      (err) => {
        setLoadingAdminMessages(false);
        setErrorMsg(getFriendlyChatError(err, 'admin'));
      }
    );

    return () => {
      unsub();
    };
  }, [open, hasAdminChatAccess, selectedThreadId]);

  // Tandai sudah dibaca oleh Admin ketika memilih thread yang memiliki pesan belum dibaca
  useEffect(() => {
    if (!open || !hasAdminChatAccess || !selectedAdminThread) return;
    if (selectedAdminThread.unreadByAdmin > 0) {
      const targetId = selectedAdminThread.threadId;
      setAdminThreads((prev) =>
        prev.map((t) => (t.threadId === targetId ? { ...t, unreadByAdmin: 0 } : t))
      );
      void markThreadReadByAdmin(targetId).catch(() => {});
    }
  }, [open, hasAdminChatAccess, selectedAdminThread]);

  // Auto-scroll ke pesan terbaru
  useEffect(() => {
    if (!open || isAdmin) return;
    operatorBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [open, isAdmin, operatorMessages.length]);

  useEffect(() => {
    if (!open || !isAdmin || !selectedThreadId) return;
    adminBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [open, isAdmin, selectedThreadId, adminMessages.length]);

  const filteredAdminThreads = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return adminThreads.filter((t) => {
      if (adminStatusFilter !== 'all' && t.status !== adminStatusFilter) return false;
      if (!q) return true;
      return (
        t.namaSekolah.toLowerCase().includes(q) ||
        t.npsn.includes(q) ||
        t.senderName.toLowerCase().includes(q) ||
        t.lastMessage.toLowerCase().includes(q)
      );
    });
  }, [adminThreads, adminSearch, adminStatusFilter]);

  useEffect(() => {
    setVisibleAdminThreadsCount(40);
  }, [adminSearch, adminStatusFilter, open]);

  const visibleAdminThreads = useMemo(
    () => filteredAdminThreads.slice(0, visibleAdminThreadsCount),
    [filteredAdminThreads, visibleAdminThreadsCount]
  );

  const totalAdminUnread = useMemo(
    () => adminThreads.reduce((sum, t) => sum + (t.unreadByAdmin || 0), 0),
    [adminThreads]
  );

  const openAdminThreadsCount = useMemo(
    () => adminThreads.filter((t) => t.status === 'open').length,
    [adminThreads]
  );

  useEffect(() => {
    if (!hasAdminChatAccess) {
      onAdminInboxStatsChange?.({ unreadCount: 0, openCount: 0 });
      return;
    }
    onAdminInboxStatsChange?.({
      unreadCount: totalAdminUnread,
      openCount: openAdminThreadsCount,
    });
  }, [hasAdminChatAccess, totalAdminUnread, openAdminThreadsCount, onAdminInboxStatsChange]);

  const handleCloseModal = () => {
    onOpenChange(false);
    setPickedDirectTarget(null);
    setShowSchoolPicker(false);
    setShowBroadcastComposer(false);
    setSchoolPickerQuery('');
    setBroadcastFeedback(null);
    onClearTargetOperator?.();
  };

  const handleSendBroadcast = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = broadcastText.trim();
    if (!trimmed || sendingBroadcast) return;
    setSendingBroadcast(true);
    setBroadcastFeedback(null);
    try {
      const res = await sendAdminBroadcastMessage({
        text: trimmed,
        target: broadcastTarget,
        jenjang: broadcastJenjang,
        kabupatenKota: broadcastKab,
      });
      setBroadcastText('');
      setBroadcastFeedback({
        type: 'success',
        message: `Berhasil mengirim pesan broadcast ke ${res.sentCount.toLocaleString('id-ID')} sekolah! Semua operator akan menerima notifikasi pesan di akun masing-masing.`,
      });
      const updatedHistory = await fetchAdminBroadcastHistory();
      setBroadcastHistory(updatedHistory);
    } catch (err) {
      setBroadcastFeedback({
        type: 'error',
        message: getFriendlyChatError(err, 'admin'),
      });
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await onSignInGoogle();
    } catch (err) {
      setErrorMsg(getFriendlyChatError(err, isAdmin ? 'admin' : 'google-visitor'));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSendOperator = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = operatorText.trim();
    if (!trimmed || sendingOperator) return;

    setSendingOperator(true);
    setErrorMsg(null);
    try {
      if (isUsingNpsnChat && operatorSession) {
        await sendNpsnOperatorChatMessage({
          npsn: operatorSession.npsn,
          namaSekolah: operatorSession.namaSekolah || `Sekolah ${operatorSession.npsn}`,
          text: trimmed,
        });
      } else {
        await sendOperatorChatMessage({
          text: trimmed,
          senderName: authUser?.displayName || authUser?.email?.split('@')[0] || 'Pengguna Portal',
          npsn: '',
          namaSekolah: schoolNameInput.trim(),
        });
      }
      setOperatorText('');
    } catch (err) {
      setErrorMsg(getFriendlyChatError(err, isUsingNpsnChat ? 'npsn-operator' : 'google-visitor'));
    } finally {
      setSendingOperator(false);
    }
  };

  const handleSendAdminReplyText = async (rawText: string): Promise<boolean> => {
    const trimmed = rawText.trim();
    if (!trimmed || sendingAdmin) return false;
    if (!selectedAdminThread && !activeDirectTarget) return false;

    setSendingAdmin(true);
    setErrorMsg(null);
    try {
      let activeTid = selectedAdminThread?.threadId || '';
      if (selectedAdminThread) {
        await sendAdminChatReply(
          selectedAdminThread.threadId,
          trimmed,
          selectedAdminThread.unreadByOperator
        );
      } else if (activeDirectTarget) {
        const createdThreadId = await sendAdminDirectMessageToOperator({
          npsn: activeDirectTarget.npsn,
          namaSekolah: activeDirectTarget.namaSekolah || `Sekolah ${activeDirectTarget.npsn}`,
          text: trimmed,
        });
        activeTid = createdThreadId;
        setSelectedThreadId(createdThreadId);
      }
      // Tampilkan pesan langsung di ruang chat tanpa menunggu polling berikutnya
      const now = new Date();
      setAdminMessages((prev) => [
        ...prev,
        {
          id: `opt_${now.getTime()}`,
          threadId: activeTid,
          ownerId: activeTid,
          senderUid: authUser?.uid || 'admin',
          senderName: authUser?.displayName || 'Admin Dinas Pendidikan',
          senderRole: 'admin',
          text: trimmed,
          createdAt: now,
        },
      ]);
      if (activeTid) {
        setAdminThreads((prev) =>
          prev.map((t) =>
            t.threadId === activeTid
              ? {
                  ...t,
                  lastMessage: trimmed.slice(0, 500),
                  lastSenderRole: 'admin',
                  status: 'open',
                  unreadByAdmin: 0,
                  updatedAt: now,
                }
              : t
          )
        );
      }
      return true;
    } catch (err) {
      setErrorMsg(getFriendlyChatError(err, 'admin'));
      return false;
    } finally {
      setSendingAdmin(false);
    }
  };

  const handleToggleThreadStatus = async () => {
    if (!selectedAdminThread || updatingStatus) return;
    setUpdatingStatus(true);
    setErrorMsg(null);
    try {
      const nextStatus = selectedAdminThread.status === 'resolved' ? 'open' : 'resolved';
      await updateThreadStatusByAdmin(selectedAdminThread.threadId, nextStatus);
    } catch (err) {
      setErrorMsg(getFriendlyChatError(err, 'admin'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Kunci unik untuk banner notifikasi pesan masuk dari Admin saat panel tertutup
  const incomingBannerKey =
    !isAdmin &&
    operatorThread &&
    operatorThread.unreadByOperator > 0 &&
    operatorThread.lastSenderRole === 'admin'
      ? `${operatorThread.threadId}:${operatorThread.unreadByOperator}:${operatorThread.lastMessage}`
      : '';
  const showIncomingToast = Boolean(incomingBannerKey && dismissedBannerKey !== incomingBannerKey);
  const operatorUnreadCount = !isAdmin ? operatorThread?.unreadByOperator || 0 : 0;

  // Tombol mengambang Chat Admin (+ Notifikasi pesan baru dari Admin untuk Operator Online) ketika panel tertutup
  if (!open) {
    return (
      <div
        className={`fixed z-40 right-4 sm:right-6 ${
          isFormPage ? 'bottom-24 sm:bottom-6' : 'bottom-5 sm:bottom-6'
        } flex flex-col items-end gap-2.5 no-print`}
      >
        {showIncomingToast && operatorThread && (
          <div className="w-[min(calc(100vw-2rem),340px)] bg-white border border-blue-200 rounded-2xl shadow-xl p-3.5 text-left animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <p className="text-xs font-bold text-[#1F4E78] truncate">
                  Pesan Baru dari Admin Dinas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDismissedBannerKey(incomingBannerKey)}
                className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
                aria-label="Tutup notifikasi pesan"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-700 leading-relaxed line-clamp-2 break-words">
              {operatorThread.lastMessage}
            </p>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400 tabular-nums">
                {formatChatTime(operatorThread.updatedAt)}
              </span>
              <button
                type="button"
                onClick={() => onOpenChange(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D6EFD] hover:bg-[#0B5ED7] text-white text-xs font-semibold transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Balas Sekarang
              </button>
            </div>
          </div>
        )}

        {(isAdmin || Boolean(operatorSession)) && onOpenOnlineOperators && (
          <button
            type="button"
            onClick={onOpenOnlineOperators}
            aria-label="Lihat daftar operator online"
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-emerald-50 text-[#1F4E78] text-xs sm:text-sm font-semibold shadow-lg border border-emerald-300/90 transition-all"
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              {onlineNpsns.length > 0 && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  onlineNpsns.length > 0 ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </span>
            <Users className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Operator Online</span>
            <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold font-mono tabular-nums">
              {onlineNpsns.length}
            </span>
          </button>
        )}

        {!isPresentationMode && (
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label={isAdmin ? 'Buka Inbox Chat Admin' : 'Buka Chat Admin'}
            className="relative inline-flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#1F4E78] hover:bg-[#163A59] text-white text-sm font-semibold shadow-lg border border-white/15 transition-all"
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>{isAdmin ? 'Inbox Chat Admin' : 'Chat Admin'}</span>
            {!isAdmin && adminOnline && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-300/40 text-emerald-100 text-[10px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Online
              </span>
            )}
            {isAdmin && totalAdminUnread > 0 && (
              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold tabular-nums shadow-xs">
                {totalAdminUnread > 99 ? '99+' : totalAdminUnread}
              </span>
            )}
            {!isAdmin && operatorUnreadCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold tabular-nums shadow-xs">
                {operatorUnreadCount > 99 ? '99+' : operatorUnreadCount}
              </span>
            )}
            {((isAdmin && totalAdminUnread > 0) || (!isAdmin && operatorUnreadCount > 0)) && (
              <span
                className="absolute -top-1.5 -right-1.5 flex h-3.5 w-3.5"
                title={
                  isAdmin
                    ? `${totalAdminUnread} pesan belum dibaca`
                    : `${operatorUnreadCount} pesan baru dari Admin`
                }
              >
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-red-600 ring-2 ring-white" />
              </span>
            )}
          </button>
        )}
      </div>
    );
  }

  if (isPresentationMode) {
    return null;
  }

  // ===========================================================================
  // MODE ADMIN: MODAL INBOX 2 KOLOM (+ CHAT LANGSUNG KE OPERATOR ONLINE)
  // ===========================================================================
  if (isAdmin) {
    const activeNpsnForHeader = selectedAdminThread?.npsn || activeDirectTarget?.npsn || '';
    const isHeaderOperatorOnline =
      activeNpsnForHeader.length === 8 && onlineNpsnSet.has(activeNpsnForHeader);
    const isOperatorDirectThread = Boolean(
      activeDirectTarget || selectedAdminThread?.threadId.startsWith('op_')
    );

    return (
      <div
        className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-2.5 sm:p-5 no-print"
        onClick={(e) => {
          if (e.target === e.currentTarget) handleCloseModal();
        }}
      >
        <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl h-[min(88vh,720px)] flex flex-col overflow-hidden">
          {/* Header Modal Admin */}
          <div className="bg-[#1F4E78] text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#0D6EFD] flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold truncate">Inbox Chat Admin</h2>
                  {totalAdminUnread > 0 && (
                    <span className="px-1.5 py-0.5 text-[11px] font-bold bg-amber-400 text-slate-900 rounded-md tabular-nums">
                      {totalAdminUnread} baru
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-blue-100/90 truncate">
                  Chat langsung operator online &amp; pesan masuk sekolah &bull; Dinas Pendidikan
                  Provinsi Sultra
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onOpenCreateSchool && (
                <button
                  type="button"
                  onClick={() => {
                    handleCloseModal();
                    onOpenCreateSchool();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D6EFD] hover:bg-[#0B5ED7] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Buat Sekolah Baru
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-2 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Tutup Chat Admin"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {!hasAdminChatAccess ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#1F4E78] flex items-center justify-center mb-3">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {authUser?.email ? 'Beralih ke Akun Google Admin' : 'Hubungkan Akun Google Admin'}
              </h3>
              {authUser?.email ? (
                <div className="mt-2 space-y-2 text-sm text-slate-600 leading-relaxed">
                  <p>
                    Saat ini browser sedang masuk Google sebagai{' '}
                    <strong className="text-slate-900 break-all">{authUser.email}</strong> (bukan
                    akun Admin Dinas).
                  </p>
                  <p className="text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-left">
                    Untuk membaca semua pesan masuk dan mengirim chat ke operator online sebagai
                    Admin, silakan masuk menggunakan akun Google Admin terdaftar:{' '}
                    <strong className="text-slate-900">{BOOTSTRAPPED_ADMIN_EMAIL}</strong>.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Untuk mengirim chat langsung ke operator online dan membalas pesan sekolah secara
                  real-time, silakan masuk menggunakan akun Google Admin Dinas Pendidikan (
                  <strong className="text-slate-800">{BOOTSTRAPPED_ADMIN_EMAIL}</strong>).
                </p>
              )}
              {errorMsg && (
                <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 w-full">
                  {errorMsg}
                </p>
              )}
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleSignIn()}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-[#0B5ED7] text-white text-sm font-semibold disabled:opacity-60 transition-colors"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                {authUser?.email ? 'Ganti ke Akun Google Admin' : 'Masuk dengan Google Admin'}
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex">
              {/* Panel Kiri: Daftar Utas Operator */}
              <div
                className={`${
                  selectedThreadId ? 'hidden md:flex' : 'flex'
                } w-full md:w-80 lg:w-96 border-r border-slate-200 flex-col bg-slate-50/70 shrink-0`}
              >
                <div className="p-3 border-b border-slate-200 bg-white space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowSchoolPicker((prev) => !prev);
                        setShowBroadcastComposer(false);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-[11px] font-semibold transition-colors ${
                        showSchoolPicker
                          ? 'bg-slate-800 hover:bg-slate-900 text-white'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                      }`}
                    >
                      {showSchoolPicker ? (
                        <>
                          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                          Daftar Chat
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          Chat Sekolah
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowBroadcastComposer((prev) => !prev);
                        setShowSchoolPicker(false);
                        setBroadcastFeedback(null);
                        if (!showBroadcastComposer) {
                          setSelectedThreadId(null);
                          setPickedDirectTarget(null);
                          onClearTargetOperator?.();
                        }
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-[11px] font-semibold transition-colors ${
                        showBroadcastComposer
                          ? 'bg-amber-700 hover:bg-amber-800 text-white shadow-xs'
                          : 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
                      }`}
                    >
                      <Megaphone className="w-3.5 h-3.5 shrink-0" />
                      Broadcast Semua
                    </button>
                  </div>

                  {showSchoolPicker ? (
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={schoolPickerQuery}
                        onChange={(e) => setSchoolPickerQuery(e.target.value)}
                        placeholder="Cari NPSN, nama sekolah, kab/kota..."
                        autoFocus
                        className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-emerald-300 rounded-lg focus:bg-white focus:border-emerald-600 outline-none"
                      />
                    </div>
                  ) : (
                    <>
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={adminSearch}
                          onChange={(e) => setAdminSearch(e.target.value)}
                          placeholder="Cari NPSN, sekolah, pengirim, pesan..."
                          className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#0D6EFD] outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                        {(
                          [
                            { id: 'all', label: 'Semua' },
                            { id: 'open', label: 'Aktif' },
                            { id: 'resolved', label: 'Selesai' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setAdminStatusFilter(tab.id)}
                            className={`py-1.5 rounded-md transition-colors ${
                              adminStatusFilter === tab.id
                                ? 'bg-white text-[#1F4E78] shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {showSchoolPicker ? (
                  <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80 bg-white">
                    <div className="px-3 py-2 bg-emerald-50/70 border-b border-emerald-100 text-[11px] text-emerald-900 font-medium">
                      Pilih sekolah mana saja untuk mengirim pesan langsung ke akun operatornya:
                    </div>
                    {filteredPickerSchools.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        Sekolah tidak ditemukan. Coba kata kunci nama sekolah atau 8 digit NPSN.
                      </div>
                    ) : (
                      filteredPickerSchools.map((m) => {
                        const isOnline = onlineNpsnSet.has(m.npsn);
                        return (
                          <button
                            key={m.npsn}
                            type="button"
                            onClick={() => handlePickSchoolForDirectChat(m)}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-50/60 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-slate-900 leading-snug">
                                {m.namaSekolah}
                              </p>
                              {isOnline && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  Online
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-600">
                              <span className="font-mono font-semibold text-[#1F4E78]">
                                {m.npsn}
                              </span>
                              <span>&bull;</span>
                              <span>{m.jenjang}</span>
                              <span>&bull;</span>
                              <span className="truncate">{m.kabupatenKota}</span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : (
                <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80">
                  {/* Item sementara jika Admin baru memulai chat langsung ke sekolah yang belum punya riwayat */}
                  {activeDirectTarget && (
                    <button
                      type="button"
                      onClick={() => setSelectedThreadId(targetOperatorThreadId)}
                      className="w-full text-left p-3.5 bg-emerald-50/80 border-l-4 border-l-emerald-600 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {activeDirectTarget.namaSekolah || `Sekolah ${activeDirectTarget.npsn}`}
                        </p>
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-600 text-white rounded shrink-0">
                          Chat Baru
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-600">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            onlineNpsnSet.has(activeDirectTarget.npsn)
                              ? 'bg-emerald-500'
                              : 'bg-slate-400'
                          }`}
                        />
                        <span className="font-mono font-semibold text-[#1F4E78]">
                          {activeDirectTarget.npsn}
                        </span>
                        <span>&bull;</span>
                        <span className="truncate">
                          {onlineNpsnSet.has(activeDirectTarget.npsn)
                            ? activeDirectTarget.activity === 'inputting'
                              ? 'Sedang Menginput'
                              : 'Operator Online'
                            : 'Pesan Langsung Sekolah'}
                        </span>
                      </div>
                      <p className="text-xs text-emerald-800 mt-1.5 truncate">
                        Ketik pesan pertama di kolom sebelah kanan...
                      </p>
                    </button>
                  )}

                  {loadingAdminThreads ? (
                    <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0D6EFD]" />
                      Memuat daftar chat...
                    </div>
                  ) : filteredAdminThreads.length === 0 && !activeDirectTarget ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Belum ada pesan masuk yang sesuai filter.
                    </div>
                  ) : (
                    <>
                      {visibleAdminThreads.map((thread) => {
                        const active = thread.threadId === selectedThreadId;
                        const isOnlineThread = thread.npsn.length === 8 && onlineNpsnSet.has(thread.npsn);
                        const isDirectOp = thread.threadId.startsWith('op_');
                        return (
                          <button
                            key={thread.threadId}
                            type="button"
                            onClick={() => {
                              setShowBroadcastComposer(false);
                              setSelectedThreadId(thread.threadId);
                              setPickedDirectTarget(null);
                              onClearTargetOperator?.();
                              setErrorMsg(null);
                            }}
                            className={`w-full text-left p-3.5 transition-colors hover:bg-white ${
                              active ? 'bg-blue-50/80 border-l-4 border-l-[#0D6EFD]' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                                {isOnlineThread && (
                                  <span
                                    className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                                    title="Operator sedang online"
                                  />
                                )}
                                <span className="truncate">
                                  {thread.namaSekolah || thread.senderName}
                                </span>
                              </p>
                              <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                                {formatChatTime(thread.updatedAt)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-600">
                              {thread.npsn && (
                                <span className="font-mono font-semibold text-[#1F4E78]">
                                  {thread.npsn}
                                </span>
                              )}
                              {thread.npsn && <span>&bull;</span>}
                              <span className="truncate">{thread.senderName}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-1.5">
                              <p className="text-xs text-slate-600 truncate">
                                {thread.lastSenderRole === 'admin' ? 'Anda: ' : ''}
                                {thread.lastMessage}
                              </p>
                              <div className="flex items-center gap-1 shrink-0">
                                {isDirectOp && isOnlineThread && (
                                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                    Online
                                  </span>
                                )}
                                {thread.status === 'resolved' && (
                                  <span className="text-[10px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                                    Selesai
                                  </span>
                                )}
                                {thread.unreadByAdmin > 0 && (
                                  <span className="min-w-5 h-5 px-1.5 rounded bg-[#0D6EFD] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                                    {thread.unreadByAdmin}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                      {filteredAdminThreads.length > visibleAdminThreads.length && (
                        <div className="p-3 bg-white text-center">
                          <button
                            type="button"
                            onClick={() => setVisibleAdminThreadsCount((c) => c + 40)}
                            className="w-full py-2 px-3 text-xs font-semibold text-[#1F4E78] bg-slate-100 hover:bg-blue-50 border border-slate-200 rounded-lg transition-colors"
                          >
                            Muat 40 percakapan lainnya (tersisa{' '}
                            {(filteredAdminThreads.length - visibleAdminThreads.length).toLocaleString(
                              'id-ID'
                            )}
                            )
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
                )}
              </div>

              {/* Panel Kanan: Ruang Percakapan Aktif atau Broadcast Semua Operator */}
              <div
                className={`${
                  selectedThreadId || showBroadcastComposer ? 'flex' : 'hidden md:flex'
                } flex-1 flex-col min-w-0 bg-[#F4F7FA]`}
              >
                {showBroadcastComposer ? (
                  <div className="flex-1 flex flex-col min-h-0">
                    <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => setShowBroadcastComposer(false)}
                          className="md:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          aria-label="Kembali ke daftar chat"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                          <Megaphone className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            Broadcast Pesan ke Operator Sekolah
                          </h3>
                          <p className="text-[11px] text-slate-600 truncate">
                            Kirim satu pesan sekaligus ke kotak chat seluruh sekolah tujuan
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowBroadcastComposer(false)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        Tutup
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                      <form onSubmit={(e) => void handleSendBroadcast(e)} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5 shadow-2xs">
                        {/* Target Penerima */}
                        <div>
                          <label className="block text-xs font-bold text-slate-800 mb-1.5">
                            Target Penerima Broadcast
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {(
                              [
                                { id: 'all', label: 'Semua Sekolah' },
                                { id: 'unreported', label: 'Belum Mengirim' },
                                { id: 'reported', label: 'Sudah Mengirim' },
                                { id: 'online', label: `Online (${onlineNpsns.length})` },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setBroadcastTarget(opt.id)}
                                className={`px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                                  broadcastTarget === opt.id
                                    ? 'bg-[#1F4E78] text-white border-[#1F4E78]'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Filter Jenjang & Kab/Kota */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Satuan Pendidikan
                            </label>
                            <select
                              value={broadcastJenjang}
                              onChange={(e) =>
                                setBroadcastJenjang(e.target.value as 'Semua' | Jenjang)
                              }
                              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:border-[#0D6EFD] outline-none"
                            >
                              <option value="Semua">Semua Satuan Pendidikan</option>
                              {JENJANG_LIST.map((j) => (
                                <option key={j} value={j}>
                                  {j}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Kabupaten / Kota
                            </label>
                            <select
                              value={broadcastKab}
                              onChange={(e) => setBroadcastKab(e.target.value)}
                              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:border-[#0D6EFD] outline-none"
                            >
                              <option value="Semua">Semua Kabupaten / Kota</option>
                              {KABUPATEN_KOTA_SULTRA_RESMI.map((k) => (
                                <option key={k} value={k}>
                                  {k}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Estimasi Penerima */}
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <Users className="w-4 h-4 text-amber-700 shrink-0" />
                            Estimasi penerima sesuai filter:
                          </span>
                          <span className="font-bold font-mono tabular-nums text-amber-900">
                            {broadcastRecipientEstimate.toLocaleString('id-ID')} sekolah
                          </span>
                        </div>

                        {/* Template Cepat */}
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-slate-500">
                            Template Pesan Cepat:
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {ADMIN_BROADCAST_QUICK_PROMPTS.map((tpl, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setBroadcastText(tpl)}
                                className="text-left text-[11px] px-2.5 py-1 rounded-md bg-slate-100 hover:bg-blue-50 hover:text-[#1F4E78] text-slate-700 border border-slate-200 transition-colors"
                              >
                                Template #{idx + 1}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Isi Pesan */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-bold text-slate-800">
                              Isi Pesan Broadcast
                            </label>
                            <span className="text-[10px] font-mono text-slate-400">
                              {broadcastText.length}/940
                            </span>
                          </div>
                          <textarea
                            rows={4}
                            maxLength={940}
                            value={broadcastText}
                            onChange={(e) => setBroadcastText(e.target.value)}
                            placeholder="Tulis pesan pengumuman/instruksi yang akan dikirim langsung ke kotak chat semua operator..."
                            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#0D6EFD] outline-none resize-y"
                          />
                        </div>

                        {broadcastFeedback && (
                          <div
                            className={`p-3 rounded-lg text-xs font-medium border ${
                              broadcastFeedback.type === 'success'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-red-50 border-red-200 text-red-700'
                            }`}
                          >
                            {broadcastFeedback.message}
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="submit"
                            disabled={
                              sendingBroadcast ||
                              !broadcastText.trim() ||
                              broadcastRecipientEstimate === 0
                            }
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs disabled:opacity-50 transition-colors"
                          >
                            {sendingBroadcast ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Mengirim Broadcast...
                              </>
                            ) : (
                              <>
                                <Send className="w-4 h-4" />
                                Kirim Broadcast ke {broadcastRecipientEstimate.toLocaleString('id-ID')}{' '}
                                Sekolah
                              </>
                            )}
                          </button>
                        </div>
                      </form>

                      {/* Riwayat Broadcast */}
                      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold text-slate-800">
                            Riwayat Broadcast Terakhir
                          </h4>
                          {loadingBroadcastHistory && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                          )}
                        </div>
                        {broadcastHistory.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            Belum ada pesan broadcast yang dikirim.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {broadcastHistory.slice(0, 6).map((item) => (
                              <div
                                key={item.id}
                                className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                                  <span className="font-bold text-[#1F4E78]">
                                    Terkirim ke {item.sentCount.toLocaleString('id-ID')} sekolah
                                    {' · '}
                                    {item.target === 'all'
                                      ? 'Semua'
                                      : item.target === 'online'
                                        ? 'Online'
                                        : item.target === 'reported'
                                          ? 'Sudah Mengirim'
                                          : 'Belum Mengirim'}
                                    {item.jenjang !== 'Semua' ? ` · ${item.jenjang}` : ''}
                                    {item.kabupatenKota !== 'Semua'
                                      ? ` · ${item.kabupatenKota}`
                                      : ''}
                                  </span>
                                  <span className="text-slate-400 tabular-nums">
                                    {formatChatTime(item.sentAt ? new Date(item.sentAt) : null)}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-700 whitespace-pre-wrap break-words">
                                  {item.text}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : !selectedAdminThread && !activeDirectTarget ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-500">
                    {errorMsg && (
                      <div className="mb-4 max-w-md text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                        {errorMsg}
                      </div>
                    )}
                    <MessageSquare className="w-10 h-10 text-slate-300 mb-2" />
                    <p className="text-sm font-semibold text-slate-700">
                      Pilih percakapan di sebelah kiri
                    </p>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm">
                      Klik <strong>Chat Sekolah</strong> untuk menghubungi sekolah tertentu, atau
                      klik <strong>Broadcast Semua</strong> untuk mengirim satu pesan sekaligus ke
                      seluruh operator sekolah.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Sub-header Utas */}
                    <div className="bg-white border-b border-slate-200 px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedThreadId(null);
                            setPickedDirectTarget(null);
                            onClearTargetOperator?.();
                          }}
                          className="md:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          aria-label="Kembali ke daftar chat"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 truncate">
                              {selectedAdminThread?.namaSekolah ||
                                activeDirectTarget?.namaSekolah ||
                                selectedAdminThread?.senderName}
                            </h3>
                            {isHeaderOperatorOnline && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                {activeDirectTarget?.activity === 'inputting'
                                  ? 'Sedang Menginput'
                                  : 'Online'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 truncate">
                            {selectedAdminThread ? (
                              <>
                                Pengirim: {selectedAdminThread.senderName}
                                {selectedAdminThread.npsn
                                  ? ` · NPSN ${selectedAdminThread.npsn}`
                                  : ''}
                                {isOperatorDirectThread ? ' · Chat Langsung Operator' : ''}
                              </>
                            ) : activeDirectTarget ? (
                              <>
                                NPSN {activeDirectTarget.npsn}
                                {activeDirectTarget.jenjang
                                  ? ` · ${activeDirectTarget.jenjang}`
                                  : ''}
                                {activeDirectTarget.kabupatenKota
                                  ? ` · ${activeDirectTarget.kabupatenKota}`
                                  : ''}
                                {activeDirectTarget.currentSection
                                  ? ` · Membuka: ${activeDirectTarget.currentSection}`
                                  : ''}
                              </>
                            ) : null}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {activeNpsnForHeader.length === 8 &&
                          onOpenSchoolDetail &&
                          (reportedNpsnSet.has(activeNpsnForHeader) ||
                            reportedNpsns.length === 0) && (
                            <button
                              type="button"
                              onClick={() => {
                                handleCloseModal();
                                onOpenSchoolDetail(activeNpsnForHeader);
                              }}
                              title="Lihat detail data sekolah ini"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#173B5B] rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span className="hidden sm:inline">Detail Sekolah</span>
                              <span className="sm:hidden">Detail</span>
                            </button>
                          )}
                        {activeNpsnForHeader.length === 8 && (
                          <button
                            type="button"
                            onClick={() => {
                              const found = masterByNpsn.get(activeNpsnForHeader);
                              handleCloseModal();
                              onOpenSchoolForm(
                                found?.jenjang || activeDirectTarget?.jenjang,
                                activeNpsnForHeader
                              );
                            }}
                            title="Buka formulir input sekolah ini"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1F4E78] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span className="hidden sm:inline">Buka Sekolah</span>
                          </button>
                        )}
                        {selectedAdminThread && (
                          <button
                            type="button"
                            disabled={updatingStatus}
                            onClick={() => void handleToggleThreadStatus()}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                              selectedAdminThread.status === 'resolved'
                                ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                : 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            {selectedAdminThread.status === 'resolved' ? (
                              <>
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Buka Lagi</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Selesai</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Daftar Pesan */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {errorMsg && (
                        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                          {errorMsg}
                        </div>
                      )}
                      {loadingAdminMessages ? (
                        <div className="flex items-center justify-center py-8 gap-2 text-xs text-slate-500">
                          <Loader2 className="w-4 h-4 animate-spin text-[#0D6EFD]" />
                          Memuat pesan...
                        </div>
                      ) : adminMessages.length === 0 ? (
                        <div className="space-y-3 py-3 max-w-lg mx-auto">
                          <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-700 leading-relaxed">
                            <p className="font-bold text-[#1F4E78] mb-1">
                              Mulai Chat Langsung ke Operator Sekolah
                            </p>
                            <p>
                              Kirim pesan pertama ke{' '}
                              <strong>
                                {activeDirectTarget?.namaSekolah ||
                                  selectedAdminThread?.namaSekolah}
                              </strong>
                              . Pesan Anda akan langsung muncul sebagai notifikasi di layar operator
                              yang sedang online dan operator dapat langsung membalas tanpa perlu
                              login Google.
                            </p>
                          </div>
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-semibold text-slate-500 px-1">
                              Template pesan cepat Admin:
                            </p>
                            {ADMIN_DIRECT_QUICK_PROMPTS.map((prompt) => (
                              <button
                                key={prompt}
                                type="button"
                                onClick={() =>
                                  setAdminReplyPrefill((prev) => ({
                                    text: prompt,
                                    nonce: (prev?.nonce || 0) + 1,
                                  }))
                                }
                                className="w-full text-left px-3 py-2 text-xs text-[#1F4E78] bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded-xl transition-colors"
                              >
                                {prompt}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        adminMessages.map((msg) => {
                          const fromAdmin = msg.senderRole === 'admin';
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${fromAdmin ? 'items-end' : 'items-start'}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words shadow-2xs ${
                                  fromAdmin
                                    ? 'bg-[#1F4E78] text-white rounded-br-sm'
                                    : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                                }`}
                              >
                                <p
                                  className={`text-[10px] font-semibold mb-1 ${
                                    fromAdmin ? 'text-blue-100' : 'text-[#1F4E78]'
                                  }`}
                                >
                                  {fromAdmin ? 'Admin Dinas' : msg.senderName}
                                </p>
                                <p>{msg.text}</p>
                              </div>
                              <span className="text-[10px] text-slate-400 mt-1 px-1 tabular-nums">
                                {formatChatTime(msg.createdAt)}
                              </span>
                            </div>
                          );
                        })
                      )}
                      <div ref={adminBottomRef} />
                    </div>

                    {/* Form Balasan / Kirim Pesan Langsung Admin (Terisolasi agar mengetik sangat ringan) */}
                    <AdminReplyForm
                      placeholder={
                        activeDirectTarget
                          ? `Ketik pesan langsung ke operator ${activeDirectTarget.namaSekolah}...`
                          : 'Ketik balasan untuk operator / pengirim pesan...'
                      }
                      sending={sendingAdmin}
                      prefill={adminReplyPrefill}
                      onSend={handleSendAdminReplyText}
                    />
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ===========================================================================
  // MODE OPERATOR (SESI NPSN LANGSUNG ATAU PENGUNJUNG GOOGLE): DRAWER POJOK KANAN BAWAH
  // ===========================================================================
  const canUseOperatorChat = isUsingNpsnChat || Boolean(authUser?.emailVerified);
  const quickPromptsToShow = isUsingNpsnChat ? NPSN_OPERATOR_QUICK_PROMPTS : OPERATOR_QUICK_PROMPTS;

  return (
    <>
      {/* Backdrop tipis khusus layar kecil */}
      <div
        className="fixed inset-0 z-40 bg-slate-900/35 sm:hidden no-print"
        onClick={() => onOpenChange(false)}
      />

      <aside
        aria-label="Chat Admin Dinas"
        className="fixed z-50 right-3 sm:right-6 bottom-3 sm:bottom-6 w-[calc(100vw-1.5rem)] sm:w-[400px] h-[min(80vh,610px)] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden no-print"
      >
        {/* Header Drawer Operator */}
        <div className="bg-[#1F4E78] text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0D6EFD] flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold truncate">Chat Admin Dinas</h2>
                {adminOnline && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-300/40 text-emerald-100 text-[10px] font-semibold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Admin Online
                  </span>
                )}
              </div>
              <p className="text-[11px] text-blue-100/90 truncate">
                {adminOnline
                  ? 'Admin Dinas sedang online & siap membantu Anda'
                  : isUsingNpsnChat
                    ? 'Terhubung langsung dengan Admin Dinas Pendidikan'
                    : 'Layanan bantuan sekolah, operator & masyarakat'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Tutup Chat Admin"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!canUseOperatorChat ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#F4F7FA]">
            <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 text-[#1F4E78] flex items-center justify-center shadow-xs mb-3">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Mulai Chat dengan Admin Dinas</h3>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Masuk dengan akun Google Anda agar percakapan tetap privat dan balasan Admin tersimpan
              otomatis. Jika Anda sudah login sebagai Operator Sekolah (NPSN), chat langsung aktif
              otomatis.
            </p>
            {errorMsg && (
              <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 w-full">
                {errorMsg}
              </p>
            )}
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="mt-4 inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-[#0B5ED7] text-white text-sm font-semibold disabled:opacity-60 transition-colors"
            >
              {signingIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              Masuk Google untuk Chat Admin
            </button>
          </div>
        ) : (
          <>
            {/* Bar Identitas Sekolah (Otomatis untuk Operator NPSN, Opsional untuk Pengunjung Google) */}
            {isUsingNpsnChat && operatorSession ? (
              <div className="bg-emerald-50/70 border-b border-emerald-200/80 px-3.5 py-2 shrink-0 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 text-xs text-slate-800">
                  <Building2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="font-semibold truncate">
                    {operatorSession.namaSekolah || `Sekolah ${operatorSession.npsn}`}
                  </span>
                </div>
                <span className="font-mono text-[11px] font-semibold text-emerald-800 bg-white border border-emerald-200 px-1.5 py-0.5 rounded shrink-0">
                  {operatorSession.npsn}
                </span>
              </div>
            ) : (
              <div className="bg-slate-50 border-b border-slate-200 px-3.5 py-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSchoolContext((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left text-xs text-slate-700"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Building2 className="w-3.5 h-3.5 text-[#1F4E78] shrink-0" />
                    <span className="truncate font-medium">
                      {schoolNameInput || 'Asal Sekolah / Instansi / Masyarakat (Opsional)'}
                    </span>
                  </span>
                  <span className="text-[11px] font-semibold text-[#0D6EFD] shrink-0">
                    {showSchoolContext ? 'Sembunyikan' : 'Isi / Ubah'}
                  </span>
                </button>

                {showSchoolContext && (
                  <div className="mt-2 pt-2 border-t border-slate-200">
                    <input
                      type="text"
                      maxLength={200}
                      value={schoolNameInput}
                      onChange={(e) => setSchoolNameInput(e.target.value)}
                      placeholder="Contoh: SMAN 1 Kendari / Sekolah Baru / Masyarakat Umum"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:border-[#0D6EFD] outline-none"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Area Riwayat Pesan */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F4F7FA]">
              {errorMsg && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {errorMsg}
                </div>
              )}

              {loadingOperator ? (
                <div className="flex items-center justify-center py-10 gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0D6EFD]" />
                  Memuat percakapan...
                </div>
              ) : operatorMessages.length === 0 ? (
                <div className="space-y-3 py-2">
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 leading-relaxed">
                    <p className="font-bold text-[#1F4E78] mb-1">
                      Halo,{' '}
                      {isUsingNpsnChat && operatorSession
                        ? `Operator ${operatorSession.namaSekolah || operatorSession.npsn}`
                        : authUser?.displayName || 'Pengguna Portal'}
                    </p>
                    <p>
                      {isUsingNpsnChat
                        ? 'Anda dapat langsung berbalas pesan dua arah secara real-time dengan Admin Dinas Pendidikan Provinsi Sulawesi Tenggara di sini.'
                        : 'Sampaikan pertanyaan, kendala pengisian data, permintaan reset sandi, atau informasi lainnya langsung ke Admin Dinas Pendidikan Provinsi Sulawesi Tenggara tanpa perlu memasukkan NPSN.'}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-500 px-1">
                      Pilih topik cepat:
                    </p>
                    {quickPromptsToShow.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => setOperatorText(prompt)}
                        className="w-full text-left px-3 py-2 text-xs text-[#1F4E78] bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded-xl transition-colors"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {operatorThread?.status === 'resolved' && (
                    <div className="text-center text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                      Percakapan ditandai selesai oleh Admin. Kirim pesan baru jika masih
                      membutuhkan bantuan.
                    </div>
                  )}
                  {operatorMessages.map((msg) => {
                    const fromOperator = msg.senderRole === 'operator';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${fromOperator ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words shadow-2xs ${
                            fromOperator
                              ? 'bg-[#0D6EFD] text-white rounded-br-sm'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                          }`}
                        >
                          {!fromOperator && (
                            <p className="text-[10px] font-bold text-[#1F4E78] mb-1">
                              Admin Dinas Pendidikan
                            </p>
                          )}
                          <p>{msg.text}</p>
                        </div>
                        <span className="text-[10px] text-slate-400 mt-1 px-1 tabular-nums">
                          {formatChatTime(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })}
                </>
              )}
              <div ref={operatorBottomRef} />
            </div>

            {/* Composer Pesan Operator */}
            <form
              onSubmit={(e) => void handleSendOperator(e)}
              className="bg-white border-t border-slate-200 p-2.5 flex items-end gap-2 shrink-0"
            >
              <textarea
                rows={2}
                maxLength={1000}
                value={operatorText}
                onChange={(e) => setOperatorText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendOperator();
                  }
                }}
                placeholder="Tulis pesan untuk Admin..."
                className="flex-1 resize-none px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#0D6EFD] outline-none"
              />
              <button
                type="submit"
                disabled={sendingOperator || !operatorText.trim()}
                className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#0D6EFD] hover:bg-[#0B5ED7] text-white disabled:opacity-50 transition-colors shrink-0"
                aria-label="Kirim Pesan"
              >
                {sendingOperator ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          </>
        )}
      </aside>
    </>
  );
}
