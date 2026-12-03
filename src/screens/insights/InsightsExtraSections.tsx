/**
 * The two tile sections of Insights. "Where you're heading" (INS-007/008/009) sits right under the summary tiles
 * (`part="heading"`, the most actionable ones). "Highlights" (`part="rest"`) is the one section below By Category: the
 * screen's own highlights (`lead`), habits, shared expenses and Gullak (INS-010/011).
 * A section shows only when it has a tile; every tile hides itself when it has nothing true to say.
 */
import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { parseISO } from 'date-fns/parseISO';
import { format } from 'date-fns/format';
import TrendingUp from 'lucide-react-native/icons/trending-up';
import TrendingDown from 'lucide-react-native/icons/trending-down';
import Hourglass from 'lucide-react-native/icons/hourglass';
import Coins from 'lucide-react-native/icons/coins';
import MapPin from 'lucide-react-native/icons/map-pin';
import Users from 'lucide-react-native/icons/users';
import Trophy from 'lucide-react-native/icons/trophy';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import { InsightGrid, InsightGridItem, InsightTile, InsightTileProps, TileRing } from '../../components/InsightTile';
import { PiggyBankCoinIcon } from '../../components/PiggyBankCoinIcon';
import { useTheme } from '../../store/themeStore';
import { CATEGORY_PALETTE, FontFamily, FontSize, LineHeight, Spacing } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import { getCategoryIcon } from '../../lib/iconUtils';
import { DAY_PARTS, DayPart, formatRise } from '../../lib/insights/habits';
import type { Category } from '../../store/categoryStore';
import type { InsightsExtras } from './useInsightsExtras';
import type { Period } from './periodUtils';
import { InsightBreakdownCard } from './InsightBreakdownCard';
import { styles as screenStyles } from './InsightsScreen.styles';

const GULLAK_BADGE = '#ADEBB3'; // AGENTS.md §9.9: every Gullak badge
const PiggyIcon: React.FC<{ size: number; color: string }> = ({ size, color }) => <PiggyBankCoinIcon size={size} color={color} />;

const DAY_PART_LABEL: Record<DayPart, string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night' };
const DAY_PART_HOURS: Record<DayPart, string> = { morning: '5 AM – 12 PM', afternoon: '12 – 5 PM', evening: '5 – 9 PM', night: '9 PM – 5 AM' };

const shortDate = (key: string) => format(parseISO(key), 'd MMM');
const monthName = (key: string) => format(parseISO(key), 'MMMM');
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** 12 days / 3 months / 2 years */
export function formatEta(n: number): string {
  if (n < 60) return days(n);
  if (n < 730) return `${Math.round(n / 30)} months`;
  return `${Math.round(n / 365)} years`;
}

interface Props {
  part: 'heading' | 'rest';
  extras: InsightsExtras;
  /** 'Range' = the custom date range page (INS-012). */
  period: Period | 'Range';
  categories: Category[];
  onOpenCategory: (categoryId: string) => void;
  onOpenLedger: () => void;
  /** The screen's own tiles, first in Highlights. */
  lead?: InsightGridItem[];
}

