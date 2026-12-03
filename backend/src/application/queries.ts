import { err, ok, ResultAsync } from 'neverthrow';
import {
  customerNotFound,
  deliveryNotFound,
  DomainError,
  productNotFound,
} from '../domain/errors';
import type { Customer } from '../domain/customer';
import type { Delivery } from '../domain/delivery';
import type { Product } from '../domain/product';
import type {
  CustomerRepository,
  DeliveryRepository,
  ProductRepository,
} from '../domain/repositories';

/**
 * Lecturas simples. No conocen Nest: reciben los puertos por constructor
 * y devuelven ResultAsync (ROP) para que el controller decida con match().
 */

/** Ok(valor) si existe; si no, el error indicado. */
const required =
  <T>(notFound: DomainError) =>
  (value: T | null) =>
    value ? ok(value) : err(notFound);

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
      .andThen(required<Product>(productNotFound(productId))); // | PRODUCT_NOT_FOUND
  }
}

export class GetCustomer {
  constructor(private readonly customers: CustomerRepository) {}

  execute(customerId: string): ResultAsync<Customer, DomainError> {
    return this.customers
      .findById(customerId)
      .andThen(required<Customer>(customerNotFound(customerId)));
  }
}

export class GetDelivery {
  constructor(private readonly deliveries: DeliveryRepository) {}

  execute(deliveryId: string): ResultAsync<Delivery, DomainError> {
    return this.deliveries
      .findById(deliveryId)
      .andThen(required<Delivery>(deliveryNotFound(deliveryId)));
  }
}
