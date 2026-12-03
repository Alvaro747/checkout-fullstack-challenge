import { ApiProperty } from '@nestjs/swagger';
import { CURRENCY } from '../../../domain/money';
import { Product } from '../../../domain/product';

/** Lo que la API devuelve de un producto. Se documenta en Swagger con ejemplos reales del seed. */
export class ProductResponse {
  @ApiProperty({
    format: 'uuid',
    description: 'Identificador del producto (UUID v4).',
    example: '3f1c2a9e-8d4b-4c1e-9a7f-2b6d5e4c3a21',
  })
  id!: string;

  @ApiProperty({
    description: 'Código interno del producto.',
    example: 'MOL-CER-01',
  })
  sku!: string;

  @ApiProperty({ example: 'Molino manual cerámico' })
  name!: string;

  @ApiProperty({
    example:
      'Muelas cerámicas ajustables en 18 pasos, del espresso a la prensa francesa. Capacidad de 30 g.',
  })
  description!: string;

  @ApiProperty({
    format: 'uri-reference',
    description: 'Ruta de la imagen (WebP) servida por el frontend.',
    example: '/images/products/molino-manual.webp',
  })
  imageUrl!: string;

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    description:
      'Precio unitario en centavos de la moneda. $189.900 COP = 18990000.',
    example: 18_990_000,
  })
  priceInCents!: number;

  @ApiProperty({
    enum: [CURRENCY],
    description: 'Moneda ISO 4217.',
    example: CURRENCY,
  })
  currency!: string;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'Unidades disponibles. Si es 0, el producto está agotado.',
    example: 12,
  })
  stock!: number;

  static from(product: Product): ProductResponse {
    return Object.assign(new ProductResponse(), {
      id: product.id,
      sku: product.sku,
      name: product.name,
      description: product.description,
      imageUrl: product.imageUrl,
      priceInCents: product.priceInCents,
      currency: product.currency,
      stock: product.stock,
    });
  }
}
