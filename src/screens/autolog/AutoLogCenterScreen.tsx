import { toFriendlyMessage } from '../../lib/friendlyError';
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, AppState, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import Mail from 'lucide-react-native/icons/mail';
import Inbox from 'lucide-react-native/icons/inbox';
import Landmark from 'lucide-react-native/icons/landmark';
import BookOpen from 'lucide-react-native/icons/book-open';
import Lock from 'lucide-react-native/icons/lock';
import PauseCircle from 'lucide-react-native/icons/circle-pause';
import PlayCircle from 'lucide-react-native/icons/circle-play';
import Power from 'lucide-react-native/icons/power';
import Zap from 'lucide-react-native/icons/zap';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Smartphone from 'lucide-react-native/icons/smartphone';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import { RootStackParamList } from '../../types';
import { useTheme } from '../../store/themeStore';
import { useAuthStore } from '../../store/authStore';
import { amountTracking, Spacing, FontSize, FontFamily, LineHeight, BorderRadius } from '../../config/theme';
import { AppButton } from '../../components/ui/AppButton';
import { BetaPill, Body, Card, CheckLine, NavRow, ScreenHeader, SectionLabel, StatusDot } from '../../components/autolog/AutoLogUi';
import { useAutoLogStore } from '../../features/autoLog/store';
import { useShallow } from 'zustand/react/shallow';
import * as service from '../../features/autoLog/service';
import { fetchRemoteProfile } from '../../features/autoLog/remote';
import { openBatterySettings } from '../../features/autoLog/permissions';
import { accountLabel, eventTitle, modeCopy, money, relative, statusLine, dateTime } from '../../features/autoLog/copy';
import { PressableOpacity } from '../../components/ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../../lib/pressFeedback';
import type { TrackedAccount } from '../../features/autoLog/types';
import { AutostartGuideCard } from '../../components/autolog/AutostartGuideCard';

type Props = NativeStackScreenProps<RootStackParamList, 'AutoLogCenter'>;

