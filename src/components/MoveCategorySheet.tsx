import React from 'react';
import { Text, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { useTheme } from '../store/themeStore';
import type { Category } from '../store/categoryStore';
import { ControlHeight, FontFamily, FontSize, LineHeight, Spacing } from '../config/theme';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { getCategoryIcon } from '../lib/iconUtils';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { PressableOpacity } from './ui/PressableOpacity';
import { GradientIconBadge } from './GradientIconBadge';

/** A category with entries cannot be deleted (CAT-002): pick where all of them go. */
export const MoveCategorySheet: React.FC<{
  from: Category | null;
  count: number;
  targets: Category[];
  onPick: (to: Category) => void;
  onClose: () => void;
}> = ({ from, count, targets, onPick, onClose }) => {
  const { colors, isDark } = useTheme();
  const { height } = useWindowDimensions();
  const entries = `${count} ${count === 1 ? 'entry' : 'entries'}`;
  return (
    <BottomSheetModal visible={!!from} onClose={onClose} title={`Move ${entries} to`} colors={colors} isDark={isDark}>
      <Text style={[styles.why, { color: colors.textSecondary }]}>
        {from?.name} can be deleted once it is empty. Amounts and dates do not change.
      </Text>
      <ScrollView style={{ maxHeight: height * 0.45 }} showsVerticalScrollIndicator={false}>
        {targets.map((c) => {
          const Icon = getCategoryIcon(c.icon);
          return (
            <PressableOpacity
              key={c.id}
              activeOpacity={PRESS_DIM_OPACITY}
              onPress={() => onPick(c)}
              accessibilityRole="button"
              accessibilityLabel={`Move to ${c.name}`}
              style={[styles.row, { borderBottomColor: colors.borderSubtle }]}
            >
              <GradientIconBadge size={32} color={c.color} isDark={isDark}>
                {({ iconColor }) => <Icon size={16} color={iconColor} strokeWidth={2.2} />}
              </GradientIconBadge>
              <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>{c.name}</Text>
              <ChevronRight size={18} color={colors.textMuted} />
            </PressableOpacity>
          );
        })}
      </ScrollView>
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  why: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium, marginBottom: Spacing.element },
  row: { minHeight: ControlHeight.row, flexDirection: 'row', alignItems: 'center', gap: Spacing.group, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { flex: 1, fontSize: FontSize.body, fontFamily: FontFamily.semibold },
});
