import { useMemo, useState } from 'react';
import { Bike, MapPin, QrCode, ShoppingBag, Wallet, X } from 'lucide-react';
import { estimateFee, fmtRp, POPULAR_JASTIP_SPOTS } from '../data/unnes';

export function CreateOrderModal({ open, initialType = 'anjem', zones, onClose, onSubmit }) {
  const [serviceType, setServiceType] = useState(initialType);
  const [pickupZoneId, setPickupZoneId] = useState(zones[0]?.id || 'kampus');
  const [pickupDetail, setPickupDetail] = useState('');
  const [dropoffZoneId, setDropoffZoneId] = useState(zones[1]?.id || 'sekaran');
  const [dropoffDetail, setDropoffDetail] = useState('');
  const [itemNotes, setItemNotes] = useState('');
  const [itemBudget, setItemBudget] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useMemo(() => {
    if (open) {
      setServiceType(initialType);
      setError('');
    }
  }, [open, initialType]);

  if (!open) return null;

  const serviceFee = estimateFee({ serviceType, pickupZoneId, dropoffZoneId, zones });
  const budget = serviceType === 'jastip' ? Math.max(0, parseInt(String(itemBudget).replace(/\D/g, '') || '0', 10)) : 0;
  const totalPrice = serviceFee + budget;

  const pickupZone = zones.find((z) => z.id === pickupZoneId) || zones[0];
  const dropoffZone = zones.find((z) => z.id === dropoffZoneId) || zones[1] || zones[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!pickupDetail.trim() || !dropoffDetail.trim()) {
      setError('Detail titik jemput dan tujuan wajib diisi ya.');
      return;
    }
    if (serviceType === 'jastip' && !itemNotes.trim()) {
      setError('Tuliskan daftar barang/makanan yang dititipkan.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSubmit({
        service_type: serviceType,
        pickup_zone: pickupZone?.name || pickupZoneId,
        pickup_detail: pickupDetail.trim(),
        dropoff_zone: dropoffZone?.name || dropoffZoneId,
        dropoff_detail: dropoffDetail.trim(),
        item_notes: itemNotes.trim(),
        service_fee: serviceFee,
        item_budget: budget,
        total_price: totalPrice,
        payment_method: paymentMethod
      });
      setPickupDetail('');
      setDropoffDetail('');
      setItemNotes('');
      setItemBudget('');
      onClose();
    } catch (err) {
      setError(err?.message || 'Gagal membuat pesanan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
          <h2 className="text-base font-extrabold text-[#14201d]">Buat Pesanan Baru</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 text-stone-500 hover:bg-stone-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => setServiceType('anjem')}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all ${
                serviceType === 'anjem' ? 'bg-[#0f5c4d] text-white shadow-sm' : 'text-stone-600'
              }`}
            >
              <Bike className="h-4 w-4" /> Anjem
            </button>
            <button
              type="button"
              onClick={() => setServiceType('jastip')}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all ${
                serviceType === 'jastip' ? 'bg-[#e89d1e] text-white shadow-sm' : 'text-stone-600'
              }`}
            >
              <ShoppingBag className="h-4 w-4" /> Jastip
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-stone-600">
                {serviceType === 'anjem' ? 'Zona Jemput' : 'Zona Toko / Beli'}
              </span>
              <select
                value={pickupZoneId}
                onChange={(e) => setPickupZoneId(e.target.value)}
                className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm font-medium outline-none focus:border-[#0f5c4d]"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>{z.name}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-stone-600">
                {serviceType === 'anjem' ? 'Detail Titik Jemput' : 'Nama Toko / Tempat'}
              </span>
              <input
                required
                value={pickupDetail}
                onChange={(e) => setPickupDetail(e.target.value)}
                placeholder={serviceType === 'anjem' ? 'Contoh: Gedung D6 FMIPA' : 'Contoh: Gacoan Sekaran'}
                className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm outline-none focus:border-[#0f5c4d]"
              />
            </label>
          </div>

          {serviceType === 'jastip' && (
            <div className="flex flex-wrap gap-1.5">
              {POPULAR_JASTIP_SPOTS.map((spot) => (
                <button
                  key={spot}
                  type="button"
                  onClick={() => setPickupDetail(spot)}
                  className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-semibold text-stone-600 hover:border-[#e89d1e] hover:bg-amber-50 hover:text-amber-800"
                >
                  {spot}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-stone-600">Zona Antar</span>
              <select
                value={dropoffZoneId}
                onChange={(e) => setDropoffZoneId(e.target.value)}
                className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm font-medium outline-none focus:border-[#0f5c4d]"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>{z.name}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-stone-600">Detail Alamat Tujuan</span>
              <input
                required
                value={dropoffDetail}
                onChange={(e) => setDropoffDetail(e.target.value)}
                placeholder="Contoh: Kos Melati Banaran No. 5"
                className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm outline-none focus:border-[#0f5c4d]"
              />
            </label>
          </div>

          {serviceType === 'jastip' ? (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-stone-600">Daftar Titipan *</span>
                <textarea
                  required
                  rows={2}
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  placeholder="Contoh: Mie Gacoan Lv 2 (1), Es Teklek (1), tanpa bawang goreng..."
                  className="w-full rounded-xl border border-stone-300 bg-white p-3 text-sm outline-none focus:border-[#0f5c4d]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-stone-600">Estimasi Harga Barang (Rp)</span>
                <input
                  inputMode="numeric"
                  value={itemBudget}
                  onChange={(e) => setItemBudget(e.target.value.replace(/\D/g, '').slice(0, 7))}
                  placeholder="Contoh: 25000"
                  className="num h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm outline-none focus:border-[#0f5c4d]"
                />
              </label>
            </div>
          ) : (
            <label className="block space-y-1">
              <span className="text-xs font-bold text-stone-600">Catatan untuk Driver (Opsional)</span>
              <input
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                placeholder="Contoh: Bawa helm 1 ya kak, pakai jaket merah"
                className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm outline-none focus:border-[#0f5c4d]"
              />
            </label>
          )}

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-stone-600">Metode Pembayaran</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('qris')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold ${
                  paymentMethod === 'qris'
                    ? 'border-[#0f5c4d] bg-[#e7f3ef] text-[#0f5c4d]'
                    : 'border-stone-200 text-stone-600'
                }`}
              >
                <QrCode className="h-4 w-4" /> QRIS + Upload Bukti
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('cod')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold ${
                  paymentMethod === 'cod'
                    ? 'border-[#0f5c4d] bg-[#e7f3ef] text-[#0f5c4d]'
                    : 'border-stone-200 text-stone-600'
                }`}
              >
                <Wallet className="h-4 w-4" /> Bayar di Tempat
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-[#f6f7f4] p-3.5 text-sm space-y-1">
            <div className="flex justify-between text-xs text-stone-600">
              <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> Ongkir / Jasa</span>
              <span className="num font-semibold">{fmtRp(serviceFee)}</span>
            </div>
            {serviceType === 'jastip' && (
              <div className="flex justify-between text-xs text-stone-600">
                <span>Estimasi Belanja</span>
                <span className="num font-semibold">{fmtRp(budget)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-stone-200 pt-1.5 text-sm font-extrabold text-[#0f5c4d]">
              <span>Estimasi Total</span>
              <span className="num">{fmtRp(totalPrice)}</span>
            </div>
          </div>

          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="h-12 w-full rounded-2xl bg-[#0f5c4d] text-sm font-extrabold text-white shadow-md shadow-[#0f5c4d]/20 transition-all hover:bg-[#0a463a] active:scale-[0.98] disabled:opacity-60"
          >
            {busy ? 'Mengirim pesanan...' : 'Pesan Sekarang'}
          </button>
        </form>
      </div>
    </div>
  );
}
