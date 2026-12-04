import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  LayoutAnimation,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { EmptyState } from '../components/ui/EmptyState';
import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import HelpCircle from 'lucide-react-native/icons/circle-question-mark';
import PiggyBank from 'lucide-react-native/icons/piggy-bank';
import Flame from 'lucide-react-native/icons/flame';
import Wallet from 'lucide-react-native/icons/wallet';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Calendar from 'lucide-react-native/icons/calendar';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import Zap from 'lucide-react-native/icons/zap';

import { Spacing, BorderRadius, FontSize, FontFamily, LineHeight, ControlHeight } from '../config/theme';
import { useTheme } from '../store/themeStore';
import { RootStackParamList } from '../types';
import { configureLayoutAnimation } from '../lib/animationUtils';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { BouncyCategoryFilter } from '../components/BouncyCategoryFilter';
import { ChevronRotator } from '../components/ui/ChevronRotator';
import { useReduceMotion } from '../hooks/useReduceMotion';

type Props = NativeStackScreenProps<RootStackParamList, 'Faq'>;
type Category = 'All' | 'Budget Modes' | 'Daily Budget' | 'Gullak & Savings' | 'Streak & Rules' | 'Income & Expenses' | 'Automatic Logging' | 'Offline & Privacy';

const CATEGORIES: Category[] = [
  'All', 'Budget Modes', 'Daily Budget', 'Gullak & Savings', 'Streak & Rules', 'Income & Expenses', 'Automatic Logging', 'Offline & Privacy',
];

const ICONS: Record<string, any> = {
  'Budget Modes': SlidersHorizontal,
  'Daily Budget': Calendar,
  'Gullak & Savings': PiggyBank,
  'Streak & Rules': Flame,
  'Income & Expenses': Wallet,
  'Automatic Logging': Zap,
  'Offline & Privacy': ShieldCheck,
};

