import { SchedulerRegistry } from '@nestjs/schedule';
import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import type { ReconcilePendingPayments } from '../../application/reconcile-pending-payments';
import { persistenceError } from '../../domain/errors';
import { PaymentReconcilerJob, RECONCILER_JOB } from './payment-reconciler.job';

const setup = (intervalMs = 3000) => {
  const reconcile = {
    execute: jest.fn(() => okAsync({ checked: 0, closed: 0, failed: 0 })),
  };
  const scheduler = new SchedulerRegistry();
  const config = { get: () => intervalMs };
  const job = new PaymentReconcilerJob(
    reconcile as unknown as ReconcilePendingPayments,
    scheduler,
    config as never,
  );
  return { job, reconcile, scheduler };
};

afterEach(() => jest.useRealTimers());

describe('PaymentReconcilerJob', () => {
  it('runs every few seconds and stops on shutdown', async () => {
    jest.useFakeTimers();
    const { job, reconcile, scheduler } = setup(3000);
    job.onApplicationBootstrap();
    expect(scheduler.doesExist('interval', RECONCILER_JOB)).toBe(true);

    await jest.advanceTimersByTimeAsync(9000);
    expect(reconcile.execute).toHaveBeenCalledTimes(3);

    job.onApplicationShutdown();
    expect(scheduler.doesExist('interval', RECONCILER_JOB)).toBe(false);
    job.onApplicationShutdown();
  });

  it('can be disabled with an interval of 0', () => {
    const { job, scheduler } = setup(0);
    job.onApplicationBootstrap();
    expect(scheduler.doesExist('interval', RECONCILER_JOB)).toBe(false);
  });

  it('never runs two rounds at the same time', async () => {
    const { job, reconcile } = setup();
    let finish!: () => void;
    const slow = new Promise<void>((resolve) => (finish = resolve)).then(
      () => ({ checked: 1, closed: 1, failed: 0 }),
    );
    reconcile.execute.mockReturnValueOnce(ResultAsync.fromSafePromise(slow));
    const first = job.runOnce();
    await Promise.resolve();
    expect(await job.runOnce()).toBe(false);
    finish();
    expect(await first).toBe(true);
    expect(await job.runOnce()).toBe(true);
  });

  it('survives a failed round', async () => {
    const { job, reconcile } = setup();
    reconcile.execute.mockReturnValueOnce(
      errAsync(persistenceError('x')) as never,
    );
    expect(await job.runOnce()).toBe(true);
    expect(await job.runOnce()).toBe(true);
  });
});
