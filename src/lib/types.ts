export interface Product {
  _id: string;
  name: string;
  price: number;
  images?: string[];
  imageLabels?: string[];
  sizes?: string[];
  stock: number;
  vendorId: string;
  vendorName: string;
  uniqueVendorId?: string;
  storeSlug?: string;
  description?: string;
  hasSizes?: boolean;
  hasColors?: boolean;
  colors?: string[];
  tailoringTime?: string;
  region?: string;
  vendorLocation?: string;
  city?: string;
  area?: string;
  trackStock?: boolean;
  /** Vendor chose to hide the price; show "Ask for price". */
  hidePrice?: boolean;
  vendorBio?: string;
  vendorDocumented?: boolean;
  vendorTier?: 'low' | 'high';
  createdAt?: string;
  colorStock?: Record<string, number>;
  sizeStock?: Record<string, number>;
  variantStock?: Record<string, number>;
  listingMode?: 'shop' | 'contact' | 'both';
  whatsappLeadAvailable?: boolean;
}
