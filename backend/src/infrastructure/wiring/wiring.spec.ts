import type { ConfigService } from '@nestjs/config';
import type { FactoryProvider } from '@nestjs/common';
import { GetProducts } from '../../application/queries';
import { PAYMENT_GATEWAY } from '../../domain/payment-gateway';
import { PRODUCT_REPOSITORY } from '../../domain/repositories';
import type { AppConfig } from '../config';
import { HttpPaymentGateway } from '../payment-gateway/http-payment-gateway';
import { adapterProviders, FEES } from './adapters.providers';
import { useCaseProvider } from './use-case.provider';
import { useCaseProviders } from './use-cases.providers';

const config = {
  get: (key: keyof AppConfig) =>
    ({
      payment: {
        apiUrl: 'https://sandbox.example.com/v1',
        publicKey: 'pub_test',
        privateKey: 'prv_test',
        integrityKey: 'int_test',
      },
      fees: { baseFeeInCents: 300_000, deliveryFeeInCents: 1_000_000 },
    })[key as 'payment' | 'fees'],
} as unknown as ConfigService<AppConfig, true>;

const factoryFor = (token: unknown) =>
  adapterProviders.find(
    (p): p is FactoryProvider =>
      typeof p === 'object' && 'useFactory' in p && p.provide === token,
  )!;

describe('wiring', () => {
  it('builds a use case with its injected ports, in order', () => {
    const provider = useCaseProvider(GetProducts, [PRODUCT_REPOSITORY]);
    const products = { findAll: jest.fn(), findById: jest.fn() };

    expect(provider).toMatchObject({
      provide: GetProducts,
      inject: [PRODUCT_REPOSITORY],
    });
    expect(provider.useFactory(products)).toBeInstanceOf(GetProducts);
  });

  it('connects the payment gateway port and the fees from the configuration', () => {
    expect(factoryFor(PAYMENT_GATEWAY).useFactory(config)).toBeInstanceOf(
      HttpPaymentGateway,
    );
    expect(factoryFor(FEES).useFactory(config)).toEqual({
      baseFeeInCents: 300_000,
      deliveryFeeInCents: 1_000_000,
    });
  });

  it('registers every use case once', () => {
    const provided = useCaseProviders.map(
      (p) => (p as FactoryProvider).provide,
    );
    expect(new Set(provided).size).toBe(provided.length);
    expect(provided).toHaveLength(10);
  });
});
