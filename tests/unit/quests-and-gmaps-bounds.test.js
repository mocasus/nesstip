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
  it('separates Customer and Driver tracks so drivers never double-dip XP', () => {
    const driverProfile = {
      id: 'd1',
      role: 'driver',
      driver_status: 'approved',
      phone: '081234567890',
      vehicle_info: 'Beat Hitam',
      is_online: true,
      completed_count: 1,
      rating_avg: 4.9,
      qris_payload: ''
    };
    const customerProfile = {
      id: 'c1',
      role: 'customer',
      phone: '081234567890'
    };
    const orders = [
      { id: 'o1', customer_id: 'd1', service_type: 'jastip', status: 'completed', pickup_lat: -7.05, rating: 5 },
      { id: 'o2', driver_id: 'd1', service_type: 'anjem', status: 'completed' },
      { id: 'o3', customer_id: 'c1', service_type: 'anjem', status: 'completed', rating: 5 }
    ];

    const drvBuild = buildUserQuests({ profile: driverProfile, orders, savedPlaces: [{ id: 'p1' }] });
    expect(drvBuild.roleTrack).toBe('driver');
    // Driver only gets 1 drv done (55), NOT o1 customer order (35) or rating (10)!
    expect(drvBuild.activityXp).toBe(55);

    const drvSummary = getQuestSummary({
      profile: driverProfile,
      orders,
      savedPlaces: [{ id: 'p1' }],
      // Tampered localStorage: trying to claim customer quest 'cust_first_order' AND unearned 'drv_hundred_done' MUST give 0 fake XP!
      claimedIds: ['cust_first_order', 'drv_first_done', 'drv_hundred_done']
    });
    expect(drvSummary.activeQuests.every((q) => q.role === 'driver')).toBe(true);
    expect(drvSummary.activeQuests.some((q) => q.id === 'drv_endless_order' && q.isRepeatable && q.pointsEarned === 1)).toBe(true);
    expect(drvSummary.endlessPoints).toBe(1);
    expect(drvSummary.rankInfo.xp).toBe(55 + 120);

    const custSummary = getQuestSummary({
      profile: customerProfile,
      orders,
      savedPlaces: [{ id: 'p1' }],
      claimedIds: ['cust_first_order', 'drv_first_done']
    });
    expect(custSummary.roleTrack).toBe('customer');
    expect(custSummary.activeQuests.every((q) => q.role === 'customer')).toBe(true);
    expect(custSummary.activeQuests.some((q) => q.id === 'cust_endless_order' && q.isRepeatable && q.pointsEarned === 1)).toBe(true);
    expect(custSummary.endlessPoints).toBe(1);
    // 1 cust done (35) + 1 rating (10) + cust_first_order (100) = 145 (drv_first_done ignored!)
    expect(custSummary.rankInfo.xp).toBe(145);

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
