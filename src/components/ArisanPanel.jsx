import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  Dices,
  Download,
  ExternalLink,
  FlaskConical,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  Trash2,
  Trophy,
  UploadCloud,
  Users,
  X,
  ZoomIn
} from 'lucide-react';
import { fmtRp, formatDisplayName, formatWaLocal, hasValidWaPhone, isValidWaPhone, playSfx } from '../data/unnes';
import {
  createArisanGroup,
  deleteArisanGroup,
  fetchArisanData,
  joinArisanGroup,
  recordArisanDraw,
  sendArisanGroupInvites,
  submitArisanPayment,
  updateArisanGroup,
  uploadImage,
  verifyArisanPayment
} from '../lib/nesstipApi';
import {
  buildDynamicQris,
  getEnvDefaultQrisPayload,
  isValidQrisPayload,
  renderQrDataUrl
} from '../lib/qris';
import { supabase } from '../lib/supabase';
import { ReceiptZoomModal } from './PoBuyerTools';
import { SlidingSegmented } from './SlidingSegmented';
import { WhatsAppIcon } from './WhatsAppIcon';

const FREQ_META = {
  weekly: { label: 'Mingguan', short: '/minggu' },
  biweekly: { label: '2 Minggu', short: '/2 mgg' },
  monthly: { label: 'Bulanan', short: '/bulan' }
};

const GROUP_STATUS_META = {
  open: { label: 'Pendaftaran', cls: 'border-amber-300/80 bg-amber-50 text-amber-900' },
  running: { label: 'Berjalan', cls: 'border-sky-200 bg-sky-50 text-sky-900' },
  completed: { label: 'Selesai', cls: 'border-emerald-200 bg-emerald-50 text-emerald-900' }
};

const PAY_STATUS_META = {
  unpaid: { label: 'Belum bayar', cls: 'border-slate-200 bg-slate-100 text-slate-700' },
  pending: { label: 'Cek admin', cls: 'border-amber-300/80 bg-amber-50 text-amber-900' },
  paid: { label: 'Lunas', cls: 'border-emerald-200 bg-emerald-50 text-emerald-900' },
  rejected: { label: 'Ditolak', cls: 'border-rose-200 bg-rose-50 text-rose-800' }
};

const DEMO_GROUP_ID = 'demo_arisan_group';
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a3566]/40 focus-visible:ring-offset-1';
const CONFETTI_PIECES = [
  { left: '12%', delay: '0ms', color: '#f7ca14' },
  { left: '24%', delay: '90ms', color: '#38bdf8' },
  { left: '38%', delay: '40ms', color: '#34d399' },
  { left: '52%', delay: '130ms', color: '#f7ca14' },
  { left: '66%', delay: '60ms', color: '#fb7185' },
  { left: '78%', delay: '110ms', color: '#ffffff' },
  { left: '89%', delay: '20ms', color: '#f7ca14' }
];

function isDemoArisan(id) {
  return String(id || '').startsWith('demo_');
}

const WA_GROUP_LINK_RE = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{10,48}(\?.*)?$/i;

function isValidWaGroupLink(url) {
  return WA_GROUP_LINK_RE.test(String(url || '').trim());
}

function buildArisanShareUrl(groupId) {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://nesstip.my.id';
  return `${origin}/arisan/${encodeURIComponent(String(groupId || '').trim())}`;
}

function formatShortSharePath(groupId) {
  return `nesstip.my.id/arisan/${String(groupId || '').trim()}`;
}

function createDemoArisanSeed(profile) {
  const now = new Date().toISOString();
  const group = {
    id: DEMO_GROUP_ID,
    title: 'Arisan Mahasiswa UNNES Batch #1',
    description: 'Simulasi khusus Admin untuk menguji alur iuran QRIS dinamis, verifikasi bukti transfer, dan kocokan pemenang.',
    amount: 50000,
    frequency: 'weekly',
    max_members: 10,
    current_round: 1,
    qris_payload: profile?.qris_payload || getEnvDefaultQrisPayload() || '',
    qris_url: profile?.qris_url || '',
    status: 'running',
    created_by: profile?.id || 'demo_admin',
    created_at: now,
    is_demo: true
  };
  const members = [
    { id: 'demo_m1', group_id: DEMO_GROUP_ID, user_id: profile?.id || 'demo_admin', member_name: `${profile?.full_name || 'Admin'} (Demo)`, member_avatar: profile?.avatar_url || '', has_won: false, won_round: null, status: 'active', joined_at: now },
    { id: 'demo_m2', group_id: DEMO_GROUP_ID, user_id: 'demo_u2', member_name: 'Nadia FMIPA', member_avatar: '', has_won: false, won_round: null, status: 'active', joined_at: now },
    { id: 'demo_m3', group_id: DEMO_GROUP_ID, user_id: 'demo_u3', member_name: 'Raka Teknik', member_avatar: '', has_won: false, won_round: null, status: 'active', joined_at: now },
    { id: 'demo_m4', group_id: DEMO_GROUP_ID, user_id: 'demo_u4', member_name: 'Dina FBS', member_avatar: '', has_won: false, won_round: null, status: 'active', joined_at: now },
    { id: 'demo_m5', group_id: DEMO_GROUP_ID, user_id: 'demo_u5', member_name: 'Bima FEB', member_avatar: '', has_won: false, won_round: null, status: 'active', joined_at: now }
  ];
  const payments = members.map((m, idx) => ({
    id: `demo_p_${m.id}`,
    group_id: DEMO_GROUP_ID,
    member_id: m.id,
    user_id: m.user_id,
    round_number: 1,
    amount: 50000,
    proof_url: '',
    status: idx === 4 ? 'pending' : 'paid',
    updated_at: now
  }));
  return { group, members, payments, draws: [] };
}

function playTickSfx(pitch = 480) {
  try {
    if (typeof window === 'undefined' || localStorage.getItem('nesstip_driver_sound') === 'off') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, ctx.currentTime);
    gain.gain.setValueAtTime(0.045, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.055);
    setTimeout(() => ctx.close().catch(() => {}), 150);
  } catch {
    // ignore autoplay restriction
  }
}

