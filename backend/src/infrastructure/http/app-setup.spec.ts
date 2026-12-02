import { Body, Controller, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Type } from 'class-transformer';
import { IsEmail, IsInt, Min, ValidateNested } from 'class-validator';
import request from 'supertest';
import type { App } from 'supertest/types';
import { configureApp } from './app-setup';

class CustomerDto {
  @IsEmail()
  email!: string;
}

class OrderDto {
  @IsInt()
  @Min(1)
  quantity!: number;

  @ValidateNested()
  @Type(() => CustomerDto)
  customer!: CustomerDto;
}

@Controller('orders')
class OrdersTestController {
  @Post()
  create(@Body() body: OrderDto) {
    return body;
  }
}

describe('configureApp', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [OrdersTestController],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('serves routes under /api/v1 with security headers (helmet)', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send({ quantity: 1, customer: { email: 'ana@correo.co' } })
      .expect(201);

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['strict-transport-security']).toBeDefined();
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('rejects invalid nested bodies with VALIDATION_ERROR and dotted field paths', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send({ quantity: 0, customer: { email: 'no-es-email' } })
      .expect(400);

    const body = response.body as {
      error: { code: string; details: { fields: { field: string }[] } };
    };
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details.fields.map((f) => f.field)).toEqual([
      'quantity',
      'customer.email',
    ]);
  });

  it('rejects unknown fields (forbidNonWhitelisted)', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send({
        quantity: 1,
        customer: { email: 'ana@correo.co' },
        priceInCents: 1,
      })
      .expect(400);

    expect(JSON.stringify(response.body)).toContain('priceInCents');
  });

  it('answers malformed JSON with VALIDATION_ERROR instead of 500', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Content-Type', 'application/json')
      .send('{ "quantity": ')
      .expect(400)
      .expect({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Revisa los datos enviados.',
        },
      });
  });

  it('answers unknown routes with NOT_FOUND in the catalog shape', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/nada')
      .expect(404)
      .expect({
        error: {
          code: 'NOT_FOUND',
          message: 'El recurso solicitado no existe.',
        },
      });
  });

  it('publishes the OpenAPI document for Swagger and Postman', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);

    expect((response.body as { info: { title: string } }).info.title).toBe(
      'Checkout API',
    );
  });
});
