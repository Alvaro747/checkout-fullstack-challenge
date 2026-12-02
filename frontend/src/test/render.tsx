import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router';
import { createStore } from '../store';
import {
  initialCheckoutState,
  type CheckoutState,
} from '../store/checkoutSlice';

/** Renderiza con un store real (sin persistencia) y el router en la ruta indicada. */
export function renderWithStore(
  ui: ReactElement,
  {
    checkout = {},
    route = '/test',
    path = '*',
  }: { checkout?: Partial<CheckoutState>; route?: string; path?: string } = {},
) {
  const store = createStore(
    { checkout: { ...initialCheckoutState, ...checkout } },
    false,
  );
  const result = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
          <Route path="/" element={<p>Página del catálogo</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  return { store, ...result };
}