const FAQ_DATA = [
  // Budget Modes
  ['bm_1', 'Budget Modes', 'What is Pure mode?',
   'Pure Mode only tracks spending and income, without budgets or Gullak. Day, Week and Month show that time only; All shows the money you have left. Switch in Profile.'],
  ['bm_2', 'Budget Modes', 'How do weekly and monthly budgets work?',
   'You set one budget for a week, Monday to Sunday, or for a calendar month. What you do not spend goes to your Gullak when it ends.'],
  ['bm_3', 'Budget Modes', 'When does money go to Gullak?',
   'When a budget ends: daily at midnight, weekly on Sunday night, monthly on the last day. You can also deposit from the Savings screen anytime.'],
  ['bm_4', 'Budget Modes', 'What happens when I change my budget type mid-week?',
   'The new budget starts tomorrow with its full amount. You choose: save the unspent money to Gullak, or carry it forward to pay part of the new budget.'],
  ['bm_5', 'Budget Modes', 'Is my Gullak safe if I turn Budget Mode off?',
   'Yes, it stays real money, only hidden. A weekly or monthly budget moves its leftover to Gullak at midnight. Spending more than your income in Pure Mode comes out of Gullak.'],

  // Daily Budget
  ['db_1', 'Daily Budget', 'When does my Daily Budget renew each day?',
   'Every midnight, even if you do not open the app. After 7 or more days away with nothing logged, Arthik asks if those days should count.'],
  ['db_2', 'Daily Budget', 'When does a changed Daily Budget take effect?',
   'Right away if nothing is spent today. Otherwise tomorrow at 12:00 AM.'],
  ['db_4', 'Daily Budget', 'What if I do not open the app for some days?',
   'Your budget still counts and unspent money goes to Gullak. After 7 or more days with no expense, you choose: save it, do not count those days, or add what you spent.'],
  ['db_3', 'Daily Budget', 'What happens if I spend less than my Daily Budget?',
   'The unspent money goes to your Gullak at midnight.'],

  // Gullak & Savings
  ['gs_1', 'Gullak & Savings', 'How does money get deposited into my Gullak?',
   'Automatically, when a budget ends with money left. Or by you, with "Deposit to Gullak" on the Savings screen.'],
  ['gs_2', 'Gullak & Savings', 'What happens if I overspend my Daily Budget?',
   'The extra is paid from the income you already have, then from Gullak. Nothing is saved that day and your streak resets.'],
  ['gs_3', 'Gullak & Savings', 'How can I delete a Gullak deposit?',
   'On Savings, open the "Deposits" filter in the history and tap the deposit.'],

  // Streak & Rules
  ['sr_1', 'Streak & Rules', 'How do savings streaks work and when do they break?',
   'It grows each day, week or month you stay within budget and save something. It resets if you overspend, save ₹0 or miss tracking.'],
  ['sr_2', 'Streak & Rules', 'What do the different colors mean on the Streak Calendar?',
   'Each day on the calendar has a colour:'],

  // Income & Expenses
  ['ie_1', 'Income & Expenses', 'Why does adding Income not increase my Daily Budget?',
   'Your daily budget is a fixed amount. Income adds to your balance instead.'],
  ['ie_2', 'Income & Expenses', 'Why is the "Card" option unavailable when adding Income?',
   'A card is for spending. Income comes in by Cash or Bank / UPI.'],
  ['ie_3', 'Income & Expenses', 'Can I add an expense for a past date?',
   'Yes. Pick the date on Add Transaction. Budgets, savings and streaks update by themselves.'],

  // Automatic Logging
  ['al_1', 'Automatic Logging', 'What is Automatic Logging?',
   'A Beta feature on Android, off until you turn it on in Profile. It reads bank SMS, and bank emails if you allow, on your phone and logs them for accounts you choose. Payment app notifications are not used.'],
  ['al_2', 'Automatic Logging', 'Will my old messages be added as transactions?',
   'No. Old messages only teach Arthik your banks, accounts and formats. Nothing from before setup is added.'],
  ['al_3', 'Automatic Logging', 'Are my SMS uploaded anywhere?',
   'No. Everything is read on your phone and kept encrypted. Personal SMS and OTPs are dropped. Only that it is on, with bank names and last 4 digits, is saved to your account.'],
  ['al_4', 'Automatic Logging', 'Why is a payment in Pending Review instead of logged?',
   'Arthik never guesses. Money from a person, an unreadable message or a possible duplicate waits for you.'],
  ['al_5', 'Automatic Logging', 'What happens when I sign out?',
   'It stops. When you sign in again you choose to recover missed transactions or only learn from them. After a reinstall, that period is never added.'],
  ['al_6', 'Automatic Logging', 'Transactions are not detected when the app is closed',
   'Your phone may be limiting Arthik. Open Automatic Logging, Background access, Fix, and set Battery usage to Unrestricted. Some phones also need Autostart.'],
  ['al_7', 'Automatic Logging', 'Can Arthik detect transactions from bank emails?',
   'Yes. Turn on Email notifications. Only bank and payment email notifications are read, and only a known bank can log on its own. Old, personal, OTP and promo emails are not used.'],
  ['al_8', 'Automatic Logging', 'Will the same payment be added twice if I get both an SMS and an email?',
   'No. Arthik matches them by reference, or by amount, account and merchant, and keeps one transaction. If it is not sure, it asks you.'],

  // Offline & Privacy
  ['op_1', 'Offline & Privacy', 'Does the app work without an internet connection?',
   'Yes. Everything is saved on your phone and syncs when you are online.'],
  ['op_2', 'Offline & Privacy', 'What happens to unsynced data if I log out?',
   'You get a warning first. Unsaved entries stay on this phone until you log in to the same account again.'],
  ['op_3', 'Offline & Privacy', 'How does App Lock work? Does Arthik store my biometric data?',
   'It uses your phone’s own fingerprint, face or PIN. Arthik never sees or stores them.'],
  ['op_4', 'Offline & Privacy', 'What happens when I delete my account?',
   'All your expenses, categories and Gullak history are deleted from this phone and the server. This cannot be undone.'],
].map(([id, category, question, answer]) => ({ id, category: category as Category, question, answer }));

/** The streak calendar's colours, drawn as dots under that answer. */
const STREAK_DOTS = [
  { tone: 'mintGreenDark', text: 'Green: within budget, and saved money' },
  { tone: 'coralText', text: 'Red: spent more than the budget' },
  { tone: 'textMuted', text: 'Grey: no budget, like Pure Mode or days not counted' },
] as const;

/** Topic filter options: "All" + every category, in the order above (same pill filter as History). */
const TOPIC_OPTIONS = CATEGORIES.map((c) => ({ id: c === 'All' ? null : c, name: c }));

/**
 * FAQs & Help, laid out like a help centre (Swiggy / Zomato style, in Arthik's own tokens):
 * search, the topic pill filter, then one inset card per topic with its questions separated by hairlines.
 * A question opens in place; the chevron turns to show it. Nothing is open until the user asks.
 */
