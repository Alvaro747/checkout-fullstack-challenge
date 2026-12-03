import { Injectable, Logger } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import type { DomainError } from '../../domain/errors';
import type { Delivery } from '../../domain/delivery';
import type { DeliveryRepository } from '../../domain/repositories';
import { toDelivery } from './delivery.mapper';
import { fromPrisma } from './persistence';
import { PrismaService } from './prisma.service';

/** Adaptador: implementa el puerto DeliveryRepository con Prisma. */
@Injectable()
export class PrismaDeliveryRepository implements DeliveryRepository {
  private readonly logger = new Logger(PrismaDeliveryRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): ResultAsync<Delivery | null, DomainError> {
    return fromPrisma(
      this.logger,
      'deliveries.findById',
      this.prisma.delivery.findUnique({ where: { id } }),
    ).map((row) => (row ? toDelivery(row) : null));
  }
}
