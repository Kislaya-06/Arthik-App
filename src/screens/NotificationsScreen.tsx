import React from 'react';
import { AppState, View, Text, StyleSheet, ScrollView } from 'react-native';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { StatusBar } from 'expo-status-bar';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import BellOff from 'lucide-react-native/icons/bell-off';
import { PiggyBankCoinIcon } from '../components/PiggyBankCoinIcon';
import AlertTriangle from 'lucide-react-native/icons/triangle-alert';
import AlertCircle from 'lucide-react-native/icons/circle-alert';
import Coins from 'lucide-react-native/icons/coins';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import Bell from 'lucide-react-native/icons/bell';
import Zap from 'lucide-react-native/icons/zap';
import Trash2 from 'lucide-react-native/icons/trash';
import CheckCheck from 'lucide-react-native/icons/check-check';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolate,
  Easing as REasing,
} from 'react-native-reanimated';
import { useTheme } from '../store/themeStore';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useNotificationStore, AppNotification } from '../store/notificationStore';
import { useDailyBudgetStore, runWaterfall } from '../store/dailyBudgetStore';
import { useExpenseStore } from '../store/expenseStore';
import { useUndoDeleteStore } from '../store/undoDeleteStore';
import { UndoDeleteBar } from '../components/UndoDeleteBar';
import { budgetAlertView, inBudgetWords } from '../lib/budgetAlertView';
import { GradientIconBadge } from '../components/GradientIconBadge';
import { Spacing, FontSize, FontFamily, LineHeight, Motion, BorderRadius } from '../config/theme';
import { groupNotificationsByDate, stackRepeatedNotifications, stackCopy, notificationTimeLabel, datedCopy, isAlertType } from '../lib/notificationGroups';
import { ChevronRotator } from '../components/ui/ChevronRotator';

type Props = NativeStackScreenProps<RootStackParamList, 'Notifications'>;

const NotificationsEmptyState: React.FC<{
  reduceMotion: boolean;
}> = React.memo(({ reduceMotion }) => {
  const anim = useSharedValue(0);

  React.useEffect(() => {
    if (reduceMotion) {
      anim.value = 1;
      return;
    }
    anim.value = 0;
    anim.value = withTiming(1, {
      duration: Motion.duration.snappy,
      easing: REasing.bezier(0.23, 1, 0.32, 1),
    });
  }, [reduceMotion, anim]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: anim.value,
    transform: [{ scale: interpolate(anim.value, [0, 1], [0.96, 1]) }],
  }));

  return (
    <Animated.View style={[styles.emptyContainer, animatedStyle]}>
      <EmptyState
        icon={BellOff}
        title="No new notifications"
        subtitle="Budget updates, balance alerts, and savings celebrations will appear here."
      />
    </Animated.View>
  );
});

