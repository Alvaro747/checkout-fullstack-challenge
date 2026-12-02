import { CreateTransaction } from './create-transaction';
import {
  aCheckout,
  aProduct,
  FEES,
  InMemoryCustomers,
  InMemoryProducts,
  InMemoryStore,
  InMemoryTransactions,
  SequentialReferences,
} from './testing/fakes';

const setup = (stock = 12) => {
  const product = aProduct({ stock });
  const store = new InMemoryStore().withProducts(product);
  const useCase = new CreateTransaction(
    new InMemoryProducts(store),
    new InMemoryCustomers(store),
    new InMemoryTransactions(store),
    new SequentialReferences(),
    FEES,
  );
  return { store, product, useCase };
};

describe('CreateTransaction', () => {
  it('creates a PENDING transaction with server-side amounts and a reference', async () => {
    const { product, useCase } = setup();

    const tx = (
      await useCase.execute(aCheckout(product.id, 2))
    )._unsafeUnwrap();

    expect(tx).toMatchObject({
      reference: 'TX-TEST0001',
      status: 'PENDING',
      quantity: 2,
      currency: 'COP',
      productAmountInCents: 37_980_000,
      baseFeeInCents: 300_000,
      deliveryFeeInCents: 1_000_000,
      totalAmountInCents: 39_280_000,
      paymentStartedAt: null,
    });
  });

  it('creates the delivery in PENDING with the recipient taken from the customer', async () => {
    const { product, useCase } = setup();

    const tx = (await useCase.execute(aCheckout(product.id)))._unsafeUnwrap();

    expect(tx.delivery).toMatchObject({
      status: 'PENDING',
      recipientName: 'Ana Gómez',
      phoneNumber: '3001234567',
      addressLine: 'Cl. 10 #5-20, apto 301',
      city: 'Bogotá',
      region: 'Cundinamarca',
    });
  });

  it('does not touch the stock (it is only deducted when the payment is APPROVED)', async () => {
    const { store, product, useCase } = setup(5);

    await useCase.execute(aCheckout(product.id, 3));

    expect(store.products.get(product.id)!.stock).toBe(5);
  });

  it('reuses an existing customer by email without overwriting their data', async () => {
    const { store, product, useCase } = setup();
    await useCase.execute(aCheckout(product.id));

    const second = aCheckout(product.id);
    second.customer.fullName = 'Otra Persona';
    second.customer.phoneNumber = '3109999999';
    const tx = (await useCase.execute(second))._unsafeUnwrap();

    expect(store.customers.size).toBe(1);
    expect(store.customers.get(tx.customerId)).toMatchObject({
      fullName: 'Ana Gómez',
      phoneNumber: '3001234567',
    });
    // La entrega sí usa los datos que se enviaron en este checkout.
    expect(tx.delivery.recipientName).toBe('Otra Persona');
  });

  it('fails with PRODUCT_NOT_FOUND for an unknown product', async () => {
    const { useCase } = setup();
    const missing = '00000000-0000-4000-8000-999999999999';

    const result = await useCase.execute(aCheckout(missing));

    expect(result._unsafeUnwrapErr()).toEqual({
      type: 'PRODUCT_NOT_FOUND',
      productId: missing,
    });
  });

  it('fails with OUT_OF_STOCK and creates nothing', async () => {
    const { store, product, useCase } = setup(2);

    const result = await useCase.execute(aCheckout(product.id, 3));

    expect(result._unsafeUnwrapErr()).toEqual({
      type: 'OUT_OF_STOCK',
      available: 2,
      requested: 3,
    });
    expect(store.transactions.size).toBe(0);
    expect(store.customers.size).toBe(0);
  });

  it('keeps a database failure on the error track', async () => {
    const { store, product, useCase } = setup();
    store.failing = true;

    const result = await useCase.execute(aCheckout(product.id));

    expect(result._unsafeUnwrapErr()).toMatchObject({
      type: 'PERSISTENCE_ERROR',
    });
  });
});
