/** "By Category" on Insights and on the custom date range page: donut, the picked (or top) category, and the pills. */
import React, { useCallback } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { AnimatedCategoryDonut } from '../../components/AnimatedCategoryDonut';
import { PressableOpacity } from '../../components/ui/PressableOpacity';
import { Spacing } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import { PRESS_DIM_OPACITY } from '../../lib/pressFeedback';
import { useTheme } from '../../store/themeStore';
import { CategoryPillItem, CategoryPills } from './CategoryPills';
import { CHART_COLORS } from './periodUtils';
import { styles } from './InsightsScreen.styles';

interface Props {
  /** Biggest first. */
  items: CategoryPillItem[];
  total: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  /** Changes with the period: the donut sweeps again and the pills start collapsed. */
  periodKey: string;
  isFocused?: boolean;
}

export const CategoryBreakdownCard: React.FC<Props> = ({ items, total, selectedId, onSelect, onOpen, periodKey, isFocused = true }) => {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  // About 44% of the row, so nothing is clipped from 320dp to 430dp+
  const donutSize = Math.min(156, Math.max(126, Math.round((width - Spacing.gutter * 2 - 14) * 0.44)));
  const top = items[0] ?? null;
  const shown = items.find((c) => c.id === selectedId) ?? top;
  // First tap picks the slice, the second opens the category.
  const onPillPress = useCallback((id: string) => (selectedId === id ? onOpen(id) : onSelect(id)), [selectedId, onOpen, onSelect]);

  return (
    <View style={[styles.categoryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.byCategoryRow}>
        <View style={[styles.donutLeftContainer, { width: donutSize, height: donutSize }]}>
          <AnimatedCategoryDonut
            categories={items}
            totalAmount={total}
            topCategory={top}
            palette={CHART_COLORS}
            size={donutSize}
            strokeWidth={Math.min(22, Math.max(18, Math.round(donutSize * 0.14)))}
            isDark={isDark}
            textColorPrimary={colors.textPrimary}
            textColorSecondary={colors.textSecondary}
            triggerKey={periodKey}
            isFocused={isFocused}
            selectedId={selectedId}
            onSelectCategory={onSelect}
          />
        </View>

        {shown && (
          <PressableOpacity
            activeOpacity={PRESS_DIM_OPACITY}
            onPress={() => onOpen(shown.id)}
            accessibilityRole="button"
            accessibilityLabel={`${shown.name}, ${formatCurrency(shown.amount)}, ${shown.percentage}% of spending. Opens the category.`}
            style={styles.shownCategory}
          >
            <Text style={[styles.shownCategoryLabel, { color: colors.textSecondary }]}>
              {shown.id === top?.id ? 'Top category' : 'Selected'}
            </Text>
            <Text style={[styles.shownCategoryName, { color: colors.textPrimary }]} numberOfLines={2}>{shown.name}</Text>
            <View style={styles.shownCategoryRow}>
              <Text style={[styles.shownCategoryShare, { color: colors.textPrimary }]}>{`${shown.percentage}% of spending`}</Text>
              <ChevronRight size={14} color={colors.textSecondary} />
            </View>
          </PressableOpacity>
        )}
      </View>

      <CategoryPills key={periodKey} items={items} selectedId={selectedId} onPress={onPillPress} />
    </View>
  );
};
