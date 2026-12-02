import { ApiProperty } from '@nestjs/swagger';
import type { Product } from '../../../domain/models';

/** Lo que la API devuelve de un producto. Se documenta en Swagger con ejemplos reales del seed. */
export class ProductResponse {
  @ApiProperty({
    format: 'uuid',
    example: '3f1c2a9e-8d4b-4c1e-9a7f-2b6d5e4c3a21',
  })
  id!: string;

  @ApiProperty({ example: 'MOL-CER-01' })
  sku!: string;

  @ApiProperty({ example: 'Molino manual cerámico' })
  name!: string;

  @ApiProperty({
    example:
      'Muelas cerámicas ajustables en 18 pasos, del espresso a la prensa francesa. Capacidad de 30 g.',
  })
  description!: string;

  @ApiProperty({ example: '/images/products/molino-manual.webp' })
  imageUrl!: string;

  @ApiProperty({
    description: 'Precio unitario en centavos ($189.900 COP = 18990000).',
    example: 18_990_000,
  })
  priceInCents!: number;

  @ApiProperty({ example: 'COP' })
  currency!: string;

  @ApiProperty({
    description: 'Unidades disponibles.',
    example: 12,
    minimum: 0,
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
