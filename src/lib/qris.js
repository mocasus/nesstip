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

export function isValidQrisPayload(raw) {
  const s = String(raw || '').trim();
  return s.startsWith('000201') && s.includes('5303360') && s.includes('5802ID');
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

/**
 * Decode a QRIS EMVCo string straight from an uploaded image file in the browser via jsQR.
 */
export function decodeQrisFromImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar QRIS.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar QRIS tidak didukung.'));
      img.onload = () => {
        const maxSide = 1200;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const decoded = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
        if (decoded?.data && isValidQrisPayload(decoded.data)) {
          resolve(decoded.data.trim());
        } else {
          resolve('');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function getEnvDefaultQrisPayload() {
  return (import.meta.env.VITE_DEFAULT_QRIS_PAYLOAD || '').trim();
}
