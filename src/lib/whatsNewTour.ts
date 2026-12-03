/**
 * "What's new" spotlight tour shown once after an update: each step opens the screen where a new feature lives,
 * highlights it and explains it in a small card. Pure data + the start rule; the overlay is
 * src/components/tour/WhatsNewTour.tsx and screens mark their feature with <TourTarget id=…>.
 *
 * Next release: change TOUR_ID and the steps (a new id shows the tour again once).
 */
import type { TabParamList } from '../types';

export const TOUR_ID = '2026-12-02-insights-cards';
export const tourSeenKey = (id = TOUR_ID) => `@arthik_tour_seen_${id}`;

export interface TourStep {
  /** The TourTarget id to spotlight. If it is not on screen, the card shows in the middle without a spotlight. */
  target: string;
  tab: keyof TabParamList;
  title: string;
  body: string;
}

// Insights is a tab in both Pure Mode and Budget Mode.
export const TOUR_STEPS: readonly TourStep[] = [
  {
    target: 'insights.hero',
    tab: 'Insights',
    title: 'The card fills as you spend',
    body: 'With a budget set, the card fills up as you spend. More colour means less left. The arrows open earlier weeks and months.',
  },
  {
    target: 'insights.tiles',
    tab: 'Insights',
    title: 'Key numbers at a glance',
    body: 'One number per tile. Tap a tile with an arrow to open it. The Monthly tab also has a colour calendar of your costliest days.',
  },
  {
    target: 'insights.category',
    tab: 'Insights',
    title: 'See a category over 6 months',
    body: 'Tap a category, then tap it again to open it. You see what it cost in each month and your average month.',
  },
  {
    target: 'history.month',
    tab: 'History',
    title: 'Jump to any month',
    body: 'This button shows the month you are looking at. Tap it to go straight to another month.',
  },
  {
    target: 'history.filter',
    tab: 'History',
    title: 'Find any entry with filters',
    body: 'Filter by type, amount, date and how you paid. You see how many entries match before you apply.',
  },
];

/**
 * Show the tour once, only to people who used the app before this update (a brand new user has nothing to
 * compare with and gets onboarding instead).
 */
export function shouldStartTour(s: { alreadySeen: boolean; hasEntries: boolean }): boolean {
  return !s.alreadySeen && s.hasEntries;
}
