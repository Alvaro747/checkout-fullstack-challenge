import { ApiProperty } from '@nestjs/swagger';
import type { Product } from '../../../domain/product';

export class StockResponse {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'integer', minimum: 0, example: 12 })
  stock!: number;

  @ApiProperty({ example: true, description: 'false cuando stock es 0.' })
  available!: boolean;

  static from(product: Product): StockResponse {
    return Object.assign(new StockResponse(), {
      productId: product.id,
      stock: product.stock,
      available: product.stock > 0,
    });
  }
}
