import { Injectable } from '@nestjs/common';
import type { Product } from '../../domain/models';
import type { ProductRepository } from '../../domain/ports';
import type { Product as ProductRow } from '../../generated/prisma/client';
import { PrismaService } from './prisma.service';

/** Adaptador: implementa el puerto ProductRepository con Prisma. */
@Injectable()
export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<Product[]> {
    const rows = await this.prisma.product.findMany({
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toProduct);
  }

  async findById(id: string): Promise<Product | null> {
    const row = await this.prisma.product.findUnique({ where: { id } });
    return row ? toProduct(row) : null;
  }
}

/** La fila de la BD no sale de este archivo: el dominio solo ve su propio modelo. */
const toProduct = (row: ProductRow): Product => ({
  id: row.id,
  sku: row.sku,
  name: row.name,
  description: row.description,
  imageUrl: row.imageUrl,
  priceInCents: row.priceInCents,
  currency: row.currency,
  stock: row.stock,
});
