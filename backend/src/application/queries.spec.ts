import { errAsync, okAsync } from 'neverthrow';
import { persistenceError } from '../domain/errors';
import type { Product } from '../domain/product';
import type { ProductRepository } from '../domain/repositories';
import { GetProduct, GetProducts } from './queries';

const grinder: Product = {
  id: '11111111-1111-4111-8111-111111111111',
  sku: 'MOL-CER-01',
  name: 'Molino manual cerámico',
  description: 'Muelas cerámicas.',
  imageUrl: '/images/products/molino-manual.webp',
  priceInCents: 18_990_000,
  currency: 'COP',
  stock: 12,
};

/** Repositorio falso en memoria: el caso de uso se prueba sin base de datos. */
const inMemoryRepository = (products: Product[]): ProductRepository => ({
  findAll: () => okAsync(products),
  findById: (id) => okAsync(products.find((p) => p.id === id) ?? null),
});

/** Repositorio cuya base de datos falla. */
const brokenRepository: ProductRepository = {
  findAll: () => errAsync(persistenceError('products.findAll')),
  findById: () => errAsync(persistenceError('products.findById')),
};

describe('GetProducts', () => {
  it('returns every product on the success track', async () => {
    const result = await new GetProducts(
      inMemoryRepository([grinder]),
    ).execute();

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toEqual([grinder]);
  });

  it('returns an empty list when there are no products', async () => {
    const result = await new GetProducts(inMemoryRepository([])).execute();

    expect(result._unsafeUnwrap()).toEqual([]);
  });

  it('keeps a database failure on the error track', async () => {
    const result = await new GetProducts(brokenRepository).execute();

    expect(result._unsafeUnwrapErr()).toEqual({
      type: 'PERSISTENCE_ERROR',
      operation: 'products.findAll',
    });
  });
});

describe('GetProduct', () => {
  it('returns the product when it exists', async () => {
    const result = await new GetProduct(inMemoryRepository([grinder])).execute(
      grinder.id,
    );

    expect(result._unsafeUnwrap()).toEqual(grinder);
  });

  it('switches to the error track with PRODUCT_NOT_FOUND when it does not exist', async () => {
    const missingId = '22222222-2222-4222-8222-222222222222';
    const result = await new GetProduct(inMemoryRepository([grinder])).execute(
      missingId,
    );

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toEqual({
      type: 'PRODUCT_NOT_FOUND',
      productId: missingId,
    });
  });

  it('does not mistake a database failure for a missing product', async () => {
    const result = await new GetProduct(brokenRepository).execute(grinder.id);

    expect(result._unsafeUnwrapErr()).toMatchObject({
      type: 'PERSISTENCE_ERROR',
    });
  });
});
