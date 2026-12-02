/**
 * Errores de negocio. Son datos (no excepciones): viajan por el riel de error de ROP
 * y la capa HTTP los traduce a códigos según el catálogo de errores (docs/arquitectura.html).
 */
export type DomainError =
  | { type: 'PRODUCT_NOT_FOUND'; productId: string }
  | { type: 'PERSISTENCE_ERROR'; operation: string };

export const productNotFound = (productId: string): DomainError => ({
  type: 'PRODUCT_NOT_FOUND',
  productId,
});

/** Un fallo de la base de datos también va por el riel de error, en vez de lanzar una excepción. */
export const persistenceError = (operation: string): DomainError => ({
  type: 'PERSISTENCE_ERROR',
  operation,
});
