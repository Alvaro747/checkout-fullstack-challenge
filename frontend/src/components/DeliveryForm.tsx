import type { FormEvent } from 'react';
import { useFieldErrors } from '../hooks/useFieldErrors';
import { useT, type MessageKey } from '../i18n';
import { useAppDispatch, useAppSelector } from '../store';
import { deliveryChanged, deliverySubmitted } from '../store/checkoutSlice';
import {
  validateDelivery,
  type DeliveryForm as DeliveryValues,
} from '../utils/delivery';
import { ConsentFields } from './delivery/ConsentFields';
import { PlaceFields } from './delivery/PlaceFields';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';

type TextFieldName = 'fullName' | 'email' | 'phoneNumber' | 'addressLine';
const FIELDS = [
  'fullName',
  'email',
  'phoneNumber',
  'addressLine',
  'region',
  'city',
  'acceptTerms',
  'acceptPersonalData',
] as const satisfies readonly (keyof DeliveryValues)[];

/**
 * Paso 2 del modal. Estos datos sí se guardan (Redux + sessionStorage) para no perderlos al recargar.
 * Departamento y ciudad se eligen de la DIVIPOLA: no se aceptan textos libres.
 */
export function DeliveryForm() {
  const dispatch = useAppDispatch();
  const { t } = useT();
  const form = useAppSelector((state) => state.checkout.delivery);
  const departments = useAppSelector((state) => state.locations.departments);
  const { errorOf, touch, touchAll, valid } = useFieldErrors(
    validateDelivery(form, departments),
  );
  const update = (changes: Partial<DeliveryValues>) =>
    dispatch(deliveryChanged({ ...form, ...changes }));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    touchAll(FIELDS);
    if (valid) dispatch(deliverySubmitted(form));
  }

  const text = (
    field: TextFieldName,
    label: MessageKey,
    props: Partial<Parameters<typeof TextField>[0]> = {},
  ) => (
    <TextField
      label={t(label)}
      name={field}
      value={form[field]}
      onChange={(event) => update({ [field]: event.target.value })}
      onBlur={touch(field)}
      error={errorOf(field)}
      {...props}
    />
  );

  return (
    <form className="sheet__form" onSubmit={onSubmit} noValidate>
      {text('fullName', 'delivery.fullName', {
        autoComplete: 'name',
        maxLength: 80,
      })}
      <div className="grid-2">
        {text('email', 'delivery.email', {
          type: 'email',
          inputMode: 'email',
          autoComplete: 'email',
          autoCapitalize: 'off',
          maxLength: 254,
        })}
        {text('phoneNumber', 'delivery.phone', {
          type: 'tel',
          inputMode: 'tel',
          autoComplete: 'tel-national',
          placeholder: '300 123 4567',
          maxLength: 14,
        })}
      </div>
      {text('addressLine', 'delivery.address', {
        autoComplete: 'street-address',
        placeholder: 'Cl. 10 #5-20, apto 301',
        maxLength: 120,
      })}
      <PlaceFields
        region={form.region}
        city={form.city}
        onChange={update}
        errorOf={errorOf}
        touch={touch}
      />
      <ConsentFields
        acceptTerms={form.acceptTerms}
        acceptPersonalData={form.acceptPersonalData}
        onChange={(field, value) => update({ [field]: value })}
        touch={touch}
        error={errorOf('acceptTerms') ?? errorOf('acceptPersonalData')}
      />
      <div className="sheet__actions">
        <Button type="submit" block disabled={!valid}>
          {t('delivery.submit')}
        </Button>
      </div>
    </form>
  );
}
