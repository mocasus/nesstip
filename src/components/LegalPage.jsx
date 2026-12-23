import { ArrowLeft, Bike, Mail, ShieldCheck } from 'lucide-react';

const CONTACT_EMAIL = 'andikastore.ads@gmail.com';
const UPDATED = '24 Desember 2026';

const PRIVACY_SECTIONS = [
  {
    title: '1. Data yang kami kumpulkan',
    body: [
      'Saat kamu masuk ke Nesstip dengan akun Google atau tautan masuk (magic link) lewat email, kami menerima dan menyimpan nama, alamat email, dan foto profil yang terhubung dengan akun tersebut. Alamat email berdomain resmi UNNES (misalnya @students.unnes.ac.id dan @mail.unnes.ac.id) dipakai untuk verifikasi driver secara otomatis.',
      'Saat kamu memakai layanan, kami menyimpan data pesanan antar-jemput (anjem) dan jasa titip (jastip): titik jemput dan tujuan, catatan barang, tarif, status pesanan, serta riwayat chat di dalam pesanan. Jika kamu mengunggah bukti pembayaran QRIS atau foto QRIS driver, berkas gambar tersebut juga tersimpan di penyimpanan kami. Driver dapat menambahkan nomor WhatsApp, info kendaraan, dan bio pada profilnya secara sukarela.'
    ]
  },
  {
    title: '2. Cara kami memakai data',
    body: [
      'Data dipakai hanya untuk menjalankan layanan Nesstip: membuat dan menampilkan pesanan, mempertemukan customer dengan driver/jastiper, menampilkan status dan chat pesanan secara real-time, memverifikasi driver UNNES, menampilkan rating driver, serta membantu admin menangani laporan dan persetujuan driver.',
      'Kami tidak menjual data pribadi kamu dan tidak memakainya untuk iklan pihak ketiga.'
    ]
  },
  {
    title: '3. Pembayaran',
    body: [
      'Pembayaran dilakukan langsung ke driver melalui QRIS milik driver atau tunai (COD) sesuai kesepakatan di dalam pesanan. Nesstip tidak memproses dan tidak menyimpan data kartu pembayaran. Bukti transfer yang kamu unggah hanya ditampilkan kepada driver pada pesanan terkait dan admin untuk keperluan konfirmasi pembayaran.'
    ]
  },
  {
    title: '4. Pihak ketiga yang membantu layanan',
    body: [
      'Nesstip memakai Supabase untuk autentikasi, basis data, penyimpanan berkas, dan sinkronisasi real-time, serta Vercel untuk hosting situs. Masuk dengan Google diproses oleh Google sesuai kebijakan privasi Google. Peta area kampus memakai data OpenStreetMap. Penyedia tersebut hanya memproses data sejauh diperlukan untuk menjalankan layanan ini.'
    ]
  },
  {
    title: '5. Siapa yang dapat melihat data kamu',
    body: [
      'Nama, foto profil, rating, info kendaraan, dan status verifikasi driver dapat dilihat pengguna lain yang sudah masuk, agar customer dapat mengenali driver. Detail pesanan dan chat hanya dapat diakses customer dan driver pada pesanan tersebut serta admin. Nomor WhatsApp yang kamu isi di profil dapat dilihat pengguna lain untuk keperluan koordinasi pesanan, jadi isi hanya jika kamu bersedia membagikannya.'
    ]
  },
  {
    title: '6. Penyimpanan dan penghapusan data',
    body: [
      'Data akun dan pesanan disimpan selama akun kamu aktif dan selama diperlukan untuk riwayat transaksi, keamanan, dan penyelesaian sengketa. Kamu dapat meminta penghapusan akun beserta data pribadi kamu dengan menghubungi kami lewat email di bawah. Permintaan akan kami proses setelah memverifikasi kepemilikan akun, kecuali data yang wajib kami simpan untuk alasan keamanan atau hukum.'
    ]
  },
  {
    title: '7. Keamanan',
    body: [
      'Akses data dibatasi dengan aturan keamanan tingkat baris (row level security) sehingga pengguna hanya dapat mengakses data yang menjadi haknya. Meski begitu, tidak ada sistem yang sepenuhnya bebas risiko; jaga keamanan akun Google dan email kamu, dan jangan membagikan tautan masuk (magic link) kepada siapa pun.'
    ]
  },
  {
    title: '8. Perubahan kebijakan',
    body: [
      'Kebijakan ini dapat diperbarui mengikuti perkembangan layanan. Versi terbaru selalu tersedia di halaman ini beserta tanggal pembaruannya. Dengan terus memakai Nesstip setelah perubahan berlaku, kamu dianggap menyetujui kebijakan yang diperbarui.'
    ]
  }
];

