import { useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../store';
import { pollTimedOut } from '../../store/checkoutSlice';
import { pollTransaction } from '../../store/checkoutThunks';
import { isFinal, type Transaction } from '../../types';
import { nextPollDelay, POLLING_TIMEOUT_MS } from '../../utils/polling';

/** Consulta el estado con espera creciente hasta un estado final o hasta ~60 s. */
export function usePolling(transaction: Transaction) {
  const dispatch = useAppDispatch();
  const timedOut = useAppSelector((state) => state.checkout.pollTimedOut);
  const [round, setRound] = useState(0);
  const pending = transaction.status === 'PENDING';

  useEffect(() => {
    if (!pending || timedOut) return;
    const startedAt = Date.now();
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;

    const tick = async () => {
      const result = await dispatch(pollTransaction());
      if (cancelled) return;
      const done =
        pollTransaction.fulfilled.match(result) &&
        isFinal(result.payload.status);
      if (
        done ||
        (pollTransaction.rejected.match(result) &&
          result.payload?.code === 'TRANSACTION_NOT_FOUND')
      ) {
        return;
      }
      attempt += 1;
      if (Date.now() - startedAt >= POLLING_TIMEOUT_MS) {
        dispatch(pollTimedOut(true));
        return;
      }
      timer = setTimeout(() => void tick(), nextPollDelay(attempt));
    };

    timer = setTimeout(() => void tick(), nextPollDelay(0));
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dispatch, pending, timedOut, round]);

  return {
    timedOut,
    retry: () => {
      dispatch(pollTimedOut(false));
      setRound((n) => n + 1);
    },
  };
}
