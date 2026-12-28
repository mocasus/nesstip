/**
 * Automated weekly Supabase backup script -> Cloudflare R2 (S3-compatible, gratis 10 GB).
 * Exports core public tables + metadata JSON (never stores credentials in repo).
 *
 * Required env vars (GitHub Actions Secrets):
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   R2_ACCOUNT_ID
 *   R2_ACCESS_KEY_ID
 *   R2_SECRET_ACCESS_KEY
 *   R2_BUCKET
 */
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const TABLES = [
  'profiles',
  'zones',
  'orders',
  'order_messages',
  'open_pos',
  'open_po_orders',
  'arisan_groups',
  'arisan_members',
  'arisan_payments',
  'app_settings',
  'patch_notes',
  'notifications'
];

function hmac(key, msg) {
  return crypto.createHmac('sha256', key).update(msg, 'utf8').digest();
}

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function fetchTable(supabaseUrl, serviceKey, table) {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; offset < 20000; offset += pageSize) {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/${encodeURIComponent(table)}?select=*&limit=${pageSize}&offset=${offset}`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      }
    );
    if (res.status === 404) return { table, skipped: true, rows: [] };
    if (!res.ok) throw new Error(`Backup ${table} HTTP ${res.status}`);
    const chunk = await res.json();
    if (!Array.isArray(chunk) || chunk.length === 0) break;
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
  }
  return { table, skipped: false, rows };
}

async function putObjectR2({ accountId, accessKeyId, secretAccessKey, bucket, key, bodyBuf }) {
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const endpoint = `https://${host}/${bucket}/${key}`;
  const region = 'auto';
  const service = 's3';
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(bodyBuf);

  const canonicalHeaders =
    `content-type:application/gzip\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = ['PUT', `/${bucket}/${key}`, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(Buffer.from(canonicalRequest))].join('\n');

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(endpoint, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/gzip',
      Host: host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization
    },
    body: bodyBuf
  });
  if (!res.ok) {
    throw new Error(`R2 upload failed HTTP ${res.status}: ${await res.text().catch(() => '')}`);
  }
}

async function main() {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucket = (process.env.R2_BUCKET || '').trim();

  if (!supabaseUrl || !serviceKey || !accountId || !accessKeyId || !secretAccessKey || !bucket) {
    console.error('Missing required env vars for Supabase/R2 backup.');
    process.exit(1);
  }

  const snapshot = {
    created_at: new Date().toISOString(),
    tables: {}
  };

  for (const table of TABLES) {
    const res = await fetchTable(supabaseUrl, serviceKey, table);
    if (!res.skipped) {
      snapshot.tables[table] = res.rows;
      console.log(`Backed up ${table}: ${res.rows.length} rows`);
    }
  }

  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(snapshot), 'utf8'));
  const dateTag = new Date().toISOString().slice(0, 10);
  const key = `backups/nesstip-${dateTag}.json.gz`;

  await putObjectR2({ accountId, accessKeyId, secretAccessKey, bucket, key, bodyBuf: gz });
  console.log(`Uploaded ${key} (${gz.length} bytes) to Cloudflare R2 bucket ${bucket}`);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
