import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { okAsync } from 'neverthrow';
import request from 'supertest';
import { App } from 'supertest/types';
import { PaymentReconcilerJob } from '../src/infrastructure/jobs/payment-reconciler.job';
import { AppModule } from '../src/app.module';
import {
  aProduct,
  FakeGateway,
  InMemoryCustomers,
  InMemoryDeliveries,
  InMemoryProducts,
  InMemoryStore,
  InMemoryTransactions,
  SequentialReferences,
} from '../src/application/testing/fakes';
import { PAYMENT_GATEWAY } from '../src/domain/payment-gateway';
import { REFERENCE_GENERATOR } from '../src/domain/reference-generator';
import {
  CUSTOMER_REPOSITORY,
  DELIVERY_REPOSITORY,
  PRODUCT_REPOSITORY,
  TRANSACTION_REPOSITORY,
} from '../src/domain/repositories';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { configureApp } from '../src/infrastructure/http/app-setup';

const grinder = aProduct({
  id: '3f1c2a9e-8d4b-4c1e-9a7f-2b6d5e4c3a21',
  stock: 3,
});

const checkoutBody = (quantity = 1) => ({
  productId: grinder.id,
  quantity,
  customer: {
    email: ' Ana@Correo.CO ',
    fullName: 'Ana Gómez',
    phoneNumber: '300 123 4567',
  },
  delivery: {
    addressLine: 'Cl. 10 #5-20, apto 301',
    city: 'Medellín',
    region: 'Antioquia',
  },
});

const paymentBody = {
  cardToken: 'tok_stagtest_5113_abc',
  installments: 1,
  acceptanceToken: 'acc_tok',
  personalAuthToken: 'auth_tok',
};

interface TxBody {
  id: string;
  reference: string;
  status: string;
  customerId: string;
  delivery: { id: string; status: string };
}

