/**
 * Shared resilient Geolocation helper with:
 * - Secure context check (HTTPS / localhost)
 * - Permissions API status check
 * - Automatic fallback from high-accuracy GPS to network/balanced location on timeout/unavailable
 * - Clear, actionable Indonesian error messages for Chrome Android, Safari iPhone, and Desktop
 */

export async function getGeoPermissionState() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return 'unsupported';
  try {
    if (!navigator.permissions?.query) return 'unknown';
    const res = await navigator.permissions.query({ name: 'geolocation' });
    return res?.state || 'unknown'; // 'granted' | 'prompt' | 'denied'
  } catch {
    return 'unknown';
  }
}

export function getGeoErrorInfo(err) {
  const isSecure = typeof window === 'undefined' ? true : window.isSecureContext;
  if (!isSecure) {
    return {
      code: 'insecure',
      title: 'Koneksi belum HTTPS',
      message: 'Browser memblokir GPS di alamat HTTP biasa. Buka lewat https://nesstip.my.id atau https://nesstip.vercel.app.'
    };
  }
  const code = Number(err?.code || 0);
  if (code === 1) {
    return {
      code: 'denied',
      title: 'Izin lokasi diblokir browser',
      message:
        'Ketuk ikon gembok / setelan di sebelah alamat web → pilih Izin / Lokasi → Izinkan, lalu tekan Coba lagi.'
    };
  }
  if (code === 2) {
    return {
      code: 'unavailable',
      title: 'Sinyal GPS belum terbaca',
      message: 'Pastikan layanan Lokasi/GPS di HP menyala dan tidak dalam mode hemat daya ekstrem, lalu coba lagi.'
    };
  }
  if (code === 3) {
    return {
      code: 'timeout',
      title: 'Deteksi lokasi terlalu lama',
      message: 'Coba pindah sebentar ke dekat jendela/ruang terbuka, atau langsung ketuk titik di peta.'
    };
  }
  return {
    code: 'unknown',
    title: 'Gagal membaca lokasi',
    message: 'Pastikan izin lokasi aktif atau pilih titik secara manual di peta.'
  };
}

function getPosOnce(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

export async function requestCurrentPosition() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    const err = new Error('GPS tidak tersedia di browser ini.');
    err.geoInfo = {
      code: 'unsupported',
      title: 'GPS tidak didukung',
      message: 'Browser ini tidak mendukung akses lokasi. Silakan ketuk peta atau tempel link Google Maps.'
    };
    throw err;
  }

  if (typeof window !== 'undefined' && !window.isSecureContext) {
    const err = new Error('Koneksi belum HTTPS.');
    err.geoInfo = getGeoErrorInfo(null);
    throw err;
  }

  try {
    // Percobaan 1: Akurasi tinggi (GPS)
    return await getPosOnce({
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 10000
    });
  } catch (firstErr) {
    // Jika user menolak izin, jangan retry sia-sia
    if (Number(firstErr?.code) === 1) {
      firstErr.geoInfo = getGeoErrorInfo(firstErr);
      throw firstErr;
    }
    // Percobaan 2: Fallback akurasi seimbang (WiFi/seluler) — jauh lebih cepat di indoor & laptop
    try {
      return await getPosOnce({
        enableHighAccuracy: false,
        timeout: 12000,
        maximumAge: 30000
      });
    } catch (secondErr) {
      secondErr.geoInfo = getGeoErrorInfo(secondErr);
      throw secondErr;
    }
  }
}
