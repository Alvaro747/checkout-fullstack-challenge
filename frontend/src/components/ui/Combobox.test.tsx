import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { filterOptions } from '../../utils/delivery';
import { Combobox } from './Combobox';

const OPTIONS = [
  'Bogotá, D.C.',
  'Boyacá',
  'Antioquia',
  'Norte de Santander',
  'Santander',
];

function Harness({
  initial = '',
  onBlur,
  disabled,
}: {
  initial?: string;
  onBlur?: () => void;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <Combobox
        label="Departamento"
        options={OPTIONS}
        value={value}
        onChange={setValue}
        onBlur={onBlur}
        disabled={disabled}
        hint="Elige de la lista"
        noResults={(query) => `Sin resultados para «${query}»`}
      />
      <output data-testid="value">{value}</output>
      <button>Fuera</button>
    </>
  );
}

const input = () => screen.getByRole('combobox', { name: 'Departamento' });
const value = () => screen.getByTestId('value').textContent;

describe('filterOptions', () => {
  it('ignores accents and case, and puts prefix matches first', () => {
    expect(filterOptions(OPTIONS, 'bogota')).toEqual(['Bogotá, D.C.']);
    expect(filterOptions(OPTIONS, 'SANTANDER')).toEqual([
      'Santander',
      'Norte de Santander',
    ]);
    expect(filterOptions(OPTIONS, '')).toEqual(OPTIONS);
    expect(filterOptions(OPTIONS, 'zzz')).toEqual([]);
  });
});

describe('Combobox', () => {
  it('opens the list on focus and filters while typing', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(input()).toHaveAttribute('aria-expanded', 'false');
    await user.click(input());
    expect(input()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('option')).toHaveLength(5);
    await user.type(input(), 'santa');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Santander',
      'Norte de Santander',
    ]);
    expect(input()).toHaveAccessibleDescription('Elige de la lista');
  });

  it('selects with the mouse or touch', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    await user.click(screen.getByRole('option', { name: 'Boyacá' }));
    expect(value()).toBe('Boyacá');
    expect(input()).toHaveValue('Boyacá');
    expect(input()).toHaveAttribute('aria-expanded', 'false');
  });

  it('works with the keyboard: arrows, Enter and Escape', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}');
    expect(input()).toHaveAttribute(
      'aria-activedescendant',
      screen.getByRole('option', { name: 'Boyacá' }).id,
    );
    await user.keyboard('{Enter}');
    expect(value()).toBe('Boyacá');

    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveAttribute('aria-expanded', 'true');
    await user.type(input(), 'x');
    await user.keyboard('{Escape}');
    expect(input()).toHaveAttribute('aria-expanded', 'false');
    expect(input()).toHaveValue('Boyacá');
    await user.keyboard('{Escape}{Enter}');
    expect(value()).toBe('Boyacá');
  });

  it('never keeps free text: on blur it goes back to the chosen value', async () => {
    const user = userEvent.setup();
    const onBlur = jest.fn();
    render(<Harness initial="Antioquia" onBlur={onBlur} />);
    await user.clear(input());
    await user.type(input(), 'Cundinamrca');
    expect(
      screen.getByText('Sin resultados para «Cundinamrca»'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fuera' }));
    expect(input()).toHaveValue('Antioquia');
    expect(value()).toBe('Antioquia');
    expect(onBlur).toHaveBeenCalled();
  });

  it('accepts an exact match typed without accents when leaving the field', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(input(), 'boyaca');
    await user.click(screen.getByRole('button', { name: 'Fuera' }));
    expect(value()).toBe('Boyacá');
  });

  it('can be disabled', () => {
    render(<Harness disabled />);
    expect(input()).toBeDisabled();
  });

  it('has a default empty text', async () => {
    const user = userEvent.setup();
    render(
      <Combobox
        label="Ciudad"
        options={['Cali']}
        value=""
        onChange={jest.fn()}
      />,
    );
    await user.type(screen.getByRole('combobox'), 'zz');
    expect(screen.getByText('«zz»: 0')).toBeInTheDocument();
  });

  it('shows the error', () => {
    render(
      <Combobox
        label="Ciudad"
        options={[]}
        value=""
        onChange={jest.fn()}
        error="Elige la ciudad."
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Ciudad' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Elige la ciudad.');
  });
});
