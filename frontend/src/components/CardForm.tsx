import { useState, type FormEvent } from 'react';
import { useFieldErrors } from '../hooks/useFieldErrors';
import { useT } from '../i18n';
import { useAppDispatch, useAppSelector } from '../store';
import { submitCard } from '../store/checkoutThunks';
import {
  detectBrand,
  formatCardNumber,
  formatExpiry,
  maxCardLength,
  validateCard,
  type CardForm as CardFormValues,
} from '../utils/card';
import { CardPreview } from './card/CardPreview';
import { InstallmentsSelect } from './card/InstallmentsSelect';
import { SavedCard } from './card/SavedCard';
import { Banner } from './ui/Banner';
import { Button } from './ui/Button';
import { CardBrandLogo } from './ui/CardBrandLogo';
import { TextField } from './ui/TextField';

const EMPTY: CardFormValues = {
  number: '',
  expiry: '',
  cvc: '',
  holder: '',
  installments: 1,
};
const FIELDS = ['number', 'expiry', 'cvc', 'holder', 'installments'] as const;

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
  const { errorOf, touch, touchAll, valid } = useFieldErrors(
    validateCard(form),
  );
  const brand = detectBrand(form.number);

  if (card && cardToken && !changing) {
    return <SavedCard card={card} onChange={() => setChanging(true)} />;
  }

  const update = (field: keyof CardFormValues, value: string | number) =>
    setForm((current) => ({ ...current, [field]: value }));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    touchAll(FIELDS);
    if (valid) void dispatch(submitCard(form));
  }

  return (
    <form className="sheet__form" onSubmit={onSubmit} noValidate>
      {notice && <Banner tone="info">{t(notice)}</Banner>}

      <CardPreview
        number={form.number}
        holder={form.holder}
        expiry={form.expiry}
        brand={brand}
      />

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
        onBlur={touch('number')}
        error={cardError ? t(cardError) : errorOf('number')}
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
          onBlur={touch('expiry')}
          error={errorOf('expiry')}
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
          onBlur={touch('cvc')}
          error={errorOf('cvc')}
        />
        <InstallmentsSelect
          value={form.installments}
          onChange={(value) => update('installments', value)}
        />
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
        onBlur={touch('holder')}
        error={errorOf('holder')}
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
