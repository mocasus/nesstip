import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import { createClient } from '@supabase/supabase-js';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import sharp from 'sharp';
import {
  addPostedId,
  DEFAULT_SITE_URL,
  extractWaInviteCode,
  formatDriverOrderAlertForWa,
  formatMenfessForWa,
  formatMenfessReplyForWa,
  isValidNewsletterJid,
  normalizeSiteUrl,
  parseDataUrl
} from './format.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });
const AUTH_DIR = path.join(__dirname, 'auth_info');
const DATA_DIR = path.join(__dirname, 'data');
const POSTED_FILE = path.join(DATA_DIR, 'posted.json');

const IS_TEST_MODE = process.argv.includes('--test');
const SUPABASE_URL = String(process.env.SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = String(process.env.SUPABASE_ANON_KEY || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SITE_URL = normalizeSiteUrl(process.env.SITE_URL || DEFAULT_SITE_URL);
const ENV_CHANNEL_JID = String(process.env.WA_CHANNEL_JID || '').trim();
const ENV_CHANNEL_URL = String(process.env.WA_CHANNEL_URL || '').trim();
const SEND_DELAY_MS = Math.max(3000, Number(process.env.SEND_DELAY_MS || 20000));
const SEND_JITTER_MS = Math.max(0, Number(process.env.SEND_JITTER_MS || 5000));
const POLL_INTERVAL_MS = Math.max(10000, Number(process.env.POLL_INTERVAL_MS || 30000));
const POST_BACKLOG_ON_START = String(process.env.POST_BACKLOG_ON_START || 'false').toLowerCase() === 'true';
const MAX_POSTED_CACHE = Math.max(100, Number(process.env.MAX_POSTED_CACHE || 2000));
const BAILEYS_LOG_LEVEL = String(process.env.BAILEYS_LOG_LEVEL || 'silent').trim();
const NOTIFY_DRIVERS_ON_ORDER = String(process.env.NOTIFY_DRIVERS_ON_ORDER || 'false').toLowerCase() === 'true';
const MAX_SEND_ATTEMPTS = 3;

const logger = pino({ level: BAILEYS_LOG_LEVEL });

const hasSupabase = Boolean(SUPABASE_URL && (SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY));
const supabase = hasSupabase
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    })
  : null;
const canWriteHeartbeat = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

if (!IS_TEST_MODE && !hasSupabase) {
  console.error('[CONFIG] SUPABASE_URL dan SUPABASE_ANON_KEY wajib diisi di bot-wa/.env');
  process.exit(1);
}

if (IS_TEST_MODE && !hasSupabase && !ENV_CHANNEL_JID && !ENV_CHANNEL_URL) {
  console.error('[CONFIG] Untuk --test, isi minimal WA_CHANNEL_JID atau WA_CHANNEL_URL (atau SUPABASE_URL + SUPABASE_ANON_KEY) di bot-wa/.env');
  process.exit(1);
}

const postedIds = loadPostedIds();
const queuedIds = new Set();
const failedAttempts = new Map();
const queue = [];

let sock = null;
let channelJid = '';
let isConnected = false;
let isDraining = false;
let isShuttingDown = false;
let realtimeChannel = null;
let pollTimer = null;
let heartbeatTimer = null;
let reconnectTimer = null;
let reconnectAttempt = 0;
let lastSentAt = 0;
let backlogSynced = false;

async function updateBotHeartbeat(status) {
  if (!canWriteHeartbeat || !supabase) return;
  try {
    const now = new Date().toISOString();
    await supabase.from('app_settings').upsert([
      { key: 'wa_bot_status', value: status, updated_at: now },
      { key: 'wa_bot_last_seen', value: now, updated_at: now }
    ]);
  } catch (err) {
    log('HEARTBEAT', `Gagal update status bot: ${err.message}`);
  }
}

async function isAutoPostEnabled() {
  if (!supabase) return true;
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'wa_bot_autopost')
      .maybeSingle();
    if (!data?.value) return true;
    return String(data.value).toLowerCase() !== 'false';
  } catch {
    return true;
  }
}

function log(scope, message, extra) {
  const ts = new Date().toLocaleTimeString('id-ID', { hour12: false });
  if (extra !== undefined) {
    console.log(`[${ts}] [${scope}] ${message}`, extra);
  } else {
    console.log(`[${ts}] [${scope}] ${message}`);
  }
}

