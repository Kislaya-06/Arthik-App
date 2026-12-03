import { create } from 'zustand';
import { registerStoreResetCallback } from './authStore';

/**
 * History swipe-delete without a dialog: the row is hidden at once and the real delete waits UNDO_WINDOW_MS in
 * this store, so "Undo" can bring the row back with nothing sent to the server. One delete waits at a time: a new
 * one commits the previous one first. If the app closes inside the window nothing was deleted (safe side).
 * Clear all in Notifications waits here too (its id is not a row, so History hides nothing for it).
 * Money checks (`removalCheck`) run before the row animates AND again in `commit`, so a delete that became
 * unsafe in the meantime is refused by the caller's commit.
 */
export const UNDO_WINDOW_MS = 5000;

export interface PendingRemoval {
  id: string;
  /** Shown in the Undo bar, e.g. "Deleted ₹90." */
  message: string;
  /** The real delete. Must catch its own refusals; a thrown error is swallowed here. */
  commit: () => Promise<void>;
}

interface UndoDeleteState {
  pending: PendingRemoval | null;
  /** Rows to hide from the list: the waiting delete plus any commit still in flight. */
  hiddenIds: string[];
  schedule: (p: PendingRemoval) => void;
  undo: () => void;
  /** Commit the waiting delete now (new delete, app to background). */
  flush: () => Promise<void>;
}

let timer: ReturnType<typeof setTimeout> | null = null;
const clearTimer = () => {
  if (timer) clearTimeout(timer);
  timer = null;
};

export const useUndoDeleteStore = create<UndoDeleteState>((set, get) => {
  const run = async (p: PendingRemoval) => {
    try {
      await p.commit();
    } catch {
      // the row simply comes back below
    } finally {
      set((s) => ({ hiddenIds: s.hiddenIds.filter((id) => id !== p.id) }));
    }
  };

  return {
    pending: null,
    hiddenIds: [],
    schedule: (p) => {
      const prev = get().pending;
      clearTimer();
      set((s) => ({ pending: p, hiddenIds: s.hiddenIds.includes(p.id) ? s.hiddenIds : [...s.hiddenIds, p.id] }));
      if (prev) void run(prev);
      timer = setTimeout(() => void get().flush(), UNDO_WINDOW_MS);
    },
    undo: () => {
      const p = get().pending;
      if (!p) return;
      clearTimer();
      set((s) => ({ pending: null, hiddenIds: s.hiddenIds.filter((id) => id !== p.id) }));
    },
    flush: async () => {
      const p = get().pending;
      if (!p) return;
      clearTimer();
      set({ pending: null });
      await run(p);
    },
  };
});

// Sign-out / account switch: a waiting delete is dropped, never sent to the next user's stores (AGENTS §7). Nothing
// was sent yet, so the row simply stays on the server.
registerStoreResetCallback(() => {
  clearTimer();
  useUndoDeleteStore.setState({ pending: null, hiddenIds: [] });
});
