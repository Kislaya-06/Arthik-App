import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  ScrollView,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { StatusBar } from 'expo-status-bar';
import { useExpenseStore } from '../store/expenseStore';
import { useCategoryStore } from '../store/categoryStore';
import { useDailyBudgetStore } from '../store/dailyBudgetStore';
import { useTheme } from '../store/themeStore';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { formatCurrency } from '../lib/formatters';
import { UNCATEGORISED_NAME } from '../lib/insightsCommon';
import { historyRowTimeLabel } from '../lib/historyRows';
import { getDateOwner } from '../lib/budgetPeriods';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import SquarePen from 'lucide-react-native/icons/square-pen';
import Trash2 from 'lucide-react-native/icons/trash';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import Clock from 'lucide-react-native/icons/clock';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCategoryIcon } from '../lib/iconUtils';
import { getPaymentIcon, getPaymentLabel } from '../lib/paymentUtils';
import { isIncomeTransaction, isRecoveryClass } from '../lib/transactionUtils';
import { SplitDetailCard } from '../components/split/SplitDetailCard';
import { deleteBlockReason, grossAmountOf, recoverySlices, buildPeopleLedger, matchIncomingToPeople, refundCandidates } from '../lib/splitLedger';
import { checkExpenseRemoval } from '../lib/removalCheck';
import { MoneyBackSheet } from '../components/split/MoneyBackSheet';
import { GradientIconBadge } from '../components/GradientIconBadge';
import { AmountText } from '../components/ui/AmountText';
import { StatusBadge } from '../components/ui/StatusBadge';
import { AppButton } from '../components/ui/AppButton';
import { WhyLoggedCard } from '../components/autolog/WhyLoggedCard';
import { TransferDetailCard } from '../components/transfer/TransferDetailCard';
import { ExpenseFundingCard } from '../components/ExpenseFundingCard';
import { MoreFromNameCard } from '../components/MoreFromNameCard';
import { moreFromName } from '../lib/moreFromName';
import { calculateExpenseFunding } from '../lib/transactionFunding';
import { Spacing, BorderRadius, FontSize, FontFamily, LineHeight } from '../config/theme';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';

type Props = NativeStackScreenProps<RootStackParamList, 'ExpenseDetail'>;

