import { describe, expect, it } from 'vitest';
import {
  extractGmapsUrl,
  isShortGmapsUrl,
  parseGmapsCoords,
  parseGmapsRoute
} from '../../src/data/unnes.js';
import { isAllowedGoogleMapsUrl, parseCoordsFromUrl, parsePlaceNameFromUrl } from '../../api/resolve-maps.js';

describe('Google Maps link & route auto-detection', () => {
  it('extracts full and short Google Maps URLs even inside mixed text', () => {
    const shortMixed = 'Kos Putri Melati https://maps.app.goo.gl/AbC123XyZ.';
    expect(extractGmapsUrl(shortMixed)).toBe('https://maps.app.goo.gl/AbC123XyZ');
    expect(isShortGmapsUrl(extractGmapsUrl(shortMixed))).toBe(true);

    const full = 'https://www.google.com/maps/place/Mie+Gacoan+Sekaran/@-7.0491,110.3912,17z/data=!3d-7.0495!4d110.3919';
    expect(isShortGmapsUrl(full)).toBe(false);
    expect(extractGmapsUrl(full)).toBe(full);
  });

  it('prefers precise !3d/!4d pin coords and decodes place name', () => {
    const url = 'https://www.google.com/maps/place/Mie+Gacoan+Sekaran/@-7.0400,110.3800,17z/data=!3m1!4b1!4m6!3m5!1s0x0!8m2!3d-7.0495!4d110.3919';
    const parsed = parseGmapsCoords(url);
    expect(parsed).not.toBeNull();
    expect(parsed.lat).toBeCloseTo(-7.0495, 4);
    expect(parsed.lng).toBeCloseTo(110.3919, 4);
    expect(parsed.label).toBe('Mie Gacoan Sekaran');
  });

  it('handles %2C encoded query links, !1d/!2d order, and raw coordinates', () => {
    expect(parseGmapsCoords('https://maps.google.com/?q=-7.0505%2C110.3924')).toMatchObject({
      lat: -7.0505,
      lng: 110.3924
    });
    expect(parseGmapsCoords('https://www.google.com/maps/place/UNNES/!1d110.3924!2d-7.0505')).toMatchObject({
      lat: -7.0505,
      lng: 110.3924
    });
    expect(parseGmapsCoords('-7.0505, 110.3924')).toMatchObject({
      lat: -7.0505,
      lng: 110.3924
    });
  });

  it('parses Google Maps /dir/ route links into origin and destination', () => {
    const qRoute = parseGmapsRoute('https://www.google.com/maps/dir/?api=1&origin=-7.0505,110.3924&destination=-7.0412,110.3988');
    expect(qRoute?.isRoute).toBe(true);
    expect(qRoute?.origin).toMatchObject({ lat: -7.0505, lng: 110.3924 });
    expect(qRoute?.destination).toMatchObject({ lat: -7.0412, lng: 110.3988 });

    const pRoute = parseGmapsRoute('https://www.google.com/maps/dir/Rektorat+UNNES/Kos+Melati+Sekaran/@-7.0505,110.3924,15z');
    expect(pRoute?.isRoute).toBe(true);
    expect(pRoute?.origin?.label).toBe('Rektorat UNNES');
    expect(pRoute?.destination?.label).toBe('Kos Melati Sekaran');
  });

  it('enforces strict Google Maps SSRF allowlist on /api/resolve-maps', () => {
    expect(isAllowedGoogleMapsUrl('https://maps.app.goo.gl/xyz123')).toBe(true);
    expect(isAllowedGoogleMapsUrl('https://goo.gl/maps/abc123')).toBe(true);
    expect(isAllowedGoogleMapsUrl('https://www.google.com/maps/place/UNNES')).toBe(true);
    expect(isAllowedGoogleMapsUrl('https://evil.example.com/maps')).toBe(false);
    expect(isAllowedGoogleMapsUrl('http://169.254.169.254/latest/meta-data/')).toBe(false);
    expect(isAllowedGoogleMapsUrl('https://www.google.com/search?q=test')).toBe(false);
    expect(parseCoordsFromUrl('https://www.google.com/maps/place/Test/@-7.05,110.39,17z!3d-7.0512!4d110.3934')).toEqual({
      lat: -7.0512,
      lng: 110.3934
    });
    expect(parsePlaceNameFromUrl('https://www.google.com/maps/place/Gerbang+UNNES/@-7.05,110.39')).toBe('Gerbang UNNES');
  });
});
