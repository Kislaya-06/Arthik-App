// One stateful fake server + phone storage: each case runs the real stores through a sync, refresh or restart.
import { describe, it, expect, beforeEach, vi } from 'vitest';
vi.useFakeTimers({ toFake: ['Date'] });
const h = vi.hoisted(() => ({
  storage: new Map<string, string>(), offline: { v: false }, db: {} as Record<string, any[]>,
  log: [] as any[], hook: { fn: null as any }, notes: [] as any[], device: [] as any[], n: { i: 1 },
  user: { id: 'aaaaaaaa-0000-4000-8000-000000000001', created_at: '2026-01-01T00:00:00Z' } as any,
}));
vi.mock('react-native', () => ({ Platform: { OS: 'android' }, AppState: { addEventListener: () => ({ remove() {} }) }, Appearance: { getColorScheme: () => 'light', addChangeListener() {} } }));
vi.mock('lucide-react-native', () => ({}));
vi.mock('expo-notifications', () => ({ dismissAllNotificationsAsync: vi.fn(), cancelAllScheduledNotificationsAsync: vi.fn() }));
vi.mock('expo-crypto', () => ({ randomUUID: () => `60000000-0000-4000-8000-${String(h.n.i++).padStart(12, '0')}` }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {
  getItem: async (k: string) => h.storage.get(k) ?? null, setItem: async (k: string, v: string) => { h.storage.set(k, v); },
  removeItem: async (k: string) => { h.storage.delete(k); }, multiGet: async (ks: string[]) => ks.map((k) => [k, h.storage.get(k) ?? null]),
  getAllKeys: async () => [...h.storage.keys()], clear: async () => h.storage.clear() } }));
