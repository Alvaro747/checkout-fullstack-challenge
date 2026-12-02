import { errAsync, okAsync } from 'neverthrow';
import { paymentGatewayUnavailable, persistenceError } from '../domain/errors';
import { CreateTransaction } from './create-transaction';
import {
  ABANDONED_PAYMENT_AFTER_MS,
  GetTransactionStatus,
} from './get-transaction-status';
import { NO_CHARGE_MESSAGE } from './payment-outcome';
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

const STARTED_AT = new Date('2026-12-01T12:00:00Z');

const setup = async ({
  stock = 12,
  gatewayId = 'gw-123',
}: { stock?: number; gatewayId?: string | null } = {}) => {
  const product = aProduct({ stock });
  const store = new InMemoryStore().withProducts(product);
  const transactions = new InMemoryTransactions(store);
  const gateway = new FakeGateway();
  const created = (
    await new CreateTransaction(
      new InMemoryProducts(store),
      new InMemoryCustomers(store),
      transactions,
      new SequentialReferences(),
      FEES,
    ).execute(aCheckout(product.id))
  )._unsafeUnwrap();
  const tx = store.transactions.get(created.id)!;
  tx.paymentStartedAt = STARTED_AT;
  tx.gatewayTransactionId = gatewayId;

  let now = new Date(STARTED_AT.getTime() + 3_000);
  const useCase = new GetTransactionStatus(transactions, gateway, () => now);
  return {
    store,
    product,
    gateway,
    tx,
    execute: () => useCase.execute(created.id),
    advance: (ms: number) => (now = new Date(STARTED_AT.getTime() + ms)),
    useCase,
  };
};

describe('GetTransactionStatus', () => {
  it('fails with TRANSACTION_NOT_FOUND for an unknown id', async () => {
    const { useCase } = await setup();
    const missing = '00000000-0000-4000-8000-999999999999';

    expect((await useCase.execute(missing))._unsafeUnwrapErr()).toEqual({
      type: 'TRANSACTION_NOT_FOUND',
      transactionId: missing,
    });
  });

  it('does not call the gateway when the payment has not started', async () => {
    const { tx, gateway, execute } = await setup();
    tx.paymentStartedAt = null;
    const lookup = jest.spyOn(gateway, 'getTransaction');

    expect((await execute())._unsafeUnwrap().status).toBe('PENDING');
    expect(lookup).not.toHaveBeenCalled();
  });

  it('does not call the gateway for a final transaction', async () => {
    const { tx, gateway, execute } = await setup();
    tx.status = 'APPROVED';
    const lookup = jest.spyOn(gateway, 'getTransaction');

    await execute();

    expect(lookup).not.toHaveBeenCalled();
  });

  it('closes as APPROVED: deducts stock and assigns the delivery', async () => {
    const { store, product, gateway, execute } = await setup({ stock: 5 });
    gateway.lookupReply = () =>
      okAsync(gateway.payment({ status: 'APPROVED' }));

    const tx = (await execute())._unsafeUnwrap();

    expect(tx.status).toBe('APPROVED');
    expect(tx.delivery.status).toBe('ASSIGNED');
    expect(store.products.get(product.id)!.stock).toBe(4);
  });

  it('closes as DECLINED: keeps the stock and cancels the delivery', async () => {
    const { store, product, gateway, execute } = await setup({ stock: 5 });
    gateway.lookupReply = () =>
      okAsync(
        gateway.payment({
          status: 'DECLINED',
          statusMessage: 'Fondos insuficientes',
        }),
      );

    const tx = (await execute())._unsafeUnwrap();

    expect(tx).toMatchObject({
      status: 'DECLINED',
      statusMessage: 'Fondos insuficientes',
      delivery: { status: 'CANCELLED' },
    });
    expect(store.products.get(product.id)!.stock).toBe(5);
  });

  it('puts the delivery ON_HOLD when it was paid but sold out meanwhile', async () => {
    const { store, product, gateway, execute } = await setup({ stock: 1 });
    store.products.get(product.id)!.stock = 0;
    gateway.lookupReply = () =>
      okAsync(gateway.payment({ status: 'APPROVED' }));

    const tx = (await execute())._unsafeUnwrap();

    expect(tx.status).toBe('APPROVED');
    expect(tx.delivery).toMatchObject({
      status: 'ON_HOLD',
      statusReason: 'Sin stock al confirmar el pago; requiere reembolso.',
    });
    expect(store.products.get(product.id)!.stock).toBe(0);
  });

  it('is idempotent: polling twice deducts the stock only once', async () => {
    const { store, product, gateway, execute } = await setup({ stock: 5 });
    gateway.lookupReply = () =>
      okAsync(gateway.payment({ status: 'APPROVED' }));

    await Promise.all([execute(), execute()]);

    expect(store.products.get(product.id)!.stock).toBe(4);
  });

  it('stays PENDING while the gateway still answers PENDING', async () => {
    const { gateway, execute } = await setup();
    gateway.lookupReply = () => okAsync(gateway.payment({ status: 'PENDING' }));

    expect((await execute())._unsafeUnwrap().status).toBe('PENDING');
  });

  it('stays PENDING when the gateway is unreachable (next poll retries)', async () => {
    const { gateway, execute } = await setup();
    gateway.lookupReply = () => errAsync(paymentGatewayUnavailable());

    expect((await execute())._unsafeUnwrap().status).toBe('PENDING');
  });

  it('propagates a database failure', async () => {
    const { gateway, execute } = await setup();
    gateway.lookupReply = () => errAsync(persistenceError('x'));

    expect((await execute())._unsafeUnwrapErr().type).toBe('PERSISTENCE_ERROR');
  });

  describe('when the charge timed out and there is no gateway id', () => {
    it('finds it by reference, saves the gateway id and closes it', async () => {
      const { gateway, execute } = await setup({ gatewayId: null });
      gateway.lookupReply = () =>
        okAsync(
          gateway.payment({
            status: 'APPROVED',
            gatewayTransactionId: 'gw-999',
          }),
        );

      expect((await execute())._unsafeUnwrap()).toMatchObject({
        status: 'APPROVED',
        gatewayTransactionId: 'gw-999',
      });
    });

    it('keeps waiting while the reference is unknown for less than 2 minutes', async () => {
      const { gateway, execute, advance } = await setup({ gatewayId: null });
      gateway.lookupReply = () => okAsync(null);
      advance(ABANDONED_PAYMENT_AFTER_MS - 1_000);

      expect((await execute())._unsafeUnwrap().status).toBe('PENDING');
    });

    it('closes in ERROR without charge after 2 minutes unknown to the gateway', async () => {
      const { gateway, execute, advance } = await setup({ gatewayId: null });
      gateway.lookupReply = () => okAsync(null);
      advance(ABANDONED_PAYMENT_AFTER_MS + 1_000);

      expect((await execute())._unsafeUnwrap()).toMatchObject({
        status: 'ERROR',
        statusMessage: NO_CHARGE_MESSAGE,
        delivery: { status: 'CANCELLED' },
      });
    });
  });

  it('never abandons a payment that has a gateway id', async () => {
    const { gateway, execute, advance } = await setup();
    gateway.lookupReply = () => okAsync(null);
    advance(ABANDONED_PAYMENT_AFTER_MS * 10);

    expect((await execute())._unsafeUnwrap().status).toBe('PENDING');
  });
});
