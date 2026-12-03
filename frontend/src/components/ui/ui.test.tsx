import { act, render as baseRender, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { MemoryRouter } from 'react-router';
import { AppHeader, LanguageToggle } from './AppHeader';
import { Banner } from './Banner';
import { Button } from './Button';
import { CardBrandLogo } from './CardBrandLogo';
import { QuantitySelector } from './QuantitySelector';
import { StockChip } from './StockChip';
import { TextField } from './TextField';
import { Toast } from './Toast';
import { useFocusTrap } from './useFocusTrap';
import { withStore } from '../../test/render';

/** Los componentes traducen con useT(): necesitan el store (en español). */
const render = (ui: Parameters<typeof baseRender>[0]) =>
  baseRender(ui, { wrapper: withStore().wrapper });

describe('Button', () => {
  it('is disabled and announces when it is loading', () => {
    render(<Button loading>Pagar</Button>);
    const button = screen.getByRole('button', { name: 'Pagar' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveClass('btn btn--primary');
  });

  it('renders the variant and block style', () => {
    render(
      <Button variant="secondary" block className="x">
        Volver
      </Button>,
    );
    expect(screen.getByRole('button')).toHaveClass(
      'btn--secondary btn--block x',
    );
    expect(screen.getByRole('button')).not.toHaveAttribute('aria-busy');
  });
});

describe('TextField', () => {
  it('links the label and the error message', () => {
    render(
      <TextField
        label="CVC"
        error="El CVC tiene 3 dígitos."
        end={<span>icon</span>}
        mono
      />,
    );
    const input = screen.getByLabelText('CVC');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('El CVC tiene 3 dígitos.');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'El CVC tiene 3 dígitos.',
    );
    expect(screen.getByText('icon')).toBeInTheDocument();
  });

  it('shows a hint without the error role', () => {
    render(<TextField label="Email" hint="Te enviaremos el recibo" />);
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
      'Te enviaremos el recibo',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('QuantitySelector', () => {
  it('limits the value between 1 and the stock', async () => {
    const onChange = jest.fn();
    const { rerender } = render(
      <QuantitySelector value={1} max={2} onChange={onChange} />,
    );
    expect(
      screen.getByRole('button', { name: 'Quitar una unidad' }),
    ).toBeDisabled();
    await userEvent.click(
      screen.getByRole('button', { name: 'Agregar una unidad' }),
    );
    expect(onChange).toHaveBeenCalledWith(2);
    rerender(<QuantitySelector value={2} max={2} onChange={onChange} />);
    expect(
      screen.getByRole('button', { name: 'Agregar una unidad' }),
    ).toBeDisabled();
    await userEvent.click(
      screen.getByRole('button', { name: 'Quitar una unidad' }),
    );
    expect(onChange).toHaveBeenLastCalledWith(1);
    expect(screen.getByText('Máximo 2')).toBeInTheDocument();
  });
});

describe('StockChip', () => {
  it.each([
    [12, 'chip--ok', '12 disponibles'],
    [3, 'chip--low', '¡Quedan 3!'],
    [0, 'chip--out', 'Agotado'],
  ])('%d → %s', (stock, kind, text) => {
    render(<StockChip stock={stock} highlight />);
    expect(screen.getByTestId('stock')).toHaveClass(kind, 'chip--flash');
    expect(screen.getByTestId('stock')).toHaveTextContent(text);
  });
});

describe('CardBrandLogo', () => {
  it('draws VISA, MasterCard or nothing', () => {
    const { rerender, container } = render(<CardBrandLogo brand="VISA" />);
    expect(screen.getByRole('img', { name: 'VISA' })).toBeInTheDocument();
    rerender(<CardBrandLogo brand="MASTERCARD" size="sm" />);
    expect(screen.getByRole('img', { name: 'MasterCard' })).toHaveClass(
      'brand--sm',
    );
    rerender(<CardBrandLogo brand={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Banner', () => {
  it('shows an error with an action and a close button', async () => {
    const onClick = jest.fn();
    const onDismiss = jest.fn();
    render(
      <Banner action={{ label: 'Reintentar', onClick }} onDismiss={onDismiss}>
        Sin conexión
      </Banner>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Sin conexión');
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(onClick).toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalled();
  });

  it('uses the status role for information', () => {
    render(<Banner tone="info">Hola</Banner>);
    expect(screen.getByRole('status')).toHaveTextContent('Hola');
  });
});

describe('Toast', () => {
  it('closes by itself and with the button', async () => {
    jest.useFakeTimers();
    const onDismiss = jest.fn();
    render(
      <Toast
        title="Compra confirmada"
        message="Quedan 11"
        onDismiss={onDismiss}
        durationMs={1000}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Compra confirmadaQuedan 11',
    );
    act(() => jest.advanceTimersByTime(1000));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });
});

describe('AppHeader', () => {
  it('shows the brand or the back link', () => {
    const { rerender } = render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Molienda' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(screen.getByText('Pago seguro')).toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <AppHeader back end={<span>Paso 4</span>} />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole('link', { name: '‹ Catálogo' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Paso 4')).toBeInTheDocument();
  });
});

describe('LanguageToggle', () => {
  it('switches the interface language and remembers it', async () => {
    const { store, wrapper } = withStore('es');
    baseRender(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>,
      { wrapper },
    );
    expect(screen.getByText('Pago seguro')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Cambiar idioma a inglés' }),
    );
    expect(store.getState().ui.language).toBe('en');
    expect(screen.getByText('Secure payment')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Switch language to Spanish' }),
    ).toHaveTextContent('ES');
    await userEvent.click(
      screen.getByRole('button', { name: 'Switch language to Spanish' }),
    );
    expect(store.getState().ui.language).toBe('es');
  });

  it('renders on its own', () => {
    render(<LanguageToggle />);
    expect(screen.getByRole('button')).toHaveTextContent('EN');
  });
});

describe('useFocusTrap', () => {
  function Dialog({
    onEscape,
    empty = false,
  }: {
    onEscape?: () => void;
    empty?: boolean;
  }) {
    const ref = useRef<HTMLDivElement>(null);
    useFocusTrap(ref, onEscape);
    return (
      <div ref={ref} tabIndex={-1} data-testid="dialog">
        {!empty && (
          <>
            <button>Primero</button>
            <button>Último</button>
          </>
        )}
      </div>
    );
  }

  it('focuses the dialog, keeps Tab inside and closes with Escape', async () => {
    const onEscape = jest.fn();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    const { unmount } = render(<Dialog onEscape={onEscape} />);
    expect(screen.getByTestId('dialog')).toHaveFocus();

    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Último' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Primero' })).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Último' })).toHaveFocus();
    await userEvent.keyboard('a');
    await userEvent.keyboard('{Escape}');
    expect(onEscape).toHaveBeenCalled();

    unmount();
    expect(outside).toHaveFocus();
    outside.remove();
  });

  it('ignores Escape without a handler and Tab without focusable items', async () => {
    render(<Dialog empty />);
    await userEvent.keyboard('{Escape}');
    await userEvent.tab();
    expect(screen.getByTestId('dialog')).toBeInTheDocument();
  });
});
