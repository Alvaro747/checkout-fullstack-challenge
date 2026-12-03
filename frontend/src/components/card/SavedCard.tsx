import { useT } from '../../i18n';
import { useAppDispatch } from '../../store';
import { stepChanged } from '../../store/checkoutSlice';
import type { CardSummary } from '../../store/checkoutState';
import { maskedCard } from '../../utils/card';
import { Button } from '../ui/Button';
import { CardBrandLogo } from '../ui/CardBrandLogo';

/** La tarjeta ya tokenizada (al volver desde «Entrega»): no se pide de nuevo, salvo que se cambie. */
export function SavedCard({
  card,
  onChange,
}: {
  card: CardSummary;
  onChange: () => void;
}) {
  const dispatch = useAppDispatch();
  const { t } = useT();
  return (
    <div className="sheet__form">
      <div className="saved-card">
        <CardBrandLogo brand={card.brand} />
        <span>
          <strong className="mono">
            {maskedCard(card.brand, card.lastFour, t('card.generic'))}
          </strong>
          <small>{t('card.validated', { count: card.installments })}</small>
        </span>
        <button type="button" className="link-btn" onClick={onChange}>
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
