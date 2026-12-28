import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const SUPA_DIR = path.join(ROOT, 'supabase');
const SRC_DIR = path.join(ROOT, 'src');

function parseMigrationVersion(filename) {
  const m = filename.match(/migrate_v(\d+)/i);
  return m ? Number(m[1]) : 0;
}

function walkFiles(dir, exts = ['.js', '.jsx', '.ts', '.tsx', '.mjs']) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

describe('Security guardrails (RLS, Storage & secrets)', () => {
  it('enforces v38 emergency lockdown for Menfess & Storage', () => {
    const v38Path = path.join(SUPA_DIR, 'migrate_v38_emergency_security_lockdown.sql');
    expect(fs.existsSync(v38Path)).toBe(true);
    const sql = fs.readFileSync(v38Path, 'utf8');

    expect(sql).toMatch(/drop\s+policy\s+if\s+exists\s+"menfess_insert_anon"/i);
    expect(sql).toMatch(/drop\s+policy\s+if\s+exists\s+"menfess_images_insert"/i);
    expect(sql).toMatch(/drop\s+policy\s+if\s+exists\s+"menfess_images_read"/i);
    expect(sql).toMatch(/drop\s+policy\s+if\s+exists\s+"payment_proofs_read"/i);
    expect(sql).toMatch(/drop\s+policy\s+if\s+exists\s+"jastip_receipts_read"/i);
    expect(sql).toMatch(/file_size_limit/i);
    expect(sql).toMatch(/allowed_mime_types/i);
    expect(sql).toMatch(/revoke\s+execute\s+on\s+function\s+public\.submit_menfess_safe/i);
    expect(sql).toMatch(/status\s*=\s*'pending'/i);
  });

  it('prevents new migrations (> v38) from re-opening anonymous Storage or Menfess bypasses', () => {
    const files = fs.readdirSync(SUPA_DIR).filter((f) => f.endsWith('.sql'));
    const newer = files.filter((f) => parseMigrationVersion(f) > 38);

    for (const file of newer) {
      const raw = fs.readFileSync(path.join(SUPA_DIR, file), 'utf8');
      const noComments = raw.replace(/--[^\n]*/g, '');

      // Block open storage.objects INSERT without auth.uid()
      const storageInserts = noComments.match(/create\s+policy[\s\S]*?on\s+storage\.objects[\s\S]*?for\s+insert[\s\S]*?;/gi) || [];
      for (const stmt of storageInserts) {
        expect(stmt, `${file} has storage INSERT without auth.uid()`).toMatch(/auth\.uid\(\)/i);
      }

      // Block open public listing SELECT on storage.objects (except avatars)
      const storageSelects = noComments.match(/create\s+policy[\s\S]*?on\s+storage\.objects[\s\S]*?for\s+select[\s\S]*?;/gi) || [];
      for (const stmt of storageSelects) {
        const isAvatarOnly = /bucket_id\s*=\s*'avatars'/i.test(stmt);
        if (!isAvatarOnly) {
          expect(stmt, `${file} opens storage.objects SELECT listing publicly`).toMatch(/(auth\.uid\(\)|is_admin\(\))/i);
        }
      }

      // Block anonymous menfess INSERT with status='approved'
      const menfessInserts = noComments.match(/create\s+policy[\s\S]*?on\s+public\.menfess\b[\s\S]*?for\s+insert[\s\S]*?;/gi) || [];
      for (const stmt of menfessInserts) {
        expect(stmt, `${file} allows anonymous menfess INSERT`).toMatch(/auth\.uid\(\)/i);
        expect(stmt, `${file} allows non-admin approved menfess INSERT`).not.toMatch(/status\s+in\s*\(\s*'approved'/i);
      }
    }
  });

  it('keeps frontend source free of server secrets', () => {
    const files = walkFiles(SRC_DIR);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `${path.relative(ROOT, file)} references SUPABASE_SERVICE_ROLE_KEY`).not.toMatch(
        /VITE_SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SERVICE_ROLE_KEY/
      );
      expect(content, `${path.relative(ROOT, file)} leaks BREVO_API_KEY`).not.toMatch(/VITE_BREVO_API_KEY/);
      expect(content, `${path.relative(ROOT, file)} leaks RESEND_API_KEY`).not.toMatch(/VITE_RESEND_API_KEY/);
      expect(content, `${path.relative(ROOT, file)} leaks ONESIGNAL_API_KEY`).not.toMatch(/VITE_ONESIGNAL_API_KEY/);
      expect(content, `${path.relative(ROOT, file)} leaks CRON_SECRET`).not.toMatch(/VITE_CRON_SECRET/);
    }
  });

  it('ensures createMenfess does not hardcode approved status', () => {
    const apiCode = fs.readFileSync(path.join(SRC_DIR, 'lib', 'nesstipApi.js'), 'utf8');
    const fnIdx = apiCode.indexOf('export async function createMenfess');
    expect(fnIdx).toBeGreaterThan(-1);
    const snippet = apiCode.slice(fnIdx, fnIdx + 2400);
    expect(snippet).not.toMatch(/status:\s*'approved'/);
    expect(snippet).toMatch(/status:\s*'pending'/);
  });
});
