import { Injectable, Logger } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import type { DomainError } from '../../domain/errors';
import type { Product } from '../../domain/product';
import type { ProductRepository } from '../../domain/repositories';
import type { Product as ProductRow } from '../../generated/prisma/client';
import { fromPrisma } from './persistence';
import { PrismaService } from './prisma.service';

/** Adaptador: implementa el puerto ProductRepository con Prisma. */
@Injectable()
export class PrismaProductRepository implements ProductRepository {
  private readonly logger = new Logger(PrismaProductRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  findAll(): ResultAsync<Product[], DomainError> {
    return fromPrisma(
      this.logger,
      'products.findAll',
      this.prisma.product.findMany({
        orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
      }),
    ).map((rows) => rows.map(toProduct));
  }

  findById(id: string): ResultAsync<Product | null, DomainError> {
    return fromPrisma(
      this.logger,
      'products.findById',
      this.prisma.product.findUnique({ where: { id } }),
    ).map((row) => (row ? toProduct(row) : null));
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
