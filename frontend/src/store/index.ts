import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { detectLanguage, saveLanguage } from '../i18n';
import checkout, { type CheckoutState } from './checkoutSlice';
import locations from './locationsSlice';
import products from './productsSlice';
import { loadCheckout, saveCheckout } from './persistence';
import ui, { type UiState } from './uiSlice';

const rootReducer = combineReducers({ products, checkout, locations, ui });

export type RootState = ReturnType<typeof rootReducer>;

export function createStore(
  preloaded?: { checkout?: CheckoutState; ui?: UiState },
  persist = true,
) {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: preloaded,
  });
  if (persist) {
    let { checkout: lastCheckout, ui: lastUi } = store.getState();
    store.subscribe(() => {
      const { checkout, ui } = store.getState();
      if (checkout !== lastCheckout) {
        lastCheckout = checkout;
        saveCheckout(checkout);
      }
      if (ui !== lastUi) {
        lastUi = ui;
        saveLanguage(ui.language);
      }
    });
  }
  return store;
}

export const createAppStore = () => {
  const checkout = loadCheckout();
  return createStore({
    ...(checkout ? { checkout } : {}),
    ui: { language: detectLanguage() },
  });
};

export type AppStore = ReturnType<typeof createStore>;
export type AppDispatch = AppStore['dispatch'];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
