import { fewDaysLeftNotice } from '../lib/absence';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { PressableOpacity } from './ui/PressableOpacity';
import Clock from 'lucide-react-native/icons/clock';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { addDays } from 'date-fns/addDays';
import { eachDayOfInterval } from 'date-fns/eachDayOfInterval';

import { useDailyBudgetStore } from '../store/dailyBudgetStore';
import { useExpenseStore } from '../store/expenseStore';
import {
  formatAmountWithCommas,
  cleanAmountString,
  formatCurrency,
  round2,
} from '../lib/formatters';
import { applyKeypadPress } from '../lib/amountKeypad';
import {
  formatEffectiveFrom,
} from '../lib/budgetModeUtils';
import { buildBudgetPools, computeEffectiveFrom, getPeriodBounds, isFirstDayFirstEnable, nextSwitchAfter, poolKeyFor } from '../lib/budgetPeriods';
import { useAuthStore } from '../store/authStore';
import { getUserCreatedAtLocalDate } from '../store/dailyBudget/metrics';
import { computeSpentByDate } from '../lib/budgetCalculations';
import { BudgetCadence } from '../types';
import { isCountedExpense } from '../lib/transactionUtils';
import { MoneyExplainerTopic } from '../lib/moneyExplainerContent';
import { MoneyHelpBadge, MoneyExplainerModal } from './MoneyExplainerModal';
import { plannedLines } from '../lib/cadenceSwitch';
import { CadenceSwitchModal } from './CadenceSwitchModal';
import { amountTracking, Spacing, BorderRadius, FontSize, FontFamily, ControlHeight, LineHeight, ScreenHue } from '../config/theme';
import { useTheme } from '../store/themeStore';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { AppButton } from './ui/AppButton';
import { GradientIconBadge } from './GradientIconBadge';
import { PiggyBankCoinIcon } from './PiggyBankCoinIcon';
import { SegmentedControl } from './ui/SegmentedControl';
import { useStoreWhileVisible } from '../hooks/useStoreWhileVisible';
import { saveSuccessHaptic } from '../lib/saveFeedback';
import { KeypadGrid } from './ui/KeypadGrid';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';

export interface BudgetEditModalProps {
  visible: boolean;
  mode?: 'recurring';
  initialAmount?: number;
  initialCadence?: BudgetCadence;
  onClose: () => void;
}

const CADENCE_OPTIONS: Array<{ key: BudgetCadence; label: string }> = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
];

