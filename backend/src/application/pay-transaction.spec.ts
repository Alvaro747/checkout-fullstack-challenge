import { errAsync, okAsync } from 'neverthrow';
import {
  paymentDataRejected,
  paymentGatewayUnavailable,
  persistenceError,
} from '../domain/errors';
import { CreateTransaction } from './create-transaction';
import { PayTransaction } from './pay-transaction';
import { DATA_REJECTED_MESSAGE, NO_CHARGE_MESSAGE } from './payment-outcome';
import {
  aCheckout,
  aProduct,
  FakeGateway,
  FEES,
  InMemoryCustomers,
  InMemoryProducts,
  InMemoryStore,
  InMemoryTransactions,
  SequentialReferences,
} from './testing/fakes';

const card = {
  cardToken: 'tok_test_4242',
  installments: 1,
  acceptanceToken: 'acc_tok',
  personalAuthToken: 'auth_tok',
};

const setup = async ({ stock = 12, quantity = 1 } = {}) => {
  const product = aProduct({ stock });
  const store = new InMemoryStore().withProducts(product);
  const products = new InMemoryProducts(store);
  const customers = new InMemoryCustomers(store);
  const transactions = new InMemoryTransactions(store);
  const gateway = new FakeGateway();
  const created = (
    await new CreateTransaction(
      products,
      customers,
      transactions,
      new SequentialReferences(),
      FEES,
    ).execute(aCheckout(product.id, quantity))
  )._unsafeUnwrap();
  const pay = new PayTransaction(transactions, products, customers, gateway);
  const execute = () => pay.execute({ transactionId: created.id, ...card });
  return { store, product, gateway, created, pay, execute };
};