export const FaqScreen: React.FC<Props> = () => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const reduceMotion = useReduceMotion();
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<Category>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const toggleExpand = (id: string) => {
    configureLayoutAnimation(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const faqs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FAQ_DATA.filter((item) => {
      if (selectedCat !== 'All' && item.category !== selectedCat) return false;
      return !q || item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q);
    });
  }, [search, selectedCat]);

  // One group per topic, in the topic order; empty topics are skipped.
  const groups = useMemo(
    () =>
      CATEGORIES.filter((c) => c !== 'All')
        .map((category) => ({ category, items: faqs.filter((f) => f.category === category) }))
        .filter((g) => g.items.length > 0),
    [faqs]
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <ScreenHeader title="FAQs & Help" />

      {/* Search: same 48dp field as the app's other search bars */}
      <View style={[styles.searchBar, { backgroundColor: colors.inputBg }]}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: colors.textPrimary }]}
          placeholder="Search questions"
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search questions"
          returnKeyType="search"
        />
        {search.length > 0 && (
          <PressableOpacity activeOpacity={PRESS_DIM_OPACITY} accessibilityRole="button" accessibilityLabel="Clear search text" onPress={() => setSearch('')} hitSlop={12}>
            <X size={18} color={colors.textSecondary} />
          </PressableOpacity>
        )}
      </View>

      {/* Topics: the same sliding pill filter as History */}
      <View style={styles.filterWrapper}>
        <BouncyCategoryFilter
          options={TOPIC_OPTIONS}
          value={selectedCat === 'All' ? null : selectedCat}
          onChange={(id) => {
            setExpandedId(null);
            setSelectedCat((id ?? 'All') as Category);
          }}
        />
      </View>

      <ScrollView
        contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, Spacing.block) + Spacing.section }]}
        showsVerticalScrollIndicator={false}
        // Search keyboard open: the first tap opens a question, and scrolling closes the keyboard.
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {groups.length === 0 ? (
          <EmptyState
            size="section"
            icon={HelpCircle}
            title="No FAQs found"
            subtitle="No questions found matching your search. Try a different keyword."
            style={styles.empty}
          />
        ) : (
          groups.map((group) => {
            const Icon = ICONS[group.category] || HelpCircle;
            return (
              <View key={group.category} style={styles.group}>
                <View style={styles.groupHeader}>
                  <Icon size={16} color={colors.textSecondary} />
                  <Text style={[styles.groupTitle, { color: colors.textSecondary }]} accessibilityRole="header">
                    {group.category}
                  </Text>
                </View>

                <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}>
                  {group.items.map((item, index) => {
                    const open = expandedId === item.id;
                    return (
                      <View
                        key={item.id}
                        style={index > 0 ? [styles.rowDivider, { borderTopColor: colors.borderSubtle }] : undefined}
                      >
                        <PressableOpacity
                          activeOpacity={PRESS_DIM_OPACITY}
                          onPress={() => toggleExpand(item.id)}
                          style={styles.questionRow}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: open }}
                          accessibilityLabel={item.question}
                        >
                          <Text style={[styles.question, { color: colors.textPrimary }]}>{item.question}</Text>
                          <ChevronRotator isOpen={open} color={colors.textSecondary} reduceMotion={reduceMotion} />
                        </PressableOpacity>
                        {open ? (
                          <View>
                            <Text style={[styles.answer, { color: colors.textSecondary }]}>{item.answer}</Text>
                            {item.id === 'sr_2' &&
                              STREAK_DOTS.map((d) => (
                                <View key={d.tone} style={styles.dotRow}>
                                  <View style={[styles.dot, { backgroundColor: colors[d.tone] }]} />
                                  <Text style={[styles.dotText, { color: colors.textSecondary }]}>{d.text}</Text>
                                </View>
                              ))}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.element, paddingHorizontal: Spacing.surface, paddingBottom: Spacing.element },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotText: { flex: 1, fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium },
  container: { flex: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.element,
    marginHorizontal: Spacing.gutter,
    paddingHorizontal: Spacing.surface,
    height: ControlHeight.standard,
    borderRadius: BorderRadius.pill,
  },
  searchInput: { flex: 1, fontSize: FontSize.body, fontFamily: FontFamily.medium, paddingVertical: 0 },
  filterWrapper: { marginTop: Spacing.block, marginBottom: Spacing.element, marginHorizontal: Spacing.gutter },
  listContent: { paddingHorizontal: Spacing.gutter, paddingTop: Spacing.element, gap: Spacing.gutter },
  group: { gap: Spacing.group },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.element, paddingHorizontal: Spacing.micro },
  groupTitle: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.semibold },
  groupCard: { borderRadius: BorderRadius.card, borderWidth: 1, overflow: 'hidden' },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth },
  questionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.group,
    minHeight: ControlHeight.row,
    paddingHorizontal: Spacing.surface,
    paddingVertical: Spacing.row,
  },
  question: { flex: 1, fontSize: FontSize.body, lineHeight: LineHeight.body, fontFamily: FontFamily.semibold },
  answer: {
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.body,
    fontFamily: FontFamily.medium,
    paddingHorizontal: Spacing.surface,
    paddingBottom: Spacing.surface,
    marginTop: -Spacing.micro,
  },
  empty: { paddingVertical: 48, paddingHorizontal: Spacing.gutter },
});