const TERMS_SECTIONS = [
  {
    title: '1. Tentang Nesstip',
    body: [
      'Nesstip adalah platform komunitas mahasiswa untuk layanan antar-jemput (anjem) dan jasa titip (jastip) di area Universitas Negeri Semarang (UNNES), termasuk Sekaran, Banaran, Patemon, Kalisegoro, dan sekitarnya. Nesstip mempertemukan customer dengan driver/jastiper; perjanjian layanan antar atau titip terjadi langsung antara customer dan driver.'
    ]
  },
  {
    title: '2. Akun pengguna',
    body: [
      'Kamu dapat masuk dengan akun Google atau tautan masuk lewat email. Kamu bertanggung jawab atas aktivitas pada akunmu. Berikan data yang benar, termasuk nama dan nomor WhatsApp yang dapat dihubungi untuk koordinasi pesanan.',
      'Pengguna dengan email resmi UNNES otomatis terverifikasi sebagai driver. Pengguna lain dapat mengajukan pendaftaran driver melalui halaman profil dan menunggu persetujuan admin. Admin berhak menolak atau mencabut status driver jika ditemukan pelanggaran.'
    ]
  },
  {
    title: '3. Pemesanan anjem dan jastip',
    body: [
      'Customer menentukan titik jemput dan tujuan, lalu tarif jasa dihitung berdasarkan zona dan jarak sebagai estimasi awal. Tarif akhir dapat disesuaikan driver bila rute atau kebutuhan nyata berbeda, dan sebaiknya disepakati lewat chat pesanan sebelum layanan berjalan.',
      'Untuk jastip, customer wajib menuliskan barang yang dititipkan dan perkiraan dana belanja dengan jelas. Driver berhak menolak titipan yang melanggar hukum, berbahaya, atau tidak sesuai keterangan.'
    ]
  },
  {
    title: '4. Pembayaran',
    body: [
      'Pembayaran dilakukan langsung kepada driver melalui QRIS driver atau tunai (COD). Jika membayar lewat QRIS, unggah bukti pembayaran yang benar pada pesanan agar driver dapat mengonfirmasinya. Mengunggah bukti palsu adalah pelanggaran dan dapat berakibat penonaktifan akun.'
    ]
  },
  {
    title: '5. Kewajiban customer dan driver',
    body: [
      'Customer wajib berada di titik jemput sesuai kesepakatan, memberikan keterangan yang jujur, dan memperlakukan driver dengan sopan. Driver wajib menjalankan pesanan yang diambil dengan aman, mematuhi peraturan lalu lintas, menjaga barang titipan, dan mengabari customer lewat chat bila ada kendala.',
      'Dilarang memakai Nesstip untuk pengiriman barang terlarang, penipuan, pelecehan, atau aktivitas melanggar hukum lainnya.'
    ]
  },
  {
    title: '6. Pembatalan dan rating',
    body: [
      'Pesanan yang belum diambil driver dapat dibatalkan customer. Jika driver sudah dalam perjalanan atau sudah membelanjakan titipan, pembatalan sebaiknya disepakati bersama lewat chat dan customer menanggung biaya yang sudah dikeluarkan secara wajar.',
      'Setelah pesanan selesai, customer dapat memberi rating dan ulasan. Rating harus jujur dan berdasarkan pengalaman nyata.'
    ]
  },
  {
    title: '7. Batasan tanggung jawab',
    body: [
      'Nesstip adalah inisiatif komunitas mahasiswa dan bukan perusahaan transportasi. Kami berupaya menjaga platform tetap berjalan dan aman, tetapi tidak menjamin layanan selalu tersedia tanpa gangguan. Kecelakaan, kehilangan barang, atau sengketa pembayaran pada dasarnya diselesaikan antara customer dan driver; admin dapat membantu mediasi berdasarkan data pesanan dan chat yang tersimpan.'
    ]
  },
  {
    title: '8. Penonaktifan akun',
    body: [
      'Admin dapat membatasi, menangguhkan, atau menonaktifkan akun yang melanggar ketentuan ini, melakukan penipuan, atau membahayakan pengguna lain, dengan atau tanpa pemberitahuan terlebih dahulu sesuai tingkat pelanggarannya.'
    ]
  },
  {
    title: '9. Perubahan ketentuan',
    body: [
      'Ketentuan ini dapat diperbarui mengikuti perkembangan layanan. Versi terbaru tersedia di halaman ini. Dengan terus memakai Nesstip, kamu dianggap menyetujui ketentuan yang berlaku.'
    ]
  }
];

