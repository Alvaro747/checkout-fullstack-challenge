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

    await expect(repository.findAll()).resolves.toEqual([domainProduct]);
    expect(findMany).toHaveBeenCalledWith({
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    });
  });

  it('finds a product by id without leaking database columns', async () => {
    const findUnique = jest.fn().mockResolvedValue(row);
    const repository = new PrismaProductRepository(prismaWith({ findUnique }));

    const product = await repository.findById(row.id);

    expect(product).toEqual(domainProduct);
    expect(product).not.toHaveProperty('createdAt');
    expect(findUnique).toHaveBeenCalledWith({ where: { id: row.id } });
  });

  it('returns null when the product does not exist', async () => {
    const findUnique = jest.fn().mockResolvedValue(null);
    const repository = new PrismaProductRepository(prismaWith({ findUnique }));

    await expect(repository.findById(row.id)).resolves.toBeNull();
  });
});
