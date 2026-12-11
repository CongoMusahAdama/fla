import { ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';
import { SupportService } from './support.service';

describe('SupportService', () => {
  const customerId = new Types.ObjectId().toString();
  const vendorId = new Types.ObjectId().toString();
  const strangerId = new Types.ObjectId().toString();

  function makeService(dispute: any) {
    const supportModel: any = {
      findById: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(dispute) }),
    };
    const notifications: any = { create: jest.fn().mockResolvedValue(undefined) };
    const stream: any = { createDisputeChannel: jest.fn() };
    return { service: new SupportService(supportModel, notifications, stream), notifications };
  }

  function makeDispute() {
    const d: any = {
      userId: new Types.ObjectId(customerId),
      vendorId: new Types.ObjectId(vendorId),
      orderId: 'abcdef123456',
      messages: [],
    };
    d.save = jest.fn().mockResolvedValue(d);
    return d;
  }

  it('lets the customer, the vendor and admins post messages', async () => {
    for (const [id, role] of [[customerId, 'customer'], [vendorId, 'vendor'], [strangerId, 'admin']]) {
      const dispute = makeDispute();
      const { service } = makeService(dispute);
      await expect(service.addMessage('x', id, role, 'hello')).resolves.toBe(dispute);
      expect(dispute.messages).toHaveLength(1);
    }
  });

  it('rejects messages from accounts that are not part of the dispute', async () => {
    const dispute = makeDispute();
    const { service, notifications } = makeService(dispute);
    await expect(service.addMessage('x', strangerId, 'customer', 'hi')).rejects.toBeInstanceOf(ForbiddenException);
    expect(dispute.save).not.toHaveBeenCalled();
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('canAccess works with populated user/vendor refs', () => {
    const { service } = makeService(null);
    const populated = { userId: { _id: new Types.ObjectId(customerId) }, vendorId: { _id: new Types.ObjectId(vendorId) } };
    expect(service.canAccess(populated, customerId, 'customer')).toBe(true);
    expect(service.canAccess(populated, vendorId, 'vendor')).toBe(true);
    expect(service.canAccess(populated, strangerId, 'vendor')).toBe(false);
    expect(service.canAccess({ userId: new Types.ObjectId(customerId) }, strangerId, 'customer')).toBe(false);
  });
});
