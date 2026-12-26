/**
 * Client-side Indonesian receipt total detector for Jastip.
 * Uses dynamic import('tesseract.js') so normal page loads stay lightweight.
 */

const IGNORE_LINE_RE = /\b(tunai|cash|kembali|change|kembalian|bayar\s+tunai|dibayar|debit|credit|kartu|qris|saldo|voucher|hemat|diskon|discount|disc|ppn|tax|pajak|pb1|telp|hp|wa|npwp|struk|no\.|nota|invoice|order\s*id|tanggal|tgl|jam|kasir|meja|table|queue|antrian)\b/i;

const PRIORITY_TOTAL_RE = [
  { weight: 100, re: /\b(grand\s*total|total\s*bayar|total\s*belanja|total\s*tagihan|total\s*harga|jumlah\s*bayar|total\s*akhir)\b/i },
  { weight: 80, re: /\b(harga\s*jual|total\s*pembelian|total\s*pesanan|tagihan)\b/i },
  { weight: 65, re: /(?:^|\s)total(?:\s*[:=]|$|\s+rp|\s+\d)/i },
  { weight: 45, re: /\b(sub\s*total|subtotal|jumlah)\b/i }
];

export function parseIndonesianAmount(raw) {
  let s = String(raw || '').trim();
  if (!s) return 0;
  // Remove currency prefixes and trailing dashes like ",-"
  s = s.replace(/rp\.?/gi, '').replace(/,-.*$/, '').replace(/\s+/g, '');
  // Drop decimal cents like ",00" or ".00" at the end
  s = s.replace(/[.,]00$/, '');
  // Keep digits only
  const digits = s.replace(/\D/g, '');
  if (!digits) return 0;
  const val = parseInt(digits, 10);
  if (!Number.isFinite(val)) return 0;
  // Reasonable campus Jastip receipt range: Rp 500 .. Rp 2.000.000
  if (val < 500 || val > 2_000_000) return 0;
  // Round odd OCR decimals only if exact Rp 50 / 100? Keep exact integer!
  return val;
}

export function extractAmountsFromLine(line) {
  const matches = [];
  // Matches: "Rp 45.000", "45.000", "45,000", "45.000,00", "45000"
  const re = /(?:rp\.?\s*)?\b\d{1,3}(?:[.,]\d{3})+(?:[.,]00)?\b|(?:rp\.?\s*)\d{3,7}\b|\b\d{4,7}\b/gi;
  let m;
  while ((m = re.exec(line)) !== null) {
    // Skip dates/times like 26/12/2026 or 13:45
    const before = line.slice(Math.max(0, m.index - 1), m.index);
    const after = line.slice(re.lastIndex, re.lastIndex + 1);
    if (before === '/' || after === '/' || before === ':' || after === ':') continue;
    const val = parseIndonesianAmount(m[0]);
    if (val > 0) matches.push(val);
  }
  return matches;
}

export function parseReceiptTotal(ocrText) {
  const lines = String(ocrText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);

  const scored = [];
  const fallbackAmounts = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const isIgnored = IGNORE_LINE_RE.test(line);

    // Check explicit total keywords even if line mentions "tunai" only when NOT payment change
    let bestWeight = 0;
    for (const rule of PRIORITY_TOTAL_RE) {
      if (rule.re.test(line)) {
        bestWeight = rule.weight;
        break;
      }
    }

    // Avoid counting "TOTAL BAYAR TUNAI" or "KEMBALI" as receipt subtotal
    if (/\b(kembali|kembalian|change|tunai|cash|debit)\b/i.test(line) && !/\bgrand\s*total\b/i.test(line)) {
      continue;
    }

    let amounts = extractAmountsFromLine(line);
    // Sometimes OCR splits "TOTAL" and "45.000" across consecutive lines
    if (bestWeight > 0 && amounts.length === 0 && i + 1 < lines.length) {
      amounts = extractAmountsFromLine(lines[i + 1]);
    }

    if (amounts.length === 0) continue;

    if (bestWeight > 0) {
      // Take the rightmost/largest plausible amount on a TOTAL line
      const chosen = amounts[amounts.length - 1];
      scored.push({
        amount: chosen,
        weight: bestWeight,
        line,
        confidence: bestWeight >= 80 ? 'high' : 'medium'
      });
    } else if (!isIgnored) {
      for (const val of amounts) {
        if (val >= 1000 && val <= 1_000_000) fallbackAmounts.push({ amount: val, line });
      }
    }
  }

  scored.sort((a, b) => b.weight - a.weight || b.amount - a.amount);

  const uniqueCandidates = [];
  const seen = new Set();
  for (const item of scored) {
    if (seen.has(item.amount)) continue;
    seen.add(item.amount);
    uniqueCandidates.push(item.amount);
    if (uniqueCandidates.length >= 4) break;
  }

  if (scored.length > 0) {
    return {
      amount: scored[0].amount,
      confidence: scored[0].confidence,
      rawLine: scored[0].line,
      candidates: uniqueCandidates
    };
  }

  // Fallback: largest non-ignored amount near the bottom of the receipt
  if (fallbackAmounts.length > 0) {
    fallbackAmounts.sort((a, b) => b.amount - a.amount);
    const unique = [...new Set(fallbackAmounts.map((x) => x.amount))].slice(0, 4);
    return {
      amount: fallbackAmounts[0].amount,
      confidence: 'low',
      rawLine: fallbackAmounts[0].line,
      candidates: unique
    };
  }

  return { amount: 0, confidence: 'none', rawLine: '', candidates: [] };
}

async function preprocessReceiptImage(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(file);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(file);
      img.onload = () => {
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Light grayscale + contrast boost improves thermal receipt OCR accuracy
        try {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            const boosted = Math.max(0, Math.min(255, (gray - 128) * 1.45 + 128));
            d[i] = boosted;
            d[i + 1] = boosted;
            d[i + 2] = boosted;
          }
          ctx.putImageData(imgData, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(file);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function scanReceiptTotalFromFile(file, onProgress) {
  try {
    const processed = await preprocessReceiptImage(file);
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      logger: (m) => {
        if (m?.status === 'recognizing text' && typeof onProgress === 'function') {
          onProgress(Math.round((m.progress || 0) * 100));
        }
      }
    });
    try {
      const { data } = await worker.recognize(processed);
      return parseReceiptTotal(data?.text || '');
    } finally {
      await worker.terminate().catch(() => {});
    }
  } catch (err) {
    console.warn('Receipt OCR unavailable:', err?.message || err);
    return { amount: 0, confidence: 'error', rawLine: '', candidates: [] };
  }
}