export function ArisanPanel({
  profile,
  initialGroupId = '',
  onConsumeInitialGroup,
  onRequireWa,
  onOpenCountChange,
  onToast
}) {
  const isAdmin = profile?.role === 'admin';
  const [groups, setGroups] = useState([]);
  const [members, setMembers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [draws, setDraws] = useState([]);
  const [missingTable, setMissingTable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [liveStatus, setLiveStatus] = useState('connecting');
  const [demoEnabled, setDemoEnabled] = useState(false);

  // Create group modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('50000');
  const [frequency, setFrequency] = useState('weekly');
  const [maxMembers, setMaxMembers] = useState('10');
  const [createBusy, setCreateBusy] = useState(false);

  // Detail modal
  const [activeGroupId, setActiveGroupId] = useState('');
  const [detailTab, setDetailTab] = useState('members');
  const [memberQuery, setMemberQuery] = useState('');
  const [confirmJoinOpen, setConfirmJoinOpen] = useState(false);
  const [joinBusy, setJoinBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [verifyBusyId, setVerifyBusyId] = useState('');
  const [zoomProof, setZoomProof] = useState(null);
  const [shareModalGroup, setShareModalGroup] = useState(null);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [memberPhones, setMemberPhones] = useState({});
  const [waGroupLinkInput, setWaGroupLinkInput] = useState('');
  const [savingWaLink, setSavingWaLink] = useState(false);
  const [sendingInvites, setSendingInvites] = useState(false);
  const [inviteSummary, setInviteSummary] = useState(null);
  const [qrImgBroken, setQrImgBroken] = useState(false);
  const [copiedId, setCopiedId] = useState('');

  // Kocokan animation state
  const [spinning, setSpinning] = useState(false);
  const [spinProgress, setSpinProgress] = useState(0);
  const [spinCandidateId, setSpinCandidateId] = useState('');
  const [spinCandidateName, setSpinCandidateName] = useState('');
  const [justWon, setJustWon] = useState(null);
  const spinTimerRef = useRef(null);

  const loadData = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await fetchArisanData();
      setGroups((prev) => [...prev.filter((g) => isDemoArisan(g.id)), ...res.groups]);
      setMembers((prev) => [...prev.filter((m) => isDemoArisan(m.group_id)), ...res.members]);
      setPayments((prev) => [...prev.filter((p) => isDemoArisan(p.group_id)), ...res.payments]);
      setDraws((prev) => [...prev.filter((d) => isDemoArisan(d.group_id)), ...res.draws]);
      setMissingTable(res.missingTable);
    } finally {
      setLoading(false);
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    if (!supabase) return undefined;
    const ch = supabase
      .channel('nesstip-arisan-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arisan_groups' }, () => void loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arisan_members' }, () => void loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arisan_payments' }, () => void loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arisan_draws' }, () => void loadData())
      .subscribe((st) => setLiveStatus(st === 'SUBSCRIBED' ? 'live' : 'connecting'));
    return () => {
      clearTimeout(spinTimerRef.current);
      supabase.removeChannel(ch);
    };
  }, [loadData]);

  // Escape closes topmost modal first
  useEffect(() => {
    if (!createOpen && !activeGroupId && !confirmJoinOpen && !shareModalGroup && !confirmDeleteGroup) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || zoomProof) return;
      if (confirmDeleteGroup && !deleteBusy) setConfirmDeleteGroup(null);
      else if (confirmJoinOpen && !joinBusy) setConfirmJoinOpen(false);
      else if (shareModalGroup) setShareModalGroup(null);
      else if (createOpen && !createBusy) setCreateOpen(false);
      else if (activeGroupId && !spinning) setActiveGroupId('');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [createOpen, createBusy, activeGroupId, confirmJoinOpen, joinBusy, shareModalGroup, confirmDeleteGroup, deleteBusy, zoomProof, spinning]);

  // Sinkronkan input link grup WA hanya saat berpindah grup (jangan hapus ketikan saat realtime refresh)
  useEffect(() => {
    setQrImgBroken(false);
    if (!activeGroupId) {
      setWaGroupLinkInput('');
      setInviteSummary(null);
      return;
    }
    const found = groups.find((g) => g.id === activeGroupId);
    setWaGroupLinkInput(found?.wa_group_link || '');
    setInviteSummary(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroupId]);

  // Ambil nomor WA anggota khusus Admin saat membuka detail grup nyata
  useEffect(() => {
    if (!isAdmin || !activeGroupId || isDemoArisan(activeGroupId) || !supabase) return undefined;
    const userIds = Array.from(
      new Set(
        members
          .filter((m) => m.group_id === activeGroupId && m.status !== 'removed' && m.user_id)
          .map((m) => m.user_id)
      )
    );
    if (userIds.length === 0) return undefined;
    let active = true;
    supabase
      .from('profiles')
      .select('id,phone')
      .in('id', userIds)
      .then(({ data, error }) => {
        if (!active || error || !Array.isArray(data)) return;
        setMemberPhones((prev) => {
          const next = { ...prev };
          for (const row of data) {
            if (row?.id && row?.phone) next[row.id] = row.phone;
          }
          return next;
        });
      });
    return () => {
      active = false;
    };
  }, [isAdmin, activeGroupId, members]);

  useEffect(() => {
    const id = String(initialGroupId || '').trim();
    if (!id || loading) return;
    const found = groups.find((g) => g.id === id);
    if (found) {
      setActiveGroupId(found.id);
      setDetailTab(found.status === 'running' ? 'draw' : 'members');
      playSfx('pop');
    } else {
      onToast?.('Link grup arisan tidak ditemukan.', 'warning');
    }
    onConsumeInitialGroup?.();
  }, [initialGroupId, loading, groups, onConsumeInitialGroup, onToast]);

  const groupStats = useMemo(() => {
    const real = groups.filter((g) => !isDemoArisan(g.id));
    return {
      total: real.length,
      open: real.filter((g) => g.status === 'open').length,
      running: real.filter((g) => g.status === 'running').length
    };
  }, [groups]);

  useEffect(() => {
    onOpenCountChange?.(groupStats.open);
  }, [groupStats.open, onOpenCountChange]);

  const activeGroup = useMemo(() => groups.find((g) => g.id === activeGroupId) || null, [groups, activeGroupId]);
  const groupMembers = useMemo(
    () => (activeGroup ? members.filter((m) => m.group_id === activeGroup.id && m.status !== 'removed') : []),
    [activeGroup, members]
  );
  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return groupMembers;
    return groupMembers.filter((m) => String(m.member_name || '').toLowerCase().includes(q));
  }, [groupMembers, memberQuery]);
  const myMember = useMemo(
    () => groupMembers.find((m) => m.user_id === profile?.id) || null,
    [groupMembers, profile?.id]
  );
  const roundPayments = useMemo(
    () => (activeGroup ? payments.filter((p) => p.group_id === activeGroup.id && p.round_number === activeGroup.current_round) : []),
    [activeGroup, payments]
  );
  const groupDraws = useMemo(
    () => (activeGroup ? draws.filter((d) => d.group_id === activeGroup.id).sort((a, b) => b.round_number - a.round_number) : []),
    [activeGroup, draws]
  );

  const paymentByMemberId = useMemo(() => {
    const m = {};
    for (const p of roundPayments) m[p.member_id] = p;
    return m;
  }, [roundPayments]);

  const eligibleCandidates = useMemo(
    () => groupMembers.filter((m) => !m.has_won && paymentByMemberId[m.id]?.status === 'paid'),
    [groupMembers, paymentByMemberId]
  );
  const paidCount = useMemo(
    () => groupMembers.filter((m) => paymentByMemberId[m.id]?.status === 'paid').length,
    [groupMembers, paymentByMemberId]
  );
  const pendingCount = useMemo(
    () => groupMembers.filter((m) => paymentByMemberId[m.id]?.status === 'pending').length,
    [groupMembers, paymentByMemberId]
  );
  const potAmount = useMemo(
    () => (activeGroup ? paidCount * Number(activeGroup.amount || 0) : 0),
    [activeGroup, paidCount]
  );

  const applyDemoSeed = (openModal = false) => {
    const seed = createDemoArisanSeed(profile);
    setDemoEnabled(true);
    setGroups((prev) => [seed.group, ...prev.filter((g) => !isDemoArisan(g.id))]);
    setMembers((prev) => [...seed.members, ...prev.filter((m) => !isDemoArisan(m.group_id))]);
    setPayments((prev) => [...seed.payments, ...prev.filter((p) => !isDemoArisan(p.group_id))]);
    setDraws((prev) => [...seed.draws, ...prev.filter((d) => !isDemoArisan(d.group_id))]);
    setJustWon(null);
    setSpinProgress(0);
    setSpinCandidateId('');
    setSpinCandidateName('');
    if (openModal) {
      setActiveGroupId(DEMO_GROUP_ID);
      setDetailTab('draw');
    }
  };

  const handleToggleDemo = () => {
    if (!isAdmin) return;
    if (demoEnabled) {
      setDemoEnabled(false);
      setGroups((prev) => prev.filter((g) => !isDemoArisan(g.id)));
      setMembers((prev) => prev.filter((m) => !isDemoArisan(m.group_id)));
      setPayments((prev) => prev.filter((p) => !isDemoArisan(p.group_id)));
      setDraws((prev) => prev.filter((d) => !isDemoArisan(d.group_id)));
      if (isDemoArisan(activeGroupId)) setActiveGroupId('');
      onToast?.('Mode Demo Arisan dimatikan.', 'info');
      return;
    }
    applyDemoSeed(true);
    playSfx('pop');
    onToast?.('Demo aktif — tekan Kocok Pemenang atau cek tab Bayar.', 'success');
  };

  const copyText = async (text, key, successMsg) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedId(key);
      playSfx('tap');
      onToast?.(successMsg, 'success');
      setTimeout(() => setCopiedId((cur) => (cur === key ? '' : cur)), 1600);
    } catch {
      onToast?.('Gagal menyalin otomatis. Coba salin manual.', 'warning');
    }
  };

  const handleCopyMemberSummary = () => {
    if (!activeGroup) return;
    const lines = [
      `Rekap Arisan: ${activeGroup.title} (Putaran #${activeGroup.current_round})`,
      `Iuran: ${fmtRp(activeGroup.amount)} · Lunas: ${paidCount}/${groupMembers.length}`,
      '',
      ...groupMembers.map((m, idx) => {
        const payLabel = (PAY_STATUS_META[paymentByMemberId[m.id]?.status || 'unpaid'] || PAY_STATUS_META.unpaid).label;
        const winTxt = m.has_won ? ` [Menang #${m.won_round}]` : '';
        return `${idx + 1}. ${formatDisplayName(m.member_name)} — ${payLabel}${winTxt}`;
      })
    ];
    void copyText(lines.join('\n'), `members-${activeGroup.id}`, 'Rekap peserta arisan disalin!');
  };

  const handleCopyWinnerAnnouncement = () => {
    if (!activeGroup || !justWon) return;
    const msg = [
      `Hasil Kocokan ${activeGroup.title}`,
      `Putaran #${justWon.round_number}`,
      `Pemenang: ${justWon.winner_name}`,
      `Total Pot: ${fmtRp(justWon.pot_amount)}`,
      '',
      'Cek riwayat lengkap:',
      buildArisanShareUrl(activeGroup.id)
    ].join('\n');
    void copyText(msg, `win-${activeGroup.id}`, 'Pengumuman pemenang siap dikirim ke WA!');
  };

  const handleCopyAllMemberPhones = () => {
    if (!activeGroup) return;
    const rows = groupMembers
      .map((m) => {
        const rawPhone = isDemoArisan(activeGroup.id)
          ? (m.user_id === profile?.id ? profile?.phone : '')
          : memberPhones[m.user_id] || '';
        if (!isValidWaPhone(rawPhone)) return null;
        return `${formatDisplayName(m.member_name)} — ${formatWaLocal(rawPhone)}`;
      })
      .filter(Boolean);
    if (rows.length === 0) {
      onToast?.('Belum ada nomor WA anggota valid yang tersimpan.', 'warning');
      return;
    }
    const text = [
      `Daftar WA Anggota: ${activeGroup.title} (${rows.length}/${groupMembers.length} nomor valid)`,
      '',
      ...rows
    ].join('\n');
    void copyText(text, `wa-all-${activeGroup.id}`, `${rows.length} nomor WA anggota disalin!`);
  };

  const handleSaveWaGroupLink = async () => {
    if (!activeGroup) return;
    const clean = waGroupLinkInput.trim();
    if (clean && !isValidWaGroupLink(clean)) {
      onToast?.('Format link harus https://chat.whatsapp.com/...', 'warning');
      return;
    }
    setSavingWaLink(true);
    try {
      if (isDemoArisan(activeGroup.id)) {
        setGroups((prev) => prev.map((g) => (g.id === activeGroup.id ? { ...g, wa_group_link: clean } : g)));
        playSfx('success');
        onToast?.('Link grup WA disimpan di mode demo.', 'success');
        return;
      }
      const up = await updateArisanGroup(activeGroup.id, { wa_group_link: clean });
      setGroups((prev) => prev.map((g) => (g.id === up.id ? up : g)));
      playSfx('success');
      onToast?.('Link grup WA berhasil disimpan.', 'success');
    } catch (err) {
      playSfx('alert');
      onToast?.(err?.message || 'Gagal menyimpan link grup WA.', 'error');
    } finally {
      setSavingWaLink(false);
    }
  };

  const handleSendWaGroupInvites = async ({ testOnly = false } = {}) => {
    if (!activeGroup) return;
    const cleanLink = waGroupLinkInput.trim();
    if (!isValidWaGroupLink(cleanLink)) {
      onToast?.('Tempel link undangan grup WA resmi dulu (https://chat.whatsapp.com/...).', 'warning');
      return;
    }
    setSendingInvites(true);
    setInviteSummary(null);
    try {
      if (isDemoArisan(activeGroup.id) && !testOnly) {
        const fakeTotal = groupMembers.length;
        setGroups((prev) => prev.map((g) => (g.id === activeGroup.id ? { ...g, wa_group_link: cleanLink } : g)));
        setInviteSummary({ sent: fakeTotal, failed: 0, skippedNoPhone: 0, total: fakeTotal, demo: true });
        playSfx('success');
        onToast?.(`Simulasi demo: ${fakeTotal} undangan grup WA siap dikirim.`, 'success');
        return;
      }
      const out = await sendArisanGroupInvites({
        groupId: activeGroup.id,
        groupLink: cleanLink,
        title: activeGroup.title,
        testOnly
      });
      setGroups((prev) => prev.map((g) => (g.id === activeGroup.id ? { ...g, wa_group_link: cleanLink } : g)));
      setInviteSummary(out);
      playSfx('success');
      onToast?.(
        testOnly
          ? 'Pesan tes undangan grup terkirim ke WA Admin!'
          : `Undangan terkirim: ${out.sent}/${out.total} anggota${out.failed ? ` (${out.failed} gagal)` : ''}.`,
        out.failed > 0 ? 'warning' : 'success'
      );
    } catch (err) {
      playSfx('alert');
      onToast?.(err?.message || 'Gagal mengirim undangan grup WA.', 'error');
    } finally {
      setSendingInvites(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!confirmDeleteGroup || !isAdmin || deleteBusy) return;
    const target = confirmDeleteGroup;
    setDeleteBusy(true);
    try {
      if (!isDemoArisan(target.id)) {
        await deleteArisanGroup(target.id);
      } else {
        setDemoEnabled(false);
      }
      setGroups((prev) => prev.filter((g) => g.id !== target.id));
      setMembers((prev) => prev.filter((m) => m.group_id !== target.id));
      setPayments((prev) => prev.filter((p) => p.group_id !== target.id));
      setDraws((prev) => prev.filter((d) => d.group_id !== target.id));
      if (activeGroupId === target.id) setActiveGroupId('');
      if (shareModalGroup?.id === target.id) setShareModalGroup(null);
      setConfirmDeleteGroup(null);
      playSfx('pop');
      onToast?.(`Grup "${target.title}" dihapus.`, 'success');
    } catch (err) {
      playSfx('alert');
      onToast?.(err?.message || 'Gagal menghapus grup arisan.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!title.trim() || !isAdmin) return;
    if (missingTable) {
      onToast?.('Tabel Arisan belum aktif — jalankan supabase/migrate_v23_arisan.sql di Supabase.', 'warning');
      return;
    }
    const cleanAmount = Math.round(Number(String(amount).replace(/\D/g, '')) || 0);
    const cleanMax = Math.round(Number(String(maxMembers).replace(/\D/g, '')) || 0);
    if (cleanAmount < 1000) {
      onToast?.('Nominal iuran minimal Rp 1.000.', 'warning');
      return;
    }
    if (cleanMax < 2 || cleanMax > 100) {
      onToast?.('Jumlah anggota harus antara 2 sampai 100 orang.', 'warning');
      return;
    }
    setCreateBusy(true);
    try {
      const created = await createArisanGroup({
        admin: profile,
        title,
        description: desc,
        amount: cleanAmount,
        frequency,
        max_members: cleanMax
      });
      setGroups((prev) => [created, ...prev.filter((g) => g.id !== created.id)]);
      setTitle('');
      setDesc('');
      setAmount('50000');
      setMaxMembers('10');
      setCreateOpen(false);
      setActiveGroupId(created.id);
      setDetailTab('members');
      setShareModalGroup(created);
      playSfx('success');
      onToast?.(`Grup "${created.title}" berhasil dibuat.`, 'success');
    } catch (err) {
      playSfx('alert');
      onToast?.(err?.message || 'Gagal membuat grup arisan. Pastikan migrate_v23 sudah dijalankan.', 'error');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleJoinConfirm = async () => {
    if (!activeGroup) return;
    if (!hasValidWaPhone(profile)) {
      setConfirmJoinOpen(false);
      onRequireWa?.('general', () => setConfirmJoinOpen(true));
      return;
    }
    setJoinBusy(true);
    try {
      if (isDemoArisan(activeGroup.id)) {
        setConfirmJoinOpen(false);
        onToast?.('Akun admin sudah terdaftar di grup demo.', 'info');
        return;
      }
      const m = await joinArisanGroup({ groupId: activeGroup.id, user: profile });
      setMembers((prev) => [...prev.filter((x) => x.id !== m.id), m]);
      setConfirmJoinOpen(false);
      playSfx('success');
      onToast?.(`Berhasil bergabung ke ${activeGroup.title}.`, 'success');
    } catch (err) {
      playSfx('alert');
      onToast?.(err?.message || 'Gagal bergabung ke arisan.', 'error');
    } finally {
      setJoinBusy(false);
    }
  };

  const handleUploadProof = async (file) => {
    if (!file || !activeGroup || !myMember) return;
    setUploadBusy(true);
    try {
      if (isDemoArisan(activeGroup.id)) {
        const reader = new FileReader();
        reader.onload = () => {
          const url = String(reader.result || '');
          setPayments((prev) =>
            prev.map((p) =>
              p.member_id === myMember.id && p.round_number === activeGroup.current_round
                ? { ...p, proof_url: url, status: 'pending' }
                : p
            )
          );
          playSfx('success');
          onToast?.('Simulasi bukti terunggah (status: Cek admin).', 'success');
          setUploadBusy(false);
        };
        reader.readAsDataURL(file);
        return;
      }
      const proofUrl = await uploadImage('payment-proofs', file, `arisan-${activeGroup.id}-r${activeGroup.current_round}-${myMember.id}`);
      const saved = await submitArisanPayment({
        groupId: activeGroup.id,
        memberId: myMember.id,
        userId: profile.id,
        roundNumber: activeGroup.current_round,
        amount: activeGroup.amount,
        proofUrl
      });
      setPayments((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      playSfx('success');
      onToast?.('Bukti pembayaran terkirim. Menunggu verifikasi admin.', 'success');
    } catch (err) {
      playSfx('alert');
      onToast?.(err?.message || 'Gagal mengunggah bukti bayar.', 'error');
    } finally {
      if (!isDemoArisan(activeGroup.id)) setUploadBusy(false);
    }
  };

  const handleVerifyPayment = async (payment, nextStatus) => {
    if (!isAdmin || !payment) return;
    setVerifyBusyId(payment.id);
    try {
      if (isDemoArisan(payment.group_id)) {
        setPayments((prev) => prev.map((p) => (p.id === payment.id ? { ...p, status: nextStatus } : p)));
        playSfx(nextStatus === 'paid' ? 'success' : 'alert');
        onToast?.(nextStatus === 'paid' ? 'Simulasi: pembayaran lunas.' : 'Simulasi: bukti ditolak.', 'info');
        return;
      }
      const up = await verifyArisanPayment(payment.id, nextStatus, profile.id);
      setPayments((prev) => prev.map((p) => (p.id === up.id ? up : p)));
      playSfx(nextStatus === 'paid' ? 'success' : 'alert');
      onToast?.(nextStatus === 'paid' ? 'Iuran dikonfirmasi Lunas.' : 'Bukti ditolak — minta anggota upload ulang.', nextStatus === 'paid' ? 'success' : 'warning');
    } catch (err) {
      onToast?.(err?.message || 'Gagal memperbarui status pembayaran.', 'error');
    } finally {
      setVerifyBusyId('');
    }
  };

  const handleStartDraw = () => {
    if (!isAdmin || !activeGroup || spinning) return;
    if (eligibleCandidates.length === 0) {
      onToast?.('Belum ada anggota yang Lunas & belum menang di putaran ini.', 'warning');
      return;
    }

    setSpinning(true);
    setSpinProgress(0);
    setJustWon(null);
    const pool = [...eligibleCandidates];
    const winner = pool[Math.floor(Math.random() * pool.length)];
    const currentRound = activeGroup.current_round;
    const currentPot = potAmount;
    const remainingAfter = groupMembers.filter((m) => !m.has_won && m.id !== winner.id).length;
    const nextStatus = remainingAfter === 0 ? 'completed' : 'running';
    const nextRound = remainingAfter === 0 ? currentRound : currentRound + 1;

    let step = 0;
    const totalSteps = 26;
    const runTick = () => {
      const picked = pool[step % pool.length];
      setSpinCandidateId(picked.id);
      setSpinCandidateName(formatDisplayName(picked.member_name));
      setSpinProgress(Math.round(((step + 1) / totalSteps) * 100));
      playTickSfx(380 + (step / totalSteps) * 320);
      step += 1;
      if (step < totalSteps) {
        const delay = 52 + Math.pow(step / totalSteps, 2.25) * 255;
        spinTimerRef.current = setTimeout(runTick, delay);
      } else {
        setSpinCandidateId(winner.id);
        setSpinCandidateName(formatDisplayName(winner.member_name));
        setSpinProgress(100);
        void (async () => {
          try {
            if (isDemoArisan(activeGroup.id)) {
              const now = new Date().toISOString();
              const demoDraw = {
                id: `demo_draw_${Date.now()}`,
                group_id: activeGroup.id,
                round_number: currentRound,
                winner_member_id: winner.id,
                winner_user_id: winner.user_id,
                winner_name: winner.member_name,
                pot_amount: currentPot,
                drawn_at: now
              };
              setDraws((prev) => [demoDraw, ...prev]);
              setMembers((prev) =>
                prev.map((m) => (m.id === winner.id ? { ...m, has_won: true, won_round: currentRound, won_at: now } : m))
              );
              if (nextStatus === 'running') {
                setPayments((prev) => [
                  ...prev,
                  ...groupMembers.map((m) => ({
                    id: `demo_p_${m.id}_r${nextRound}`,
                    group_id: activeGroup.id,
                    member_id: m.id,
                    user_id: m.user_id,
                    round_number: nextRound,
                    amount: activeGroup.amount,
                    proof_url: '',
                    status: 'paid',
                    updated_at: now
                  }))
                ]);
              }
              setGroups((prev) =>
                prev.map((g) => (g.id === activeGroup.id ? { ...g, current_round: nextRound, status: nextStatus } : g))
              );
            } else {
              const res = await recordArisanDraw({
                groupId: activeGroup.id,
                roundNumber: currentRound,
                winnerMember: winner,
                potAmount: currentPot,
                adminId: profile.id,
                nextRound,
                nextStatus
              });
              setDraws((prev) => [res.draw, ...prev]);
              setMembers((prev) =>
                prev.map((m) => (m.id === winner.id ? { ...m, has_won: true, won_round: currentRound } : m))
              );
              if (res.updatedGroup) {
                setGroups((prev) => prev.map((g) => (g.id === activeGroup.id ? res.updatedGroup : g)));
              }
            }
            setJustWon({ winner_name: formatDisplayName(winner.member_name), round_number: currentRound, pot_amount: currentPot });
            playSfx('success');
            onToast?.(`Pemenang Putaran #${currentRound}: ${formatDisplayName(winner.member_name)}.`, 'success');
          } catch (err) {
            playSfx('alert');
            onToast?.(err?.message || 'Gagal menyimpan hasil kocokan.', 'error');
          } finally {
            setSpinning(false);
          }
        })();
      }
    };
    runTick();
  };

  const activeGroupQr = useMemo(() => {
    if (!activeGroup) return { url: '', merchant: '', fallbackUrl: '', source: 'none' };
    const isOwnerOrAdmin = isAdmin || activeGroup.created_by === profile?.id;
    const candidates = [
      { source: 'group', payload: String(activeGroup.qris_payload || '').trim() },
      { source: 'profile', payload: isOwnerOrAdmin ? String(profile?.qris_payload || '').trim() : '' },
      { source: 'env', payload: getEnvDefaultQrisPayload() }
    ];
    for (const item of candidates) {
      if (item.payload && isValidQrisPayload(item.payload)) {
        try {
          const dyn = buildDynamicQris(item.payload, activeGroup.amount);
          const payloadStr = typeof dyn === 'string' ? dyn : dyn.payload;
          const merchant = typeof dyn === 'object' ? dyn.merchantName : 'Arisan Nesstip';
          return {
            url: renderQrDataUrl(payloadStr, 6, 3),
            merchant,
            fallbackUrl: '',
            source: item.source
          };
        } catch {
          // Lanjut coba sumber QRIS berikutnya
        }
      }
    }
    const fallbackUrl =
      String(activeGroup.qris_url || '').trim() ||
      (isOwnerOrAdmin ? String(profile?.qris_url || '').trim() : '');
    if (fallbackUrl) {
      return { url: '', merchant: '', fallbackUrl, source: 'image' };
    }
    return { url: '', merchant: '', fallbackUrl: '', source: 'none' };
  }, [activeGroup, isAdmin, profile?.id, profile?.qris_payload, profile?.qris_url]);

  return (
    <div className="anim-panel min-w-0 max-w-full space-y-5 overflow-x-clip">
      {/* Header (Public Arisan Resmi: clean single elevation, crisp tabular summary) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold tracking-[-0.02em] text-[#022638]">
                Arisan Resmi
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  liveStatus === 'live'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${liveStatus === 'live' ? 'bg-emerald-600' : 'bg-amber-600'}`} />
                {liveStatus === 'live' ? 'Live' : 'Sinkron'}
              </span>
            </div>

            <p className="max-w-[62ch] text-sm leading-relaxed text-slate-600">
              {isAdmin
                ? 'Kelola iuran QRIS dinamis, verifikasi bukti transfer, dan kocok pemenang transparan per putaran.'
                : 'Ikut arisan resmi kampus Nesstip — bayar pakai QRIS dinamis, pantau status lunas, dan lihat hasil kocokan secara transparan.'}
            </p>

            <div className="num flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs font-semibold text-slate-600">
              <span><strong className="text-[#022638]">{groupStats.total}</strong> grup</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span><strong className="text-amber-800">{groupStats.open}</strong> pendaftaran</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span><strong className="text-[#0a3566]">{groupStats.running}</strong> berjalan</span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={handleToggleDemo}
                className={`anim-press inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold ${FOCUS_RING} ${
                  demoEnabled
                    ? 'border-violet-500 bg-violet-600 text-white'
                    : 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100'
                }`}
              >
                <FlaskConical className="h-4 w-4" />
                <span>{demoEnabled ? 'Demo aktif' : 'Mode demo'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadData(true)}
              aria-label="Muat ulang data arisan"
              className={`anim-press inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#022638] ${FOCUS_RING}`}
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className={`anim-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] ${FOCUS_RING}`}
              >
                <Plus className="h-4 w-4" />
                <span>Buat arisan</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {missingTable && groups.length === 0 ? (
        <div className="rounded-2xl border border-amber-300 bg-[#fffdf2] p-6 text-center text-sm leading-relaxed text-[#6b5000]">
          <p className="font-bold text-[#022638]">Tabel database Arisan belum aktif.</p>
          <p className="mt-1 text-xs">
            {isAdmin ? (
              <>
                Jalankan <code className="rounded bg-amber-100/80 px-1.5 py-0.5 font-mono text-[#022638]">supabase/migrate_v23_arisan.sql</code> di Supabase SQL Editor. Untuk mencoba alur sekarang, tekan <strong>Mode demo</strong> di kanan atas.
              </>
            ) : (
              'Fitur Arisan sedang disiapkan oleh Admin Nesstip. Silakan cek kembali sebentar lagi.'
            )}
          </p>
        </div>
      ) : loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <Dices className="mx-auto mb-2.5 h-8 w-8 text-slate-400" />
          <h3 className="text-sm font-extrabold text-[#022638]">Belum ada grup arisan</h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-600">
            {isAdmin
              ? 'Buat batch pertama untuk mulai menerima anggota, atau jalankan Mode demo untuk menguji animasi kocokan.'
              : 'Belum ada batch arisan yang dibuka saat ini. Pantau terus untuk pendaftaran batch berikutnya.'}
          </p>
          {isAdmin && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={handleToggleDemo}
                className={`anim-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#0a3566] hover:bg-slate-50 ${FOCUS_RING}`}
              >
                <FlaskConical className="h-3.5 w-3.5" /> Coba demo
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className={`anim-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] ${FOCUS_RING}`}
              >
                <Plus className="h-3.5 w-3.5" /> Buat arisan
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="anim-stagger grid items-stretch gap-4 md:grid-cols-2">
          {groups.map((g) => {
            const gMembers = members.filter((m) => m.group_id === g.id && m.status !== 'removed');
            const gPaid = gMembers.filter((m) =>
              payments.some((p) => p.group_id === g.id && p.member_id === m.id && p.round_number === g.current_round && p.status === 'paid')
            ).length;
            const st = GROUP_STATUS_META[g.status] || GROUP_STATUS_META.open;
            const freq = FREQ_META[g.frequency] || FREQ_META.weekly;
            const pct = Math.min(100, Math.round((gMembers.length / Math.max(1, g.max_members)) * 100));
            return (
              <article
                key={g.id}
                className="flex h-full min-w-0 flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 transition-all hover:border-[#0a3566]/35 hover:shadow-sm"
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isDemoArisan(g.id) && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-50 px-2.5 py-0.5 text-[11px] font-bold text-violet-800">
                          <FlaskConical className="h-3 w-3" /> Demo
                        </span>
                      )}
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                    <span className="num text-sm font-extrabold text-[#0a3566]">
                      {fmtRp(g.amount)}<span className="text-[11px] font-semibold text-slate-500">{freq.short}</span>
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-base font-extrabold leading-snug tracking-[-0.01em] text-[#022638]">{g.title}</h3>
                    {g.description && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">{g.description}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => void copyText(buildArisanShareUrl(g.id), `card-url-${g.id}`, 'Link disalin!')}
                      title="Salin link arisan"
                      className={`group mt-1 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-slate-50 px-2 py-1 font-mono text-[11px] font-medium text-slate-600 transition-colors hover:bg-[#eef3f8] hover:text-[#0a3566] ${FOCUS_RING}`}
                    >
                      <span className="truncate">{formatShortSharePath(g.id)}</span>
                      {copiedId === `card-url-${g.id}` ? (
                        <Check className="h-3 w-3 shrink-0 text-emerald-700" />
                      ) : (
                        <Copy className="h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100" />
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Anggota</div>
                      <div className="num mt-0.5 font-extrabold text-[#022638]">{gMembers.length}/{g.max_members}</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Putaran</div>
                      <div className="num mt-0.5 font-extrabold text-[#022638]">#{g.current_round}</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Pot lunas</div>
                      <div className="num mt-0.5 font-extrabold text-[#0a3566]">{fmtRp(gPaid * Number(g.amount || 0))}</div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="num flex items-center justify-between text-[10px] font-semibold text-slate-500">
                      <span>Terisi</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                      <div className="h-full rounded-full bg-[#0a3566] transition-[width] duration-300" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 border-t border-slate-100 pt-3.5">
                  <button
                    type="button"
                    onClick={() => void copyText(buildArisanShareUrl(g.id), `card-btn-${g.id}`, 'Link disalin!')}
                    className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#0a3566] hover:bg-slate-50 ${FOCUS_RING}`}
                  >
                    {copiedId === `card-btn-${g.id}` ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedId === `card-btn-${g.id}` ? 'Disalin' : 'Salin link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareModalGroup(g)}
                    aria-label="Bagikan link arisan"
                    className={`anim-press inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0a3566] hover:bg-slate-50 ${FOCUS_RING}`}
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGroupId(g.id);
                      setDetailTab(g.status === 'running' ? 'draw' : 'members');
                      setMemberQuery('');
                      setJustWon(null);
                    }}
                    className={`anim-press h-10 flex-1 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] ${FOCUS_RING}`}
                  >
                    {isAdmin
                      ? 'Kelola'
                      : g.status === 'open' && !gMembers.some((m) => m.user_id === profile?.id)
                        ? 'Lihat & gabung'
                        : 'Lihat detail'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Buat Grup Arisan */}
      {createOpen && (
        <div
          onClick={(e) => e.target === e.currentTarget && !createBusy && setCreateOpen(false)}
          className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <form
            onSubmit={handleCreateGroup}
            className="anim-dialog w-full max-w-md space-y-4 rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#022638] shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold">Buat grup arisan</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Tutup"
                className={`flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 ${FOCUS_RING}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1.5">
                <span className="font-bold text-[#022638]">Nama arisan</span>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Arisan Bulanan UNNES #1"
                  className={`h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm outline-none focus:border-[#0a3566] focus:bg-white ${FOCUS_RING}`}
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="font-bold text-[#022638]">Iuran (Rp)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 9))}
                    placeholder="cth: 5000"
                    className={`num h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-extrabold outline-none focus:border-[#0a3566] focus:bg-white ${FOCUS_RING}`}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="font-bold text-[#022638]">Maks. anggota</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={maxMembers}
                    onChange={(e) => setMaxMembers(e.target.value.replace(/\D/g, '').slice(0, 3))}
                    placeholder="2–100"
                    className={`num h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold outline-none focus:border-[#0a3566] focus:bg-white ${FOCUS_RING}`}
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[5000, 10000, 20000, 50000, 100000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(String(preset))}
                    className={`num rounded-full border px-2.5 py-1 text-[11px] font-bold ${FOCUS_RING} ${
                      Number(amount) === preset
                        ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                    }`}
                  >
                    {fmtRp(preset)}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <span className="block font-bold text-[#022638]">Frekuensi kocokan</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {Object.entries(FREQ_META).map(([key, meta]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFrequency(key)}
                      className={`anim-press h-9 rounded-xl border text-xs font-bold ${FOCUS_RING} ${
                        frequency === key
                          ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                      }`}
                    >
                      {meta.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="font-bold text-[#022638]">Aturan singkat</span>
                <textarea
                  rows={2}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Contoh: Batas bayar Minggu 18.00 WIB, kocokan 20.00 WIB."
                  className={`w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-xs outline-none focus:border-[#0a3566] focus:bg-white ${FOCUS_RING}`}
                />
              </label>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-slate-600">Estimasi pot penuh</span>
                <span className="num text-sm font-extrabold text-[#0a3566]">
                  {fmtRp((Number(String(amount).replace(/\D/g, '')) || 0) * (Number(String(maxMembers).replace(/\D/g, '')) || 0))}
                </span>
              </div>

              <p className="rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2 text-[11px] leading-relaxed text-[#6b5000]">
                QRIS dinamis otomatis memakai QRIS pada <strong>Profil Admin</strong> kamu (atau cadangan global).
              </p>
            </div>

            <button
              type="submit"
              disabled={createBusy}
              className={`anim-press h-11 w-full rounded-xl bg-[#0a3566] text-sm font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60 ${FOCUS_RING}`}
            >
              {createBusy ? 'Membuat grup...' : 'Simpan & buka grup'}
            </button>
          </form>
        </div>
      )}

      {/* Modal Detail Grup Arisan */}
      {activeGroup && (
        <div
          onClick={(e) => e.target === e.currentTarget && !spinning && setActiveGroupId('')}
          className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeGroup.title}
            className="anim-dialog flex max-h-[93dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white text-[#022638] shadow-2xl sm:rounded-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {isDemoArisan(activeGroup.id) && (
                    <span className="rounded-full border border-violet-300 bg-violet-50 px-2 py-0.5 text-[11px] font-bold text-violet-800">Demo</span>
                  )}
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${(GROUP_STATUS_META[activeGroup.status] || GROUP_STATUS_META.open).cls}`}>
                    {(GROUP_STATUS_META[activeGroup.status] || GROUP_STATUS_META.open).label}
                  </span>
                </div>
                <h3 className="truncate text-base font-extrabold tracking-[-0.01em] text-[#022638]">
                  {activeGroup.title}
                </h3>
                <p className="num text-xs text-slate-600">
                  {fmtRp(activeGroup.amount)}{(FREQ_META[activeGroup.frequency] || FREQ_META.weekly).short} · Putaran #{activeGroup.current_round} · Pot <strong className="text-[#0a3566]">{fmtRp(potAmount)}</strong>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {isDemoArisan(activeGroup.id) && (
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={() => {
                      applyDemoSeed(false);
                      onToast?.('Data demo direset ke Putaran #1.', 'info');
                    }}
                    className={`anim-press inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 ${FOCUS_RING}`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void copyText(buildArisanShareUrl(activeGroup.id), `head-url-${activeGroup.id}`, 'Link disalin!')}
                  className={`anim-press inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-[#0a3566] hover:bg-slate-50 ${FOCUS_RING}`}
                >
                  {copiedId === `head-url-${activeGroup.id}` ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId === `head-url-${activeGroup.id}` ? 'Disalin' : 'Salin link'}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={() => setConfirmDeleteGroup(activeGroup)}
                    aria-label="Hapus grup arisan"
                    title="Hapus grup"
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-40 ${FOCUS_RING}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => setActiveGroupId('')}
                  aria-label="Tutup detail arisan"
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 ${FOCUS_RING}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Segmented Tab Bar */}
            <div className="border-b border-slate-200/80 bg-slate-50/60 px-5 py-2.5">
              <SlidingSegmented
                tone="navy"
                size="sm"
                ariaLabel="Tab detail arisan"
                value={detailTab}
                onChange={setDetailTab}
                options={[
                  { value: 'members', label: `Peserta (${groupMembers.length})`, icon: Users },
                  { value: 'pay', label: `Bayar (${paidCount}/${groupMembers.length})`, icon: QrCode },
                  { value: 'draw', label: 'Kocokan', icon: Dices }
                ]}
              />
            </div>

            <div key={detailTab} className="anim-panel flex-1 space-y-4 overflow-y-auto px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-xs">
              {detailTab === 'members' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {groupMembers.length > 5 ? (
                      <label className="relative flex min-w-[180px] flex-1 items-center">
                        <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                        <input
                          value={memberQuery}
                          onChange={(e) => setMemberQuery(e.target.value)}
                          placeholder="Cari nama peserta..."
                          className={`h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs outline-none focus:border-[#0a3566] focus:bg-white ${FOCUS_RING}`}
                        />
                      </label>
                    ) : (
                      <span className="num text-xs font-semibold text-slate-600">
                        {paidCount} dari {groupMembers.length} sudah lunas putaran #{activeGroup.current_round}
                      </span>
                    )}
                    {groupMembers.length > 0 && (
                      <button
                        type="button"
                        onClick={handleCopyMemberSummary}
                        className={`anim-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-[#0a3566] hover:bg-slate-50 ${FOCUS_RING}`}
                      >
                        {copiedId === `members-${activeGroup.id}` ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                        Salin rekap
                      </button>
                    )}
                  </div>

                  {/* WA Group Link Card — Admin manages & blasts, Members get crisp 1-tap Join */}
                  {isAdmin && groupMembers.length > 0 ? (
                    (() => {
                      const trimmed = waGroupLinkInput.trim();
                      const validInput = isValidWaGroupLink(trimmed);
                      const savedValid = isValidWaGroupLink(activeGroup.wa_group_link || '');
                      const isDirty = trimmed !== String(activeGroup.wa_group_link || '').trim();
                      const isFull = groupMembers.length >= activeGroup.max_members;
                      return (
                        <div
                          className={`overflow-hidden rounded-2xl border ${
                            isFull
                              ? 'border-emerald-300 bg-emerald-50/60'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div
                            className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 ${
                              isFull ? 'border-b border-emerald-200/80 bg-emerald-50' : 'border-b border-slate-100 bg-slate-50/80'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#16A34A] text-white shadow-xs">
                                <WhatsAppIcon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-[#022638]">
                                  {isFull
                                    ? `Kuota penuh (${groupMembers.length}/${activeGroup.max_members}) — Grup WA`
                                    : 'Grup WhatsApp Arisan'}
                                </div>
                                <div className="text-[11px] text-slate-600">
                                  Buat grup 1× di WA, tempel link, lalu kirim otomatis ke anggota.
                                </div>
                              </div>
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                                savedValid && !isDirty
                                  ? 'border-emerald-200 bg-white text-emerald-800'
                                  : trimmed && validInput && isDirty
                                    ? 'border-amber-300 bg-[#fff9db] text-[#755800]'
                                    : 'border-slate-200 bg-white text-slate-500'
                              }`}
                            >
                              {savedValid && !isDirty
                                ? 'Tersimpan'
                                : trimmed && validInput && isDirty
                                  ? 'Belum disimpan'
                                  : 'Belum ada link'}
                            </span>
                          </div>

                          <div className="space-y-3 p-4">
                            {/* Step 1: Link Input */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-[#022638]">1. Link undangan grup WA</span>
                                {validInput && (
                                  <a
                                    href={trimmed}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`inline-flex items-center gap-1 font-bold text-[#15803D] hover:underline ${FOCUS_RING}`}
                                  >
                                    Cek link <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <div className="relative min-w-0 flex-1">
                                  <input
                                    type="url"
                                    value={waGroupLinkInput}
                                    onChange={(e) => {
                                      setWaGroupLinkInput(e.target.value);
                                      if (inviteSummary) setInviteSummary(null);
                                    }}
                                    placeholder="https://chat.whatsapp.com/AbCdEf..."
                                    className={`h-10 w-full rounded-xl border bg-white pl-3 pr-8 text-xs font-medium outline-none transition-colors focus:border-[#0a3566] ${
                                      trimmed && !validInput
                                        ? 'border-amber-400 bg-[#fffdf4]'
                                        : validInput
                                          ? 'border-emerald-300'
                                          : 'border-slate-300'
                                    } ${FOCUS_RING}`}
                                  />
                                  {validInput && (
                                    <Check className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={savingWaLink || (trimmed !== '' && !validInput) || (!isDirty && trimmed !== '')}
                                  onClick={() => void handleSaveWaGroupLink()}
                                  className={`anim-press inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-[#0a3566]/20 bg-[#eef3f8] px-4 text-xs font-extrabold text-[#0a3566] hover:bg-[#dfe8f2] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
                                >
                                  {savingWaLink ? 'Menyimpan...' : !isDirty && savedValid ? 'Tersimpan' : 'Simpan'}
                                </button>
                              </div>
                              {trimmed && !validInput && (
                                <p className="text-[11px] font-semibold text-amber-800">
                                  Wajib diawali <strong>https://chat.whatsapp.com/</strong> (link undangan resmi grup WA).
                                </p>
                              )}
                            </div>

                            {/* Step 2: Send Actions */}
                            <div className="space-y-2 border-t border-slate-100 pt-3">
                              <span className="block text-[11px] font-bold text-[#022638]">2. Bagikan ke anggota</span>
                              <button
                                type="button"
                                disabled={sendingInvites || !validInput}
                                onClick={() => void handleSendWaGroupInvites({ testOnly: false })}
                                className={`anim-press inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-xs font-extrabold text-white shadow-xs hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
                              >
                                <Send className="h-3.5 w-3.5" />
                                {sendingInvites
                                  ? 'Mengirim undangan via bot WA...'
                                  : `Kirim otomatis ke ${groupMembers.length} anggota`}
                              </button>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  disabled={sendingInvites || !validInput}
                                  onClick={() => void handleSendWaGroupInvites({ testOnly: true })}
                                  className={`anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 ${FOCUS_RING}`}
                                >
                                  Tes ke WA Admin
                                </button>
                                <button
                                  type="button"
                                  onClick={handleCopyAllMemberPhones}
                                  className={`anim-press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-[11px] font-bold text-[#0a3566] hover:bg-slate-50 ${FOCUS_RING}`}
                                >
                                  {copiedId === `wa-all-${activeGroup.id}` ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                                  {copiedId === `wa-all-${activeGroup.id}` ? 'Disalin' : 'Salin no. WA'}
                                </button>
                              </div>
                            </div>

                            {inviteSummary && (
                              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-900">
                                {inviteSummary.demo
                                  ? `Simulasi demo: ${inviteSummary.sent} pesan undangan siap dikirim ke anggota.`
                                  : inviteSummary.testOnly
                                    ? 'Pesan tes undangan berhasil dikirim ke WA Admin.'
                                    : `Selesai: ${inviteSummary.sent} terkirim · ${inviteSummary.failed} gagal · ${inviteSummary.skippedNoPhone} tanpa nomor WA.`}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()
                  ) : !isAdmin && myMember && isValidWaGroupLink(activeGroup.wa_group_link || '') ? (
                    <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#16A34A] text-white">
                          <WhatsAppIcon className="h-4 w-4" />
                        </span>
                        <div className="space-y-0.5">
                          <div className="text-xs font-extrabold text-emerald-950">Grup WhatsApp arisan tersedia</div>
                          <p className="text-[11px] text-emerald-900/80">
                            Gabung grup WA untuk koordinasi jadwal bayar dan hasil kocokan.
                          </p>
                        </div>
                      </div>
                      <a
                        href={activeGroup.wa_group_link.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`anim-press inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-4 text-xs font-extrabold text-white hover:bg-[#15803D] ${FOCUS_RING}`}
                      >
                        Gabung grup WA <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  ) : null}

                  {!myMember && activeGroup.status === 'open' && groupMembers.length < activeGroup.max_members && (
                    <button
                      type="button"
                      onClick={() => setConfirmJoinOpen(true)}
                      className={`anim-press h-10 w-full rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] ${FOCUS_RING}`}
                    >
                      Gabung arisan ({fmtRp(activeGroup.amount)}{(FREQ_META[activeGroup.frequency] || FREQ_META.weekly).short})
                    </button>
                  )}

                  {isAdmin && activeGroup.status === 'open' && groupMembers.length >= 2 && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (isDemoArisan(activeGroup.id)) {
                          setGroups((prev) => prev.map((g) => (g.id === activeGroup.id ? { ...g, status: 'running' } : g)));
                          return;
                        }
                        const up = await updateArisanGroup(activeGroup.id, { status: 'running' });
                        setGroups((prev) => prev.map((g) => (g.id === up.id ? up : g)));
                        onToast?.('Pendaftaran ditutup. Putaran #1 dimulai.', 'success');
                      }}
                      className={`anim-press h-10 w-full rounded-xl border border-amber-300 bg-[#fff9db] text-xs font-extrabold text-[#755800] hover:bg-[#fff3bf] ${FOCUS_RING}`}
                    >
                      Mulai arisan (tutup pendaftaran)
                    </button>
                  )}

                  {filteredMembers.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                      {groupMembers.length === 0
                        ? 'Belum ada anggota. Bagikan link grup agar anggota bisa mendaftar.'
                        : 'Tidak ada nama yang cocok dengan pencarian.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                      {filteredMembers.map((m, idx) => {
                        const paySt = paymentByMemberId[m.id]?.status || 'unpaid';
                        const pm = PAY_STATUS_META[paySt] || PAY_STATUS_META.unpaid;
                        return (
                          <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="num w-5 text-center text-xs font-bold text-slate-400">{idx + 1}</span>
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]">
                                {m.member_avatar ? (
                                  <img src={m.member_avatar} alt={m.member_name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                                ) : (
                                  formatDisplayName(m.member_name).charAt(0).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate text-sm font-bold text-[#022638]">{formatDisplayName(m.member_name)}</div>
                                {m.has_won && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                                    <Trophy className="h-3 w-3" /> Menang putaran #{m.won_round}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${pm.cls}`}>
                              {pm.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'pay' && (
                <div className="space-y-5">
                  <div className="space-y-3 rounded-2xl border border-[#f7ca14] bg-[#fffdf2] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#022638]">
                        {myMember ? `Iuran putaran #${activeGroup.current_round}` : `Pratinjau QRIS · Putaran #${activeGroup.current_round}`}
                      </span>
                      {myMember ? (
                        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${(PAY_STATUS_META[paymentByMemberId[myMember.id]?.status || 'unpaid']).cls}`}>
                          {(PAY_STATUS_META[paymentByMemberId[myMember.id]?.status || 'unpaid']).label}
                        </span>
                      ) : (
                        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                          {isAdmin ? 'Pratinjau Admin' : 'QRIS Resmi'}
                        </span>
                      )}
                    </div>
                    <div className="num text-2xl font-extrabold tracking-[-0.02em] text-[#0a3566]">{fmtRp(activeGroup.amount)}</div>

                    {activeGroupQr.url ? (
                      <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
                        <img src={activeGroupQr.url} alt="QRIS Dinamis Arisan" className="h-44 w-44 object-contain" />
                        <span className="text-center text-[11px] text-slate-600">
                          {activeGroupQr.merchant} · Nominal otomatis terkunci
                          {activeGroupQr.source === 'profile' ? ' (dari Profil Admin)' : activeGroupQr.source === 'env' ? ' (default sistem)' : ''}
                        </span>
                        <a
                          href={activeGroupQr.url}
                          download={`qris-arisan-${activeGroup.id}-r${activeGroup.current_round}.png`}
                          className={`anim-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-[11px] font-bold text-[#0a3566] hover:bg-slate-100 ${FOCUS_RING}`}
                        >
                          <Download className="h-3.5 w-3.5" /> Simpan QRIS
                        </a>
                      </div>
                    ) : activeGroupQr.fallbackUrl && !qrImgBroken ? (
                      <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
                        <img
                          src={activeGroupQr.fallbackUrl}
                          alt="QRIS Arisan"
                          onError={() => setQrImgBroken(true)}
                          className="h-44 w-44 rounded-lg object-contain"
                        />
                        <span className="text-center text-[11px] text-slate-600">
                          QRIS statis (pastikan nominal transfer <strong>{fmtRp(activeGroup.amount)}</strong>)
                        </span>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-amber-300 bg-white p-4 text-xs leading-relaxed text-slate-700">
                        <p className="font-bold text-[#022638]">
                          {qrImgBroken ? 'Gambar QRIS gagal dimuat.' : 'QRIS belum terpasang.'}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-600">
                          Buka menu <strong>Profil</strong> lalu unggah foto QRIS yang jelas agar payload QRIS dinamis terbaca otomatis (atau set env <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px]">VITE_DEFAULT_QRIS_PAYLOAD</code> di Vercel).
                        </p>
                      </div>
                    )}

                    {myMember ? (
                      <label className={`anim-press flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] ${FOCUS_RING}`}>
                        <UploadCloud className="h-4 w-4" />
                        <span>{uploadBusy ? 'Mengunggah...' : paymentByMemberId[myMember.id]?.proof_url ? 'Ganti bukti bayar' : 'Upload bukti transfer'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          disabled={uploadBusy}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadProof(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    ) : (
                      <p className="rounded-xl border border-dashed border-slate-300 bg-white/80 p-3 text-center text-[11px] text-slate-600">
                        Gabung grup di tab <strong>Peserta</strong> untuk mengunggah bukti pembayaran iuranmu.
                      </p>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-extrabold text-[#022638]">
                        {isAdmin ? 'Verifikasi iuran' : 'Status iuran'} · Putaran #{activeGroup.current_round}
                      </h4>
                      {pendingCount > 0 && (
                        <span className="num rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                          {pendingCount} menunggu cek
                        </span>
                      )}
                    </div>

                    {groupMembers.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                        Belum ada anggota pada putaran ini.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                        {groupMembers.map((m) => {
                          const pay = paymentByMemberId[m.id];
                          const pm = PAY_STATUS_META[pay?.status || 'unpaid'] || PAY_STATUS_META.unpaid;
                          return (
                            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3">
                              <div className="flex min-w-0 items-center gap-3">
                                {pay?.proof_url && (isAdmin || m.user_id === profile?.id) && (
                                  <button
                                    type="button"
                                    onClick={() => setZoomProof({ url: pay.proof_url, title: `Bukti bayar · ${formatDisplayName(m.member_name)}` })}
                                    aria-label={`Perbesar bukti ${formatDisplayName(m.member_name)}`}
                                    className={`relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 ${FOCUS_RING}`}
                                  >
                                    <img src={pay.proof_url} alt={`Bukti ${formatDisplayName(m.member_name)}`} className="h-full w-full object-cover" />
                                    <span className="absolute inset-0 flex items-center justify-center bg-[#022638]/40 text-white">
                                      <ZoomIn className="h-3.5 w-3.5" />
                                    </span>
                                  </button>
                                )}
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-bold text-[#022638]">{formatDisplayName(m.member_name)}</div>
                                  <span className={`mt-0.5 inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold ${pm.cls}`}>{pm.label}</span>
                                </div>
                              </div>

                              {isAdmin && pay && pay.status !== 'paid' && (
                                <div className="flex shrink-0 gap-1.5">
                                  <button
                                    type="button"
                                    disabled={verifyBusyId === pay.id}
                                    onClick={() => void handleVerifyPayment(pay, 'rejected')}
                                    className={`anim-press h-8 rounded-lg border border-rose-200 bg-rose-50 px-3 text-[11px] font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50 ${FOCUS_RING}`}
                                  >
                                    Tolak
                                  </button>
                                  <button
                                    type="button"
                                    disabled={verifyBusyId === pay.id}
                                    onClick={() => void handleVerifyPayment(pay, 'paid')}
                                    className={`anim-press h-8 rounded-lg bg-emerald-600 px-3 text-[11px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 ${FOCUS_RING}`}
                                  >
                                    Tandai lunas
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {detailTab === 'draw' && (
                <div className="space-y-4">
                  {/* Authored Moment: Draw Stage */}
                  <div
                    aria-live="polite"
                    className="relative overflow-hidden rounded-2xl bg-[#0a3566] px-5 py-7 text-center text-white"
                  >
                    {justWon && (
                      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                        {CONFETTI_PIECES.map((c, idx) => (
                          <span
                            key={idx}
                            className="confetti-piece"
                            style={{
                              left: c.left,
                              top: '8px',
                              backgroundColor: c.color,
                              animationDelay: c.delay
                            }}
                          />
                        ))}
                      </div>
                    )}

                    <div className="num text-xs font-bold text-[#f7ca14]">
                      Putaran #{justWon ? justWon.round_number : activeGroup.current_round} · Pot {fmtRp(justWon ? justWon.pot_amount : potAmount)}
                    </div>

                    <div
                      className={`mx-auto my-4 flex min-h-[96px] max-w-md flex-col items-center justify-center rounded-xl border px-4 py-4 transition-colors duration-200 ${
                        justWon
                          ? 'border-[#f7ca14] bg-[#f7ca14]/15'
                          : 'border-white/20 bg-white/10'
                      }`}
                    >
                      {spinning ? (
                        <div className="space-y-2">
                          <div className="text-2xl font-extrabold tracking-[-0.02em] text-[#f7ca14] sm:text-3xl">
                            {spinCandidateName || 'Mengocok...'}
                          </div>
                          <div className="mx-auto h-1.5 w-44 overflow-hidden rounded-full bg-white/20">
                            <div
                              className="h-full rounded-full bg-[#f7ca14] transition-[width] duration-100"
                              style={{ width: `${spinProgress}%` }}
                            />
                          </div>
                        </div>
                      ) : justWon ? (
                        <div className="anim-badge-pop space-y-1">
                          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f7ca14]">
                            <Crown className="h-4 w-4" /> Pemenang terpilih
                          </div>
                          <div className="text-2xl font-extrabold tracking-[-0.02em] text-white sm:text-3xl">
                            {justWon.winner_name}
                          </div>
                        </div>
                      ) : activeGroup.status === 'completed' ? (
                        <div className="text-sm font-extrabold text-emerald-300">
                          Seluruh anggota sudah mendapatkan giliran menang.
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="num text-base font-extrabold text-white">
                            {eligibleCandidates.length > 0
                              ? `${eligibleCandidates.length} kandidat siap dikocok`
                              : 'Belum ada kandidat lunas'}
                          </div>
                          <div className="text-xs text-blue-100">
                            {eligibleCandidates.length > 0
                              ? 'Hanya anggota Lunas dan belum menang yang ikut diundi.'
                              : 'Konfirmasi pembayaran anggota di tab Bayar terlebih dahulu.'}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {activeGroup.status !== 'completed' ? (
                        isAdmin ? (
                          eligibleCandidates.length > 0 ? (
                            <button
                              type="button"
                              disabled={spinning}
                              onClick={handleStartDraw}
                              className={`anim-press inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#f7ca14] px-6 text-sm font-extrabold text-[#022638] hover:bg-[#f8ce31] disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`}
                            >
                              <Dices className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} />
                              <span>{spinning ? 'Mengocok nama...' : `Kocok putaran #${activeGroup.current_round}`}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDetailTab('pay')}
                              className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-5 text-xs font-extrabold text-white hover:bg-white/25 ${FOCUS_RING}`}
                            >
                              <QrCode className="h-4 w-4" /> Cek pembayaran
                            </button>
                          )
                        ) : (
                          <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-4 text-xs font-semibold text-blue-100">
                            Kocokan dipimpin oleh Admin Nesstip
                          </span>
                        )
                      ) : null}

                      {justWon && (
                        <button
                          type="button"
                          onClick={handleCopyWinnerAnnouncement}
                          className={`anim-press inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 text-xs font-bold text-white hover:bg-white/20 ${FOCUS_RING}`}
                        >
                          {copiedId === `win-${activeGroup.id}` ? <Check className="h-4 w-4 text-[#f7ca14]" /> : <Copy className="h-4 w-4" />}
                          Salin pengumuman
                        </button>
                      )}
                    </div>
                  </div>

                  {eligibleCandidates.length > 0 && activeGroup.status !== 'completed' && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-600">
                        Kandidat sah putaran #{activeGroup.current_round}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {eligibleCandidates.map((m) => {
                          const active = spinCandidateId === m.id && spinning;
                          return (
                            <span
                              key={m.id}
                              className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                                active
                                  ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                              }`}
                            >
                              {formatDisplayName(m.member_name)}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-[#022638]">Riwayat pemenang</h4>
                    {groupDraws.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                        Belum ada pemenang yang tercatat.
                      </p>
                    ) : (
                      <div className="divide-y divide-amber-200/70 rounded-xl border border-amber-200 bg-[#fffdf2]">
                        {groupDraws.map((d) => (
                          <div key={d.id} className="flex items-center justify-between gap-2 px-4 py-3">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="num flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f7ca14] text-xs font-extrabold text-[#022638]">
                                #{d.round_number}
                              </span>
                              <span className="truncate text-sm font-bold text-[#022638]">
                                {formatDisplayName(d.winner_name)}
                              </span>
                            </div>
                            <span className="num shrink-0 text-sm font-extrabold text-[#0a3566]">
                              {fmtRp(d.pot_amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Konfirmasi 2 Lapis Gabung Arisan */}
      {confirmJoinOpen && activeGroup && (
        <div
          onClick={(e) => e.target === e.currentTarget && !joinBusy && setConfirmJoinOpen(false)}
          className="anim-fade fixed inset-0 z-[125] flex items-end justify-center bg-[#022638]/70 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="anim-dialog w-full max-w-sm space-y-4 rounded-2xl bg-white p-5 text-[#022638] shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <h4 className="text-base font-extrabold">Konfirmasi ikut arisan</h4>
                <p className="text-xs leading-relaxed text-slate-600">
                  Kamu akan bergabung ke <strong>{activeGroup.title}</strong> dengan komitmen iuran{' '}
                  <strong>{fmtRp(activeGroup.amount)}{(FREQ_META[activeGroup.frequency] || FREQ_META.weekly).short}</strong> sampai seluruh putaran selesai.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={joinBusy}
                onClick={() => setConfirmJoinOpen(false)}
                className={`h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 ${FOCUS_RING}`}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={joinBusy}
                onClick={() => void handleJoinConfirm()}
                className={`h-10 flex-1 rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60 ${FOCUS_RING}`}
              >
                {joinBusy ? 'Mendaftar...' : 'Ya, gabung arisan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {shareModalGroup && (
        <div
          onClick={(e) => e.target === e.currentTarget && setShareModalGroup(null)}
          className="anim-fade fixed inset-0 z-[128] flex items-end justify-center bg-[#022638]/70 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Bagikan link arisan"
            className="anim-dialog w-full max-w-md space-y-4 rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#022638] shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-base font-extrabold">Link arisan</h4>
                <p className="text-xs text-slate-600">{shareModalGroup.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setShareModalGroup(null)}
                aria-label="Tutup"
                className={`flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 ${FOCUS_RING}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="min-w-0 flex-1 select-all truncate font-mono text-xs font-semibold text-[#022638]">
                {buildArisanShareUrl(shareModalGroup.id)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    buildArisanShareUrl(shareModalGroup.id),
                    `share-url-${shareModalGroup.id}`,
                    'Link disalin!'
                  )
                }
                className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] ${FOCUS_RING}`}
              >
                {copiedId === `share-url-${shareModalGroup.id}` ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedId === `share-url-${shareModalGroup.id}` ? 'Link disalin' : 'Salin link'}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(buildArisanShareUrl(shareModalGroup.id))}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] text-xs font-extrabold text-white hover:bg-[#15803D] ${FOCUS_RING}`}
              >
                <WhatsAppIcon className="h-4 w-4" />
                Kirim ke WA
              </a>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteGroup && (
        <div
          onClick={(e) => e.target === e.currentTarget && !deleteBusy && setConfirmDeleteGroup(null)}
          className="anim-fade fixed inset-0 z-[130] flex items-end justify-center bg-[#022638]/70 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Hapus grup arisan"
            className="anim-dialog w-full max-w-sm space-y-4 rounded-2xl bg-white p-5 text-[#022638] shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                <Trash2 className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <h4 className="text-base font-extrabold">Hapus grup arisan?</h4>
                <p className="text-xs leading-relaxed text-slate-600">
                  Grup <strong>{confirmDeleteGroup.title}</strong> beserta data anggota, pembayaran, dan riwayat kocokan akan dihapus permanen.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setConfirmDeleteGroup(null)}
                className={`h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 ${FOCUS_RING}`}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => void handleDeleteGroup()}
                className={`h-10 flex-1 rounded-xl bg-rose-600 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-60 ${FOCUS_RING}`}
              >
                {deleteBusy ? 'Menghapus...' : 'Ya, hapus permanen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {zoomProof && (
        <ReceiptZoomModal
          url={zoomProof.url}
          title={zoomProof.title}
          onClose={() => setZoomProof(null)}
        />
      )}
    </div>
  );
}
