import jsQR from 'jsqr';
import qrcode from 'qrcode-generator';

/**
 * CRC16-CCITT (FALSE) required by EMVCo / ASPI QRIS Tag 63.
 * Polynomial: 0x1021, Initial value: 0xFFFF.
 */
export function computeCrc16(payload) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Parse top-level EMVCo TLV tags from a QRIS string.
 */
function parseTlv(raw) {
  const tags = [];
  let i = 0;
  while (i + 4 <= raw.length) {
    const id = raw.slice(i, i + 2);
    const len = parseInt(raw.slice(i + 2, i + 4), 10);
    if (!Number.isFinite(len) || len < 0 || i + 4 + len > raw.length) break;
    const value = raw.slice(i + 4, i + 4 + len);
    tags.push({ id, value });
    i += 4 + len;
  }
  return tags;
}

function serializeTag(id, value) {
  const str = String(value);
  return `${id}${String(str.length).padStart(2, '0')}${str}`;
}

export function validateQrisPayload(raw) {
  const s = String(raw || '').trim();
  if (!s) {
    return {
      ok: false,
      reason: 'Kode QRIS kosong. Upload foto QRIS statis asli (DANA/GoPay/OVO/ShopeePay/m-Banking).',
      isStatic: false,
      isDynamic: false,
      merchantName: '',
      merchantCity: '',
      crcValid: false
    };
  }
  if (!s.startsWith('000201')) {
    return {
      ok: false,
      reason: 'Format bukan QRIS Indonesia resmi (harus diawali 000201 standar EMVCo).',
      isStatic: false,
      isDynamic: false,
      merchantName: '',
      merchantCity: '',
      crcValid: false
    };
  }
  if (s.length < 40) {
    return {
      ok: false,
      reason: 'Kode QRIS terlalu pendek atau terpotong.',
      isStatic: false,
      isDynamic: false,
      merchantName: '',
      merchantCity: '',
      crcValid: false
    };
  }

  // Strict full TLV parse — reject truncated or corrupt trailing bytes
  const tags = [];
  let i = 0;
  while (i < s.length) {
    if (i + 4 > s.length) {
      return {
        ok: false,
        reason: 'Struktur data QRIS tidak lengkap atau terpotong.',
        isStatic: false,
        isDynamic: false,
        merchantName: '',
        merchantCity: '',
        crcValid: false
      };
    }
    const id = s.slice(i, i + 2);
    const lenStr = s.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(lenStr)) {
      return {
        ok: false,
        reason: 'Panjang tag EMVCo QRIS tidak valid.',
        isStatic: false,
        isDynamic: false,
        merchantName: '',
        merchantCity: '',
        crcValid: false
      };
    }
    const len = parseInt(lenStr, 10);
    if (i + 4 + len > s.length) {
      return {
        ok: false,
        reason: 'Isi tag QRIS terpotong sebelum akhir string.',
        isStatic: false,
        isDynamic: false,
        merchantName: '',
        merchantCity: '',
        crcValid: false
      };
    }
    tags.push({ id, value: s.slice(i + 4, i + 4 + len) });
    i += 4 + len;
  }

  const lastTag = tags[tags.length - 1];
  if (!lastTag || lastTag.id !== '63' || lastTag.value.length !== 4) {
    return {
      ok: false,
      reason: 'Checksum CRC16 (Tag 63) tidak ditemukan di akhir QRIS.',
      isStatic: false,
      isDynamic: false,
      merchantName: '',
      merchantCity: '',
      crcValid: false
    };
  }

  const expectedCrc = computeCrc16(s.slice(0, -4));
  const actualCrc = lastTag.value.toUpperCase();
  if (expectedCrc !== actualCrc) {
    return {
      ok: false,
      reason: 'Checksum CRC16 QRIS tidak valid (kode terpotong atau diubah manual).',
      isStatic: false,
      isDynamic: false,
      merchantName: '',
      merchantCity: '',
      crcValid: false
    };
  }

  const getTag = (id) => tags.find((t) => t.id === id)?.value || '';
  const poi = getTag('01');
  const currency = getTag('53');
  const country = getTag('58');
  const merchantName = getTag('59').trim();
  const merchantCity = getTag('60').trim();
  const hasMerchantAccount = tags.some((t) => {
    const num = parseInt(t.id, 10);
    return Number.isFinite(num) && num >= 26 && num <= 51 && t.value.length > 0;
  });

  if (currency !== '360') {
    return {
      ok: false,
      reason: 'Mata uang QRIS bukan Rupiah (Tag 53 harus 360).',
      isStatic: poi === '11',
      isDynamic: poi === '12',
      merchantName,
      merchantCity,
      crcValid: true
    };
  }
  if (country !== 'ID') {
    return {
      ok: false,
      reason: 'Kode negara QRIS bukan Indonesia (Tag 58 harus ID).',
      isStatic: poi === '11',
      isDynamic: poi === '12',
      merchantName,
      merchantCity,
      crcValid: true
    };
  }
  if (!hasMerchantAccount) {
    return {
      ok: false,
      reason: 'Data merchant/bank QRIS (Tag 26–51) tidak ditemukan.',
      isStatic: poi === '11',
      isDynamic: poi === '12',
      merchantName,
      merchantCity,
      crcValid: true
    };
  }
  if (!merchantName) {
    return {
      ok: false,
      reason: 'Nama merchant QRIS (Tag 59) kosong.',
      isStatic: poi === '11',
      isDynamic: poi === '12',
      merchantName: '',
      merchantCity,
      crcValid: true
    };
  }

  return {
    ok: true,
    reason: '',
    isStatic: poi === '11' || !poi,
    isDynamic: poi === '12',
    merchantName,
    merchantCity,
    crcValid: true
  };
}

