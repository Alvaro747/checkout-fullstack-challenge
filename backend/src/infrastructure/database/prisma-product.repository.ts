import { Injectable, Logger } from '@nestjs/common';
import { ResultAsync } from 'neverthrow';
import { DomainError, persistenceError } from '../../domain/errors';
import type { Product } from '../../domain/models';
import type { ProductRepository } from '../../domain/ports';
import type { Product as ProductRow } from '../../generated/prisma/client';
import { PrismaService } from './prisma.service';

/** Adaptador: implementa el puerto ProductRepository con Prisma. */
@Injectable()
export class PrismaProductRepository implements ProductRepository {
  private readonly logger = new Logger(PrismaProductRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  findAll(): ResultAsync<Product[], DomainError> {
    return this.run(
      'products.findAll',
      this.prisma.product.findMany({
        orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
      }),
    ).map((rows) => rows.map(toProduct));
  }

  findById(id: string): ResultAsync<Product | null, DomainError> {
    return this.run(
      'products.findById',
      this.prisma.product.findUnique({ where: { id } }),
    ).map((row) => (row ? toProduct(row) : null));
  }

  /** Convierte un fallo de Prisma en PERSISTENCE_ERROR; el detalle técnico solo va al log. */
  private run<T>(
    operation: string,
    query: Promise<T>,
  ): ResultAsync<T, DomainError> {
    return ResultAsync.fromPromise(query, (cause) => {
      this.logger.error(
        `Falló ${operation}`,
        cause instanceof Error ? cause.stack : String(cause),
      );
      return persistenceError(operation);
    });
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