describe('PayTransaction', () => {
  describe('success track', () => {
    it('sends the server-side total with the reference, email, card token and both acceptances', async () => {
      const { gateway, created, execute } = await setup({ quantity: 2 });

      await execute();

      expect(gateway.charges).toEqual([
        {
          reference: created.reference,
          amountInCents: 39_280_000,
          currency: 'COP',
          customerEmail: 'ana@correo.co',
          cardToken: 'tok_test_4242',
          installments: 1,
          acceptanceToken: 'acc_tok',
          personalAuthToken: 'auth_tok',
        },
      ]);
    });

    it('stays PENDING with the gateway id and visible card data when the gateway answers PENDING', async () => {
      const { execute } = await setup();

      const tx = (await execute())._unsafeUnwrap();

      expect(tx).toMatchObject({
        status: 'PENDING',
        gatewayTransactionId: 'gw-123',
        card: { brand: 'VISA', lastFour: '4242' },
      });
      expect(tx.paymentStartedAt).not.toBeNull();
    });

    it('finalizes immediately when the gateway already answers APPROVED', async () => {
      const { store, product, gateway, execute } = await setup({ stock: 5 });
      gateway.chargeReply = () =>
        okAsync(gateway.payment({ status: 'APPROVED' }));

      const tx = (await execute())._unsafeUnwrap();

      expect(tx.status).toBe('APPROVED');
      expect(tx.delivery.status).toBe('ASSIGNED');
      expect(store.products.get(product.id)!.stock).toBe(4);
    });
  });

  describe('guards before charging (nothing is sent to the gateway)', () => {
    it('fails with TRANSACTION_NOT_FOUND for an unknown id', async () => {
      const { pay, gateway } = await setup();
      const missing = '00000000-0000-4000-8000-999999999999';

      const result = await pay.execute({ transactionId: missing, ...card });

      expect(result._unsafeUnwrapErr()).toEqual({
        type: 'TRANSACTION_NOT_FOUND',
        transactionId: missing,
      });
      expect(gateway.charges).toHaveLength(0);
    });

    it('fails with TRANSACTION_NOT_PENDING when it already finished', async () => {
      const { store, created, gateway, execute } = await setup();
      store.transactions.get(created.id)!.status = 'DECLINED';

      const result = await execute();

      expect(result._unsafeUnwrapErr()).toEqual({
        type: 'TRANSACTION_NOT_PENDING',
        status: 'DECLINED',
      });
      expect(gateway.charges).toHaveLength(0);
    });

    it('never charges twice: a second call gets PAYMENT_IN_PROGRESS', async () => {
      const { gateway, execute } = await setup();

      await execute();
      const second = await execute();

      expect(second._unsafeUnwrapErr()).toEqual({
        type: 'PAYMENT_IN_PROGRESS',
      });
      expect(gateway.charges).toHaveLength(1);
    });

    it('never charges twice under a race: only one of two concurrent calls reaches the gateway', async () => {
      const { gateway, execute } = await setup();

      const results = await Promise.all([execute(), execute()]);

      expect(results.filter((r) => r.isOk())).toHaveLength(1);
      expect(gateway.charges).toHaveLength(1);
    });

    it('re-checks the stock and fails with OUT_OF_STOCK if it sold out meanwhile', async () => {
      const { store, product, gateway, execute } = await setup({
        stock: 3,
        quantity: 2,
      });
      store.products.get(product.id)!.stock = 1;

      const result = await execute();

      expect(result._unsafeUnwrapErr()).toEqual({
        type: 'OUT_OF_STOCK',
        available: 1,
        requested: 2,
      });
      expect(gateway.charges).toHaveLength(0);
    });

    it('fails with PRODUCT_NOT_FOUND if the product disappeared', async () => {
      const { store, product, execute } = await setup();
      store.products.delete(product.id);

      expect((await execute())._unsafeUnwrapErr()).toMatchObject({
        type: 'PRODUCT_NOT_FOUND',
      });
    });

    it('fails with CUSTOMER_NOT_FOUND if the customer disappeared', async () => {
      const { store, created, execute } = await setup();
      store.customers.delete(created.customerId);

      expect((await execute())._unsafeUnwrapErr()).toMatchObject({
        type: 'CUSTOMER_NOT_FOUND',
      });
    });
  });

  describe('when the gateway does not answer normally', () => {
    it('closes in ERROR without charge and reports PAYMENT_DATA_REJECTED', async () => {
      const { store, created, gateway, execute } = await setup();
      gateway.chargeReply = () =>
        errAsync(
          paymentDataRejected(['payment_method.token: Formato inválido']),
        );

      const result = await execute();

      expect(result._unsafeUnwrapErr()).toEqual({
        type: 'PAYMENT_DATA_REJECTED',
        gatewayMessages: ['payment_method.token: Formato inválido'],
      });
      expect(store.transactions.get(created.id)).toMatchObject({
        status: 'ERROR',
        statusMessage: DATA_REJECTED_MESSAGE,
        delivery: { status: 'CANCELLED' },
      });
    });

    it('on timeout, records the payment if the gateway has it by reference', async () => {
      const { gateway, execute } = await setup();
      gateway.chargeReply = () => errAsync(paymentGatewayUnavailable());
      gateway.lookupReply = () =>
        okAsync(gateway.payment({ status: 'APPROVED' }));

      const tx = (await execute())._unsafeUnwrap();

      expect(tx).toMatchObject({
        status: 'APPROVED',
        gatewayTransactionId: 'gw-123',
      });
    });

    it('on timeout, closes in ERROR without charge if the reference does not exist', async () => {
      const { gateway, execute } = await setup();
      gateway.chargeReply = () => errAsync(paymentGatewayUnavailable());
      gateway.lookupReply = () => okAsync(null);

      const tx = (await execute())._unsafeUnwrap();

      expect(tx).toMatchObject({
        status: 'ERROR',
        statusMessage: NO_CHARGE_MESSAGE,
      });
    });

    it('on timeout, stays PENDING if the lookup also fails (polling resolves it later)', async () => {
      const { gateway, execute } = await setup();
      gateway.chargeReply = () => errAsync(paymentGatewayUnavailable());
      gateway.lookupReply = () => errAsync(paymentGatewayUnavailable());

      const tx = (await execute())._unsafeUnwrap();

      expect(tx.status).toBe('PENDING');
      expect(tx.paymentStartedAt).not.toBeNull();
    });

    it('propagates a database failure during the lookup', async () => {
      const { gateway, execute } = await setup();
      gateway.chargeReply = () => errAsync(paymentGatewayUnavailable());
      gateway.lookupReply = () =>
        errAsync(persistenceError('transactions.finalize'));

      expect((await execute())._unsafeUnwrapErr()).toMatchObject({
        type: 'PERSISTENCE_ERROR',
      });
    });

    it('propagates any other error unchanged', async () => {
      const { gateway, execute } = await setup();
      gateway.chargeReply = () =>
        errAsync(persistenceError('transactions.savePayment'));

      expect((await execute())._unsafeUnwrapErr()).toEqual({
        type: 'PERSISTENCE_ERROR',
        operation: 'transactions.savePayment',
      });
    });
  });
});