export const InsightsExtraSections: React.FC<Props> = ({ part, extras, period, categories, onOpenCategory, onOpenLedger, lead = [] }) => {
  const { colors } = useTheme();
  const { heading, habits, others } = extras;
  const cat = (id: string | null) => categories.find((c) => c.id === id);
  const periodWord = period === 'Weekly' ? 'week' : period === 'Monthly' ? 'month' : period === 'Yearly' ? 'year' : 'range';
  const inPeriod = period === 'Range' ? 'in this range' : `this ${periodWord}`;

  const section = (title: string, items: InsightGridItem[]) =>
    items.length > 0 ? (
      <>
        <Text accessibilityRole="header" style={[screenStyles.sectionTitle, { color: colors.textPrimary, fontFamily: FontFamily.heading }]}>
          {title}
        </Text>
        <InsightGrid items={items} />
      </>
    ) : null;
  const tile = (key: string, props: InsightTileProps): InsightGridItem => ({ key, node: <InsightTile {...props} /> });

  // ─── Where you're heading ───────────────────────────────────────────────
  if (part === 'heading') {
    const items: InsightGridItem[] = [];
    const p = heading.projection;
    if (p) {
      const vs = heading.isPureMode ? `last ${periodWord}` : 'your budget';
      const over = p.difference !== null && p.difference > 0;
      let detail = p.difference === null
        // +1: the "Days left" tile counts today (INS-001), the projection does not (INS-007). One count on screen.
        ? `At your pace so far, with ${days(p.daysLeft + 1)} left`
        : over
          ? `${formatCurrency(p.difference!)} over ${vs}${p.dailyCut ? `, cut ${formatCurrency(p.dailyCut)}/day to stay level` : ''}`
          : `${formatCurrency(Math.abs(p.difference!))} under ${vs}`;
      if (p.majorOutflowCount > 0) detail += ', one-offs counted once';
      items.push(tile('projection', {
        value: formatCurrency(Math.round(p.projected)),
        label: `${period === 'Weekly' ? 'Week' : 'Month'} end estimate`,
        icon: over ? TrendingUp : TrendingDown,
        badgeColor: over ? colors.peachCoral : colors.mintGreen,
        pill: p.difference === null ? null : over ? 'Over' : 'On track',
        pillColor: over ? colors.coralText : colors.mintText,
        detail,
      }));
    }
    const r = heading.runway;
    if (r) {
      items.push(tile('runway', {
        value: days(r.runwayDays),
        label: 'Money runway',
        icon: Hourglass,
        badgeColor: CATEGORY_PALETTE[2],
        note: r.runwayDays > 0 ? undefined : 'No spendable money',
        detail: `${formatCurrency(Math.max(0, r.spendable))} at ${formatCurrency(Math.round(r.dailyAvg))}/day, Gullak not counted`,
      }));
    }
    const eta = heading.gullakEta;
    if (eta?.status === 'growing') {
      items.push(tile('eta', {
        value: eta.tooFar ? '3+ years' : formatEta(eta.etaDays),
        label: 'Next Gullak milestone',
        accessory: <TileRing share={heading.gullak / eta.milestone.amount} color={colors.inkGullak} />,
        note: `${eta.milestone.name}, ${formatCurrency(eta.milestone.amount)}`,
        detail: `Saving ${formatCurrency(eta.perDay)}/day`,
      }));
    } else if (eta) {
      const reached = eta.status === 'allReached';
      items.push(tile('eta', {
        value: formatCurrency(heading.gullak),
        label: 'In Gullak',
        icon: PiggyIcon,
        badgeColor: GULLAK_BADGE,
        note: reached ? 'Every Gullak milestone reached' : 'Not growing right now',
        detail: reached ? 'You passed ₹1,00,000. Keep it going!' : 'More went out of Gullak than came in lately',
      }));
    }
    return section("Where you're heading", items);
  }

  // ─── Habits ─────────────────────────────────────────────────────────────
  const items: InsightGridItem[] = [...lead];
  const ns = habits.noSpend;
  if (ns) {
    items.push(tile('nospend', {
      value: `${ns.count} of ${ns.daysCounted}`,
      label: 'No-spend days',
      accessory: <TileRing share={ns.daysCounted > 0 ? ns.count / ns.daysCounted : 0} color={colors.inkDays} />,
      detail: ns.longest && ns.longest.length > 1
        ? `Longest run: ${ns.longest.length} days (${shortDate(ns.longest.start)} – ${shortDate(ns.longest.end)})`
        : ns.count === 0 ? 'Every finished day had some spending' : 'Days you spent nothing at all',
    }));
  }
  const leaks = habits.smallLeaks;
  if (leaks) {
    const top = cat(leaks.topCategoryId);
    items.push(tile('leaks', {
      value: formatCurrency(leaks.total),
      label: 'Small spends',
      icon: Coins,
      badgeColor: CATEGORY_PALETTE[3],
      note: `${leaks.count} under ₹200`,
      detail: `${Math.round(leaks.shareOfSpending * 100)}% of spending, ${top ? `mostly ${top.name}` : 'across categories'}`,
      onPress: top ? () => onOpenCategory(top.id) : undefined,
    }));
  }
  const tod = habits.timeOfDay;
  if (tod) {
    items.push({
      key: 'tod',
      wide: true,
      node: (
        <InsightBreakdownCard
          title="When you spend"
          headline={`${DAY_PART_LABEL[tod.top]}: ${Math.round(tod.topShare * 100)}% of spending`}
          segments={DAY_PARTS.map((d, i) => ({ label: DAY_PART_LABEL[d], hint: DAY_PART_HOURS[d], amount: tod.amounts[d], color: CATEGORY_PALETTE[i] }))}
          footnote={tod.usedEntries < tod.totalEntries ? `Based on ${tod.usedEntries} of ${tod.totalEntries} entries` : undefined}
        />
      ),
    });
  }
  const baseWord = period === 'Weekly' ? '4-week' : '3-month';
  for (const s of habits.categoryShifts) {
    const c = cat(s.categoryId);
    if (!c) continue;
    const up = s.ratio > 1;
    items.push(tile(`shift-${s.categoryId}`, {
      value: formatCurrency(s.current),
      label: up ? 'Higher than usual' : 'Lower than usual',
      icon: c.icon ? getCategoryIcon(c.icon) : ShoppingBag,
      badgeColor: c.color,
      note: c.name,
      pill: up ? formatRise(s.ratio) : `−${Math.round((1 - s.ratio) * 100)}%`,
      pillColor: up ? colors.coralText : colors.mintText,
      detail: `Usually ${formatCurrency(Math.round(s.average))} (${baseWord} average)`,
      onPress: () => onOpenCategory(c.id),
    }));
  }
  if (habits.topPlaces.length > 0) {
    const [first, ...rest] = habits.topPlaces;
    items.push(tile('places', {
      value: formatCurrency(first.total),
      label: 'Top place',
      icon: MapPin,
      badgeColor: CATEGORY_PALETTE[1],
      note: `${first.name}, ${first.count} times`,
      detail: rest.length > 0 ? `Then ${rest.map((pl) => `${pl.name} ${pl.count} times`).join(', ')}` : undefined,
    }));
  }

  // ─── Money with others & Gullak ─────────────────────────────────────────
  const sp = others.split;
  if (sp) {
    // A custom range shows only what happened inside it: "still owed" is an all-time number (INS-012).
    const isRange = period === 'Range';
    const owed = !isRange && sp.stillOwed > 0;
    const allBack = !isRange && !owed && (sp.paidForOthers > 0 || sp.cameBack > 0);
    const stats = [
      { label: 'Paid for others', amount: sp.paidForOthers },
      { label: 'Came back', amount: sp.cameBack },
      { label: 'Refunds', amount: sp.refunds },
    ].filter((x) => x.amount > 0);
    // The number to act on (money still owed) leads; the rest of the period's story follows.
    const first = owed ? { label: `Owed to you${sp.topDebtor ? `, most by ${sp.topDebtor.name}` : ''}`, amount: sp.stillOwed } : stats.shift();
    if (first) {
      const oldest = owed && sp.oldestDebtDays !== null && sp.oldestDebtDays > 0 ? `Oldest ${sp.oldestDebtDays}d` : null;
      const pill = oldest ?? (allBack ? 'All paid back' : null);
      items.push({
        key: 'split',
        wide: true,
        node: (
          <InsightTile
            value={formatCurrency(first.amount)}
            label="Shared expenses"
            icon={Users}
            badgeColor={CATEGORY_PALETTE[4]}
            note={first.label}
            pill={pill}
            pillColor={oldest ? colors.coralText : colors.mintText}
            onPress={onOpenLedger}
            accessibilityLabel={`Shared expenses: ${[first, ...stats].map((x) => `${x.label} ${formatCurrency(x.amount)}`).join('. ')}.${pill ? ` ${pill}.` : ''} Opens the Ledger.`}
          >
            {stats.length > 0 && (
              <View style={[styles.stats, { borderTopColor: colors.borderSubtle }]}>
                {stats.map((x) => (
                  <View key={x.label} style={styles.stat}>
                    <Text style={[styles.statValue, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                      {formatCurrency(x.amount)}
                    </Text>
                    <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{x.label}</Text>
                  </View>
                ))}
              </View>
            )}
          </InsightTile>
        ),
      });
    }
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
    items.push(tile('gullak', {
      value: formatCurrency(gs.total),
      label: 'Gullak inflow',
      icon: PiggyIcon,
      badgeColor: GULLAK_BADGE,
      note: `Saved ${inPeriod}`,
      detail: `All ${gullakParts[0].only}${gs.coveredOverspend > 0 ? `, ${formatCurrency(gs.coveredOverspend)} used for overspending` : ''}`,
    }));
  } else if (gs) {
    items.push({
      key: 'gullak',
      wide: true,
      node: (
        <InsightBreakdownCard
          title="Gullak inflow"
          headline={`${formatCurrency(gs.total)} saved ${inPeriod}`}
          segments={gullakParts}
          extraLine={gs.coveredOverspend > 0 ? { label: 'Used for overspending', amount: gs.coveredOverspend } : null}
        />
      ),
    });
  }
  const bw = others.bestWorst;
  if (bw) {
    const reason = bw.worstReason && cat(bw.worstReason.categoryId);
    const month = (m: typeof bw.best) => ({
      value: formatCurrency(Math.abs(m.moneyLeft)),
      note: `${monthName(m.monthKey)}, ${m.moneyLeft >= 0 ? 'left over' : 'short'}`,
      detail: `${formatCurrency(m.inflow)} in, ${formatCurrency(m.spent)} spent`,
    });
    const worst = month(bw.worst);
    items.push(
      tile('best', { ...month(bw.best), label: 'Best month', icon: Trophy, badgeColor: colors.mintGreen }),
      tile('worst', {
        ...worst,
        label: 'Tightest month',
        icon: TrendingDown,
        badgeColor: colors.peachCoral,
        detail: reason ? `${reason.name} ran ${bw.worstReason!.ratio.toFixed(1)}x usual` : worst.detail,
        onPress: reason ? () => onOpenCategory(reason.id) : undefined,
      })
    );
  }

  return section('Highlights', items);
};

const styles = StyleSheet.create({
  stats: {
    flexDirection: 'row',
    gap: Spacing.element,
    marginTop: Spacing.group,
    paddingTop: Spacing.group,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stat: { flex: 1, minWidth: 0 },
  statValue: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.semibold },
  statLabel: { fontSize: FontSize.caption, lineHeight: LineHeight.caption, fontFamily: FontFamily.medium },
});
