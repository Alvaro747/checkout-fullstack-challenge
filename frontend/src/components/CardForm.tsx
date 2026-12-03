import { useState, type FormEvent } from 'react';
import { useT } from '../i18n';
import { stepChanged } from '../store/checkoutSlice';
import { submitCard } from '../store/checkoutThunks';
import { useAppDispatch, useAppSelector } from '../store';
import {
  detectBrand,
  formatCardNumber,
  formatExpiry,
  maxCardLength,
  validateCard,
  type CardForm as CardFormValues,
} from '../utils/card';
import { Button } from './ui/Button';
import { CardBrandLogo } from './ui/CardBrandLogo';
import { TextField } from './ui/TextField';
import { Banner } from './ui/Banner';

const INSTALLMENTS = [1, 2, 3, 6, 12, 24, 36];
const EMPTY: CardFormValues = {
  number: '',
  expiry: '',
  cvc: '',
  holder: '',
  installments: 1,
};

/**
 * Paso 1 del modal. Los datos de la tarjeta viven solo en el estado local de este componente:
 * nunca entran a Redux ni al almacenamiento del navegador. Al continuar se tokenizan con la pasarela.
 */
export function CardForm() {
  const dispatch = useAppDispatch();
  const { t } = useT();
  const { busy, cardError, notice, card, cardToken } = useAppSelector(
    (state) => state.checkout,
  );
  const [form, setForm] = useState<CardFormValues>(EMPTY);
  const [changing, setChanging] = useState(false);
  const [touched, setTouched] = useState<
    Partial<Record<keyof CardFormValues, boolean>>
  >({});

  const brand = detectBrand(form.number);
  const errors = validateCard(form);
  const valid = Object.keys(errors).length === 0;
  const show = (field: keyof CardFormValues) => {
    const error = touched[field] ? errors[field] : undefined;
    return error && t(error);
  };

  const update = (field: keyof CardFormValues, value: string | number) =>
    setForm((current) => ({ ...current, [field]: value }));
  const blur = (field: keyof CardFormValues) => () =>
    setTouched((current) => ({ ...current, [field]: true }));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched({
      number: true,
      expiry: true,
      cvc: true,
      holder: true,
      installments: true,
    });
    if (valid) void dispatch(submitCard(form));
  }

  // Ya hay una tarjeta tokenizada (el usuario volvió desde «Entrega»): no se pide de nuevo.
  if (card && cardToken && !changing) {
    return (
      <div className="sheet__form">
        <div className="saved-card">
          <CardBrandLogo brand={card.brand} />
          <span>
            <strong className="mono">
              {card.brand ?? t('card.generic')} •••• {card.lastFour}
            </strong>
            <small>{t('card.validated', { count: card.installments })}</small>
          </span>
          <button
            type="button"
            className="link-btn"
            onClick={() => setChanging(true)}
          >
            {t('card.change')}
          </button>
        </div>
        <div className="sheet__actions">
          <Button block onClick={() => dispatch(stepChanged('DELIVERY'))}>
            {t('common.continue')}
          </Button>
        </div>
      </div>
    );
  }

  const digits = form.number.replace(/\D/g, '');
  // Lo escrito + relleno con puntos, en grupos de 4: «4242 •••• •••• ••••».
  const preview = digits
    .padEnd(Math.max(16, digits.length), '•')
    .replace(/(.{4})(?=.)/g, '$1 ');

  return (
    <form className="sheet__form" onSubmit={onSubmit} noValidate>
      {notice && <Banner tone="info">{t(notice)}</Banner>}

      <div
        className={`card-preview${brand ? ` card-preview--${brand.toLowerCase()}` : ''}`}
        aria-hidden="true"
      >
        <span className="card-preview__chip" />
        <span className="card-preview__brand">
          <CardBrandLogo brand={brand} />
        </span>
        <span className="card-preview__number mono">{preview}</span>
        <span className="card-preview__row">
          <span>
            <small>{t('card.holderPreview')}</small>
            {form.holder.trim() || t('card.holderPlaceholder')}
          </span>
          <span>
            <small>{t('card.expiry')}</small>
            <span className="mono">
              {form.expiry || t('card.expiryPlaceholder')}
            </span>
          </span>
        </span>
      </div>

      <TextField
        label={t('card.number')}
        name="cc-number"
        autoComplete="cc-number"
        inputMode="numeric"
        placeholder="4242 4242 4242 4242"
        mono
        value={form.number}
        maxLength={maxCardLength(brand) + 4}
        onChange={(event) =>
          update('number', formatCardNumber(event.target.value))
        }
        onBlur={blur('number')}
        error={cardError ? t(cardError) : show('number')}
        end={<CardBrandLogo brand={brand} size="sm" />}
      />

      <div className="grid-3">
        <TextField
          label={t('card.expiry')}
          name="cc-exp"
          autoComplete="cc-exp"
          inputMode="numeric"
          placeholder={t('card.expiryPlaceholder')}
          mono
          value={form.expiry}
          maxLength={5}
          onChange={(event) =>
            update('expiry', formatExpiry(event.target.value))
          }
          onBlur={blur('expiry')}
          error={show('expiry')}
        />
        <TextField
          label={t('card.cvc')}
          name="cc-csc"
          autoComplete="cc-csc"
          inputMode="numeric"
          placeholder="123"
          mono
          value={form.cvc}
          maxLength={3}
          onChange={(event) =>
            update('cvc', event.target.value.replace(/\D/g, '').slice(0, 3))
          }
          onBlur={blur('cvc')}
          error={show('cvc')}
        />
        <div className="field">
          <label className="field__label" htmlFor="installments">
            {t('card.installments')}
          </label>
          <div className="field__control">
            <select
              id="installments"
              className="field__input"
              value={form.installments}
              onChange={(event) =>
                update('installments', Number(event.target.value))
              }
            >
              {INSTALLMENTS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <TextField
        label={t('card.holder')}
        name="cc-name"
        autoComplete="cc-name"
        autoCapitalize="words"
        placeholder="Ana Gómez"
        value={form.holder}
        maxLength={80}
        onChange={(event) => update('holder', event.target.value)}
        onBlur={blur('holder')}
        error={show('holder')}
      />

      <p className="sheet__hint">
        {t('card.testHint', {
          approved: '4242 4242 4242 4242',
          declined: '4111 1111 1111 1111',
        })}
      </p>

      <div className="sheet__actions">
        <Button type="submit" block disabled={!valid} loading={busy}>
          {busy ? t('card.validating') : t('common.continue')}
        </Button>
      </div>
    </form>
  );
}
