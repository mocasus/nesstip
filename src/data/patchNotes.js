/**
 * Built-in user-facing Patch Notes bundled directly into the app build.
 * Automatically merged with rows from Supabase `public.patch_notes` (DB wins on matching id/version)
 * so every deploy immediately shows the latest release notes without manual SQL copy-paste.
 *
 * Strictly user-facing only — NEVER include internal admin tools, env vars, or DB internals.
 */
export const DEFAULT_PATCH_NOTES = [
  {
    id: 'pn_v3_6_3',
    version: 'v3.6.3',
    title: 'Pengingat WA Konfirmasi Selesai',
    summary: 'Pesanan yang baru dikonfirmasi sepihak kini bisa diingatkan langsung lewat WhatsApp secara otomatis maupun manual.',
    items: [
      {
        type: 'new',
        text: 'Menambahkan tombol Ingatkan Customer / Driver via WA di halaman detail pesanan saat salah satu pihak sudah menandai selesai namun pihak lain belum mengonfirmasi (jeda 10 menit anti-spam).'
      },
      {
        type: 'new',
        text: 'Pengingat otomatis WA kini berjalan bagi pesanan yang menunggu konfirmasi selesai lebih dari 15 menit.'
      }
    ],
    published: true,
    released_at: '2026-12-29T23:08:00+07:00'
  },
  {
    id: 'pn_v3_6_2',
    version: 'v3.6.2',
    title: 'Emblem Rank Baru & Misi Abadi (+1 Poin/Selesai)',
    summary: 'Ikon rank tampil lebih tajam dengan efek metalik berlapis, ditambah misi permanen tanpa batas untuk tiap order selesai.',
    items: [
      {
        type: 'new',
        text: 'Menambahkan Misi Abadi (Selamanya) khusus Customer dan Driver yang otomatis memberi +1 Poin setiap 1 order selesai tanpa batas.'
      },
      {
        type: 'adjust',
        text: 'Ikon emblem Rank (Warrior hingga Mythical Glory) diperbarui dengan detail sayap, mahkota, halo, dan gradasi metalik yang lebih tajam.'
      }
    ],
    published: true,
    released_at: '2026-12-29T22:06:00+07:00'
  },
  {
    id: 'pn_v3_6_1',
    version: 'v3.6.1',
    title: 'Penyeimbangan Quest & Rank per Peran',
    summary: 'Quest dan perolehan XP kini dipisahkan tegas antara Customer dan Driver agar persaingan Rank tetap adil.',
    items: [
      {
        type: 'adjust',
        text: 'Customer kini hanya menerima Misi & XP Customer, sementara Driver hanya menerima Misi & XP Driver (tidak dobel klaim di Papan Rank).'
      }
    ],
    published: true,
    released_at: '2026-12-29T21:58:00+07:00'
  },
  {
    id: 'pn_v3_6_0',
    version: 'v3.6.0',
    notify: true,
    title: 'Menfess Langsung Tayang, Papan Rank & Badge Publik',
    summary: 'Menfess kini langsung tayang dengan jeda anti-spam, dan Rank kini tampil publik lengkap dengan Papan Peringkat kampus.',
    items: [
      {
        type: 'new',
        text: 'Papan Rank (Top Rank) kini hadir di menu Quest Hunter lengkap dengan Podium Top 3, posisi peringkatmu, dan jarak XP untuk menyalip Hunter di atasmu.'
      },
      {
        type: 'new',
        text: 'Rank kini tampil publik di kartu Driver Beranda dan halaman detail Driver, tidak hanya di profil pribadi.'
      },
      {
        type: 'adjust',
        text: 'Menfess Anonim kini langsung tayang tanpa harus menunggu persetujuan manual, dilengkapi jeda 60 detik (maks 2 kiriman/5 menit) agar feed tetap nyaman dan bebas spam.'
      }
    ],
    published: true,
    released_at: '2026-12-29T21:55:00+07:00'
  },
  {
    id: 'pn_v3_5_2',
    version: 'v3.5.2',
    title: 'Sistem Rank Baru (Warrior – Mythical Glory) & Tampilan Profil HP Lebih Rapi',
    summary: 'Progresi Quest kini dibuat lebih menantang dengan jenjang rank bertingkat dan bintang, serta tata letak profil yang lebih nyaman di layar ponsel.',
    items: [
      {
        type: 'adjust',
        text: 'Sistem Rank Quest diperbarui menjadi 9 jenjang kompetitif: Warrior, Elite, Master, Grandmaster, Epic, Legend, Mythic, Mythical Honor, hingga Mythical Glory lengkap dengan divisi, bintang, dan emblem baru.'
      },
      {
        type: 'new',
        text: 'XP kini juga bertambah otomatis dari setiap pesanan selesai (+35 XP customer, +55 XP driver, bonus rating) serta misi jangka panjang baru hingga 50–100 order.'
      },
      {
        type: 'adjust',
        text: 'Merapikan tampilan Profil di layar HP agar tombol avatar, strip Rank, tab navigasi, chip kesiapan driver, dan tombol QRIS selalu sejajar dan nyaman disentuh.'
      }
    ],
    published: true,
    released_at: '2026-12-29T21:38:00+07:00'
  },
  {
    id: 'pn_v3_5_1',
    version: 'v3.5.1',
    title: 'Halaman Profil & Quest Hunter Lebih Rapi',
    summary: 'Tampilan Profil kini dibagi per tab agar lega dan nyaman dipakai, dengan pengalaman Quest Hunter yang lebih jelas.',
    items: [
      {
        type: 'adjust',
        text: 'Halaman Profil dirapikan menjadi 3 tab (Akun, Driver, Pengaturan) agar lebih fokus dan tidak menumpuk. Kode teknis QRIS EMVCo dan pengajuan Badge Rekomendasi Admin kini bisa dibuka-tutup.'
      },
      {
        type: 'adjust',
        text: 'Quest Hunter diperbarui dengan ringkasan stat (XP, misi tercapai, peserta tergabung), jenjang Rank E–S, filter status misi, tombol Klaim Semua, serta pintasan langsung ke misi yang belum selesai.'
      }
    ],
    published: true,
    released_at: '2026-12-29T21:26:00+07:00'
  },
  {
    id: 'pn_v3_5_0',
    version: 'v3.5.0',
    notify: true,
    title: 'Sistem Quest Hunter, Pop-up Pengumuman & Perbaikan Rute Maps',
    summary: 'Pembaruan besar untuk pengalaman yang lebih seru, rapi, dan navigasi order yang lebih akurat.',
    items: [
      {
        type: 'new',
        text: 'Fitur Quest Hunter (E-Rank sampai S-Rank) kini tersedia di tombol khusus di halaman Profil dengan misi berbeda untuk Customer dan Driver serta jumlah peserta yang tergabung.'
      },
      {
        type: 'new',
        text: 'Pembaruan besar kini otomatis muncul di Pusat Notifikasi agar info fitur penting tidak terlewat.'
      },
      {
        type: 'adjust',
        text: 'Info Pemberitahuan di Beranda dirapikan menjadi baris ringkas dengan jendela pop-up modern saat dibuka.'
      },
      {
        type: 'fixing',
        text: 'Memperbaiki deteksi link pendek Google Maps iOS (?g_st=ic) pada pesanan lama maupun baru agar titik B, rute peta, dan tombol arah driver tampil lengkap.'
      }
    ],
    published: true,
    released_at: '2026-12-29T21:10:00+07:00'
  },
  {
    id: 'pn_v3_4_10',
    version: 'v3.4.10',
    title: 'Auto-Deteksi Link & Rute Google Maps Lebih Akurat',
    summary: 'Tempel link pendek atau link rute Google Maps langsung terbaca titik jemput, tujuan, dan estimasi jaraknya.',
    items: [
      {
        type: 'fixing',
        text: 'Mendukung link pendek Google Maps (maps.app.goo.gl / goo.gl/maps) dan link rute lengkap (origin → destination) langsung saat membuat pesanan.'
      },
      {
        type: 'fixing',
        text: 'Nama tempat otomatis terisi rapi dan tombol rute untuk driver selalu mengarah ke titik akurat meski customer menempel link langsung di kolom alamat.'
      }
    ],
    published: true,
    released_at: '2026-12-29T20:55:00+07:00'
  },
  {
    id: 'pn_v3_4_9',
    version: 'v3.4.9',
    title: 'Tampilan Penyesuaian Total Lebih Rapi',
    summary: 'Kartu penyesuaian total kesepakatan bersama kini lebih jelas, mudah dibaca, dan nyaman dipakai di HP.',
    items: [
      {
        type: 'adjust',
        text: 'Merapikan tata letak panel Penyesuaian Total dengan tombol cepat sejajar, format Rupiah otomatis, selisih nominal langsung, dan catatan opsional yang lebih lega.'
      }
    ],
    published: true,
    released_at: '2026-12-29T20:47:00+07:00'
  },
  {
    id: 'pn_v3_4_8',
    version: 'v3.4.8',
    title: 'Perlindungan Otomatis dari Bot & Pemindai Berbahaya',
    summary: 'Lapisan keamanan baru di edge server agar layanan tetap stabil dan aman.',
    items: [
      {
        type: 'security',
        text: 'Menambahkan perlindungan otomatis terhadap bot pemindai dan aktivitas berbahaya tanpa mengganggu pengguna normal.'
      }
    ],
    published: true,
    released_at: '2026-12-29T09:16:00+07:00'
  },
  {
    id: 'pn_v3_4_7',
    version: 'v3.4.7',
    title: 'Auto-Scroll Patch Notes dari Notifikasi',
    summary: 'Navigasi lebih cepat saat membuka pembaruan langsung dari pusat notifikasi.',
    items: [
      {
        type: 'adjust',
        text: 'Mengetuk notifikasi update kini otomatis menggulir dan menyorot versi Patch Notes terkait.'
      }
    ],
    published: true,
    released_at: '2026-12-29T03:19:00+07:00'
  },
  {
    id: 'pn_v3_4_6',
    version: 'v3.4.6',
    title: 'Moderasi & Keamanan Feed Menfess Diperketat',
    summary: 'Perlindungan tambahan agar feed Menfess tetap aman, bebas spam, dan identitas pengirim tetap anonim bagi publik.',
    items: [
      {
        type: 'security',
        text: 'Kiriman Menfess baru kini melalui antrean moderasi sebelum tayang di halaman publik.'
      },
      {
        type: 'security',
        text: 'Pengiriman Menfess dan unggah foto kini memerlukan login (nama & email tetap 100% disembunyikan dari publik).'
      }
    ],
    published: true,
    released_at: '2026-12-29T02:50:00+07:00'
  },
  {
    id: 'pn_v3_4_5',
    version: 'v3.4.5',
    title: 'Performa Buka Aplikasi & Login Jauh Lebih Ringan',
    summary: 'Optimasi pemuatan awal agar halaman landing, login, dan beranda tampil lebih cepat di HP maupun Wi-Fi kampus.',
    items: [
      {
        type: 'adjust',
        text: 'Memangkas beban skrip awal dan menunda modul non-kritis agar halaman pertama terbuka lebih cepat.'
      },
      {
        type: 'fixing',
        text: 'Menghilangkan permintaan berulang ke server saat awal membuka halaman sehingga proses masuk lebih responsif.'
      }
    ],
    published: true,
    released_at: '2026-12-29T02:34:00+07:00'
  },
  {
    id: 'pn_v3_4_4',
    version: 'v3.4.4',
    title: 'Perbaikan Pemuatan Tab Driver & Modul Halaman',
    summary: 'Peningkatan keandalan saat berpindah tab setelah pembaruan aplikasi atau saat koneksi sempat terputus.',
    items: [
      {
        type: 'fixing',
        text: 'Perpindahan ke tab Driver dan halaman lain kini otomatis mencoba ulang bila koneksi sempat timeout, serta terhindar dari layar kosong saat ada pembaruan versi.'
      }
    ],
    published: true,
    released_at: '2026-12-29T02:24:00+07:00'
  },
  {
    id: 'pn_v3_4_3',
    version: 'v3.4.3',
    title: 'Masuk Aplikasi Lebih Cepat & Anti-Stuck',
    summary: 'Perbaikan alur pemuatan sesi agar pengguna bisa langsung masuk tanpa tertahan di layar loading.',
    items: [
      {
        type: 'fixing',
        text: 'Mencegah pemuatan profil ganda dan menghentikan layar loading agar tidak menahan halaman utama saat jaringan lambat.'
      },
      {
        type: 'adjust',
        text: 'Data beranda kini dimuat paralel di latar belakang sehingga halaman tampil jauh lebih cepat.'
      }
    ],
    published: true,
    released_at: '2026-12-29T02:18:00+07:00'
  },
  {
    id: 'pn_v3_4_2',
    version: 'v3.4.2',
    title: 'Pembatasan Otomatis Spam Berulang di Menfess',
    summary: 'Peningkatan keamanan feed Menfess agar diskusi tetap nyaman dan bebas gangguan spam.',
    items: [
      {
        type: 'security',
        text: 'Akun yang melakukan spam berulang di Menfess kini mendapat peringatan bertahap hingga pembatasan otomatis sementara (24 jam).'
      }
    ],
    published: true,
    released_at: '2026-12-29T02:09:00+07:00'
  },
  {
    id: 'pn_v3_4_1',
    version: 'v3.4.1',
    title: 'Perlindungan Anti-Spam Menfess',
    summary: 'Peningkatan keamanan feed Menfess agar tetap nyaman dan bebas spam berulang.',
    items: [
      {
        type: 'security',
        text: 'Pesan spam berulang (seperti "hai hai" atau "tes tes") otomatis ditolak sebelum tayang di feed Menfess.'
      },
      {
        type: 'adjust',
        text: 'Unggah foto Menfess kini otomatis mengikuti sistem kompresi dan penyimpanan optimal.'
      }
    ],
    published: true,
    released_at: '2026-12-29T02:02:00+07:00'
  },
  {
    id: 'pn_v3_4_0',
    version: 'v3.4.0',
    title: 'Loading Lebih Cepat & Rincian Tagihan Terpadu',
    summary: 'Aplikasi terbuka lebih cepat tanpa loading berulang, animasi memuat lebih bersih, dan penyesuaian nominal pembayaran kini satu pintu.',
    items: [
      {
        type: 'fixing',
        text: 'Loading awal tidak lagi berjalan dua kali saat membuka ulang halaman atau kembali dari login.'
      },
      {
        type: 'fixing',
        text: 'Pengaturan tampilan loading global kini tersinkron penuh di semua perangkat.'
      },
      {
        type: 'adjust',
        text: 'Tampilan layar memuat disederhanakan agar jauh lebih bersih, tenang, dan ringan.'
      },
      {
        type: 'adjust',
        text: 'Form penyesuaian nominal pembayaran (kesepakatan bersama) dirapikan menjadi satu tempat tanpa duplikasi, lengkap dengan catatan otomatis di ruang chat.'
      },
      {
        type: 'new',
        text: 'Peningkatan keandalan sistem notifikasi order dan pemantauan ketersediaan layanan agar Nesstip makin stabil.'
      }
    ],
    published: true,
    released_at: '2026-12-29T01:18:00+07:00'
  },
  {
    id: 'pn_v3_3_1',
    version: 'v3.3.1',
    title: 'Perbaikan Tampilan Notifikasi & Patch Notes',
    summary: 'Penyesuaian tata letak agar lebih rapi dan nyaman dibaca di layar HP maupun desktop.',
    items: [
      {
        type: 'fixing',
        text: 'Panel notifikasi di HP kini tampil sebagai bottom sheet yang menempel rapi di bawah layar (tidak lagi mengambang).'
      },
      {
        type: 'fixing',
        text: 'Halaman Patch Notes tidak lagi terpotong dan seluruh isi perubahan dapat digulir penuh dengan nyaman.'
      }
    ],
    published: true,
    released_at: '2026-12-29T00:09:00+07:00'
  },
  {
    id: 'pn_v3_3_0',
    version: 'v3.3.0',
    title: 'Privasi Nomor WA, QRIS Fleksibel & Dukungan Nesstip',
    summary: 'Perlindungan privasi yang lebih ketat, penyesuaian nominal QRIS kesepakatan bersama, dan menu dukungan sukarela untuk perawatan web.',
    items: [
      {
        type: 'security',
        text: 'Nomor WA & tautan WhatsApp diblokir otomatis di catatan maupun alamat pesanan — nomor hanya tampil setelah order diambil driver.'
      },
      {
        type: 'security',
        text: 'Nomor WA otomatis disembunyikan kembali setelah pelayanan selesai demi menjaga privasi.'
      },
      {
        type: 'new',
        text: 'Penyesuaian nominal QRIS dua arah (berdasarkan kesepakatan bersama) langsung tercatat rapi di riwayat chat pesanan.'
      },
      {
        type: 'new',
        text: 'Menu sukarela Dukung Nesstip lewat QRIS dinamis dengan nominal bebas untuk membantu biaya server & perawatan web.'
      },
      {
        type: 'adjust',
        text: 'Tampilan Patch Notes dan popup notifikasi lebih rapi, terstruktur, dan nyaman dibaca di HP.'
      }
    ],
    published: true,
    released_at: '2026-12-28T23:55:00+07:00'
  },
  {
    id: 'pn_v3_2_0',
    version: 'v3.2.0',
    title: 'Notifikasi In-App, Patch Notes & Pengalaman Lebih Cepat',
    summary: 'Pembaruan fitur untuk kenyamanan pemesanan, transparansi pembaruan, dan keamanan transaksi di Nesstip.',
    items: [
      {
        type: 'new',
        text: 'Pusat Notifikasi dalam web (ikon lonceng) sinkron lintas perangkat dengan penanda belum dibaca.'
      },
      {
        type: 'new',
        text: 'Halaman Patch Notes resmi lengkap dengan kategori New, Fixing, Adjust, Remove, dan Security.'
      },
      {
        type: 'fixing',
        text: 'Tautan berhenti langganan pengingat email/WA & opsi di Profil kini langsung menonaktifkan reminder.'
      },
      {
        type: 'fixing',
        text: 'QRIS Jastip dikunci sampai driver mengisi total belanja atau mengunggah struk.'
      },
      {
        type: 'adjust',
        text: 'Beranda otomatis mengutamakan driver yang sedang online dan menggantikan yang offline.'
      },
      {
        type: 'adjust',
        text: 'Tampilan memuat aplikasi lebih bersih, ringan, dan tanpa gangguan.'
      },
      {
        type: 'adjust',
        text: 'Install aplikasi (PWA) kini mendukung tombol Tambahkan 1-klik di browser yang mendukung.'
      }
    ],
    published: true,
    released_at: '2026-12-28T19:00:00+07:00'
  }
];

export function mergePatchNotes(dbRows = [], includeBuiltIn = true) {
  const safeDb = Array.isArray(dbRows) ? dbRows : [];
  if (!includeBuiltIn) return safeDb;

  const byKey = new Map();
  for (const row of DEFAULT_PATCH_NOTES) {
    const key = String(row.id || row.version || '').trim().toLowerCase();
    if (key) byKey.set(key, row);
  }
  for (const row of safeDb) {
    const idKey = String(row?.id || '').trim().toLowerCase();
    const verKey = String(row?.version || '').trim().toLowerCase();
    // Override built-in entry if DB row shares same id OR same version
    if (idKey && byKey.has(idKey)) byKey.delete(idKey);
    for (const [k, existing] of byKey.entries()) {
      if (verKey && String(existing?.version || '').trim().toLowerCase() === verKey) {
        byKey.delete(k);
      }
    }
    byKey.set(idKey || verKey || Math.random().toString(36).slice(2), row);
  }

  return Array.from(byKey.values()).sort(
    (a, b) => new Date(b?.released_at || b?.created_at || 0).getTime() - new Date(a?.released_at || a?.created_at || 0).getTime()
  );
}
