import { StyleSheet } from 'react-native';
import { amountTracking, Spacing, BorderRadius, FontSize, FontFamily, LineHeight, ControlHeight } from '../config/theme';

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
    // The same height on every main tab, so tab content starts at the same y (no jump).
    minHeight: 44,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.block,
  },
  headerTitleContainer: {
    flex: 1,
    minWidth: 0,
    marginRight: Spacing.element,
  },
  screenTitle: {
    fontSize: FontSize.titleLarge,
    lineHeight: LineHeight.titleLarge,
    fontFamily: FontFamily.heading,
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
    padding: Spacing.block,
    marginBottom: Spacing.element,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.group,
  },
  heroAmountBlock: {
    flex: 1,
    minWidth: 0,
  },
  // Type of the Home card (BrandedHeroCard), in white
  heroTitle: {
    fontSize: FontSize.body,
    fontFamily: FontFamily.semibold,
    letterSpacing: 0.15,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: Spacing.nano,
  },
  heroAmount: {
    fontSize: 40,
    lineHeight: 50,
    letterSpacing: amountTracking(40),
  },
  heroIconWrap: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  heroColumns: {
    flexDirection: 'row',
    gap: Spacing.group,
    marginTop: Spacing.block,
    marginBottom: Spacing.block,
  },
  heroColumn: {
    flex: 1,
    minWidth: 0,
  },
  heroColumnLabel: {
    fontSize: 13,
    fontFamily: FontFamily.medium,
    color: 'rgba(255, 255, 255, 0.85)',
    marginBottom: 2,
  },
  heroColumnAmount: {
    fontSize: 18,
    fontFamily: FontFamily.semibold,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },

  // The budget line under the Gullak card
  budgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.group,
    paddingHorizontal: Spacing.micro,
  },
  // On the tour target, so the spotlight does not reach the next section.
  budgetRowBlock: {
    marginBottom: Spacing.surface,
  },
  budgetLabel: {
    flex: 1,
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
  },
  budgetAmount: {
    fontFamily: FontFamily.semibold,
  },
  budgetChangeBtn: {
    height: ControlHeight.compact,
    marginRight: -4, // empty edge of the chevron icon: its tip lines up with the line below
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.micro,
  },
  budgetChangeText: {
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
    flexDirection: 'row',
    alignItems: 'center',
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
