import React from 'react';
import { Text, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import Check from 'lucide-react-native/icons/check';
import { BottomSheetModal } from '../../components/ui/BottomSheetModal';
import { PressableOpacity } from '../../components/ui/PressableOpacity';
import { useTheme } from '../../store/themeStore';
import { ControlHeight, FontFamily, FontSize, Spacing } from '../../config/theme';
import { PRESS_DIM_OPACITY } from '../../lib/pressFeedback';
import { monthTitle } from './historyHelpers';

interface Props {
  visible: boolean;
  months: { key: string; count: number }[];
  selected?: string;
  onSelect: (monthKey: string) => void;
  onClose: () => void;
}

/** Months that have entries in the list. Tap one and History scrolls there. */
export const HistoryMonthSheet: React.FC<Props> = ({ visible, months, selected, onSelect, onClose }) => {
  const { colors, isDark } = useTheme();
  const { height } = useWindowDimensions();
  return (
    <BottomSheetModal visible={visible} onClose={onClose} title="Jump to month" colors={colors} isDark={isDark}>
      <ScrollView style={{ maxHeight: height * 0.5 }} showsVerticalScrollIndicator={false}>
        {months.map((m) => {
          const count = `${m.count} ${m.count === 1 ? 'entry' : 'entries'}`;
          const isSelected = m.key === selected;
          return (
            <PressableOpacity
              key={m.key}
              activeOpacity={PRESS_DIM_OPACITY}
              onPress={() => onSelect(m.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${monthTitle(m.key)}, ${count}`}
              style={[styles.row, { borderBottomColor: colors.borderSubtle }]}
            >
              <Text style={[styles.month, { color: isSelected ? colors.mintText : colors.textPrimary }]} numberOfLines={1}>
                {monthTitle(m.key)}
              </Text>
              <Text style={[styles.count, { color: colors.textSecondary }]}>{count}</Text>
              <Check size={18} color={isSelected ? colors.mintText : 'transparent'} />
            </PressableOpacity>
          );
        })}
      </ScrollView>
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  row: {
    minHeight: ControlHeight.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.group,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  month: { flex: 1, fontSize: FontSize.body, fontFamily: FontFamily.semibold },
  count: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.medium },
});