export function isValidQrisPayload(raw) {
  return validateQrisPayload(raw).ok;
}

/**
 * Convert a Static QRIS EMVCo string into a Dynamic QRIS string locked to exact amount (IDR).
 * - Changes Point of Initiation Method (Tag 01) from "11" (static) to "12" (dynamic)
 * - Replaces or injects Transaction Amount (Tag 54) with integer rupiah nominal
 * - Recomputes CRC16 (Tag 63)
 */
export function buildDynamicQris(staticPayload, amountIdr) {
  const clean = String(staticPayload || '').trim();
  if (!isValidQrisPayload(clean)) {
    throw new Error('Payload QRIS statis tidak valid (bukan format QRIS Indonesia EMVCo).');
  }

  const amount = Math.max(0, Math.round(Number(amountIdr) || 0));
  if (amount <= 0) return clean;

  // Strip existing CRC trailer ("6304XXXX") safely from the end of the payload
  const tailIdx = clean.lastIndexOf('6304');
  const body = tailIdx >= 0 && clean.length - tailIdx === 8 ? clean.slice(0, tailIdx) : clean;
  const tags = parseTlv(body);
  if (!tags.length) {
    throw new Error('Gagal membaca struktur TLV QRIS.');
  }

  const out = [];
  const hasExistingAmount = tags.some((t) => t.id === '54');
  let amountWritten = false;
  let merchantName = '';

  for (const tag of tags) {
    if (tag.id === '63') continue;
    if (tag.id === '59') merchantName = tag.value;

    if (tag.id === '01') {
      out.push(serializeTag('01', '12'));
      continue;
    }

    if (tag.id === '54') {
      if (!amountWritten) {
        out.push(serializeTag('54', String(amount)));
        amountWritten = true;
      }
      continue;
    }

    // Place Tag 54 cleanly right after Tag 53 (Currency 360) only if no Tag 54 exists yet
    out.push(serializeTag(tag.id, tag.value));
    if (tag.id === '53' && !hasExistingAmount && !amountWritten) {
      out.push(serializeTag('54', String(amount)));
      amountWritten = true;
    }
  }

  if (!amountWritten) {
    out.push(serializeTag('54', String(amount)));
  }

  const payloadWithoutCrc = `${out.join('')}6304`;
  const crc = computeCrc16(payloadWithoutCrc);
  return {
    payload: `${payloadWithoutCrc}${crc}`,
    merchantName: merchantName || 'Merchant QRIS'
  };
}

/**
 * Render any QR string into a sharp PNG data URL using qrcode-generator.
 */
