import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, TextInput, Keyboard, Animated, StyleSheet, useAnimatedValue } from 'react-native';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { PressableOpacity } from './ui/PressableOpacity';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Wallet from 'lucide-react-native/icons/wallet';
import PlusCircle from 'lucide-react-native/icons/circle-plus';
import ChevronRight from 'lucide-react-native/icons/chevron-right';

import { useDailyBudgetStore, GullakDepositSource } from '../store/dailyBudgetStore';
import { useExpenseStore } from '../store/expenseStore';
import { useTheme } from '../store/themeStore';
import { PiggyBankCoinIcon, AnimatedPiggyBank } from './PiggyBankCoinIcon';
import { GradientIconBadge } from './GradientIconBadge';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { KeypadGrid } from './ui/KeypadGrid';
import { MoneyHelpBadge, MoneyExplainerModal } from './MoneyExplainerModal';
import { formatAmountWithCommas, formatCurrency, round2 } from '../lib/formatters';
import {
  applyKeypadPress,
  evaluateExpression,
  formatExpressionWithCommas,
} from '../lib/amountKeypad';
import { ControlHeight, Motion, ScreenHue } from '../config/theme';
import { saveSuccessHaptic } from '../lib/saveFeedback';
import { styles } from './DepositGullakModal.styles';
import { useStoreWhileVisible } from '../hooks/useStoreWhileVisible';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { SlideToConfirm } from './ui/SlideToConfirm';

export interface DepositGullakModalProps {
  visible: boolean;
  onClose: () => void;
}

const PRESET_AMOUNTS = [100, 500, 1000, 2000] as const;
/** How long the piggy and the saved amount stay on screen before the sheet closes. */
const CELEBRATION_MS = 720;

