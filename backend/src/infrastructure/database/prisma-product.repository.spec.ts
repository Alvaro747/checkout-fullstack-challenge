import { Logger } from '@nestjs/common';
import type { PrismaService } from './prisma.service';
import { PrismaProductRepository } from './prisma-product.repository';

const row = {
  id: '11111111-1111-4111-8111-111111111111',
  sku: 'MOL-CER-01',
  name: 'Molino manual cerámico',
  description: 'Muelas cerámicas.',
  imageUrl: '/images/products/molino-manual.webp',
  priceInCents: 18_990_000,
  currency: 'COP',
  stock: 12,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-01T00:00:00Z'),
};

const domainProduct = {
  id: row.id,
  sku: row.sku,
  name: row.name,
  description: row.description,
  imageUrl: row.imageUrl,
  priceInCents: row.priceInCents,
  currency: row.currency,
  stock: row.stock,
};

const prismaWith = (product: Record<string, jest.Mock>) =>
  ({ product }) as unknown as PrismaService;

describe('PrismaProductRepository', () => {
  it('lists products in creation order mapped to the domain model', async () => {
    const findMany = jest.fn().mockResolvedValue([row]);
    const repository = new PrismaProductRepository(prismaWith({ findMany }));

    const result = await repository.findAll();

    expect(result._unsafeUnwrap()).toEqual([domainProduct]);
    expect(findMany).toHaveBeenCalledWith({
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    });
  });

  it('finds a product by id without leaking database columns', async () => {
    const findUnique = jest.fn().mockResolvedValue(row);
    const repository = new PrismaProductRepository(prismaWith({ findUnique }));

    const product = (await repository.findById(row.id))._unsafeUnwrap();

    expect(product).toEqual(domainProduct);
    expect(product).not.toHaveProperty('createdAt');
    expect(findUnique).toHaveBeenCalledWith({ where: { id: row.id } });
  });

  it('returns null when the product does not exist', async () => {
    const findUnique = jest.fn().mockResolvedValue(null);
    const repository = new PrismaProductRepository(prismaWith({ findUnique }));

    const result = await repository.findById(row.id);

    expect(result._unsafeUnwrap()).toBeNull();
  });

  it('turns a database failure into PERSISTENCE_ERROR and logs the cause', async () => {
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const findMany = jest
      .fn()
      .mockRejectedValue(new Error('connection refused'));
    const repository = new PrismaProductRepository(prismaWith({ findMany }));

    const result = await repository.findAll();

    expect(result._unsafeUnwrapErr()).toEqual({
      type: 'PERSISTENCE_ERROR',
      operation: 'products.findAll',
    });
    expect(logError).toHaveBeenCalledWith(
      'Falló products.findAll',
      expect.stringContaining('connection refused'),
    );
    logError.mockRestore();
  });

  it('also logs non-Error rejections', async () => {
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const findUnique = jest.fn().mockRejectedValue('timeout');
    const repository = new PrismaProductRepository(prismaWith({ findUnique }));

    const result = await repository.findById(row.id);

    expect(result.isErr()).toBe(true);
    expect(logError).toHaveBeenCalledWith('Falló products.findById', 'timeout');
    logError.mockRestore();
  });
});