export const ExpenseDetailScreen: React.FC<Props> = ({ route, navigation }) => {
  const { expenseId } = route.params;
  const expenses = useExpenseStore((s) => s.expenses);
  const deleteExpense = useExpenseStore((s) => s.deleteExpense);
  const categories = useCategoryStore((s) => s.categories);
  const fetchCategories = useCategoryStore((s) => s.fetchCategories);
  const dailyRecords = useDailyBudgetStore((s) => s.dailyRecords);
  const planChanges = useDailyBudgetStore((s) => s.planChanges);
  const dailyBudgetAmount = useDailyBudgetStore((s) => s.dailyBudgetAmount);
  const isBudgetModeEnabled = useDailyBudgetStore((s) => s.isBudgetModeEnabled);
  const isAutoRenew = useDailyBudgetStore((s) => s.isAutoRenew);
  const gullakDeposits = useDailyBudgetStore((s) => s.gullakDeposits);
  const budgetPeriods = useDailyBudgetStore((s) => s.budgetPeriods);
  const allowancePauses = useDailyBudgetStore((s) => s.allowancePauses);
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [showMoneyBack, setShowMoneyBack] = useState(false);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const expense = expenses.find((e) => e.id === expenseId);
  const category = categories.find((c) => c.id === expense?.category_id);

  const fundingInfo = useMemo(() => {
    if (!expense) return null;
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const todayBudget = dailyRecords[todayStr]?.budget ?? dailyBudgetAmount;
    return calculateExpenseFunding({
      expense,
      allExpenses: expenses,
      records: dailyRecords,
      planChanges,
      todayBudget,
      dailyBudgetAmount,
      isBudgetModeEnabled,
      isAutoRenew,
      deposits: gullakDeposits,
      todayStr,
      budgetPeriods,
      skipped: allowancePauses,
    });
  }, [
    expense,
    expenses,
    dailyRecords,
    planChanges,
    dailyBudgetAmount,
    isBudgetModeEnabled,
    isAutoRenew,
    gullakDeposits,
  ]);

  // SPL-005: for an ordinary income, offer "was this money back?" - first choice is a person whose name matches.
  const moneyBackHint = useMemo(() => {
    if (!expense || expense.type !== 'income' || expense.transaction_class === 'self_transfer' || isRecoveryClass(expense)) return null;
    const people = buildPeopleLedger(expenses).filter((p) => p.owed > 0);
    const match = matchIncomingToPeople(people, { amount: grossAmountOf(expense), sender: expense.note })[0];
    const canRefund = refundCandidates(expenses).length > 0;
    if (people.length === 0 && !canRefund) return null;
    return { match: match || null };
  }, [expense, expenses]);

  const more = useMemo(() => (expense ? moreFromName(expense, expenses) : null), [expense, expenses]);

  if (!expense) {
    return (
      <View style={[styles.notFoundContainer, { paddingTop: insets.top, backgroundColor: colors.background }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Text style={[styles.notFoundText, { color: colors.textPrimary, fontFamily: FontFamily.semibold }]}>
          Expense not found
        </Text>
        <PressableOpacity activeOpacity={PRESS_DIM_OPACITY} onPress={() => navigation.goBack()} style={[styles.backButtonFallback, { backgroundColor: colors.mint }]}>
          <Text style={[styles.backButtonText, { color: colors.forestGreen, fontFamily: FontFamily.bold }]}>
            Go Back
          </Text>
        </PressableOpacity>
      </View>
    );
  }

  const handleDelete = () => {
    // SPL-006: an expense that has money back must lose that money-back entry first.
    const blocked = deleteBlockReason(expense.id, expenses);
    if (blocked) {
      Alert.alert("Can't delete yet", blocked);
      return;
    }
    // Rules 12-13, before every kind of delete below (money back included: it puts spending back).
    const money = checkExpenseRemoval(expense.id, expenses);
    if (money.blocked) {
      Alert.alert('Add Income First', money.blocked);
      return;
    }
    // SPL-003: deleting a money-back entry puts the spending (and what the person owes) back as it was.
    if (isRecoveryClass(expense)) {
      const days = recoverySlices(expense, expenses)
        .map((s) => {
          const dateStr = s.expense?.expense_date;
          if (!dateStr) return '';
          try {
            return format(parseISO(dateStr), 'd MMM');
          } catch {
            return dateStr;
          }
        })
        .filter(Boolean);
      Alert.alert(
        'Delete money back',
        `${formatCurrency(expense.amount)} will go back to being spent${days.length ? ` on ${Array.from(new Set(days)).join(', ')}` : ''}, and what was settled will be owed again.${money.warning}\n\nDo you want to continue?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              await deleteExpense(expense.id);
              useDailyBudgetStore.getState().syncWithExpenses(useExpenseStore.getState().expenses);
              navigation.pop(1);
            },
          },
        ]
      );
      return;
    }
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const cleanDate = expense.expense_date?.split('T')[0]?.trim() || '';
    const isPastDate = cleanDate !== '' && cleanDate < todayStr;

    if (isPastDate && !isIncome) {
      const planChanges = useDailyBudgetStore.getState().planChanges;
      const isBudgetModeEnabled = useDailyBudgetStore.getState().isBudgetModeEnabled;
      const dateOwner = isBudgetModeEnabled ? getDateOwner(planChanges, cleanDate) : 'paused';

      const restoreMessage =
        dateOwner === 'daily'
          ? `Delete this past expense? ${formatCurrency(expense.amount)} will return to that day's budget and Gullak.`
          : `Delete this past expense? ${formatCurrency(expense.amount)} will return to your spending balance.`;

      Alert.alert(
        'Delete Past Expense',
        restoreMessage,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              await deleteExpense(expense.id);
              useDailyBudgetStore.getState().syncWithExpenses(useExpenseStore.getState().expenses);
              navigation.pop(1);
            },
          },
        ]
      );
      return;
    }

    if (isIncome) {
      const title = isPastDate ? 'Delete Past Income' : 'Delete Income';
      const message =
        money.warning
          ? `Delete this income?${money.warning}`
          : isPastDate
          ? `Delete this past income? Your available income balance will decrease by ${formatCurrency(expense.amount)}.`
          : `Delete this income transaction?`;

      Alert.alert(title, message, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteExpense(expense.id);
            useDailyBudgetStore.getState().syncWithExpenses(useExpenseStore.getState().expenses);
            navigation.pop(1);
          },
        },
      ]);
      return;
    }

    Alert.alert(
      'Delete Expense',
      `Delete this ${formatCurrency(expense.amount)} expense?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteExpense(expense.id);
            useDailyBudgetStore.getState().syncWithExpenses(useExpenseStore.getState().expenses);
            navigation.pop(1);
          },
        },
      ]
    );
  };

  const handleEdit = () => {
    navigation.navigate('EditExpense', { expenseId: expense.id });
  };

  const isIncome = isIncomeTransaction(expense);
  const CategoryIcon = getCategoryIcon(category?.icon || (isIncome ? 'Wallet' : ''));
  const PaymentIcon = getPaymentIcon(expense.payment_mode);
  const paymentLabel = getPaymentLabel(expense.payment_mode);

  const formattedDate = expense.expense_date
    ? format(parseISO(expense.expense_date), 'd MMM yyyy')
    : '';
  const categoryColor = category?.color || (isIncome ? '#ADEBB3' : '#FF857A');
  const categoryName = category?.name || (isRecoveryClass(expense) ? 'Money back' : isIncome ? 'Money Added' : UNCATEGORISED_NAME);
  // The name people know the entry by, the same one History shows: the note, or the category without a note.
  const note = expense.note?.trim();
  const timeLabel = historyRowTimeLabel(expense.expense_date, expense.created_at);
  const facts = [
    { label: 'Date', value: formattedDate, icon: CalendarDays },
    ...(timeLabel ? [{ label: 'Time', value: timeLabel, icon: Clock }] : []),
    { label: isIncome ? 'Added via' : 'Paid via', value: paymentLabel, icon: PaymentIcon },
  ];
  // In Budget Mode the funding card says where an expense was paid from, so the row is only for the other cases.
  const showSource = !!fundingInfo && !isRecoveryClass(expense) && !(isBudgetModeEnabled && !fundingInfo.isIncome && !fundingInfo.isTransfer);

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.container}>

        {/* Header Row */}
        {/* Edit / Delete live once, at the bottom (thumb reach), not again as header icons. */}
        <ScreenHeader
          inset={false}
          title={isIncome ? 'Transaction Detail' : 'Expense Detail'}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, Spacing.block) + Spacing.section },
          ]}
        >

          {/* What it was, then how much */}
          <View style={styles.badgeContainer}>
            <GradientIconBadge size={56} color={categoryColor} isDark={isDark}>
              {({ iconColor }) => <CategoryIcon size={26} color={iconColor} strokeWidth={2.2} />}
            </GradientIconBadge>
            <Text style={[styles.name, { color: colors.textPrimary }]}>{note || categoryName}</Text>
            <Text style={[styles.underName, { color: colors.textSecondary }]}>{note ? categoryName : 'No note added'}</Text>
          </View>

          {/* Amount Display */}
          <View style={styles.amountContainer}>
            <AmountText
              role="hero"
              value={grossAmountOf(expense)}
              color={colors.textPrimary}
              showDecimals={grossAmountOf(expense) % 1 !== 0}
            />
          </View>

          {/* Type Badge: a plain expense needs none (it is the default); transfers, money back and income do */}
          {(expense.transaction_class === 'self_transfer' || isRecoveryClass(expense) || isIncome) && (
          <View style={styles.typeBadgeContainer}>
            <StatusBadge
              style={styles.typeBadgeCentered}
              variant={expense.transaction_class === 'self_transfer' || isRecoveryClass(expense) ? 'neutral' : isIncome ? 'success' : 'danger'}
              label={
                expense.transaction_class === 'self_transfer' ? 'Transfer'
                : isRecoveryClass(expense) ? 'Money back'
                : 'Income'
              }
            />
          </View>
          )}

          {/* Details Card */}
          <View style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderWidth: isDark ? 1 : 0,
              borderColor: colors.borderSubtle,
            }
          ]}>
            <View style={styles.facts}>
              {facts.map(({ label, value, icon: Icon }, i) => (
                <React.Fragment key={label}>
                  {i > 0 && <View style={[styles.factDivider, { backgroundColor: colors.borderSubtle }]} />}
                  <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.fact}>
                    <Icon size={18} color={colors.textSecondary} />
                    <Text style={[styles.factValue, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                      {value}
                    </Text>
                    <Text style={[styles.factLabel, { color: colors.textSecondary }]}>{label}</Text>
                  </View>
                </React.Fragment>
              ))}
            </View>

            {showSource && fundingInfo && (
              <View style={[styles.cardRow, { borderTopColor: colors.borderSubtle }]}>
                <Text style={[styles.cardLabel, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}>
                  {isIncome ? 'Destination' : 'Deducted from'}
                </Text>
                <Text
                  style={[
                    styles.cardValue,
                    {
                      flex: 1,
                      color: fundingInfo.coveredByGullak > 0
                        ? colors.coral
                        : fundingInfo.coveredByIncome > 0
                        ? (isDark ? colors.mintGreen : colors.mintGreenDark)
                        : colors.textPrimary,
                      fontFamily: FontFamily.semibold,
                    },
                  ]}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {fundingInfo.summaryLabel}
                </Text>
              </View>
            )}
          </View>

          {/* Funding Breakdown Card */}
          {fundingInfo && isBudgetModeEnabled && !isRecoveryClass(expense) && <ExpenseFundingCard funding={fundingInfo} />}

          {/* Self-transfer details (renders nothing for normal transactions) */}
          <TransferDetailCard expense={expense} />

          {/* Split expense / money back (SPL-001..SPL-006); renders nothing for ordinary transactions */}
          <SplitDetailCard
            expense={expense}
            allExpenses={expenses}
            onOpen={(id) => navigation.push('ExpenseDetail', { expenseId: id })}
          />

          {/* Income that may really be money coming back (SPL-005) */}
          {moneyBackHint ? (
            <View style={[styles.hintCard, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.cardValue, { color: colors.textPrimary, fontFamily: FontFamily.semibold, textAlign: 'left' }]}>
                {moneyBackHint.match
                  ? `${moneyBackHint.match.person.name} owes you ${formatCurrency(moneyBackHint.match.person.owed)}. Is this their payment?`
                  : 'Was this money coming back?'}
              </Text>
              <Text style={[styles.cardLabel, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}>
                A friend paying you back or a refund is not new income.
              </Text>
              <AppButton
                label={moneyBackHint.match ? 'Yes, settle it' : 'Mark as money back'}
                onPress={() => setShowMoneyBack(true)}
                variant="secondary"
                size="standard"
                style={{ marginTop: Spacing.group }}
              />
            </View>
          ) : null}

          {/* Automatic Logging: source + "Why was this logged?" (renders nothing for manual entries) */}
          <WhyLoggedCard
            expenseId={expense.id}
            onEditAmount={() => navigation.navigate('EditExpense', { expenseId: expense.id })}
            onDeleted={() => navigation.goBack()}
          />

          {/* Bottom Actions */}
          <View style={styles.actionsContainer}>
            {isRecoveryClass(expense) ? (
              <Text style={[styles.cardLabel, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}>
                To change this, delete it and add it again.
              </Text>
            ) : (
              <AppButton
                label={isIncome ? 'Edit Transaction' : 'Edit Expense'}
                onPress={handleEdit}
                variant="primary"
                size="cta"
                icon={<SquarePen size={18} color={colors.forestGreen} />}
                accessibilityLabel="Edit transaction"
              />
            )}
            {/* Split an expense that is already logged (for example by Automatic Logging) */}
            {expense.type !== 'income' && !isRecoveryClass(expense) && expense.transaction_class !== 'self_transfer' && !expense.split_person ? (
              <AppButton
                label="Split this expense"
                onPress={() => navigation.navigate('EditExpense', { expenseId: expense.id, splitOn: true })}
                variant="outline"
                size="cta"
              />
            ) : null}
            {/* Destructive, so quieter than the main action; the confirm dialog guards it. */}
            <AppButton
              label={isRecoveryClass(expense) ? 'Delete Money Back' : isIncome ? 'Delete Transaction' : 'Delete Expense'}
              onPress={handleDelete}
              variant="ghost"
              size="cta"
              icon={<Trash2 size={18} color={colors.coralText} />}
              textStyle={{ color: colors.coralText }}
              accessibilityLabel="Delete transaction"
            />
          </View>

          {more && note ? (
            <MoreFromNameCard
              name={note}
              more={more}
              categories={categories}
              onOpen={(id) => navigation.push('ExpenseDetail', { expenseId: id })}
            />
          ) : null}

        </ScrollView>
      </View>

      <MoneyBackSheet
        visible={showMoneyBack}
        incomeId={showMoneyBack ? expense.id : null}
        suggestedPerson={moneyBackHint?.match?.person.name}
        onClose={() => setShowMoneyBack(false)}
        onDone={() => {
          setShowMoneyBack(false);
          useDailyBudgetStore.getState().syncWithExpenses(useExpenseStore.getState().expenses);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  hintCard: {
    borderRadius: BorderRadius.card,
    padding: Spacing.surface,
    marginTop: Spacing.block,
    borderWidth: 1,
    gap: Spacing.micro,
  },
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: Spacing.gutter,
  },
  notFoundContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFoundText: {
    fontSize: 18,
    marginBottom: Spacing.block,
  },
  backButtonFallback: {
    paddingVertical: Spacing.group,
    paddingHorizontal: Spacing.gutter,
    borderRadius: BorderRadius.card,
  },
  backButtonText: {
    fontSize: FontSize.body,
  },
  scrollContent: {
  },
  badgeContainer: {
    alignItems: 'center',
    marginTop: Spacing.block,
  },
  name: {
    marginTop: Spacing.group,
    fontSize: FontSize.titleMedium,
    lineHeight: LineHeight.titleMedium,
    fontFamily: FontFamily.heading,
    textAlign: 'center',
  },
  underName: {
    marginTop: Spacing.nano,
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
    textAlign: 'center',
  },
  amountContainer: {
    alignItems: 'center',
    marginTop: Spacing.element,
  },
  typeBadgeContainer: {
    alignItems: 'center',
    marginTop: Spacing.element,
  },
  // StatusBadge sits at flex-start by default; centred here under the centred amount.
  typeBadgeCentered: { alignSelf: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.card,
    marginTop: Spacing.gutter,
    paddingHorizontal: Spacing.group,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  facts: { flexDirection: 'row', paddingVertical: Spacing.block },
  fact: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: Spacing.micro },
  factDivider: { width: StyleSheet.hairlineWidth, marginVertical: Spacing.micro },
  factValue: { marginTop: Spacing.element, fontSize: FontSize.bodySmall, fontFamily: FontFamily.semibold },
  factLabel: { marginTop: Spacing.nano, fontSize: FontSize.caption, fontFamily: FontFamily.medium },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.block,
    paddingHorizontal: Spacing.element,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cardLabel: {
    fontSize: FontSize.bodySmall,
    color: '#8A8FA3',
    flexShrink: 0,
    marginRight: Spacing.element,
  },
  cardValue: {
    fontSize: FontSize.bodySmall,
    color: '#1A2B4C',
    textAlign: 'right',
  },
  actionsContainer: {
    marginTop: Spacing.gutter,
    gap: Spacing.group,
  },
});