/** "Deposit to Gullak": step 1 asks where the money comes from, step 2 the amount. Same sheet as every other one. */
export const DepositGullakModal: React.FC<DepositGullakModalProps> = ({
  visible,
  onClose,
}) => {
  const { colors, isDark } = useTheme();
  const reduceMotion = useReduceMotion();
  const [step, setStep] = useState<'source' | 'amount'>('source');
  const [source, setSource] = useState<GullakDepositSource>('external');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [showExplainer, setShowExplainer] = useState(false);
  const [isCelebrating, setIsCelebrating] = useState(false);
  const stepAnim = useAnimatedValue(1);
  const celebrationScale = useAnimatedValue(0.8);
  const celebrationOpacity = useAnimatedValue(0);

  const goToStep = useCallback((nextStep: 'source' | 'amount') => {
    setStep(nextStep);
    if (reduceMotion) return;
    stepAnim.setValue(0);
    Animated.spring(stepAnim, {
      toValue: 1,
      stiffness: Motion.springs.sheet.stiffness,
      damping: Motion.springs.sheet.damping,
      mass: Motion.springs.sheet.mass,
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, stepAnim]);

  const pickSource = (next: GullakDepositSource) => {
    setSource(next);
    goToStep('amount');
  };

  const addGullakDeposit = useDailyBudgetStore((s) => s.addGullakDeposit);
  const getAvailableIncomeBalance = useDailyBudgetStore((s) => s.getAvailableIncomeBalance);
  // Only followed while the popup is open (Savings keeps it mounted while closed): the balance below runs the
  // full money waterfall, so a hidden popup must not recompute it on every expense change.
  const gullakDeposits = useStoreWhileVisible(useDailyBudgetStore, (s) => s.gullakDeposits, visible);
  const expenses = useStoreWhileVisible(useExpenseStore, (s) => s.expenses, visible);
  const availableIncome = useMemo(
    () => getAvailableIncomeBalance(),
    [getAvailableIncomeBalance, expenses, gullakDeposits]
  );

  useEffect(() => {
    if (!visible) return;
    setStep('source');
    stepAnim.setValue(1);
    setSource('external');
    setAmount('');
    setNote('');
    setIsCelebrating(false);
    celebrationScale.setValue(0.8);
    celebrationOpacity.setValue(0);
  }, [visible, celebrationScale, celebrationOpacity, stepAnim]);

  const {
    result: evaluatedAmount,
    isDivisionByZero,
    hasOperator,
  } = useMemo(() => evaluateExpression(amount), [amount]);

  const formattedExpression = useMemo(() => formatExpressionWithCommas(amount), [amount]);

  const hasValidNum = evaluatedAmount > 0 && !isDivisionByZero;
  const isExceedingIncome = source === 'income' && hasValidNum && evaluatedAmount > availableIncome;
  const isValidAmount = hasValidNum && !isExceedingIncome;

  const handleKeyPress = useCallback((val: string) => {
    Keyboard.dismiss();
    setAmount((prev) => applyKeypadPress(prev, val));
  }, []);

  const handleChipPress = useCallback((preset: number) => {
    Keyboard.dismiss();
    setAmount(String(preset));
  }, []);

  const handleMaxIncomePress = useCallback(() => {
    Keyboard.dismiss();
    if (availableIncome > 0) {
      setAmount(String(round2(availableIncome)));
    }
  }, [availableIncome]);

  const handleDeposit = useCallback(() => {
    if (isValidAmount && !isCelebrating) {
      Keyboard.dismiss();
      saveSuccessHaptic();
      setIsCelebrating(true);
      Animated.parallel([
        Animated.spring(celebrationScale, {
          toValue: 1,
          stiffness: Motion.springs.settle.stiffness,
          damping: Motion.springs.settle.damping,
          mass: Motion.springs.settle.mass,
          useNativeDriver: true,
        }),
        Animated.timing(celebrationOpacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();

      setTimeout(() => {
        addGullakDeposit(evaluatedAmount, note.trim(), source);
        setIsCelebrating(false);
        onClose();
      }, CELEBRATION_MS);
    }
  }, [isValidAmount, isCelebrating, evaluatedAmount, note, source, addGullakDeposit, onClose, celebrationScale, celebrationOpacity]);

  // While the deposit is being saved the sheet closes by itself: a tap outside must not close it first.
  const handleClose = useCallback(() => {
    if (!isCelebrating) onClose();
  }, [isCelebrating, onClose]);

  const isIncome = source === 'income';
  const hasError = isExceedingIncome || isDivisionByZero;
  const field = { backgroundColor: colors.inputBg, borderColor: colors.borderSubtle };

  return (
    <>
      <BottomSheetModal
        visible={visible}
        onClose={handleClose}
        title={step === 'source' ? 'Deposit to Gullak' : isIncome ? 'From Income' : 'Add New Money'}
        colors={colors}
        isDark={isDark}
        // Lifts the sheet above the note keyboard and scrolls on short screens.
        avoidKeyboard
        headerLeft={
          step === 'source' ? (
            // The only violet on the sheet: the Gullak colour of the card that opened it.
            <GradientIconBadge size={36} color={ScreenHue.gullak.from} isDark={isDark}>
              {({ iconColor }) => <PiggyBankCoinIcon size={20} color={iconColor} />}
            </GradientIconBadge>
          ) : (
            <PressableOpacity
              activeOpacity={PRESS_DIM_OPACITY}
              onPress={() => {
                if (isCelebrating) return;
                Keyboard.dismiss();
                goToStep('source');
              }}
              hitSlop={8}
              style={[styles.stepBackBtn, { backgroundColor: colors.cardSubtle }]}
              accessibilityRole="button"
              accessibilityLabel="Back to source selection"
            >
              <ArrowLeft size={18} color={colors.textPrimary} />
            </PressableOpacity>
          )
        }
        footer={
          step === 'amount' ? (
            <View style={{ opacity: isCelebrating ? 0 : 1 }}>
              <SlideToConfirm
                label={isValidAmount ? `Slide to deposit ${formatCurrency(evaluatedAmount)}` : 'Slide to deposit'}
                onConfirm={handleDeposit}
                disabled={!isValidAmount}
              />
            </View>
          ) : undefined
        }
      >
        <Animated.View
          style={{
            opacity: stepAnim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
          }}
        >
          {step === 'source' ? (
            <>
              <View style={styles.introRow}>
                <Text style={[styles.introText, { color: colors.textSecondary }]}>Where does the money come from?</Text>
                <MoneyHelpBadge size={18} onPress={() => setShowExplainer(true)} />
              </View>

              <PressableOpacity
                style={styles.sourceRow}
                onPress={() => pickSource('income')}
                activeOpacity={PRESS_DIM_OPACITY}
                accessibilityRole="button"
              >
                <GradientIconBadge size={44} color="#4CAF7D" isDark={isDark}>
                  {({ iconColor }) => <Wallet size={22} color={iconColor} strokeWidth={2.2} />}
                </GradientIconBadge>
                <View style={styles.sourceTextWrap}>
                  <Text style={[styles.sourceTitle, { color: colors.textPrimary }]}>From Income</Text>
                  <Text style={[styles.sourceDesc, { color: colors.textSecondary }]}>
                    {formatCurrency(availableIncome)} available. Budget not affected.
                  </Text>
                </View>
                <ChevronRight size={18} color={colors.textMuted} strokeWidth={2.2} />
              </PressableOpacity>

              <View style={[styles.rowDivider, { backgroundColor: colors.borderSubtle }]} />

              <PressableOpacity
                style={styles.sourceRow}
                onPress={() => pickSource('external')}
                activeOpacity={PRESS_DIM_OPACITY}
                accessibilityRole="button"
              >
                <GradientIconBadge size={44} color="#3B82F6" isDark={isDark}>
                  {({ iconColor }) => <PlusCircle size={22} color={iconColor} strokeWidth={2.2} />}
                </GradientIconBadge>
                <View style={styles.sourceTextWrap}>
                  <Text style={[styles.sourceTitle, { color: colors.textPrimary }]}>Add New Money</Text>
                  <Text style={[styles.sourceDesc, { color: colors.textSecondary }]}>
                    From your bank or cash, straight to Gullak.
                  </Text>
                </View>
                <ChevronRight size={18} color={colors.textMuted} strokeWidth={2.2} />
              </PressableOpacity>
            </>
          ) : (
            <>
              <PressableOpacity
                activeOpacity={1}
                onPress={() => Keyboard.dismiss()}
                accessible={false}
                style={[styles.modalInputRow, field, hasError && { borderColor: colors.danger }]}
              >
                <Text style={[styles.modalCurrencySign, { color: hasError ? colors.danger : colors.textPrimary }]}>₹</Text>
                <View style={styles.amountDisplayWrap}>
                  {hasOperator && (
                    <Text
                      numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                      ellipsizeMode="head"
                      style={[styles.expressionSubText, { color: colors.textSecondary }]}
                    >
                      {formattedExpression}
                    </Text>
                  )}
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[
                      styles.modalAmountText,
                      { color: hasError ? colors.danger : amount ? colors.textPrimary : colors.textMuted },
                    ]}
                  >
                    {isDivisionByZero
                      ? '—'
                      : hasOperator
                      ? formatAmountWithCommas(evaluatedAmount.toString()) || '0'
                      : formatAmountWithCommas(amount) || '0'}
                  </Text>
                </View>
              </PressableOpacity>

              <Text style={[styles.helperText, { color: isExceedingIncome ? colors.danger : colors.textSecondary }]}>
                {isIncome
                  ? isExceedingIncome
                    ? `Amount exceeds available income (${formatCurrency(availableIncome)})`
                    : `${formatCurrency(availableIncome)} available`
                  : 'This also increases your balance.'}
              </Text>

              <View style={styles.presetsRow}>
                {PRESET_AMOUNTS.map((preset) => (
                  <PressableOpacity
                    key={preset}
                    onPress={() => handleChipPress(preset)}
                    activeOpacity={PRESS_DIM_OPACITY}
                    accessibilityRole="button"
                    style={[styles.presetChip, { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle }]}
                  >
                    <Text style={[styles.presetChipText, { color: colors.textPrimary }]}>
                      ₹{preset >= 1000 ? `${preset / 1000}k` : preset}
                    </Text>
                  </PressableOpacity>
                ))}
                {isIncome && availableIncome > 0 && (
                  <PressableOpacity
                    onPress={handleMaxIncomePress}
                    activeOpacity={PRESS_DIM_OPACITY}
                    accessibilityRole="button"
                    style={[styles.presetChip, { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle }]}
                  >
                    <Text style={[styles.presetChipText, { color: colors.mintText }]}>Max</Text>
                  </PressableOpacity>
                )}
              </View>

              <TextInput
                style={[styles.noteInput, field, { color: colors.textPrimary }]}
                value={note}
                onChangeText={setNote}
                placeholder="Note (e.g. Festival gift)"
                placeholderTextColor={colors.textMuted}
                maxLength={50}
                returnKeyType="done"
                onSubmitEditing={Keyboard.dismiss}
              />

              <KeypadGrid
                onKeyPress={handleKeyPress}
                hasOperators
                buttonHeight={ControlHeight.standard}
                fontSize={20}
                gap={6}
                style={styles.keypad}
              />
            </>
          )}

          {/* ── Saved: piggy, coin and the amount over the form ── */}
          {isCelebrating && (
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                styles.celebrationOverlay,
                { backgroundColor: colors.card, opacity: celebrationOpacity, transform: [{ scale: celebrationScale }] },
              ]}
            >
              <View style={[styles.celebrationCircle, { backgroundColor: ScreenHue.gullak.from }]}>
                <AnimatedPiggyBank
                  size={58}
                  color={colors.white}
                  coinColor="#F59E0B"
                  triggerKey={isCelebrating ? 1 : 0}
                />
              </View>
              <Text style={[styles.celebrationAmount, { color: colors.mintText }]}>+{formatCurrency(evaluatedAmount)}</Text>
              <Text style={[styles.celebrationTitle, { color: colors.textPrimary }]}>Saved in Gullak!</Text>
              <Text style={[styles.celebrationSub, { color: colors.textSecondary }]}>
                {isIncome ? 'Moved from your income' : 'Added to your savings'}
              </Text>
            </Animated.View>
          )}
        </Animated.View>
      </BottomSheetModal>

      <MoneyExplainerModal
        visible={showExplainer}
        topic="deposit_sources"
        onClose={() => setShowExplainer(false)}
      />
    </>
  );
};