function loadPostedIds() {
  try {
    if (!fs.existsSync(POSTED_FILE)) return new Set();
    const raw = fs.readFileSync(POSTED_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x) => typeof x === 'string' && x.length > 0));
  } catch (err) {
    log('CACHE', `Gagal membaca posted.json, mulai dari kosong: ${err.message}`);
    return new Set();
  }
}

function savePostedIds() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${POSTED_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify([...postedIds], null, 2), 'utf8');
    fs.renameSync(tmp, POSTED_FILE);
  } catch (err) {
    log('CACHE', `Gagal menyimpan posted.json: ${err.message}`);
  }
}

function markPosted(id) {
  addPostedId(postedIds, id, MAX_POSTED_CACHE);
  failedAttempts.delete(id);
  savePostedIds();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function resolveChannelJid(activeSock) {
  if (isValidNewsletterJid(ENV_CHANNEL_JID)) {
    log('CHANNEL', `Pakai WA_CHANNEL_JID dari .env: ${ENV_CHANNEL_JID}`);
    return ENV_CHANNEL_JID.trim();
  }

  let channelUrl = ENV_CHANNEL_URL;
  if (!channelUrl && supabase) {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'wa_channel_url')
      .maybeSingle();
    if (error) {
      throw new Error(`Gagal membaca wa_channel_url dari Supabase: ${error.message}`);
    }
    channelUrl = String(data?.value || '').trim();
  }

  if (!channelUrl) {
    throw new Error(
      'Saluran WA belum diset. Isi WA_CHANNEL_URL / WA_CHANNEL_JID di bot-wa/.env atau simpan di Admin → Menfess.'
    );
  }

  const inviteCode = extractWaInviteCode(channelUrl);
  if (!inviteCode) {
    throw new Error(`Format WA_CHANNEL_URL tidak valid: ${channelUrl}`);
  }

  log('CHANNEL', `Mengambil JID Saluran dari kode invite "${inviteCode}"...`);
  const meta = await activeSock.newsletterMetadata('invite', inviteCode);
  const resolvedJid = String(meta?.id || '').trim();
  if (!isValidNewsletterJid(resolvedJid)) {
    throw new Error(`Respons metadata Saluran tidak berisi JID @newsletter valid: ${JSON.stringify(meta)}`);
  }

  const name = meta?.name || meta?.thread_metadata?.name?.text || '(tanpa nama)';
  log('CHANNEL', `Terhubung ke Saluran "${name}" (${resolvedJid})`);
  return resolvedJid;
}

async function prepareImagePayload(imageUrl) {
  if (!imageUrl) return null;
  let rawBuffer = null;

  const dataUrl = parseDataUrl(imageUrl);
  if (dataUrl) {
    rawBuffer = dataUrl.buffer;
  } else if (/^https?:\/\//i.test(imageUrl)) {
    const res = await fetch(imageUrl, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} saat mengunduh foto`);
    }
    rawBuffer = Buffer.from(await res.arrayBuffer());
  } else {
    throw new Error('URL foto tidak didukung');
  }

  const imageBuffer = await sharp(rawBuffer)
    .rotate()
    .resize(1280, 1280, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();

  const thumbBuffer = await sharp(rawBuffer)
    .rotate()
    .resize(100, 100, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 55 })
    .toBuffer();

  return {
    imageBuffer,
    jpegThumbnail: thumbBuffer.toString('base64')
  };
}

async function sendMenfessToChannel(activeSock, targetJid, item) {
  const caption = formatMenfessForWa(item, SITE_URL);

  if (item.image_url) {
    try {
      const media = await prepareImagePayload(item.image_url);
      if (media) {
        await activeSock.sendMessage(targetJid, {
          image: media.imageBuffer,
          caption,
          jpegThumbnail: media.jpegThumbnail
        });
        return;
      }
    } catch (err) {
      log('MEDIA', `Foto ${item.id} gagal diproses (${err.message}), fallback ke teks.`);
    }

    const fallbackText = /^https?:\/\//i.test(item.image_url)
      ? `${caption}\n\nFoto: ${item.image_url}`
      : caption;
    await activeSock.sendMessage(targetJid, { text: fallbackText });
    return;
  }

  await activeSock.sendMessage(targetJid, { text: caption });
}

async function sendReplyToChannel(activeSock, targetJid, reply) {
  if (!supabase || !reply?.menfess_id) return false;
  const { data: parent, error } = await supabase
    .from('menfess')
    .select('id, category, body, status')
    .eq('id', reply.menfess_id)
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal memuat menfess induk ${reply.menfess_id}: ${error.message}`);
  }
  if (!parent || parent.status !== 'approved') {
    log('SKIP', `Balasan ${reply.id} dilewati karena menfess induk ${reply.menfess_id} tidak tayang / terhapus.`);
    return false;
  }

  const text = formatMenfessReplyForWa(reply, parent, SITE_URL);
  await activeSock.sendMessage(targetJid, { text });
  return true;
}

