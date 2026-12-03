import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';

import { useTheme } from '../store/themeStore';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { AppButton } from './ui/AppButton';
import { KeypadGrid } from './ui/KeypadGrid';
import { PressableOpacity } from './ui/PressableOpacity';
import { BouncyPaymentToggle, INCOME_PAYMENT_OPTIONS } from './BouncyPaymentToggle';
import { applyKeypadPress } from '../lib/amountKeypad';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { formatCurrency, formatAmountWithCommas } from '../lib/formatters';
import { VAULT_GUARD_MESSAGE, topUpSuggestions } from '../lib/vaultSpendingGuard';
import { amountTracking, Spacing, BorderRadius, FontSize, FontFamily, LineHeight, ControlHeight } from '../config/theme';

export interface VaultSpendingGuardModalProps {
  visible: boolean;
  onClose: () => void;
  /** What is missing to cover the expense: the amount the sheet opens with, and the least it accepts (SEC-001). */
  shortfall: number;
  /** Money in the account. Leave out when the shortfall belongs to an earlier day or an edit: today's total does not explain it. */
  available?: number;
  onAddMoneyAndSave: (addedAmount: number, paymentMode: 'cash' | 'upi') => Promise<void> | void;
}

const toAmountStr = (n: number) => (n <= 0 ? '' : Number.isInteger(n) ? String(n) : n.toFixed(2));

/** "Not enough balance": add the missing money and save the typed expense in one step. Same sheet as Deposit. */
export const VaultSpendingGuardModal: React.FC<VaultSpendingGuardModalProps> = ({
  visible,
  onClose,
  shortfall,
  available,
  onAddMoneyAndSave,
}) => {
  const { colors, isDark } = useTheme();
  const [amountStr, setAmountStr] = useState('');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'upi'>('upi');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setIsSubmitting(false);
    setPaymentMode('upi');
    setAmountStr(toAmountStr(shortfall));
  }, [visible, shortfall]);

  const suggestions = useMemo(() => topUpSuggestions(shortfall), [shortfall]);
  const amount = parseFloat(amountStr) || 0;
  const isEnough = amount > 0 && amount >= shortfall;

  const handleKeyPress = useCallback((val: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setAmountStr((prev) => applyKeypadPress(prev, val, { maxIntegerDigits: 8, maxDecimals: 2 }));
  }, []);

  const handleSuggestion = useCallback((val: number) => {
    Haptics.selectionAsync().catch(() => {});
    setAmountStr(String(val));
  }, []);

  const handleConfirm = async () => {
    if (!isEnough || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onAddMoneyAndSave(amount, paymentMode);
    } catch {
      setIsSubmitting(false);
    }
  };

  const strong = (text: string) => <Text style={[styles.strong, { color: colors.textPrimary }]}>{text}</Text>;

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="Not enough balance"
      colors={colors}
      isDark={isDark}
      // Scrolls on short screens; the button stays in view.
      avoidKeyboard
      footer={
        <AppButton
          // Says what is missing, like Save on Add Transaction. A tap then does nothing (handleConfirm), so a double tap cannot save.
          label={isEnough ? `Add ${formatCurrency(amount)} and save` : `Add at least ${formatCurrency(shortfall)}`}
          onPress={handleConfirm}
          variant={isEnough ? 'primary' : 'secondary'}
          size="cta"
          loading={isSubmitting}
        />
      }
    >
      <Text style={[styles.message, { color: colors.textSecondary }]}>
        {available === undefined ? (
          <>Add {strong(formatCurrency(shortfall))} to cover this expense.</>
        ) : available > 0 ? (
          <>You have {strong(formatCurrency(available))}. Add {strong(formatCurrency(shortfall))} more.</>
        ) : (
          VAULT_GUARD_MESSAGE
        )}
      </Text>

      <View style={[styles.amountField, { backgroundColor: colors.inputBg, borderColor: colors.borderSubtle }]}>
        <Text style={[styles.amountText, styles.currencySign, { color: colors.textPrimary }]}>₹</Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.amountText, styles.amountValue, { color: amountStr ? colors.textPrimary : colors.textMuted }]}
        >
          {formatAmountWithCommas(amountStr) || '0'}
        </Text>
      </View>

      <View style={styles.chipsRow}>
        {suggestions.map((val) => (
          <PressableOpacity
            key={val}
            onPress={() => handleSuggestion(val)}
            activeOpacity={PRESS_DIM_OPACITY}
            accessibilityRole="button"
            style={[styles.chip, { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle }]}
          >
            <Text style={[styles.chipText, { color: colors.textPrimary }]}>{formatCurrency(val)}</Text>
          </PressableOpacity>
        ))}
      </View>

      <BouncyPaymentToggle
        value={paymentMode}
        onChange={(mode) => setPaymentMode(mode === 'cash' ? 'cash' : 'upi')}
        options={INCOME_PAYMENT_OPTIONS}
        style={styles.payment}
      />

      <KeypadGrid
        onKeyPress={handleKeyPress}
        buttonHeight={ControlHeight.standard}
        fontSize={20}
        gap={6}
        style={styles.keypad}
      />
    </BottomSheetModal>
  );
};

// Same field, chips and gaps as step 2 of the Deposit sheet.
const styles = StyleSheet.create({
  message: {
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
    textAlign: 'center',
    marginBottom: Spacing.block,
  },
  strong: {
    fontFamily: FontFamily.semibold,
  },
  amountField: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ControlHeight.row,
    borderWidth: 1,
    borderRadius: BorderRadius.input,
    paddingHorizontal: Spacing.block,
    marginBottom: Spacing.group,
  },
  amountText: {
    fontSize: 28,
    letterSpacing: amountTracking(28),
    fontFamily: FontFamily.bold,
  },
  currencySign: {
    marginRight: Spacing.nano,
  },
  amountValue: {
    flex: 1,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: Spacing.element,
    marginBottom: Spacing.group,
  },
  chip: {
    flex: 1,
    height: ControlHeight.compact,
    borderWidth: 1,
    borderRadius: BorderRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
  },
  payment: {
    marginBottom: Spacing.group,
  },
  // The last row's own 8dp gap: the footer already has its space.
  keypad: {
    marginBottom: -Spacing.element,
  },
});
