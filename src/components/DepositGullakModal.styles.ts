import { StyleSheet } from 'react-native';
import { amountTracking, Spacing, BorderRadius, FontSize, FontFamily, ControlHeight, LineHeight } from '../config/theme';

export const styles = StyleSheet.create({
  // Step 1: where the money comes from
  introRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.element,
    marginBottom: Spacing.micro,
  },
  introText: {
    flexShrink: 1,
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: Spacing.group,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 44 + Spacing.group,
  },
  sourceTextWrap: {
    flex: 1,
  },
  sourceTitle: {
    fontSize: FontSize.body,
    fontFamily: FontFamily.semibold,
    marginBottom: 2,
  },
  sourceDesc: {
    fontSize: FontSize.caption,
    fontFamily: FontFamily.medium,
    lineHeight: 17,
  },

  // Step 2: amount and note
  stepBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: BorderRadius.input,
    paddingHorizontal: Spacing.block,
    height: ControlHeight.row,
    marginBottom: Spacing.element,
  },
  modalCurrencySign: {
    fontSize: 28,
    fontFamily: FontFamily.bold,
    marginRight: Spacing.nano,
  },
  amountDisplayWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  expressionSubText: {
    fontSize: 11,
    fontFamily: FontFamily.medium,
    marginBottom: 1,
  },
  modalAmountText: {
    fontSize: 28,
    letterSpacing: amountTracking(28),
    fontFamily: FontFamily.bold,
  },
  helperText: {
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
    paddingHorizontal: Spacing.micro,
    marginBottom: Spacing.group,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: Spacing.element,
    marginBottom: Spacing.group,
  },
  presetChip: {
    flex: 1,
    height: ControlHeight.compact,
    borderWidth: 1,
    borderRadius: BorderRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipText: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
  },
  noteInput: {
    borderWidth: 1,
    borderRadius: BorderRadius.input,
    paddingHorizontal: Spacing.block,
    paddingVertical: 0,
    // Compact like the note on Add Transaction: all keypad rows fit on a 640dp tall phone.
    height: ControlHeight.compact,
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.medium,
    marginBottom: Spacing.group,
  },
  // The last row's own 8dp gap: the footer already has its space.
  keypad: {
    marginBottom: -Spacing.element,
  },

  // Saved
  celebrationOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  celebrationCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.surface,
  },
  celebrationAmount: {
    fontSize: 26,
    letterSpacing: amountTracking(26),
    fontFamily: FontFamily.bold,
    marginBottom: Spacing.nano,
  },
  celebrationTitle: {
    fontSize: FontSize.cta,
    fontFamily: FontFamily.heading,
    marginBottom: Spacing.micro,
  },
  celebrationSub: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.medium,
    textAlign: 'center',
  },
});
