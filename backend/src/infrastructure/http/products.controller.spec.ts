import { HttpException } from '@nestjs/common';
import { okAsync } from 'neverthrow';
import { GetProduct, GetProducts } from '../../application/queries';
import type { Product } from '../../domain/product';
import type { ProductRepository } from '../../domain/repositories';
import { ProductsController } from './products.controller';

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

const controllerWith = (products: Product[]) => {
  const repository: ProductRepository = {
    findAll: () => okAsync(products),
    findById: (id) => okAsync(products.find((p) => p.id === id) ?? null),
  };
  return new ProductsController(
    new GetProducts(repository),
    new GetProduct(repository),
  );
};

describe('ProductsController', () => {
  it('lists products as response DTOs', async () => {
    await expect(controllerWith([grinder]).list()).resolves.toEqual([grinder]);
  });

  it('returns one product by id', async () => {
    await expect(controllerWith([grinder]).detail(grinder.id)).resolves.toEqual(
      grinder,
    );
  });

  it('responds 404 PRODUCT_NOT_FOUND when the product does not exist', async () => {
    const error = await controllerWith([])
      .detail(grinder.id)
      .catch((e: HttpException) => e);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(404);
    expect((error as HttpException).getResponse()).toMatchObject({
      error: { code: 'PRODUCT_NOT_FOUND' },
    });
  });
});
