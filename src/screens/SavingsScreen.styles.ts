import { StyleSheet } from 'react-native';
import { Spacing, BorderRadius, FontSize, FontFamily, LineHeight, ControlHeight } from '../config/theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.gutter,
  },

  // Header
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.block,
  },
  headerTitleContainer: {
    flex: 1,
    minWidth: 0,
    marginRight: Spacing.element,
  },
  screenSubtitle: {
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
  },
  screenTitle: {
    fontSize: FontSize.titleLarge,
    lineHeight: LineHeight.titleLarge,
    fontFamily: FontFamily.heading,
    marginTop: -2,
  },
  // Streak chip: the app's pill surface (like the filter pills), a living flame and warm text.
  streakBadge: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    height: ControlHeight.compact,
    paddingLeft: Spacing.element,
    paddingRight: Spacing.group,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
    gap: Spacing.micro,
  },
  streakBadgeText: {
    fontSize: FontSize.caption,
    fontFamily: FontFamily.semibold,
  },

  // Hero Card
  heroCard: {
    borderRadius: BorderRadius.card,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 18,
    marginBottom: Spacing.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  heroTitleWrap: {
    flex: 1,
    marginRight: Spacing.element,
    justifyContent: 'center',
  },
  heroSub: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
    marginBottom: 2,
  },
  heroTitle: {
    fontSize: FontSize.titleSmall,
    fontFamily: FontFamily.heading,
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAmountBlock: {
    marginTop: 0,
    marginBottom: Spacing.micro,
  },
  heroHelperText: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.medium,
    lineHeight: LineHeight.bodySmall,
    flex: 1,
  },
  heroBudgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.group,
  },
  heroBudgetAmount: {
    fontFamily: FontFamily.semibold,
    color: '#FFFFFF',
  },
  heroChangeBtn: {
    height: ControlHeight.compact,
    marginRight: -4, // empty edge of the chevron icon: its tip lines up with the line below
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.micro,
  },
  heroChangeText: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
    color: '#FFFFFF',
  },
  heroStatsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  heroStatIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroStatTextWrap: {
    flex: 1,
  },
  heroStatLabel: {
    fontSize: FontSize.micro,
    fontFamily: FontFamily.medium,
    marginBottom: 1,
  },
  heroStatValue: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
  },

  // Scheduled budget change
  scheduledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.group,
    padding: Spacing.row,
    borderRadius: BorderRadius.input,
    borderWidth: 1,
    marginBottom: Spacing.surface,
  },
  scheduledBannerText: {
    flex: 1,
  },
  scheduledBannerTitle: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
  },
  scheduledBannerSubtitle: {
    fontSize: FontSize.caption,
    fontFamily: FontFamily.medium,
    marginTop: 1,
  },

  // History Section
  historySectionHeader: {
    marginTop: 0,
    marginBottom: Spacing.group,
  },
  sectionTitle: {
    fontSize: FontSize.titleMedium,
    lineHeight: LineHeight.titleMedium,
    fontFamily: FontFamily.heading,
    letterSpacing: -0.2,
  },
  filterToggleWrapper: {
    marginBottom: Spacing.block,
  },

  // Empty state
  emptyCard: {
    paddingVertical: Spacing.gutter,
    paddingHorizontal: Spacing.surface,
    borderRadius: BorderRadius.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    marginTop: Spacing.micro,
  },

  depositCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: ControlHeight.standard,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
  },
  depositCtaBtnText: {
    fontSize: FontSize.body,
    fontFamily: FontFamily.bold,
  },
  seeMoreBtn: {
    height: ControlHeight.compact,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: Spacing.element,
    paddingHorizontal: Spacing.surface,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
    marginTop: 24,
    marginBottom: Spacing.element,
  },
  seeMoreText: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
  },

  // History grouped like the Ledger: an uppercase label + total, then the rows in one card
  historyGroup: {
    gap: Spacing.element,
    marginBottom: Spacing.block,
  },
  historyGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.group,
    paddingHorizontal: Spacing.micro,
  },
  historyGroupLabel: {
    flexShrink: 1,
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
  },
  historyGroupTotal: {
    flexShrink: 0,
    maxWidth: '60%',
    fontSize: FontSize.caption,
    fontFamily: FontFamily.semibold,
    fontVariant: ['tabular-nums'],
  },
  historyGroupCard: {
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
});
