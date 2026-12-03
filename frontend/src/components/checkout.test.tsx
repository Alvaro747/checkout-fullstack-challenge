import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api, ApiError } from '../services/api';
import * as tokenizer from '../services/cardTokenizer';
import {
  config,
  delivery,
  departments,
  product,
  transaction,
} from '../test/fixtures';
import { renderWithStore } from '../test/render';
import { EMPTY_DELIVERY } from '../utils/delivery';
import { CardDeliveryModal } from './CardDeliveryModal';
import { ResultScreen } from './ResultScreen';
import { SummaryBackdrop } from './SummaryBackdrop';

beforeEach(() => {
  jest.spyOn(api, 'getLocations').mockResolvedValue(departments);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const savedCard = { brand: 'VISA' as const, lastFour: '4242', installments: 1 };

async function fillCard(
  user: ReturnType<typeof userEvent.setup>,
  number = '4242424242424242',
) {
  await user.type(screen.getByLabelText('Número de tarjeta'), number);
  await user.type(screen.getByLabelText('Vence'), '0828');
  await user.type(screen.getByLabelText('CVC'), '123');
  await user.type(
    screen.getByLabelText('Nombre como aparece en la tarjeta'),
    'Ana Gómez',
  );
}

describe('CardDeliveryModal · tarjeta', () => {
  it('formats the number, detects the brand and enables Continuar only when valid', async () => {
    const user = userEvent.setup();
    renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'CARD', config },
    });
    expect(
      screen.getByRole('dialog', { name: 'Pago con tarjeta' }),
    ).toHaveFocus();
    const next = screen.getByRole('button', { name: 'Continuar' });
    expect(next).toBeDisabled();

    await user.type(screen.getByLabelText('Número de tarjeta'), '4242');
    expect(document.querySelector('.card-preview__number')).toHaveTextContent(
      '4242 •••• •••• ••••',
    );
    await user.clear(screen.getByLabelText('Número de tarjeta'));
    await user.type(
      screen.getByLabelText('Número de tarjeta'),
      '5555555555554444',
    );
    expect(screen.getByLabelText('Número de tarjeta')).toHaveValue(
      '5555 5555 5555 4444',
    );
    expect(screen.getAllByRole('img', { name: 'MasterCard' })).not.toHaveLength(
      0,
    );

    await user.clear(screen.getByLabelText('Número de tarjeta'));
    await fillCard(user);
    expect(screen.getAllByRole('img', { name: 'VISA' })).not.toHaveLength(0);
    expect(screen.getByLabelText('Vence')).toHaveValue('08/28');
    expect(next).toBeEnabled();
  });

  it('shows errors when leaving a field, not while typing', async () => {
    const user = userEvent.setup();
    renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'CARD', config },
    });
    await user.type(screen.getByLabelText('CVC'), '12abc');
    expect(screen.getByLabelText('CVC')).toHaveValue('12');
    expect(
      screen.queryByText('El CVC tiene 3 dígitos.'),
    ).not.toBeInTheDocument();
    await user.tab();
    expect(screen.getByText('El CVC tiene 3 dígitos.')).toBeInTheDocument();
  });

  it('never tokenizes an invalid form, even if it gets submitted', async () => {
    const user = userEvent.setup();
    const tokenize = jest.spyOn(tokenizer, 'tokenizeCard');
    renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'CARD', config },
    });
    await user.type(screen.getByLabelText('Número de tarjeta'), '4242');
    fireEvent.submit(
      screen.getByRole('button', { name: 'Continuar' }).closest('form')!,
    );
    expect(screen.getByText('El número está incompleto.')).toBeInTheDocument();
    expect(
      screen.getByText('Ingresa la fecha de vencimiento.'),
    ).toBeInTheDocument();
    expect(tokenize).not.toHaveBeenCalled();
  });

  it('tokenizes and moves on to the delivery step', async () => {
    const user = userEvent.setup();
    jest
      .spyOn(tokenizer, 'tokenizeCard')
      .mockResolvedValue({ token: 'tok_1', brand: 'VISA', lastFour: '4242' });
    const { store } = renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'CARD', config },
    });
    await fillCard(user);
    await user.selectOptions(screen.getByLabelText('Cuotas'), '6');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(
      await screen.findByLabelText('Nombre de quien recibe'),
    ).toBeInTheDocument();
    expect(store.getState().checkout.card).toEqual({
      brand: 'VISA',
      lastFour: '4242',
      installments: 6,
    });
    expect(screen.getByText('1 · Tarjeta ✓')).toBeInTheDocument();
  });

  it('shows the gateway rejection on the number field', async () => {
    const user = userEvent.setup();
    jest
      .spyOn(tokenizer, 'tokenizeCard')
      .mockRejectedValue(
        new ApiError(
          'CARD_TOKENIZATION_FAILED',
          'La pasarela no aceptó esta tarjeta.',
        ),
      );
    renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'CARD', config },
    });
    await fillCard(user);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(
      await screen.findByText(
        'La pasarela no aceptó esta tarjeta. Revisa los datos o usa otra tarjeta.',
      ),
    ).toBeInTheDocument();
  });

  it('shows general errors in a banner that can be dismissed', async () => {
    const user = userEvent.setup();
    renderWithStore(<CardDeliveryModal />, {
      checkout: {
        step: 'CARD',
        config,
        error: { code: 'NETWORK_ERROR', message: 'Sin conexión.' },
      },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Sin conexión.');
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(screen.queryByText('Sin conexión.')).not.toBeInTheDocument();
  });

  it('shows the notice after a reload and reuses an already validated card', async () => {
    const user = userEvent.setup();
    const { store } = renderWithStore(<CardDeliveryModal />, {
      checkout: {
        step: 'CARD',
        config,
        card: savedCard,
        cardToken: 'tok_1',
        notice: 'checkout.reenterCard',
      },
    });
    expect(screen.getByText('VISA •••• 4242')).toBeInTheDocument();
    expect(screen.getByText('Validada · 1 cuota')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(store.getState().checkout.step).toBe('DELIVERY');
  });

  it('lets the user change an already validated card', async () => {
    const user = userEvent.setup();
    renderWithStore(<CardDeliveryModal />, {
      checkout: {
        step: 'CARD',
        config,
        card: { ...savedCard, brand: null, installments: 3 },
        cardToken: 'tok_1',
      },
    });
    expect(screen.getByText('Tarjeta •••• 4242')).toBeInTheDocument();
    expect(screen.getByText('Validada · 3 cuotas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cambiar' }));
    expect(screen.getByLabelText('Número de tarjeta')).toHaveValue('');
  });

  it('closes with the ✕, with Escape and by tapping outside', async () => {
    const user = userEvent.setup();
    const { store } = renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'CARD', config },
    });
    await user.keyboard('{Escape}');
    expect(store.getState().checkout.step).toBe('PRODUCT');

    const other = renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'CARD', config },
    });
    await user.click(other.getAllByRole('button', { name: 'Cerrar' }).at(-1)!);
    expect(other.store.getState().checkout.step).toBe('PRODUCT');

    const third = renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'CARD', config },
    });
    await user.click(third.container.querySelector('.overlay')!);
    expect(third.store.getState().checkout.step).toBe('PRODUCT');
  });
});

