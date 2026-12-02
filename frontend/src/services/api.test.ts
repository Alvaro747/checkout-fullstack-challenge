import { jsonResponse, product, transaction } from '../test/fixtures';
import { api, ApiError, API_BASE, toAppError } from './api';

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});

describe('api', () => {
  it('calls the API under the same origin with JSON headers', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, [product]));
    await expect(api.getProducts()).resolves.toEqual([product]);
    expect(fetchMock).toHaveBeenCalledWith(`${API_BASE}/products`, {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    });
  });

  it.each([
    ['getProduct', () => api.getProduct('a b'), '/products/a%20b', undefined],
    ['getStock', () => api.getStock('p1'), '/products/p1/stock', undefined],
    [
      'getCheckoutConfig',
      () => api.getCheckoutConfig(),
      '/checkout/config',
      undefined,
    ],
    ['getLocations', () => api.getLocations(), '/locations', undefined],
    [
      'getTransaction',
      () => api.getTransaction('t1'),
      '/transactions/t1',
      undefined,
    ],
    [
      'createTransaction',
      () =>
        api.createTransaction({
          productId: 'p1',
          quantity: 1,
          customer: {
            email: 'a@b.co',
            fullName: 'Ana',
            phoneNumber: '3001234567',
          },
          delivery: { addressLine: 'Cl 1', city: 'X', region: 'Y' },
        }),
      '/transactions',
      'POST',
    ],
    [
      'payTransaction',
      () =>
        api.payTransaction('t1', {
          cardToken: 'tok_1',
          installments: 1,
          acceptanceToken: 'a',
          personalAuthToken: 'b',
        }),
      '/transactions/t1/payment',
      'POST',
    ],
  ])('%s', async (_, call, path, method) => {
    fetchMock.mockResolvedValue(jsonResponse(200, transaction()));
    await call();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE}${path}`);
    expect(init.method).toBe(method);
  });

  it('turns an error body into an ApiError with code, details and Retry-After', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        409,
        {
          error: {
            code: 'OUT_OF_STOCK',
            message: 'Solo quedan 2',
            details: { available: 2 },
          },
        },
        { 'Retry-After': '30' },
      ),
    );
    const error = (await api
      .getProducts()
      .catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'OUT_OF_STOCK',
      message: 'Solo quedan 2',
      status: 409,
      details: { available: 2 },
      retryAfterSeconds: 30,
    });
  });

  it('maps a network failure to NETWORK_ERROR', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.getProducts()).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });

  it('maps a non-JSON error (e.g. an HTML 504) to INTERNAL_ERROR', async () => {
    fetchMock.mockResolvedValue(jsonResponse(504, undefined));
    await expect(api.getProducts()).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      status: 504,
      retryAfterSeconds: undefined,
    });
  });
});

describe('toAppError', () => {
  it('uses the friendly message for known codes and keeps the API message otherwise', () => {
    expect(
      toAppError(new ApiError('PAYMENT_GATEWAY_UNAVAILABLE', 'raw')),
    ).toEqual({
      code: 'PAYMENT_GATEWAY_UNAVAILABLE',
      message: 'No pudimos conectar con el sistema de pagos.',
    });
    expect(
      toAppError(
        new ApiError('OUT_OF_STOCK', 'Solo quedan 2', 409, { available: 2 }, 5),
      ),
    ).toEqual({
      code: 'OUT_OF_STOCK',
      message: 'Solo quedan 2',
      details: { available: 2 },
      retryAfterSeconds: 5,
    });
  });

  it('hides unexpected errors behind a generic message', () => {
    expect(toAppError(new Error('boom'))).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Algo salió mal. Intenta de nuevo.',
    });
  });
});