export function renderQrDataUrl(text, cellSize = 6, margin = 4) {
  const qr = qrcode(0, 'M');
  qr.addData(String(text));
  qr.make();
  return qr.createDataURL(cellSize, margin);
}

function tryDecodeCanvas(canvas, binarizeThreshold = null) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const imageData = ctx.getImageData(0, 0, w, h);

  if (binarizeThreshold !== null) {
    const data = new Uint8ClampedArray(imageData.data);
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const v = lum >= binarizeThreshold ? 255 : 0;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    const decoded = jsQR(data, w, h, { inversionAttempts: 'attemptBoth' });
    return decoded?.data ? decoded.data.trim() : '';
  }

  const decoded = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
  return decoded?.data ? decoded.data.trim() : '';
}

function drawScaled(img, maxSide, crop = null) {
  const sx = crop ? Math.max(0, Math.round(img.width * crop.x)) : 0;
  const sy = crop ? Math.max(0, Math.round(img.height * crop.y)) : 0;
  const sw = crop ? Math.max(1, Math.round(img.width * crop.w)) : img.width;
  const sh = crop ? Math.max(1, Math.round(img.height * crop.h)) : img.height;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  return canvas;
}

/**
 * Multi-pass QRIS image decoder + strict EMVCo/CRC16 validation.
 * Auto-rejects blurry photos, non-QR images, non-QRIS links, and corrupt payloads.
 */
export function decodeAndValidateQrisFile(file) {
  return new Promise((resolve) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      resolve({
        ok: false,
        payload: '',
        validation: null,
        reason: 'File harus berupa gambar (PNG/JPG/WebP) screenshot QRIS asli.'
      });
      return;
    }

    const reader = new FileReader();
    reader.onerror = () =>
      resolve({
        ok: false,
        payload: '',
        validation: null,
        reason: 'Gagal membaca file gambar QRIS.'
      });
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        resolve({
          ok: false,
          payload: '',
          validation: null,
          reason: 'Format gambar QRIS tidak didukung.'
        });
      img.onload = () => {
        const passes = [
          { maxSide: 1200, crop: null, binarize: null },
          { maxSide: 1800, crop: null, binarize: null },
          // Common phone screenshot region where DANA/GoPay/ShopeePay/m-Banking place QRIS
          { maxSide: 1200, crop: { x: 0.08, y: 0.16, w: 0.84, h: 0.68 }, binarize: null },
          { maxSide: 1200, crop: { x: 0.05, y: 0.22, w: 0.9, h: 0.56 }, binarize: null },
          { maxSide: 1200, crop: null, binarize: 155 },
          { maxSide: 1200, crop: null, binarize: 185 },
          { maxSide: 1200, crop: { x: 0.08, y: 0.16, w: 0.84, h: 0.68 }, binarize: 165 }
        ];

        let rawDecoded = '';
        for (const p of passes) {
          const canvas = drawScaled(img, p.maxSide, p.crop);
          const hit = tryDecodeCanvas(canvas, p.binarize);
          if (hit) {
            rawDecoded = hit;
            break;
          }
        }

        if (!rawDecoded) {
          resolve({
            ok: false,
            payload: '',
            validation: null,
            reason:
              'QR code tidak terbaca dari foto. Pastikan upload screenshot QRIS asli yang jelas, terang, lurus, dan tidak terpotong (bukan foto layar buram).'
          });
          return;
        }

        const validation = validateQrisPayload(rawDecoded);
        if (!validation.ok) {
          resolve({
            ok: false,
            payload: '',
            validation,
            reason: `QR terbaca, tetapi ditolak: ${validation.reason}`
          });
          return;
        }

        resolve({
          ok: true,
          payload: rawDecoded,
          validation,
          reason: ''
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Decode a QRIS EMVCo string straight from an uploaded image file in the browser via jsQR.
 */
export async function decodeQrisFromImageFile(file) {
  const res = await decodeAndValidateQrisFile(file);
  return res.ok ? res.payload : '';
}

export function getEnvDefaultQrisPayload() {
  return (import.meta.env.VITE_DEFAULT_QRIS_PAYLOAD || '').trim();
}
