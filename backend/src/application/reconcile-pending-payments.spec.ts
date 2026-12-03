import { errAsync, okAsync } from 'neverthrow';
import { persistenceError } from '../domain/errors';
import { CreateTransaction } from './create-transaction';
import { GetTransaction } from './get-transaction';
import {
  RECONCILE_BATCH_SIZE,
  ReconcilePendingPayments,
} from './reconcile-pending-payments';
import { SyncPaymentStatus } from './sync-payment-status';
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

const setup = async (count: number, startedCount = count) => {
  const product = aProduct({ stock: 100 });
  const store = new InMemoryStore().withProducts(product);
  const transactions = new InMemoryTransactions(store);
  const gateway = new FakeGateway();
  const create = new CreateTransaction(
    new InMemoryProducts(store),
    new InMemoryCustomers(store),
    transactions,
    new SequentialReferences(),
    FEES,
  );
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const tx = (await create.execute(aCheckout(product.id)))._unsafeUnwrap();
    const stored = store.transactions.get(tx.id)!;
    if (i < startedCount) {
      stored.paymentStartedAt = new Date(Date.UTC(2026, 11, 1, 12, 0, i));
      stored.gatewayTransactionId = `gw-${i}`;
    }
    ids.push(tx.id);
  }
  const sync = new SyncPaymentStatus(transactions, gateway);
  return {
    store,
    product,
    gateway,
    ids,
    sync,
    reconcile: new ReconcilePendingPayments(transactions, sync),
    get: new GetTransaction(transactions),
  };
};

describe('ReconcilePendingPayments', () => {
  it('closes every payment that already has a result, without anyone polling', async () => {
    const { reconcile, gateway, store, product, ids } = await setup(2);
    gateway.lookupReply = () =>
      okAsync(gateway.payment({ status: 'APPROVED' }));

    const summary = (await reconcile.execute())._unsafeUnwrap();

    expect(summary).toEqual({ checked: 2, closed: 2, failed: 0 });
    for (const id of ids) {
      expect(store.transactions.get(id)).toMatchObject({
        status: 'APPROVED',
        delivery: { status: 'ASSIGNED' },
      });
    }
    expect(store.products.get(product.id)!.stock).toBe(98);
  });

  it('ignores carts whose payment was never sent', async () => {
    const { reconcile, gateway } = await setup(3, 1);
    const lookup = jest.spyOn(gateway, 'getTransaction');

    expect((await reconcile.execute())._unsafeUnwrap().checked).toBe(1);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('leaves them PENDING while the gateway has no result yet', async () => {
    const { reconcile, gateway } = await setup(1);
    gateway.lookupReply = () => okAsync(gateway.payment({ status: 'PENDING' }));

    expect((await reconcile.execute())._unsafeUnwrap()).toEqual({
      checked: 1,
      closed: 0,
      failed: 0,
    });
  });

  it('keeps going when one transaction fails', async () => {
    const { reconcile, gateway, sync, ids, store } = await setup(2);
    gateway.lookupReply = () =>
      okAsync(gateway.payment({ status: 'DECLINED' }));
    const execute = sync.execute.bind(sync);
    jest
      .spyOn(sync, 'execute')
      .mockImplementation((id) =>
        id === ids[0] ? errAsync(persistenceError('x')) : execute(id),
      );

    expect((await reconcile.execute())._unsafeUnwrap()).toEqual({
      checked: 2,
      closed: 1,
      failed: 1,
    });
    expect(store.transactions.get(ids[1])?.status).toBe('DECLINED');
  });

  it('reviews the oldest first, in batches', async () => {
    const { reconcile, gateway } = await setup(RECONCILE_BATCH_SIZE + 2);
    gateway.lookupReply = () => okAsync(gateway.payment({ status: 'PENDING' }));

    expect((await reconcile.execute())._unsafeUnwrap().checked).toBe(
      RECONCILE_BATCH_SIZE,
    );
  });

  it('propagates a database failure when listing', async () => {
    const { reconcile, store } = await setup(1);
    store.failing = true;

    expect((await reconcile.execute())._unsafeUnwrapErr().type).toBe(
      'PERSISTENCE_ERROR',
    );
  });
});

describe('GetTransaction', () => {
  it('only reads: never asks the gateway nor closes the transaction', async () => {
    const { get, gateway, ids, store } = await setup(1);
    const lookup = jest.spyOn(gateway, 'getTransaction');
    gateway.lookupReply = () =>
      okAsync(gateway.payment({ status: 'APPROVED' }));

    const tx = (await get.execute(ids[0]))._unsafeUnwrap();

    expect(tx.status).toBe('PENDING');
    expect(lookup).not.toHaveBeenCalled();
    expect(store.transactions.get(ids[0])?.status).toBe('PENDING');
  });

  it('fails with TRANSACTION_NOT_FOUND for an unknown id', async () => {
    const { get } = await setup(0);
    expect((await get.execute('nope'))._unsafeUnwrapErr()).toEqual({
      type: 'TRANSACTION_NOT_FOUND',
      transactionId: 'nope',
    });
  });
});
