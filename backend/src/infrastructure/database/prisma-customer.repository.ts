import { Injectable, Logger } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import type { DomainError } from '../../domain/errors';
import type { Customer } from '../../domain/customer';
import type {
  CustomerRepository,
  NewCustomer,
} from '../../domain/repositories';
import type { Customer as CustomerRow } from '../../generated/prisma/client';
import { fromPrisma } from './persistence';
import { PrismaService } from './prisma.service';

/** Adaptador: implementa el puerto CustomerRepository con Prisma. */
@Injectable()
export class PrismaCustomerRepository implements CustomerRepository {
  private readonly logger = new Logger(PrismaCustomerRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  findOrCreate(customer: NewCustomer): ResultAsync<Customer, DomainError> {
    // upsert con update vacío: crea si no existe y, si existe, NO modifica sus datos.
    // Es atómico: dos checkouts simultáneos con el mismo email no crean duplicados.
    return fromPrisma(
      this.logger,
      'customers.findOrCreate',
      this.prisma.customer.upsert({
        where: { email: customer.email },
        update: {},
        create: customer,
      }),
    ).map(toCustomer);
  }

  findById(id: string): ResultAsync<Customer | null, DomainError> {
    return fromPrisma(
      this.logger,
      'customers.findById',
      this.prisma.customer.findUnique({ where: { id } }),
    ).map((row) => (row ? toCustomer(row) : null));
  }
}

const toCustomer = (row: CustomerRow): Customer => ({
  id: row.id,
  email: row.email,
  fullName: row.fullName,
  phoneNumber: row.phoneNumber,
});
