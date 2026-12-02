/**
 * The three Insights sections added on 2026-11-25: "Where you're heading" (INS-007/008/009) sits right under the
 * summary strip (`part="heading"`, the most actionable cards); "Your habits" and "Money with others & Gullak"
 * (INS-010/011) sit below the existing sections (`part="rest"`).
 * A section shows only when it has a card; every card hides itself when it has nothing true to say.
 */
import React from 'react';
import { Text } from 'react-native';
import { parseISO } from 'date-fns/parseISO';
import { format } from 'date-fns/format';
import TrendingUp from 'lucide-react-native/icons/trending-up';
import TrendingDown from 'lucide-react-native/icons/trending-down';
import Hourglass from 'lucide-react-native/icons/hourglass';
import CalendarCheck from 'lucide-react-native/icons/calendar-check';
import Coins from 'lucide-react-native/icons/coins';
import MapPin from 'lucide-react-native/icons/map-pin';
import Users from 'lucide-react-native/icons/users';
import Trophy from 'lucide-react-native/icons/trophy';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import { BehavioralInsightRow } from '../../components/BehavioralInsightRow';
import { InsightList } from '../../components/InsightList';
import { PiggyBankCoinIcon } from '../../components/PiggyBankCoinIcon';
import { useTheme } from '../../store/themeStore';
import { CATEGORY_PALETTE, FontFamily } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import { getCategoryIcon } from '../../lib/iconUtils';
import { DAY_PARTS, DayPart, formatRise } from '../../lib/insights/habits';
import type { Category } from '../../store/categoryStore';
import type { InsightsExtras } from './useInsightsExtras';
import type { Period } from './periodUtils';
import { InsightBreakdownCard } from './InsightBreakdownCard';
import { styles } from './InsightsScreen.styles';

const GULLAK_BADGE = '#ADEBB3'; // AGENTS.md §9.9: every Gullak badge
const PiggyIcon: React.FC<{ size: number; color: string }> = ({ size, color }) => <PiggyBankCoinIcon size={size} color={color} />;

const DAY_PART_LABEL: Record<DayPart, string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night' };
const DAY_PART_HOURS: Record<DayPart, string> = { morning: '5 AM – 12 PM', afternoon: '12 – 5 PM', evening: '5 – 9 PM', night: '9 PM – 5 AM' };

const shortDate = (key: string) => format(parseISO(key), 'd MMM');
const monthName = (key: string) => format(parseISO(key), 'MMMM');

/** 12 days / 3 months / 2 years */
export function formatEta(days: number): string {
  if (days < 60) return `${days} ${days === 1 ? 'day' : 'days'}`;
  if (days < 730) return `${Math.round(days / 30)} months`;
  return `${Math.round(days / 365)} years`;
}

interface Props {
  part: 'heading' | 'rest';
  extras: InsightsExtras;
  /** 'Range' = the custom date range page (INS-012). */
  period: Period | 'Range';
  categories: Category[];
  onOpenCategory: (categoryId: string) => void;
  onOpenLedger: () => void;
}

