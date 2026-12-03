import { err, ok, Result } from 'neverthrow';
import { DomainError, outOfStock } from './errors';

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  imageUrl: string;
  priceInCents: number;
  currency: string;
  stock: number;
}

/** Hay stock suficiente para la cantidad pedida. */
export const ensureStock = (
  product: Product,
  quantity: number,
): Result<Product, DomainError> =>
  product.stock >= quantity
    ? ok(product)
    : err(outOfStock(product.stock, quantity));
