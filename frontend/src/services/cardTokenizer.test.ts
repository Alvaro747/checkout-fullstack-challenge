import { jsonResponse } from '../test/fixtures';
import { tokenizeCard } from './cardTokenizer';

const target = {
  url: 'https://sandbox.example.com/v1/tokens/cards',
  publicKey: 'pub_test_123',
};
const card = {
  number: '4242 4242 4242 4242',
  expiry: '08/28',
  cvc: '123',
  holder: '  Ana   Gómez ',
  installments: 1,
};
const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});

it('sends the card straight to the gateway with the public key and returns the token', async () => {
  fetchMock.mockResolvedValue(
    jsonResponse(201, {
      data: { id: 'tok_test_1', brand: 'VISA', last_four: '4242' },
    }),
  );
  await expect(tokenizeCard(target, card)).resolves.toEqual({
    token: 'tok_test_1',
    brand: 'VISA',
    lastFour: '4242',
  });
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(url).toBe(target.url);
  expect(init.headers).toMatchObject({ Authorization: 'Bearer pub_test_123' });
  expect(JSON.parse(init.body as string)).toEqual({
    number: '4242424242424242',
    cvc: '123',
    exp_month: '08',
    exp_year: '28',
    card_holder: 'Ana Gómez',
  });
});

it('accepts unknown brands and a missing last_four', async () => {
  fetchMock.mockResolvedValue(
    jsonResponse(201, { data: { id: 'tok_2', brand: 'AMEX' } }),
  );
  await expect(tokenizeCard(target, card)).resolves.toEqual({
    token: 'tok_2',
    brand: null,
    lastFour: '4242',
  });
});

it('fails with CARD_TOKENIZATION_FAILED when the gateway rejects the card', async () => {
  fetchMock.mockResolvedValue(
    jsonResponse(422, {
      error: { type: 'INPUT_VALIDATION_ERROR', messages: { number: ['x'] } },
    }),
  );
  await expect(tokenizeCard(target, card)).rejects.toMatchObject({
    code: 'CARD_TOKENIZATION_FAILED',
    status: 422,
  });
});

it('fails with PAYMENT_GATEWAY_UNAVAILABLE on a 5xx (even with an HTML body)', async () => {
  fetchMock.mockResolvedValue(jsonResponse(504, undefined));
  await expect(tokenizeCard(target, card)).rejects.toMatchObject({
    code: 'PAYMENT_GATEWAY_UNAVAILABLE',
  });
});

it('fails with NETWORK_ERROR when there is no connection', async () => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(tokenizeCard(target, card)).rejects.toMatchObject({
    code: 'NETWORK_ERROR',
  });
});
