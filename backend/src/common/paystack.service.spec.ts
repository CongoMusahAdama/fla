import * as crypto from 'crypto';
import { PaystackService } from './paystack.service';

describe('PaystackService.verifyWebhookSignature', () => {
  const original = process.env.PAYSTACK_SECRET_KEY;
  afterEach(() => {
    process.env.PAYSTACK_SECRET_KEY = original;
  });

  const payload = { event: 'charge.success', data: { reference: 'abc' } };
  const sign = (key: string) => crypto.createHmac('sha512', key).update(JSON.stringify(payload)).digest('hex');

  it('accepts a valid signature', () => {
    process.env.PAYSTACK_SECRET_KEY = 'sk_test_123';
    expect(new PaystackService().verifyWebhookSignature(sign('sk_test_123'), payload)).toBe(true);
  });

  it('rejects wrong or malformed signatures', () => {
    process.env.PAYSTACK_SECRET_KEY = 'sk_test_123';
    const svc = new PaystackService();
    expect(svc.verifyWebhookSignature(sign('other'), payload)).toBe(false);
    expect(svc.verifyWebhookSignature('short', payload)).toBe(false);
    expect(svc.verifyWebhookSignature('', payload)).toBe(false);
  });

  it('rejects everything when the secret key is missing', () => {
    process.env.PAYSTACK_SECRET_KEY = '';
    expect(new PaystackService().verifyWebhookSignature(sign(''), payload)).toBe(false);
  });
});
