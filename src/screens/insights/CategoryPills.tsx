/** "By category" as colour pills: the pill has the colour of its donut slice, the name and the amount. */
import React, { useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { useTheme } from '../../store/themeStore';
import { BorderRadius, ControlHeight, FontFamily, FontSize, Spacing } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import { pastelColor } from '../../lib/colorUtils';
import { PRESS_DIM_OPACITY } from '../../lib/pressFeedback';
import { PressableOpacity } from '../../components/ui/PressableOpacity';

export interface CategoryPillItem {
  id: string;
  name: string;
  amount: number;
  percentage: number;
  color: string;
}

const COLLAPSED_COUNT = 8;

interface Props {
  items: CategoryPillItem[];
  selectedId: string | null;
  onPress: (id: string) => void;
}

/** Give it a `key` per period so a new period starts collapsed. */
export const CategoryPills: React.FC<Props> = ({ items, selectedId, onPress }) => {
  const { colors, isDark } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const hiddenCount = items.length - COLLAPSED_COUNT;

  return (
    <View style={styles.wrap}>
      {(expanded ? items : items.slice(0, COLLAPSED_COUNT)).map((c) => (
        <PressableOpacity
          key={c.id}
          activeOpacity={PRESS_DIM_OPACITY}
          onPress={() => onPress(c.id)}
          hitSlop={{ top: 4, bottom: 4 }}
          accessibilityRole="button"
          accessibilityState={{ selected: selectedId === c.id }}
          accessibilityLabel={`${c.name}, ${formatCurrency(c.amount)}, ${c.percentage}%`}
          style={[
            styles.pill,
            { backgroundColor: pastelColor(c.color, isDark), opacity: selectedId === null || selectedId === c.id ? 1 : 0.35 },
          ]}
        >
          {/* Navy on a pastel in every theme */}
          <Text style={[styles.name, { color: colors.forestGreen }]} numberOfLines={1}>{c.name}</Text>
          <Text style={[styles.amount, { color: colors.forestGreen }]}>{formatCurrency(c.amount)}</Text>
        </PressableOpacity>
      ))}
      {hiddenCount > 0 && (
        <PressableOpacity
          activeOpacity={PRESS_DIM_OPACITY}
          onPress={() => setExpanded((v) => !v)}
          hitSlop={{ top: 4, bottom: 4 }}
          accessibilityRole="button"
          accessibilityLabel={expanded ? 'Show fewer categories' : `Show ${hiddenCount} more ${hiddenCount === 1 ? 'category' : 'categories'}`}
          style={[styles.pill, { backgroundColor: colors.cardSubtle }]}
        >
          <Text style={[styles.name, { color: colors.mintText }]}>{expanded ? 'Show less' : `${hiddenCount} more`}</Text>
        </PressableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.element, marginTop: Spacing.block },
  pill: {
    minHeight: ControlHeight.compact,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.row,
    borderRadius: BorderRadius.pill,
  },
  name: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.medium, flexShrink: 1 },
  amount: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.semibold, fontVariant: ['tabular-nums'] },
});
