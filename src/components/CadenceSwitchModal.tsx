import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../store/themeStore';
import { BudgetCadence } from '../types';
import {
  CadenceCarryMode,
  checkCadenceCapacity,
  firstBudgetFor,
  getRemainingDaysInCurrentPeriod,
  oldBudgetEndsBefore,
  switchDay,
  switchStartOptions,
  switchSummary,
} from '../lib/cadenceSwitch';
import { getPeriodBounds } from '../lib/budgetPeriods';
import { todayDateKey } from '../money/dateKeys';
import { applyKeypadPress } from '../lib/amountKeypad';
import { formatAmountWithCommas, formatCurrency } from '../lib/formatters';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { BorderRadius, ControlHeight, FontFamily, FontSize, LineHeight, Spacing } from '../config/theme';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { KeypadGrid } from './ui/KeypadGrid';
import { PressableOpacity } from './ui/PressableOpacity';
import { SegmentedControl } from './ui/SegmentedControl';
import { SlideToConfirm } from './ui/SlideToConfirm';

export interface CadenceSwitchModalProps {
  visible: boolean;
  currentCadence: BudgetCadence;
  targetCadence: BudgetCadence;
  /** The normal amount the user typed, for a full day / week / month. */
  amount: number;
  /** Money in the running budget that could be carried today. */
  moneyLeft: number;
  /** This week / month already had a budget of the new kind: only the next one can start. */
  periodUsed: boolean;
  onConfirmSwitch: (choice: {
    startsOn: string;
    firstAmount?: number;
    carryMode?: CadenceCarryMode;
    carriedOverAmount: number;
  }) => void;
  onClose: () => void;
}

const LABEL: Record<BudgetCadence, string> = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };

const Choice: React.FC<{
  label: string;
  options: Array<{ key: string; label: string }>;
  selected: string;
  onChange: (key: string) => void;
}> = ({ label, options, selected, onChange }) => {
  const { colors } = useTheme();
  return (
    <View style={styles.choice}>
      <Text style={[styles.label, { color: colors.textPrimary }]}>{label}</Text>
      <SegmentedControl options={options} selectedKey={selected} onChange={onChange} height={ControlHeight.standard} />
    </View>
  );
};

