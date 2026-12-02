import type { IncomingMessage, ServerResponse } from 'node:http';
import { Writable } from 'node:stream';
import pino from 'pino';
import type { Options } from 'pino-http';
import { loggerParams, REDACTED, requestIdFrom } from './logging';

const httpOptions = (env: NodeJS.ProcessEnv = { NODE_ENV: 'production' }) =>
  loggerParams(env).pinoHttp as Options;

const request = (headers: Record<string, string> = {}, url = '/api/v1/x') =>
  ({ headers, url, method: 'GET' }) as unknown as IncomingMessage;

/** Logger real de pino con la misma redacción que usa la app, escribiendo en memoria. */
const capture = () => {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(chunk.toString());
      done();
    },
  });
  const logger = pino({ redact: httpOptions().redact }, stream);
  return { logger, output: () => lines.join('') };
};

describe('requestIdFrom', () => {
  it('reuses a safe X-Request-Id sent by the client', () => {
    expect(requestIdFrom(request({ 'x-request-id': 'abc-123_XYZ.9' }))).toBe(
      'abc-123_XYZ.9',
    );
  });

  it("uses CloudFront's X-Amz-Cf-Id so logs can be matched with CloudFront's", () => {
    const cfId = 'Tl2E6k8vH0xQ_ab12CD34ef==';
    expect(requestIdFrom(request({ 'x-amz-cf-id': cfId }))).toBe(cfId);
  });

  it('ignores unsafe ids (log injection) and generates a new UUID', () => {
    const id = requestIdFrom(
      request({ 'x-request-id': 'fake\n{"level":"error"}' }),
    );
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('generates a UUID when there is no id', () => {
    expect(requestIdFrom(request())).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('loggerParams', () => {
  it('logs JSON in production, pretty in development and nothing in tests', () => {
    expect(httpOptions({ NODE_ENV: 'production' }).transport).toBeUndefined();
    expect(httpOptions({ NODE_ENV: 'development' }).transport).toMatchObject({
      target: 'pino-pretty',
    });
    expect(httpOptions({ NODE_ENV: 'test' }).level).toBe('silent');
    expect(httpOptions({ NODE_ENV: 'production' }).level).toBe('info');
    expect(httpOptions({ LOG_LEVEL: 'debug' }).level).toBe('debug');
  });

  it('returns the request id in the X-Request-Id header', () => {
    const setHeader = jest.fn();
    const id = (
      httpOptions().genReqId as (
        req: IncomingMessage,
        res: ServerResponse,
      ) => string
    )(request({ 'x-request-id': 'req-12345678' }), {
      setHeader,
    } as unknown as ServerResponse);

    expect(id).toBe('req-12345678');
    expect(setHeader).toHaveBeenCalledWith('X-Request-Id', 'req-12345678');
  });

  it('logs only method, url and status of each request: never headers or body', () => {
    const { req, res } = httpOptions().serializers as Record<
      string,
      (value: unknown) => unknown
    >;

    expect(
      req({
        id: 'r1',
        method: 'POST',
        url: '/api/v1/transactions',
        headers: { authorization: 'Bearer x' },
        body: { email: 'a@b.co' },
      }),
    ).toEqual({ id: 'r1', method: 'POST', url: '/api/v1/transactions' });
    expect(res({ statusCode: 201, headers: { 'set-cookie': 'x' } })).toEqual({
      statusCode: 201,
    });
  });

  it('uses the level that matches the status code', () => {
    const level = httpOptions().customLogLevel as (
      req: IncomingMessage,
      res: ServerResponse,
      error?: Error,
    ) => string;
    const res = (statusCode: number) =>
      ({ statusCode }) as unknown as ServerResponse;

    expect(level(request(), res(200))).toBe('info');
    expect(level(request(), res(409))).toBe('warn');
    expect(level(request(), res(500))).toBe('error');
    expect(level(request(), res(200), new Error('boom'))).toBe('error');
  });

  it('writes access messages as "METHOD url → status"', () => {
    const options = httpOptions();
    const res = { statusCode: 404 } as unknown as ServerResponse;
    const req = request({}, '/api/v1/nada');

    expect(
      (options.customSuccessMessage as (...a: unknown[]) => string)(
        req,
        res,
        3,
      ),
    ).toBe('GET /api/v1/nada → 404');
    expect(
      (options.customErrorMessage as (...a: unknown[]) => string)(
        req,
        res,
        new Error('x'),
      ),
    ).toBe('GET /api/v1/nada → 404');
  });

  it('does not log the health checks (noise)', () => {
    const autoLogging = httpOptions().autoLogging as {
      ignore: (req: IncomingMessage) => boolean;
    };

    expect(autoLogging.ignore(request({}, '/api/v1/health'))).toBe(true);
    expect(autoLogging.ignore(request({}, '/api/v1/products'))).toBe(false);
    expect(
      autoLogging.ignore({ headers: {} } as unknown as IncomingMessage),
    ).toBe(false);
  });
});

describe('redaction of sensitive data', () => {
  const secrets = {
    cardToken: 'tok_stagtest_5113_SECRETCARD',
    acceptanceToken: 'eyJ.acceptance.SECRET',
    personalAuthToken: 'eyJ.personal.SECRET',
    email: 'ana.secreta@correo.co',
    phoneNumber: '3009998877',
    privateKey: 'prv_stagtest_SECRETKEY',
    integrityKey: 'stagtest_integrity_SECRET',
    signature: 'f1e2d3SECRETSIGNATURE',
    password: 'p4ssw0rdSECRET',
    fullName: 'Nombre Secreto',
    addressLine: 'Calle Secreta 123',
  };

  it.each([
    ['at the top level', secrets],
    ['one level deep', { body: secrets }],
    ['two levels deep', { req: { body: secrets } }],
    ['three levels deep', { a: { b: { c: secrets } } }],
  ])(
    'never writes card tokens, keys or personal data %s',
    (_depth, payload) => {
      const { logger, output } = capture();

      logger.info(payload, 'evento');

      const written = output();
      for (const value of Object.values(secrets)) {
        expect(written).not.toContain(value);
      }
      expect(written).toContain(REDACTED);
    },
  );

  it('redacts the Authorization header and the gateway snake_case fields', () => {
    const { logger, output } = capture();

    logger.info({
      req: { headers: { authorization: 'Bearer prv_SECRET' } },
      gateway: {
        customer_email: 'x@secreto.co',
        acceptance_token: 'tok_SECRET_A',
        accept_personal_auth: 'tok_SECRET_B',
      },
    });

    const written = output();
    expect(written).not.toMatch(
      /prv_SECRET|x@secreto|tok_SECRET_A|tok_SECRET_B/,
    );
  });

  it('keeps the useful, non-sensitive fields', () => {
    const { logger, output } = capture();

    logger.info({
      event: 'transaction.finalized',
      reference: 'TX-8F2K91QZ',
      status: 'APPROVED',
      totalAmountInCents: 20_290_000,
    });

    expect(JSON.parse(output())).toMatchObject({
      event: 'transaction.finalized',
      reference: 'TX-8F2K91QZ',
      status: 'APPROVED',
      totalAmountInCents: 20_290_000,
    });
  });
});
