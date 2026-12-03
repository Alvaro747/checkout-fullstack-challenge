import { LANGUAGE_STORAGE_KEY } from '../i18n';
import { delivery } from '../test/fixtures';
import { createAppStore, createStore } from '.';
import { deliveryChanged, quantityChanged } from './checkoutSlice';
import { STORAGE_KEY } from './persistence';
import { languageChanged } from './uiSlice';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

it('saves the checkout in sessionStorage on every change and restores it after a reload', () => {
  const store = createAppStore();
  store.dispatch(quantityChanged({ productId: 'p1', quantity: 2 }));
  store.dispatch(deliveryChanged(delivery));
  expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY)!)).toMatchObject({
    productId: 'p1',
    quantity: 2,
  });
  // Los datos personales no quedan en localStorage.
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

  const reloaded = createAppStore();
  expect(reloaded.getState().checkout).toMatchObject({
    productId: 'p1',
    quantity: 2,
    delivery,
  });
});

it('remembers the language in localStorage', () => {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es');
  const store = createAppStore();
  expect(store.getState().ui.language).toBe('es');
  store.dispatch(languageChanged('en'));
  expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
  expect(createAppStore().getState().ui.language).toBe('en');
});

it('does not write when only the products change or persistence is off', () => {
  const store = createStore(undefined, false);
  store.dispatch(quantityChanged({ productId: 'p1', quantity: 2 }));
  expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();

  const persisted = createAppStore();
  const setItem = jest.spyOn(Storage.prototype, 'setItem');
  persisted.dispatch({ type: 'products/unrelated' });
  expect(setItem).not.toHaveBeenCalled();
  setItem.mockRestore();
});