export function LegalPage({ page }) {
  const isPrivacy = page === 'privacy';
  const sections = isPrivacy ? PRIVACY_SECTIONS : TERMS_SECTIONS;
  const title = isPrivacy ? 'Kebijakan Privasi' : 'Syarat & Ketentuan';

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#022638]">
      <header className="sticky top-0 z-30 border-b border-[#0a3566]/10 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4">
          <a href="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0a3566] text-[#f7ca14]">
              <Bike className="h-5 w-5" />
            </span>
            <span className="text-base font-extrabold tracking-tight">
              Nesstip <span className="rounded-md bg-[#f7ca14] px-1.5 py-0.5 text-[10px] font-extrabold">UNNES</span>
            </span>
          </a>
          <a
            href="/"
            className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#0a3566]/20 px-3.5 text-xs font-extrabold text-[#0a3566] hover:bg-[#e9eff6]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#0a3566]">
            <ShieldCheck className="h-4 w-4 text-[#d4a400]" />
            Nesstip — Anjem &amp; Jastip UNNES
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm text-slate-500">Terakhir diperbarui: {UPDATED}</p>
          <p className="mt-5 text-sm leading-relaxed text-[#333333]">
            {isPrivacy
              ? 'Halaman ini menjelaskan data apa yang dikumpulkan Nesstip, untuk apa data itu dipakai, dan pilihan yang kamu miliki. Nesstip adalah layanan antar-jemput dan jasa titip untuk mahasiswa Universitas Negeri Semarang (UNNES) dan sekitarnya.'
              : 'Dengan memakai Nesstip, kamu menyetujui syarat dan ketentuan berikut. Bacalah dengan saksama sebelum memesan anjem, menitip jastip, atau menjadi driver.'}
          </p>

          <div className="mt-8 space-y-7">
            {sections.map((section) => (
              <section key={section.title}>
                <h2 className="text-base font-extrabold text-[#0a3566]">{section.title}</h2>
                {section.body.map((paragraph) => (
                  <p key={paragraph.slice(0, 32)} className="mt-2 text-sm leading-relaxed text-[#333333]">
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}

            <section>
              <h2 className="text-base font-extrabold text-[#0a3566]">
                {isPrivacy ? '9. Hubungi kami' : '10. Hubungi kami'}
              </h2>
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm leading-relaxed text-[#333333]">
                <Mail className="h-4 w-4 text-[#0a3566]" />
                Pertanyaan, laporan, atau permintaan terkait {isPrivacy ? 'data pribadi' : 'layanan'} dapat dikirim ke{' '}
                <a href={`mailto:${CONTACT_EMAIL}`} className="font-bold text-[#0a3566] underline">
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </section>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 px-2 py-6 text-xs text-slate-500">
          <span>Nesstip — Anjem &amp; Jastip UNNES · Sekaran, Gunungpati, Kota Semarang</span>
          <span className="flex gap-4 font-bold text-[#0a3566]">
            <a href="/privacy" className="hover:underline">Kebijakan Privasi</a>
            <a href="/terms" className="hover:underline">Syarat &amp; Ketentuan</a>
          </span>
        </footer>
      </main>
    </div>
  );
}
