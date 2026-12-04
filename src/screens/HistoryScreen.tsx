import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { View, Text, TextInput, LayoutChangeEvent, Alert, AppState, ScrollView, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import type { FlashListRef } from '@shopify/flash-list';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppRefreshControl } from '../components/AppRefreshControl';
import { usePullRefresh } from '../hooks/usePullRefresh';
import { StatusBar } from 'expo-status-bar';
import { AmbientBackground } from '../components/AmbientBackground';
import { useFocusEffect, useScrollToTop } from '@react-navigation/native';
import { useNavBarContentInset } from '../hooks/useNavBarMetrics';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useExpenseStore, Expense } from '../store/expenseStore';
import { useUndoDeleteStore } from '../store/undoDeleteStore';
import { UndoDeleteBar } from '../components/UndoDeleteBar';
import { useCategoryStore, Category } from '../store/categoryStore';
import { useDailyBudgetStore, GullakDeposit } from '../store/dailyBudgetStore';
import Search from 'lucide-react-native/icons/search';
import Receipt from 'lucide-react-native/icons/receipt';
import SearchX from 'lucide-react-native/icons/search-x';
import FilterX from 'lucide-react-native/icons/funnel-x';
import ListFilter from 'lucide-react-native/icons/list-filter';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import X from 'lucide-react-native/icons/x';
import { BouncyCategoryFilter } from '../components/BouncyCategoryFilter';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { isAfter } from 'date-fns/isAfter';
import { addDays } from 'date-fns/addDays';
import * as Haptics from 'expo-haptics';
import { TabParamList, RootStackParamList } from '../types';
import { checkExpenseRemoval, checkDepositRemoval, depositRemovedMessage } from '../lib/removalCheck';
import { formatCurrency } from '../lib/formatters';
import { isCountedIncome, isCountedExpense } from '../lib/transactionUtils';
import { useScrollDirection } from '../hooks/useScrollDirection';
import { useTheme } from '../store/themeStore';
import { Spacing, FontFamily, Motion } from '../config/theme';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolate,
  Easing as REasing,
  Extrapolation,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReduceMotion } from '../hooks/useReduceMotion';

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, 'History'>,
  NativeStackScreenProps<RootStackParamList>
>;

export type { HistoryItem } from '../lib/historyRows';
type Section = HistorySection;

import { buildHistoryRows, buildHeaderRowIndexes, historyMonths, historyResultLine, monthSectionIndex } from '../lib/historyRows';
import type { HistoryItem, HistoryRow, HistorySection } from '../lib/historyRows';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { styles, SEARCH_CONTAINER_HEIGHT, EMPTY_STATE_TOP_MARGIN } from './HistoryScreen.styles';
import { TransactionRowItem, GullakRowItem } from './history/HistoryRows';
import { EmptyStateView } from './history/HistoryEmptyState';
import { HistoryFilterSheet } from './history/HistoryFilterSheet';
import { HistoryMonthSheet } from './history/HistoryMonthSheet';
import { TourTarget } from '../components/tour/TourTarget';
import { HistoryFilters, NO_FILTERS, activeFilterChips, applyHistoryFilters } from '../lib/historyFilters';
import { getDateHeaderTitle, historyKeyExtractor, historyItemType, monthShortTitle, monthTitle } from './history/historyHelpers';

const SEARCH_SECTION_HEIGHT = Spacing.block + SEARCH_CONTAINER_HEIGHT + (Spacing.element * 2);

