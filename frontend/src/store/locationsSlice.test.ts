import { api } from '../services/api';
import { ApiError } from '../services/apiError';
import { departments } from '../test/fixtures';
import { createStore } from '.';
import { fetchLocations } from './locationsSlice';

afterEach(() => jest.restoreAllMocks());

it('loads the departments once per session', async () => {
  const get = jest.spyOn(api, 'getLocations').mockResolvedValue(departments);
  const store = createStore(undefined, false);
  const pending = store.dispatch(fetchLocations());
  expect(store.getState().locations.status).toBe('loading');
  void store.dispatch(fetchLocations());
  await pending;
  await store.dispatch(fetchLocations());
  expect(get).toHaveBeenCalledTimes(1);
  expect(store.getState().locations).toMatchObject({
    status: 'succeeded',
    departments,
  });
});

it('keeps the error and allows a retry', async () => {
  const get = jest
    .spyOn(api, 'getLocations')
    .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 'x'))
    .mockResolvedValueOnce(departments);
  const store = createStore(undefined, false);
  await store.dispatch(fetchLocations());
  expect(store.getState().locations).toMatchObject({
    status: 'failed',
    error: { code: 'NETWORK_ERROR' },
  });
  await store.dispatch(fetchLocations());
  expect(get).toHaveBeenCalledTimes(2);
  expect(store.getState().locations.status).toBe('succeeded');
});
