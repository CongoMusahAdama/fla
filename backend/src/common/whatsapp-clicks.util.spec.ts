import {
  accraMonthKey,
  clicksForAmount,
  normalizeListingMode,
  showsShopCheckout,
  showsWhatsappLead,
  WHATSAPP_CLICK_PRICE_GHS,
} from './whatsapp-clicks.util';

describe('clicksForAmount', () => {
  it('prices one click at 0.50', () => {
    expect(WHATSAPP_CLICK_PRICE_GHS).toBe(0.5);
    expect(clicksForAmount(0.5)).toEqual({ clicks: 1, chargeGhs: 0.5 });
    expect(clicksForAmount(1)).toEqual({ clicks: 2, chargeGhs: 1 });
    expect(clicksForAmount(10)).toEqual({ clicks: 20, chargeGhs: 10 });
  });

  it('drops a partial click and charges only whole clicks', () => {
    expect(clicksForAmount(1.2)).toEqual({ clicks: 2, chargeGhs: 1 });
    expect(clicksForAmount(0.49)).toEqual({ clicks: 0, chargeGhs: 0 });
  });

  it('treats empty amounts as zero clicks', () => {
    expect(clicksForAmount(0)).toEqual({ clicks: 0, chargeGhs: 0 });
    expect(clicksForAmount(Number.NaN)).toEqual({ clicks: 0, chargeGhs: 0 });
  });
});

describe('normalizeListingMode', () => {
  it('keeps contact and both, and treats everything else as shop', () => {
    expect(normalizeListingMode('contact')).toBe('contact');
    expect(normalizeListingMode('both')).toBe('both');
    expect(normalizeListingMode('shop')).toBe('shop');
    expect(normalizeListingMode(undefined)).toBe('shop');
  });

  it('keeps checkout closed and WhatsApp on every listing', () => {
    expect(showsShopCheckout('shop')).toBe(false);
    expect(showsShopCheckout('both')).toBe(false);
    expect(showsWhatsappLead('shop')).toBe(true);
    expect(showsWhatsappLead('contact')).toBe(true);
    expect(showsWhatsappLead('both')).toBe(true);
  });
});

describe('accraMonthKey', () => {
  it('gives the Ghana calendar month so counts reset each month', () => {
    expect(accraMonthKey(new Date('2026-12-06T10:00:00Z'))).toBe('2026-12');
    expect(accraMonthKey(new Date('2026-12-31T23:59:00Z'))).toBe('2026-12');
    expect(accraMonthKey(new Date('2027-01-01T00:00:00Z'))).toBe('2027-01');
  });
});