function enqueueMenfess(item) {
  if (!item?.id || item.status !== 'approved') return;
  const key = item.id;
  if (postedIds.has(key) || queuedIds.has(key)) return;
  if ((failedAttempts.get(key) || 0) >= MAX_SEND_ATTEMPTS) return;

  queuedIds.add(key);
  queue.push({ kind: 'menfess', key, data: item });
  log('QUEUE', `Menfess masuk antrean: ${item.id} (${item.category}) · total antrean: ${queue.length}`);
  void drainQueue();
}

function enqueueReply(reply) {
  if (!reply?.id || !reply?.menfess_id) return;
  const key = `reply:${reply.id}`;
  if (postedIds.has(key) || queuedIds.has(key)) return;
  if ((failedAttempts.get(key) || 0) >= MAX_SEND_ATTEMPTS) return;

  queuedIds.add(key);
  queue.push({ kind: 'reply', key, data: reply });
  log('QUEUE', `Balasan masuk antrean: ${reply.id} → ${reply.menfess_id} · total antrean: ${queue.length}`);
  void drainQueue();
}

async function drainQueue() {
  if (isDraining || !isConnected || !sock || !channelJid) return;
  isDraining = true;

  try {
    while (queue.length > 0 && isConnected && sock && !isShuttingDown) {
      const job = queue.shift();
      const key = job.key;
      queuedIds.delete(key);

      if (postedIds.has(key)) continue;

      const jitter = SEND_JITTER_MS > 0 ? Math.floor(Math.random() * SEND_JITTER_MS) : 0;
      const waitMs = Math.max(0, lastSentAt + SEND_DELAY_MS + jitter - Date.now());
      if (lastSentAt > 0 && waitMs > 0) {
        log('ANTI-SPAM', `Menunggu ${(waitMs / 1000).toFixed(1)}s sebelum kirim ${key}...`);
        await sleep(waitMs);
      }

      if (!isConnected || !sock || isShuttingDown) {
        queuedIds.add(key);
        queue.unshift(job);
        break;
      }

      if (!(await isAutoPostEnabled())) {
        log('PAUSED', `Auto-post sedang dijeda dari Admin Panel; menahan ${key} di antrean.`);
        queuedIds.add(key);
        queue.unshift(job);
        await sleep(15000);
        continue;
      }

      try {
        if (job.kind === 'reply') {
          const sent = await sendReplyToChannel(sock, channelJid, job.data);
          markPosted(key);
          if (sent) {
            lastSentAt = Date.now();
            log('SENT', `Berhasil post balasan ${job.data.id} (menfess ${job.data.menfess_id}) ke Saluran WA.`);
          }
        } else {
          await sendMenfessToChannel(sock, channelJid, job.data);
          lastSentAt = Date.now();
          markPosted(key);
          log('SENT', `Berhasil post ${job.data.id} ke Saluran WA.`);
        }
      } catch (err) {
        const attempts = (failedAttempts.get(key) || 0) + 1;
        failedAttempts.set(key, attempts);
        log('ERROR', `Gagal post ${key} (percobaan ${attempts}/${MAX_SEND_ATTEMPTS}): ${err.message}`);
        if (attempts < MAX_SEND_ATTEMPTS) {
          await sleep(5000);
          queuedIds.add(key);
          queue.push(job);
        } else {
          log('SKIP', `Item ${key} dilewati setelah ${MAX_SEND_ATTEMPTS} kali gagal.`);
        }
      }
    }
  } finally {
    isDraining = false;
  }
}

