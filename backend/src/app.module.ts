import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { GetProduct, GetProducts } from './application/queries';
import { PRODUCT_REPOSITORY, ProductRepository } from './domain/ports';
import { validateEnv } from './infrastructure/config';
import { DatabaseModule } from './infrastructure/database/database.module';
import { PrismaProductRepository } from './infrastructure/database/prisma-product.repository';
import { HealthController } from './infrastructure/http/health.controller';
import { ProductsController } from './infrastructure/http/products.controller';

/**
 * Composición de la app: aquí (y solo aquí) se conecta cada puerto con su adaptador.
 * Los casos de uso no conocen Nest; se construyen con useFactory.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    DatabaseModule,
  ],
  controllers: [HealthController, ProductsController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: PRODUCT_REPOSITORY, useClass: PrismaProductRepository },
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
  ],
})
export class AppModule {}
