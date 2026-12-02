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

  execute(): ResultAsync<Product[], never> {
    return ResultAsync.fromSafePromise(this.products.findAll());
  }
}

export class GetProduct {
  constructor(private readonly products: ProductRepository) {}

  execute(productId: string): ResultAsync<Product, DomainError> {
    return ResultAsync.fromSafePromise(
      this.products.findById(productId),
    ).andThen((product) =>
      product ? ok(product) : err(productNotFound(productId)),
    );
  }
}