export const HistoryScreen: React.FC<Props> = ({ navigation, route }) => {
  const expenses = useExpenseStore((s) => s.expenses);
  const fetchExpenses = useExpenseStore((s) => s.fetchExpenses);
  const deleteExpense = useExpenseStore((s) => s.deleteExpense);
  const categories = useCategoryStore((s) => s.categories);
  const fetchCategories = useCategoryStore((s) => s.fetchCategories);
  const gullakDeposits = useDailyBudgetStore((s) => s.gullakDeposits);
  const removeGullakDeposit = useDailyBudgetStore((s) => s.removeGullakDeposit);
  const isBudgetModeEnabled = useDailyBudgetStore((s) => s.isBudgetModeEnabled);
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  // Bottom padding follows the responsive nav bar.
  const navBarInset = useNavBarContentInset();
  const handleScroll = useScrollDirection();
  const reduceMotion = useReduceMotion();

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [searchMounted, setSearchMounted] = useState(isSearchVisible);
  const searchProgress = useSharedValue(isSearchVisible ? 1 : 0);

  useEffect(() => {
    if (isSearchVisible) {
      setSearchMounted(true);
      if (reduceMotion) {
        searchProgress.value = 1;
      } else {
        searchProgress.value = withTiming(1, {
          duration: Motion.duration.snappy,
          easing: REasing.bezier(0.23, 1, 0.32, 1),
        });
      }
    } else {
      if (reduceMotion) {
        searchProgress.value = 0;
        setSearchMounted(false);
      } else {
        searchProgress.value = withTiming(
          0,
          {
            duration: Motion.duration.snappy,
            easing: REasing.bezier(0.23, 1, 0.32, 1),
          },
          (finished) => {
            'worklet';
            if (finished) {
              scheduleOnRN(setSearchMounted, false);
            }
          }
        );
      }
    }
  }, [isSearchVisible, reduceMotion, searchProgress]);

  const searchContainerAnimatedStyle = useAnimatedStyle(() => ({
    height: searchProgress.value * SEARCH_SECTION_HEIGHT,
    overflow: 'hidden' as const,
  }));

  const searchContentAnimatedStyle = useAnimatedStyle(() => ({
    opacity: searchProgress.value,
    transform: [
      {
        translateY: interpolate(searchProgress.value, [0, 1], [-8, 0], Extrapolation.CLAMP),
      },
    ],
  }));
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [filters, setFilters] = useState<HistoryFilters>(NO_FILTERS);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const filterChips = useMemo(() => activeFilterChips(filters), [filters]);
  const listRef = useRef<FlashListRef<HistoryRow>>(null);
  // Tapping the active History tab scrolls the list back to the top.
  const scrollToTopRef = useRef({
    scrollToTop: () => {
      try {
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
      } catch {
        // List not ready / empty: nothing to scroll.
      }
    },
  });
  useScrollToTop(scrollToTopRef);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Progressive section pagination: bounds initial mount to 4 days (sections),
  // expandable via "See More" button to eliminate Main UI thread frame drops
  const INITIAL_SECTION_COUNT = 4;
  const PAGE_SIZE_SECTIONS = 4;
  const [visibleSectionCount, setVisibleSectionCount] = useState(INITIAL_SECTION_COUNT);
  // Month of the row at the top of the list ('' = the first month of the list).
  const [topMonth, setTopMonth] = useState('');

  // Batched category filter change inside startTransition to prevent multi-pass layout churn
  const handleCategoryChange = useCallback((id: string | null) => {
    if (typeof React.startTransition === 'function') {
      React.startTransition(() => {
        setVisibleSectionCount(INITIAL_SECTION_COUNT);
        setSelectedCategoryId(id);
      });
    } else {
      setVisibleSectionCount(INITIAL_SECTION_COUNT);
      setSelectedCategoryId(id);
    }
  }, []);

  const applyFilters = useCallback((next: HistoryFilters) => {
    setIsFilterSheetOpen(false);
    setFilters(next);
    scrollToTopRef.current.scrollToTop();
  }, []);

  // Reset pagination window whenever category or search filter changes
  useEffect(() => {
    setVisibleSectionCount(INITIAL_SECTION_COUNT);
    setTopMonth('');
  }, [selectedCategoryId, searchQuery, filters]);

  const lastFetchTime = useRef<number>(0);

  const loadData = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastFetchTime.current < 60_000) {
      return;
    }
    lastFetchTime.current = now;
    await Promise.all([fetchExpenses(), fetchCategories()]);
  }, [fetchExpenses, fetchCategories]);

  useFocusEffect(
    useCallback(() => {
      loadData(false);
    }, [loadData]),
  );

  const refreshWork = useCallback(async () => {
    await loadData(true);
  }, [loadData]);
  const { refreshing, onRefresh } = usePullRefresh(refreshWork);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach(c => map.set(c.id, c));
    return map;
  }, [categories]);

  const categoryFilterOptions = useMemo(
    () => [{ id: null, name: 'All' }, ...categories],
    [categories]
  );

  // Pre-grouped sections for "All" transactions + Gullak deposits.
  // Memoized strictly on [expenses, gullakDeposits, categoryMap, isBudgetModeEnabled].
  // Switching to "All" category becomes an instantaneous O(1) cache read with ZERO JS thread looping!
  const allUnfilteredSections = useMemo<Section[]>(() => {
    const filteredDeposits = !isBudgetModeEnabled ? [] : gullakDeposits;
    const grouped: Record<string, HistoryItem[]> = {};
    const spentTotals: Record<string, number> = {};
    const incomeTotals: Record<string, number> = {};

    expenses.forEach((expense) => {
      const dateKey = expense.expense_date?.split('T')[0]?.trim() || '';
      if (!dateKey) return;
      (grouped[dateKey] ??= []).push({
        kind: 'expense',
        data: expense,
        date: dateKey,
        created_at: expense.created_at || '',
      });

      if (isCountedIncome(expense)) {
        incomeTotals[dateKey] = (incomeTotals[dateKey] || 0) + expense.amount;
      } else if (isCountedExpense(expense)) {
        spentTotals[dateKey] = (spentTotals[dateKey] || 0) + expense.amount;
      }
    });

    filteredDeposits.forEach((deposit) => {
      const dateKey = deposit.date?.split('T')[0]?.trim() || '';
      if (!dateKey) return;
      (grouped[dateKey] ??= []).push({
        kind: 'gullak',
        data: deposit,
        date: dateKey,
        created_at: deposit.created_at || '',
      });

      if (deposit.source === 'external') {
        incomeTotals[dateKey] = (incomeTotals[dateKey] || 0) + deposit.amount;
      }
    });

    const todayKey = format(new Date(), 'yyyy-MM-dd');
    const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

    return sortedDates.map((dateStr) => {
      const title = getDateHeaderTitle(dateStr, todayKey);

      const sortedData = grouped[dateStr].slice().sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      );

      return {
        title,
        dateStr,
        totalSpent: spentTotals[dateStr] || 0,
        totalIncome: incomeTotals[dateStr] || 0,
        data: sortedData,
      };
    });
  }, [expenses, gullakDeposits, categoryMap, isBudgetModeEnabled]);

  // Rows that match the category pill, the search and the given filters. The filter sheet counts with it too.
  const matchRows = useCallback((withFilters: HistoryFilters) => {
    let filteredExpenses = expenses;
    let filteredDeposits = (!isBudgetModeEnabled || selectedCategoryId) ? [] : gullakDeposits;

    if (selectedCategoryId) {
      filteredExpenses = filteredExpenses.filter((e) => e.category_id === selectedCategoryId);
    }

    if (debouncedQuery.trim()) {
      const lowerQuery = debouncedQuery.toLowerCase();
      filteredExpenses = filteredExpenses.filter((e) => {
        const category = e.category_id ? categoryMap.get(e.category_id) : undefined;
        const categoryName = category?.name?.toLowerCase() || (e.type === 'income' ? 'money added' : '');
        const note = e.note?.toLowerCase() || '';
        const amountStr = e.amount?.toString() || '';
        const payment = e.payment_mode?.toLowerCase() || '';
        return categoryName.includes(lowerQuery) || note.includes(lowerQuery) || amountStr.includes(lowerQuery) || payment.includes(lowerQuery);
      });

      filteredDeposits = filteredDeposits.filter((d) => {
        const note = (d.note || '').toLowerCase();
        const amountStr = d.amount.toString();
        const sourceStr = d.source === 'income' ? 'from income' : 'external deposit';
        return 'gullak'.includes(lowerQuery) || 'deposit'.includes(lowerQuery) || note.includes(lowerQuery) || amountStr.includes(lowerQuery) || sourceStr.includes(lowerQuery);
      });
    }

    return applyHistoryFilters(filteredExpenses, filteredDeposits, withFilters, format(new Date(), 'yyyy-MM-dd'));
  }, [expenses, gullakDeposits, categoryMap, selectedCategoryId, debouncedQuery, isBudgetModeEnabled]);

  const countMatches = useCallback((withFilters: HistoryFilters) => {
    const match = matchRows(withFilters);
    return match.expenses.length + match.deposits.length;
  }, [matchRows]);

  const filteredAndGroupedExpenses = useMemo<Section[]>(() => {
    // Fast path: When showing "All" without search filter, return pre-computed cached sections directly
    if (!selectedCategoryId && !debouncedQuery.trim() && filterChips.length === 0) {
      return allUnfilteredSections;
    }

    const { expenses: filteredExpenses, deposits: filteredDeposits } = matchRows(filters);

    const grouped: Record<string, HistoryItem[]> = {};
    const spentTotals: Record<string, number> = {};
    const incomeTotals: Record<string, number> = {};

    filteredExpenses.forEach((expense) => {
      const dateKey = expense.expense_date?.split('T')[0]?.trim() || '';
      if (!dateKey) return;
      (grouped[dateKey] ??= []).push({
        kind: 'expense',
        data: expense,
        date: dateKey,
        created_at: expense.created_at || '',
      });

      if (isCountedIncome(expense)) {
        incomeTotals[dateKey] = (incomeTotals[dateKey] || 0) + expense.amount;
      } else if (isCountedExpense(expense)) {
        spentTotals[dateKey] = (spentTotals[dateKey] || 0) + expense.amount;
      }
    });

    filteredDeposits.forEach((deposit) => {
      const dateKey = deposit.date?.split('T')[0]?.trim() || '';
      if (!dateKey) return;
      (grouped[dateKey] ??= []).push({
        kind: 'gullak',
        data: deposit,
        date: dateKey,
        created_at: deposit.created_at || '',
      });

      if (deposit.source === 'external') {
        incomeTotals[dateKey] = (incomeTotals[dateKey] || 0) + deposit.amount;
      }
    });

    const todayKey = format(new Date(), 'yyyy-MM-dd');
    const direction = filters.oldestFirst ? -1 : 1;
    const sortedDates = Object.keys(grouped).sort((a, b) => direction * b.localeCompare(a));

    return sortedDates.map((dateStr) => {
      const title = getDateHeaderTitle(dateStr, todayKey);

      const sortedData = grouped[dateStr].slice().sort((a, b) =>
        direction * b.created_at.localeCompare(a.created_at)
      );

      return {
        title,
        dateStr,
        totalSpent: spentTotals[dateStr] || 0,
        totalIncome: incomeTotals[dateStr] || 0,
        data: sortedData,
      };
    });
  }, [allUnfilteredSections, matchRows, filters, filterChips, selectedCategoryId, debouncedQuery]);

  // Sliced sections for progressive rendering
  const displayedSections = useMemo(() => {
    if (filteredAndGroupedExpenses.length <= visibleSectionCount) {
      return filteredAndGroupedExpenses;
    }
    return filteredAndGroupedExpenses.slice(0, visibleSectionCount);
  }, [filteredAndGroupedExpenses, visibleSectionCount]);

  const hasMoreSections = filteredAndGroupedExpenses.length > visibleSectionCount;

  // Flat rows for FlashList. `displayedSections` is always a prefix of the full list of days, so the
  // header row index of day k is the same in the paginated rows and in the full list.
  const allRows = useMemo(() => buildHistoryRows(displayedSections), [displayedSections]);
  // Rows deleted via swipe stay out of the list while their delete waits in the Undo bar.
  const hiddenIds = useUndoDeleteStore((s) => s.hiddenIds);
  const scheduleRemoval = useUndoDeleteStore((s) => s.schedule);
  const rows = useMemo(
    () => (hiddenIds.length ? allRows.filter((r) => r.type === 'header' || !hiddenIds.includes(r.item.data.id)) : allRows),
    [allRows, hiddenIds]
  );
  const headerRowIndexBySection = useMemo(
    () => buildHeaderRowIndexes(filteredAndGroupedExpenses),
    [filteredAndGroupedExpenses]
  );
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const headerRowIndexRef = useRef(headerRowIndexBySection);
  headerRowIndexRef.current = headerRowIndexBySection;

  const handleSeeMore = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setVisibleSectionCount((prev) => prev + PAGE_SIZE_SECTIONS);
  }, []);

  const renderFooter = useCallback(() => {
    if (!hasMoreSections) return null;

    return (
      <PressableOpacity
        style={[
          styles.seeMoreBtn,
          {
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : colors.card,
            borderColor: colors.border,
          },
        ]}
        onPress={handleSeeMore}
        activeOpacity={0.7}
      >
        <Text style={[styles.seeMoreText, { color: colors.textPrimary }]}>
          See More
        </Text>
        <ChevronDown size={16} color={colors.textSecondary} />
      </PressableOpacity>
    );
  }, [hasMoreSections, isDark, colors, handleSeeMore]);

  const targetDate = route.params?.targetDate;
  const targetStartDate = route.params?.startDate;
  const targetEndDate = route.params?.endDate;

  // Day (section index) the date-jump wants to scroll to once its rows are mounted.
  const pendingScrollSectionRef = useRef<number | null>(null);
  const pendingScrollAttemptsRef = useRef(0);
  // A jump that could not finish in this time is dropped, so it can never fire later by surprise.
  const pendingScrollExpiresAtRef = useRef(0);
  const lastHandledKeyRef = useRef<string>('');

  const tryPendingScroll = useCallback(() => {
    const sectionIndex = pendingScrollSectionRef.current;
    if (sectionIndex === null) return;
    if (Date.now() > pendingScrollExpiresAtRef.current) {
      pendingScrollSectionRef.current = null;
      return;
    }
    const list = listRef.current;
    const rowIndex = headerRowIndexRef.current[sectionIndex];
    // Rows of that day are not mounted yet (See More window still growing): wait for the next rows update.
    if (!list || rowIndex === undefined || rowIndex >= rowsRef.current.length) return;
    pendingScrollSectionRef.current = null;
    try {
      list.scrollToIndex({ index: rowIndex, animated: true, viewPosition: 0 }).catch(() => {
        if (pendingScrollAttemptsRef.current < 20) {
          pendingScrollAttemptsRef.current += 1;
          pendingScrollSectionRef.current = sectionIndex;
          setTimeout(tryPendingScroll, 80);
        }
      });
    } catch {
      if (pendingScrollAttemptsRef.current < 20) {
        pendingScrollAttemptsRef.current += 1;
        pendingScrollSectionRef.current = sectionIndex;
        setTimeout(tryPendingScroll, 80);
      }
    }
  }, []);

  // When the visible window grows to include the jump target, finish the scroll.
  useEffect(() => {
    if (pendingScrollSectionRef.current === null) return;
    const timer = setTimeout(tryPendingScroll, 60);
    return () => clearTimeout(timer);
  }, [rows, tryPendingScroll]);

  // Month button in the header: it names the month at the top of the list and jumps to any month with entries.
  const months = useMemo(() => historyMonths(filteredAndGroupedExpenses), [filteredAndGroupedExpenses]);
  const shownMonth = months.some((m) => m.key === topMonth) ? topMonth : months[0]?.key;
  const [isMonthSheetOpen, setIsMonthSheetOpen] = useState(false);
  // The top row decides the month. At the very top of the list it is always the first month.
  // Read when a scroll comes to rest, so the screen does not re-render while the list moves.
  const readTopMonth = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = e.nativeEvent.contentOffset.y > 0 ? listRef.current?.getFirstVisibleIndex?.() ?? -1 : -1;
    const row = rowsRef.current[index];
    setTopMonth(row ? (row.type === 'header' ? row.section.dateStr : row.item.date).slice(0, 7) : '');
  }, []);

  const jumpToMonth = useCallback((monthKey: string) => {
    setIsMonthSheetOpen(false);
    const index = monthSectionIndex(filteredAndGroupedExpenses, monthKey);
    if (index < 0) return;
    // Enough days after the target to fill the screen, or the list stops before the target reaches the top.
    setVisibleSectionCount((prev) => Math.max(prev, index + 10));
    pendingScrollSectionRef.current = null;
    // Instant, and aimed twice: the second aim runs when the new rows are measured.
    const aim = () => {
      const row = headerRowIndexRef.current[index];
      if (row >= rowsRef.current.length) return;
      listRef.current?.scrollToIndex({ index: row, animated: false }).catch(() => {});
      setTopMonth(monthKey);
    };
    setTimeout(aim, 80);
    setTimeout(aim, 500);
  }, [filteredAndGroupedExpenses]);

  const isNarrowed = Boolean(selectedCategoryId || debouncedQuery.trim() || filterChips.length > 0);

  const filteredAndGroupedExpensesRef = useRef(filteredAndGroupedExpenses);
  useEffect(() => {
    filteredAndGroupedExpensesRef.current = filteredAndGroupedExpenses;
  }, [filteredAndGroupedExpenses]);

  // Reset handled key when user navigates away from History
  useEffect(() => {
    const unsub = navigation.addListener('blur', () => {
      lastHandledKeyRef.current = '';
    });
    return unsub;
  }, [navigation]);

  useEffect(() => {
    if (!targetDate && !targetStartDate) return;

    const targetKey = `${targetDate || ''}_${targetStartDate || ''}_${targetEndDate || ''}`;
    if (lastHandledKeyRef.current === targetKey) return;
    lastHandledKeyRef.current = targetKey;

    // Reset filters so the target transaction is visible
    setSearchQuery('');
    setSelectedCategoryId(null);
    setFilters(NO_FILTERS);

    const target = targetDate;
    const start = targetStartDate;
    const end = targetEndDate;

    let attempts = 0;
    const maxAttempts = 20;

    const performScroll = () => {
      attempts++;
      const sections = filteredAndGroupedExpensesRef.current;
      if (!listRef.current || !sections || sections.length === 0) {
        if (attempts < maxAttempts) {
          setTimeout(performScroll, 50);
        }
        return;
      }

      let targetIndex = -1;

      // 1. If start and end range is provided (e.g. 8 to 14, or 15 to 21):
      // Check each day starting from start in ascending order (e.g. 15, then 16, 17... 21)
      if (start && end) {
        let cur = parseISO(start);
        const endObj = parseISO(end);
        while (!isAfter(cur, endObj)) {
          const curStr = format(cur, 'yyyy-MM-dd');
          const idx = sections.findIndex((s) => s.dateStr === curStr);
          if (idx >= 0) {
            targetIndex = idx;
            break;
          }
          cur = addDays(cur, 1);
        }
      }

      // 2. If not found by range, try exact targetDate
      if (targetIndex < 0 && target) {
        targetIndex = sections.findIndex((s) => s.dateStr === target);
      }

      // 3. Fallback: closest section by date
      if (targetIndex < 0 && target) {
        let minDiff = Infinity;
        let bestIndex = -1;
        const targetTime = parseISO(target).getTime();

        sections.forEach((s, idx) => {
          const sTime = parseISO(s.dateStr).getTime();
          const diff = Math.abs(sTime - targetTime);
          if (diff < minDiff) {
            minDiff = diff;
            bestIndex = idx;
          }
        });
        targetIndex = bestIndex;
      }

      if (targetIndex >= 0) {
        // Expand visible sections window so the target section is mounted before scrolling
        setVisibleSectionCount((prev) => Math.max(prev, targetIndex + 5));
      }

      if (targetIndex >= 0 && listRef.current) {
        pendingScrollSectionRef.current = targetIndex;
        pendingScrollAttemptsRef.current = 0;
        pendingScrollExpiresAtRef.current = Date.now() + 4000;
        tryPendingScroll();
      }
    };

    const timer = setTimeout(performScroll, 120);

    return () => {
      clearTimeout(timer);
    };
  }, [targetDate, targetStartDate, targetEndDate, tryPendingScroll]);

  const renderSectionHeader = useCallback(({ section }: { section: Section }) => {
    let text = '';
    let isIncomeOnly = false;
    if (section.totalSpent > 0 && section.totalIncome > 0) {
      text = `−${formatCurrency(section.totalSpent)}   +${formatCurrency(section.totalIncome)}`;
    } else if (section.totalSpent > 0) {
      text = `−${formatCurrency(section.totalSpent)}`;
    } else if (section.totalIncome > 0) {
      text = `+${formatCurrency(section.totalIncome)}`;
      isIncomeOnly = true;
    } else {
      text = `₹0`;
    }

    return (
      <View style={styles.sectionHeader}>
        <Text
          style={[styles.sectionTitle, { color: colors.textMuted, fontFamily: FontFamily.semibold }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {section.title}
        </Text>
        <Text
          style={[
            styles.sectionTotal,
            {
              color: isIncomeOnly
                ? colors.mintText
                : colors.textMuted,
              fontFamily: FontFamily.semibold,
            },
          ]}
          numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
        >
          {text}
        </Text>
      </View>
    );
  }, [colors, isDark]);

  // Leaving the app inside the Undo window commits the waiting delete now (JS timers may pause in the background).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') void useUndoDeleteStore.getState().flush();
    });
    return () => sub.remove();
  }, []);

  const handleItemPress = useCallback((expenseId: string) => {
    navigation.navigate('ExpenseDetail', { expenseId });
  }, [navigation]);

  const handleGullakPress = useCallback((depositId: string) => {
    navigation.navigate('GullakDepositDetail', { depositId });
  }, [navigation]);

  // Swipe-delete has no dialog: the row animates out, the real delete waits in the Undo bar (undoDeleteStore).
  // The money check runs before the animation (blocked = row stays) and again when the delete is committed.
  const requestDeleteExpense = useCallback((expense: Expense): boolean => {
    const money = checkExpenseRemoval(expense.id, useExpenseStore.getState().expenses);
    if (money.blocked) {
      Alert.alert('Add Income First', money.blocked);
      return false;
    }
    return true;
  }, []);

  const handleDeleteExpense = useCallback((expense: Expense) => {
    setActiveSwipeId(null);
    const money = checkExpenseRemoval(expense.id, useExpenseStore.getState().expenses);
    scheduleRemoval({
      id: expense.id,
      message: `Deleted ${formatCurrency(expense.amount)}.${money.warning}`,
      commit: async () => {
        const again = checkExpenseRemoval(expense.id, useExpenseStore.getState().expenses);
        if (again.blocked) {
          Alert.alert('Could not delete', `${again.blocked} The item is back in your list.`);
          return;
        }
        await deleteExpense(expense.id);
        useDailyBudgetStore.getState().syncWithExpenses(useExpenseStore.getState().expenses);
      },
    });
  }, [deleteExpense, scheduleRemoval]);

  const requestDeleteGullak = useCallback((deposit: GullakDeposit): boolean => {
    const money = checkDepositRemoval(deposit.id);
    if (money.blocked) {
      Alert.alert('Add Income First', money.blocked);
      return false;
    }
    return true;
  }, []);

  const handleDeleteGullak = useCallback((deposit: GullakDeposit) => {
    setActiveSwipeId(null);
    scheduleRemoval({
      id: deposit.id,
      message: depositRemovedMessage(deposit),
      commit: async () => {
        const again = checkDepositRemoval(deposit.id);
        if (again.blocked) {
          Alert.alert('Could not delete', `${again.blocked} The item is back in your list.`);
          return;
        }
        await removeGullakDeposit(deposit.id);
      },
    });
  }, [removeGullakDeposit, scheduleRemoval]);

  const [activeSwipeId, setActiveSwipeId] = useState<string | null>(null);

  const handleSwipeOpen = useCallback((id: string) => {
    setActiveSwipeId(id);
  }, []);

  const handleSwipeClose = useCallback((id: string) => {
    setActiveSwipeId((current) => (current === id ? null : current));
  }, []);

  const renderItem = useCallback(({ item }: { item: HistoryItem }) => {
    if (item.kind === 'gullak') {
      const depositId = item.data.id;
      return (
        <GullakRowItem
          item={item.data}
          onPress={handleGullakPress}
          onDelete={handleDeleteGullak}
          onDeleteRequest={requestDeleteGullak}
          colors={colors}
          isOpen={activeSwipeId === depositId}
          onSwipeOpen={handleSwipeOpen}
          onSwipeClose={handleSwipeClose}
        />
      );
    }
    const expenseId = item.data.id;
    return (
      <TransactionRowItem
        item={item.data}
        category={item.data.category_id ? categoryMap.get(item.data.category_id) : undefined}
        onPress={handleItemPress}
        onDelete={handleDeleteExpense}
        onDeleteRequest={requestDeleteExpense}
        colors={colors}
        isOpen={activeSwipeId === expenseId}
        onSwipeOpen={handleSwipeOpen}
        onSwipeClose={handleSwipeClose}
      />
    );
  }, [
    categoryMap,
    handleItemPress,
    handleDeleteExpense,
    requestDeleteExpense,
    handleGullakPress,
    handleDeleteGullak,
    requestDeleteGullak,
    colors,
    activeSwipeId,
    handleSwipeOpen,
    handleSwipeClose,
  ]);

  const renderRow = useCallback(({ item: row }: { item: HistoryRow }) => {
    if (row.type === 'header') return renderSectionHeader({ section: row.section });
    return renderItem({ item: row.item });
  }, [renderSectionHeader, renderItem]);

  // Rows only re-render when data or this value changes, so list every non-data input of renderRow.
  const listBaseExtraData = useMemo(() => ({ colors, isDark, categoryMap }), [colors, isDark, categoryMap]);
  const listExtraData = useMemo(
    () => ({ ...listBaseExtraData, activeSwipeId }),
    [listBaseExtraData, activeSwipeId]
  );

  // The empty state used to fill the list through flexGrow on the content container, which FlashList
  // does not support. Give it the same height by measuring the list area instead.
  const [listHeight, setListHeight] = useState(0);
  const handleListLayout = useCallback((e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    setListHeight((prev) => (prev === h ? prev : h));
  }, []);

  const renderEmptyState = useCallback(() => {
    let IconComponent = Receipt;
    let title = 'No transactions yet';
    let subtitle = 'Your expenses will appear here once you add them.';
    let actionButton: { label: string; onPress: () => void } | undefined = undefined;

    if (filterChips.length > 0) {
      IconComponent = FilterX;
      title = 'No matching transactions';
      subtitle = 'Nothing fits all your filters. Remove one, or clear them all.';
      actionButton = {
        label: 'Clear Filters',
        onPress: () => setFilters(NO_FILTERS),
      };
    } else if (debouncedQuery.trim()) {
      IconComponent = SearchX;
      title = 'No matching transactions';
      subtitle = `We couldn't find any expenses matching "${debouncedQuery.trim()}". Check spelling or clear your search.`;
      actionButton = {
        label: 'Clear Search',
        onPress: () => setSearchQuery(''),
      };
    } else if (selectedCategoryId) {
      const catName = categoryMap.get(selectedCategoryId)?.name || 'this category';
      IconComponent = FilterX;
      title = `No Expenses in ${catName}`;
      subtitle = 'Transactions in this category will appear here.';
      actionButton = {
        label: 'Show All',
        onPress: () => setSelectedCategoryId(null),
      };
    }

    return (
      <EmptyStateView
        IconComponent={IconComponent}
        title={title}
        subtitle={subtitle}
        style={{ minHeight: Math.max(0, listHeight - navBarInset - EMPTY_STATE_TOP_MARGIN) }}
        isReady={listHeight > 0}
        reduceMotion={reduceMotion}
        actionButton={actionButton}
      />
    );
  }, [filterChips, debouncedQuery, selectedCategoryId, categoryMap, colors, listHeight, navBarInset, reduceMotion]);

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <AmbientBackground />
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.container}>

        {/* Header Row */}
        <View style={styles.header}>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.headerTitle, { color: colors.textPrimary, fontFamily: FontFamily.heading }]}>
            History
          </Text>
          <View style={styles.headerActions}>
            {shownMonth ? (
              <TourTarget id="history.month">
                <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
                  style={[styles.monthButton, { backgroundColor: colors.card, borderColor: colors.border }]}
                  onPress={() => setIsMonthSheetOpen(true)}
                  hitSlop={{ top: 6, bottom: 6 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Jump to month, showing ${monthTitle(shownMonth)}`}
                >
                  <Text style={[styles.monthButtonText, { color: colors.textPrimary }]} numberOfLines={1}>
                    {monthShortTitle(shownMonth)}
                  </Text>
                  <ChevronDown size={16} color={colors.textSecondary} style={styles.monthChevron} />
                </PressableOpacity>
              </TourTarget>
            ) : null}
            <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
              style={[styles.searchButton, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => setIsSearchVisible(!isSearchVisible)}
              accessible
              accessibilityRole="button"
              accessibilityLabel={isSearchVisible ? 'Close search' : 'Open search'}
            >
              <Search size={20} color={colors.textPrimary} />
            </PressableOpacity>
            <TourTarget id="history.filter">
              <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
                style={[
                  styles.searchButton,
                  filterChips.length > 0
                    ? { backgroundColor: colors.mintGreen, borderColor: colors.mintGreen }
                    : { backgroundColor: colors.card, borderColor: colors.border },
                ]}
                onPress={() => setIsFilterSheetOpen(true)}
                accessible
                accessibilityRole="button"
                accessibilityLabel={filterChips.length > 0 ? `Filters, ${filterChips.length} on` : 'Filters'}
              >
                <ListFilter size={20} color={filterChips.length > 0 ? colors.forestGreen : colors.textPrimary} />
              </PressableOpacity>
            </TourTarget>
          </View>
        </View>

        {/* Search Bar Accordion */}
        {searchMounted && (
          <Animated.View style={searchContainerAnimatedStyle}>
            <Animated.View style={[styles.searchInnerWrapper, searchContentAnimatedStyle]}>
              <View style={[styles.searchContainer, { backgroundColor: colors.inputBg }]}>
                <Search size={16} color={colors.textSecondary} />
                <TextInput
                  style={[styles.searchInput, { color: colors.textPrimary, fontFamily: FontFamily.medium }]}
                  placeholder="Search transactions..."
                  placeholderTextColor={colors.textMuted}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  autoFocus={isSearchVisible}
                  accessibilityLabel="Search transactions"
                  returnKeyType="search"
                  autoCorrect={false}
                  autoCapitalize="none"
                />
                {searchQuery.length > 0 && (
                  <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
                    onPress={() => setSearchQuery('')}
                    accessibilityRole="button"
                    accessibilityLabel="Clear search text"
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={styles.searchClearBtn}
                  >
                    <X size={16} color={colors.textSecondary} />
                  </PressableOpacity>
                )}
              </View>
            </Animated.View>
          </Animated.View>
        )}

        {/* Filter Pills — bouncy sliding pill */}
        <View style={styles.filterWrapper}>
          <BouncyCategoryFilter
            options={categoryFilterOptions}
            value={selectedCategoryId}
            onChange={handleCategoryChange}
            commitOnSettle
          />
        </View>

        {/* Filters that are on: tap one to remove it */}
        {filterChips.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.activeFilters}
            contentContainerStyle={styles.activeFiltersContent}
          >
            {filterChips.map((chip) => (
              <PressableOpacity
                key={chip.key}
                activeOpacity={PRESS_DIM_OPACITY}
                onPress={() => setFilters(chip.without)}
                hitSlop={{ top: 4, bottom: 4 }}
                accessibilityRole="button"
                accessibilityLabel={`Remove filter ${chip.label}`}
                style={[styles.activeFilter, { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle }]}
              >
                <Text style={[styles.activeFilterText, { color: colors.textPrimary }]}>{chip.label}</Text>
                <X size={14} color={colors.textSecondary} />
              </PressableOpacity>
            ))}
          </ScrollView>
        )}

        {/* What the search, category or filters add up to */}
        {isNarrowed && filteredAndGroupedExpenses.length > 0 && (
          <Text style={[styles.resultLine, { color: colors.textSecondary }]}>
            {historyResultLine(filteredAndGroupedExpenses)}
          </Text>
        )}

        {/* Transaction List */}
        <View style={styles.listArea} onLayout={handleListLayout}>
          <FlashList
            ref={listRef}
            data={rows}
            keyExtractor={historyKeyExtractor}
            getItemType={historyItemType}
            renderItem={renderRow}
            extraData={listExtraData}
            showsVerticalScrollIndicator={false}
            // Search keyboard open: the first tap opens the row (no extra tap just to close the keyboard),
            // and scrolling the list closes the keyboard.
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={
              // List starts below the fixed header + filters, so no status-bar offset here.
              <AppRefreshControl refreshing={refreshing} onRefresh={onRefresh} topOffset={0} />
            }
            contentContainerStyle={{ paddingBottom: navBarInset }}
            // A new transaction added at the very top must show up at the top (same as SectionList),
            // not push the list down to keep the old first row in place.
            maintainVisibleContentPosition={{ disabled: true }}
            onScroll={handleScroll}
            onScrollEndDrag={readTopMonth}
            onMomentumScrollEnd={readTopMonth}
            scrollEventThrottle={32}
            ListFooterComponent={renderFooter}
            ListEmptyComponent={renderEmptyState}
          />
        </View>

      </View>
      <UndoDeleteBar bottom={navBarInset + 8} />
      <HistoryMonthSheet
        visible={isMonthSheetOpen}
        months={months}
        selected={shownMonth}
        onSelect={jumpToMonth}
        onClose={() => setIsMonthSheetOpen(false)}
      />
      <HistoryFilterSheet
        visible={isFilterSheetOpen}
        filters={filters}
        countFor={countMatches}
        showGullak={isBudgetModeEnabled && !selectedCategoryId}
        onApply={applyFilters}
        onClose={() => setIsFilterSheetOpen(false)}
      />
    </View>
  );
};