vi.mock('../src/store/authStore', () => ({ useAuthStore: { getState: () => ({ user: h.user }) }, registerStoreResetCallback: vi.fn() }));
vi.mock('../src/store/networkStore', () => ({ useNetworkStore: { getState: () => ({ isOffline: h.offline.v, setOffline: (v: boolean) => { h.offline.v = v; }, triggerOfflineAlert() {} }) }, registerSyncCallback: vi.fn() }));
vi.mock('../src/store/notificationStore', () => ({ useNotificationStore: { getState: () => ({ addNotification: (n: any) => h.notes.push(n), setOwnerUserId() {}, removeNotification() {}, notifications: [] }) } }));
vi.mock('../src/lib/notificationService', () => ({ triggerDeviceNotification: (...a: any[]) => h.device.push(a) }));
vi.mock('../src/config/supabase', () => {
  const run = async (q: any) => {
    await new Promise((r) => setTimeout(r, 0));
    if (h.offline.v) return { data: null, error: { message: 'Network request failed' } };
    const entry = { table: q.table, op: q.op, payload: q.payload }; h.log.push(entry);
    const pre = h.hook.fn && (await h.hook.fn(entry, 'before')); if (pre) return pre;
    const t = (h.db[q.table] ??= []); const hit = (r: any) => q.f.every((f: any) => f(r)); let data: any = null;
    if (q.op === 'select') data = t.filter(hit).map((r) => ({ ...r }));
    else if (q.op === 'update') t.filter(hit).forEach((r) => Object.assign(r, q.payload));
    else if (q.op === 'delete') h.db[q.table] = t.filter((r) => !hit(r));
    else {
      const p = { ...q.payload };
      if (q.table === 'budget_periods') p.id ??= `70000000-0000-4000-8000-${String(h.n.i++).padStart(12, '0')}`;
      if (q.table === 'budget_periods' && !/^[0-9a-f]{8}-/.test(p.id)) return { data: null, error: { code: '22P02', message: `invalid input syntax for type uuid: "${p.id}"` } };
      if (q.table === 'expenses' && p.category_id && !(h.db.categories ?? []).some((c) => c.id === p.category_id)) return { data: null, error: { code: '23503', message: 'violates foreign key constraint' } };
      const keys = (q.opt?.onConflict ?? 'id').split(','); const ex = t.find((r) => keys.every((k: string) => r[k] === p[k]));
      if (ex) { if (!q.opt?.ignoreDuplicates) { Object.assign(ex, p); data = [{ ...ex }]; } else data = []; } else { t.push(p); data = [{ ...p }]; }
    }
    const res = { data: q.one ? data?.[0] ?? null : data, error: null };
    if (h.hook.fn) await h.hook.fn(entry, 'after'); return res;
  };
  const from = (table: string) => { const q: any = { table, op: 'select', f: [] }; const b: any = {
    select: () => b, order: () => b, or: () => b, range: (a: number, z: number) => { q.r = [a, z]; return b; },
    eq: (c: string, v: any) => { q.f.push((r: any) => r[c] === v); return b; }, gt: (c: string, v: any) => { q.f.push((r: any) => r[c] > v); return b; },
    in: () => b, maybeSingle: () => { q.one = true; return b; }, single: () => { q.one = true; return b; },
    upsert: (p: any, opt: any) => { q.op = 'upsert'; q.payload = p; q.opt = opt; return b; }, insert: (p: any) => { q.op = 'insert'; q.payload = p; return b; },
    update: (p: any) => { q.op = 'update'; q.payload = p; return b; }, delete: () => { q.op = 'delete'; return b; },
    then: (a: any, z: any) => run(q).then(a, z) }; return b; };
  return { supabase: { from, auth: { getSession: async () => ({ data: { session: { user: h.user } } }) } } };
});
import { useExpenseStore } from '../src/store/expenseStore';
import { useDailyBudgetStore } from '../src/store/dailyBudgetStore';
import { useCategoryStore } from '../src/store/categoryStore';
const U = h.user.id; const CAT = 'cccccccc-0000-4000-8000-000000000001'; const id = (n: number) => `eeeeeeee-0000-4000-8000-${String(n).padStart(12, '0')}`;
const E = useExpenseStore, D = useDailyBudgetStore, C = useCategoryStore;
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const exp = (n: number, amount: number, date: string, x: any = {}) => ({ id: id(n), user_id: U, amount, category_id: CAT, note: 'x', payment_mode: 'upi', expense_date: date, type: 'expense', transaction_class: 'normal', transfer_rule_id: null, created_at: `${date}T05:00:00Z`, ...x });
const row = (n: number) => h.db.expenses.find((e) => e.id === id(n));
const restart = () => { E.getState().resetExpenses(); C.getState().resetCategories(); };
const boot = async () => { await E.getState().loadPendingExpenses(); await C.getState().loadCachedCategories(); await E.getState().loadCachedExpenses(); };
const refresh = async () => { await C.getState().fetchCategories(true); await Promise.all([E.getState().fetchExpenses(), D.getState().hydrateFromSupabase(U)]); await wait(); };
const daily = (from: string, amount: number, cadence = 'daily', is_enabled = true, i = 1) => ({ id: `dddddddd-0000-4000-8000-${String(i).padStart(12, '0')}`, user_id: U, effective_from: from, is_enabled, cadence, amount, carried_over_amount: 0, created_at: `${from}T00:00:00Z` });
const prof = (x: any = {}) => ({ id: U, daily_budget: 300, is_auto_renew: true, is_budget_mode_enabled: true, budget_cadence: 'daily', weekly_budget: 0, monthly_budget: 0, last_open_day: '2026-03-18', allowance_pauses: [], ...x });
beforeEach(async () => {
  await wait(20); vi.setSystemTime(new Date(2026, 2, 18, 12)); h.storage.clear(); h.offline.v = false; h.log.length = 0; h.hook.fn = null; h.notes.length = 0; h.device.length = 0;
  h.db = { categories: [{ id: CAT, user_id: U, name: 'Food', icon: 'x', color: '#ffffff', kind: 'expense' }], expenses: [], profiles: [prof()], daily_savings_log: [], budget_plan_changes: [], budget_periods: [], gullak_deposits: [] };
  E.getState().resetExpenses(); C.getState().resetCategories(); D.getState().resetDailyBudget();
});

