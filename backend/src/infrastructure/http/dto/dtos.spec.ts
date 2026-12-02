import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { toFieldErrors } from '../validation';
import { CreateTransactionDto } from './create-transaction.dto';
import { PayTransactionDto } from './pay-transaction.dto';

/** Valida igual que el ValidationPipe global y devuelve el DTO normalizado y los errores por campo. */
const check = <T extends object>(
  dto: new () => T,
  body: Record<string, unknown>,
) => {
  const instance = plainToInstance(dto, body);
  const errors = toFieldErrors(
    validateSync(instance, { whitelist: true, forbidNonWhitelisted: true }),
  );
  return { instance, errors, fields: errors.map((e) => e.field) };
};

const validCheckout = () => ({
  productId: '3f1c2a9e-8d4b-4c1e-9a7f-2b6d5e4c3a21',
  quantity: 1,
  customer: {
    email: 'ana@correo.co',
    fullName: 'Ana Gómez',
    phoneNumber: '3001234567',
  },
  delivery: {
    addressLine: 'Cl. 10 #5-20, apto 301',
    city: 'Medellín',
    region: 'Antioquia',
  },
});

describe('CreateTransactionDto', () => {
  it('accepts a valid checkout', () => {
    expect(check(CreateTransactionDto, validCheckout()).errors).toEqual([]);
  });

  it('normalizes what people actually type before validating', () => {
    const body = validCheckout();
    body.customer = {
      email: '  Ana@Correo.CO ',
      fullName: '  María   José  ',
      phoneNumber: '300 123-4567',
    };
    body.delivery.city = ' Medellín ';

    const { instance, errors } = check(CreateTransactionDto, body);

    expect(errors).toEqual([]);
    expect(instance.customer).toEqual({
      email: 'ana@correo.co',
      fullName: 'María José',
      phoneNumber: '3001234567',
    });
    expect(instance.delivery.city).toBe('Medellín');
  });

  it('treats an empty postal code as absent and validates a present one', () => {
    const empty = validCheckout();
    Object.assign(empty.delivery, { postalCode: '' });
    expect(
      check(CreateTransactionDto, empty).instance.delivery.postalCode,
    ).toBeNull();

    const bad = validCheckout();
    Object.assign(bad.delivery, { postalCode: '12' });
    expect(check(CreateTransactionDto, bad).errors).toEqual([
      {
        field: 'delivery.postalCode',
        message: 'postalCode debe tener 6 dígitos',
      },
    ]);
  });

  it.each([
    ['productId', 'abc', 'productId debe ser un UUID v4'],
    ['quantity', 0, 'quantity debe ser mayor o igual a 1'],
    ['quantity', 11, 'quantity debe ser menor o igual a 10'],
    ['quantity', 1.5, 'quantity debe ser un número entero'],
    ['quantity', '2', 'quantity debe ser un número entero'],
  ])('rejects %s = %j', (field, value, message) => {
    const body = { ...validCheckout(), [field]: value };

    expect(check(CreateTransactionDto, body).errors).toContainEqual({
      field,
      message,
    });
  });

  it.each([
    ['email', 'no-es-email', 'email debe ser un email válido'],
    ['fullName', 'Al', 'fullName debe tener entre 3 y 80 caracteres'],
    [
      'fullName',
      'Ana <script>',
      'fullName solo puede tener letras, espacios, puntos y guiones',
    ],
    [
      'phoneNumber',
      '6011234567',
      'phoneNumber debe ser un celular de 10 dígitos que empiece por 3',
    ],
    [
      'phoneNumber',
      '300123456',
      'phoneNumber debe ser un celular de 10 dígitos que empiece por 3',
    ],
  ])('rejects customer.%s = %j', (field, value, message) => {
    const body = validCheckout();
    Object.assign(body.customer, { [field]: value });

    expect(check(CreateTransactionDto, body).errors).toContainEqual({
      field: `customer.${field}`,
      message,
    });
  });

  it.each([
    ['addressLine', 'Cl 1', 'addressLine debe tener entre 5 y 120 caracteres'],
    [
      'city',
      'Medellin',
      'city debe ser un municipio del departamento (ver GET /locations)',
    ],
    [
      'city',
      'Bogotá, D.C.',
      'city debe ser un municipio del departamento (ver GET /locations)',
    ],
    ['city', 42, 'city debe ser texto'],
    [
      'region',
      'Cundinamrca',
      'region debe ser un departamento de Colombia (ver GET /locations)',
    ],
  ])('rejects delivery.%s = %j', (field, value, message) => {
    const body = validCheckout();
    Object.assign(body.delivery, { [field]: value });

    expect(check(CreateTransactionDto, body).errors).toContainEqual({
      field: `delivery.${field}`,
      message,
    });
  });

  it('accepts any municipality of the DIVIPOLA with its department', () => {
    const body = validCheckout();
    body.delivery = {
      ...body.delivery,
      city: 'Bogotá, D.C.',
      region: 'Bogotá, D.C.',
    };
    expect(check(CreateTransactionDto, body).errors).toEqual([]);

    body.delivery = {
      ...body.delivery,
      city: 'Piendamó - Tunía',
      region: 'Cauca',
    };
    expect(check(CreateTransactionDto, body).errors).toEqual([]);
  });

  it('requires customer and delivery', () => {
    const { fields } = check(CreateTransactionDto, {
      productId: validCheckout().productId,
      quantity: 1,
    });

    expect(fields).toEqual(expect.arrayContaining(['customer', 'delivery']));
  });

  it('rejects prices or amounts sent by the client', () => {
    const { errors } = check(CreateTransactionDto, {
      ...validCheckout(),
      totalAmountInCents: 1,
    });

    expect(errors).toEqual([
      {
        field: 'totalAmountInCents',
        message: 'property totalAmountInCents should not exist',
      },
    ]);
  });
});

describe('PayTransactionDto', () => {
  const validPayment = () => ({
    cardToken: 'tok_stagtest_5113_2D844f4Ee17c3de3213eAa87E2E0Bb66',
    installments: 1,
    acceptanceToken: 'eyJhbGciOi.acc',
    personalAuthToken: 'eyJhbGciOi.auth',
  });

  it('accepts a valid payment', () => {
    expect(check(PayTransactionDto, validPayment()).errors).toEqual([]);
  });

  it.each([
    [
      'cardToken',
      '4242424242424242',
      'cardToken debe ser un token de tarjeta (tok_...)',
    ],
    ['cardToken', `tok_${'a'.repeat(200)}`, 'cardToken es demasiado largo'],
    ['installments', 0, 'installments debe ser mayor o igual a 1'],
    ['installments', 37, 'installments debe ser menor o igual a 36'],
    ['acceptanceToken', '', 'acceptanceToken es obligatorio'],
    ['personalAuthToken', '', 'personalAuthToken es obligatorio'],
  ])('rejects %s = %j', (field, value, message) => {
    const body = { ...validPayment(), [field]: value };

    expect(check(PayTransactionDto, body).errors).toContainEqual({
      field,
      message,
    });
  });

  it('rejects a raw card number sent by mistake (it must never reach the API)', () => {
    const { fields } = check(PayTransactionDto, {
      ...validPayment(),
      cardNumber: '4242424242424242',
      cvc: '123',
    });

    expect(fields).toEqual(['cardNumber', 'cvc']);
  });
});
