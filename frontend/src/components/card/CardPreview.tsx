import { useT } from '../../i18n';
import { previewNumber, type CardBrand } from '../../utils/card';
import { CardBrandLogo } from '../ui/CardBrandLogo';

interface CardPreviewProps {
  number: string;
  holder: string;
  expiry: string;
  brand: CardBrand | null;
}

/** La tarjeta dibujada que se llena mientras se escribe; cambia de color según la marca. */
export function CardPreview({
  number,
  holder,
  expiry,
  brand,
}: CardPreviewProps) {
  const { t } = useT();
  return (
    <div
      className={`card-preview${brand ? ` card-preview--${brand.toLowerCase()}` : ''}`}
      aria-hidden="true"
    >
      <span className="card-preview__chip" />
      <span className="card-preview__brand">
        <CardBrandLogo brand={brand} />
      </span>
      <span className="card-preview__number mono">{previewNumber(number)}</span>
      <span className="card-preview__row">
        <span>
          <small>{t('card.holderPreview')}</small>
          {holder.trim() || t('card.holderPlaceholder')}
        </span>
        <span>
          <small>{t('card.expiry')}</small>
          <span className="mono">{expiry || t('card.expiryPlaceholder')}</span>
        </span>
      </span>
    </div>
  );
}
