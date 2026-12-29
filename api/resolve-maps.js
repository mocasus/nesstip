import { checkRateLimit, getClientIp } from './_lib/rateLimit.js';

const ALLOWED_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'g.co',
  'maps.google.com',
  'maps.google.co.id',
  'www.google.com',
  'google.com',
  'www.google.co.id',
  'google.co.id'
]);

const MAX_HOPS = 5;

function isAllowedGoogleMapsUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    if (!ALLOWED_HOSTS.has(host)) return false;
    // Narrow generic google.* hosts to /maps* paths only
    if ((host === 'google.com' || host === 'www.google.com' || host === 'google.co.id' || host === 'www.google.co.id') &&
        !u.pathname.startsWith('/maps')) {
      return false;
    }
    if (host === 'goo.gl' && !u.pathname.startsWith('/maps')) {
      return false;
    }
    if (host === 'g.co' && !u.pathname.startsWith('/kgs') && !u.pathname.startsWith('/maps')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function cleanLabel(raw) {
  if (!raw) return '';
  let s = String(raw);
  try {
    s = decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    s = s.replace(/\+/g, ' ');
  }
  s = s
    .replace(/\s*[-–|]\s*Google Maps.*$/i, '')
    .replace(/\s*·\s*Google Maps.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || /^google maps$/i.test(s) || /^https?:\/\//i.test(s)) return '';
  return s.slice(0, 120);
}

function parseCoordsFromUrl(urlStr) {
  let decoded = urlStr;
  try {
    decoded = decodeURIComponent(urlStr);
  } catch {
    // keep raw
  }

  // Prefer precise pin coordinates (!3d lat !4d lng) over viewport center (@lat,lng)
  const patterns = [
    /!3d(-?\d{1,2}\.\d{3,})!4d(-?\d{1,3}\.\d{3,})/,
    /!2d(-?\d{1,2}\.\d{3,})!1d(-?\d{1,3}\.\d{3,})/,
    /!1d(-?\d{1,3}\.\d{3,})!2d(-?\d{1,2}\.\d{3,})/,
    /[?&](?:q|ll|query|destination|daddr|saddr|center|viewpoint)=(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/i,
    /@(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/
  ];

  for (const re of patterns) {
    const m = decoded.match(re);
    if (!m) continue;
    let lat = Number(m[1]);
    let lng = Number(m[2]);
    // !1d<lng>!2d<lat> reverses order
    if (re.source.startsWith('!1d')) {
      lng = Number(m[1]);
      lat = Number(m[2]);
    }
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }
  return null;
}

function parsePlaceNameFromUrl(urlStr) {
  const m = String(urlStr || '').match(/\/maps\/place\/([^/@?#]+)/i);
  if (!m) return '';
  const name = cleanLabel(m[1]);
  if (/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(name)) return '';
  return name;
}

function parseRouteFromUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    const sp = u.searchParams;
    const qOrigin = sp.get('origin') || sp.get('saddr') || '';
    const qDest = sp.get('destination') || sp.get('daddr') || '';

    const parseEndpoint = (val) => {
      const s = String(val || '').trim();
      if (!s) return null;
      const cm = s.match(/^(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})$/);
      if (cm) {
        return { lat: Number(cm[1]), lng: Number(cm[2]), label: 'Titik dari link Maps' };
      }
      const lbl = cleanLabel(s);
      return lbl ? { lat: null, lng: null, label: lbl } : null;
    };

    if (qOrigin && qDest) {
      const origin = parseEndpoint(qOrigin);
      const destination = parseEndpoint(qDest);
      if (origin && destination) {
        return { isRoute: true, origin, destination };
      }
    }

    // /maps/dir/origin/destination/@...
    const dm = u.pathname.match(/\/maps\/dir\/([^@]+?)(?:\/@|\/data=|$)/i);
    if (dm) {
      const segs = dm[1]
        .split('/')
        .map((seg) => seg.trim())
        .filter((seg) => seg && !/^data=/i.test(seg) && !/^am=/i.test(seg));
      if (segs.length >= 2) {
        const origin = parseEndpoint(decodeURIComponent(segs[0].replace(/\+/g, ' ')));
        const destination = parseEndpoint(decodeURIComponent(segs[1].replace(/\+/g, ' ')));
        if (origin && destination) {
          return { isRoute: true, origin, destination };
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function extractTitleFromHtml(html) {
  if (!html) return '';
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  if (og?.[1]) {
    const cleaned = cleanLabel(og[1]);
    if (cleaned) return cleaned;
  }
  const t = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return t?.[1] ? cleanLabel(t[1]) : '';
}

function extractCoordsFromHtml(html) {
  if (!html) return null;
  // Google Maps sometimes embeds staticmap center=lat,lng in og:image meta tag
  const ogImg = html.match(/center=(-?\d{1,2}\.\d{3,})(?:%2C|,)(-?\d{1,3}\.\d{3,})/i);
  if (ogImg) {
    const lat = Number(ogImg[1]);
    const lng = Number(ogImg[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const rl = await checkRateLimit({
    key: `resolve-maps:${getClientIp(req)}`,
    limit: 40,
    windowSec: 60
  });
  if (!rl.allowed) {
    return res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan. Coba sebentar lagi.' });
  }

  const rawUrl = String(req.query?.url || '').trim();
  if (!rawUrl || !isAllowedGoogleMapsUrl(rawUrl)) {
    return res.status(400).json({ ok: false, error: 'Hanya link Google Maps yang didukung.' });
  }

  let currentUrl = rawUrl;
  let finalHtml = '';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    for (let hop = 0; hop < MAX_HOPS; hop += 1) {
      if (!isAllowedGoogleMapsUrl(currentUrl)) {
        return res.status(400).json({ ok: false, error: 'Redirect mengarah ke luar domain Google Maps.' });
      }
      const resp = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; NesstipMapResolver/1.0)',
          Accept: 'text/html,application/xhtml+xml'
        }
      });

      const loc = resp.headers.get('location');
      if (resp.status >= 300 && resp.status < 400 && loc) {
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }

      // Parse coords/name early; read capped HTML only if needed
      const hasCoords = Boolean(parseCoordsFromUrl(currentUrl));
      const hasName = Boolean(parsePlaceNameFromUrl(currentUrl));
      if (!hasCoords || !hasName) {
        const text = await resp.text();
        finalHtml = text.slice(0, 120_000);
      }
      break;
    }

    const route = parseRouteFromUrl(currentUrl);
    const coords = parseCoordsFromUrl(currentUrl) || extractCoordsFromHtml(finalHtml);
    const label = parsePlaceNameFromUrl(currentUrl) || extractTitleFromHtml(finalHtml) || (coords ? 'Titik dari link Maps' : '');

    if (!coords && !route) {
      return res.status(404).json({
        ok: false,
        resolvedUrl: currentUrl,
        label,
        error: 'Koordinat tidak ditemukan di link Google Maps ini.'
      });
    }

    return res.status(200).json({
      ok: true,
      resolvedUrl: currentUrl,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      label: label || 'Titik dari link Maps',
      area: 'Area UNNES',
      isRoute: Boolean(route?.isRoute),
      origin: route?.origin || null,
      destination: route?.destination || null
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: err?.name === 'AbortError' ? 'Link Google Maps timeout.' : 'Gagal membuka link Google Maps.'
    });
  } finally {
    clearTimeout(timer);
  }
}

export { isAllowedGoogleMapsUrl, parseCoordsFromUrl, parsePlaceNameFromUrl, parseRouteFromUrl };
