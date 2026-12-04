import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { format } from 'date-fns/format';
import { isValid } from 'date-fns/isValid';
import { parseISO } from 'date-fns/parseISO';
import Check from 'lucide-react-native/icons/check';
import IndianRupee from 'lucide-react-native/icons/indian-rupee';
import Users from 'lucide-react-native/icons/users';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { EmptyState, EMPTY_STATE_TOP_OFFSET } from '../components/ui/EmptyState';
import { AppButton } from '../components/ui/AppButton';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { GradientIconBadge } from '../components/GradientIconBadge';
import { SettleExpenseSheet, type SettleExpenseTarget } from '../components/split/SettleExpenseSheet';
import { RootStackParamList } from '../types';
import { useTheme } from '../store/themeStore';
import { useExpenseStore } from '../store/expenseStore';
import { useCategoryStore } from '../store/categoryStore';
import { buildPersonSummaries } from '../lib/splitLedger';
import { buildLedgerTimeline, type LedgerTimelineItem } from '../lib/ledgerTimeline';
import { getCategoryIcon } from '../lib/iconUtils';
import { formatCurrency } from '../lib/formatters';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { amountTracking, Spacing, BorderRadius, FontSize, FontFamily, LineHeight } from '../config/theme';
import { PersonInitial } from './ledger/LedgerParts';

type Props = NativeStackScreenProps<RootStackParamList, 'LedgerPerson'>;

const day = (iso: string): string => {
  const d = parseISO(iso);
  return isValid(d) ? format(d, 'd MMM') : iso;
};

/**
 * One person of the Ledger: what they still owe, then every shared expense and every payment back in one
 * list, newest first (SPL-002). A circle is the person paying; a square is an expense.
 */
