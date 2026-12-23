import { ArrowRight, Bike, CheckCircle2, MapPin, MessageCircle, QrCode, ShieldCheck, ShoppingBag } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

export function LandingView({ onGoogleLogin, onDemoEnter, busy, error }) {
  return (
    <div className="min-h-screen bg-[#f6f7f4] text-[#14201d]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0f5c4d] text-white shadow-sm">
            <span className="text-lg font-extrabold">N</span>
          </div>
          <div>
            <span className="text-lg font-extrabold tracking-tight">Nesstip</span>
            <span className="ml-2 rounded-full bg-[#e7f3ef] px-2 py-0.5 text-[10px] font-bold text-[#0f5c4d]">
              UNNES
            </span>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-600">
          <MapPin className="h-3.5 w-3.5 text-[#0f5c4d]" />
          Sekaran · Banaran · Patemon
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-6 lg:grid-cols-[1.15fr_0.85fr] lg:pt-12">
        <div className="animate-fade-up space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#0f5c4d]/20 bg-[#e7f3ef] px-3.5 py-1.5 text-xs font-bold text-[#0f5c4d]">
            <ShieldCheck className="h-4 w-4" />
            Marketplace Kampus · Driver Diverifikasi Admin
          </div>

          <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-[#14201d] sm:text-5xl">
            Antar jemput &amp; jastip sekitar <span className="text-[#0f5c4d]">UNNES</span>, langsung dari satu web.
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-stone-600">
            Pesan <strong>Anjem</strong> ke kampus atau <strong>Jastip</strong> makan &amp; belanja di Sekaran, Banaran, dan Patemon. Semua terpantau langsung di web: chat real-time dengan driver, upload bukti transfer QRIS, dan konfirmasi lunas tanpa pindah aplikasi.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {isSupabaseConfigured ? (
              <button
                type="button"
                disabled={busy}
                onClick={onGoogleLogin}
                className="inline-flex h-12 items-center justify-center gap-3 rounded-2xl bg-[#0f5c4d] px-6 text-sm font-bold text-white shadow-lg shadow-[#0f5c4d]/20 transition-all hover:bg-[#0a463a] active:scale-[0.98] disabled:opacity-60"
              >
                <svg className="h-5 w-5 rounded-full bg-white p-0.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                {busy ? 'Membuka Google...' : 'Masuk dengan Google'}
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onDemoEnter}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#0f5c4d] px-6 text-sm font-bold text-white shadow-lg shadow-[#0f5c4d]/20 transition-all hover:bg-[#0a463a] active:scale-[0.98]"
              >
                Coba Mode Demo Lengkap
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
            <span className="text-xs font-medium text-stone-500">
              Bebas semua akun Google · Daftar driver gratis
            </span>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">
              {error}
            </p>
          )}

          {!isSupabaseConfigured && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
              <strong>Info Setup:</strong> Supabase belum dihubungkan di <code>.env</code> / Vercel, jadi aplikasi berjalan dalam <strong>Mode Demo Interaktif</strong>. Semua fitur (Customer, Driver, Admin, Chat, &amp; Upload Bukti QRIS) sudah bisa dicoba langsung!
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
              <Bike className="mb-2 h-5 w-5 text-[#0f5c4d]" />
              <div className="text-sm font-bold">Anjem Cepat</div>
              <div className="text-xs text-stone-500">Mulai Rp 4.000 / zona</div>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
              <ShoppingBag className="mb-2 h-5 w-5 text-[#e89d1e]" />
              <div className="text-sm font-bold">Jastip Bebas</div>
              <div className="text-xs text-stone-500">Makan, print &amp; belanja</div>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
              <QrCode className="mb-2 h-5 w-5 text-[#0f5c4d]" />
              <div className="text-sm font-bold">QRIS + Chat</div>
              <div className="text-xs text-stone-500">Semua di dalam web</div>
            </div>
          </div>
        </div>

        {/* Visual Showcase Card */}
        <div className="animate-fade-up rounded-3xl border border-stone-200 bg-white p-5 shadow-xl shadow-stone-900/5">
          <div className="mb-4 flex items-center justify-between border-b border-stone-100 pb-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">Live Order Preview</p>
              <h2 className="text-base font-extrabold text-[#14201d]">Jastip · Mie Gacoan Sekaran</h2>
            </div>
            <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-800">
              Sedang Diantar
            </span>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-3 rounded-2xl bg-[#f6f7f4] p-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0f5c4d]" />
              <div>
                <div className="text-xs font-bold text-stone-500">Rute</div>
                <div className="font-semibold">Gacoan Sekaran → Kos Melati, Banaran</div>
              </div>
            </div>

            <div className="rounded-2xl border border-stone-100 bg-stone-50 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-stone-500">
                <MessageCircle className="h-3.5 w-3.5 text-[#0f5c4d]" /> Chat Internal
              </div>
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-xs font-medium shadow-sm">
                Sudah diambil kak, otw Banaran ya!
              </div>
              <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-[#0f5c4d] px-3 py-2 text-xs font-medium text-white">
                Siap, bukti QRIS sudah aku upload kak 🙏
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> Pembayaran QRIS Lunas
              </div>
              <span className="num text-sm font-extrabold text-emerald-900">Rp 34.000</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
