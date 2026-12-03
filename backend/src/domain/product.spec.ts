import { aProduct } from '../application/testing/fakes';
import { ensureStock } from './product';

describe('ensureStock', () => {
  const product = aProduct({ stock: 2 });

  it('accepts a quantity up to the available stock', () => {
    expect(ensureStock(product, 2).isOk()).toBe(true);
  });

  it('rejects with OUT_OF_STOCK reporting available and requested units', () => {
    expect(ensureStock(product, 3)._unsafeUnwrapErr()).toEqual({
      type: 'OUT_OF_STOCK',
      available: 2,
      requested: 3,
    });
  });
});