export const AutoLogCenterScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const userId = useAuthStore((s) => s.user?.id);
  const s = useAutoLogStore(
    useShallow((st) => ({ accounts: st.accounts, attention: st.attention, emailEnabled: st.emailEnabled, health: st.health, lastChecked: st.lastChecked, loaded: st.loaded, mode: st.mode, pendingCount: st.pendingCount, recent: st.recent, refresh: st.refresh, supported: st.supported, today: st.today })),
  );
  const [busy, setBusy] = useState(false);
  const [devMsg, setDevMsg] = useState<string | null>(null);

  const sync = useCallback(async () => {
    if (!userId) return;
    if (useAutoLogStore.getState().mode === 'live') await service.processQueue(userId, { notify: false });
    await useAutoLogStore.getState().refresh(userId);
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      sync();
      const t = setInterval(sync, 20_000); // "Last checked: Just now" while you watch
      return () => clearInterval(t);
    }, [sync])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && sync());
    return () => sub.remove();
  }, [sync]);

  const copy = modeCopy(s.mode, s.attention);
  const tracked = s.accounts.filter((a) => a.tracked);
  const newAccounts = s.accounts.filter((a) => a.isNew && !a.tracked);
  const tone = s.mode === 'live' ? (s.attention ? 'attention' : 'live') : s.mode === 'paused' || s.mode === 'signed_out' ? 'paused' : 'off';

  const startSetup = async () => {
    if (!userId) return;
    if (s.mode === 'setup_missing') {
      setBusy(true);
      const r = await fetchRemoteProfile(userId);
      setBusy(false);
      navigation.navigate('AutoLogSetup', {
        mode: 'resetup',
        previous: r.profile?.tracked_accounts ?? [],
        lastActiveAt: r.profile?.last_active_at ? Date.parse(r.profile.last_active_at) : null,
      });
      return;
    }
    navigation.navigate('AutoLogSetup', { mode: 'first' });
  };

  const hideNewAccount = (a: TrackedAccount) => {
    if (!userId) return;
    Alert.alert(
      `Hide ${accountLabel(a)}?`,
      'Arthik will stop showing and logging it, even when new messages mention it. You can show it again in Tracked Accounts.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Hide', style: 'destructive', onPress: async () => { await service.hideAccount(userId, a.key); await s.refresh(userId); } },
      ]
    );
  };

  const pause = () => {
    if (!userId) return;
    Alert.alert('Pause Automatic Logging?', 'Nothing will be detected or logged while paused. When you resume, you can decide what to do about the paused time.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Pause',
        onPress: async () => {
          await service.pause(userId);
          await useAutoLogStore.getState().refresh(userId);
        },
      },
    ]);
  };

  const resume = async () => {
    if (!userId) return;
    const pausedAt = (await service.getPausedAt(userId)) ?? Date.now();
    navigation.navigate('AutoLogWelcomeBack', { from: pausedAt, to: Date.now(), reason: 'pause' });
  };

  const turnOff = () => {
    if (!userId) return;
    Alert.alert(
      'Turn off Automatic Logging?',
      'This removes the on-device setup: tracked accounts, learned formats and preferences. Transactions already logged stay in your history.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Turn off',
          style: 'destructive',
          onPress: async () => {
            await service.turnOff(userId);
            useAutoLogStore.getState().setRemoteEnabled(false);
            await useAutoLogStore.getState().refresh(userId);
          },
        },
      ]
    );
  };

  const handleResetRules = () => {
    if (!userId) return;
    Alert.alert(
      'Reset learned rules?',
      'This will clear all learned merchant categories and custom ignore rules back to defaults. Tracked accounts and past transactions will not be touched.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Rules',
          style: 'destructive',
          onPress: async () => {
            try {
              await service.resetLearnedRules(userId);
              Alert.alert('Rules Reset', 'All learned merchant preferences and ignore rules have been reset.');
              await useAutoLogStore.getState().refresh(userId);
            } catch (e: any) {
              Alert.alert('Could not reset', toFriendlyMessage(e, 'Failed to reset rules.'));
            }
          },
        },
      ]
    );
  };

  const isSetUp = s.mode === 'live' || s.mode === 'paused' || s.mode === 'signed_out';

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScreenHeader title="Automatic Logging" onBack={() => navigation.goBack()} right={<BetaPill />} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.section }]} showsVerticalScrollIndicator={false}>
        {!s.supported && s.loaded ? (
          <Card>
            <Smartphone size={22} color={colors.textPrimary} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>Not available in this build</Text>
            <Body muted>Automatic Logging needs the Arthik Android app v2.0 or newer. Download the latest APK from GitHub Releases.</Body>
          </Card>
        ) : null}

        {/* ── Status ── */}
        {s.supported ? (
          <Card>
            <StatusDot tone={tone} label={s.mode === 'live' && !s.attention ? 'Active' : s.mode === 'live' ? 'Needs attention' : s.mode === 'paused' || s.mode === 'signed_out' ? 'Paused' : 'Off'} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>{copy.title}</Text>
            <Body muted>{copy.body}</Body>
            {isSetUp ? (
              <>
                {tracked.length ? (
                  <View style={{ marginTop: Spacing.block }}>
                    {tracked.map((a) => (
                      <Text key={a.key} style={[styles.account, { color: colors.textPrimary }]}>{accountLabel(a)}</Text>
                    ))}
                  </View>
                ) : null}
                <View style={[styles.metaRow, { borderTopColor: colors.borderSubtle }]}>
                  <Text style={[styles.meta, { color: colors.textSecondary }]}>Last checked: {relative(s.lastChecked)}</Text>
                  <View style={styles.lockRow}>
                    <Lock size={12} color={colors.textSecondary} />
                    <Text style={[styles.meta, { color: colors.textSecondary }]}>Processed on this device</Text>
                  </View>
                </View>
              </>
            ) : (
              <AppButton
                label={s.mode === 'setup_missing' ? 'Set up again' : 'Set up Automatic Logging'}
                size="standard"
                loading={busy}
                style={{ marginTop: Spacing.block }}
                icon={<Zap size={18} color={colors.forestGreen} />}
                onPress={startSetup}
              />
            )}
          </Card>
        ) : null}

        {/* ── New account found (never tracked silently) ── */}
        {s.mode === 'live' &&
          newAccounts.map((a) => (
            <Card key={a.key} tone="peach">
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>New account found</Text>
              <Body>{accountLabel(a)}</Body>
              <Body muted>This account wasn't part of your setup. Its transactions are not being logged.</Body>
              <View style={styles.row2}>
                <AppButton label="Not now" variant="outline" size="compact" style={{ flex: 1 }} onPress={async () => { if (userId) { await service.setTracked(userId, a.key, false); await s.refresh(userId); } }} />
                <AppButton label="Track it" size="compact" style={{ flex: 1 }} onPress={async () => { if (userId) { await service.setTracked(userId, a.key, true); await s.refresh(userId); } }} />
              </View>
              <PressableOpacity
                activeOpacity={PRESS_DIM_OPACITY}
                onPress={() => hideNewAccount(a)}
                hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
                style={styles.notMine}
                accessibilityRole="button"
                accessibilityLabel={`Not my account: hide ${accountLabel(a)}`}
              >
                <Text style={[styles.notMineText, { color: colors.textSecondary }]}>Not my account</Text>
              </PressableOpacity>
            </Card>
          ))}

        {/* ── Health ── */}
        {s.mode === 'live' && s.health ? (
          <Card tone={s.attention ? 'peach' : 'default'}>
            {s.attention ? (
              <>
                <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Auto-Logging needs attention</Text>
                <Body muted style={{ marginBottom: Spacing.element }}>
                  {!s.health.battery ? 'Your phone may be restricting Arthik from working in the background.' : 'Something below stops detection from working fully.'}
                </Body>
              </>
            ) : (
              <SectionLabel>Status</SectionLabel>
            )}
            <CheckLine ok={s.health.sms} label="SMS access" onFix={() => Linking.openSettings()} />
            {service.emailSupported() ? (
              <CheckLine ok={s.health.email} label="Email notifications" optional onFix={() => navigation.navigate('AutoLogEmail')} />
            ) : null}
            <CheckLine ok={s.health.accounts} label="Tracked accounts" onFix={() => navigation.navigate('AutoLogAccounts')} />
            <CheckLine ok={s.health.battery} label="Background access" onFix={openBatterySettings} />
          </Card>
        ) : null}

        {/* ── Phone maker's background switch (Autostart etc.), which Android cannot open for us ── */}
        {s.mode === 'live' && userId ? <AutostartGuideCard userId={userId} /> : null}

        {/* ── Today ── */}
        {isSetUp ? (
          <Card>
            <SectionLabel>Today</SectionLabel>
            <View style={styles.stats}>
              {[
                [s.today.detected, 'detected'],
                [s.today.matched, 'matched'],
                [s.pendingCount, 'pending review'],
              ].map(([n, l]) => (
                <View key={String(l)} style={styles.stat}>
                  <Text style={[styles.statNum, { color: colors.textPrimary }]}>{n}</Text>
                  <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{l}</Text>
                </View>
              ))}
            </View>
          </Card>
        ) : null}

        {/* ── Recent activity ── */}
        {isSetUp && s.recent.length ? (
          <Card>
            <SectionLabel>Recent activity</SectionLabel>
            {s.recent.map((e, i) => (
              <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
                key={e.id}
                onPress={() => {
                  if (e.status === 'pending' || (e.status === 'logged' && e.needsCategory)) navigation.navigate('AutoLogReview');
                  else if (e.status === 'logged' && e.expenseId) navigation.navigate('ExpenseDetail', { expenseId: e.expenseId });
                }}
                style={[styles.activity, i < s.recent.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.activityTitle, { color: colors.textPrimary }]} numberOfLines={2}>
                    {money(e.amount)}, {eventTitle(e)}
                  </Text>
                  <Text style={[styles.activitySub, { color: e.status === 'pending' ? colors.peachCoral : colors.textSecondary }]}>
                    {statusLine(e)}, {dateTime(e.occurredAt)}
                  </Text>
                </View>
                <Text style={[styles.src, { color: colors.textMuted }]}>{e.source === 'sms' ? 'SMS' : e.sender}</Text>
              </PressableOpacity>
            ))}
          </Card>
        ) : null}

        {/* ── Developer test tools: compiled out of release/preview builds (__DEV__ is false there) ── */}
        {__DEV__ && s.mode === 'live' ? (
          <Card>
            <SectionLabel>Developer test tools (dev build only)</SectionLabel>
            <Body muted style={{ marginBottom: Spacing.group }}>
              Sends fake events through the real pipeline. Try Bank SMS and Bank Email to see them match into one transaction.
            </Body>
            {([
              ['sms_debit', '1. Bank SMS · ₹349 Zomato'],
              ['email_debit', '2. Bank email · ₹349 Zomato'],
              ['sms_credit_person', 'Bank SMS · ₹2,000 from Rahul (review)'],
              ['sms_unreadable', 'Unreadable bank message (review)'],
            ] as const).map(([k, label]) => (
              <AppButton
                key={k}
                label={label}
                variant="outline"
                size="compact"
                style={{ marginBottom: Spacing.element }}
                onPress={async () => {
                  if (!userId) return;
                  const msg = await service.devSimulate(userId, k);
                  await useAutoLogStore.getState().refresh(userId);
                  setDevMsg(msg);
                }}
              />
            ))}
            {devMsg ? <Text style={[styles.meta, { color: colors.isDark ? colors.mintGreenDark : colors.mintText }]}>{devMsg}</Text> : null}
          </Card>
        ) : null}

        {/* ── Navigation ── */}
        <Card>
          {isSetUp ? (
            <>
              <NavRow icon={<Inbox size={18} color={colors.textPrimary} />} label="Pending Review" badge={s.pendingCount} onPress={() => navigation.navigate('AutoLogReview')} />
              <NavRow icon={<Landmark size={18} color={colors.textPrimary} />} label="Tracked Accounts" detail={`${tracked.length} tracked`} onPress={() => navigation.navigate('AutoLogAccounts')} />
              {service.emailSupported() ? (
                <NavRow
                  icon={<Mail size={18} color={colors.textPrimary} />}
                  label="Email notifications"
                  detail={s.emailEnabled ? (s.health?.email ? 'On' : 'Needs notification access') : 'Off'}
                  onPress={() => navigation.navigate('AutoLogEmail')}
                />
              ) : null}
            </>
          ) : null}
          <NavRow icon={<BookOpen size={18} color={colors.textPrimary} />} label="How Automatic Logging Works" onPress={() => navigation.navigate('AutoLogInfo', { section: 'how' })} />
          <NavRow icon={<ShieldCheck size={18} color={colors.textPrimary} />} label="Privacy" onPress={() => navigation.navigate('AutoLogInfo', { section: 'privacy' })} last={!isSetUp} />
          {isSetUp ? (
            <>
              <NavRow icon={<RotateCcw size={18} color={colors.textPrimary} />} label="Reset learned rules" onPress={handleResetRules} />
              {s.mode === 'paused' ? (
                <NavRow icon={<PlayCircle size={18} color={colors.textPrimary} />} label="Resume" onPress={resume} />
              ) : (
                <NavRow icon={<PauseCircle size={18} color={colors.textPrimary} />} label="Pause" onPress={pause} />
              )}
              <NavRow icon={<Power size={18} color={colors.peachCoral} />} label="Turn off" danger last onPress={turnOff} />
            </>
          ) : null}
        </Card>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.gutter },
  title: { fontSize: FontSize.titleMedium, lineHeight: LineHeight.titleMedium, fontFamily: FontFamily.heading, marginTop: Spacing.element, marginBottom: Spacing.micro },
  cardTitle: { fontSize: FontSize.body, fontFamily: FontFamily.semibold, marginBottom: Spacing.micro },
  account: { fontSize: FontSize.body, fontFamily: FontFamily.semibold, marginBottom: Spacing.micro },
  metaRow: { borderTopWidth: 1, marginTop: Spacing.group, paddingTop: Spacing.group, gap: Spacing.micro },
  meta: { fontSize: FontSize.caption, fontFamily: FontFamily.semibold },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  row2: { flexDirection: 'row', gap: Spacing.element, marginTop: Spacing.group },
  notMine: { alignSelf: 'center', marginTop: Spacing.group },
  notMineText: { fontSize: FontSize.caption, fontFamily: FontFamily.semibold, textDecorationLine: 'underline' },
  stats: { flexDirection: 'row' },
  stat: { flex: 1 },
  statNum: { fontSize: FontSize.titleLarge, letterSpacing: amountTracking(FontSize.titleLarge), lineHeight: LineHeight.titleLarge, fontFamily: FontFamily.bold },
  statLabel: { fontSize: FontSize.caption, fontFamily: FontFamily.medium },
  activity: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.group, gap: Spacing.element },
  activityTitle: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.semibold },
  activitySub: { fontSize: FontSize.caption, fontFamily: FontFamily.medium, marginTop: Spacing.nano },
  src: { fontSize: FontSize.micro, fontFamily: FontFamily.semibold, borderRadius: BorderRadius.pill },
});
