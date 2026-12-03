import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import { api, ApiError } from '../services/api';
import { createStore } from '../store';
import { initialCheckoutState } from '../store/checkoutSlice';
import {
  config,
  delivery,
  otherProduct,
  product,
  transaction,
} from '../test/fixtures';
import { renderWithStore } from '../test/render';
import { CatalogPage } from './CatalogPage';
import { ProductPage } from './ProductPage';

afterEach(() => jest.restoreAllMocks());

const productRoute = {
  route: `/products/${product.id}`,
  path: '/products/:id',
};

describe('CatalogPage', () => {
  it('shows skeletons, then the products with price and stock', async () => {
    jest.spyOn(api, 'getProducts').mockResolvedValue([product, otherProduct]);
    renderWithStore(<CatalogPage />, { route: '/', path: '/' });
    expect(screen.getByLabelText('Cargando productos')).toBeInTheDocument();
    expect(
      await screen.findByText('Molino manual cerámico'),
    ).toBeInTheDocument();
    expect(screen.getByText('Más vendido')).toBeInTheDocument();
    expect(screen.getAllByText('$189.900')).toHaveLength(2);
    expect(screen.getByText('12 disponibles')).toBeInTheDocument();
    expect(screen.getByText('¡Quedan 2!')).toBeInTheDocument();
    expect(
      screen.getByText('2 productos · envío a todo Colombia'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Prensa francesa/ }),
    ).toHaveAttribute('href', `/products/${otherProduct.id}`);
  });

  it('shows an error with Reintentar', async () => {
    const user = userEvent.setup();
    jest
      .spyOn(api, 'getProducts')
      .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 'x'))
      .mockResolvedValueOnce([product]);
    renderWithStore(<CatalogPage />, { route: '/', path: '/' });
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(
      await screen.findByText('Molino manual cerámico'),
    ).toBeInTheDocument();
  });

  it('resumes a checkout in progress (e.g. after a reload)', async () => {
    jest.spyOn(api, 'getProducts').mockResolvedValue([product]);
    jest.spyOn(api, 'getProduct').mockResolvedValue(product);
    jest
      .spyOn(api, 'getTransaction')
      .mockResolvedValue(transaction({ paymentStarted: true }));
    const store = createStore(
      {
        checkout: {
          ...initialCheckoutState,
          step: 'RESULT',
          productId: product.id,
          transaction: transaction({ paymentStarted: true }),
        },
      },
      false,
    );
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/']}>
          <App />
        </MemoryRouter>
      </Provider>,
    );
    expect(
      await screen.findByText('Procesando el pago de'),
    ).toBeInTheDocument();
  });
});

