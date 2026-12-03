import React from 'react';
import { View, Text, Modal, Pressable, StyleSheet } from 'react-native';
import { PressableOpacity } from '../ui/PressableOpacity';
import { PiggyBankCoinIcon } from '../PiggyBankCoinIcon';
import { MoneyHelpBadge } from '../MoneyExplainerModal';
import { Spacing, FontSize, FontFamily, BorderRadius, ControlHeight } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import { useScrimColor } from '../../hooks/useScrimColor';

export interface PauseBudgetModalProps {
  visible: boolean;
  onClose: () => void;
  totalAccumulatedSavings: number;
  budgetCadence: string;
  getCarryableAmount?: () => number;
  onTurnOff: () => void;
  onOpenMoneyExplainer: () => void;
  colors: any;
  isDark: boolean;
  styles: any;
}

export const PauseBudgetModal: React.FC<PauseBudgetModalProps> = ({
  visible,
  onClose,
  totalAccumulatedSavings,
  budgetCadence,
  getCarryableAmount,
  onTurnOff,
  onOpenMoneyExplainer,
  colors,
  isDark,
  styles,
}) => {
  const scrim = useScrimColor();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.modalOverlay, { backgroundColor: scrim }]}
        onPress={onClose}
      >
        <Pressable
          style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border, overflow: 'hidden' }]}
          onPress={() => {}}
        >
          <View style={[styles.pauseIconCircle, { backgroundColor: isDark ? 'rgba(244, 184, 174, 0.16)' : '#FDE8E4' }]}>
            <PiggyBankCoinIcon size={24} color={colors.coral} />
          </View>

          <Text style={[styles.modalTitle, { color: colors.textPrimary, fontFamily: FontFamily.heading, marginBottom: Spacing.element }]}>
            Switch to Pure Mode?
          </Text>

          <Text style={[styles.pauseModalDesc, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}>
            Your Gullak balance of {formatCurrency(totalAccumulatedSavings)} and your streaks stay safe. You can switch back anytime.
          </Text>
          <Text style={[styles.pauseModalDesc, { color: colors.textSecondary, fontFamily: FontFamily.medium, marginTop: Spacing.element }]}>
            {(() => {
              const left = visible && typeof getCarryableAmount === 'function' ? getCarryableAmount() : 0;
              if ((budgetCadence === 'weekly' || budgetCadence === 'monthly') && left > 0) {
                const w = budgetCadence === 'weekly' ? 'week' : 'month';
                return `At midnight, what is left of this ${w}'s budget moves to your Gullak. Right now it is ${formatCurrency(left)}.`;
              }
              return 'In Pure Mode your spending is paid from your income first, then your Gullak.';
            })()}
          </Text>

          <PressableOpacity
            onPress={onOpenMoneyExplainer}
            style={{ flexDirection: 'row', alignItems: 'center', marginTop: Spacing.element, marginBottom: Spacing.group }}
            activeOpacity={0.7}
          >
            <MoneyHelpBadge size={16} onPress={onOpenMoneyExplainer} />
            <Text style={{ marginLeft: 6, fontSize: FontSize.bodySmall, color: isDark ? colors.mintGreen : colors.forestGreen, fontFamily: FontFamily.semibold }}>
              See what happens to your funds
            </Text>
          </PressableOpacity>

          {/* Action Buttons: Stacked to maintain pristine pill geometry, exact 48px height, and zero bulky distortion */}
          <View style={localStyles.modalActions}>
            <PressableOpacity
              style={[localStyles.switchBtn, { backgroundColor: colors.coral }]}
              onPress={onTurnOff}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Switch to Pure Mode"
            >
              <Text style={localStyles.switchBtnText}>
                Switch to Pure Mode
              </Text>
            </PressableOpacity>

            <PressableOpacity
              style={[
                localStyles.cancelBtn,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : colors.cardSubtle,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : colors.borderSubtle,
                },
              ]}
              onPress={onClose}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={[localStyles.cancelBtnText, { color: colors.textPrimary }]}>
                Cancel
              </Text>
            </PressableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const localStyles = StyleSheet.create({
  modalActions: {
    flexDirection: 'column',
    gap: Spacing.group,
    marginTop: Spacing.gutter,
    width: '100%',
  },
  switchBtn: {
    height: ControlHeight.standard, // 48px canonical standard pill height
    borderRadius: BorderRadius.pill, // 9999px perfect stadium pill
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.block,
    width: '100%',
  },
  switchBtnText: {
    color: '#1A2B4C', // Signature dark navy text on coral for 9.8:1 WCAG AAA contrast
    fontFamily: FontFamily.bold,
    fontSize: FontSize.body,
    letterSpacing: 0.2,
  },
  cancelBtn: {
    height: ControlHeight.standard, // 48px canonical standard pill height
    borderRadius: BorderRadius.pill, // 9999px perfect stadium pill
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.block,
    borderWidth: 1,
    width: '100%',
  },
  cancelBtnText: {
    fontFamily: FontFamily.semibold,
    fontSize: FontSize.body,
    letterSpacing: 0.2,
  },
});

