import { Controller, Get, INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { ApiErrors } from './api-docs';
import { ERROR_CATALOG, ERROR_CODES } from './error-catalog';

@Controller('things')
class ThingsController {
  @Get(':id')
  @ApiErrors(['VALIDATION_ERROR', 'PRODUCT_NOT_FOUND'])
  detail() {
    return {};
  }

  @Get()
  @ApiErrors([], { rateLimited: false })
  list() {
    return [];
  }
}

type ResponseDoc = {
  description: string;
  headers?: Record<string, unknown>;
  content: {
    'application/json': {
      examples: Record<string, { value: { error: { code: string } } }>;
    };
  };
};

describe('ApiErrors', () => {
  let app: INestApplication;
  let document: OpenAPIObject;

  const responsesOf = (path: string) =>
    document.paths[path].get!.responses as Record<string, ResponseDoc>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ThingsController],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    document = SwaggerModule.createDocument(app, new DocumentBuilder().build());
  });

  afterAll(() => app.close());

  it('documents each status with one real example per error code', () => {
    const responses = responsesOf('/things/{id}');

    expect(Object.keys(responses).sort()).toEqual(['400', '404', '429', '500']);
    expect(
      responses['400'].content['application/json'].examples.VALIDATION_ERROR
        .value,
    ).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: ERROR_CATALOG.VALIDATION_ERROR.message,
        details: ERROR_CATALOG.VALIDATION_ERROR.exampleDetails,
      },
    });
    expect(responses['404'].description).toContain('PRODUCT_NOT_FOUND');
  });

  it('documents the Retry-After header on 429', () => {
    expect(responsesOf('/things/{id}')['429'].headers).toHaveProperty(
      'Retry-After',
    );
  });

  it('omits 429 for endpoints without rate limiting but always keeps 500', () => {
    expect(Object.keys(responsesOf('/things'))).toEqual(['500']);
  });
});

describe('ERROR_CATALOG', () => {
  it('defines status, message and when for every code', () => {
    for (const code of ERROR_CODES) {
      const entry = ERROR_CATALOG[code];
      expect(entry.status).toBeGreaterThanOrEqual(400);
      expect(entry.message.length).toBeGreaterThan(0);
      expect(entry.when.length).toBeGreaterThan(0);
    }
  });
});