describe('ProductPage', () => {
  it('loads the product and lets the user choose the quantity up to the stock', async () => {
    const user = userEvent.setup();
    jest.spyOn(api, 'getProduct').mockResolvedValue({ ...product, stock: 2 });
    const { store } = renderWithStore(<ProductPage />, productRoute);
    expect(screen.getByLabelText('Cargando producto')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: product.name }),
    ).toBeInTheDocument();
    expect(screen.getByText('Máximo 2')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Agregar una unidad' }),
    );
    expect(store.getState().checkout).toMatchObject({
      productId: product.id,
      quantity: 2,
    });
    expect(screen.getByText('$379.800')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Agregar una unidad' }),
    ).toBeDisabled();
  });

  it('opens the card modal after loading the config', async () => {
    const user = userEvent.setup();
    jest.spyOn(api, 'getProduct').mockResolvedValue(product);
    jest.spyOn(api, 'getCheckoutConfig').mockResolvedValue(config);
    renderWithStore(<ProductPage />, productRoute);
    await user.click(
      await screen.findByRole('button', {
        name: 'Pagar con tarjeta de crédito',
      }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Pago con tarjeta' }),
    ).toBeInTheDocument();
  });

  it('shows Reintentar when the payment system is down and does not open the modal', async () => {
    const user = userEvent.setup();
    jest.spyOn(api, 'getProduct').mockResolvedValue(product);
    jest
      .spyOn(api, 'getCheckoutConfig')
      .mockRejectedValueOnce(
        new ApiError('PAYMENT_GATEWAY_UNAVAILABLE', 'x', 502),
      )
      .mockResolvedValueOnce(config);
    renderWithStore(<ProductPage />, productRoute);
    await user.click(
      await screen.findByRole('button', {
        name: 'Pagar con tarjeta de crédito',
      }),
    );
    expect(
      await screen.findByText('No pudimos conectar con el sistema de pagos.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(
      await screen.findByRole('dialog', { name: 'Pago con tarjeta' }),
    ).toBeInTheDocument();
  });

  it('explains an out-of-stock error without a retry button and lets the user dismiss it', async () => {
    const user = userEvent.setup();
    jest.spyOn(api, 'getProduct').mockResolvedValue({ ...product, stock: 2 });
    renderWithStore(<ProductPage />, {
      ...productRoute,
      checkout: {
        productId: product.id,
        quantity: 2,
        error: {
          code: 'OUT_OF_STOCK',
          message: 'x',
          details: { available: 2 },
        },
      },
    });
    expect(
      await screen.findByText(
        'Solo quedan 2 unidades. Ajustamos la cantidad; no se hizo ningún cobro.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reintentar' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(
      screen.queryByText(
        'Solo quedan 2 unidades. Ajustamos la cantidad; no se hizo ningún cobro.',
      ),
    ).not.toBeInTheDocument();
  });

  it('disables buying a sold-out product', async () => {
    jest.spyOn(api, 'getProduct').mockResolvedValue({ ...product, stock: 0 });
    renderWithStore(<ProductPage />, productRoute);
    expect(
      await screen.findByRole('button', { name: 'Agotado' }),
    ).toBeDisabled();
    expect(screen.queryByText('Cantidad')).not.toBeInTheDocument();
  });

  it('shows the confirmation toast with the new stock after a purchase', async () => {
    const user = userEvent.setup();
    jest.spyOn(api, 'getProduct').mockResolvedValue({ ...product, stock: 11 });
    renderWithStore(<ProductPage />, {
      ...productRoute,
      checkout: { confirmation: { productId: product.id, reference: 'TX-1' } },
    });
    expect(
      await screen.findByText('El stock se actualizó: quedan 11'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(screen.queryByText('Compra confirmada')).not.toBeInTheDocument();
  });

  it('says when the purchase sold the last unit', async () => {
    jest.spyOn(api, 'getProduct').mockResolvedValue({ ...product, stock: 0 });
    renderWithStore(<ProductPage />, {
      ...productRoute,
      checkout: { confirmation: { productId: product.id, reference: 'TX-1' } },
    });
    expect(
      await screen.findByText('El stock se actualizó: se agotó'),
    ).toBeInTheDocument();
  });

  it('reloads the config when the page is reloaded with the modal open', async () => {
    jest.spyOn(api, 'getProduct').mockResolvedValue(product);
    const load = jest.spyOn(api, 'getCheckoutConfig').mockResolvedValue(config);
    renderWithStore(<ProductPage />, {
      ...productRoute,
      checkout: { step: 'CARD', productId: product.id, delivery },
    });
    expect(
      await screen.findByRole('dialog', { name: 'Pago con tarjeta' }),
    ).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('shows the summary and the result screens for its own checkout', async () => {
    jest.spyOn(api, 'getProduct').mockResolvedValue(product);
    const { unmount } = renderWithStore(<ProductPage />, {
      ...productRoute,
      checkout: {
        step: 'SUMMARY',
        productId: product.id,
        config,
        delivery,
        card: { brand: 'VISA', lastFour: '4242', installments: 1 },
        cardToken: 'tok_1',
      },
    });
    expect(
      await screen.findByRole('dialog', { name: 'Resumen' }),
    ).toBeInTheDocument();
    unmount();

    renderWithStore(<ProductPage />, {
      ...productRoute,
      checkout: {
        step: 'RESULT',
        productId: product.id,
        transaction: transaction({ status: 'APPROVED' }),
      },
    });
    expect(
      await screen.findByRole('heading', { name: '¡Pago aprobado!' }),
    ).toBeInTheDocument();
  });

  it('ignores the checkout of another product', async () => {
    jest.spyOn(api, 'getProduct').mockResolvedValue(product);
    renderWithStore(<ProductPage />, {
      ...productRoute,
      checkout: {
        step: 'PRODUCT',
        productId: 'other',
        quantity: 5,
        error: { code: 'INTERNAL_ERROR', message: 'Otro' },
      },
    });
    await screen.findByRole('heading', { name: product.name });
    expect(screen.queryByText('Otro')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1');
  });

  it('a product that does not exist links back to the catalog', async () => {
    jest
      .spyOn(api, 'getProduct')
      .mockRejectedValue(new ApiError('PRODUCT_NOT_FOUND', 'x', 404));
    renderWithStore(<ProductPage />, productRoute);
    expect(
      await screen.findByText('Este producto ya no está disponible.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reintentar' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Ver el catálogo' }),
    ).toHaveAttribute('href', '/');
  });

  it('a network failure can be retried', async () => {
    const user = userEvent.setup();
    jest
      .spyOn(api, 'getProduct')
      .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 'x'))
      .mockResolvedValueOnce(product);
    renderWithStore(<ProductPage />, productRoute);
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(
      await screen.findByRole('heading', { name: product.name }),
    ).toBeInTheDocument();
  });
});

describe('App', () => {
  it('sends unknown routes to the catalog', async () => {
    jest.spyOn(api, 'getProducts').mockResolvedValue([product]);
    render(
      <Provider store={createStore(undefined, false)}>
        <MemoryRouter initialEntries={['/no-existe']}>
          <App />
        </MemoryRouter>
      </Provider>,
    );
    await waitFor(() =>
      expect(screen.getByText('Equipo para tu café')).toBeInTheDocument(),
    );
  });
});
