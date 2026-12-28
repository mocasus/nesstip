import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SUPA_DIR = path.join(ROOT, 'supabase');
const SRC_DIR = path.join(ROOT, 'src');

const issues = [];

function parseVersion(name) {
  const m = name.match(/migrate_v(\d+)/i);
  return m ? Number(m[1]) : 0;
}

// 1. Check v38 exists
const v38 = path.join(SUPA_DIR, 'migrate_v38_emergency_security_lockdown.sql');
if (!fs.existsSync(v38)) {
  issues.push('Missing supabase/migrate_v38_emergency_security_lockdown.sql');
}

// 2. Scan migrations > v38 for open Storage or Menfess bypasses
for (const file of fs.readdirSync(SUPA_DIR).filter((f) => f.endsWith('.sql') && parseVersion(f) > 38)) {
  const raw = fs.readFileSync(path.join(SUPA_DIR, file), 'utf8').replace(/--[^\n]*/g, '');
  if (/create\s+policy[\s\S]*?on\s+storage\.objects[\s\S]*?for\s+insert[\s\S]*?;/i.test(raw)) {
    const blocks = raw.match(/create\s+policy[\s\S]*?on\s+storage\.objects[\s\S]*?for\s+insert[\s\S]*?;/gi) || [];
    for (const b of blocks) {
      if (!/auth\.uid\(\)/i.test(b)) issues.push(`${file}: storage INSERT policy missing auth.uid()`);
    }
  }
  const selBlocks = raw.match(/create\s+policy[\s\S]*?on\s+storage\.objects[\s\S]*?for\s+select[\s\S]*?;/gi) || [];
  for (const b of selBlocks) {
    if (!/bucket_id\s*=\s*'avatars'/i.test(b) && !/(auth\.uid\(\)|is_admin\(\))/i.test(b)) {
      issues.push(`${file}: public listing SELECT policy on storage.objects`);
    }
  }
  const mfBlocks = raw.match(/create\s+policy[\s\S]*?on\s+public\.menfess\b[\s\S]*?for\s+insert[\s\S]*?;/gi) || [];
  for (const b of mfBlocks) {
    if (!/auth\.uid\(\)/i.test(b)) issues.push(`${file}: anonymous menfess INSERT policy`);
    if (/status\s+in\s*\(\s*'approved'/i.test(b)) issues.push(`${file}: menfess INSERT allows client 'approved' status`);
  }
}

// 3. Scan src/ for forbidden server-only env names
function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (/\.(js|jsx|ts|tsx|mjs)$/.test(e.name)) out.push(full);
  }
  return out;
}

const forbiddenRe = /VITE_(?:SUPABASE_SERVICE_ROLE_KEY|BREVO_API_KEY|RESEND_API_KEY|ONESIGNAL_API_KEY|CRON_SECRET|UPSTASH_REDIS_REST_TOKEN|AXIOM_TOKEN)|SUPABASE_SERVICE_ROLE_KEY/;
for (const file of walk(SRC_DIR)) {
  const text = fs.readFileSync(file, 'utf8');
  if (forbiddenRe.test(text)) {
    issues.push(`${path.relative(ROOT, file)}: references forbidden server secret env var`);
  }
}

if (issues.length) {
  console.error('SECURITY_AUDIT_FAILED:');
  for (const msg of issues) console.error(' -', msg);
  process.exit(1);
}

console.log('SECURITY_AUDIT_OK: RLS/Storage policies and client secret boundaries look clean.');
