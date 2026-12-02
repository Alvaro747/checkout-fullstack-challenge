import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { okAsync } from 'neverthrow';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import type { Product } from '../src/domain/models';
import { PRODUCT_REPOSITORY, ProductRepository } from '../src/domain/ports';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { configureApp } from '../src/infrastructure/http/app-setup';

const grinder: Product = {
  id: '3f1c2a9e-8d4b-4c1e-9a7f-2b6d5e4c3a21',
  sku: 'MOL-CER-01',
  name: 'Molino manual cerámico',
  description: 'Muelas cerámicas.',
  imageUrl: '/images/products/molino-manual.webp',
  priceInCents: 18_990_000,
  currency: 'COP',
  stock: 12,
};

const inMemoryProducts: ProductRepository = {
  findAll: () => okAsync([grinder]),
  findById: (id) => okAsync(id === grinder.id ? grinder : null),
};

// App completa (módulos, guardas, filtros, pipes) con la BD reemplazada por dobles en memoria.
describe('API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      PAYMENT_API_URL: 'https://sandbox.example.com/v1',
      PAYMENT_PUBLIC_KEY: 'pub_test',
      PAYMENT_PRIVATE_KEY: 'prv_test',
      PAYMENT_INTEGRITY_KEY: 'test_integrity',
      BASE_FEE_IN_CENTS: '300000',
      DELIVERY_FEE_IN_CENTS: '1000000',
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $queryRaw: jest.fn().mockResolvedValue([1]) })
      .overrideProvider(PRODUCT_REPOSITORY)
      .useValue(inMemoryProducts)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('GET /api/v1/health responds ok', () =>
    request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect({ status: 'ok', database: 'up' }));

  it('GET /api/v1/products lists products with stock', () =>
    request(app.getHttpServer())
      .get('/api/v1/products')
      .expect(200)
      .expect([grinder]));

  it('GET /api/v1/products/:id returns one product', () =>
    request(app.getHttpServer())
      .get(`/api/v1/products/${grinder.id}`)
      .expect(200)
      .expect(grinder));

  it('GET /api/v1/products/:id responds PRODUCT_NOT_FOUND for an unknown id', () =>
    request(app.getHttpServer())
      .get('/api/v1/products/00000000-0000-4000-8000-000000000000')
      .expect(404)
      .expect({
        error: {
          code: 'PRODUCT_NOT_FOUND',
          message: 'El producto no existe o ya no está disponible.',
        },
      }));

  it('GET /api/v1/products/:id responds VALIDATION_ERROR for a non-UUID id', () =>
    request(app.getHttpServer())
      .get('/api/v1/products/123')
      .expect(400)
      .expect({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Revisa los datos enviados.',
          details: {
            fields: [{ field: 'id', message: 'id debe ser un UUID v4.' }],
          },
        },
      }));
});
