import { describe, expect, it } from 'vitest';
import { isInIndonesiaBounds, parsePlaceNameFromUrl } from '../../api/resolve-maps.js';
import { buildUserQuests, getQuestRank, getQuestSummary } from '../../src/data/quests.js';

describe('Lucy iOS Google Maps fix (Indonesia bounds + ?q= address)', () => {
  it('rejects Vercel US datacenter staticmap fallback coords and accepts Semarang coords', () => {
    expect(isInIndonesiaBounds(39.02679945, -77.844326)).toBe(false);
    expect(isInIndonesiaBounds(-7.0505, 110.3924)).toBe(true);
  });

  it('extracts place query text from iOS g_st=ic redirected Google Maps URL', () => {
    const url = 'https://www.google.com/maps?q=Hajime+Kost+Girls,+Jl.+Pete+Sel.+No.35,+Sekaran,+Kec.+Gn.+Pati,+Kota+Semarang,+Jawa+Tengah+50229&ftid=0x2e7089002ec8c017:0x5d9becd0311cfb23&g_st=ic';
    expect(parsePlaceNameFromUrl(url)).toContain('Hajime Kost Girls');
    expect(parsePlaceNameFromUrl(url)).toContain('Sekaran');
  });
});

describe('Solo Leveling Quest system', () => {
  it('returns distinct Customer and Driver quests computed from real state', () => {
    const profile = {
      id: 'u1',
      phone: '081234567890',
      vehicle_info: 'Beat Hitam',
      is_online: true,
      completed_count: 1,
      rating_avg: 4.9,
      qris_payload: ''
    };
    const orders = [
      { id: 'o1', customer_id: 'u1', service_type: 'jastip', status: 'completed', pickup_lat: -7.05, rating: 5 },
      { id: 'o2', driver_id: 'u1', service_type: 'anjem', status: 'completed' }
    ];
    const { customerQuests, driverQuests } = buildUserQuests({ profile, orders, savedPlaces: [{ id: 'p1' }] });
    expect(customerQuests.some((q) => q.id === 'cust_first_order' && q.progress === 1)).toBe(true);
    expect(driverQuests.some((q) => q.id === 'drv_first_done' && q.progress === 1)).toBe(true);
    expect(driverQuests.some((q) => q.id === 'drv_go_online' && q.progress === 1)).toBe(true);
    expect(customerQuests.map((q) => q.id)).not.toEqual(driverQuests.map((q) => q.id));

    const summary = getQuestSummary({ profile, orders, savedPlaces: [{ id: 'p1' }], claimedIds: ['cust_first_order', 'drv_first_done'] });
    expect(summary.rankInfo.xp).toBe(260);
    expect(summary.rankInfo.rank).toBe('D');
    expect(getQuestRank(1600).rank).toBe('S');
  });
});
