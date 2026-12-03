import { HttpException } from '@nestjs/common';
import { okAsync } from 'neverthrow';
import { CreateTransaction } from '../../application/create-transaction';
import { GetCheckoutConfig } from '../../application/get-checkout-config';
import { GetTransaction } from '../../application/get-transaction';
import { ReconcilePendingPayments } from '../../application/reconcile-pending-payments';
import { SyncPaymentStatus } from '../../application/sync-payment-status';
import { PayTransaction } from '../../application/pay-transaction';
import {
  GetCustomer,
  GetDelivery,
  GetProduct,
  GetProducts,
} from '../../application/queries';
import {
  aCheckout,
  aProduct,
  FakeGateway,
  FEES,
  InMemoryCustomers,
  InMemoryDeliveries,
  InMemoryProducts,
  InMemoryStore,
  InMemoryTransactions,
  SequentialReferences,
} from '../../application/testing/fakes';
import { CheckoutController } from './checkout.controller';
import {
  CustomersController,
  DeliveriesController,
} from './customers-deliveries.controller';
import { ProductsController } from './products.controller';
import { TransactionsController } from './transactions.controller';

const payment = {
  cardToken: 'tok_test_4242',
  installments: 1,
  acceptanceToken: 'acc_tok',
  personalAuthToken: 'auth_tok',
};

const setup = () => {
  const product = aProduct({ stock: 5 });
  const store = new InMemoryStore().withProducts(product);
  const products = new InMemoryProducts(store);
  const customers = new InMemoryCustomers(store);
  const transactions = new InMemoryTransactions(store);
  const gateway = new FakeGateway();
  return {
    store,
    product,
    gateway,
    transactions: new TransactionsController(
      new CreateTransaction(
        products,
        customers,
        transactions,
        new SequentialReferences(),
        FEES,
      ),
      new PayTransaction(transactions, products, customers, gateway),
      new GetTransaction(transactions),
    ),
    reconcile: new ReconcilePendingPayments(
      transactions,
      new SyncPaymentStatus(transactions, gateway),
    ),
    checkout: new CheckoutController(new GetCheckoutConfig(gateway, FEES)),
    customers: new CustomersController(new GetCustomer(customers)),
    deliveries: new DeliveriesController(
      new GetDelivery(new InMemoryDeliveries(store)),
    ),
    products: new ProductsController(
      new GetProducts(products),
      new GetProduct(products),
    ),
  };
};

const statusOf = async (promise: Promise<unknown>) => {
  const error = await promise.catch((e: HttpException) => e);
  return error instanceof HttpException
    ? { status: error.getStatus(), body: error.getResponse() }
    : null;
};

