import { useAppSelector } from '../store';
import { FinalView } from './result/FinalView';
import { PendingView } from './result/PendingView';

/** Paso 4: en proceso mientras la transacción está PENDING; luego, el resultado final. */
export function ResultScreen() {
  const transaction = useAppSelector((state) => state.checkout.transaction);
  if (!transaction) return null;
  return transaction.status === 'PENDING' ? (
    <PendingView transaction={transaction} />
  ) : (
    <FinalView transaction={transaction} />
  );
}
