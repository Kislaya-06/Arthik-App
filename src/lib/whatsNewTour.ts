/**
 * "What's new" spotlight tour shown once after an update: each step opens the screen where a new feature lives,
 * highlights it and explains it in a small card. Pure data + the start rule; the overlay is
 * src/components/tour/WhatsNewTour.tsx and screens mark their feature with <TourTarget id=…>.
 *
 * Next release: change TOUR_ID and the steps (a new id shows the tour again once).
 */
import type { TabParamList } from '../types';

export const TOUR_ID = '2026-12-04-savings-party';
export const tourSeenKey = (id = TOUR_ID) => `@arthik_tour_seen_${id}`;

export interface TourStep {
  /** The TourTarget id to spotlight. If it is not on screen, the card shows in the middle without a spotlight. */
  target: string;
  tab: keyof TabParamList;
  title: string;
  body: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    target: 'savings.budget',
    tab: 'Savings',
    title: 'Your savings now get a party',
    body: 'When your budget saves money for your Gullak, your next visit starts with confetti and shows how much you saved.',
  },
];

/**
 * Show the tour once, only to people who used the app before this update (a brand new user has nothing to
 * compare with and gets onboarding instead).
 */
export function shouldStartTour(s: { alreadySeen: boolean; hasEntries: boolean }): boolean {
  return !s.alreadySeen && s.hasEntries;
}
