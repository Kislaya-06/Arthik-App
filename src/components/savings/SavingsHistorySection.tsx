import React from 'react';
import { View, Text } from 'react-native';
import Calendar from 'lucide-react-native/icons/calendar';
import { SegmentedControl } from '../ui/SegmentedControl';
import { EmptyState } from '../ui/EmptyState';
import { SavingsRecordRow } from '../SavingsRecordRow';
import { MoneyHelpBadge } from '../MoneyExplainerModal';
import { ControlHeight, Spacing } from '../../config/theme';
import { groupTotalText, type SavingsHistoryGroup } from '../../lib/savingsHistoryGroups';
import { formatCurrency } from '../../lib/formatters';
import { styles } from '../../screens/SavingsScreen.styles';

export interface SavingsHistorySectionProps {
  budgetCadence: string;
  filters: readonly string[];
  activeFilter: string;
  setActiveFilter: (filter: any) => void;
  /** The week / month groups shown now; older ones are added as the user scrolls. */
  groups: SavingsHistoryGroup<any>[];
  onOpenExplainer: () => void;
  onNavigateDeposit: (depositId: string) => void;
  handleDeleteDeposit: (id: string, amount: number) => void;
  colors: any;
  isDark: boolean;
}

export const SavingsHistorySection: React.FC<SavingsHistorySectionProps> = React.memo(({
  budgetCadence,
  filters,
  activeFilter,
  setActiveFilter,
  groups,
  onOpenExplainer,
  onNavigateDeposit,
  handleDeleteDeposit,
  colors,
  isDark,
}) => {
  return (
    <>
      {/* ── Day-by-Day Savings History ── */}
      <View style={styles.historySectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
          Savings History
        </Text>
        <MoneyHelpBadge size={18} style={{ marginLeft: Spacing.element }} onPress={onOpenExplainer} />
      </View>

      {/* Segmented Filter Toggle */}
      <View style={styles.filterToggleWrapper}>
        <SegmentedControl
          options={filters as unknown as string[]}
          selectedKey={activeFilter}
          onChange={(key) => setActiveFilter(key as any)}
          commitOnSettle
          height={ControlHeight.standard}
        />
      </View>

      {/* Past Records List */}
      {groups.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <EmptyState
            size="section"
            icon={Calendar}
            title={activeFilter === 'Deposits' ? 'No Manual Deposits Yet' : 'No Past Savings History Yet'}
            subtitle={activeFilter === 'Deposits'
              ? 'Tap "Deposit to Gullak" above to add extra savings or cash directly into your jar.'
              : `At the end of each ${budgetCadence === 'weekly' ? 'week' : budgetCadence === 'monthly' ? 'month' : 'day'}, any unspent balance from your budget will automatically roll into your Savings Gullak and appear right here!`}
          />
        </View>
      ) : (
        <>
          {groups.map((group) => {
            const rows = group.items;
            const total = groupTotalText(group);
            const totalColor =
              total.tone === 'income' ? colors.mintText : total.tone === 'expense' ? colors.coralText : colors.textSecondary;
            return (
              <View key={group.key} style={styles.historyGroup}>
                <View
                  style={styles.historyGroupHeader}
                  accessible
                  accessibilityRole="header"
                  accessibilityLabel={`${group.label.toLowerCase()}, ${
                    group.savedTotal > 0 ? `saved ${formatCurrency(group.savedTotal)}` : 'nothing saved'
                  }${group.drawnTotal > 0 ? `, ${formatCurrency(group.drawnTotal)} taken from Gullak` : ''}`}
                >
                  <Text style={[styles.historyGroupLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                    {group.label}
                  </Text>
                  <Text
                    style={[styles.historyGroupTotal, { color: totalColor }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                  >
                    {total.text}
                  </Text>
                </View>
                <View style={[styles.historyGroupCard, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}>
                  {rows.map((item, index) => (
                    <SavingsRecordRow
                      key={item.id}
                      rec={item.dailyRecord}
                      deposit={item.deposit}
                      period={item.period}
                      gullakDrawn={item.gullakDrawn}
                      onPress={
                        item.deposit
                          ? () => onNavigateDeposit(item.deposit!.id)
                          : undefined
                      }
                      onDeleteDeposit={
                        item.deposit
                          ? () => handleDeleteDeposit(item.deposit!.id, item.deposit!.amount)
                          : undefined
                      }
                      colors={colors}
                      isDark={isDark}
                      isLast={index === rows.length - 1}
                    />
                  ))}
                </View>
              </View>
            );
          })}
        </>
      )}
    </>
  );
});
