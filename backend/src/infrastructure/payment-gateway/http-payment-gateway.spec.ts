import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { AppConfig } from '../config';
import {
  ACCEPTANCE_TTL_MS,
  HttpPaymentGateway,
  TIMEOUTS,
  validationMessages,
} from './http-payment-gateway';

const settings: AppConfig['payment'] = {
  apiUrl: 'https://sandbox.example.com/v1',
  publicKey: 'pub_test_123',
  privateKey: 'prv_test_456',
  integrityKey: 'test_integrity_789',
};

const config = {
  get: () => settings,
} as unknown as ConfigService<AppConfig, true>;

const reply = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
    }),
  );

/** Respuesta real del sandbox al crear un cobro (recortada). */
const gatewayTransaction = (status = 'PENDING') => ({
  data: {
    id: '15113-1796175323-68316',
    status,
    status_message: null,
    reference: 'TX-8F2K91QZ',
    payment_method: {
      type: 'CARD',
      extra: { bin: '424242', brand: 'VISA', last_four: '4242' },
      installments: 1,
    },
  },
});

const chargeRequest = {
  reference: 'TX-8F2K91QZ',
  amountInCents: 20_290_000,
  currency: 'COP',
  customerEmail: 'ana@correo.co',
  cardToken: 'tok_test_4242',
  installments: 1,
  acceptanceToken: 'acc_tok',
  personalAuthToken: 'auth_tok',
};

