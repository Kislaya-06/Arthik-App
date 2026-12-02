import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const held = vi.hoisted(() => ({ resetCb: undefined as (() => void) | undefined }));
vi.mock('../src/store/authStore', () => ({
  registerStoreResetCallback: (cb: () => void) => { held.resetCb = cb; return () => {}; },
}));
import { useUndoDeleteStore, UNDO_WINDOW_MS } from '../src/store/undoDeleteStore';

// History swipe-delete (owner decision 2026-12-02, AGENTS §7): the real delete waits UNDO_WINDOW_MS for Undo.
describe('undoDeleteStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useUndoDeleteStore.setState({ pending: null, hiddenIds: [] });
  });
  afterEach(() => {
    useUndoDeleteStore.getState().undo();
    vi.useRealTimers();
  });

  const item = (id: string, commit = vi.fn(async () => {})) => ({ id, message: `Deleted ${id}`, commit });

  it('hides the row at once and commits only after the Undo window', async () => {
    const a = item('a');
    useUndoDeleteStore.getState().schedule(a);
    expect(useUndoDeleteStore.getState().hiddenIds).toEqual(['a']);
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS - 1);
    expect(a.commit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(a.commit).toHaveBeenCalledTimes(1);
    expect(useUndoDeleteStore.getState().pending).toBeNull();
    expect(useUndoDeleteStore.getState().hiddenIds).toEqual([]);
  });

  it('Undo brings the row back and never commits', async () => {
    const a = item('a');
    useUndoDeleteStore.getState().schedule(a);
    useUndoDeleteStore.getState().undo();
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS * 2);
    expect(a.commit).not.toHaveBeenCalled();
    expect(useUndoDeleteStore.getState().hiddenIds).toEqual([]);
  });

  it('a second delete commits the first one at once, exactly once each', async () => {
    const a = item('a');
    const b = item('b');
    useUndoDeleteStore.getState().schedule(a);
    useUndoDeleteStore.getState().schedule(b);
    await vi.advanceTimersByTimeAsync(0);
    expect(a.commit).toHaveBeenCalledTimes(1);
    expect(b.commit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS);
    expect(a.commit).toHaveBeenCalledTimes(1);
    expect(b.commit).toHaveBeenCalledTimes(1);
  });

  it('flush (app to background) commits now, and a failing commit brings the row back', async () => {
    const a = item('a', vi.fn(async () => { throw new Error('offline'); }));
    useUndoDeleteStore.getState().schedule(a);
    await useUndoDeleteStore.getState().flush();
    expect(a.commit).toHaveBeenCalledTimes(1);
    expect(useUndoDeleteStore.getState().hiddenIds).toEqual([]);
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS);
    expect(a.commit).toHaveBeenCalledTimes(1);
  });

  it('sign-out drops the waiting delete: nothing is committed, the row is not hidden', async () => {
    const a = item('a');
    useUndoDeleteStore.getState().schedule(a);
    held.resetCb!();
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS * 2);
    expect(a.commit).not.toHaveBeenCalled();
    expect(useUndoDeleteStore.getState().pending).toBeNull();
    expect(useUndoDeleteStore.getState().hiddenIds).toEqual([]);
  });
});
