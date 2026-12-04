import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Users from 'lucide-react-native/icons/users';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { EmptyState, EMPTY_STATE_TOP_OFFSET } from '../components/ui/EmptyState';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { RootStackParamList } from '../types';
import { useTheme } from '../store/themeStore';
import { useExpenseStore } from '../store/expenseStore';
import { buildPersonSummaries, type PersonSummary } from '../lib/splitLedger';
import { formatCurrency, round2 } from '../lib/formatters';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { amountTracking, Spacing, BorderRadius, FontSize, FontFamily, LineHeight } from '../config/theme';
import { PersonInitial, TallyBar } from './ledger/LedgerParts';

type Props = NativeStackScreenProps<RootStackParamList, 'Ledger'>;

const personSubtitle = (p: PersonSummary): string => {
  if (p.isSettled) return `${formatCurrency(p.totalShared)} shared, all paid back`;
  if (p.totalPaidBack > 0) return `${formatCurrency(p.totalPaidBack)} paid back of ${formatCurrency(p.totalShared)}`;
  const open = p.splits.filter((s) => !s.isSettled).length;
  return `For ${open} ${open === 1 ? 'expense' : 'expenses'}`;
};

/**
 * Ledger: everyone the user split an expense with and what each still owes (SPL-001, SPL-002). One row per
 * person; their expenses and payments are on LedgerPersonScreen. Everything is derived from the expense rows.
 */
export const LedgerScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const expenses = useExpenseStore((s) => s.expenses);
  const people = useMemo(() => buildPersonSummaries(expenses), [expenses]);

  // Display only: the per-person totals the rows already show, added up for the top card.
  const totalOwed = round2(people.reduce((sum, p) => sum + p.owed, 0));
  const totalShared = round2(people.reduce((sum, p) => sum + p.totalShared, 0));
  const totalBack = round2(people.reduce((sum, p) => sum + p.totalPaidBack, 0));
  const owing = people.filter((p) => !p.isSettled);
  const settled = people.filter((p) => p.isSettled);

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScreenHeader title="Ledger" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, Spacing.block) + Spacing.section }]}
      >
        {people.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Nothing to track yet"
            subtitle="When you split an expense with someone, what they owe you shows up here."
            action={{ label: 'Add an expense to split', onPress: () => navigation.navigate('AddExpense') }}
            style={styles.empty}
          />
        ) : (
          <>
            <View style={[styles.summary, { backgroundColor: colors.mintGreen }]}>
              {owing.length === 0 ? (
                <>
                  <Text style={[styles.summaryTitle, { color: colors.forestGreen }]}>All settled up</Text>
                  <Text style={[styles.summaryText, { color: colors.forestGreen }]}>
                    {formatCurrency(totalShared)} shared, all paid back
                  </Text>
                </>
              ) : (
                <>
                  <Text style={[styles.summaryLabel, { color: colors.forestGreen }]}>You will get back</Text>
                  <Text
                    style={[styles.summaryAmount, { color: colors.forestGreen }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                  >
                    {formatCurrency(totalOwed)}
                  </Text>
                  <Text style={[styles.summaryText, { color: colors.forestGreen }]}>
                    from {owing.length} {owing.length === 1 ? 'person' : 'people'}
                  </Text>
                  {totalBack > 0 ? (
                    <View style={styles.summaryTally}>
                      <TallyBar
                        paid={totalBack}
                        total={totalShared}
                        fillColor={colors.forestGreen}
                        trackColor={colors.forestGreen}
                        trackOpacity={0.14}
                        height={8}
                      />
                      <Text style={[styles.summaryText, { color: colors.forestGreen }]}>
                        {formatCurrency(totalBack)} paid back of {formatCurrency(totalShared)}
                      </Text>
                    </View>
                  ) : null}
                </>
              )}
            </View>

            {[
              { key: 'owing', label: 'Owes you', list: owing },
              { key: 'settled', label: 'Settled', list: settled },
            ].filter((g) => g.list.length > 0).map((group) => (
              <View key={group.key} style={styles.group}>
                <Text style={[styles.groupLabel, { color: colors.textSecondary }]} accessibilityRole="header">
                  {group.label}
                </Text>
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}>
                  {group.list.map((p, i) => (
                    <View key={p.key}>
                      {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} /> : null}
                      <PressableOpacity
                        activeOpacity={PRESS_DIM_OPACITY}
                        onPress={() => navigation.navigate('LedgerPerson', { personKey: p.key })}
                        style={styles.personRow}
                        accessibilityRole="button"
                        accessibilityLabel={`${p.name}, ${p.isSettled ? 'settled' : `owes you ${formatCurrency(p.owed)}`}, ${personSubtitle(p)}`}
                      >
                        <PersonInitial name={p.name} isDark={isDark} size={44} />
                        <View style={styles.personBody}>
                          <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={2}>{p.name}</Text>
                          <Text style={[styles.sub, { color: colors.textSecondary }]}>{personSubtitle(p)}</Text>
                        </View>
                        {p.isSettled ? null : (
                          <Text
                            style={[styles.owed, { color: colors.coralText }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.7}
                          >
                            {formatCurrency(p.owed)}
                          </Text>
                        )}
                        <ChevronRight size={18} color={colors.textMuted} strokeWidth={2.2} />
                      </PressableOpacity>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { paddingHorizontal: Spacing.gutter, gap: Spacing.gutter },
  summary: { borderRadius: BorderRadius.card, padding: Spacing.surface, gap: Spacing.micro },
  summaryLabel: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.semibold },
  summaryAmount: { fontSize: FontSize.display, letterSpacing: amountTracking(FontSize.display), lineHeight: LineHeight.display, fontFamily: FontFamily.bold },
  summaryTitle: { fontSize: FontSize.titleLarge, lineHeight: LineHeight.titleLarge, fontFamily: FontFamily.heading },
  summaryText: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium },
  summaryTally: { marginTop: Spacing.group, gap: Spacing.element },
  group: { gap: Spacing.group },
  groupLabel: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.semibold },
  card: { borderRadius: BorderRadius.card, borderWidth: 1, overflow: 'hidden' },
  // Starts under the name: card padding + 44dp initial + gap.
  divider: { height: StyleSheet.hairlineWidth, marginLeft: Spacing.block + 44 + Spacing.group },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.group, paddingHorizontal: Spacing.block, paddingVertical: Spacing.row },
  personBody: { flex: 1, minWidth: 0, gap: Spacing.nano },
  name: { fontSize: FontSize.body, lineHeight: LineHeight.body, fontFamily: FontFamily.semibold },
  sub: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium },
  owed: { fontSize: FontSize.body, fontFamily: FontFamily.semibold, flexShrink: 1, maxWidth: '45%' },
  empty: { paddingTop: EMPTY_STATE_TOP_OFFSET },
});
