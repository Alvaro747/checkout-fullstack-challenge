import type { Product } from './models';

/**
 * Puertos: lo que el negocio necesita del mundo exterior, expresado como interfaces.
 * Los adaptadores de infrastructure/ los implementan; app.module.ts los conecta.
 */

export const PRODUCT_REPOSITORY = Symbol('ProductRepository');

export interface ProductRepository {
  findAll(): Promise<Product[]>;
  findById(id: string): Promise<Product | null>;
}
