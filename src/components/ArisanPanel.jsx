import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Dices,
  Download,
  FlaskConical,
  Plus,
  QrCode,
  RefreshCw,
  Share2,
  Sparkles,
  Trophy,
  UploadCloud,
  Users,
  X,
  ZoomIn
} from 'lucide-react';
import { fmtRp, formatDisplayName, hasValidWaPhone, playSfx } from '../data/unnes';
import {
  createArisanGroup,
  fetchArisanData,
  joinArisanGroup,
  recordArisanDraw,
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

const FREQ_META = {
  weekly: { label: 'Mingguan', short: '/minggu' },
  biweekly: { label: '2 Minggu', short: '/2 mgg' },
  monthly: { label: 'Bulanan', short: '/bulan' }
};

const GROUP_STATUS_META = {
  open: { label: 'Pendaftaran', cls: 'border-amber-200 bg-amber-50 text-amber-900' },
  running: { label: 'Berjalan', cls: 'border-sky-200 bg-sky-50 text-sky-900' },
  completed: { label: 'Selesai', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' }
};

const PAY_STATUS_META = {
  unpaid: { label: 'Belum bayar', cls: 'border-slate-200 bg-slate-100 text-slate-600' },
  pending: { label: 'Cek admin', cls: 'border-amber-200 bg-amber-50 text-amber-900' },
  paid: { label: 'Lunas', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  rejected: { label: 'Ditolak', cls: 'border-rose-200 bg-rose-50 text-rose-700' }
};

const DEMO_GROUP_ID = 'demo_arisan_group';

function isDemoArisan(id) {
  return String(id || '').startsWith('demo_');
}

function buildArisanShareUrl(groupId) {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://nesstip.my.id';
  return `${origin}/arisan/${encodeURIComponent(String(groupId || '').trim())}`;
}

function createDemoArisanSeed(profile) {
  const now = new Date().toISOString();
  const group = {
    id: DEMO_GROUP_ID,
    title: 'Arisan Mahasiswa UNNES Batch #1',
    description: 'MODE DEMO khusus Admin — uji alur QRIS Dinamis, upload bukti, verifikasi lunas, dan kocokan pemenang animasi.',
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
  const payments = members.map((m) => ({
    id: `demo_p_${m.id}`,
    group_id: DEMO_GROUP_ID,
    member_id: m.id,
    user_id: m.user_id,
    round_number: 1,
    amount: 50000,
    proof_url: '',
    status: 'paid',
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
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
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

  // Create group modal (Admin only)
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState(50000);
  const [frequency, setFrequency] = useState('weekly');
  const [maxMembers, setMaxMembers] = useState(10);
  const [createBusy, setCreateBusy] = useState(false);

  // Detail modal
  const [activeGroupId, setActiveGroupId] = useState('');
  const [detailTab, setDetailTab] = useState('members'); // 'members' | 'pay' | 'draw'
  const [confirmJoinOpen, setConfirmJoinOpen] = useState(false);
  const [joinBusy, setJoinBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [verifyBusyId, setVerifyBusyId] = useState('');
  const [zoomProof, setZoomProof] = useState(null);
  const [copiedId, setCopiedId] = useState('');

  // Kocokan animation state
  const [spinning, setSpinning] = useState(false);
  const [spinCandidateName, setSpinCandidateName] = useState('');
  const [justWon, setJustWon] = useState(null); // { winner_name, round_number, pot_amount }
  const spinTimerRef = useRef(null);

  const loadData = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await fetchArisanData();
      setGroups((prev) => {
        const demos = prev.filter((g) => isDemoArisan(g.id));
        return [...demos, ...res.groups];
      });
      setMembers((prev) => {
        const demos = prev.filter((m) => isDemoArisan(m.group_id));
        return [...demos, ...res.members];
      });
      setPayments((prev) => {
        const demos = prev.filter((p) => isDemoArisan(p.group_id));
        return [...demos, ...res.payments];
      });
      setDraws((prev) => {
        const demos = prev.filter((d) => isDemoArisan(d.group_id));
        return [...demos, ...res.draws];
      });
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

  // Deep-link /arisan/<id>
  useEffect(() => {
    const id = String(initialGroupId || '').trim();
    if (!id || loading) return;
    const found = groups.find((g) => g.id === id);
    if (found) {
      setActiveGroupId(found.id);
      setDetailTab('members');
      playSfx('pop');
    } else {
      onToast?.('Link grup arisan tidak ditemukan.', 'warning');
    }
    onConsumeInitialGroup?.();
  }, [initialGroupId, loading, groups, onConsumeInitialGroup, onToast]);

  const openGroupsCount = useMemo(
    () => groups.filter((g) => !isDemoArisan(g.id) && g.status === 'open').length,
    [groups]
  );

  useEffect(() => {
    onOpenCountChange?.(openGroupsCount);
  }, [openGroupsCount, onOpenCountChange]);

  const activeGroup = useMemo(() => groups.find((g) => g.id === activeGroupId) || null, [groups, activeGroupId]);
  const groupMembers = useMemo(
    () => (activeGroup ? members.filter((m) => m.group_id === activeGroup.id && m.status !== 'removed') : []),
    [activeGroup, members]
  );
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

  const potAmount = useMemo(
    () => (activeGroup ? paidCount * Number(activeGroup.amount || 0) : 0),
    [activeGroup, paidCount]
  );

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
    const seed = createDemoArisanSeed(profile);
    setDemoEnabled(true);
    setGroups((prev) => [seed.group, ...prev.filter((g) => !isDemoArisan(g.id))]);
    setMembers((prev) => [...seed.members, ...prev.filter((m) => !isDemoArisan(m.group_id))]);
    setPayments((prev) => [...seed.payments, ...prev.filter((p) => !isDemoArisan(p.group_id))]);
    setDraws((prev) => [...seed.draws, ...prev.filter((d) => !isDemoArisan(d.group_id))]);
    setActiveGroupId(DEMO_GROUP_ID);
    setDetailTab('draw');
    setJustWon(null);
    playSfx('pop');
    onToast?.('Demo Arisan aktif — coba tekan Kocok Pemenang!', 'success');
  };

  const handleCopyShareLink = async (group) => {
    const url = buildArisanShareUrl(group.id);
    try {
      await navigator.clipboard?.writeText(url);
      setCopiedId(group.id);
      playSfx('tap');
      onToast?.('Link arisan disalin!', 'success');
      setTimeout(() => setCopiedId(''), 1500);
    } catch {
      onToast?.('Gagal menyalin link.', 'warning');
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!title.trim() || !isAdmin) return;
    setCreateBusy(true);
    try {
      const created = await createArisanGroup({
        admin: profile,
        title,
        description: desc,
        amount,
        frequency,
        max_members: maxMembers
      });
      setGroups((prev) => [created, ...prev.filter((g) => g.id !== created.id)]);
      setTitle('');
      setDesc('');
      setCreateOpen(false);
      setActiveGroupId(created.id);
      setDetailTab('members');
      playSfx('success');
      onToast?.(`Grup arisan "${created.title}" berhasil dibuat!`, 'success');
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
        onToast?.('[DEMO] Kamu sudah terdaftar di grup demo.', 'info');
        return;
      }
      const m = await joinArisanGroup({ groupId: activeGroup.id, user: profile });
      setMembers((prev) => [...prev.filter((x) => x.id !== m.id), m]);
      setConfirmJoinOpen(false);
      playSfx('success');
      onToast?.(`Berhasil bergabung ke ${activeGroup.title}!`, 'success');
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
          onToast?.('[DEMO] Bukti bayar terunggah (status: Cek admin).', 'success');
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
      onToast?.('Bukti pembayaran terkirim! Menunggu verifikasi admin.', 'success');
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
        onToast?.(nextStatus === 'paid' ? '[DEMO] Pembayaran ditandai lunas.' : '[DEMO] Bukti ditolak.', 'info');
        return;
      }
      const up = await verifyArisanPayment(payment.id, nextStatus, profile.id);
      setPayments((prev) => prev.map((p) => (p.id === up.id ? up : p)));
      playSfx(nextStatus === 'paid' ? 'success' : 'alert');
      onToast?.(nextStatus === 'paid' ? 'Iuran dikonfirmasi Lunas!' : 'Bukti ditolak — minta anggota upload ulang.', nextStatus === 'paid' ? 'success' : 'warning');
    } catch (err) {
      onToast?.(err?.message || 'Gagal memperbarui status pembayaran.', 'error');
    } finally {
      setVerifyBusyId('');
    }
  };

  const handleStartDraw = () => {
    if (!isAdmin || !activeGroup || spinning) return;
    if (eligibleCandidates.length === 0) {
      onToast?.('Belum ada anggota yang Lunas & belum pernah menang di putaran ini.', 'warning');
      return;
    }

    setSpinning(true);
    setJustWon(null);
    const poolNames = eligibleCandidates.map((m) => m);
    const winnerIdx = Math.floor(Math.random() * poolNames.length);
    const winner = poolNames[winnerIdx];
    const currentRound = activeGroup.current_round;
    const currentPot = potAmount;
    const remainingAfter = groupMembers.filter((m) => !m.has_won && m.id !== winner.id).length;
    const nextStatus = remainingAfter === 0 ? 'completed' : 'running';
    const nextRound = remainingAfter === 0 ? currentRound : currentRound + 1;

    let step = 0;
    const totalSteps = 26;
    const runTick = () => {
      const idx = step % poolNames.length;
      setSpinCandidateName(formatDisplayName(poolNames[idx].member_name));
      playTickSfx(380 + (step / totalSteps) * 320);
      step += 1;
      if (step < totalSteps) {
        const delay = 55 + Math.pow(step / totalSteps, 2.2) * 260;
        spinTimerRef.current = setTimeout(runTick, delay);
      } else {
        setSpinCandidateName(formatDisplayName(winner.member_name));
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
              // Siapkan status lunas simulasi untuk putaran berikutnya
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
            onToast?.(`Selamat! Pemenang Putaran #${currentRound}: ${formatDisplayName(winner.member_name)}!`, 'success');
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

  // QRIS Dinamis untuk anggota di tab Bayar
  const activeGroupQr = useMemo(() => {
    if (!activeGroup) return { url: '', merchant: '' };
    const staticPayload = activeGroup.qris_payload || getEnvDefaultQrisPayload() || '';
    if (staticPayload && isValidQrisPayload(staticPayload)) {
      try {
        const dyn = buildDynamicQris(staticPayload, activeGroup.amount);
        return {
          url: renderQrDataUrl(typeof dyn === 'string' ? dyn : dyn.payload, 6, 3),
          merchant: typeof dyn === 'object' ? dyn.merchantName : 'Arisan Nesstip'
        };
      } catch {
        return { url: '', merchant: '' };
      }
    }
    return { url: '', merchant: '' };
  }, [activeGroup]);

  return (
    <div className="anim-panel min-w-0 max-w-full space-y-5 overflow-x-clip">
      {/* Header */}
      <section className="surface-card relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#022638_0%,#0a3566_65%,#f7ca14_100%)]" aria-hidden="true" />
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f7ca14] text-[#022638]">
                <Dices className="h-5 w-5" />
              </span>
              <h2 className="text-lg font-extrabold tracking-tight text-[#022638] sm:text-xl">
                Arisan Resmi Nesstip
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  liveStatus === 'live'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${liveStatus === 'live' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                {liveStatus === 'live' ? 'Live' : 'Sinkron...'}
              </span>
            </div>
            <p className="max-w-xl text-xs leading-relaxed text-slate-600 sm:text-sm">
              Arisan transparan dikelola resmi oleh <strong>Admin Nesstip</strong> — bayar pakai QRIS dinamis, status lunas terlihat bersama, dan kocokan adil otomatis dengan animasi live!
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={handleToggleDemo}
                className={`anim-press inline-flex h-11 items-center gap-1.5 rounded-2xl border px-3.5 text-xs font-extrabold ${
                  demoEnabled
                    ? 'border-violet-400 bg-violet-600 text-white'
                    : 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100'
                }`}
              >
                <FlaskConical className="h-4 w-4" />
                <span>{demoEnabled ? 'Demo Aktif' : 'Demo Arisan'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadData(true)}
              aria-label="Muat ulang arisan"
              className="anim-press inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="anim-press inline-flex h-11 items-center gap-2 rounded-2xl bg-[#0a3566] px-5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
              >
                <Plus className="h-4 w-4" />
                <span>Buat Arisan</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {missingTable && groups.length === 0 ? (
        <div className="rounded-3xl border border-amber-300 bg-[#fffdf2] p-6 text-center text-xs leading-relaxed text-[#6b5000] sm:text-sm">
          <strong>Database Arisan belum diaktifkan.</strong> Jalankan{' '}
          <code>supabase/migrate_v23_arisan.sql</code> di Supabase SQL Editor.{' '}
          {isAdmin && 'Sementara itu, kamu tetap bisa klik "Demo Arisan" di atas untuk mencoba animasi kocokan!'}
        </div>
      ) : loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-3xl border border-slate-200 bg-white/70" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          <Dices className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          {isAdmin
            ? 'Belum ada grup arisan. Klik "Buat Arisan" untuk membuka batch pertama atau coba "Demo Arisan".'
            : 'Belum ada grup arisan yang dibuka admin saat ini.'}
        </div>
      ) : (
        <div className="anim-stagger grid gap-3.5 md:grid-cols-2">
          {groups.map((g) => {
            const gMembers = members.filter((m) => m.group_id === g.id && m.status !== 'removed');
            const st = GROUP_STATUS_META[g.status] || GROUP_STATUS_META.open;
            const freq = FREQ_META[g.frequency] || FREQ_META.weekly;
            const pct = Math.min(100, Math.round((gMembers.length / Math.max(1, g.max_members)) * 100));
            return (
              <article
                key={g.id}
                className="surface-card anim-card-press flex flex-col justify-between gap-3.5 rounded-3xl border border-slate-200/80 bg-white p-5"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {isDemoArisan(g.id) && (
                        <span className="inline-flex items-center gap-0.5 rounded-full border border-violet-300 bg-violet-100 px-2 py-0.5 text-[10px] font-extrabold text-violet-800">
                          <FlaskConical className="h-3 w-3" /> DEMO
                        </span>
                      )}
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                    <span className="num rounded-full bg-[#fff6cf] px-2.5 py-1 text-xs font-extrabold text-[#755800]">
                      {fmtRp(g.amount)}{freq.short}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-extrabold text-[#022638]">{g.title}</h3>
                    {g.description && <p className="mt-1 text-xs text-slate-600">{g.description}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-[#0a3566]" />
                        <span className="num">{gMembers.length}/{g.max_members} anggota</span>
                      </span>
                      <span className="num inline-flex items-center gap-1 text-[#0a3566]">
                        <CalendarDays className="h-3.5 w-3.5" />
                        Putaran #{g.current_round}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-[#0a3566] transition-[width] duration-300" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink(g)}
                    className="anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0a3566] hover:bg-[#eef3f8]"
                  >
                    {copiedId === g.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
                    <span>{copiedId === g.id ? 'Disalin' : 'Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGroupId(g.id);
                      setDetailTab(g.status === 'running' ? 'draw' : 'members');
                      setJustWon(null);
                    }}
                    className="anim-press h-10 flex-1 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                  >
                    Buka Arisan
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Buat Grup Arisan (Admin Only) */}
      {createOpen && isAdmin && (
        <div
          onClick={(e) => e.target === e.currentTarget && !createBusy && setCreateOpen(false)}
          className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <form
            onSubmit={handleCreateGroup}
            className="anim-dialog w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#022638] shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Buat Grup Arisan Resmi</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold">Nama arisan</span>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="cth: Arisan Bulanan UNNES #1"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-sm outline-none focus:border-[#0a3566] focus:bg-white"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="font-bold">Iuran (Rp)</span>
                  <input
                    type="number"
                    min={1000}
                    step={5000}
                    value={amount}
                    onChange={(e) => setAmount(Math.max(1000, Number(e.target.value) || 50000))}
                    className="num h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-sm font-extrabold outline-none focus:border-[#0a3566]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold">Maks. anggota</span>
                  <input
                    type="number"
                    min={2}
                    max={100}
                    value={maxMembers}
                    onChange={(e) => setMaxMembers(Math.max(2, Number(e.target.value) || 10))}
                    className="num h-10 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-sm font-bold outline-none focus:border-[#0a3566]"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <span className="font-bold">Frekuensi kocokan</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {Object.entries(FREQ_META).map(([key, meta]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFrequency(key)}
                      className={`h-9 rounded-xl border text-xs font-bold ${
                        frequency === key
                          ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {meta.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="font-bold">Catatan / aturan singkat</span>
                <textarea
                  rows={2}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="cth: Batas bayar tiap Minggu jam 18.00 WIB, kocokan jam 20.00 WIB."
                  className="w-full rounded-xl border border-slate-300 bg-[#f8fafc] p-2.5 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
                />
              </label>

              <p className="rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2 text-[11px] text-[#6b5000]">
                QRIS dinamis otomatis memakai QRIS di <strong>Profil Admin</strong> kamu (atau env cadangan).
              </p>
            </div>

            <button
              type="submit"
              disabled={createBusy}
              className="anim-press h-11 w-full rounded-2xl bg-[#0a3566] text-sm font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60"
            >
              {createBusy ? 'Membuat...' : 'Publikasikan Grup Arisan'}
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
          <div className="anim-dialog flex max-h-[93dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  {isDemoArisan(activeGroup.id) && (
                    <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-extrabold text-violet-800">DEMO</span>
                  )}
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${(GROUP_STATUS_META[activeGroup.status] || GROUP_STATUS_META.open).cls}`}>
                    {(GROUP_STATUS_META[activeGroup.status] || GROUP_STATUS_META.open).label}
                  </span>
                </div>
                <h3 className="mt-1 truncate text-base font-extrabold">{activeGroup.title}</h3>
                <p className="num text-xs text-slate-500">
                  {fmtRp(activeGroup.amount)}{(FREQ_META[activeGroup.frequency] || FREQ_META.weekly).short} · Putaran #{activeGroup.current_round} · Pot saat ini <strong>{fmtRp(potAmount)}</strong>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyShareLink(activeGroup)}
                  className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-[#0a3566]"
                >
                  <Copy className="h-3.5 w-3.5" /> Link
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => setActiveGroupId('')}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="border-b border-slate-100 px-5 py-2.5">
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
                  {!myMember && activeGroup.status === 'open' && groupMembers.length < activeGroup.max_members && (
                    <button
                      type="button"
                      onClick={() => setConfirmJoinOpen(true)}
                      className="anim-press h-11 w-full rounded-2xl bg-[#0a3566] text-sm font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                    >
                      Gabung Arisan ({fmtRp(activeGroup.amount)}{(FREQ_META[activeGroup.frequency] || FREQ_META.weekly).short})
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
                        onToast?.('Pendaftaran ditutup — Putaran #1 dimulai!', 'success');
                      }}
                      className="anim-press h-10 w-full rounded-xl border border-amber-300 bg-[#fff9db] text-xs font-extrabold text-[#755800]"
                    >
                      Mulai Arisan (Tutup pendaftaran)
                    </button>
                  )}

                  {groupMembers.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-slate-500">
                      Belum ada anggota. Bagikan link arisan agar teman bisa bergabung!
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                      {groupMembers.map((m, idx) => {
                        const paySt = paymentByMemberId[m.id]?.status || 'unpaid';
                        const pm = PAY_STATUS_META[paySt] || PAY_STATUS_META.unpaid;
                        return (
                          <div key={m.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="num w-5 text-center text-[11px] font-bold text-slate-400">{idx + 1}</span>
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0a3566] text-[11px] font-extrabold text-[#f7ca14]">
                                {m.member_avatar ? (
                                  <img src={m.member_avatar} alt={m.member_name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                                ) : (
                                  formatDisplayName(m.member_name).charAt(0).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate font-extrabold text-[#022638]">{formatDisplayName(m.member_name)}</div>
                                {m.has_won && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">
                                    <Trophy className="h-3 w-3" /> Menang Putaran #{m.won_round}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${pm.cls}`}>{pm.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'pay' && (
                <div className="space-y-4">
                  {/* Card bayar untuk anggota */}
                  {myMember ? (
                    <div className="space-y-3 rounded-2xl border border-[#f7ca14] bg-[#fffdf2] p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-[#022638]">Iuran Putaran #{activeGroup.current_round}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${(PAY_STATUS_META[paymentByMemberId[myMember.id]?.status || 'unpaid']).cls}`}>
                          {(PAY_STATUS_META[paymentByMemberId[myMember.id]?.status || 'unpaid']).label}
                        </span>
                      </div>
                      <div className="num text-2xl font-extrabold text-[#0a3566]">{fmtRp(activeGroup.amount)}</div>

                      {activeGroupQr.url ? (
                        <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
                          <img src={activeGroupQr.url} alt="QRIS Dinamis Arisan" className="h-48 w-48 object-contain" />
                          <span className="text-[10px] text-slate-500">{activeGroupQr.merchant} · Nominal terkunci otomatis</span>
                          <a
                            href={activeGroupQr.url}
                            download={`qris-arisan-${activeGroup.id}-r${activeGroup.current_round}.png`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-[11px] font-bold text-[#0a3566]"
                          >
                            <Download className="h-3.5 w-3.5" /> Simpan QRIS
                          </a>
                        </div>
                      ) : activeGroup.qris_url ? (
                        <img src={activeGroup.qris_url} alt="QRIS Arisan" className="mx-auto h-48 w-48 rounded-xl border border-slate-200 bg-white object-contain" />
                      ) : (
                        <p className="rounded-xl bg-white p-3 text-[11px] text-slate-600">
                          Admin belum mengunggah QRIS — transfer sesuai arahan admin lalu upload bukti bayar di bawah.
                        </p>
                      )}

                      <label className="anim-press flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]">
                        <UploadCloud className="h-4 w-4" />
                        <span>{uploadBusy ? 'Mengunggah...' : paymentByMemberId[myMember.id]?.proof_url ? 'Ganti Bukti Bayar' : 'Upload Bukti Transfer'}</span>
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
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-[#f8fafc] p-4 text-center text-slate-600">
                      Gabung grup arisan dulu di tab <strong>Peserta</strong> untuk membayar iuran.
                    </div>
                  )}

                  {/* Verifikasi pembayaran khusus Admin */}
                  {isAdmin && (
                    <div className="space-y-2">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                        Verifikasi Admin · Putaran #{activeGroup.current_round}
                      </h4>
                      <div className="space-y-2">
                        {groupMembers.map((m) => {
                          const pay = paymentByMemberId[m.id];
                          const pm = PAY_STATUS_META[pay?.status || 'unpaid'] || PAY_STATUS_META.unpaid;
                          return (
                            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
                              <div className="flex min-w-0 items-center gap-2.5">
                                {pay?.proof_url && (
                                  <button
                                    type="button"
                                    onClick={() => setZoomProof({ url: pay.proof_url, title: `Bukti · ${m.member_name}` })}
                                    className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200"
                                  >
                                    <img src={pay.proof_url} alt={m.member_name} className="h-full w-full object-cover" />
                                    <span className="absolute inset-0 flex items-center justify-center bg-[#022638]/40 text-white">
                                      <ZoomIn className="h-3 w-3" />
                                    </span>
                                  </button>
                                )}
                                <div className="min-w-0">
                                  <div className="truncate font-extrabold text-[#022638]">{formatDisplayName(m.member_name)}</div>
                                  <span className={`inline-block rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${pm.cls}`}>{pm.label}</span>
                                </div>
                              </div>

                              {pay && pay.status !== 'paid' && (
                                <div className="flex shrink-0 gap-1.5">
                                  <button
                                    type="button"
                                    disabled={verifyBusyId === pay.id}
                                    onClick={() => void handleVerifyPayment(pay, 'rejected')}
                                    className="h-7 rounded-lg border border-rose-200 bg-rose-50 px-2 text-[10px] font-bold text-rose-700"
                                  >
                                    Tolak
                                  </button>
                                  <button
                                    type="button"
                                    disabled={verifyBusyId === pay.id}
                                    onClick={() => void handleVerifyPayment(pay, 'paid')}
                                    className="h-7 rounded-lg bg-emerald-600 px-2.5 text-[10px] font-extrabold text-white"
                                  >
                                    Lunas
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'draw' && (
                <div className="space-y-4">
                  {/* Animated Draw Stage */}
                  <div className="relative overflow-hidden rounded-3xl bg-[#0a3566] p-6 text-center text-white">
                    <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#f7ca14] px-3 py-1 text-[10px] font-extrabold text-[#022638]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Putaran #{justWon ? justWon.round_number : activeGroup.current_round} · Pot {fmtRp(justWon ? justWon.pot_amount : potAmount)}
                    </div>

                    <div className={`my-4 flex min-h-[84px] items-center justify-center rounded-2xl border-2 px-4 py-3 ${
                      justWon ? 'border-[#f7ca14] bg-[#f7ca14]/15' : 'border-white/20 bg-white/10'
                    }`}>
                      {spinning ? (
                        <div className="text-2xl font-extrabold tracking-tight text-[#f7ca14] sm:text-3xl">
                          {spinCandidateName || '...'}
                        </div>
                      ) : justWon ? (
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#f7ca14]">
                            <Crown className="h-4 w-4" /> Pemenang Terpilih!
                          </div>
                          <div className="text-2xl font-extrabold text-white sm:text-3xl">{justWon.winner_name}</div>
                        </div>
                      ) : activeGroup.status === 'completed' ? (
                        <div className="text-base font-extrabold text-emerald-300">
                          Semua anggota sudah mendapatkan giliran!
                        </div>
                      ) : (
                        <div className="text-sm font-semibold text-blue-100/90">
                          {eligibleCandidates.length > 0
                            ? `${eligibleCandidates.length} kandidat lunas siap dikocok`
                            : 'Menunggu anggota Lunas untuk dikocok'}
                        </div>
                      )}
                    </div>

                    {isAdmin && activeGroup.status !== 'completed' ? (
                      <button
                        type="button"
                        disabled={spinning || eligibleCandidates.length === 0}
                        onClick={handleStartDraw}
                        className="anim-press inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#f7ca14] px-6 text-sm font-extrabold text-[#022638] hover:bg-[#f8ce31] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Dices className={`h-5 w-5 ${spinning ? 'animate-spin' : ''}`} />
                        <span>{spinning ? 'Mengocok...' : `Kocok Pemenang Putaran #${activeGroup.current_round}`}</span>
                      </button>
                    ) : !isAdmin ? (
                      <p className="text-[11px] text-blue-100/80">
                        Kocokan dilakukan langsung oleh <strong>Admin Nesstip</strong> dan hasilnya tampil live di sini.
                      </p>
                    ) : null}
                  </div>

                  {/* Eligible candidates */}
                  {eligibleCandidates.length > 0 && activeGroup.status !== 'completed' && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-500">Kandidat sah (Lunas &amp; belum menang):</div>
                      <div className="flex flex-wrap gap-1.5">
                        {eligibleCandidates.map((m) => (
                          <span key={m.id} className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                            {formatDisplayName(m.member_name)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Draw History */}
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                      Riwayat Pemenang
                    </h4>
                    {groupDraws.length === 0 ? (
                      <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-center text-slate-400">
                        Belum ada hasil kocokan.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {groupDraws.map((d) => (
                          <div key={d.id} className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-[#fffdf2] px-3.5 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f7ca14] text-[11px] font-extrabold text-[#022638]">
                                #{d.round_number}
                              </span>
                              <span className="font-extrabold text-[#022638]">{formatDisplayName(d.winner_name)}</span>
                            </div>
                            <span className="num font-extrabold text-[#0a3566]">{fmtRp(d.pot_amount)}</span>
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
          <div className="anim-dialog w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 text-[#022638] shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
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
                className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={joinBusy}
                onClick={() => void handleJoinConfirm()}
                className="h-10 flex-1 rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14] disabled:opacity-60"
              >
                {joinBusy ? 'Mendaftar...' : 'Ya, gabung arisan'}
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
