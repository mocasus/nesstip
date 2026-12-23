import { useEffect, useRef, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  MapPin,
  MessageCircle,
  QrCode,
  Send,
  ShoppingBag,
  Star,
  Upload,
  X,
  XCircle
} from 'lucide-react';
import { fmtRp, fmtTime, ORDER_STATUS_META, PAYMENT_STATUS_META } from '../data/unnes';
import { fetchOrderMessages, sendOrderMessage, uploadImage } from '../lib/nesstipApi';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const STEPS = [
  { id: 'open', label: 'Mencari' },
  { id: 'accepted', label: 'Diterima' },
  { id: 'heading', label: 'Otw' },
  { id: 'in_progress', label: 'Berjalan' },
  { id: 'completed', label: 'Selesai' }
];

export function OrderDetailModal({ order, profile, onClose, onUpdateOrder, onToast }) {
  const [messages, setMessages] = useState([]);
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [ratingVal, setRatingVal] = useState(order?.rating || 5);
  const [reviewText, setReviewText] = useState(order?.review || '');
  const endRef = useRef(null);

  const isCustomer = order?.customer_id === profile?.id;
  const isAssignedDriver = order?.driver_id === profile?.id;
  const isAdmin = profile?.role === 'admin';
  const canDrive = (profile?.driver_status === 'approved' || isAdmin) && order?.status === 'open' && !isCustomer;
  const canChat = isCustomer || isAssignedDriver || isAdmin;

  useEffect(() => {
    if (!order?.id) return undefined;
    setRatingVal(order.rating || 5);
    setReviewText(order.review || '');
    fetchOrderMessages(order.id).then(setMessages).catch(() => {});

    if (!isSupabaseConfigured) return undefined;
    const channel = supabase
      .channel(`order-chat:${order.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_messages', filter: `order_id=eq.${order.id}` },
        (payload) => {
          if (!payload.new) return;
          setMessages((prev) => (prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]));
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [order?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!order) return null;

  const statusMeta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.open;
  const payMeta = PAYMENT_STATUS_META[order.payment_status] || PAYMENT_STATUS_META.unpaid;
  const currentStepIdx = Math.max(0, STEPS.findIndex((s) => s.id === order.status));

  const handleSend = async (e) => {
    e.preventDefault();
    if (!msgText.trim() || sending) return;
    setSending(true);
    try {
      const sent = await sendOrderMessage({ orderId: order.id, sender: profile, body: msgText });
      if (sent) {
        setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      }
      setMsgText('');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengirim pesan.');
    } finally {
      setSending(false);
    }
  };

  const handleUploadProof = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage('payment-proofs', file, `proof-${order.id}`);
      await onUpdateOrder(order.id, {
        payment_proof_url: url,
        payment_status: 'pending_verification'
      });
      onToast?.('Bukti transfer diunggah! Menunggu konfirmasi driver.');
    } catch (err) {
      onToast?.(err?.message || 'Gagal upload bukti transfer.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAccept = () =>
    onUpdateOrder(order.id, {
      driver_id: profile.id,
      driver_name: profile.full_name,
      driver_qris_url: profile.qris_url || '',
      status: 'accepted'
    }).then(() => onToast?.('Order berhasil diambil!'));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold text-stone-700">
                {order.service_type === 'jastip' ? <ShoppingBag className="h-3 w-3 text-[#e89d1e]" /> : <Bike className="h-3 w-3 text-[#0f5c4d]" />}
                {order.service_type === 'jastip' ? 'Jastip' : 'Anjem'}
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.color}`}>
                {statusMeta.label}
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${payMeta.color}`}>
                {payMeta.label}
              </span>
            </div>
            <h2 className="mt-1.5 truncate text-base font-extrabold text-[#14201d]">
              {order.pickup_detail} → {order.dropoff_detail}
            </h2>
            <p className="text-xs text-stone-500">
              Pemesan: <strong>{order.customer_name}</strong>
              {order.driver_name ? <> · Driver: <strong>{order.driver_name}</strong></> : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-stone-500 hover:bg-stone-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Status timeline */}
          {order.status !== 'cancelled' && (
            <div className="grid grid-cols-5 gap-1">
              {STEPS.map((s, idx) => (
                <div key={s.id} className="space-y-1 text-center">
                  <div className={`h-1.5 rounded-full ${idx <= currentStepIdx ? 'bg-[#0f5c4d]' : 'bg-stone-200'}`} />
                  <span className={`text-[10px] font-bold ${idx <= currentStepIdx ? 'text-[#0f5c4d]' : 'text-stone-400'}`}>
                    {s.label}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Route & Notes */}
          <div className="rounded-2xl border border-stone-200 bg-[#f6f7f4] p-3.5 text-sm space-y-2">
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0f5c4d]" />
              <div className="min-w-0 flex-1 text-xs space-y-1">
                <div><strong>Jemput/Beli:</strong> {order.pickup_detail} <span className="text-stone-500">({order.pickup_zone})</span></div>
                <div><strong>Tujuan:</strong> {order.dropoff_detail} <span className="text-stone-500">({order.dropoff_zone})</span></div>
                {order.item_notes && <div className="pt-1 text-stone-700"><strong>Catatan / Titipan:</strong> {order.item_notes}</div>}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-2 text-xs">
              <span className="text-stone-600">
                Metode: <strong>{order.payment_method === 'qris' ? 'QRIS' : 'Bayar di Tempat'}</strong>
                {order.item_budget > 0 && ` · Belanja ${fmtRp(order.item_budget)}`}
                {` · Jasa ${fmtRp(order.service_fee)}`}
              </span>
              <span className="num text-sm font-extrabold text-[#0f5c4d]">{fmtRp(order.total_price)}</span>
            </div>
          </div>

          {/* Driver Actions */}
          {(canDrive || isAssignedDriver || isAdmin) && order.status !== 'completed' && order.status !== 'cancelled' && (
            <div className="flex flex-wrap gap-2">
              {canDrive && (
                <button
                  type="button"
                  onClick={handleAccept}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0f5c4d] px-4 text-xs font-bold text-white hover:bg-[#0a463a]"
                >
                  <Bike className="h-4 w-4" /> Ambil Order Ini
                </button>
              )}
              {(isAssignedDriver || isAdmin) && order.status === 'accepted' && (
                <button
                  type="button"
                  onClick={() => onUpdateOrder(order.id, { status: 'heading' })}
                  className="h-10 flex-1 rounded-xl bg-[#0f5c4d] px-4 text-xs font-bold text-white"
                >
                  Update: Otw Menuju Lokasi
                </button>
              )}
              {(isAssignedDriver || isAdmin) && order.status === 'heading' && (
                <button
                  type="button"
                  onClick={() => onUpdateOrder(order.id, { status: 'in_progress' })}
                  className="h-10 flex-1 rounded-xl bg-[#0f5c4d] px-4 text-xs font-bold text-white"
                >
                  Update: Sedang Berjalan / Mengantar
                </button>
              )}
              {(isAssignedDriver || isAdmin) && (order.status === 'in_progress' || order.status === 'heading') && (
                <button
                  type="button"
                  onClick={() => onUpdateOrder(order.id, { status: 'completed' })}
                  className="h-10 flex-1 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="mr-1 inline h-4 w-4" /> Tandai Selesai
                </button>
              )}
            </div>
          )}

          {/* Customer Cancel while open */}
          {isCustomer && order.status === 'open' && (
            <button
              type="button"
              onClick={() => onUpdateOrder(order.id, { status: 'cancelled' }).then(() => onToast?.('Pesanan dibatalkan.'))}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700"
            >
              <XCircle className="h-3.5 w-3.5" /> Batalkan Pesanan
            </button>
          )}

          {/* QRIS & Bukti Transfer */}
          {order.payment_method === 'qris' && (
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 text-sm font-extrabold">
                  <QrCode className="h-4 w-4 text-[#0f5c4d]" /> Pembayaran QRIS &amp; Bukti Transfer
                </h3>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${payMeta.color}`}>
                  {payMeta.label}
                </span>
              </div>

              {order.driver_qris_url ? (
                <img
                  src={order.driver_qris_url}
                  alt="QRIS Driver"
                  className="mx-auto max-h-56 rounded-xl border border-stone-200 object-contain"
                />
              ) : (
                <p className="rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-500">
                  Driver belum mengunggah gambar QRIS — silakan minta QRIS lewat chat internal di bawah, lalu upload bukti transfernya di sini.
                </p>
              )}

              {order.payment_proof_url && (
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-stone-500">Bukti Transfer Terunggah:</span>
                  <img
                    src={order.payment_proof_url}
                    alt="Bukti Transfer"
                    className="max-h-56 w-full rounded-xl border border-stone-200 bg-stone-50 object-contain"
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {isCustomer && order.payment_status !== 'paid' && order.status !== 'cancelled' && (
                  <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#0f5c4d] bg-[#e7f3ef] px-4 text-xs font-bold text-[#0f5c4d]">
                    <Upload className="h-4 w-4" />
                    {uploading ? 'Mengunggah...' : order.payment_proof_url ? 'Ganti Bukti Transfer' : 'Upload Bukti Transfer'}
                    <input type="file" accept="image/*" hidden disabled={uploading} onChange={handleUploadProof} />
                  </label>
                )}

                {(isAssignedDriver || isAdmin) && order.payment_status === 'pending_verification' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onUpdateOrder(order.id, { payment_status: 'paid' }).then(() => onToast?.('Pembayaran dikonfirmasi LUNAS!'))}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Konfirmasi Lunas
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateOrder(order.id, { payment_status: 'rejected' }).then(() => onToast?.('Bukti ditolak — minta customer kirim ulang.'))}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-bold text-rose-700"
                    >
                      <XCircle className="h-4 w-4" /> Tolak Bukti
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Customer Rating */}
          {isCustomer && order.status === 'completed' && !order.rating && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
              <div className="text-xs font-extrabold text-amber-900">Beri Rating Driver ({order.driver_name})</div>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingVal(star)}
                    className="p-1"
                  >
                    <Star className={`h-6 w-6 ${star <= ratingVal ? 'fill-[#e89d1e] text-[#e89d1e]' : 'text-stone-300'}`} />
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="Tulis ulasan singkat..."
                  className="h-9 flex-1 rounded-xl border border-amber-200 bg-white px-3 text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={() => onUpdateOrder(order.id, { rating: ratingVal, review: reviewText.trim() }).then(() => onToast?.('Terima kasih atas ratingnya!'))}
                  className="h-9 rounded-xl bg-[#e89d1e] px-3.5 text-xs font-bold text-white"
                >
                  Kirim
                </button>
              </div>
            </div>
          )}

          {/* Real-time Internal Chat */}
          <div className="rounded-2xl border border-stone-200 bg-white overflow-hidden">
            <div className="flex items-center gap-2 border-b border-stone-100 bg-stone-50 px-4 py-2.5 text-xs font-extrabold text-stone-700">
              <MessageCircle className="h-4 w-4 text-[#0f5c4d]" /> Chat Internal Pesanan
            </div>
            <div className="max-h-56 space-y-2 overflow-y-auto p-3.5">
              {messages.length === 0 ? (
                <p className="py-4 text-center text-xs text-stone-400">
                  Belum ada pesan. Sapa pemesan atau driver di sini!
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.sender_id === profile?.id;
                  return (
                    <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <span className="mb-0.5 text-[10px] font-semibold text-stone-400">
                        {mine ? 'Kamu' : m.sender_name} · {fmtTime(m.created_at)}
                      </span>
                      <div
                        className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                          mine
                            ? 'rounded-tr-sm bg-[#0f5c4d] text-white'
                            : 'rounded-tl-sm bg-stone-100 text-stone-800'
                        }`}
                      >
                        {m.body}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {canChat && (
              <form onSubmit={handleSend} className="flex gap-2 border-t border-stone-100 p-2.5">
                <input
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Tulis pesan..."
                  className="h-10 flex-1 rounded-xl border border-stone-200 bg-[#f6f7f4] px-3 text-xs outline-none focus:border-[#0f5c4d]"
                />
                <button
                  type="submit"
                  disabled={sending || !msgText.trim()}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f5c4d] text-white disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
