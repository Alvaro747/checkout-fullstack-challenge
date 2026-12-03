import { deliveryOutcome } from './delivery';

describe('deliveryOutcome', () => {
  it('assigns the delivery when the payment is approved and stock was reserved', () => {
    expect(deliveryOutcome('APPROVED', true)).toEqual({
      status: 'ASSIGNED',
      reason: null,
    });
  });

  it('puts the delivery ON_HOLD when it was paid but sold out (edge case)', () => {
    expect(deliveryOutcome('APPROVED', false)).toEqual({
      status: 'ON_HOLD',
      reason: 'Sin stock al confirmar el pago; requiere reembolso.',
    });
  });

  it.each(['DECLINED', 'VOIDED', 'ERROR'] as const)(
    'cancels the delivery when the payment is %s',
    (status) => {
      expect(deliveryOutcome(status, false).status).toBe('CANCELLED');
    },
  );
});
