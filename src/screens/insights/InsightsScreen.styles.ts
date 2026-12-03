import { StyleSheet } from 'react-native';
import {
  Spacing, BorderRadius, FontSize, FontFamily, LineHeight,
} from '../../config/theme';

export const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: Spacing.gutter,
    paddingTop: Spacing.block,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // Same height as Home's greeting row, so the period pill sits at the same y on both tabs (no jump).
    minHeight: 57,
    marginBottom: Spacing.block,
  },
  periodSwitch: { marginBottom: Spacing.block },
  rangeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: FontSize.titleLarge,
    lineHeight: LineHeight.titleLarge,
  },
  segmentedControl: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: BorderRadius.pill,
    padding: Spacing.micro,
  },
  segmentBtn: {
    paddingHorizontal: 14,
    paddingVertical: Spacing.element,
    borderRadius: BorderRadius.pill,
  },
  segmentText: { fontSize: FontSize.caption },
  heroCard: {
    borderRadius: BorderRadius.card,
    paddingHorizontal: Spacing.surface,
    paddingTop: Spacing.surface,
    paddingBottom: Spacing.gutter,
    overflow: 'hidden',
    position: 'relative',
  },
  heroLabel: {
    fontSize: FontSize.body,
    fontFamily: FontFamily.semibold,
    letterSpacing: 0.15,
    marginBottom: 3,
  },
  heroAmountRow: { flexDirection: 'row', alignItems: 'center', marginTop: Spacing.micro },
  heroLineRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: Spacing.group, marginTop: Spacing.element },
  heroLineText: { fontSize: 13, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium, flexShrink: 1 },
  heroLineStrong: { fontFamily: FontFamily.semibold },

  sectionTitle: {
    fontSize: FontSize.titleMedium,
    lineHeight: LineHeight.titleMedium,
    marginTop: Spacing.surface,
    marginBottom: 10,
  },
  byCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  donutLeftContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  categoryCard: { borderRadius: BorderRadius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.block },
  shownCategory: { flex: 1, minWidth: 0 },
  shownCategoryLabel: { fontSize: 13, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium },
  shownCategoryName: { fontSize: FontSize.titleMedium, lineHeight: LineHeight.titleMedium, fontFamily: FontFamily.heading },
  shownCategoryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.micro, marginTop: Spacing.micro },
  shownCategoryShare: { fontSize: 13, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.semibold, flexShrink: 1 },
  chartContainer: { alignItems: 'center', justifyContent: 'center', position: 'relative' },
  legendGrid: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: Spacing.surface,
  },
  legendItem: {
    width: '48%', flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.surface,
  },
  legendDot: { width: 10, height: 10, borderRadius: 5, marginRight: Spacing.group },
  legendName: { fontSize: FontSize.body },
  legendSubtext: { fontSize: FontSize.bodySmall, marginTop: Spacing.nano },
  emptyState: {
    paddingVertical: Spacing.section,
    paddingHorizontal: Spacing.gutter,
  },
  disciplineContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.element,
    marginTop: Spacing.group,
    paddingHorizontal: Spacing.micro,
  },
  disciplineText: {
    fontSize: FontSize.bodySmall,
    flex: 1,
  },
  quickInsightsList: { marginTop: Spacing.micro },
  quickInsightRow: { flexDirection: 'row', alignItems: 'center' },
  quickInsightTextWrapper: { flex: 1, marginLeft: Spacing.group, justifyContent: 'center' },
  quickInsightLabel: { fontSize: FontSize.caption, marginBottom: 2 },
  quickInsightValue: { fontSize: FontSize.body },
  quickInsightAmountWrapper: { alignItems: 'flex-end', justifyContent: 'center' },
  quickInsightAmount: { fontSize: FontSize.body },
});
