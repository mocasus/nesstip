import { describe, expect, it } from 'vitest';
import { isInIndonesiaBounds, parsePlaceNameFromUrl } from '../../api/resolve-maps.js';
import {
  buildRankLeaderboard,
  buildUserQuests,
  getPublicDriverRank,
  getQuestRank,
  getQuestSummary
} from '../../src/data/quests.js';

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

describe('Mobile Legends-style Ranked Quest system', () => {
  it('returns distinct Customer & Driver quests with harder ML tier progression and real order XP', () => {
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
    const { customerQuests, driverQuests, activityXp } = buildUserQuests({
      profile,
      orders,
      savedPlaces: [{ id: 'p1' }]
    });
    expect(customerQuests.some((q) => q.id === 'cust_first_order' && q.progress === 1)).toBe(true);
    expect(driverQuests.some((q) => q.id === 'drv_first_done' && q.progress === 1)).toBe(true);
    expect(driverQuests.some((q) => q.id === 'drv_go_online' && q.progress === 1)).toBe(true);
    expect(customerQuests.map((q) => q.id)).not.toEqual(driverQuests.map((q) => q.id));
    // 1 cust done (35) + 1 cust rating (10) + 1 drv done (55) = 100
    expect(activityXp).toBe(100);

    const summary = getQuestSummary({
      profile,
      orders,
      savedPlaces: [{ id: 'p1' }],
      claimedIds: ['cust_first_order', 'drv_first_done']
    });
    // activityXp (100) + cust_first_order (100) + drv_first_done (120) = 320 -> Elite III
    expect(summary.rankInfo.xp).toBe(320);
    expect(summary.rankInfo.id).toBe('elite');
    expect(summary.rankInfo.division).toBe('III');

    expect(getQuestRank(0).id).toBe('warrior');
    expect(getQuestRank(800).id).toBe('master');
    expect(getQuestRank(2900).id).toBe('epic');
    expect(getQuestRank(7000).id).toBe('mythic');
    expect(getQuestRank(10000).id).toBe('honor');
    expect(getQuestRank(13500).id).toBe('glory');
    expect(getQuestRank(13500).stars).toBeGreaterThanOrEqual(50);
  });

  it('computes public driver rank and privacy-safe leaderboard ordered by real XP', () => {
    const profiles = [
      { id: 'u1', full_name: 'Budi Santoso', phone: '081234567890', vehicle_info: 'Beat', completed_count: 15, rating_avg: 4.9, driver_status: 'approved' },
      { id: 'u2', full_name: 'Siti Aminah', phone: '081299998888', completed_count: 2, rating_avg: 4.6, driver_status: 'approved' },
      { id: 'adm', full_name: 'Admin', role: 'admin', completed_count: 99 }
    ];
    const lb = buildRankLeaderboard({ profiles, orders: [], currentUserId: 'u2' });
    expect(lb.totalRanked).toBe(2);
    expect(lb.top[0].id).toBe('u1');
    expect(lb.top[0].name).toBe('Budi Santoso');
    expect(lb.myEntry?.position).toBe(2);
    expect(lb.aboveEntry?.id).toBe('u1');
    expect(lb.xpToOvertake).toBeGreaterThan(0);
    expect(getPublicDriverRank(profiles[0]).xp).toBeGreaterThan(getPublicDriverRank(profiles[1]).xp);
  });
});
