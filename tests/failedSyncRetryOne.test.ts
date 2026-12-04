import { describe, it, expect, vi, beforeEach } from 'vitest';

const queued = vi.hoisted(() => ({ updates: [] as string[], deletes: [] as string[] }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() } }));
vi.mock('../src/store/authStore', () => ({ useAuthStore: { getState: () => ({ user: { id: 'u1' } }) } }));
vi.mock('../src/store/expense/pendingQueues', () => ({
  getFailedSyncStorageKey: (u: string) => `k_${u}`,
  savePendingUpdateOffline: vi.fn(async (_u: string, id: string) => { queued.updates.push(id); }),
  savePendingDeleteOffline: vi.fn(async (_u: string, id: string) => { queued.deletes.push(id); }),
}));

import { createFailedSyncActions } from '../src/store/expense/failedSyncActions';

const item = (id: string, type: 'update' | 'delete') => ({ id, type, expense: { amount: 10 }, errorReason: 'x', failedAt: '' });

describe('retry one failed entry (real money: the others must stay)', () => {
  let state: any;
  beforeEach(() => {
    queued.updates = [];
    queued.deletes = [];
    state = { failedSyncItems: [item('a', 'update'), item('b', 'delete')], syncPendingExpenses: vi.fn(), fetchExpenses: vi.fn() };
    const set = (patch: any) => Object.assign(state, patch);
    Object.assign(state, createFailedSyncActions(set as any, () => state));
  });

  it('re-queues only that entry and keeps the other in the failed list', async () => {
    await state.retryFailedSyncItems('b');
    expect(queued).toEqual({ updates: [], deletes: ['b'] });
    expect(state.failedSyncItems.map((i: any) => i.id)).toEqual(['a']);
  });

  it('an old failed edit without its values stays in the list (it can not be sent)', async () => {
    state.failedSyncItems = [{ id: 'a', type: 'update', errorReason: 'x', failedAt: '' }];
    await state.retryFailedSyncItems();
    expect(queued.updates).toEqual([]);
    expect(state.failedSyncItems).toHaveLength(1);
  });

  it('without an id re-queues everything', async () => {
    await state.retryFailedSyncItems();
    expect(queued).toEqual({ updates: ['a'], deletes: ['b'] });
    expect(state.failedSyncItems).toEqual([]);
  });
});
