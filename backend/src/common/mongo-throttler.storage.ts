import { Logger } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;
import type { Connection } from 'mongoose';

export const THROTTLER_COLLECTION = 'throttler_hits';

interface ThrottlerHitDoc {
    _id: string;
    hits: number;
    windowEnd: Date;
    blockedUntil: Date | null;
    expiresAt: Date;
}

/**
 * Rate-limit counters shared by every API instance (Vercel serverless functions each have
 * their own memory, so the default in-memory store is trivially bypassed).
 *
 * Fixed-window counter per key, updated atomically with a single pipeline
 * `findOneAndUpdate` + upsert. A TTL index on `expiresAt` cleans old keys up.
 *
 * Fails OPEN: if MongoDB errors or is slow, the request is allowed and a warning is logged,
 * so a database hiccup does not take the whole site down.
 */
export class MongoThrottlerStorage implements ThrottlerStorage {
    private readonly logger = new Logger(MongoThrottlerStorage.name);
    private indexReady: Promise<void> | null = null;
    private lastWarnAt = 0;

    constructor(
        private readonly connection: Connection,
        private readonly collectionName: string = THROTTLER_COLLECTION,
        private readonly maxTimeMS = 2000,
    ) { }

    private get collection() {
        return this.connection.collection<ThrottlerHitDoc>(this.collectionName);
    }

    private ensureIndex() {
        if (!this.indexReady) {
            this.indexReady = this.collection
                .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expiresAt_ttl' })
                .then(() => undefined)
                .catch((err) => {
                    this.indexReady = null; // retry on a later request
                    this.warn(`Could not create TTL index on ${this.collectionName}: ${err?.message}`);
                });
        }
        return this.indexReady;
    }

    private warn(message: string) {
        const now = Date.now();
        if (now - this.lastWarnAt > 60_000) {
            this.lastWarnAt = now;
            this.logger.warn(message);
        }
    }

    async increment(
        key: string,
        ttl: number,
        limit: number,
        blockDuration: number,
        throttlerName: string,
    ): Promise<ThrottlerStorageRecord> {
        const nowMs = Date.now();
        const now = new Date(nowMs);
        const newWindowEnd = new Date(nowMs + ttl);
        const newBlockedUntil = new Date(nowMs + blockDuration);
        const epoch = new Date(0);

        try {
            void this.ensureIndex();

            const pipeline = [
                {
                    $set: {
                        _blocked: { $gt: [{ $ifNull: ['$blockedUntil', epoch] }, now] },
                        // New window when there is none, it has ended, or a block just ran out.
                        _reset: {
                            $or: [
                                { $not: ['$windowEnd'] },
                                { $lte: ['$windowEnd', now] },
                                {
                                    $and: [
                                        { $ne: [{ $ifNull: ['$blockedUntil', null] }, null] },
                                        { $lte: ['$blockedUntil', now] },
                                    ],
                                },
                            ],
                        },
                    },
                },
                {
                    $set: {
                        hits: {
                            $cond: [
                                '$_blocked',
                                '$hits',
                                { $cond: ['$_reset', 1, { $add: [{ $ifNull: ['$hits', 0] }, 1] }] },
                            ],
                        },
                        windowEnd: {
                            $cond: [{ $and: [{ $not: ['$_blocked'] }, '$_reset'] }, newWindowEnd, '$windowEnd'],
                        },
                    },
                },
                {
                    $set: {
                        blockedUntil: {
                            $cond: [
                                '$_blocked',
                                '$blockedUntil',
                                { $cond: [{ $gt: ['$hits', limit] }, newBlockedUntil, null] },
                            ],
                        },
                    },
                },
                {
                    $set: {
                        expiresAt: { $max: ['$windowEnd', { $ifNull: ['$blockedUntil', epoch] }] },
                    },
                },
                { $unset: ['_blocked', '_reset'] },
            ];

            // maxTimeMS bounds server time; the race also bounds Mongoose buffering while the
            // connection is (re)connecting, so a slow DB can't stall every request.
            let timer: NodeJS.Timeout | undefined;
            const timeout = new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error('rate limit store timed out')), this.maxTimeMS + 500);
            });
            const doc = await Promise.race([
                this.collection.findOneAndUpdate({ _id: key }, pipeline, {
                    upsert: true,
                    returnDocument: 'after',
                    maxTimeMS: this.maxTimeMS,
                }),
                timeout,
            ]).finally(() => clearTimeout(timer));

            if (!doc) throw new Error('findOneAndUpdate returned no document');

            const windowEndMs = new Date(doc.windowEnd).getTime();
            const blockedUntilMs = doc.blockedUntil ? new Date(doc.blockedUntil).getTime() : 0;
            const isBlocked = blockedUntilMs > nowMs;

            return {
                totalHits: doc.hits,
                timeToExpire: Math.max(0, Math.ceil((windowEndMs - nowMs) / 1000)),
                isBlocked,
                timeToBlockExpire: isBlocked ? Math.ceil((blockedUntilMs - nowMs) / 1000) : 0,
            };
        } catch (err: any) {
            this.warn(`Rate limit store unavailable (${throttlerName}); allowing request: ${err?.message}`);
            return {
                totalHits: 0,
                timeToExpire: Math.ceil(ttl / 1000),
                isBlocked: false,
                timeToBlockExpire: 0,
            };
        }
    }
}
