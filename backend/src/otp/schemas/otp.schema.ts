import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type OtpDocument = Otp & Document;

@Schema({ timestamps: true, collection: 'otps' })
export class Otp {
  @Prop({ required: true, unique: true, index: true })
  key: string;

  /** SHA-256 hex digest of the code (never the plain code). */
  @Prop({ required: true })
  code: string;

  /** Verify attempts against this code; the code is destroyed after too many. */
  @Prop({ default: 0 })
  attempts: number;

  @Prop({ required: true, index: true })
  expiresAt: Date;

  @Prop({ default: false })
  verified: boolean;
}

export const OtpSchema = SchemaFactory.createForClass(Otp);

// Auto-delete expired docs (Mongo TTL index)
OtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