/** The last step of a budget switch (BPR-002): only the choices that apply, what will happen, and the slide. */
export const CadenceSwitchModal: React.FC<CadenceSwitchModalProps> = ({
  visible,
  currentCadence,
  targetCadence,
  amount,
  moneyLeft,
  periodUsed,
  onConfirmSwitch,
  onClose,
}) => {
  const { colors, isDark } = useTheme();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const today = useMemo(() => todayDateKey(), [visible]);
  const starts = useMemo(
    () => switchStartOptions(currentCadence, targetCadence, today, periodUsed),
    [currentCadence, targetCadence, today, periodUsed]
  );

  const [startsOn, setStartsOn] = useState(starts[0]);
  const [onlyDaysLeft, setOnlyDaysLeft] = useState(true);
  const [firstStr, setFirstStr] = useState('');
  const [editing, setEditing] = useState(false);
  const [carry, setCarry] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setStartsOn(starts[0]);
    setOnlyDaysLeft(true);
    setFirstStr(String(firstBudgetFor(targetCadence, amount, starts[0])?.amount ?? ''));
    setEditing(false);
    setCarry(false);
  }, [visible, starts, targetCadence, amount]);

  const handleKeyPress = useCallback((val: string) => {
    setFirstStr((prev) => applyKeypadPress(prev, val, { maxIntegerDigits: 8, maxDecimals: 2 }));
  }, []);

  const first = firstBudgetFor(targetCadence, amount, startsOn);
  const firstAmount = !first ? undefined : onlyDaysLeft ? Number(firstStr) || 0 : amount;

  // A budget that ends by itself is saved to Gullak: nothing to ask. A later start has a week / month in between.
  const leftIsKnown = currentCadence === 'daily' || startsOn <= getPeriodBounds(currentCadence, today).end;
  const askMoneyLeft = !oldBudgetEndsBefore(currentCadence, startsOn) && (!leftIsKnown || moneyLeft > 0);

  const tooHigh = checkCadenceCapacity({
    currentCadence,
    currentRemaining: moneyLeft,
    remainingDays: getRemainingDaysInCurrentPeriod(currentCadence, today),
    targetCadence,
    targetAmount: amount,
  }).isExceeding;

  const currentName = LABEL[currentCadence].toLowerCase();
  const summary = switchSummary({ targetCadence, amount, startsOn, firstAmount });

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title={`Switch to ${LABEL[targetCadence]}`}
      colors={colors}
      isDark={isDark}
      avoidKeyboard
      footer={
        <SlideToConfirm
          label="Slide to switch"
          disabled={firstAmount !== undefined && firstAmount <= 0}
          onConfirm={() =>
            onConfirmSwitch({
              startsOn,
              firstAmount,
              carryMode: askMoneyLeft && carry ? 'allocation' : undefined,
              // Today's figure: the store settles the real leftover at that midnight.
              carriedOverAmount: askMoneyLeft && carry ? moneyLeft : 0,
            })
          }
        />
      }
    >
      {starts.length > 1 && (
        <Choice
          label="Start"
          options={starts.map((d, i) => ({ key: d, label: i === 0 ? 'Tomorrow' : switchDay(d) }))}
          selected={startsOn}
          onChange={(d) => {
            setStartsOn(d);
            setEditing(false);
          }}
        />
      )}

      {first && (
        <>
          <Choice
            label="First budget"
            options={[
              { key: 'left', label: first.days === 1 ? '1 day left' : `${first.days} days left` },
              { key: 'full', label: 'Full amount' },
            ]}
            selected={onlyDaysLeft ? 'left' : 'full'}
            onChange={(k) => {
              setOnlyDaysLeft(k === 'left');
              setEditing(false);
            }}
          />
          {onlyDaysLeft && (
            <PressableOpacity
              activeOpacity={PRESS_DIM_OPACITY}
              onPress={() => setEditing((v) => !v)}
              style={[styles.amountBox, { backgroundColor: colors.inputBg, borderColor: editing ? colors.mintText : colors.borderSubtle }]}
              accessibilityRole="button"
              accessibilityLabel={`First budget ${formatCurrency(firstAmount ?? 0)}. ${editing ? 'Done' : 'Edit'}`}
              accessibilityState={{ expanded: editing }}
            >
              <Text style={[styles.amount, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                ₹{firstStr ? formatAmountWithCommas(firstStr) : '0'}
              </Text>
              <Text style={[styles.edit, { color: colors.mintText }]}>{editing ? 'Done' : 'Edit'}</Text>
            </PressableOpacity>
          )}
          {onlyDaysLeft && editing && (
            <View style={styles.choice}>
              <KeypadGrid onKeyPress={handleKeyPress} buttonHeight={ControlHeight.standard} fontSize={20} gap={6} />
            </View>
          )}
        </>
      )}

      {askMoneyLeft && (
        <Choice
          label={leftIsKnown ? `${formatCurrency(moneyLeft)} left in your ${currentName} budget` : `Money left in your ${currentName} budget`}
          options={[
            { key: 'gullak', label: 'Save to Gullak' },
            { key: 'carry', label: 'Carry forward' },
          ]}
          selected={carry ? 'carry' : 'gullak'}
          onChange={(k) => setCarry(k === 'carry')}
        />
      )}

      <View accessibilityLiveRegion="polite">
        {summary.map((line) => (
          <Text key={line} style={[styles.summary, { color: colors.textSecondary }]}>{line}</Text>
        ))}
        {tooHigh && (
          <Text style={[styles.summary, { color: colors.coralText }]}>
            More than your {currentName} budget has left.
          </Text>
        )}
      </View>
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  choice: {
    marginBottom: Spacing.block,
  },
  label: {
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.semibold,
    marginBottom: Spacing.element,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.group,
    minHeight: ControlHeight.standard,
    borderRadius: BorderRadius.input,
    borderWidth: 1,
    paddingHorizontal: Spacing.block,
    marginTop: -Spacing.element,
    marginBottom: Spacing.block,
  },
  amount: {
    flexShrink: 1,
    fontSize: FontSize.body,
    fontFamily: FontFamily.semibold,
  },
  edit: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
  },
  summary: {
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
  },
});
