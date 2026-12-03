import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { validateEnv } from './infrastructure/config';
import { DatabaseModule } from './infrastructure/database/database.module';
import { CheckoutController } from './infrastructure/http/checkout.controller';
import {
  CustomersController,
  DeliveriesController,
} from './infrastructure/http/customers-deliveries.controller';
import { HealthController } from './infrastructure/http/health.controller';
import { LocationsController } from './infrastructure/http/locations.controller';
import { ProductsController } from './infrastructure/http/products.controller';
import { TransactionsController } from './infrastructure/http/transactions.controller';
import { PaymentReconcilerJob } from './infrastructure/jobs/payment-reconciler.job';
import { loggerParams } from './infrastructure/logging';
import { adapterProviders } from './infrastructure/wiring/adapters.providers';
import { useCaseProviders } from './infrastructure/wiring/use-cases.providers';

/**
 * Raíz de composición: la configuración transversal, los adaptadores de entrada (controllers y
 * el job programado) y el cableado de puertos y casos de uso (ver infrastructure/wiring).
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
    ...adapterProviders,
    ...useCaseProviders,
    PaymentReconcilerJob,
  ],
})
export class AppModule {}
