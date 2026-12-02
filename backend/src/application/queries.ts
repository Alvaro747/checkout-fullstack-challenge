import { err, ok, ResultAsync } from 'neverthrow';
import { DomainError, productNotFound } from '../domain/errors';
import type { Product } from '../domain/models';
import type { ProductRepository } from '../domain/ports';

/**
 * Lecturas simples. No conocen Nest: reciben los puertos por constructor
 * y devuelven ResultAsync (ROP) para que el controller decida con match().
 */

export class GetProducts {
  constructor(private readonly products: ProductRepository) {}

  execute(): ResultAsync<Product[], DomainError> {
    return this.products.findAll();
  }
}

export class GetProduct {
  constructor(private readonly products: ProductRepository) {}

  execute(productId: string): ResultAsync<Product, DomainError> {
    return this.products
      .findById(productId) // Ok(Product | null) | PERSISTENCE_ERROR
      .andThen((product) =>
        product ? ok(product) : err(productNotFound(productId)),
      ); // Ok(Product) | PRODUCT_NOT_FOUND
  }
}
