import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import checkout, { type CheckoutState } from './checkoutSlice';
import locations from './locationsSlice';
import products from './productsSlice';
import { loadCheckout, saveCheckout } from './persistence';

const rootReducer = combineReducers({ products, checkout, locations });

export type RootState = ReturnType<typeof rootReducer>;

export function createStore(
  preloaded?: { checkout?: CheckoutState },
  persist = true,
) {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: preloaded,
  });
  if (persist) {
    let last = store.getState().checkout;
    store.subscribe(() => {
      const { checkout } = store.getState();
      if (checkout !== last) {
        last = checkout;
        saveCheckout(checkout);
      }
    });
  }
  return store;
}

export const createAppStore = () => {
  const checkout = loadCheckout();
  return createStore(checkout ? { checkout } : undefined);
};

export type AppStore = ReturnType<typeof createStore>;
export type AppDispatch = AppStore['dispatch'];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