async function syncBacklogOnStart() {
  if (backlogSynced || !supabase) return;
  backlogSynced = true;

  const [fessRes, replyRes] = await Promise.all([
    supabase
      .from('menfess')
      .select('id, category, trigger_tag, body, image_url, status, created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('menfess_replies')
      .select('id, menfess_id, body, created_at')
      .order('created_at', { ascending: false })
      .limit(100)
  ]);

  if (fessRes.error) {
    log('SUPABASE', `Gagal membaca menfess awal: ${fessRes.error.message}`);
  }
  if (replyRes.error) {
    log('SUPABASE', `Gagal membaca balasan awal: ${replyRes.error.message}`);
  }

  const fessRows = fessRes.data || [];
  const replyRows = replyRes.data || [];

  if (!POST_BACKLOG_ON_START) {
    let added = 0;
    for (const row of fessRows) {
      if (!postedIds.has(row.id)) {
        addPostedId(postedIds, row.id, MAX_POSTED_CACHE);
        added += 1;
      }
    }
    for (const rep of replyRows) {
      const key = `reply:${rep.id}`;
      if (!postedIds.has(key)) {
        addPostedId(postedIds, key, MAX_POSTED_CACHE);
        added += 1;
      }
    }
    if (added > 0) savePostedIds();
    log('INIT', `POST_BACKLOG_ON_START=false → ${added} menfess/balasan lama ditandai sudah lewat (tidak di-spam).`);
    return;
  }

  for (const row of [...fessRows].reverse()) {
    enqueueMenfess(row);
  }
  for (const rep of [...replyRows].reverse()) {
    enqueueReply(rep);
  }
}

async function pollRecentMenfess() {
  if (!supabase || isShuttingDown || !isConnected) return;
  const [fessRes, replyRes] = await Promise.all([
    supabase
      .from('menfess')
      .select('id, category, trigger_tag, body, image_url, status, created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(25),
    supabase
      .from('menfess_replies')
      .select('id, menfess_id, body, created_at')
      .order('created_at', { ascending: false })
      .limit(25)
  ]);

  if (fessRes.error) {
    log('POLL', `Gagal polling menfess Supabase: ${fessRes.error.message}`);
  } else {
    for (const row of [...(fessRes.data || [])].reverse()) {
      enqueueMenfess(row);
    }
  }

  if (replyRes.error) {
    log('POLL', `Gagal polling balasan Supabase: ${replyRes.error.message}`);
  } else {
    for (const rep of [...(replyRes.data || [])].reverse()) {
      enqueueReply(rep);
    }
  }
}

async function notifyOnlineDriversByWa(activeSock, order) {
  if (!NOTIFY_DRIVERS_ON_ORDER || !canWriteHeartbeat || !supabase || !activeSock) return;
  if (!order?.id || order.status !== 'open') return;
  const key = `order_alert:${order.id}`;
  if (postedIds.has(key)) return;

  try {
    const { data: drivers, error } = await supabase
      .from('profiles')
      .select('id, full_name, phone, is_online, driver_status')
      .eq('driver_status', 'approved')
      .eq('is_online', true)
      .limit(30);
    if (error || !drivers?.length) return;

    const text = formatDriverOrderAlertForWa(order, SITE_URL);

    let sentCount = 0;
    for (const d of drivers) {
      if (d.id === order.customer_id) continue;
      // Berhenti langsung jika order sudah diambil driver lain atau dibatalkan
      const { data: freshOrder } = await supabase
        .from('orders')
        .select('id, status, driver_id')
        .eq('id', order.id)
        .maybeSingle();
      if (!freshOrder || freshOrder.status !== 'open' || freshOrder.driver_id) {
        log('ORDER-WA', `Berhenti kirim notif order ${order.id} — sudah diambil/ditutup.`);
        break;
      }
      let digits = String(d.phone || '').replace(/\D/g, '');
      if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
      if (digits.length < 10) continue;
      try {
        await activeSock.sendMessage(`${digits}@s.whatsapp.net`, { text });
        sentCount += 1;
        await sleep(2500);
      } catch (err) {
        log('ORDER-WA', `Gagal kirim notif ke ${digits}: ${err.message}`);
      }
    }
    markPosted(key);
    if (sentCount > 0) log('ORDER-WA', `Notif order ${order.id} terkirim ke ${sentCount} driver online.`);
  } catch (err) {
    log('ORDER-WA', `Gagal notif driver untuk ${order.id}: ${err.message}`);
  }
}

function startSupabaseWatchers() {
  if (!supabase || realtimeChannel) return;

  realtimeChannel = supabase
    .channel('nesstip-wa-bot-menfess')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'menfess' },
      (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          enqueueMenfess(payload.new);
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'menfess_replies' },
      (payload) => {
        enqueueReply(payload.new);
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'orders' },
      (payload) => {
        void notifyOnlineDriversByWa(sock, payload.new);
      }
    )
    .subscribe((status) => {
      log('REALTIME', `Status subscription Supabase: ${status}`);
    });

  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    void pollRecentMenfess();
  }, POLL_INTERVAL_MS);

  if (canWriteHeartbeat) {
    void updateBotHeartbeat('online');
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      void updateBotHeartbeat(isConnected ? 'online' : 'offline');
    }, 60000);
  }
}

