import type { ResultAsync } from 'neverthrow';
import type { DomainError } from './errors';
import type { Product } from './models';

/**
 * Puertos: lo que el negocio necesita del mundo exterior, expresado como interfaces.
 * Devuelven ResultAsync: un fallo de infraestructura llega como PERSISTENCE_ERROR por el riel de error.
 * Los adaptadores de infrastructure/ los implementan; app.module.ts los conecta.
 */

export const PRODUCT_REPOSITORY = Symbol('ProductRepository');

export interface ProductRepository {
  findAll(): ResultAsync<Product[], DomainError>;
  findById(id: string): ResultAsync<Product | null, DomainError>;
}
