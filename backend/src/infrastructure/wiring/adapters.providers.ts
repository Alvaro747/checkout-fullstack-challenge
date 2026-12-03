import type { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PAYMENT_GATEWAY } from '../../domain/payment-gateway';
import { REFERENCE_GENERATOR } from '../../domain/reference-generator';
import {
  CUSTOMER_REPOSITORY,
  DELIVERY_REPOSITORY,
  PRODUCT_REPOSITORY,
  TRANSACTION_REPOSITORY,
} from '../../domain/repositories';
import type { AppConfig } from '../config';
import { PrismaCustomerRepository } from '../database/prisma-customer.repository';
import { PrismaDeliveryRepository } from '../database/prisma-delivery.repository';
import { PrismaProductRepository } from '../database/prisma-product.repository';
import { PrismaTransactionRepository } from '../database/prisma-transaction.repository';
import { HttpPaymentGateway } from '../payment-gateway/http-payment-gateway';
import { CryptoReferenceGenerator } from '../reference-generator';

/** Tarifas fijas por compra (variables de entorno), como valor inyectable. */
export const FEES = Symbol('Fees');

/** Cada puerto del dominio con su adaptador. Cambiar de tecnología es cambiar solo esta lista. */
export const adapterProviders: Provider[] = [
  { provide: PRODUCT_REPOSITORY, useClass: PrismaProductRepository },
  { provide: CUSTOMER_REPOSITORY, useClass: PrismaCustomerRepository },
  { provide: DELIVERY_REPOSITORY, useClass: PrismaDeliveryRepository },
  { provide: TRANSACTION_REPOSITORY, useClass: PrismaTransactionRepository },
  { provide: REFERENCE_GENERATOR, useClass: CryptoReferenceGenerator },
  {
    provide: PAYMENT_GATEWAY,
    useFactory: (config: ConfigService<AppConfig, true>) =>
      new HttpPaymentGateway(config),
    inject: [ConfigService],
  },
  {
    provide: FEES,
    useFactory: (config: ConfigService<AppConfig, true>): AppConfig['fees'] =>
      config.get<AppConfig['fees']>('fees'),
    inject: [ConfigService],
  },
];
