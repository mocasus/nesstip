import { describe, expect, it } from 'vitest';
import {
  buildConfirmDoneMessage,
  determinePendingConfirmTarget,
  isConfirmCooldownActive
} from '../../api/remind-confirm-done.js';

describe('WA reminder for pending order completion confirmation', () => {
  it('targets the exact party that has not confirmed done yet', () => {
    expect(
      determinePendingConfirmTarget({ status: 'in_progress', driver_confirmed_done: true, customer_confirmed_done: false })
    ).toBe('customer');
    expect(
      determinePendingConfirmTarget({ status: 'heading', driver_confirmed_done: false, customer_confirmed_done: true })
    ).toBe('driver');
    expect(
      determinePendingConfirmTarget({ status: 'completed', driver_confirmed_done: true, customer_confirmed_done: false })
    ).toBeNull();
    expect(
      determinePendingConfirmTarget({ status: 'in_progress', driver_confirmed_done: true, customer_confirmed_done: true })
    ).toBeNull();
    expect(
      determinePendingConfirmTarget({ status: 'in_progress', driver_confirmed_done: false, customer_confirmed_done: false })
    ).toBeNull();
  });

  it('enforces cooldown window accurately', () => {
    const now = Date.now();
    expect(isConfirmCooldownActive(new Date(now - 2 * 60_000).toISOString(), 10 * 60_000, now)).toBe(true);
    expect(isConfirmCooldownActive(new Date(now - 15 * 60_000).toISOString(), 10 * 60_000, now)).toBe(false);
    expect(isConfirmCooldownActive(null, 10 * 60_000, now)).toBe(false);
  });

  it('builds clear WhatsApp reminder messages with route, total, and order link', () => {
    const order = {
      id: 'ord_test_99',
      service_type: 'jastip',
      pickup_detail: 'Mie Gacoan Banaran',
      dropoff_detail: 'Kos Melati',
      total_price: 25000,
      driver_name: 'Raka Pratama',
      customer_name: 'Nadia Putri'
    };
    const msgCust = buildConfirmDoneMessage({
      order,
      targetRole: 'customer',
      recipientName: 'Nadia Putri',
      siteUrl: 'https://nesstip.my.id'
    });
    expect(msgCust).toContain('Halo Nadia');
    expect(msgCust).toContain('driver *Raka*');
    expect(msgCust).toContain('Rp 25.000');
    expect(msgCust).toContain('https://nesstip.my.id/?order=ord_test_99');

    const msgDrv = buildConfirmDoneMessage({
      order,
      targetRole: 'driver',
      recipientName: 'Raka Pratama',
      siteUrl: 'https://nesstip.my.id'
    });
    expect(msgDrv).toContain('Halo Raka');
    expect(msgDrv).toContain('customer *Nadia*');
    expect(msgDrv).toContain('XP Rank');
  });
});