// App completa (módulos, guardas, pipes, filtro, Swagger) con la BD y la pasarela reemplazadas por dobles en memoria.
describe('API (e2e)', () => {
  let app: INestApplication<App>;
  let store: InMemoryStore;
  let gateway: FakeGateway;

  beforeAll(async () => {
    store = new InMemoryStore().withProducts(grinder);
    gateway = new FakeGateway();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $queryRaw: jest.fn().mockResolvedValue([1]) })
      .overrideProvider(PRODUCT_REPOSITORY)
      .useValue(new InMemoryProducts(store))
      .overrideProvider(CUSTOMER_REPOSITORY)
      .useValue(new InMemoryCustomers(store))
      .overrideProvider(DELIVERY_REPOSITORY)
      .useValue(new InMemoryDeliveries(store))
      .overrideProvider(TRANSACTION_REPOSITORY)
      .useValue(new InMemoryTransactions(store))
      .overrideProvider(REFERENCE_GENERATOR)
      .useValue(new SequentialReferences())
      .overrideProvider(PAYMENT_GATEWAY)
      .useValue(gateway)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('GET /api/v1/health responds ok', () =>
    http()
      .get('/api/v1/health')
      .expect(200)
      .expect({ status: 'ok', database: 'up' }));

  it('GET /api/v1/products and /products/:id/stock', async () => {
    await http()
      .get('/api/v1/products')
      .expect(200)
      .expect((res) => expect(res.body).toHaveLength(1));
    await http()
      .get(`/api/v1/products/${grinder.id}/stock`)
      .expect(200)
      .expect({ productId: grinder.id, stock: 3, available: true });
  });

  it('GET /api/v1/locations lists the DIVIPOLA and can be cached', () =>
    http()
      .get('/api/v1/locations')
      .expect(200)
      .expect('Cache-Control', 'public, max-age=86400')
      .expect((res) => {
        const list = res.body as { name: string; cities: unknown[] }[];
        expect(list).toHaveLength(33);
        expect(list.find((d) => d.name === 'Antioquia')?.cities).toContainEqual(
          { code: '05001', name: 'Medellín' },
        );
      }));

  it('POST /api/v1/transactions rejects a city outside its department', () =>
    http()
      .post('/api/v1/transactions')
      .send({
        ...checkoutBody(),
        delivery: { ...checkoutBody().delivery, city: 'Cali' },
      })
      .expect(400)
      .expect((res) =>
        expect(
          (res.body as { error: { details: { fields: unknown[] } } }).error
            .details.fields,
        ).toContainEqual({
          field: 'delivery.city',
          message:
            'city debe ser un municipio del departamento (ver GET /locations)',
        }),
      ));

  it('GET /api/v1/checkout/config', () =>
    http()
      .get('/api/v1/checkout/config')
      .expect(200)
      .expect((res) =>
        expect(res.body).toMatchObject({
          currency: 'COP',
          fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1000000 },
          publicKey: 'pub_test_123',
          cardTokenizationUrl: 'https://sandbox.example.com/v1/tokens/cards',
        }),
      ));

  it('full purchase: create → pay (202) → the server closes it → GET shows APPROVED and stock updated', async () => {
    const created = await http()
      .post('/api/v1/transactions')
      .send(checkoutBody())
      .expect(201);
    const tx = created.body as TxBody;
    expect(tx).toMatchObject({ reference: 'TX-TEST0001', status: 'PENDING' });

    const paid = await http()
      .post(`/api/v1/transactions/${tx.id}/payment`)
      .send(paymentBody)
      .expect(202);
    expect(paid.body).toMatchObject({
      status: 'PENDING',
      paymentStarted: true,
    });
    expect(gateway.charges.at(-1)).toMatchObject({
      reference: 'TX-TEST0001',
      amountInCents: 20_290_000,
      customerEmail: 'ana@correo.co',
    });

    gateway.lookupReply = () =>
      okAsync(gateway.payment({ status: 'APPROVED' }));
    // El GET solo lee: mientras el servidor no haga su ronda, sigue PENDING.
    await http()
      .get(`/api/v1/transactions/${tx.id}`)
      .expect(200)
      .expect((res) => expect(res.body).toMatchObject({ status: 'PENDING' }));

    expect(await app.get(PaymentReconcilerJob).runOnce()).toBe(true);
    const final = await http().get(`/api/v1/transactions/${tx.id}`).expect(200);
    expect(final.body).toMatchObject({
      status: 'APPROVED',
      card: { brand: 'VISA', lastFour: '4242' },
      delivery: { status: 'ASSIGNED' },
    });

    await http()
      .get(`/api/v1/products/${grinder.id}/stock`)
      .expect(200)
      .expect((res) => expect(res.body).toMatchObject({ stock: 2 }));

    await http()
      .get(`/api/v1/customers/${tx.customerId}`)
      .expect(200)
      .expect((res) =>
        expect(res.body).toMatchObject({
          email: 'a**@correo.co',
          phoneNumber: '******4567',
        }),
      );
    await http()
      .get(`/api/v1/deliveries/${tx.delivery.id}`)
      .expect(200)
      .expect((res) => expect(res.body).toMatchObject({ status: 'ASSIGNED' }));
  });

  it('paying a finished transaction answers 409 TRANSACTION_NOT_PENDING', async () => {
    const tx = [...store.transactions.values()][0];

    await http()
      .post(`/api/v1/transactions/${tx.id}/payment`)
      .send(paymentBody)
      .expect(409)
      .expect((res) =>
        expect(res.body).toEqual({
          error: {
            code: 'TRANSACTION_NOT_PENDING',
            message: 'La transacción ya terminó y no se puede volver a pagar.',
            details: { status: 'APPROVED' },
            requestId: expect.any(String) as unknown,
          },
        }),
      );
  });

  it('asking for more units than available answers 409 OUT_OF_STOCK', () =>
    http()
      .post('/api/v1/transactions')
      .send(checkoutBody(3))
      .expect(409)
      .expect((res) =>
        expect(res.body).toMatchObject({
          error: {
            code: 'OUT_OF_STOCK',
            details: { available: 2, requested: 3 },
          },
        }),
      ));

  it('an invalid checkout answers 400 VALIDATION_ERROR with every field', async () => {
    const res = await http()
      .post('/api/v1/transactions')
      .send({
        ...checkoutBody(),
        quantity: 0,
        customer: { email: 'x', fullName: 'A', phoneNumber: '123' },
        priceInCents: 1,
      })
      .expect(400);
    const fields = (
      res.body as { error: { details: { fields: { field: string }[] } } }
    ).error.details.fields.map((f) => f.field);

    expect(fields).toEqual(
      expect.arrayContaining([
        'priceInCents',
        'quantity',
        'customer.email',
        'customer.fullName',
        'customer.phoneNumber',
      ]),
    );
  });

  it('GET /api/v1/products/:id responds VALIDATION_ERROR for a non-UUID id', () =>
    http()
      .get('/api/v1/products/123')
      .expect(400)
      .expect((res) =>
        expect(res.body).toEqual({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Revisa los datos enviados.',
            details: {
              fields: [{ field: 'id', message: 'id debe ser un UUID v4.' }],
            },
            requestId: expect.any(String) as unknown,
          },
        }),
      ));

  it('traces every request: X-Request-Id in the response and in the error body', async () => {
    const res = await http()
      .get('/api/v1/products/00000000-0000-4000-8000-000000000000')
      .set('X-Request-Id', 'trace-e2e-0001')
      .expect(404);

    expect(res.headers['x-request-id']).toBe('trace-e2e-0001');
    expect(res.body).toMatchObject({
      error: { code: 'PRODUCT_NOT_FOUND', requestId: 'trace-e2e-0001' },
    });

    const generated = await http().get('/api/v1/products').expect(200);
    expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('GET /api/v1/products/:id responds PRODUCT_NOT_FOUND for an unknown id', () =>
    http()
      .get('/api/v1/products/00000000-0000-4000-8000-000000000000')
      .expect(404)
      .expect((res) =>
        expect(res.body).toMatchObject({
          error: { code: 'PRODUCT_NOT_FOUND' },
        }),
      ));

  it('writes are limited to 10 per minute', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await http().post('/api/v1/transactions').send({});
      codes.push(res.status);
    }
    expect(codes).toContain(429);
  });
});
