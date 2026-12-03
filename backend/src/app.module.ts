import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerModule } from 'nestjs-pino';
import { CreateTransaction } from './application/create-transaction';
import { GetCheckoutConfig } from './application/get-checkout-config';
import { GetTransaction } from './application/get-transaction';
import { ReconcilePendingPayments } from './application/reconcile-pending-payments';
import { SyncPaymentStatus } from './application/sync-payment-status';
import { PayTransaction } from './application/pay-transaction';
import {
  GetCustomer,
  GetDelivery,
  GetProduct,
  GetProducts,
} from './application/queries';
import {
  CUSTOMER_REPOSITORY,
  CustomerRepository,
  DELIVERY_REPOSITORY,
  DeliveryRepository,
  PAYMENT_GATEWAY,
  PaymentGateway,
  PRODUCT_REPOSITORY,
  ProductRepository,
  REFERENCE_GENERATOR,
  ReferenceGenerator,
  TRANSACTION_REPOSITORY,
  TransactionRepository,
} from './domain/ports';
import { AppConfig, validateEnv } from './infrastructure/config';
import { DatabaseModule } from './infrastructure/database/database.module';
import { PrismaCustomerRepository } from './infrastructure/database/prisma-customer.repository';
import { PrismaDeliveryRepository } from './infrastructure/database/prisma-delivery.repository';
import { PrismaProductRepository } from './infrastructure/database/prisma-product.repository';
import { PrismaTransactionRepository } from './infrastructure/database/prisma-transaction.repository';
import { PaymentReconcilerJob } from './infrastructure/jobs/payment-reconciler.job';
import { LocationsController } from './infrastructure/http/locations.controller';
import { CheckoutController } from './infrastructure/http/checkout.controller';
import {
  CustomersController,
  DeliveriesController,
} from './infrastructure/http/customers-deliveries.controller';
import { HealthController } from './infrastructure/http/health.controller';
import { ProductsController } from './infrastructure/http/products.controller';
import { TransactionsController } from './infrastructure/http/transactions.controller';
import { HttpPaymentGateway } from './infrastructure/payment-gateway/http-payment-gateway';
import { loggerParams } from './infrastructure/logging';
import { CryptoReferenceGenerator } from './infrastructure/reference-generator';

type Config = ConfigService<AppConfig, true>;
const fees = (config: Config) => config.get('fees', { infer: true });

/**
 * Composición de la app: aquí (y solo aquí) se conecta cada puerto con su adaptador.
 * Los casos de uso no conocen Nest; se construyen con useFactory.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    LoggerModule.forRoot(loggerParams()),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    ScheduleModule.forRoot(),
    DatabaseModule,
  ],
  controllers: [
    HealthController,
    ProductsController,
    CheckoutController,
    LocationsController,
    TransactionsController,
    CustomersController,
    DeliveriesController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },

    // Puertos → adaptadores
    { provide: PRODUCT_REPOSITORY, useClass: PrismaProductRepository },
    { provide: CUSTOMER_REPOSITORY, useClass: PrismaCustomerRepository },
    { provide: DELIVERY_REPOSITORY, useClass: PrismaDeliveryRepository },
    { provide: TRANSACTION_REPOSITORY, useClass: PrismaTransactionRepository },
    { provide: REFERENCE_GENERATOR, useClass: CryptoReferenceGenerator },
    {
      provide: PAYMENT_GATEWAY,
      useFactory: (config: Config) => new HttpPaymentGateway(config),
      inject: [ConfigService],
    },

    // Casos de uso
    {
      provide: GetProducts,
      useFactory: (products: ProductRepository) => new GetProducts(products),
      inject: [PRODUCT_REPOSITORY],
    },
    {
      provide: GetProduct,
      useFactory: (products: ProductRepository) => new GetProduct(products),
      inject: [PRODUCT_REPOSITORY],
    },
    {
      provide: GetCustomer,
      useFactory: (customers: CustomerRepository) => new GetCustomer(customers),
      inject: [CUSTOMER_REPOSITORY],
    },
    {
      provide: GetDelivery,
      useFactory: (deliveries: DeliveryRepository) =>
        new GetDelivery(deliveries),
      inject: [DELIVERY_REPOSITORY],
    },
    {
      provide: GetCheckoutConfig,
      useFactory: (gateway: PaymentGateway, config: Config) =>
        new GetCheckoutConfig(gateway, fees(config)),
      inject: [PAYMENT_GATEWAY, ConfigService],
    },
    {
      provide: CreateTransaction,
      useFactory: (
        products: ProductRepository,
        customers: CustomerRepository,
        transactions: TransactionRepository,
        references: ReferenceGenerator,
        config: Config,
      ) =>
        new CreateTransaction(
          products,
          customers,
          transactions,
          references,
          fees(config),
        ),
      inject: [
        PRODUCT_REPOSITORY,
        CUSTOMER_REPOSITORY,
        TRANSACTION_REPOSITORY,
        REFERENCE_GENERATOR,
        ConfigService,
      ],
    },
    {
      provide: PayTransaction,
      useFactory: (
        transactions: TransactionRepository,
        products: ProductRepository,
        customers: CustomerRepository,
        gateway: PaymentGateway,
      ) => new PayTransaction(transactions, products, customers, gateway),
      inject: [
        TRANSACTION_REPOSITORY,
        PRODUCT_REPOSITORY,
        CUSTOMER_REPOSITORY,
        PAYMENT_GATEWAY,
      ],
    },
    {
      provide: GetTransaction,
      useFactory: (transactions: TransactionRepository) =>
        new GetTransaction(transactions),
      inject: [TRANSACTION_REPOSITORY],
    },
    {
      provide: SyncPaymentStatus,
      useFactory: (
        transactions: TransactionRepository,
        gateway: PaymentGateway,
      ) => new SyncPaymentStatus(transactions, gateway),
      inject: [TRANSACTION_REPOSITORY, PAYMENT_GATEWAY],
    },
    {
      provide: ReconcilePendingPayments,
      useFactory: (
        transactions: TransactionRepository,
        sync: SyncPaymentStatus,
      ) => new ReconcilePendingPayments(transactions, sync),
      inject: [TRANSACTION_REPOSITORY, SyncPaymentStatus],
    },
    PaymentReconcilerJob,
  ],
})
export class AppModule {}
