import { MongoThrottlerStorage } from './mongo-throttler.storage';

function makeConnection(findOneAndUpdate: jest.Mock) {
  const collection = {
    createIndex: jest.fn().mockResolvedValue('expiresAt_ttl'),
    findOneAndUpdate,
  };
  return { connection: { collection: jest.fn().mockReturnValue(collection) } as any, collection };
}

describe('MongoThrottlerStorage', () => {
  it('maps the stored counter to a throttler record', async () => {
    const now = Date.now();
    const fn = jest.fn().mockResolvedValue({
      _id: 'k',
      hits: 3,
      windowEnd: new Date(now + 30_000),
      blockedUntil: null,
      expiresAt: new Date(now + 30_000),
    });
    const { connection, collection } = makeConnection(fn);
    const storage = new MongoThrottlerStorage(connection);

    const rec = await storage.increment('k', 60_000, 10, 60_000, 'default');

    expect(rec.totalHits).toBe(3);
    expect(rec.isBlocked).toBe(false);
    expect(rec.timeToExpire).toBeGreaterThan(25);
    expect(fn).toHaveBeenCalledWith({ _id: 'k' }, expect.any(Array), expect.objectContaining({ upsert: true, returnDocument: 'after' }));
    expect(collection.createIndex).toHaveBeenCalledWith({ expiresAt: 1 }, expect.objectContaining({ expireAfterSeconds: 0 }));
  });

  it('reports blocks', async () => {
    const now = Date.now();
    const fn = jest.fn().mockResolvedValue({
      _id: 'k',
      hits: 11,
      windowEnd: new Date(now + 30_000),
      blockedUntil: new Date(now + 45_000),
    });
    const storage = new MongoThrottlerStorage(makeConnection(fn).connection);
    const rec = await storage.increment('k', 60_000, 10, 60_000, 'default');
    expect(rec.isBlocked).toBe(true);
    expect(rec.timeToBlockExpire).toBeGreaterThan(40);
  });

  it('fails open when MongoDB errors', async () => {
    const fn = jest.fn().mockRejectedValue(new Error('boom'));
    const storage = new MongoThrottlerStorage(makeConnection(fn).connection);
    const rec = await storage.increment('k', 60_000, 10, 60_000, 'default');
    expect(rec).toEqual({ totalHits: 0, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 });
  });

  it('fails open when MongoDB hangs', async () => {
    const fn = jest.fn().mockReturnValue(new Promise(() => undefined));
    const storage = new MongoThrottlerStorage(makeConnection(fn).connection, 'throttler_hits', 10);
    const rec = await storage.increment('k', 60_000, 10, 60_000, 'default');
    expect(rec.isBlocked).toBe(false);
  });
});
