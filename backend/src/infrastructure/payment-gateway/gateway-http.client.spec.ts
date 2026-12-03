import { Logger } from '@nestjs/common';
import { GatewayHttpClient } from './gateway-http.client';

const settings = {
  apiUrl: 'https://sandbox.example.com/v1',
  publicKey: 'pub_test',
  privateKey: 'prv_test',
  integrityKey: 'int_test',
};

describe('GatewayHttpClient', () => {
  const fetchMock = jest.fn();
  const logger = new Logger('test');
  const client = new GatewayHttpClient(settings, logger, () => 0);
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  it('sends no body on GET and no Authorization unless asked', async () => {
    fetchMock.mockResolvedValue({
      status: 200,
      text: () => Promise.resolve(''),
    });
    const reply = await client.request('op', 'GET', '/x', { timeoutMs: 100 });
    expect(reply._unsafeUnwrap()).toEqual({ status: 200, body: null });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.body).toBeUndefined();
    expect(init.headers).not.toHaveProperty('Authorization');
  });

  it('treats a non-Error rejection as unavailable too', async () => {
    fetchMock.mockRejectedValue('boom');
    const reply = await client.request('op', 'GET', '/x', { timeoutMs: 100 });
    expect(reply._unsafeUnwrapErr()).toEqual({
      type: 'PAYMENT_GATEWAY_UNAVAILABLE',
    });
  });
});
