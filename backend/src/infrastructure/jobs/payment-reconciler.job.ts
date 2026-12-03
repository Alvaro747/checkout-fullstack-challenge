import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { ReconcilePendingPayments } from '../../application/reconcile-pending-payments';
import type { AppConfig } from '../config';

export const RECONCILER_JOB = 'payment-reconciler';

/**
 * Adaptador de entrada programado (como un controller, pero disparado por el reloj):
 * cada pocos segundos ejecuta ReconcilePendingPayments. Nunca corren dos rondas a la vez.
 */
@Injectable()
export class PaymentReconcilerJob
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(PaymentReconcilerJob.name);
  private running = false;

  constructor(
    @Inject(ReconcilePendingPayments)
    private readonly reconcile: ReconcilePendingPayments,
    private readonly scheduler: SchedulerRegistry,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  onApplicationBootstrap(): void {
    const everyMs = this.config.get('reconcileIntervalMs', { infer: true });
    if (everyMs <= 0) return;
    const timer = setInterval(() => void this.runOnce(), everyMs);
    timer.unref();
    this.scheduler.addInterval(RECONCILER_JOB, timer);
  }

  onApplicationShutdown(): void {
    if (this.scheduler.doesExist('interval', RECONCILER_JOB)) {
      this.scheduler.deleteInterval(RECONCILER_JOB);
    }
  }

  /** Una ronda. Devuelve false si la anterior todavía no terminó. */
  async runOnce(): Promise<boolean> {
    if (this.running) return false;
    this.running = true;
    try {
      const result = await this.reconcile.execute();
      result.match(
        (summary) => {
          if (summary.checked > 0) {
            this.logger.log(
              { event: 'payments.reconciled', ...summary },
              'Pagos pendientes revisados',
            );
          }
        },
        (error) =>
          this.logger.warn(
            { event: 'payments.reconcile_failed', error: error.type },
            'No se pudieron revisar los pagos pendientes',
          ),
      );
      return true;
    } finally {
      this.running = false;
    }
  }
}