describe('TransactionsController', () => {
  it('creates a transaction and answers the response shape (amounts grouped, delivery masked)', async () => {
    const { product, transactions } = setup();

    const tx = await transactions.create({
      ...aCheckout(product.id, 2),
      delivery: { ...aCheckout(product.id).delivery, postalCode: undefined },
    });

    expect(tx).toMatchObject({
      reference: 'TX-TEST0001',
      status: 'PENDING',
      paymentStarted: false,
      quantity: 2,
      amounts: {
        productAmountInCents: 37_980_000,
        baseFeeInCents: 300_000,
        deliveryFeeInCents: 1_000_000,
        totalAmountInCents: 39_280_000,
        currency: 'COP',
      },
      card: null,
      delivery: {
        status: 'PENDING',
        phoneNumber: '******4567',
        postalCode: null,
      },
      finalizedAt: null,
    });
    expect(typeof tx.createdAt).toBe('string');
    expect(tx).not.toHaveProperty('gatewayTransactionId');
  });

  it('answers 409 OUT_OF_STOCK with available and requested units', async () => {
    const { product, transactions } = setup();

    expect(
      await statusOf(transactions.create(aCheckout(product.id, 6))),
    ).toEqual({
      status: 409,
      body: {
        error: {
          code: 'OUT_OF_STOCK',
          message: 'No hay unidades suficientes de este producto.',
          details: { available: 5, requested: 6 },
        },
      },
    });
  });

  it('pays (202 flow); the GET only reads, and the server closes it as APPROVED', async () => {
    const { product, gateway, transactions, store, reconcile } = setup();
    const created = await transactions.create(aCheckout(product.id));

    const paid = await transactions.pay(created.id, payment);
    expect(paid).toMatchObject({ status: 'PENDING', paymentStarted: true });

    gateway.lookupReply = () =>
      okAsync(gateway.payment({ status: 'APPROVED' }));
    // Consultar no cambia nada: el GET es seguro.
    expect(await transactions.status(created.id)).toMatchObject({
      status: 'PENDING',
    });
    expect(store.products.get(product.id)!.stock).toBe(5);

    await reconcile.execute();
    const final = await transactions.status(created.id);

    expect(final).toMatchObject({
      status: 'APPROVED',
      card: { brand: 'VISA', lastFour: '4242' },
      delivery: { status: 'ASSIGNED' },
    });
    expect(final.finalizedAt).not.toBeNull();
    expect(store.products.get(product.id)!.stock).toBe(4);
  });

  it('answers 409 PAYMENT_IN_PROGRESS on a second payment', async () => {
    const { product, transactions } = setup();
    const created = await transactions.create(aCheckout(product.id));
    await transactions.pay(created.id, payment);

    expect(
      (await statusOf(transactions.pay(created.id, payment)))?.body,
    ).toMatchObject({ error: { code: 'PAYMENT_IN_PROGRESS' } });
  });

  it('answers 409 TRANSACTION_NOT_PENDING with the final status', async () => {
    const { product, transactions, store } = setup();
    const created = await transactions.create(aCheckout(product.id));
    store.transactions.get(created.id)!.status = 'DECLINED';

    expect(await statusOf(transactions.pay(created.id, payment))).toEqual({
      status: 409,
      body: {
        error: {
          code: 'TRANSACTION_NOT_PENDING',
          message: 'La transacción ya terminó y no se puede volver a pagar.',
          details: { status: 'DECLINED' },
        },
      },
    });
  });

  it('answers 404 TRANSACTION_NOT_FOUND', async () => {
    const { transactions } = setup();

    expect(
      (
        await statusOf(
          transactions.status('00000000-0000-4000-8000-999999999999'),
        )
      )?.status,
    ).toBe(404);
  });
});

describe('CheckoutController', () => {
  it('returns fees, public key and acceptance tokens', async () => {
    await expect(setup().checkout.config()).resolves.toMatchObject({
      currency: 'COP',
      fees: FEES,
      publicKey: 'pub_test_123',
      acceptance: { acceptanceToken: 'acc_tok', personalAuthToken: 'auth_tok' },
    });
  });
});

describe('CustomersController and DeliveriesController', () => {
  it('mask personal data', async () => {
    const { product, transactions, customers, deliveries } = setup();
    const created = await transactions.create(aCheckout(product.id));

    await expect(customers.detail(created.customerId)).resolves.toMatchObject({
      email: 'a**@correo.co',
      phoneNumber: '******4567',
    });
    await expect(deliveries.detail(created.delivery.id)).resolves.toMatchObject(
      { transactionId: created.id, phoneNumber: '******4567' },
    );
  });

  it('answer 404 for unknown ids', async () => {
    const { customers, deliveries } = setup();
    const missing = '00000000-0000-4000-8000-999999999999';

    expect((await statusOf(customers.detail(missing)))?.body).toMatchObject({
      error: { code: 'CUSTOMER_NOT_FOUND' },
    });
    expect((await statusOf(deliveries.detail(missing)))?.body).toMatchObject({
      error: { code: 'DELIVERY_NOT_FOUND' },
    });
  });
});

describe('ProductsController stock', () => {
  it('returns only the stock and whether it is available', async () => {
    const { product, products } = setup();

    await expect(products.stock(product.id)).resolves.toEqual({
      productId: product.id,
      stock: 5,
      available: true,
    });
  });
});
