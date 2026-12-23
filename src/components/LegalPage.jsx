import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';

export function LegalPage({ type = 'privacy', onBack }) {
  const isPrivacy = type === 'privacy';

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#022638]">
      <header className="sticky top-0 z-20 border-b border-[#0a3566]/10 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-9 w-9 object-contain" />
            <span className="text-base font-extrabold tracking-tight text-[#022638]">
              Nesstip <span className="rounded-md bg-[#f7ca14] px-1.5 py-0.5 text-[10px] font-extrabold">UNNES</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#0a3566] hover:bg-[#e9eff6]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke beranda
          </button>
        </div>
      </header>

      <main className="anim-dialog mx-auto max-w-4xl px-4 py-10">
        <article className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0a3566] text-[#f7ca14]">
              {isPrivacy ? <ShieldCheck className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#022638]">
                {isPrivacy ? 'Kebijakan Privasi' : 'Ketentuan Layanan'}
              </h1>
              <p className="text-xs text-slate-500">Pembaruan terakhir: 24 Desember 2026 · Nesstip Komunitas Mahasiswa</p>
            </div>
          </div>

          {isPrivacy ? (
            <div className="space-y-4 text-sm leading-relaxed text-[#333333]">
              <p>
                Nesstip adalah platform komunitas mahasiswa untuk membantu pemesanan antar jemput (anjem) dan jasa titip (jastip) di sekitar Universitas Negeri Semarang (UNNES), Sekaran. Nesstip bukan aplikasi resmi yang dikelola langsung oleh institusi Universitas Negeri Semarang.
              </p>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-[#022638]">1. Data yang Kami Kumpulkan</h2>
                <ul className="list-disc space-y-1 pl-5">
                  <li><strong>Identitas Login:</strong> alamat email, nama, dan foto profil (hanya scope dasar <code>openid</code>, <code>email</code>, <code>profile</code> pada Google Sign-In, atau alamat email pada login OTP/Magic Link).</li>
                  <li><strong>Profil Driver (opsional):</strong> nomor WhatsApp, informasi kendaraan, catatan jam aktif, serta gambar/payload QRIS milik driver untuk keperluan transaksi langsung.</li>
                  <li><strong>Data Lokasi (opsional):</strong> koordinat GPS perangkat hanya diakses setelah Anda menekan tombol GPS / pelacakan realtime untuk menghitung jarak &amp; menentukan titik jemput/tujuan di peta.</li>
                  <li><strong>Data Pesanan &amp; Chat:</strong> rute, catatan barang jastip, nominal kesepakatan, bukti transfer, rating, dan pesan antara pemesan dan driver.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-[#022638]">2. Cara Penggunaan Data</h2>
                <p>
                  Data digunakan semata-mata untuk mengoperasikan layanan pemesanan, memverifikasi domain email kampus (<code>@students.unnes.ac.id</code> / <code>@mail.unnes.ac.id</code> / <code>@unnes.ac.id</code>) guna pemberian badge <strong>Terverifikasi UNNES</strong>, menampilkan rute peta, membuat QRIS dinamis sesuai nominal, dan menyediakan chat pesanan realtime. Kami tidak menjual atau membagikan data pribadi ke pihak ketiga untuk keperluan iklan.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-[#022638]">3. Penyimpanan &amp; Keamanan</h2>
                <p>
                  Seluruh data disimpan pada layanan Supabase dengan kebijakan Row Level Security (RLS), sehingga pesanan dan pesan chat hanya dapat diakses oleh pemesan, driver terkait, dan admin.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-[#022638]">4. Penghapusan Akun &amp; Kontak</h2>
                <p>
                  Anda dapat meminta penghapusan akun atau data pribadi kapan saja melalui admin Nesstip di lingkungan komunitas kampus atau repositori resmi kami di{' '}
                  <a
                    href="https://github.com/mocasus/nesstip"
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-[#0a3566] underline"
                  >
                    github.com/mocasus/nesstip
                  </a>.
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-4 text-sm leading-relaxed text-[#333333]">
              <p>
                Dengan menggunakan Nesstip, Anda menyetujui ketentuan berikut sebagai sesama anggota komunitas pengguna dan driver/jastiper area UNNES.
              </p>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-[#022638]">1. Peran Platform</h2>
                <p>
                  Nesstip bertindak sebagai penghubung antara pemesan dan driver/jastiper independen (mahasiswa/komunitas). Nesstip tidak menampung dana transaksi dan tidak memungut komisi otomatis atas setiap perjalanan.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-[#022638]">2. Tarif Acuan &amp; Pembayaran</h2>
                <p>
                  Angka ongkir yang ditampilkan pada peta maupun tabel zona adalah <strong>acuan awal</strong>. Harga jasa akhir (termasuk tambahan tempat jastip +Rp 2.000/tempat atau penyesuaian harga barang) bersifat fleksibel dan disepakati langsung antara pemesan dan driver. Pembayaran QRIS Dinamis dikirim langsung ke rekening/e-wallet driver yang bersangkutan.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-[#022638]">3. Verifikasi Akun &amp; Badge</h2>
                <ul className="list-disc space-y-1 pl-5">
                  <li><strong>Terverifikasi UNNES:</strong> diberikan otomatis bagi pengguna yang masuk menggunakan email resmi domain <code>unnes.ac.id</code>.</li>
                  <li><strong>Rekomendasi Admin:</strong> badge opsional lanjutan yang diberikan atau dicabut oleh admin Nesstip berdasarkan keaktifan dan reputasi driver.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-[#022638]">4. Etika &amp; Keselamatan</h2>
                <p>
                  Dilarang menggunakan Nesstip untuk pesanan ilegal, penipuan, bukti transfer palsu, atau pelecehan. Admin berhak menonaktifkan akun driver maupun pelanggan yang melanggar ketentuan atau merugikan pengguna lain.
                </p>
              </section>
            </div>
          )}

          <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-5 text-xs font-bold">
            <a
              href={isPrivacy ? '/terms' : '/privacy'}
              className="text-[#0a3566] underline"
            >
              Baca {isPrivacy ? 'Ketentuan Layanan' : 'Kebijakan Privasi'}
            </a>
            <span className="text-slate-300">·</span>
            <a href="/" className="text-slate-600 hover:text-[#0a3566]">Beranda Nesstip</a>
          </div>
        </article>
      </main>
    </div>
  );
}
