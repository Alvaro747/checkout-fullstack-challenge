import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { apiError } from './errors';
import { HttpExceptionFilter } from './http-exception.filter';

const run = (exception: unknown, requestId?: string) => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ id: requestId }),
    }),
  } as unknown as ArgumentsHost;

  new HttpExceptionFilter().catch(exception, host);

  const [[statusCode]] = status.mock.calls as [[number]];
  const [[body]] = json.mock.calls as [[unknown]];
  return { statusCode, body };
};

describe('HttpExceptionFilter', () => {
  let logError: jest.SpyInstance;

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('passes through exceptions that already have the catalog shape', () => {
    const exception = apiError('PRODUCT_NOT_FOUND');

    expect(run(exception)).toEqual({
      statusCode: 404,
      body: {
        error: {
          code: 'PRODUCT_NOT_FOUND',
          message: 'El producto no existe o ya no está disponible.',
        },
      },
    });
  });

  it('adds the request id to every error so it can be found in the logs', () => {
    expect(run(new NotFoundException(), 'req-12345678').body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'El recurso solicitado no existe.',
        requestId: 'req-12345678',
      },
    });
    expect(run(new Error('x'), 'req-87654321').body).toMatchObject({
      error: { code: 'INTERNAL_ERROR', requestId: 'req-87654321' },
    });
  });

  it('turns Nest 404 (unknown route) into NOT_FOUND', () => {
    expect(run(new NotFoundException('Cannot GET /api/v1/nada'))).toEqual({
      statusCode: 404,
      body: {
        error: {
          code: 'NOT_FOUND',
          message: 'El recurso solicitado no existe.',
        },
      },
    });
  });

  it('turns a plain 400 into VALIDATION_ERROR', () => {
    expect(run(new BadRequestException()).body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Revisa los datos enviados.',
      },
    });
  });

  it('turns rate limiting into TOO_MANY_REQUESTS', () => {
    const { statusCode, body } = run(new ThrottlerException());

    expect(statusCode).toBe(429);
    expect(body).toMatchObject({ error: { code: 'TOO_MANY_REQUESTS' } });
  });

  it('uses the HTTP status name for other client errors', () => {
    const { body } = run(new HttpException('x', HttpStatus.METHOD_NOT_ALLOWED));

    expect(body).toEqual({
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'No se pudo procesar la solicitud.',
      },
    });
  });

  it('handles body-parser errors (malformed JSON) as VALIDATION_ERROR', () => {
    const parseError = Object.assign(new SyntaxError('Unexpected token'), {
      status: 400,
      type: 'entity.parse.failed',
    });

    expect(run(parseError)).toEqual({
      statusCode: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Revisa los datos enviados.',
        },
      },
    });
  });

  it('handles a payload that is too large', () => {
    const { statusCode, body } = run({ status: 413 });

    expect(statusCode).toBe(413);
    expect(body).toMatchObject({ error: { code: 'PAYLOAD_TOO_LARGE' } });
  });

  it('hides unexpected errors behind INTERNAL_ERROR and logs them', () => {
    const { statusCode, body } = run(
      new Error('connection refused at 10.0.0.5'),
    );

    expect(statusCode).toBe(500);
    expect(body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Algo salió mal. Inténtalo de nuevo.',
      },
    });
    expect(JSON.stringify(body)).not.toContain('10.0.0.5');
    expect(logError).toHaveBeenCalled();
  });

  it('also handles non-Error throwables', () => {
    expect(run('boom').statusCode).toBe(500);
  });
});
