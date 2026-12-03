import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useExpenseStore } from '../store/expenseStore';
import type { FailedSyncItem } from '../store/expense/types';
import { useTheme } from '../store/themeStore';
import { FontFamily, FontSize, LineHeight, Spacing } from '../config/theme';
import { formatCurrency } from '../lib/formatters';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { AppButton } from './ui/AppButton';

const WHAT: Record<FailedSyncItem['type'], string> = { add: 'New entry', update: 'Edit', delete: 'Delete' };
const titleOf = (i: FailedSyncItem) => i.expense?.note || 'Transaction';
const amountOf = (i: FailedSyncItem) => (i.expense?.amount ? formatCurrency(Number(i.expense.amount)) : '');

/** The stored reason is technical (it can be a raw server message), so people see plain words instead. */
const reasonOf = ({ errorReason }: FailedSyncItem) =>
  /category/i.test(errorReason)
    ? 'its category is no longer available.'
    : /attempts|network|timeout|fetch/i.test(errorReason)
      ? 'Arthik could not reach the server.'
      : 'the server did not accept it.';

/** Entries the server refused: each can be tried again or thrown away on its own. This is real money. */
export const SyncFailedSheet: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { colors, isDark } = useTheme();
  const { height } = useWindowDimensions();
  const items = useExpenseStore((s) => s.failedSyncItems);
  const retry = useExpenseStore((s) => s.retryFailedSyncItems);
  const discard = useExpenseStore((s) => s.discardFailedSyncItem);
  const discardAll = useExpenseStore((s) => s.clearAllFailedSyncItems);

  const confirm = (title: string, message: string, action: () => Promise<void>) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { void action(); } },
    ]);

  return (
    <BottomSheetModal
      visible={visible && items.length > 0}
      onClose={onClose}
      title="Not saved yet"
      colors={colors}
      isDark={isDark}
      footer={
        <View style={styles.footer}>
          <AppButton label="Retry all" size="cta" onPress={() => { void retry(); }} />
          {items.length > 1 ? (
            <AppButton
              label="Discard all"
              size="cta"
              variant="ghost"
              textStyle={{ color: colors.coralText }}
              onPress={() => confirm('Discard all?', `${items.length} changes will be lost. This cannot be undone.`, discardAll)}
            />
          ) : null}
        </View>
      }
    >
      <ScrollView style={{ maxHeight: height * 0.45 }} showsVerticalScrollIndicator={false}>
        {items.map((i) => (
          <View key={`${i.type}-${i.id}`} style={[styles.row, { borderBottomColor: colors.borderSubtle }]}>
            <View style={styles.top}>
              <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={2}>{titleOf(i)}</Text>
              <Text style={[styles.title, { color: colors.textPrimary }]}>{amountOf(i)}</Text>
            </View>
            <Text style={[styles.reason, { color: colors.textSecondary }]}>{WHAT[i.type]}: {reasonOf(i)}</Text>
            <View style={styles.actions}>
              <AppButton label="Retry" size="compact" variant="outline" onPress={() => { void retry(i.id); }} />
              <AppButton
                label="Discard"
                size="compact"
                variant="ghost"
                textStyle={{ color: colors.coralText }}
                onPress={() => confirm('Discard this change?', `${titleOf(i)} ${amountOf(i)} will be lost. This cannot be undone.`, () => discard(i.id))}
              />
            </View>
          </View>
        ))}
      </ScrollView>
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  row: { paddingVertical: Spacing.group, borderBottomWidth: StyleSheet.hairlineWidth, gap: Spacing.micro },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.group },
  title: { flexShrink: 1, fontSize: FontSize.body, fontFamily: FontFamily.semibold },
  reason: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium },
  actions: { flexDirection: 'row', gap: Spacing.element, marginTop: Spacing.micro },
  footer: { gap: Spacing.group },
});