describe('HttpPaymentGateway', () => {
  let fetchMock: jest.SpyInstance;
  let now = 0;
  let gateway: HttpPaymentGateway;

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    now = 1_000_000;
    gateway = new HttpPaymentGateway(config, () => now);
  });

  afterEach(() => jest.restoreAllMocks());

  const lastCall = () => {
    const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
    return {
      url,
      init,
      headers: init.headers as Record<string, string>,
      body: init.body ? (JSON.parse(init.body as string) as unknown) : null,
    };
  };

  it('exposes the public key and the card tokenization url', () => {
    expect(gateway.publicKey()).toBe('pub_test_123');
    expect(gateway.cardTokenizationUrl()).toBe(
      'https://sandbox.example.com/v1/tokens/cards',
    );
  });

  describe('getAcceptance', () => {
    const merchant = {
      data: {
        presigned_acceptance: {
          acceptance_token: 'acc_tok',
          permalink: 'https://example.com/terminos.pdf',
          type: 'END_USER_POLICY',
        },
        presigned_personal_data_auth: {
          acceptance_token: 'auth_tok',
          permalink: 'https://example.com/datos.pdf',
          type: 'PERSONAL_DATA_AUTH',
        },
      },
    };

    it('reads both acceptance tokens from the merchant endpoint', async () => {
      fetchMock.mockImplementation(() => reply(200, merchant));

      const result = await gateway.getAcceptance();

      expect(result._unsafeUnwrap()).toEqual({
        acceptanceToken: 'acc_tok',
        acceptancePermalink: 'https://example.com/terminos.pdf',
        personalAuthToken: 'auth_tok',
        personalAuthPermalink: 'https://example.com/datos.pdf',
      });
      expect(lastCall().url).toBe(
        'https://sandbox.example.com/v1/merchants/pub_test_123',
      );
      expect(lastCall().headers).not.toHaveProperty('Authorization');
    });

    it('caches the tokens and refreshes them after the TTL', async () => {
      fetchMock.mockImplementation(() => reply(200, merchant));

      await gateway.getAcceptance();
      await gateway.getAcceptance();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      now += ACCEPTANCE_TTL_MS + 1;
      await gateway.getAcceptance();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('is unavailable when a token is missing', async () => {
      fetchMock.mockImplementation(() =>
        reply(200, { data: { presigned_acceptance: {} } }),
      );

      expect((await gateway.getAcceptance())._unsafeUnwrapErr()).toEqual({
        type: 'PAYMENT_GATEWAY_UNAVAILABLE',
      });
    });

    it('is unavailable on a non-200 answer', async () => {
      fetchMock.mockImplementation(() => reply(500, {}));

      expect((await gateway.getAcceptance()).isErr()).toBe(true);
    });
  });

  describe('charge', () => {
    it('sends the signed charge with the private key and both acceptances', async () => {
      fetchMock.mockImplementation(() => reply(201, gatewayTransaction()));

      await gateway.charge(chargeRequest);

      const { url, init, headers, body } = lastCall();
      expect(url).toBe('https://sandbox.example.com/v1/transactions');
      expect(init.method).toBe('POST');
      expect(headers.Authorization).toBe('Bearer prv_test_456');
      expect(body).toEqual({
        amount_in_cents: 20_290_000,
        currency: 'COP',
        customer_email: 'ana@correo.co',
        reference: 'TX-8F2K91QZ',
        signature: createHash('sha256')
          .update('TX-8F2K91QZ20290000COPtest_integrity_789')
          .digest('hex'),
        acceptance_token: 'acc_tok',
        accept_personal_auth: 'auth_tok',
        payment_method: {
          type: 'CARD',
          token: 'tok_test_4242',
          installments: 1,
        },
      });
    });

    it('uses a timeout below the CloudFront origin limit', async () => {
      fetchMock.mockImplementation(() => reply(201, gatewayTransaction()));

      await gateway.charge(chargeRequest);

      expect(lastCall().init.signal).toBeInstanceOf(AbortSignal);
      expect(TIMEOUTS.charge).toBeLessThan(30_000);
    });

    it('maps the gateway answer to the domain (id, status and visible card data)', async () => {
      fetchMock.mockImplementation(() => reply(201, gatewayTransaction()));

      expect((await gateway.charge(chargeRequest))._unsafeUnwrap()).toEqual({
        gatewayTransactionId: '15113-1796175323-68316',
        status: 'PENDING',
        statusMessage: null,
        card: { brand: 'VISA', lastFour: '4242' },
      });
    });

    it('maps a 422 to PAYMENT_DATA_REJECTED with flattened messages', async () => {
      fetchMock.mockImplementation(() =>
        reply(422, {
          error: {
            type: 'INPUT_VALIDATION_ERROR',
            messages: {
              payment_method: { messages: { token: ['Formato inválido'] } },
            },
          },
        }),
      );

      expect((await gateway.charge(chargeRequest))._unsafeUnwrapErr()).toEqual({
        type: 'PAYMENT_DATA_REJECTED',
        gatewayMessages: ['payment_method.token: Formato inválido'],
      });
    });

    it('treats the HTML page of a CloudFront 504 as unavailable', async () => {
      fetchMock.mockImplementation(() =>
        reply(
          504,
          '<!DOCTYPE HTML><TITLE>ERROR: The request could not be satisfied</TITLE>',
        ),
      );

      expect((await gateway.charge(chargeRequest))._unsafeUnwrapErr()).toEqual({
        type: 'PAYMENT_GATEWAY_UNAVAILABLE',
      });
    });

    it('treats a timeout or network failure as unavailable', async () => {
      fetchMock.mockImplementation(() =>
        Promise.reject(
          new DOMException('The operation timed out', 'TimeoutError'),
        ),
      );

      expect((await gateway.charge(chargeRequest))._unsafeUnwrapErr()).toEqual({
        type: 'PAYMENT_GATEWAY_UNAVAILABLE',
      });
    });

    it('treats a 2xx without a transaction id as unavailable', async () => {
      fetchMock.mockImplementation(() => reply(201, { data: {} }));

      expect((await gateway.charge(chargeRequest)).isErr()).toBe(true);
    });

    it('treats an unexpected rejection value as unavailable too', async () => {
      // A propósito: algunas librerías rechazan con un string en vez de un Error.
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      fetchMock.mockImplementation(() => Promise.reject('socket hang up'));

      expect((await gateway.charge(chargeRequest)).isErr()).toBe(true);
    });
  });

  describe('getTransaction', () => {
    it('reads the current status by gateway id without the private key', async () => {
      fetchMock.mockImplementation(() =>
        reply(200, gatewayTransaction('APPROVED')),
      );

      const result = await gateway.getTransaction('15113-1796175323-68316');

      expect(result._unsafeUnwrap()?.status).toBe('APPROVED');
      expect(lastCall().url).toBe(
        'https://sandbox.example.com/v1/transactions/15113-1796175323-68316',
      );
      expect(lastCall().headers).not.toHaveProperty('Authorization');
    });

    it('returns null on 404', async () => {
      fetchMock.mockImplementation(() =>
        reply(404, { error: { type: 'NOT_FOUND_ERROR' } }),
      );

      expect((await gateway.getTransaction('x'))._unsafeUnwrap()).toBeNull();
    });

    it('keeps an unknown status as PENDING instead of closing it', async () => {
      fetchMock.mockImplementation(() =>
        reply(200, gatewayTransaction('SOMETHING_NEW')),
      );

      expect((await gateway.getTransaction('x'))._unsafeUnwrap()?.status).toBe(
        'PENDING',
      );
    });

    it('is unavailable on 5xx', async () => {
      fetchMock.mockImplementation(() => reply(503, {}));

      expect((await gateway.getTransaction('x')).isErr()).toBe(true);
    });
  });

  describe('findByReference', () => {
    it('searches with the private key and returns the latest match', async () => {
      fetchMock.mockImplementation(() =>
        reply(200, {
          data: [
            { ...gatewayTransaction('ERROR').data, id: 'old' },
            gatewayTransaction('APPROVED').data,
          ],
        }),
      );

      const result = await gateway.findByReference('TX-8F2K91QZ');

      expect(result._unsafeUnwrap()?.gatewayTransactionId).toBe(
        '15113-1796175323-68316',
      );
      expect(lastCall().url).toBe(
        'https://sandbox.example.com/v1/transactions?reference=TX-8F2K91QZ',
      );
      expect(lastCall().headers.Authorization).toBe('Bearer prv_test_456');
    });

    it('returns null when the gateway does not know the reference', async () => {
      fetchMock.mockImplementation(() => reply(200, { data: [] }));

      expect(
        (await gateway.findByReference('TX-NOPE'))._unsafeUnwrap(),
      ).toBeNull();
    });

    it('is unavailable when the answer is not a list', async () => {
      fetchMock.mockImplementation(() => reply(200, { data: {} }));

      expect((await gateway.findByReference('TX')).isErr()).toBe(true);
    });
  });
});

describe('validationMessages', () => {
  it('flattens nested and repeated messages', () => {
    expect(
      validationMessages({
        error: {
          messages: {
            customer_email: ['Email inválido'],
            payment_method: {
              messages: { token: ['Formato inválido', 'Requerido'] },
            },
          },
        },
      }),
    ).toEqual([
      'customer_email: Email inválido',
      'payment_method.token: Formato inválido',
      'payment_method.token: Requerido',
    ]);
  });

  it('falls back to a generic message when the body has no details', () => {
    expect(validationMessages(null)).toEqual([
      'La pasarela rechazó los datos del pago.',
    ]);
    expect(validationMessages({ error: { messages: { x: 42 } } })).toEqual([
      'La pasarela rechazó los datos del pago.',
    ]);
  });
});