export const BudgetEditModal: React.FC<BudgetEditModalProps> = ({
  visible,
  initialAmount = 0,
  initialCadence,
  onClose,
}) => {
  const { colors, isDark } = useTheme();

  // Store state
  const isBudgetModeEnabled = useDailyBudgetStore((s) => s.isBudgetModeEnabled);
  const budgetCadence = useDailyBudgetStore((s) => s.budgetCadence);
  const dailyBudgetAmount = useDailyBudgetStore((s) => s.dailyBudgetAmount);
  const weeklyBudgetAmount = useDailyBudgetStore((s) => s.weeklyBudgetAmount);
  const monthlyBudgetAmount = useDailyBudgetStore((s) => s.monthlyBudgetAmount);
  // Full-history inputs: only followed while the sheet is open (Savings keeps it mounted while closed).
  const dailyRecords = useStoreWhileVisible(useDailyBudgetStore, (s) => s.dailyRecords, visible);
  const planChanges = useStoreWhileVisible(useDailyBudgetStore, (s) => s.planChanges, visible);
  const getPendingPlanChange = useDailyBudgetStore((s) => s.getPendingPlanChange);

  // Store actions
  const setDailyBudget = useDailyBudgetStore((s) => s.setDailyBudget);
  const scheduleNextDailyBudget = useDailyBudgetStore((s) => s.scheduleNextDailyBudget);
  const setWeeklyBudget = useDailyBudgetStore((s) => s.setWeeklyBudget);
  const setMonthlyBudget = useDailyBudgetStore((s) => s.setMonthlyBudget);
  const setBudgetCadence = useDailyBudgetStore((s) => s.setBudgetCadence);
  const setBudgetModeEnabled = useDailyBudgetStore((s) => s.setBudgetModeEnabled);
  const userCreatedAt = useAuthStore((s) => s.user?.created_at);
  const cancelPendingPlanChange = useDailyBudgetStore((s) => s.cancelPendingPlanChange);

  // Local form state
  const [selectedCadence, setSelectedCadence] = useState<BudgetCadence>(
    initialCadence || budgetCadence || 'daily'
  );
  const [amountStr, setAmountStr] = useState('');
  const [showMoneyExplainer, setShowMoneyExplainer] = useState(false);
  const [showCadenceSwitchModal, setShowCadenceSwitchModal] = useState(false);

  const expenses = useStoreWhileVisible(useExpenseStore, (s) => s.expenses, visible);

  const pendingChange = useMemo(() => getPendingPlanChange(), [getPendingPlanChange, planChanges]);



  // Sync state on modal open
  useEffect(() => {
    if (visible) {
      const activeCadence = initialCadence || budgetCadence || 'daily';
      setSelectedCadence(activeCadence);

      const defaultAmount =
        initialAmount > 0
          ? initialAmount
          : activeCadence === 'weekly'
          ? weeklyBudgetAmount
          : activeCadence === 'monthly'
          ? monthlyBudgetAmount
          : dailyBudgetAmount;

      setAmountStr(defaultAmount > 0 ? String(defaultAmount) : '');
    }
  }, [
    visible,
    initialAmount,
    initialCadence,
    budgetCadence,
    dailyBudgetAmount,
    weeklyBudgetAmount,
    monthlyBudgetAmount,
  ]);

  // When cadence segment changes, prefill that cadence's existing configured budget
  const handleSelectCadence = useCallback(
    (newCadence: BudgetCadence) => {
      setSelectedCadence(newCadence);
      const existingForCadence =
        newCadence === 'weekly'
          ? weeklyBudgetAmount
          : newCadence === 'monthly'
          ? monthlyBudgetAmount
          : dailyBudgetAmount;
      if (existingForCadence > 0) {
        setAmountStr(String(existingForCadence));
      }
    },
    [dailyBudgetAmount, weeklyBudgetAmount, monthlyBudgetAmount]
  );

  const handleKeyPress = useCallback((val: string) => {
    setAmountStr((prev) =>
      applyKeypadPress(prev, val, { maxIntegerDigits: 8, maxDecimals: 2 })
    );
  }, []);

  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), [visible]);

  // What can really be carried into a new cadence: the money left in the running budget (weekly / monthly), or
  // carried money that is still unused. A daily day has nothing to carry (today's unused money goes to Gullak).
  const getCarryableAmount = useDailyBudgetStore((s) => s.getCarryableAmount);
  const carryableAmount = useMemo(
    () => (typeof getCarryableAmount === 'function' ? getCarryableAmount() : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [getCarryableAmount, expenses, planChanges, dailyRecords, budgetCadence, visible]
  );

  // Spent calculations for current period (zero-spend allows immediate budget modification)
  const spentByDate = useMemo(() => computeSpentByDate(expenses), [expenses]);

  const todaySpent = useMemo(() => {
    const rec = dailyRecords[todayStr];
    if (rec && typeof rec.spent === 'number') return rec.spent;
    return spentByDate[todayStr] || 0;
  }, [dailyRecords, todayStr, spentByDate]);

  const currentWeekSpent = useMemo(() => {
    const bounds = getPeriodBounds('weekly', todayStr);
    const days = eachDayOfInterval({
      start: parseISO(bounds.start),
      end: parseISO(todayStr),
    });
    let sum = 0;
    for (const d of days) {
      const dStr = format(d, 'yyyy-MM-dd');
      sum += spentByDate[dStr] || 0;
    }
    return round2(sum);
  }, [spentByDate, todayStr]);

  const currentMonthSpent = useMemo(() => {
    const bounds = getPeriodBounds('monthly', todayStr);
    const days = eachDayOfInterval({
      start: parseISO(bounds.start),
      end: parseISO(todayStr),
    });
    let sum = 0;
    for (const d of days) {
      const dStr = format(d, 'yyyy-MM-dd');
      sum += spentByDate[dStr] || 0;
    }
    return round2(sum);
  }, [spentByDate, todayStr]);

  // Compute effective date
  const totalExpenseCount = useMemo(() => expenses.filter((e) => isCountedExpense(e)).length, [expenses]);
  const userCreatedAtStr = getUserCreatedAtLocalDate(userCreatedAt);
  const isFirstEnable = !isBudgetModeEnabled && isFirstDayFirstEnable(planChanges, todayStr, userCreatedAtStr, totalExpenseCount);
  const effectiveFromStr = useMemo(() => {
    if (!isBudgetModeEnabled) {
      return computeEffectiveFrom('enable', todayStr, { changes: planChanges, userCreatedAtStr, totalExpenseCount });
    }
    if (selectedCadence !== budgetCadence) {
      return computeEffectiveFrom('cadence_switch', todayStr, { currentOwner: budgetCadence });
    }
    if (selectedCadence === 'daily') {
      return todaySpent === 0
        ? todayStr
        : format(addDays(parseISO(todayStr), 1), 'yyyy-MM-dd');
    }
    if (selectedCadence === 'weekly') {
      return currentWeekSpent === 0
        ? todayStr
        : computeEffectiveFrom('weekly_amount', todayStr);
    }
    return currentMonthSpent === 0
      ? todayStr
      : computeEffectiveFrom('monthly_amount', todayStr);
  }, [
    isBudgetModeEnabled,
    planChanges,
    userCreatedAtStr,
    totalExpenseCount,
    selectedCadence,
    budgetCadence,
    todayStr,
    todaySpent,
    currentWeekSpent,
    currentMonthSpent,
  ]);

  const effectiveFromLabel = useMemo(() => {
    return formatEffectiveFrom(effectiveFromStr, todayStr, selectedCadence, isFirstEnable);
  }, [effectiveFromStr, todayStr, selectedCadence, isFirstEnable]);

  const evaluatedAmount = useMemo(() => {
    const clean = cleanAmountString(amountStr);
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : parsed;
  }, [amountStr]);

  // This week / month already had a budget of the chosen kind: it gets no second one (BPR-002).
  const periodUsed = useMemo(() => {
    if (selectedCadence === 'daily' || selectedCadence === budgetCadence) return false;
    const tomorrow = format(addDays(parseISO(todayStr), 1), 'yyyy-MM-dd');
    return !!buildBudgetPools(planChanges, todayStr)[poolKeyFor(selectedCadence, tomorrow)];
  }, [selectedCadence, budgetCadence, planChanges, todayStr]);

  const explainerTopic: MoneyExplainerTopic = useMemo(() => {
    if (selectedCadence !== budgetCadence && isBudgetModeEnabled) {
      return 'cadence_switch';
    }
    return 'rollover_savings';
  }, [selectedCadence, budgetCadence, isBudgetModeEnabled]);

  const isSwitch = isBudgetModeEnabled && selectedCadence !== budgetCadence;

  const handleSave = useCallback(() => {
    if (evaluatedAmount <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a budget amount greater than ₹0.');
      return;
    }
    if (evaluatedAmount > 100_000_000) {
      Alert.alert('Amount too high', 'Budget amount cannot exceed ₹10,00,00,000.');
      return;
    }

    if (!isBudgetModeEnabled) {
      // First enable: applies today; Re-enabling existing user schedules tomorrow (PUR-003)
      const turnOn = () => {
      if (selectedCadence === 'daily') {
        setDailyBudget(evaluatedAmount);
      } else if (selectedCadence === 'weekly') {
        setWeeklyBudget(evaluatedAmount);
      } else {
        setMonthlyBudget(evaluatedAmount);
      }
      setBudgetCadence(selectedCadence);
      setBudgetModeEnabled(true, { cadence: selectedCadence, amount: evaluatedAmount, autoRenew: true });
      saveSuccessHaptic();
      onClose();
      const notice = fewDaysLeftNotice(selectedCadence, effectiveFromStr);
      if (notice) Alert.alert('Budget set', notice);
      };
      const balance = useDailyBudgetStore.getState().getTotalAccountRemaining();
      if (balance < 0) {
        Alert.alert(
          'Your balance is below zero',
          `When Budget Mode starts, we will add the missing amount to your income. Right now it is ${formatCurrency(-balance)}.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Continue', onPress: turnOn },
          ]
        );
        return;
      }
      turnOn();
      return;
    }

    // Already enabled: changing cadence
    if (selectedCadence !== budgetCadence) {
      setShowCadenceSwitchModal(true);
      return;
    }

    // Same cadence while a switch waits: a new amount and the switch would mix. The user decides.
    const waiting = nextSwitchAfter(planChanges, todayStr, budgetCadence);
    if (waiting) {
      Alert.alert(
        waiting.isEnabled ? `Switch to ${waiting.cadence} is planned` : 'Switch to Pure Mode is planned',
        `It starts on ${format(parseISO(waiting.effectiveFrom), 'EEE d MMM')}. Cancel it to change your ${budgetCadence} budget.`,
        [
          { text: 'Keep switch', style: 'cancel' },
          { text: 'Cancel switch', style: 'destructive', onPress: cancelPendingPlanChange },
        ]
      );
      return;
    }

    // Same cadence: updating amount
    if (selectedCadence === 'daily') {
      if (dailyBudgetAmount > 0 && evaluatedAmount !== dailyBudgetAmount) {
        if (todaySpent > 0) {
          Alert.alert(
            'Change Daily Budget?',
            `You have spent ${formatCurrency(todaySpent)} today. Your new daily budget of ${formatCurrency(evaluatedAmount)} will take effect tomorrow at 12:00 AM. Today's budget of ${formatCurrency(dailyBudgetAmount)} stays active.\n\nDo you want to confirm?`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Yes, Change',
                onPress: () => {
                  scheduleNextDailyBudget(evaluatedAmount);
                  saveSuccessHaptic();
                  onClose();
                },
              },
            ]
          );
          return;
        }
      }
      if (pendingChange) {
        cancelPendingPlanChange();
      }
      setDailyBudget(evaluatedAmount);
    } else if (selectedCadence === 'weekly') {
      if (weeklyBudgetAmount > 0 && evaluatedAmount !== weeklyBudgetAmount) {
        if (currentWeekSpent > 0) {
          Alert.alert(
            'Change Weekly Budget?',
            `You have spent ${formatCurrency(currentWeekSpent)} this week. Your new budget of ${formatCurrency(evaluatedAmount)} will take effect next Monday at 12:00 AM. Your current budget of ${formatCurrency(weeklyBudgetAmount)} stays active until Sunday.\n\nDo you want to confirm?`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Yes, Change',
                onPress: () => {
                  setWeeklyBudget(evaluatedAmount);
                  saveSuccessHaptic();
                  onClose();
                },
              },
            ]
          );
          return;
        }
      }
      if (pendingChange) {
        cancelPendingPlanChange();
      }
      setWeeklyBudget(evaluatedAmount, { immediate: true });
    } else {
      if (monthlyBudgetAmount > 0 && evaluatedAmount !== monthlyBudgetAmount) {
        if (currentMonthSpent > 0) {
          Alert.alert(
            'Change Monthly Budget?',
            `You have spent ${formatCurrency(currentMonthSpent)} this month. Your new budget of ${formatCurrency(evaluatedAmount)} will take effect on the 1st of next month at 12:00 AM. Your current budget of ${formatCurrency(monthlyBudgetAmount)} stays active until then.\n\nDo you want to confirm?`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Yes, Change',
                onPress: () => {
                  setMonthlyBudget(evaluatedAmount);
                  saveSuccessHaptic();
                  onClose();
                },
              },
            ]
          );
          return;
        }
      }
      if (pendingChange) {
        cancelPendingPlanChange();
      }
      setMonthlyBudget(evaluatedAmount, { immediate: true });
    }
    saveSuccessHaptic();
    onClose();
  }, [
    effectiveFromStr,
    evaluatedAmount,
    isBudgetModeEnabled,
    selectedCadence,
    budgetCadence,
    dailyBudgetAmount,
    weeklyBudgetAmount,
    monthlyBudgetAmount,
    todaySpent,
    currentWeekSpent,
    currentMonthSpent,
    pendingChange,
    cancelPendingPlanChange,
    planChanges,
    todayStr,
    effectiveFromLabel,
    setDailyBudget,
    setWeeklyBudget,
    setMonthlyBudget,
    setBudgetCadence,
    setBudgetModeEnabled,
    scheduleNextDailyBudget,
    onClose,
  ]);



  return (
    <>
      {/* The same plain sheet as Deposit: the only violet is the Gullak badge. */}
      <BottomSheetModal
        visible={visible}
        onClose={onClose}
        title={isBudgetModeEnabled ? 'Change budget' : 'Set a budget'}
        colors={colors}
        isDark={isDark}
        avoidKeyboard
        headerLeft={
          <GradientIconBadge size={36} color={ScreenHue.gullak.from} isDark={isDark}>
            {({ iconColor }) => <PiggyBankCoinIcon size={20} color={iconColor} />}
          </GradientIconBadge>
        }
        footer={<AppButton label={isSwitch ? 'Continue' : 'Save Budget'} onPress={handleSave} disabled={evaluatedAmount <= 0} size="cta" />}
      >
        <View style={styles.subtitleRow}>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{isSwitch ? 'You choose the start next' : effectiveFromLabel}</Text>
          <MoneyHelpBadge size={18} onPress={() => setShowMoneyExplainer(true)} />
        </View>

        {pendingChange && (
          <View style={[styles.pendingBanner, { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle }]}>
            <Clock size={16} color={colors.textSecondary} />
            <View style={styles.pendingBody}>
              <Text style={[styles.pendingBannerTitle, { color: colors.textPrimary }]}>Scheduled change</Text>
              <Text style={[styles.pendingBannerSubtitle, { color: colors.textSecondary }]}>
                {plannedLines(planChanges.filter((c) => c.effectiveFrom > todayStr)).join('\n')}
              </Text>
            </View>
            <PressableOpacity
              activeOpacity={PRESS_DIM_OPACITY}
              onPress={() => {
                Alert.alert('Cancel Scheduled Change?', 'Do you want to discard this pending budget change?', [
                  { text: 'Keep', style: 'cancel' },
                  { text: 'Yes, Cancel', style: 'destructive', onPress: cancelPendingPlanChange },
                ]);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Cancel scheduled change"
            >
              <Text style={[styles.cancelPendingText, { color: colors.coralText }]}>Cancel</Text>
            </PressableOpacity>
          </View>
        )}

        <SegmentedControl
          options={CADENCE_OPTIONS.map((opt) => ({ key: opt.key, label: opt.label }))}
          selectedKey={selectedCadence}
          onChange={(key) => handleSelectCadence(key as BudgetCadence)}
          height={ControlHeight.standard}
          style={styles.cadence}
        />

        <View style={[styles.modalInputRow, { backgroundColor: colors.inputBg, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.modalCurrencySign, { color: colors.textPrimary }]}>₹</Text>
          <Text
            style={[styles.modalAmountDisplay, { color: amountStr ? colors.textPrimary : colors.textMuted }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {amountStr ? formatAmountWithCommas(amountStr) : '0'}
          </Text>
        </View>

        <KeypadGrid onKeyPress={handleKeyPress} buttonHeight={ControlHeight.standard} fontSize={20} gap={6} />
      </BottomSheetModal>

      <MoneyExplainerModal
        visible={showMoneyExplainer}
        topic={explainerTopic}
        onClose={() => setShowMoneyExplainer(false)}
      />

      <CadenceSwitchModal
        visible={showCadenceSwitchModal}
        currentCadence={budgetCadence}
        targetCadence={selectedCadence}
        amount={evaluatedAmount}
        moneyLeft={carryableAmount}
        periodUsed={periodUsed}
        onConfirmSwitch={(choice) => {
          setBudgetCadence(selectedCadence, { amount: evaluatedAmount, ...choice });
          setShowCadenceSwitchModal(false);
          onClose();
        }}
        onClose={() => setShowCadenceSwitchModal(false)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.element,
    marginBottom: Spacing.group,
  },
  subtitle: {
    flex: 1,
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.element,
    padding: Spacing.group,
    borderRadius: BorderRadius.input,
    borderWidth: 1,
    marginBottom: Spacing.group,
  },
  pendingBody: {
    flex: 1,
  },
  pendingBannerTitle: {
    fontSize: FontSize.caption,
    fontFamily: FontFamily.semibold,
  },
  pendingBannerSubtitle: {
    fontSize: FontSize.caption,
    fontFamily: FontFamily.medium,
    marginTop: Spacing.nano,
  },
  cancelPendingText: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
  },
  cadence: {
    marginBottom: Spacing.block,
  },
  modalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.input,
    borderWidth: 1,
    paddingHorizontal: Spacing.block,
    paddingVertical: Spacing.element,
    marginBottom: Spacing.group,
  },
  modalCurrencySign: {
    fontSize: 26,
    fontFamily: FontFamily.bold,
    marginRight: 6,
  },
  modalAmountDisplay: {
    flex: 1,
    fontSize: 26,
    letterSpacing: amountTracking(26),
    fontFamily: FontFamily.bold,
  },
});