export const NotificationsScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const reduceMotion = useReduceMotion();

  const allNotifications = useNotificationStore((s) => s.notifications);
  const removeNotifications = useNotificationStore((s) => s.removeNotifications);
  // Clear all has no dialog: the list hides at once and the real clear waits in the Undo bar.
  const [clearing, setClearing] = React.useState<{ id: string; ids: string[] } | null>(null);
  const isClearing = useUndoDeleteStore((s) => !!clearing && s.hiddenIds.includes(clearing.id));
  const notifications = React.useMemo(
    () => (isClearing && clearing ? allNotifications.filter((n) => !clearing.ids.includes(n.id)) : allNotifications),
    [allNotifications, clearing, isClearing]
  );
  const clearAll = () => {
    const ids = notifications.map((n) => n.id);
    const id = `clear_notifications_${Date.now()}`;
    setClearing({ id, ids });
    useUndoDeleteStore.getState().schedule({
      id,
      message: ids.length === 1 ? '1 notification cleared.' : `${ids.length} notifications cleared.`,
      commit: async () => removeNotifications(ids),
    });
  };
  // Leaving the page or the app ends the Undo time, so the cleared list never comes back.
  useFocusEffect(
    React.useCallback(() => {
      const finish = () => void useUndoDeleteStore.getState().flush();
      const sub = AppState.addEventListener('change', (st) => {
        if (st !== 'active') finish();
      });
      return () => {
        sub.remove();
        finish();
      };
    }, [])
  );

  // Budget alerts show the amounts of now, from the same data as the Savings history (see budgetAlertView).
  const expenses = useExpenseStore((s) => s.expenses);
  const dailyRecords = useDailyBudgetStore((s) => s.dailyRecords);
  const budgetPeriods = useDailyBudgetStore((s) => s.budgetPeriods);
  const gullakDeposits = useDailyBudgetStore((s) => s.gullakDeposits);
  const planChanges = useDailyBudgetStore((s) => s.planChanges);
  const alertMoney = React.useMemo(
    () => (expenses.length > 0 ? { dailyRecords, budgetPeriods, waterfall: runWaterfall() } : null),
    [expenses, dailyRecords, budgetPeriods, gullakDeposits, planChanges]
  );

  const markAsRead = useNotificationStore((s) => s.markAsRead);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);
  // Sections like the Ledger: TODAY / YESTERDAY / THIS WEEK / THIS MONTH / month names, each in one card.
  // Newest first by send time: a tray message saved into the bell later keeps its own day.
  const groups = React.useMemo(
    () => groupNotificationsByDate([...notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), new Date()),
    [notifications]
  );
  // Daily "₹X added to your Gullak" messages fold into one row per section (3+); a tap opens them.
  const [openStacks, setOpenStacks] = React.useState<Set<string>>(() => new Set());
  const toggleStack = React.useCallback((key: string) => {
    setOpenStacks((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const getIcon = (type: AppNotification['type'], iconColor = '#1A2B4C') => {
    switch (type) {
      case 'budget_exceeded':
        return <AlertCircle size={20} color={iconColor} strokeWidth={2.2} />;
      case 'budget_warning':
        return <AlertTriangle size={20} color={iconColor} strokeWidth={2.2} />;
      case 'savings_rollover':
      case 'gullak_reward':
        return <PiggyBankCoinIcon size={20} color={iconColor} />;
      case 'weekly_recap':
      case 'monthly_recap':
        return <CalendarDays size={20} color={iconColor} strokeWidth={2.2} />;
      case 'daily_reminder':
      case 'pure_deficit_balanced':
      case 'carry_cover':
        return <Coins size={20} color={iconColor} strokeWidth={2.2} />;
      case 'autolog_digest':
        return <Zap size={20} color={iconColor} strokeWidth={2.2} />;
      default:
        return <Bell size={20} color={iconColor} strokeWidth={2.2} />;
    }
  };

  const getIconBg = (type: AppNotification['type']) => {
    switch (type) {
      case 'budget_exceeded':
        return '#FF857A';
      case 'budget_warning':
        return '#F4A460';
      case 'savings_rollover':
      case 'gullak_reward':
        return '#ADEBB3';
      case 'weekly_recap':
      case 'monthly_recap':
      case 'pure_deficit_balanced':
      case 'carry_cover':
      case 'autolog_digest':
        return '#B8D4F4';
      case 'daily_reminder':
        return '#EBAEE6';
      default:
        return '#FFD3AC';
    }
  };

  const handleNotificationPress = (notif: AppNotification) => {
    markAsRead(notif.id);
    if (notif.type === 'weekly_recap' || notif.type === 'monthly_recap') {
      navigation.navigate('AppTabs', { screen: 'Insights' });
      return;
    }
    if (notif.type === 'carry_cover') {
      navigation.navigate('AppTabs', { screen: 'Home' });
      return;
    }
    if (notif.type === 'autolog_digest') {
      navigation.navigate('AutoLogCenter');
      return;
    }
    const isBudgetAlert = notif.type === 'budget_warning' || notif.type === 'budget_exceeded';
    if (isBudgetAlert && notif.data?.date) {
      navigation.navigate('AppTabs', { screen: 'History', params: { targetDate: notif.data.date } });
      return;
    }
    if (
      isBudgetAlert ||
      notif.type === 'savings_rollover' ||
      notif.type === 'gullak_reward' ||
      notif.type === 'daily_reminder' ||
      notif.data?.screen === 'Savings'
    ) {
      const isBudgetModeEnabled = useDailyBudgetStore.getState().isBudgetModeEnabled;
      if (!isBudgetModeEnabled || notif.type === 'daily_reminder') {
        navigation.navigate('AppTabs', { screen: 'Home' });
      } else {
        navigation.navigate('Savings' as any);
      }
    }
  };

  const renderRow = (n: AppNotification, isLast: boolean) => {
    const now = new Date();
    const timeAgo = notificationTimeLabel(n.createdAt, now);
    const isBudgetAlert = n.type === 'budget_exceeded' || n.type === 'budget_warning';
    const view = isBudgetAlert ? budgetAlertView(n, alertMoney) : { title: n.title, message: n.type === 'savings_rollover' ? inBudgetWords(n.message) : n.message, isSerious: false };
    const badgeColor = getIconBg(isBudgetAlert && !view.isSerious ? 'budget_warning' : n.type);
    return (
      <PressableOpacity
        key={n.id}
        style={[
          styles.notifRow,
          {
            borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
            borderBottomColor: colors.borderSubtle,
          },
        ]}
        activeOpacity={0.7}
        onPress={() => handleNotificationPress(n)}
      >
        <GradientIconBadge size={44} color={badgeColor} isDark={isDark}>
          {({ iconColor }) => getIcon(n.type, iconColor)}
        </GradientIconBadge>

        <View style={styles.notifContent}>
          <View style={styles.notifTitleRow}>
            <Text
              style={[
                styles.notifTitle,
                {
                  color: colors.textPrimary,
                  fontFamily: FontFamily.semibold,
                },
              ]}
              numberOfLines={2}
            >
              {datedCopy(view.title, n.createdAt, now)}
            </Text>
            <View style={styles.notifRightMeta}>
              <Text style={[styles.notifTime, { color: colors.textMuted }]}>
                {timeAgo}
              </Text>
              {!n.read && isAlertType(n.type) && (
                <View
                  style={[
                    styles.unreadDot,
                    { backgroundColor: isDark ? colors.mintGreen : colors.mintGreenDark },
                  ]}
                />
              )}
            </View>
          </View>

          <Text
            style={[
              styles.notifMessage,
              { color: colors.textSecondary, fontFamily: FontFamily.medium },
            ]}
          >
            {datedCopy(view.message, n.createdAt, now)}
          </Text>
        </View>
      </PressableOpacity>
    );
  };

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom + Spacing.block,
          backgroundColor: colors.background,
        },
      ]}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Header */}
      <ScreenHeader
        title="Notifications"
        right={notifications.length > 0 ? (
          <>
            {notifications.some((n) => !n.read) ? (
              <PressableOpacity activeOpacity={PRESS_DIM_OPACITY} accessibilityRole="button" accessibilityLabel="Mark all as read" onPress={markAllAsRead} hitSlop={12}>
                <CheckCheck size={20} color={colors.textSecondary} />
              </PressableOpacity>
            ) : null}
            <PressableOpacity activeOpacity={PRESS_DIM_OPACITY} accessibilityRole="button" accessibilityLabel="Clear all notifications" onPress={clearAll} hitSlop={12}>
              <Trash2 size={20} color={colors.textSecondary} />
            </PressableOpacity>
          </>
        ) : null}
      />

      {/* Content */}
      {notifications.length === 0 ? (
        <NotificationsEmptyState reduceMotion={reduceMotion} />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {groups.map((group) => (
            <View key={group.key} style={styles.group}>
              <Text style={[styles.groupLabel, { color: colors.textSecondary }]} accessibilityRole="header">
                {group.label}
              </Text>
              <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}>
                {stackRepeatedNotifications(group.items).map((entry, entryIndex, entries) => {
                  const isLastEntry = entryIndex === entries.length - 1;
                  if (entry.kind === 'single') return renderRow(entry.item, isLastEntry);
                  const isOpen = openStacks.has(entry.key);
                  const newest = entry.items[0];
                  const stack = stackCopy(entry.items);
                  return (
                    <View key={entry.key}>
                      <PressableOpacity
                        style={[
                          styles.notifRow,
                          {
                            borderBottomWidth: isLastEntry && !isOpen ? 0 : StyleSheet.hairlineWidth,
                            borderBottomColor: colors.borderSubtle,
                          },
                        ]}
                        activeOpacity={PRESS_DIM_OPACITY}
                        onPress={() => toggleStack(entry.key)}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: isOpen }}
                        accessibilityLabel={`${stack.title}, ${stack.detail}`}
                      >
                        <GradientIconBadge size={44} color={getIconBg(newest.type)} isDark={isDark}>
                          {({ iconColor }) => getIcon(newest.type, iconColor)}
                        </GradientIconBadge>
                        <View style={styles.notifContent}>
                          <View style={styles.notifTitleRow}>
                            <Text
                              style={[
                                styles.notifTitle,
                                { color: colors.textPrimary, fontFamily: FontFamily.semibold },
                              ]}
                              numberOfLines={2}
                            >
                              {stack.title}
                            </Text>
                            <View style={styles.notifRightMeta}>
                              <ChevronRotator isOpen={isOpen} color={colors.textMuted} reduceMotion={reduceMotion} />
                            </View>
                          </View>
                          <Text style={[styles.notifMessage, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}>
                            {stack.detail}
                          </Text>
                        </View>
                      </PressableOpacity>
                      {isOpen ? entry.items.map((n, i) => renderRow(n, isLastEntry && i === entry.items.length - 1)) : null}
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
      <UndoDeleteBar bottom={insets.bottom + Spacing.block} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.gutter,
    paddingTop: Spacing.element,
    paddingBottom: 30,
    gap: Spacing.block,
  },
  group: {
    gap: Spacing.element,
  },
  groupLabel: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
    paddingHorizontal: Spacing.micro,
  },
  groupCard: {
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: Spacing.row,
    paddingHorizontal: Spacing.block,
  },
  notifIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  notifContent: {
    flex: 1,
    marginLeft: 14,
    justifyContent: 'center',
  },
  notifTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  notifTitle: {
    fontSize: FontSize.body,
    lineHeight: LineHeight.body,
    letterSpacing: -0.2,
    flex: 1,
    marginRight: 10,
  },
  notifRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 6,
  },
  notifMessage: {
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
  },
  notifTime: {
    fontSize: 12,
    fontFamily: FontFamily.medium,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.section,
    paddingBottom: 40,
  },
});