describe('CardDeliveryModal · entrega', () => {
  it('saves every change, validates on blur and goes to the summary', async () => {
    const user = userEvent.setup();
    const { store } = renderWithStore(<CardDeliveryModal />, {
      checkout: {
        step: 'DELIVERY',
        config,
        card: savedCard,
        cardToken: 'tok_1',
        delivery: EMPTY_DELIVERY,
      },
    });
    const submit = screen.getByRole('button', { name: 'Ver resumen' });
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText('Email'), 'ana@');
    await user.tab();
    expect(
      screen.getByText('Revisa el email, por ejemplo ana@correo.co.'),
    ).toBeInTheDocument();
    expect(store.getState().checkout.delivery.email).toBe('ana@');

    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'ana@correo.co');
    await user.type(
      screen.getByLabelText('Nombre de quien recibe'),
      'Ana Gómez',
    );
    await user.type(screen.getByLabelText('Celular'), '3001234567');
    await user.type(screen.getByLabelText('Dirección'), 'Cl. 10 #5-20');
    const region = screen.getByRole('combobox', { name: 'Departamento' });
    const city = screen.getByRole('combobox', { name: 'Ciudad' });
    await waitFor(() => expect(region).toBeEnabled());
    expect(city).toBeDisabled();
    await user.click(region);
    await user.click(screen.getByRole('option', { name: 'Antioquia' }));
    expect(city).toBeEnabled();
    await user.type(city, 'mede');
    await user.click(screen.getByRole('option', { name: 'Medellín' }));
    expect(store.getState().checkout.delivery).toMatchObject({
      region: 'Antioquia',
      city: 'Medellín',
    });
    const [terms, data] = screen.getAllByRole('checkbox');
    await user.click(terms!);
    await user.click(terms!);
    await user.tab();
    expect(
      screen.getByText('Debes aceptar el reglamento para pagar.'),
    ).toBeInTheDocument();
    await user.click(terms!);
    await user.click(data!);
    expect(
      screen.getByRole('link', { name: 'reglamento de usuarios' }),
    ).toHaveAttribute('href', config.acceptance.acceptancePermalink);
    expect(submit).toBeEnabled();
    await user.click(submit);
    expect(store.getState().checkout.step).toBe('SUMMARY');
  });

  it('clears the city when the department changes, keeps it if it still applies', async () => {
    const user = userEvent.setup();
    const { store } = renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'DELIVERY', config, delivery },
    });
    const region = screen.getByRole('combobox', { name: 'Departamento' });
    await waitFor(() => expect(region).toBeEnabled());
    await user.click(region);
    await user.click(screen.getByRole('option', { name: 'Antioquia' }));
    expect(store.getState().checkout.delivery.city).toBe('Medellín');
    await user.click(region);
    await user.click(screen.getByRole('option', { name: 'Valle del Cauca' }));
    expect(store.getState().checkout.delivery).toMatchObject({
      region: 'Valle del Cauca',
      city: '',
    });
  });

  it('offers Reintentar when the list of places cannot be loaded', async () => {
    const user = userEvent.setup();
    jest
      .spyOn(api, 'getLocations')
      .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 'x'))
      .mockResolvedValueOnce(departments);
    renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'DELIVERY', config, delivery },
    });
    expect(
      await screen.findByText(
        'No pudimos cargar los departamentos y ciudades.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Departamento' }),
    ).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'Departamento' }),
      ).toBeEnabled(),
    );
  });

  it('marks every field if incomplete data gets submitted', () => {
    const { store } = renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'DELIVERY', config, delivery: EMPTY_DELIVERY },
    });
    fireEvent.submit(
      screen.getByRole('button', { name: 'Ver resumen' }).closest('form')!,
    );
    expect(store.getState().checkout.step).toBe('DELIVERY');
    expect(
      screen.getByText('Escribe el nombre de quien recibe.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Debes aceptar el reglamento para pagar.'),
    ).toBeInTheDocument();
  });

  it('goes back to the card step', async () => {
    const user = userEvent.setup();
    const { store } = renderWithStore(<CardDeliveryModal />, {
      checkout: { step: 'DELIVERY', config, delivery },
    });
    expect(screen.getByText('1 · Tarjeta')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '‹ Tarjeta' }));
    expect(store.getState().checkout.step).toBe('CARD');
  });
});