describe('offline money: nothing is lost, doubled or brought back', () => {
  it('a refresh after money back keeps the counted amount in the day budget (SPL-003)', async () => {
    h.db.budget_plan_changes = [daily('2026-03-01', 300)];
    h.db.expenses = [exp(1, 1000, '2026-03-17', { split_person: 'R', split_amount: 800, split_allocations: [{ person: 'R', amount: 800 }] }),
      exp(2, 800, '2026-03-17', { type: 'income', category_id: null, transaction_class: 'recovery', recovery_kind: 'settlement', recovery_person: 'R', recovery_allocations: [{ expense_id: id(1), amount: 800 }] })];
    h.db.daily_savings_log = [{ user_id: U, date: '2026-03-17', amount_saved: 100, spent_amount: 200, status: 'saved', budget_amount: 300 }];
    await boot(); await refresh(); await refresh();
    await E.getState().fetchExpenses(); await wait();
    expect(D.getState().dailyRecords['2026-03-17'].spent).toBe(200);
  });
  it('money back today gives no false over-limit alert (SPL-003)', async () => {
    h.db.budget_plan_changes = [daily('2026-03-01', 300)];
    h.db.expenses = [exp(1, 1000, '2026-03-18'), exp(2, 800, '2026-03-18', { type: 'income', category_id: null, transaction_class: 'recovery', recovery_kind: 'refund', recovery_person: 'Shop', recovery_allocations: [{ expense_id: id(1), amount: 800 }] })];
    await boot(); await refresh();
    expect(h.notes.filter((n) => n.type === 'budget_exceeded')).toHaveLength(0);
  });
  it('an offline delete and edit survive an offline restart (OFL-001)', async () => {
    h.db.expenses = [exp(1, 100, '2026-03-18'), exp(2, 50, '2026-03-18')]; await boot(); await refresh();
    h.offline.v = true; await E.getState().deleteExpense(id(1)); await E.getState().updateExpense(id(2), 75, CAT, 'x', 'upi', '2026-03-18');
    restart(); await boot();
    expect(E.getState().expenses.map((e) => [e.id.slice(-1), e.amount])).toEqual([['2', 75]]);
  });
  const inflight = async (act: (nid: string) => Promise<void>) => {
    await boot(); await refresh(); let done = false; let p: any;
    h.hook.fn = async (q: any, w: string) => { if (!done && q.table === 'expenses' && q.op === 'upsert' && w === 'after') { done = true; p = act(q.payload.id); await p; } };
    await E.getState().addExpense(100, CAT, 'x', 'upi', '2026-03-18'); await wait(); h.hook.fn = null;
    vi.setSystemTime(Date.now() + 60_000); await E.getState().syncPendingExpenses(); await wait(); await E.getState().fetchExpenses();
  };
  it('an edit made while the save is on its way wins', async () => {
    await inflight((n) => E.getState().updateExpense(n, 250, CAT, 'x', 'upi', '2026-03-18'));
    expect([h.db.expenses[0].amount, E.getState().expenses[0].amount]).toEqual([250, 250]);
  });
  it('a delete made while the save is on its way wins', async () => {
    await inflight((n) => E.getState().deleteExpense(n));
    expect([h.db.expenses.length, E.getState().expenses.length]).toEqual([0, 0]);
  });
  const syncRace = async (act: (nid: string) => Promise<void>) => {
    await boot(); await refresh(); h.offline.v = true; await E.getState().addExpense(100, CAT, 'x', 'upi', '2026-03-18'); h.offline.v = false;
    let done = false; h.hook.fn = async (q: any, w: string) => { if (!done && q.table === 'expenses' && q.op === 'upsert' && w === 'after') { done = true; await act(q.payload.id); } };
    await E.getState().syncPendingExpenses(); h.hook.fn = null; vi.setSystemTime(Date.now() + 60_000); await E.getState().syncPendingExpenses(); await E.getState().fetchExpenses();
  };
  it('an edit made while the queue sends the expense wins', async () => { await syncRace((n) => E.getState().updateExpense(n, 250, CAT, 'x', 'upi', '2026-03-18')); expect([h.db.expenses[0].amount, E.getState().expenses[0].amount]).toEqual([250, 250]); });
  it('a delete made while the queue sends the expense wins', async () => { await syncRace((n) => E.getState().deleteExpense(n)); expect([h.db.expenses.length, E.getState().expenses.length]).toEqual([0, 0]); });
  it('a slow first save never undoes an edit made after the queue already saved the expense', async () => {
    await boot(); await refresh(); let first = true;
    h.hook.fn = async (q: any, w: string) => {
      if (!first || q.table !== 'expenses' || q.op !== 'upsert' || w !== 'before') return;
      first = false;
      await E.getState().syncPendingExpenses();
      await E.getState().updateExpense(q.payload.id, 250, CAT, 'x', 'upi', '2026-03-18');
    };
    await E.getState().addExpense(100, CAT, 'x', 'upi', '2026-03-18'); h.hook.fn = null;
    expect([first, h.db.expenses[0].amount, E.getState().expenses.map((e) => e.amount)]).toEqual([false, 250, [250]]);
  });
  it('Retry sends the values of a failed edit', async () => {
    h.db.expenses = [exp(1, 100, '2026-03-18')]; await boot(); await refresh(); h.offline.v = true;
    await E.getState().updateExpense(id(1), 250, null as any, 'x', 'upi', '2026-03-18'); h.offline.v = false;
    h.hook.fn = (q: any, w: string) => (w === 'before' && q.table === 'expenses' && q.op === 'update' ? { data: null, error: { code: '500x', message: 'rejected once' } } : null);
    await E.getState().syncPendingExpenses(); h.hook.fn = null; expect(E.getState().failedSyncItems).toHaveLength(1);
    await E.getState().retryFailedSyncItems(); await wait();
    expect(row(1).amount).toBe(250);
  });
  it('an expense in a category made offline keeps that category', async () => {
    await boot(); await refresh(); h.offline.v = true; await C.getState().addCategory('Pets', 'x', '#123456'); const cid = C.getState().categories.find((c) => c.name === 'Pets')!.id;
    await E.getState().addExpense(100, cid, 'x', 'upi', '2026-03-18'); h.offline.v = false; await E.getState().syncPendingExpenses(); await wait();
    expect([h.db.categories.some((c) => c.id === cid), h.db.expenses[0].category_id]).toEqual([true, cid]);
  });
  it('a Gullak deposit deleted offline stays deleted', async () => {
    h.db.budget_plan_changes = [daily('2026-03-01', 300)];
    h.db.gullak_deposits = [{ id: id(9), user_id: U, amount: 500, date: '2026-03-10', note: null, source: 'external', created_at: '2026-03-10T00:00:00Z' }];
    await boot(); await refresh(); expect(D.getState().gullakDeposits).toHaveLength(1);
    h.offline.v = true; D.getState().removeGullakDeposit(id(9)); await wait(); restart(); await boot(); h.offline.v = false; await refresh(); await refresh();
    expect([D.getState().gullakDeposits.length, h.db.gullak_deposits.length]).toEqual([0, 0]);
  });
  it('a Gullak deposit deleted on another phone stays deleted', async () => {
    h.db.gullak_deposits = [{ id: id(11), user_id: U, amount: 500, date: '2026-03-10', note: null, source: 'external', created_at: '2026-03-10T00:00:00Z' }];
    await boot(); await refresh(); h.db.gullak_deposits = []; restart(); await boot(); await refresh();
    expect([D.getState().gullakDeposits.length, h.db.gullak_deposits.length]).toEqual([0, 0]);
  });
  it('an expired login (empty answers, no error) never removes Gullak deposits', async () => {
    h.db.gullak_deposits = [{ id: id(10), user_id: U, amount: 500, date: '2026-03-10', note: null, source: 'external', created_at: '2026-03-10T00:00:00Z' }];
    await boot(); await refresh(); h.db.gullak_deposits = []; h.db.profiles = []; await refresh();
    expect(D.getState().gullakDeposits).toHaveLength(1);
  });
  it('a weekly budget gives no daily Gullak message (HEA-002)', async () => {
    h.db.profiles = [prof({ budget_cadence: 'weekly', weekly_budget: 2000 })]; h.db.budget_plan_changes = [daily('2026-03-02', 2000, 'weekly')];
    h.db.expenses = [exp(1, 100, '2026-03-17')]; await boot(); await refresh(); h.notes.length = 0; h.log.length = 0;
    vi.setSystemTime(new Date(2026, 2, 19, 9)); D.getState().syncWithExpenses(E.getState().expenses); await wait();
    expect(h.notes.filter((n) => n.type === 'savings_rollover')).toHaveLength(0);
  });
  it('a real 500 daily budget is kept after older 250 days (HEA-001)', async () => {
    h.db.profiles = [prof({ daily_budget: 500 })]; h.db.budget_plan_changes = [daily('2026-03-01', 250), daily('2026-03-16', 500, 'daily', true, 2)];
    h.db.daily_savings_log = ['10', '11', '12'].map((d) => ({ user_id: U, date: `2026-03-${d}`, amount_saved: 250, spent_amount: 0, status: 'saved', budget_amount: 250 }));
    await boot(); await refresh();
    expect([D.getState().dailyBudgetAmount, D.getState().dailyRecords['2026-03-18'].budget, h.db.profiles[0].daily_budget]).toEqual([500, 500, 500]);
  });
  it('a finished week reaches the server once and stays one entry', async () => {
    h.db.profiles = [prof({ budget_cadence: 'weekly', weekly_budget: 2000 })]; h.db.budget_plan_changes = [daily('2026-03-09', 2000, 'weekly')]; h.db.expenses = [exp(1, 100, '2026-03-10')];
    await boot(); await refresh(); await refresh();
    expect(h.db.budget_periods).toHaveLength(1);
    const gullak = D.getState().totalAccumulatedSavings;
    restart(); D.getState().resetDailyBudget(); await boot(); await refresh(); await refresh();
    expect([h.db.budget_periods.length, Object.keys(D.getState().budgetPeriods).length, D.getState().totalAccumulatedSavings]).toEqual([1, 1, gullak]);
  });
  it('a Gullak deposit added while the server data loads is kept', async () => {
    h.db.budget_plan_changes = [daily('2026-03-01', 300)]; await boot(); await refresh(); let done = false;
    h.hook.fn = async (q: any, w: string) => { if (!done && q.table === 'profiles' && q.op === 'select' && w === 'before' && h.log.filter((l) => l.table === 'profiles' && l.op === 'select').length > 1) { done = true; D.getState().addGullakDeposit(500, '', 'external'); } };
    h.log.length = 0; await D.getState().hydrateFromSupabase(U); h.hook.fn = null; await wait();
    expect([done, D.getState().gullakDeposits.length]).toEqual([true, 1]);
  });
  it('a past expense uses the budget of its own day (INS-004)', async () => {
    h.db.profiles = [prof({ daily_budget: 400 })]; h.db.budget_plan_changes = [daily('2026-03-01', 200), daily('2026-03-15', 400, 'daily', true, 2)];
    await boot(); await refresh(); await E.getState().addExpense(50, CAT, 'x', 'upi', '2026-03-10'); await wait();
    expect(D.getState().dailyRecords['2026-03-10'].budget).toBe(200);
  });
  it('a past expense on a skipped day makes no budget (ROL-004)', async () => {
    h.db.budget_plan_changes = [daily('2026-03-01', 300)]; h.db.profiles = [prof({ allowance_pauses: [{ from: '2026-03-05', to: '2026-03-12' }] })];
    await boot(); await refresh(); const before = D.getState().totalAccumulatedSavings; await E.getState().addExpense(50, CAT, 'x', 'upi', '2026-03-10'); await wait();
    expect(D.getState().totalAccumulatedSavings).toBeLessThanOrEqual(before);
  });
  it('the daily plan of today repairs an older profile copy', async () => {
    h.db.profiles = [prof({ daily_budget: 250, is_auto_renew: false })]; h.db.budget_plan_changes = [daily('2026-03-01', 250), daily('2026-03-16', 400, 'daily', true, 2)];
    h.db.expenses = [exp(1, 100, '2026-03-17')];
    await boot(); await refresh(); await refresh();
    expect([D.getState().dailyBudgetAmount, D.getState().isAutoRenew, D.getState().dailyRecords['2026-03-18']?.budget, h.db.profiles[0].daily_budget, h.db.profiles[0].is_auto_renew]).toEqual([400, true, 400, 400, true]);
  });
  it('an offline category delete survives an offline restart (OFL-001)', async () => {
    h.db.categories.push({ ...h.db.categories[0], id: 'cccccccc-0000-4000-8000-000000000002', name: 'Old' });
    await boot(); await refresh(); h.offline.v = true; await C.getState().deleteCategory('cccccccc-0000-4000-8000-000000000002'); await wait(); const now = C.getState().categories.length;
    restart(); await boot(); expect([now, C.getState().categories.length]).toEqual([1, 1]);
  });
});
