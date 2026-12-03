import { fewDaysLeftNotice } from '../lib/absence';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Alert,
  Animated,
  ScrollView,
  useAnimatedValue,
} from 'react-native';
import { PressableOpacity } from './ui/PressableOpacity';
import X from 'lucide-react-native/icons/x';
import Check from 'lucide-react-native/icons/check';
import Clock from 'lucide-react-native/icons/clock';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { addDays } from 'date-fns/addDays';
import { eachDayOfInterval } from 'date-fns/eachDayOfInterval';
import Svg, { Defs, Rect, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';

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
import { computeEffectiveFrom, getPeriodBounds, isFirstDayFirstEnable } from '../lib/budgetPeriods';
import { useAuthStore } from '../store/authStore';
import { getUserCreatedAtLocalDate } from '../store/dailyBudget/metrics';
import { computeSpentByDate } from '../lib/budgetCalculations';
import { BudgetCadence } from '../types';
import { isCountedExpense } from '../lib/transactionUtils';
import { MoneyExplainerTopic } from '../lib/moneyExplainerContent';
import { MoneyHelpBadge, MoneyExplainerModal } from './MoneyExplainerModal';
import { CadenceSwitchModal } from './CadenceSwitchModal';
import { amountTracking, Spacing, BorderRadius, FontSize, FontFamily, ControlHeight, Motion, ScreenHue } from '../config/theme';
import { SegmentedControl } from './ui/SegmentedControl';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useScrimColor } from '../hooks/useScrimColor';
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
  const scrim = useScrimColor();
  const sheetAnim = useAnimatedValue(0);
  const reduceMotion = useReduceMotion();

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
  const [modalSize, setModalSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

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

      if (reduceMotion) {
        sheetAnim.setValue(1);
        return;
      }

      sheetAnim.setValue(0);
      Animated.spring(sheetAnim, {
        toValue: 1,
        stiffness: Motion.springs.sheet.stiffness,
        damping: Motion.springs.sheet.damping,
        mass: Motion.springs.sheet.mass,
        useNativeDriver: true,
      }).start();
    }
  }, [
    visible,
    initialAmount,
    initialCadence,
    budgetCadence,
    dailyBudgetAmount,
    weeklyBudgetAmount,
    monthlyBudgetAmount,
    sheetAnim,
    reduceMotion,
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

  const explainerTopic: MoneyExplainerTopic = useMemo(() => {
    if (selectedCadence !== budgetCadence && isBudgetModeEnabled) {
      return 'cadence_switch';
    }
    return 'rollover_savings';
  }, [selectedCadence, budgetCadence, isBudgetModeEnabled]);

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
          `When Budget Mode starts, we will add the missing amount (${formatCurrency(-balance)} right now) to your income.`,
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

    // Same cadence: updating amount
    if (selectedCadence === 'daily') {
      if (dailyBudgetAmount > 0 && evaluatedAmount !== dailyBudgetAmount) {
        if (todaySpent > 0) {
          Alert.alert(
            'Change Daily Budget?',
            `You have spent ${formatCurrency(todaySpent)} today. Your new daily budget (${formatCurrency(evaluatedAmount)}) will take effect tomorrow at 12:00 AM. Today's budget (${formatCurrency(dailyBudgetAmount)}) remains active.\n\nDo you want to confirm?`,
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
            `You have spent ${formatCurrency(currentWeekSpent)} this week. Your new budget of ${formatCurrency(evaluatedAmount)} will take effect next Monday at 12:00 AM. Your current budget (${formatCurrency(weeklyBudgetAmount)}) stays active until Sunday.\n\nDo you want to confirm?`,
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
            `You have spent ${formatCurrency(currentMonthSpent)} this month. Your new budget of ${formatCurrency(evaluatedAmount)} will take effect on the 1st of next month at 12:00 AM. Your current budget (${formatCurrency(monthlyBudgetAmount)}) stays active until then.\n\nDo you want to confirm?`,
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.modalOverlay, { backgroundColor: scrim }]}>
        <Animated.View
          style={[
            styles.modalContent,
            {
              backgroundColor: ScreenHue.gullak.to,
              borderColor: 'rgba(255, 255, 255, 0.15)',
              borderWidth: 1,
              opacity: sheetAnim,
              transform: [
                {
                  translateY: sheetAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [36, 0],
                  }),
                },
                {
                  scale: sheetAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.95, 1],
                  }),
                },
              ],
            },
          ]}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0 && (width !== modalSize.width || height !== modalSize.height)) {
              setModalSize({ width, height });
            }
          }}
        >
          {/* Violet Gradient Backdrop matching Gullak Hero Card */}
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg
              key={`budget_modal_${modalSize.width}_${modalSize.height}`}
              width={modalSize.width || '100%'}
              height={modalSize.height ? modalSize.height + 6 : '100%'}
              style={StyleSheet.absoluteFill}
            >
              <Defs>
                <SvgLinearGradient id="budgetModalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor={ScreenHue.gullak.from} />
                  <Stop offset="100%" stopColor={ScreenHue.gullak.to} />
                </SvgLinearGradient>
              </Defs>
              <Rect
                x="0"
                y="0"
                width={modalSize.width || '100%'}
                height={modalSize.height ? modalSize.height + 6 : '100%'}
                fill="url(#budgetModalGrad)"
              />
            </Svg>
          </View>

          <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Text style={[styles.modalTitle, { color: '#FFFFFF' }]}>
                  {isBudgetModeEnabled ? 'Change Budget Plan' : 'Set Smart Budget'}
                </Text>
                <MoneyHelpBadge
                  color="rgba(255, 255, 255, 0.8)"
                  style={{ marginLeft: Spacing.element }}
                  onPress={() => setShowMoneyExplainer(true)}
                />
              </View>
              <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
                accessibilityRole="button" accessibilityLabel="Close"
                onPress={onClose}
                hitSlop={12}
                style={[
                  styles.closeBtn,
                  {
                    backgroundColor: 'rgba(255, 255, 255, 0.15)',
                  },
                ]}
              >
                <X size={18} color="#FFFFFF" />
              </PressableOpacity>
            </View>

            {/* Subtitle / Effective From Notice */}
            <Text style={[styles.modalSubtitle, { color: 'rgba(255, 255, 255, 0.75)' }]}>
              {effectiveFromLabel}
            </Text>

            {/* Pending Plan Change Banner (if exists) */}
            {pendingChange && (
              <View
                style={[
                  styles.pendingBanner,
                  {
                    backgroundColor: 'rgba(251, 191, 36, 0.15)',
                    borderColor: 'rgba(251, 191, 36, 0.35)',
                  },
                ]}
              >
                <Clock size={16} color="#FDE68A" style={{ marginRight: 8 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.pendingBannerTitle, { color: '#FDE68A' }]}>
                    Scheduled Change Pending
                  </Text>
                  <Text style={[styles.pendingBannerSubtitle, { color: 'rgba(255, 255, 255, 0.85)' }]}>
                    {`${pendingChange.cadence.charAt(0).toUpperCase() + pendingChange.cadence.slice(1)}, ${formatCurrency(pendingChange.amount)} (${formatEffectiveFrom(pendingChange.effectiveFrom, todayStr, pendingChange.cadence)})`}
                  </Text>
                </View>
                <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
                  style={styles.cancelPendingBtn}
                  onPress={() => {
                    Alert.alert(
                      'Cancel Scheduled Change?',
                      'Do you want to discard this pending budget change?',
                      [
                        { text: 'Keep', style: 'cancel' },
                        {
                          text: 'Yes, Cancel',
                          style: 'destructive',
                          onPress: cancelPendingPlanChange,
                        },
                      ]
                    );
                  }}
                  hitSlop={6}
                >
                  <Text style={styles.cancelPendingText}>Cancel</Text>
                </PressableOpacity>
              </View>
            )}

            {/* 3-Segment Cadence Toggle (Unified SegmentedControl) */}
            <View style={{ marginBottom: Spacing.block }}>
              <SegmentedControl
                options={CADENCE_OPTIONS.map((opt) => ({ key: opt.key, label: opt.label }))}
                selectedKey={selectedCadence}
                onChange={(key) => handleSelectCadence(key as BudgetCadence)}
                height={ControlHeight.standard}
                backgroundColor="rgba(255, 255, 255, 0.12)"
                borderColor="rgba(255, 255, 255, 0.2)"
                activePillColor="#FFFFFF"
                activeTextColor={ScreenHue.gullak.to}
                inactiveTextColor="rgba(255, 255, 255, 0.85)"
              />
            </View>

            {/* Prominent Amount Display Row */}
            <View
              style={[
                styles.modalInputRow,
                {
                  backgroundColor: 'rgba(255, 255, 255, 0.12)',
                  borderColor: 'rgba(255, 255, 255, 0.2)',
                },
              ]}
            >
              <Text style={[styles.modalCurrencySign, { color: '#FFFFFF' }]}>₹</Text>
              <Text
                style={[
                  styles.modalAmountDisplay,
                  {
                    color: amountStr ? '#FFFFFF' : 'rgba(255, 255, 255, 0.4)',
                  },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {amountStr ? formatAmountWithCommas(amountStr) : '0'}
              </Text>
            </View>

            {/* Tactile Keypad */}
            <KeypadGrid
              onKeyPress={handleKeyPress}
              buttonHeight={ControlHeight.standard}
              fontSize={20}
              gap={6}
              style={{ marginBottom: Spacing.group }}
            />

            {/* Actions: Cancel & Save */}
            <View style={styles.modalActionRow}>
              <PressableOpacity
                style={[
                  styles.modalCancelBtn,
                  {
                    backgroundColor: 'rgba(255, 255, 255, 0.12)',
                    borderColor: 'rgba(255, 255, 255, 0.2)',
                  },
                ]}
                onPress={onClose}
                activeOpacity={0.7}
              >
                <Text style={[styles.modalCancelText, { color: '#FFFFFF' }]}>
                  Cancel
                </Text>
              </PressableOpacity>

              <PressableOpacity
                style={[
                  styles.modalSaveBtn,
                  {
                    backgroundColor: evaluatedAmount > 0 ? '#FFFFFF' : 'rgba(255, 255, 255, 0.15)',
                    borderColor: evaluatedAmount > 0 ? '#FFFFFF' : 'rgba(255, 255, 255, 0.2)',
                    opacity: evaluatedAmount > 0 ? 1 : 0.6,
                  },
                ]}
                onPress={handleSave}
                disabled={evaluatedAmount <= 0}
                activeOpacity={0.8}
              >
                <Check
                  size={18}
                  color={evaluatedAmount > 0 ? ScreenHue.gullak.to : 'rgba(255, 255, 255, 0.4)'}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.modalSaveText,
                    { color: evaluatedAmount > 0 ? ScreenHue.gullak.to : 'rgba(255, 255, 255, 0.4)' },
                  ]}
                >
                  Save Budget
                </Text>
              </PressableOpacity>
            </View>
          </ScrollView>
        </Animated.View>
      </View>

      <MoneyExplainerModal
        visible={showMoneyExplainer}
        topic={explainerTopic}
        onClose={() => setShowMoneyExplainer(false)}
      />

      <CadenceSwitchModal
        visible={showCadenceSwitchModal}
        currentCadence={budgetCadence}
        targetCadence={selectedCadence}
        initialTargetAmount={evaluatedAmount}
        currentBudget={carryableAmount}
        currentSpent={0}
        onConfirmSwitch={({ targetCadence: tc, amount, carryMode, carriedOverAmount }) => {
          if (tc === 'daily') setDailyBudget(amount);
          else if (tc === 'weekly') setWeeklyBudget(amount);
          else setMonthlyBudget(amount);
          setBudgetCadence(tc, { amount, carryMode, carriedOverAmount });
          setShowCadenceSwitchModal(false);
          onClose();
          // A cadence switch starts tomorrow, so the days are counted from tomorrow.
          const notice = fewDaysLeftNotice(tc, format(addDays(new Date(), 1), 'yyyy-MM-dd'));
          if (notice) Alert.alert('Budget set', notice);
        }}
        onClose={() => setShowCadenceSwitchModal(false)}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.gutter,
  },
  modalContent: {
    width: '100%',
    maxHeight: '92%',
    borderRadius: BorderRadius.cardLarge,
    padding: 20,
    borderWidth: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.nano,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: Spacing.element,
  },
  modalTitle: {
    fontSize: FontSize.cta,
    fontFamily: FontFamily.heading,
  },
  modalSubtitle: {
    fontSize: 13,
    fontFamily: FontFamily.medium,
    marginBottom: Spacing.group,
    lineHeight: 18,
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: BorderRadius.input,
    borderWidth: 1,
    marginBottom: Spacing.group,
  },
  pendingBannerTitle: {
    fontSize: 12,
    fontFamily: FontFamily.semibold,
  },
  pendingBannerSubtitle: {
    fontSize: 11,
    fontFamily: FontFamily.medium,
    marginTop: 1,
  },
  cancelPendingBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.pill,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    marginLeft: 8,
  },
  cancelPendingText: {
    fontSize: 11,
    fontFamily: FontFamily.semibold,
    color: '#DC2626',
  },
  cadenceToggleContainer: {
    flexDirection: 'row',
    borderRadius: BorderRadius.pill,
    padding: 4,
    borderWidth: 1,
    position: 'relative',
    marginBottom: Spacing.surface,
  },
  cadenceSlidingPill: {
    position: 'absolute',
    top: 4,
    left: 4,
    bottom: 4,
    borderRadius: BorderRadius.pill,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  cadenceSegment: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  cadenceSegmentText: {
    fontSize: 13,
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
  modalActionRow: {
    flexDirection: 'row',
    gap: Spacing.group,
  },
  modalCancelBtn: {
    flex: 1,
    height: ControlHeight.cta,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: FontSize.body,
    fontFamily: FontFamily.semibold,
  },
  modalSaveBtn: {
    flex: 1,
    height: ControlHeight.cta,
    borderRadius: BorderRadius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveText: {
    fontSize: FontSize.body,
    fontFamily: FontFamily.bold,
  },
});