describe('SummaryBackdrop', () => {
  const summary = {
    step: 'SUMMARY' as const,
    productId: product.id,
    quantity: 2,
    config,
    card: savedCard,
    cardToken: 'tok_1',
    delivery,
  };

  it('shows the context in the back layer and the receipt in the front layer', () => {
    renderWithStore(<SummaryBackdrop product={product} />, {
      checkout: summary,
    });
    expect(screen.getByRole('dialog', { name: 'Resumen' })).toBeInTheDocument();
    expect(screen.getByText('Cantidad: 2')).toBeInTheDocument();
    expect(screen.getByText('VISA •••• 4242')).toBeInTheDocument();
    expect(screen.getByText('Medellín, Antioquia')).toBeInTheDocument();
    expect(screen.getByText('$379.800')).toBeInTheDocument();
    expect(screen.getByText('$3.000')).toBeInTheDocument();
    expect(screen.getByText('$10.000')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Pagar $392.800' }),
    ).toBeEnabled();
  });

  it('pays and goes to the result', async () => {
    const user = userEvent.setup();
    jest.spyOn(api, 'getCheckoutConfig').mockResolvedValue(config);
    jest.spyOn(api, 'createTransaction').mockResolvedValue(transaction());
    jest
      .spyOn(api, 'payTransaction')
      .mockResolvedValue(transaction({ paymentStarted: true }));
    const { store } = renderWithStore(<SummaryBackdrop product={product} />, {
      checkout: summary,
    });
    await user.click(screen.getByRole('button', { name: 'Pagar $392.800' }));
    await waitFor(() => expect(store.getState().checkout.step).toBe('RESULT'));
  });

  it('shows an error with Reintentar, and the wait time when rate limited', async () => {
    const user = userEvent.setup();
    jest.spyOn(api, 'getCheckoutConfig').mockResolvedValue(config);
    const pay = jest
      .spyOn(api, 'payTransaction')
      .mockResolvedValue(transaction({ paymentStarted: true }));
    const { store, unmount } = renderWithStore(
      <SummaryBackdrop product={product} />,
      {
        checkout: {
          ...summary,
          transaction: transaction(),
          error: { code: 'NETWORK_ERROR', message: 'Sin conexión.' },
        },
      },
    );
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(store.getState().checkout.step).toBe('RESULT'));
    expect(pay).toHaveBeenCalledTimes(1);
    unmount();

    renderWithStore(<SummaryBackdrop product={product} />, {
      checkout: {
        ...summary,
        quantity: 1,
        card: { ...savedCard, brand: null, installments: 2 },
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Demasiados intentos.',
          retryAfterSeconds: 30,
        },
      },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Demasiados intentos. Espera un momento. Intenta de nuevo en 30 s.',
    );
    expect(
      screen.queryByRole('button', { name: 'Reintentar' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Tarjeta •••• 4242')).toBeInTheDocument();
    expect(screen.getByText('2 cuotas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('goes back to edit the data (button or Escape)', async () => {
    const user = userEvent.setup();
    const { store } = renderWithStore(<SummaryBackdrop product={product} />, {
      checkout: summary,
    });
    await user.click(screen.getByRole('button', { name: '‹ Editar datos' }));
    expect(store.getState().checkout.step).toBe('DELIVERY');

    const other = renderWithStore(<SummaryBackdrop product={product} />, {
      checkout: summary,
    });
    await user.keyboard('{Escape}');
    expect(other.store.getState().checkout.step).toBe('DELIVERY');
  });

  it('renders nothing without config or card (e.g. right after a reload)', () => {
    const { container } = renderWithStore(
      <SummaryBackdrop product={product} />,
      {
        checkout: { ...summary, config: null },
      },
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ResultScreen', () => {
  const card = { brand: 'VISA', lastFour: '4242' };

  it('polls with increasing waits until the payment is final', async () => {
    jest.useFakeTimers();
    const get = jest
      .spyOn(api, 'getTransaction')
      .mockResolvedValueOnce(transaction({ paymentStarted: true }))
      .mockResolvedValueOnce(
        transaction({ status: 'APPROVED', paymentStarted: true, card }),
      );
    renderWithStore(<ResultScreen />, {
      checkout: {
        step: 'RESULT',
        transaction: transaction({ paymentStarted: true, card }),
      },
    });
    expect(screen.getByText('Procesando el pago de')).toBeInTheDocument();
    expect(screen.getByText('$202.900')).toBeInTheDocument();
    expect(screen.getByText('VISA •••• 4242')).toBeInTheDocument();
    expect(screen.getByText('Esperando confirmación…')).toBeInTheDocument();

    await act(() => jest.advanceTimersByTimeAsync(2000));
    expect(get).toHaveBeenCalledTimes(1);
    await act(() => jest.advanceTimersByTimeAsync(2000));
    expect(get).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole('heading', { name: '¡Pago aprobado!' }),
    ).toBeInTheDocument();
    await act(() => jest.advanceTimersByTimeAsync(20000));
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('stops after ~60 s and lets the user check again', async () => {
    jest.useFakeTimers();
    const get = jest
      .spyOn(api, 'getTransaction')
      .mockResolvedValue(transaction({ paymentStarted: true }));
    renderWithStore(<ResultScreen />, {
      checkout: {
        step: 'RESULT',
        transaction: transaction({ paymentStarted: true }),
      },
    });
    await act(() => jest.advanceTimersByTimeAsync(70_000));
    expect(screen.getByText('Tu pago sigue en proceso')).toBeInTheDocument();
    const calls = get.mock.calls.length;
    await act(() => jest.advanceTimersByTimeAsync(30_000));
    expect(get).toHaveBeenCalledTimes(calls);

    get.mockResolvedValue(
      transaction({ status: 'DECLINED', paymentStarted: true }),
    );
    act(() =>
      screen.getByRole('button', { name: 'Consultar de nuevo' }).click(),
    );
    await act(() => jest.advanceTimersByTimeAsync(2000));
    expect(
      screen.getByRole('heading', { name: 'Pago rechazado' }),
    ).toBeInTheDocument();
  });

  it('stops polling and resets when the transaction no longer exists', async () => {
    jest.useFakeTimers();
    const get = jest
      .spyOn(api, 'getTransaction')
      .mockRejectedValue(new ApiError('TRANSACTION_NOT_FOUND', 'x', 404));
    const { store } = renderWithStore(<ResultScreen />, {
      checkout: {
        step: 'RESULT',
        productId: product.id,
        transaction: transaction({ paymentStarted: true }),
      },
    });
    await act(() => jest.advanceTimersByTimeAsync(2000));
    expect(store.getState().checkout.step).toBe('PRODUCT');
    await act(() => jest.advanceTimersByTimeAsync(20000));
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('APPROVED: shows the receipt and goes back to the product', async () => {
    const user = userEvent.setup();
    jest
      .spyOn(api, 'getStock')
      .mockResolvedValue({ productId: product.id, stock: 11, available: true });
    const approved = transaction({
      status: 'APPROVED',
      paymentStarted: true,
      card,
      delivery: { ...transaction().delivery, status: 'ASSIGNED' },
    });
    const { store } = renderWithStore(<ResultScreen />, {
      checkout: {
        step: 'RESULT',
        productId: product.id,
        transaction: approved,
      },
    });
    expect(
      screen.getByRole('heading', { name: '¡Pago aprobado!' }),
    ).toHaveFocus();
    expect(
      screen.getByText('Tu pedido quedó asignado para entrega.'),
    ).toBeInTheDocument();
    expect(screen.getByText('TX-8F2K91AB')).toBeInTheDocument();
    expect(screen.getByText('Entrega asignada')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Intentar con otra tarjeta' }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Volver al producto' }),
    );
    await waitFor(() =>
      expect(store.getState().checkout.confirmation).toEqual({
        productId: product.id,
        reference: approved.reference,
      }),
    );
  });

  it('APPROVED: goes back to the product by itself after a countdown', async () => {
    jest.useFakeTimers();
    jest
      .spyOn(api, 'getStock')
      .mockResolvedValue({ productId: product.id, stock: 11, available: true });
    const { store } = renderWithStore(<ResultScreen />, {
      checkout: {
        step: 'RESULT',
        productId: product.id,
        transaction: transaction({ status: 'APPROVED' }),
      },
    });
    expect(
      screen.getByText(/Volvemos al producto en 10 s/),
    ).toBeInTheDocument();
    // Cada segundo re-renderiza y programa el siguiente: se avanza de a un segundo.
    const tick = () => act(() => jest.advanceTimersByTimeAsync(1000));
    for (let i = 0; i < 3; i++) await tick();
    expect(screen.getByText(/Volvemos al producto en 7 s/)).toBeInTheDocument();
    for (let i = 0; i < 8; i++) await tick();
    expect(store.getState().checkout.step).toBe('PRODUCT');
    expect(store.getState().checkout.confirmation?.productId).toBe(product.id);
  });

  it('APPROVED: the user can stay on the result', async () => {
    jest.useFakeTimers();
    const { store } = renderWithStore(<ResultScreen />, {
      checkout: {
        step: 'RESULT',
        productId: product.id,
        transaction: transaction({ status: 'APPROVED' }),
      },
    });
    act(() => screen.getByRole('button', { name: 'Quedarme aquí' }).click());
    expect(screen.queryByText(/Volvemos al producto/)).not.toBeInTheDocument();
    await act(() => jest.advanceTimersByTimeAsync(15000));
    expect(store.getState().checkout.step).toBe('RESULT');
  });

  it('a declined payment never leaves by itself (the user may want another card)', () => {
    renderWithStore(<ResultScreen />, {
      checkout: {
        step: 'RESULT',
        transaction: transaction({ status: 'DECLINED' }),
      },
    });
    expect(screen.queryByText(/Volvemos al producto/)).not.toBeInTheDocument();
  });

  it('can be shown in English', () => {
    const { store } = renderWithStore(<ResultScreen />, {
      checkout: {
        step: 'RESULT',
        transaction: transaction({ status: 'DECLINED' }),
      },
    });
    act(() => {
      store.dispatch({ type: 'ui/languageChanged', payload: 'en' });
    });
    expect(
      screen.getByRole('heading', { name: 'Payment declined' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Try another card' }),
    ).toBeInTheDocument();
  });

  it('APPROVED but out of stock: explains the refund', () => {
    renderWithStore(<ResultScreen />, {
      checkout: {
        step: 'RESULT',
        transaction: transaction({
          status: 'APPROVED',
          delivery: { ...transaction().delivery, status: 'ON_HOLD' },
        }),
      },
    });
    expect(screen.getByText(/Te devolveremos el dinero/)).toBeInTheDocument();
    expect(screen.getByText('En espera de reembolso')).toBeInTheDocument();
  });

  it.each([
    ['DECLINED', 'Pago rechazado', 'Rechazado', /Tu banco no aprobó/],
    ['VOIDED', 'Pago anulado', 'Anulado', /fue anulada/],
    [
      'ERROR',
      'No pudimos procesar el pago',
      'Error',
      /problema con el sistema de pagos/,
    ],
  ] as const)(
    '%s: says there was no charge and offers another card',
    async (status, title, label, text) => {
      const user = userEvent.setup();
      const { store } = renderWithStore(<ResultScreen />, {
        checkout: {
          step: 'RESULT',
          delivery,
          transaction: transaction({
            status,
            statusMessage: 'Fondos insuficientes',
            card,
          }),
        },
      });
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
      expect(screen.getByText(text)).toBeInTheDocument();
      expect(
        screen.getByText('Motivo: Fondos insuficientes'),
      ).toBeInTheDocument();
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.queryByText('Total pagado')).not.toBeInTheDocument();
      await user.click(
        screen.getByRole('button', { name: 'Intentar con otra tarjeta' }),
      );
      expect(store.getState().checkout).toMatchObject({
        step: 'CARD',
        delivery,
        transaction: null,
      });
    },
  );

  it('renders nothing without a transaction', () => {
    const { container } = renderWithStore(<ResultScreen />, {
      checkout: { step: 'RESULT' },
    });
    expect(container).toBeEmptyDOMElement();
  });
});