function stopSupabaseWatchers() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (realtimeChannel && supabase) {
    void supabase.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }
}

async function runTestPostAndExit(activeSock, targetJid) {
  log('TEST', `Mengirim 1 pesan uji ke ${targetJid}...`);
  await activeSock.sendMessage(targetJid, {
    text: [
      '*[TES KONEKSI BOT NESSTIP]*',
      'Bot WhatsApp auto-post Menfess berhasil terhubung sebagai Admin Saluran.',
      '',
      `Cek halaman menfess: ${SITE_URL}/menfess`
    ].join('\n')
  });
  log('TEST', 'Pesan uji berhasil terkirim! Silakan cek Saluran WhatsApp kamu.');
  await sleep(1500);
  isShuttingDown = true;
  activeSock.end(undefined);
  process.exit(0);
}

function scheduleReconnect(reasonCode) {
  if (isShuttingDown) return;
  if (reconnectTimer) clearTimeout(reconnectTimer);

  reconnectAttempt += 1;
  const delayMs = Math.min(30000, 3000 * 2 ** (reconnectAttempt - 1));
  log('WA', `Koneksi terputus (kode: ${reasonCode ?? 'unknown'}). Reconnect dalam ${(delayMs / 1000).toFixed(0)}s...`);
  reconnectTimer = setTimeout(() => {
    void startBot();
  }, delayMs);
}

async function startBot() {
  if (isShuttingDown) return;

  fs.mkdirSync(AUTH_DIR, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version, isLatest } = await fetchLatestBaileysVersion();
  log('WA', `Memulai Baileys v${version.join('.')} (latest: ${isLatest})...`);

  const activeSock = makeWASocket({
    version,
    logger,
    auth: state,
    browser: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: false,
    syncFullHistory: false
  });
  sock = activeSock;

  activeSock.ev.on('creds.update', saveCreds);

  activeSock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      log('QR', 'Scan QR di bawah dengan nomor WA KHUSUS BOT (Perangkat tertaut → Tautkan perangkat):');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      isConnected = true;
      reconnectAttempt = 0;
      log('WA', `Login WhatsApp berhasil sebagai ${activeSock.user?.id || 'bot'}`);

      try {
        channelJid = await resolveChannelJid(activeSock);
      } catch (err) {
        log('CHANNEL', err.message);
        if (IS_TEST_MODE) {
          isShuttingDown = true;
          activeSock.end(undefined);
          process.exit(1);
        }
        return;
      }

      if (IS_TEST_MODE) {
        try {
          await runTestPostAndExit(activeSock, channelJid);
        } catch (err) {
          log('TEST', `Gagal kirim pesan uji: ${err.message}. Pastikan nomor bot adalah ADMIN Saluran WA.`);
          isShuttingDown = true;
          activeSock.end(undefined);
          process.exit(1);
        }
        return;
      }

      await syncBacklogOnStart();
      startSupabaseWatchers();
      void drainQueue();
    }

    if (connection === 'close') {
      isConnected = false;
      const statusCode = lastDisconnect?.error?.output?.statusCode;

      if (statusCode === DisconnectReason.loggedOut) {
        log('WA', 'Sesi WA keluar / logout. Hapus folder bot-wa/auth_info lalu jalankan ulang dengan NOMOR KHUSUS BOT (jangan digabung RelayHub).');
        void updateBotHeartbeat('offline');
        stopSupabaseWatchers();
        process.exit(1);
      }

      if (statusCode === DisconnectReason.connectionReplaced) {
        log('WA', 'Koneksi digantikan perangkat/bot lain (mis. RelayHub di nomor yang sama). Bot berhenti agar tidak saling logout. Gunakan nomor WA terpisah.');
        void updateBotHeartbeat('offline');
        stopSupabaseWatchers();
        process.exit(1);
      }

      scheduleReconnect(statusCode);
    }
  });
}

function handleShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  log('SYSTEM', `Menerima ${signal}, mematikan bot dengan aman...`);
  if (reconnectTimer) clearTimeout(reconnectTimer);
  void updateBotHeartbeat('offline');
  stopSupabaseWatchers();
  if (sock) {
    try {
      sock.end(undefined);
    } catch {
      // ignore close errors
    }
  }
  process.exit(0);
}

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

void startBot();
