import { errAsync } from 'neverthrow';
import { paymentGatewayUnavailable } from '../domain/errors';
import { GetCheckoutConfig } from './get-checkout-config';
import { FakeGateway, FEES } from './testing/fakes';

describe('GetCheckoutConfig', () => {
  it('returns fees, currency, public key and both acceptance tokens', async () => {
    const result = await new GetCheckoutConfig(
      new FakeGateway(),
      FEES,
    ).execute();

    expect(result._unsafeUnwrap()).toEqual({
      currency: 'COP',
      fees: FEES,
      publicKey: 'pub_test_123',
      cardTokenizationUrl: 'https://sandbox.example.com/v1/tokens/cards',
      acceptance: {
        acceptanceToken: 'acc_tok',
        acceptancePermalink: 'https://example.com/terminos.pdf',
        personalAuthToken: 'auth_tok',
        personalAuthPermalink: 'https://example.com/datos.pdf',
      },
    });
  });

  it('fails with PAYMENT_GATEWAY_UNAVAILABLE when the gateway does not answer', async () => {
    const gateway = new FakeGateway();
    gateway.acceptanceReply = () => errAsync(paymentGatewayUnavailable());

    const result = await new GetCheckoutConfig(gateway, FEES).execute();

    expect(result._unsafeUnwrapErr()).toEqual({
      type: 'PAYMENT_GATEWAY_UNAVAILABLE',
    });
  });
});
