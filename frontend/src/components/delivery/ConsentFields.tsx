import { useT } from '../../i18n';
import { useAppSelector } from '../../store';

interface ConsentFieldsProps {
  acceptTerms: boolean;
  acceptPersonalData: boolean;
  onChange: (
    field: 'acceptTerms' | 'acceptPersonalData',
    value: boolean,
  ) => void;
  touch: (field: 'acceptTerms' | 'acceptPersonalData') => () => void;
  error?: string;
}

/** Las dos autorizaciones que exige la pasarela (una por cada token de aceptación). */
export function ConsentFields({
  acceptTerms,
  acceptPersonalData,
  onChange,
  touch,
  error,
}: ConsentFieldsProps) {
  const { t } = useT();
  const acceptance = useAppSelector(
    (state) => state.checkout.config?.acceptance,
  );
  return (
    <fieldset className="consents">
      <legend className="visually-hidden">{t('delivery.consents')}</legend>
      <label className="check">
        <input
          type="checkbox"
          checked={acceptTerms}
          onChange={(event) => onChange('acceptTerms', event.target.checked)}
          onBlur={touch('acceptTerms')}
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
          checked={acceptPersonalData}
          onChange={(event) =>
            onChange('acceptPersonalData', event.target.checked)
          }
          onBlur={touch('acceptPersonalData')}
        />
        <Consent
          text={t('delivery.acceptData')}
          link={t('delivery.dataLink')}
          href={acceptance?.personalAuthPermalink}
        />
      </label>
      {error && (
        <p className="field__message field__message--error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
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
