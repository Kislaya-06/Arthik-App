/**
 * "What's new" spotlight tour shown once after an update: each step opens the screen where a new feature lives,
 * highlights it and explains it in a small card. Pure data + the start rule; the overlay is
 * src/components/tour/WhatsNewTour.tsx and screens mark their feature with <TourTarget id=…>.
 *
 * Next release: change TOUR_ID and the steps (a new id shows the tour again once).
 */
import type { TabParamList } from '../types';

export const TOUR_ID = '2026-12-04-insights-one-story';
export const tourSeenKey = (id = TOUR_ID) => `@arthik_tour_seen_${id}`;

export interface TourStep {
  /** The TourTarget id to spotlight. If it is not on screen, the card shows in the middle without a spotlight. */
  target: string;
  tab: keyof TabParamList;
  title: string;
  body: string;
}

// Savings is a tab only in Budget Mode: in Pure Mode that card shows without a spotlight.
export const TOUR_STEPS: readonly TourStep[] = [
  {
    target: 'home.ledger',
    tab: 'Home',
    title: 'See who owes you',
    body: 'Open the Ledger and tap a person. Their expenses and payments are in one list, and you can settle from the bottom.',
  },
  {
    target: 'savings.budget',
    tab: 'Savings',
    title: 'Switch your budget your way',
    body: 'Tap Change and pick Daily, Weekly or Monthly. You choose when it starts, the first amount and what happens to the money left.',
  },
  {
    target: 'insights.hero',
    tab: 'Insights',
    title: 'See what you can spend now',
    body: 'The card fills as you spend the budget that is open now. The arrows open earlier weeks and months, each with the budget it had.',
  },
  {
    target: 'insights.tiles',
    tab: 'Insights',
    title: 'Key numbers at a glance',
    body: 'Each tile keeps its place: your days, then Gullak or money in. Tap one with an arrow to open it. Monthly also has a colour calendar of your costliest days.',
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
