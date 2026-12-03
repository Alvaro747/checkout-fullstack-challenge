import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../src/infrastructure/config';
import { PrismaCustomerRepository } from '../src/infrastructure/database/prisma-customer.repository';
import { PrismaProductRepository } from '../src/infrastructure/database/prisma-product.repository';
import { PrismaTransactionRepository } from '../src/infrastructure/database/prisma-transaction.repository';
import { PrismaService } from '../src/infrastructure/database/prisma.service';

/**
 * Tests de integración contra PostgreSQL real (base checkout_test, separada de la de desarrollo).
 * Prueban lo que un mock no puede: el SQL condicional, la atomicidad y los CHECK de la base.
 * Correr con: npm run test:int (aplica las migraciones antes).
 */
const DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  'postgresql://checkout:checkout@localhost:5432/checkout_test?schema=public';

describe('Prisma repositories (PostgreSQL)', () => {
  let prisma: PrismaService;
  let transactions: PrismaTransactionRepository;
  let customers: PrismaCustomerRepository;
  let productId: string;

  const newTransaction = (customerId: string, quantity = 1) => ({
    reference: `TX-INT${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    productId,
    customerId,
    quantity,
    currency: 'COP',
    productAmountInCents: 18_990_000 * quantity,
    baseFeeInCents: 300_000,
    deliveryFeeInCents: 1_000_000,
    totalAmountInCents: 18_990_000 * quantity + 1_300_000,
    delivery: {
      recipientName: 'Ana Gómez',
      phoneNumber: '3001234567',
      addressLine: 'Cl. 10 #5-20',
      city: 'Medellín',
      region: 'Antioquia',
      postalCode: null,
    },
  });

  const createPending = async (quantity = 1) => {
    const customer = (
      await customers.findOrCreate({
        email: 'ana@correo.co',
        fullName: 'Ana Gómez',
        phoneNumber: '3001234567',
      })
    )._unsafeUnwrap();
    return (
      await transactions.createPending(newTransaction(customer.id, quantity))
    )._unsafeUnwrap();
  };

  const stock = async () =>
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } }))
      .stock;

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    prisma = new PrismaService({
      get: () => DATABASE_URL,
    } as unknown as ConfigService<AppConfig, true>);
    await prisma.onModuleInit();
    transactions = new PrismaTransactionRepository(prisma);
    customers = new PrismaCustomerRepository(prisma);
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
    jest.restoreAllMocks();
  });

  beforeEach(async () => {
    await prisma.delivery.deleteMany();
    await prisma.transaction.deleteMany();
    await prisma.customer.deleteMany();
    await prisma.product.deleteMany();
    productId = (
      await prisma.product.create({
        data: {
          sku: 'MOL-CER-01',
          name: 'Molino manual cerámico',
          description: 'Muelas cerámicas.',
          imageUrl: '/images/products/molino-manual.webp',
          priceInCents: 18_990_000,
          stock: 5,
        },
      })
    ).id;
  });

  it('creates the transaction and its delivery in PENDING', async () => {
    const tx = await createPending(2);

    expect(tx).toMatchObject({
      status: 'PENDING',
      quantity: 2,
      paymentStartedAt: null,
      delivery: { status: 'PENDING', recipientName: 'Ana Gómez' },
    });
    expect(await stock()).toBe(5);
  });

  it('reads products through the repository', async () => {
    const products = (
      await new PrismaProductRepository(prisma).findAll()
    )._unsafeUnwrap();

    expect(products.map((p) => p.sku)).toEqual(['MOL-CER-01']);
  });

  it('never reserves the same payment twice, even with concurrent requests', async () => {
    const tx = await createPending();

    const results = await Promise.all(
      Array.from({ length: 5 }, () => transactions.startPayment(tx.id)),
    );

    expect(results.map((r) => r._unsafeUnwrap()).filter(Boolean)).toHaveLength(
      1,
    );
  });

  it('finalize APPROVED deducts stock exactly once under concurrent polling', async () => {
    const tx = await createPending(2);

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        transactions.finalize(tx.id, 'APPROVED', null),
      ),
    );

    expect(results.every((r) => r.isOk())).toBe(true);
    expect(await stock()).toBe(3);
    const final = (await transactions.findById(tx.id))._unsafeUnwrap()!;
    expect(final).toMatchObject({
      status: 'APPROVED',
      delivery: { status: 'ASSIGNED' },
    });
    expect(final.finalizedAt).not.toBeNull();
  });

  it('finalize DECLINED keeps the stock and cancels the delivery', async () => {
    const tx = await createPending(2);

    await transactions.finalize(tx.id, 'DECLINED', 'Fondos insuficientes');

    expect(await stock()).toBe(5);
    expect((await transactions.findById(tx.id))._unsafeUnwrap()).toMatchObject({
      status: 'DECLINED',
      statusMessage: 'Fondos insuficientes',
      delivery: { status: 'CANCELLED' },
    });
  });

  it('paid but sold out: stock never goes negative and the delivery is ON_HOLD', async () => {
    const first = await createPending(4);
    const second = await createPending(4);

    await transactions.finalize(first.id, 'APPROVED', null);
    await transactions.finalize(second.id, 'APPROVED', null);

    expect(await stock()).toBe(1);
    expect(
      (await transactions.findById(second.id))._unsafeUnwrap()!.delivery,
    ).toMatchObject({
      status: 'ON_HOLD',
      statusReason: 'Sin stock al confirmar el pago; requiere reembolso.',
    });
  });

  it('lists only the payments that were sent and are still PENDING, oldest first', async () => {
    const notSent = await createPending();
    const first = await createPending();
    const second = await createPending();
    const closed = await createPending();
    for (const tx of [first, second, closed]) {
      (await transactions.startPayment(tx.id))._unsafeUnwrap();
    }
    (await transactions.finalize(closed.id, 'DECLINED', null))._unsafeUnwrap();

    const ids = (await transactions.findAwaitingPayment(10))._unsafeUnwrap();

    expect(ids).toEqual([first.id, second.id]);
    expect(ids).not.toContain(notSent.id);
    expect((await transactions.findAwaitingPayment(1))._unsafeUnwrap()).toEqual(
      [first.id],
    );
  });

  it('saves the gateway id and the visible card data', async () => {
    const tx = await createPending();

    const saved = (
      await transactions.savePayment(tx.id, {
        gatewayTransactionId: `gw-${tx.reference}`,
        card: { brand: 'VISA', lastFour: '4242' },
      })
    )._unsafeUnwrap();

    expect(saved).toMatchObject({
      gatewayTransactionId: `gw-${tx.reference}`,
      card: { brand: 'VISA', lastFour: '4242' },
    });
  });

  it('reuses a customer by email without overwriting their data', async () => {
    const first = (
      await customers.findOrCreate({
        email: 'ana@correo.co',
        fullName: 'Ana Gómez',
        phoneNumber: '3001234567',
      })
    )._unsafeUnwrap();
    const again = (
      await customers.findOrCreate({
        email: 'ana@correo.co',
        fullName: 'Impostor',
        phoneNumber: '3109999999',
      })
    )._unsafeUnwrap();

    expect(again).toEqual(first);
  });

  it('the database itself rejects a negative stock (CHECK constraint)', async () => {
    await expect(
      prisma.product.update({ where: { id: productId }, data: { stock: -1 } }),
    ).rejects.toThrow();
  });

  it('the database itself rejects a total that does not add up (CHECK constraint)', async () => {
    const customer = (
      await customers.findOrCreate({
        email: 'ana@correo.co',
        fullName: 'Ana Gómez',
        phoneNumber: '3001234567',
      })
    )._unsafeUnwrap();

    const result = await transactions.createPending({
      ...newTransaction(customer.id),
      totalAmountInCents: 1,
    });

    expect(result._unsafeUnwrapErr()).toEqual({
      type: 'PERSISTENCE_ERROR',
      operation: 'transactions.createPending',
    });
  });
});
