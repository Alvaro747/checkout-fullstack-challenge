import { delivery } from '../test/fixtures';
import { createAppStore, createStore } from '.';
import { deliveryChanged, quantityChanged } from './checkoutSlice';
import { STORAGE_KEY } from './persistence';

beforeEach(() => localStorage.clear());

it('saves the checkout on every change and restores it in a new store', () => {
  const store = createAppStore();
  store.dispatch(quantityChanged({ productId: 'p1', quantity: 2 }));
  store.dispatch(deliveryChanged(delivery));
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({
    productId: 'p1',
    quantity: 2,
  });

  const reloaded = createAppStore();
  expect(reloaded.getState().checkout).toMatchObject({
    productId: 'p1',
    quantity: 2,
    delivery,
  });
});

it('does not write when only the products change or persistence is off', () => {
  const store = createStore(undefined, false);
  store.dispatch(quantityChanged({ productId: 'p1', quantity: 2 }));
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

  const persisted = createAppStore();
  const setItem = jest.spyOn(Storage.prototype, 'setItem');
  persisted.dispatch({ type: 'products/unrelated' });
  expect(setItem).not.toHaveBeenCalled();
  setItem.mockRestore();
});
