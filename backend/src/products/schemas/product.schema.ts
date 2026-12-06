import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ProductDocument = Product & Document;

@Schema({ timestamps: true })
export class Product {
    @Prop({ required: true })
    name: string;

    @Prop({ required: true })
    description: string;

    @Prop({ required: true })
    price: number;

    @Prop()
    originalPrice?: number;

    /** True when the vendor wants buyers to ask for the price on WhatsApp. */
    @Prop({ default: false })
    hidePrice: boolean;

    @Prop({ required: true })
    category: string;

    /** shop: cart + Buy now. contact: WhatsApp lead while the vendor has clicks left. */
    @Prop({ enum: ['shop', 'contact', 'both'], default: 'shop' })
    listingMode: 'shop' | 'contact' | 'both';

    @Prop({ type: [String], default: [] })
    images: string[];

    @Prop({ type: [String], default: [] })
    imageLabels: string[];

    @Prop({ type: Types.ObjectId, ref: 'User' })
    vendorId: Types.ObjectId;

    @Prop()
    vendorName: string;

    @Prop()
    vendorBio?: string;

    @Prop({ default: 0 })
    stock: number;

    /** False when the vendor doesn't count units — stock is then held at UNTRACKED_STOCK. */
    @Prop({ default: true })
    trackStock: boolean;

    @Prop({ type: [String], default: [] })
    sizes: string[];

    @Prop({ type: [String], default: [] })
    colors: string[];

    /** Units available per color label (when hasColors). */
    @Prop({ type: Object, default: undefined })
    colorStock?: Record<string, number>;

    /** Units available per size label (when hasSizes). */
    @Prop({ type: Object, default: undefined })
    sizeStock?: Record<string, number>;

    /** Units per color|size when both options are enabled. */
    @Prop({ type: Object, default: undefined })
    variantStock?: Record<string, number>;

    @Prop({ default: 0 })
    rating: number;

    @Prop({ default: 0 })
    reviewCount: number;

    @Prop({ default: false })
    isFeatured: boolean;

    @Prop({ default: true })
    isActive: boolean;

    @Prop({ default: 6 })
    commissionPercentage: number;

    @Prop({ default: 0 })
    adminCommission: number;

    @Prop()
    tailoringTime: string;

    @Prop()
    region: string;

    /** Town, such as Tamale or Accra. */
    @Prop()
    city?: string;

    /** Neighbourhood inside the city. */
    @Prop()
    area?: string;

    /** Vendor city/town (filled from User.location when listing products) */
    vendorLocation?: string;

    @Prop()
    uniqueVendorId: string;

    @Prop({ default: true })
    hasSizes: boolean;

    @Prop({ default: true })
    hasColors: boolean;

    @Prop({ type: Date })
    soldOutAt?: Date;
}

export const ProductSchema = SchemaFactory.createForClass(Product);

// Single-field indexes
ProductSchema.index({ vendorId: 1 });
ProductSchema.index({ category: 1 });
ProductSchema.index({ region: 1 });

// Compound indexes for most-common queries (eliminates collection scans)
ProductSchema.index({ isActive: 1, createdAt: -1 });       // Homepage latest
ProductSchema.index({ isActive: 1, category: 1 });         // Shop category filter
ProductSchema.index({ isActive: 1, region: 1 });           // Region filter
ProductSchema.index({ isActive: 1, area: 1 });             // Area filter
ProductSchema.index({ isActive: 1, city: 1 });             // City filter
ProductSchema.index({ isActive: 1, rating: -1 });          // Best seller sort
ProductSchema.index({ vendorId: 1, isActive: 1, createdAt: -1 }); // Storefront + vendor dashboard
ProductSchema.index({ isActive: 1, stock: 1, createdAt: -1 }); // Default marketplace shelf
ProductSchema.index({ name: 'text', description: 'text', vendorName: 'text' }); // Text search
