import { nextPollDelay, POLLING_TIMEOUT_MS } from './polling';

it('waits longer between attempts and caps at 10 s', () => {
  expect([0, 1, 2, 3, 6, 8, 20].map(nextPollDelay)).toEqual([
    2000, 2000, 3000, 5000, 8000, 10000, 10000,
  ]);
  expect(POLLING_TIMEOUT_MS).toBe(60_000);
});
