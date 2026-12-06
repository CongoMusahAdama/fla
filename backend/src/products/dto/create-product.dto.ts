import { IsString, IsNotEmpty, IsNumber, IsOptional, IsArray, IsBoolean, IsObject, IsIn } from 'class-validator';

export class CreateProductDto {
    @IsString()
    @IsNotEmpty()
    name: string;

    @IsString()
    @IsNotEmpty()
    description: string;

    @IsNumber()
    @IsNotEmpty()
    price: number;

    @IsNumber()
    @IsOptional()
    originalPrice?: number;

    @IsBoolean()
    @IsOptional()
    hidePrice?: boolean;

    @IsString()
    @IsNotEmpty()
    category: string;

    /** shop keeps cart and Buy now. contact shows WhatsApp instead. */
    @IsIn(['shop', 'contact', 'both'])
    @IsOptional()
    listingMode?: 'shop' | 'contact' | 'both';

    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    images?: string[];

    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    imageLabels?: string[];

    @IsString()
    @IsOptional()
    vendorId?: string;

    @IsString()
    @IsOptional()
    vendorName?: string;

    @IsNumber()
    @IsOptional()
    stock?: number;

    @IsBoolean()
    @IsOptional()
    trackStock?: boolean;

    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    sizes?: string[];

    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    colors?: string[];

    @IsBoolean()
    @IsOptional()
    isFeatured?: boolean;

    @IsString()
    @IsOptional()
    tailoringTime?: string;

    @IsString()
    @IsOptional()
    region?: string;

    @IsString()
    @IsOptional()
    area?: string;

    @IsString()
    @IsOptional()
    city?: string;

    @IsString()
    @IsOptional()
    uniqueVendorId?: string;

    @IsString()
    @IsOptional()
    storeSlug?: string;

    @IsBoolean()
    @IsOptional()
    hasSizes?: boolean;

    @IsBoolean()
    @IsOptional()
    hasColors?: boolean;

    @IsObject()
    @IsOptional()
    colorStock?: Record<string, number>;

    @IsObject()
    @IsOptional()
    sizeStock?: Record<string, number>;

    @IsObject()
    @IsOptional()
    variantStock?: Record<string, number>;

    @IsBoolean()
    @IsOptional()
    isActive?: boolean;

}