export const InsightsExtraSections: React.FC<Props> = ({ part, extras, period, categories, onOpenCategory, onOpenLedger }) => {
  const { colors } = useTheme();
  const { heading, habits, others } = extras;
  const cat = (id: string | null) => categories.find((c) => c.id === id);
  const periodWord = period === 'Weekly' ? 'week' : period === 'Monthly' ? 'month' : period === 'Yearly' ? 'year' : 'range';
  const inPeriod = period === 'Range' ? 'in this range' : `this ${periodWord}`;

  const title = (text: string) => (
    <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textPrimary, fontFamily: FontFamily.heading }]}>
      {text}
    </Text>
  );

  // ─── Where you're heading ───────────────────────────────────────────────
  const headingCards: React.ReactNode[] = [];
  const p = heading.projection;
  if (p) {
    const vs = heading.isPureMode ? `last ${periodWord}` : 'your budget';
    const over = p.difference !== null && p.difference > 0;
    let detail = p.difference === null
      ? `At your pace so far, with ${p.daysLeft} ${p.daysLeft === 1 ? 'day' : 'days'} left`
      : over
        ? `${formatCurrency(p.difference!)} over ${vs}${p.dailyCut ? `, cut ${formatCurrency(p.dailyCut)}/day to stay level` : ''}`
        : `${formatCurrency(Math.abs(p.difference!))} under ${vs}`;
    if (p.majorOutflowCount > 0) detail += ', one-offs counted once';
    headingCards.push(
      <BehavioralInsightRow
        key="projection"
        icon={over ? TrendingUp : TrendingDown}
        badgeColor={over ? colors.peachCoral : colors.mintGreen}
        title={`${period === 'Weekly' ? 'Week' : 'Month'} end estimate`}
        headline={`About ${formatCurrency(Math.round(p.projected))} by ${periodWord} end`}
        detail={detail}
        pillText={p.difference === null ? null : over ? 'Over' : 'On track'}
        pillColor={over ? colors.coralText : colors.mintText}
      />
    );
  }
  const r = heading.runway;
  if (r) {
    headingCards.push(
      <BehavioralInsightRow
        key="runway"
        icon={Hourglass}
        badgeColor={CATEGORY_PALETTE[2]}
        title="Money runway"
        headline={r.runwayDays > 0 ? `About ${r.runwayDays} ${r.runwayDays === 1 ? 'day' : 'days'}` : 'No spendable money'}
        detail={`${formatCurrency(Math.max(0, r.spendable))} at ${formatCurrency(Math.round(r.dailyAvg))}/day, Gullak not counted`}
      />
    );
  }
  const eta = heading.gullakEta;
  if (eta) {
    const content =
      eta.status === 'allReached'
        ? { headline: 'Every Gullak milestone reached', detail: 'Your Gullak passed ₹1,00,000. Keep it going!' }
        : eta.status === 'notGrowing'
          ? { headline: 'Gullak is not growing right now', detail: 'More went out of Gullak than came in lately' }
          : eta.tooFar
            ? { headline: `${eta.milestone.name}: over 3 years away`, detail: `Saving ${formatCurrency(eta.perDay)}/day` }
            : {
                headline: `${eta.milestone.name} in about ${formatEta(eta.etaDays)}`,
                detail: `${formatCurrency(eta.milestone.amount)} goal, saving ${formatCurrency(eta.perDay)}/day`,
              };
    headingCards.push(
      <BehavioralInsightRow key="eta" icon={PiggyIcon} badgeColor={GULLAK_BADGE} title="Next Gullak milestone" {...content} />
    );
  }

  // ─── Your habits ────────────────────────────────────────────────────────
  const habitCards: React.ReactNode[] = [];
  const ns = habits.noSpend;
  if (ns) {
    const longest = ns.longest && ns.longest.length > 1
      ? `Longest run: ${ns.longest.length} days (${shortDate(ns.longest.start)} – ${shortDate(ns.longest.end)})`
      : ns.count === 0 ? 'Every finished day had some spending' : 'Days you spent nothing at all';
    habitCards.push(
      <BehavioralInsightRow
        key="nospend"
        icon={CalendarCheck}
        badgeColor={colors.mintGreen}
        title="No-spend days"
        headline={`${ns.count} of ${ns.daysCounted} ${ns.daysCounted === 1 ? 'day' : 'days'}`}
        detail={longest}
      />
    );
  }
  const leaks = habits.smallLeaks;
  if (leaks) {
    const top = cat(leaks.topCategoryId);
    habitCards.push(
      <BehavioralInsightRow
        key="leaks"
        icon={Coins}
        badgeColor={CATEGORY_PALETTE[3]}
        title="Small spends"
        headline={`${leaks.count} under ₹200`}
        value={formatCurrency(leaks.total)}
        detail={top ? `Mostly ${top.name}` : 'Across categories'}
        pillText={`${Math.round(leaks.shareOfSpending * 100)}% of spending`}
        onPress={top ? () => onOpenCategory(top.id) : undefined}
      />
    );
  }
  const tod = habits.timeOfDay;
  if (tod) {
    habitCards.push(
      <InsightBreakdownCard
        key="tod"
        title="When you spend"
        headline={`${DAY_PART_LABEL[tod.top]}: ${Math.round(tod.topShare * 100)}% of spending`}
        segments={DAY_PARTS.map((d, i) => ({ label: `${DAY_PART_LABEL[d]} (${DAY_PART_HOURS[d]})`, amount: tod.amounts[d], color: CATEGORY_PALETTE[i] }))}
        footnote={tod.usedEntries < tod.totalEntries ? `Based on ${tod.usedEntries} of ${tod.totalEntries} entries` : undefined}
      />
    );
  }
  const baseWord = period === 'Weekly' ? '4-week' : '3-month';
  for (const s of habits.categoryShifts) {
    const c = cat(s.categoryId);
    if (!c) continue;
    const up = s.ratio > 1;
    habitCards.push(
      <BehavioralInsightRow
        key={`shift-${s.categoryId}`}
        icon={c.icon ? getCategoryIcon(c.icon) : ShoppingBag}
        badgeColor={c.color}
        title={up ? 'Higher than usual' : 'Lower than usual'}
        headline={c.name}
        value={formatCurrency(s.current)}
        detail={`Usually ${formatCurrency(Math.round(s.average))} (${baseWord} average)`}
        pillText={up ? formatRise(s.ratio) : `−${Math.round((1 - s.ratio) * 100)}%`}
        pillColor={up ? colors.coralText : colors.mintText}
        onPress={() => onOpenCategory(c.id)}
      />
    );
  }
  if (habits.topPlaces.length > 0) {
    const [first, ...rest] = habits.topPlaces;
    const then = rest.map((pl) => `${pl.name} ${pl.count} times`).join(', ');
    habitCards.push(
      <BehavioralInsightRow
        key="places"
        icon={MapPin}
        badgeColor={CATEGORY_PALETTE[1]}
        title="Top place"
        headline={first.name}
        value={formatCurrency(first.total)}
        detail={`${first.count} times${then ? `, then ${then}` : ''}`}
      />
    );
  }

  // ─── Money with others & Gullak ─────────────────────────────────────────
  const otherCards: React.ReactNode[] = [];
  const sp = others.split;
  if (sp) {
    // The number to act on (money still owed) leads; the rest of the period's story follows.
    const owed = sp.stillOwed > 0;
    const anyShared = sp.paidForOthers > 0 || sp.cameBack > 0;
    // A custom range shows only what happened inside it: "still owed" is an all-time number (INS-012).
    const isRange = period === 'Range';
    const paid = sp.paidForOthers > 0 ? `${formatCurrency(sp.paidForOthers)} paid for others` : null;
    const back = sp.cameBack > 0 ? `${formatCurrency(sp.cameBack)} came back` : null;
    const refunded = sp.refunds > 0 ? `${formatCurrency(sp.refunds)} refunds` : null;
    const rangeLines = [paid, back, refunded].filter(Boolean);
    const headline = isRange
      ? rangeLines[0]
      : owed
        ? `${formatCurrency(sp.stillOwed)} owed to you`
        : anyShared
          ? 'All paid back'
          : `${formatCurrency(sp.refunds)} came back as refunds`;
    const parts = isRange
      ? rangeLines.slice(1)
      : [
          owed && sp.topDebtor ? `Most by ${sp.topDebtor.name}` : null,
          paid,
          back,
          owed || anyShared ? refunded : null,
        ].filter(Boolean);
    if (headline) otherCards.push(
      <BehavioralInsightRow
        key="split"
        icon={Users}
        badgeColor={CATEGORY_PALETTE[4]}
        title="Shared expenses"
        headline={headline}
        detail={parts.length > 0 ? parts.join(', ') : 'See who paid what'}
        pillText={!isRange && sp.oldestDebtDays !== null && sp.oldestDebtDays > 0 ? `Oldest ${sp.oldestDebtDays}d` : null}
        pillColor={colors.coralText}
        onPress={onOpenLedger}
      />
    );
  }
  const gs = others.gullakSources;
  const gullakParts = gs
    ? [
        { label: 'Auto-saved from budget', amount: gs.autoSaved, color: GULLAK_BADGE, only: 'auto-saved from your daily budget' },
        { label: 'From income', amount: gs.fromIncome, color: CATEGORY_PALETTE[2], only: 'moved in from your income' },
        { label: 'From outside', amount: gs.fromOutside, color: CATEGORY_PALETTE[1], only: 'added from outside money' },
      ].filter((x) => x.amount > 0)
    : [];
  if (gs && gullakParts.length === 1) {
    // One source: a bar filled 100% says nothing, a sentence says it all.
    otherCards.push(
      <BehavioralInsightRow
        key="gullak"
        icon={PiggyIcon}
        badgeColor={GULLAK_BADGE}
        title="Gullak inflow"
        headline={`${formatCurrency(gs.total)} saved ${inPeriod}`}
        detail={`All ${gullakParts[0].only}${gs.coveredOverspend > 0 ? `, ${formatCurrency(gs.coveredOverspend)} used for overspending` : ''}`}
      />
    );
  } else if (gs) {
    otherCards.push(
      <InsightBreakdownCard
        key="gullak"
        title="Gullak inflow"
        headline={`${formatCurrency(gs.total)} saved ${inPeriod}`}
        segments={gullakParts}
        extraLine={gs.coveredOverspend > 0 ? { label: 'Used for overspending', amount: gs.coveredOverspend } : null}
      />
    );
  }
  const bw = others.bestWorst;
  if (bw) {
    const reason = bw.worstReason && cat(bw.worstReason.categoryId);
    const short = (m: typeof bw.best) => (m.moneyLeft >= 0 ? `${formatCurrency(m.moneyLeft)} left` : `${formatCurrency(-m.moneyLeft)} short`);
    otherCards.push(
      <BehavioralInsightRow
        key="best"
        icon={Trophy}
        badgeColor={colors.mintGreen}
        title="Best month"
        headline={monthName(bw.best.monthKey)}
        value={short(bw.best)}
        detail={`${formatCurrency(bw.best.inflow)} in, ${formatCurrency(bw.best.spent)} spent`}
      />,
      <BehavioralInsightRow
        key="worst"
        icon={TrendingDown}
        badgeColor={colors.peachCoral}
        title="Tightest month"
        headline={monthName(bw.worst.monthKey)}
        value={short(bw.worst)}
        detail={
          reason
            ? `${reason.name} ran ${bw.worstReason!.ratio.toFixed(1)}x usual`
            : `${formatCurrency(bw.worst.inflow)} in, ${formatCurrency(bw.worst.spent)} spent`
        }
        onPress={reason ? () => onOpenCategory(reason.id) : undefined}
      />
    );
  }

  if (part === 'heading') {
    return headingCards.length > 0 ? (
      <>
        {title("Where you're heading")}
        <InsightList>{headingCards}</InsightList>
      </>
    ) : null;
  }
  return (
    <>
      {habitCards.length > 0 && (
        <>
          {title("Habits")}
          <InsightList>{habitCards}</InsightList>
        </>
      )}
      {otherCards.length > 0 && (
        <>
          {title("Others & Gullak")}
          <InsightList>{otherCards}</InsightList>
        </>
      )}
    </>
  );
};
