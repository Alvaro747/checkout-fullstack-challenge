import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useT, type MessageKey } from '../i18n';
import { deliveryChanged, deliverySubmitted } from '../store/checkoutSlice';
import { fetchLocations } from '../store/locationsSlice';
import { useAppDispatch, useAppSelector } from '../store';
import {
  citiesOf,
  validateDelivery,
  type DeliveryForm as DeliveryValues,
} from '../utils/delivery';
import { Banner } from './ui/Banner';
import { Button } from './ui/Button';
import { Combobox } from './ui/Combobox';
import { TextField } from './ui/TextField';

type Field = keyof DeliveryValues;

/**
 * Paso 2 del modal. Estos datos sí se guardan (Redux + localStorage) para no perderlos al recargar.
 * Las dos casillas corresponden a los dos tokens de aceptación de la pasarela.
 * Departamento y ciudad se eligen de la DIVIPOLA: no se aceptan textos libres.
 */
export function DeliveryForm() {
  const dispatch = useAppDispatch();
  const { t } = useT();
  const form = useAppSelector((state) => state.checkout.delivery);
  const acceptance = useAppSelector(
    (state) => state.checkout.config?.acceptance,
  );
  const locations = useAppSelector((state) => state.locations);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});

  useEffect(() => {
    void dispatch(fetchLocations());
  }, [dispatch]);

  const { departments } = locations;
  const departmentNames = useMemo(
    () => departments.map((d) => d.name),
    [departments],
  );
  const cities = useMemo(
    () => citiesOf(departments, form.region),
    [departments, form.region],
  );
  const loading = locations.status !== 'succeeded';

  const errors = validateDelivery(form, departments);
  const valid = Object.keys(errors).length === 0;
  const show = (field: Field) => {
    const error = touched[field] ? errors[field] : undefined;
    return error && t(error);
  };
  const update = (field: Field, value: string | boolean) =>
    dispatch(deliveryChanged({ ...form, [field]: value }));
  const blur = (field: Field) => () =>
    setTouched((current) => ({ ...current, [field]: true }));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched(Object.fromEntries(Object.keys(form).map((key) => [key, true])));
    if (valid) dispatch(deliverySubmitted(form));
  }

  const text = (
    field: Exclude<Field, 'acceptTerms' | 'acceptPersonalData'>,
    label: MessageKey,
    props: Partial<Parameters<typeof TextField>[0]> = {},
  ) => (
    <TextField
      label={t(label)}
      name={field}
      value={form[field]}
      onChange={(event) => update(field, event.target.value)}
      onBlur={blur(field)}
      error={show(field)}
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
      {locations.status === 'failed' && (
        <Banner
          action={{
            label: t('common.retry'),
            onClick: () => void dispatch(fetchLocations()),
          }}
        >
          {t('delivery.locationsFailed')}
        </Banner>
      )}
      <div className="grid-2">
        <Combobox
          label={t('delivery.region')}
          name="region"
          options={departmentNames}
          value={form.region}
          placeholder={t(loading ? 'delivery.loading' : 'delivery.search')}
          noResults={(query) => t('delivery.noResults', { query })}
          disabled={loading}
          onChange={(region) =>
            // Otro departamento: la ciudad anterior ya no aplica.
            dispatch(
              deliveryChanged({
                ...form,
                region,
                city: citiesOf(departments, region).includes(form.city)
                  ? form.city
                  : '',
              }),
            )
          }
          onBlur={blur('region')}
          error={show('region')}
        />
        <Combobox
          label={t('delivery.city')}
          name="city"
          options={cities}
          value={form.city}
          placeholder={t(
            form.region ? 'delivery.search' : 'delivery.chooseRegionFirst',
          )}
          noResults={(query) => t('delivery.noResults', { query })}
          disabled={loading || cities.length === 0}
          onChange={(city) => update('city', city)}
          onBlur={blur('city')}
          error={show('city')}
        />
      </div>

      <fieldset className="consents">
        <legend className="visually-hidden">{t('delivery.consents')}</legend>
        <label className="check">
          <input
            type="checkbox"
            checked={form.acceptTerms}
            onChange={(event) => update('acceptTerms', event.target.checked)}
            onBlur={blur('acceptTerms')}
          />
          <Consent
            text={t('delivery.acceptTerms')}
            link={t('delivery.termsLink')}
            href={acceptance?.acceptancePermalink}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={form.acceptPersonalData}
            onChange={(event) =>
              update('acceptPersonalData', event.target.checked)
            }
            onBlur={blur('acceptPersonalData')}
          />
          <Consent
            text={t('delivery.acceptData')}
            link={t('delivery.dataLink')}
            href={acceptance?.personalAuthPermalink}
          />
        </label>
        {(show('acceptTerms') ?? show('acceptPersonalData')) && (
          <p className="field__message field__message--error" role="alert">
            {show('acceptTerms') ?? show('acceptPersonalData')}
          </p>
        )}
      </fieldset>

      <div className="sheet__actions">
        <Button type="submit" block disabled={!valid}>
          {t('delivery.submit')}
        </Button>
      </div>
    </form>
  );
}

/** «Acepto el {link}»: el enlace va dentro del texto traducido. */
function Consent({
  text,
  link,
  href,
}: {
  text: string;
  link: string;
  href?: string;
}) {
  const [before = '', after = ''] = text.split('{link}');
  return (
    <span>
      {before}
      <a href={href} target="_blank" rel="noopener noreferrer">
        {link}
      </a>
      {after}
    </span>
  );
}