export const LedgerPersonScreen: React.FC<Props> = ({ navigation, route }) => {
  const { personKey } = route.params;
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const expenses = useExpenseStore((s) => s.expenses);
  const categories = useCategoryStore((s) => s.categories);

  const person = useMemo(() => buildPersonSummaries(expenses).find((p) => p.key === personKey), [expenses, personKey]);
  const rowById = useMemo(() => new Map(expenses.map((e) => [e.id, e])), [expenses]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const today = format(new Date(), 'yyyy-MM-dd');
  const months = useMemo(
    () => (person ? buildLedgerTimeline(person, (id) => rowById.get(id)?.created_at, today) : []),
    [person, rowById, today]
  );

  const openCount = person?.splits.filter((s) => !s.isSettled).length ?? 0;

  const [settleTarget, setSettleTarget] = useState<{ expense: SettleExpenseTarget | null; amount: number } | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = setTimeout(() => setFeedbackMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [feedbackMessage]);

  const renderItem = (item: LedgerTimelineItem, name: string) => {
    if (item.kind === 'payment') {
      const amount = formatCurrency(item.payment.amount);
      return (
        <PressableOpacity
          activeOpacity={PRESS_DIM_OPACITY}
          onPress={() => navigation.navigate('ExpenseDetail', { expenseId: item.id })}
          style={styles.row}
          accessibilityRole="button"
          accessibilityLabel={`${name} paid you back ${amount} on ${day(item.date)}`}
        >
          <PersonInitial name={name} isDark={isDark} size={44} />
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, { color: colors.textPrimary }]} numberOfLines={2}>Paid you back</Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>{day(item.date)}</Text>
          </View>
          <View style={styles.rowRight}>
            <Text style={[styles.rowAmount, { color: colors.mintText }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              +{amount}
            </Text>
          </View>
        </PressableOpacity>
      );
    }

    const { split } = item;
    const category = categoryById.get(rowById.get(item.id)?.category_id ?? '');
    const Icon = (category && getCategoryIcon(category.icon)) || IndianRupee;
    const title = split.note.trim() || category?.name || 'Expense';
    const status = split.isSettled ? 'Settled' : split.settled > 0 ? `${formatCurrency(split.outstanding)} left` : 'Not paid yet';
    return (
      <PressableOpacity
        activeOpacity={PRESS_DIM_OPACITY}
        onPress={() => {
          if (split.isSettled) {
            navigation.navigate('ExpenseDetail', { expenseId: item.id });
          } else {
            setSettleTarget({
              expense: { expenseId: item.id, note: title, outstanding: split.outstanding, date: split.date },
              amount: split.outstanding,
            });
          }
        }}
        style={styles.row}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${day(item.date)}, their share ${formatCurrency(split.theirShare)}, ${status}${split.isSettled ? '' : '. Tap to mark as paid.'}`}
      >
        <GradientIconBadge size={44} color={category?.color ?? '#FFD3AC'} isDark={isDark}>
          {({ iconColor }) => <Icon size={20} color={iconColor} strokeWidth={2.2} />}
        </GradientIconBadge>
        <View style={styles.rowBody}>
          <Text style={[styles.rowTitle, { color: colors.textPrimary }]} numberOfLines={2}>{title}</Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={2}>Their share, {day(item.date)}</Text>
        </View>
        <View style={styles.rowRight}>
          <Text style={[styles.rowAmount, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {formatCurrency(split.theirShare)}
          </Text>
          <Text
            style={[styles.sub, styles.status, { color: split.isSettled ? colors.textSecondary : colors.coralText }]}
            numberOfLines={2}
          >
            {status}
          </Text>
        </View>
      </PressableOpacity>
    );
  };

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScreenHeader title={person?.name ?? 'Ledger'} />

      {feedbackMessage ? (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.feedbackBanner,
            {
              backgroundColor: isDark ? 'rgba(184, 224, 200, 0.18)' : colors.mintGreen,
              borderColor: isDark ? 'rgba(184, 224, 200, 0.35)' : colors.mintGreenDark,
            },
          ]}
        >
          <Check size={16} color={isDark ? colors.mintGreen : colors.forestGreen} strokeWidth={2.5} />
          <Text numberOfLines={2} style={[styles.feedbackText, { color: isDark ? colors.mintGreen : colors.forestGreen }]}>
            {feedbackMessage}
          </Text>
        </View>
      ) : null}

      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: person && !person.isSettled ? Spacing.gutter : Math.max(insets.bottom, Spacing.block) + Spacing.section },
        ]}
      >
        {!person ? (
          <EmptyState
            icon={Users}
            title="Nothing shared now"
            subtitle="The expenses you split with this person were changed or deleted."
            style={styles.empty}
          />
        ) : (
          <>
            <View style={styles.head}>
              <PersonInitial name={person.name} isDark={isDark} size={64} />
              {person.isSettled ? (
                <View style={styles.headText}>
                  <Text style={[styles.headTitle, { color: colors.textPrimary }]}>All settled up</Text>
                  <Text style={[styles.headSub, { color: colors.textSecondary }]}>
                    {formatCurrency(person.totalShared)} shared, all paid back
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.headText}>
                    <Text style={[styles.headSub, { color: colors.textSecondary }]}>Owes you</Text>
                    <Text
                      style={[styles.headAmount, { color: colors.coralText }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                    >
                      {formatCurrency(person.owed)}
                    </Text>
                  </View>
                  {person.totalPaidBack > 0 ? (
                    <Text style={[styles.headSub, { color: colors.textSecondary }]}>
                      {formatCurrency(person.totalPaidBack)} paid back of {formatCurrency(person.totalShared)}
                    </Text>
                  ) : null}
                </>
              )}
            </View>

            {months.map((month) => (
              <View key={month.key} style={styles.group}>
                <Text style={[styles.groupLabel, { color: colors.textSecondary }]} accessibilityRole="header">{month.label}</Text>
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}>
                  {month.items.map((item, i) => (
                    <View key={item.id}>
                      {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} /> : null}
                      {renderItem(item, person.name)}
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {person && !person.isSettled ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.block) }]}>
          <AppButton
            label={`${openCount === 1 ? 'Settle' : 'Settle all'} ${formatCurrency(person.owed)}`}
            size="cta"
            onPress={() => setSettleTarget({ expense: null, amount: person.owed })}
            accessibilityLabel={`Settle ${formatCurrency(person.owed)} for ${person.name}`}
          />
        </View>
      ) : null}

      {person && settleTarget ? (
        <SettleExpenseSheet
          visible
          onClose={() => setSettleTarget(null)}
          personName={person.name}
          targetExpense={settleTarget.expense}
          totalOwed={settleTarget.amount}
          onSettled={setFeedbackMessage}
          onViewExpense={(expenseId) => navigation.navigate('ExpenseDetail', { expenseId })}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scroll: { flex: 1 },
  feedbackBanner: {
    marginHorizontal: Spacing.gutter,
    marginBottom: Spacing.element,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.element,
    paddingHorizontal: Spacing.block,
    paddingVertical: Spacing.element,
    borderRadius: BorderRadius.input,
    borderWidth: 1,
  },
  feedbackText: { flex: 1, fontSize: FontSize.bodySmall, fontFamily: FontFamily.semibold },
  content: { paddingHorizontal: Spacing.gutter, gap: Spacing.gutter },
  head: { alignItems: 'center', gap: Spacing.group, paddingTop: Spacing.element },
  headText: { alignItems: 'center', gap: Spacing.micro, alignSelf: 'stretch' },
  headTitle: { fontSize: FontSize.titleMedium, lineHeight: LineHeight.titleMedium, fontFamily: FontFamily.heading, textAlign: 'center' },
  headAmount: { fontSize: FontSize.display, letterSpacing: amountTracking(FontSize.display), lineHeight: LineHeight.display, fontFamily: FontFamily.bold },
  headSub: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium, textAlign: 'center' },
  group: { gap: Spacing.group },
  groupLabel: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.semibold },
  card: { borderRadius: BorderRadius.card, borderWidth: 1, overflow: 'hidden' },
  // Starts under the title: card padding + 44dp badge + gap.
  divider: { height: StyleSheet.hairlineWidth, marginLeft: Spacing.block + 44 + Spacing.group },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.group, paddingHorizontal: Spacing.block, paddingVertical: Spacing.row },
  rowBody: { flex: 1, minWidth: 0, gap: Spacing.nano },
  rowTitle: { fontSize: FontSize.body, lineHeight: LineHeight.body, fontFamily: FontFamily.semibold },
  rowRight: { alignItems: 'flex-end', gap: Spacing.nano, flexShrink: 1, maxWidth: '45%' },
  rowAmount: { fontSize: FontSize.body, lineHeight: LineHeight.body, fontFamily: FontFamily.semibold },
  sub: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium },
  status: { textAlign: 'right' },
  footer: { paddingHorizontal: Spacing.gutter, paddingTop: Spacing.group },
  empty: { paddingTop: EMPTY_STATE_TOP_OFFSET },
});
