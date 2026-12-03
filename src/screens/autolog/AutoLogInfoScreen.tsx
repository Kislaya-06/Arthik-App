import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Lock from 'lucide-react-native/icons/lock';
import { RootStackParamList } from '../../types';
import { useTheme } from '../../store/themeStore';
import { Spacing, FontSize, FontFamily } from '../../config/theme';
import { Body, Bullet, Card, CheckLine, ScreenHeader, SectionLabel, StatusDot } from '../../components/autolog/AutoLogUi';
import { useAutoLogStore } from '../../features/autoLog/store';
import { useShallow } from 'zustand/react/shallow';
import { accountLabel, modeCopy, relative, STATE_COPY } from '../../features/autoLog/copy';

type Props = NativeStackScreenProps<RootStackParamList, 'AutoLogInfo'>;

/** "How it works" + Privacy Center (spec §24, §25, §43, §44). Explains actual behaviour — no vague claims. */
export const AutoLogInfoScreen: React.FC<Props> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const s = useAutoLogStore(
    useShallow((st) => ({ accounts: st.accounts, attention: st.attention, health: st.health, lastChecked: st.lastChecked, mode: st.mode })),
  );
  const section = route.params?.section ?? 'how';
  const tracked = s.accounts.filter((a) => a.tracked);
  const copy = modeCopy(s.mode, s.attention);

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScreenHeader title={section === 'privacy' ? 'Privacy' : 'How it works'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.section }]}>
        {section === 'privacy' ? (
          <>
            <Card>
              <Text style={[styles.h, { color: colors.textPrimary }]}>Automatic Logging</Text>
              <StatusDot tone={s.mode === 'live' ? (s.attention ? 'attention' : 'live') : s.mode === 'off' ? 'off' : 'paused'} label={copy.title} />
              {tracked.length ? (
                <View style={{ marginTop: Spacing.group }}>
                  {tracked.map((a) => <Text key={a.key} style={[styles.acc, { color: colors.textPrimary }]}>{accountLabel(a)}</Text>)}
                </View>
              ) : null}
              {s.health ? (
                <View style={{ marginTop: Spacing.group }}>
                  <CheckLine ok={s.health.sms} label="SMS access" />
                  <CheckLine ok={s.health.notifications} label="Notification access" optional />
                  <CheckLine ok={s.health.email} label="Email notification access" optional />
                  <CheckLine ok={s.health.accounts} label={`Tracked accounts: ${tracked.length}`} />
                </View>
              ) : null}
              <Body muted style={{ marginTop: Spacing.element }}>Last checked: {relative(s.lastChecked)}</Body>
              <View style={styles.lock}>
                <Lock size={14} color={colors.textSecondary} />
                <Text style={[styles.lockText, { color: colors.textSecondary }]}>Processed on this device</Text>
              </View>
            </Card>
            <Card>
              <SectionLabel>On this phone</SectionLabel>
              <Bullet tone="ok">SMS content: Not uploaded for transaction detection</Bullet>
              <Bullet tone="ok">Email content is not uploaded. Only bank and payment email notifications are read, on this phone.</Bullet>
              <Bullet tone="ok">Non-financial, OTP, login and password emails: Not transaction inputs</Bullet>
              <Bullet tone="ok">Personal messages are not processed. SMS from phone numbers are dropped before anything else runs.</Bullet>
              <Bullet tone="ok">OTP messages: Not processed</Bullet>
              <Bullet tone="ok">Detection data is stored in an encrypted database that only Arthik can open</Bullet>
              <Bullet tone="ok">Only the accounts you select can create transactions</Bullet>
            </Card>
            <Card>
              <SectionLabel>What Arthik reads</SectionLabel>
              <Text style={[styles.sub, { color: colors.textPrimary }]}>Used</Text>
              <Bullet tone="ok">Supported bank transaction SMS</Bullet>
              <Bullet tone="ok">If you turn it on: bank transaction email notifications from Gmail, Outlook and other supported email apps. Only the sender, subject and preview, not your inbox</Bullet>
              <Text style={[styles.sub, { color: colors.textPrimary, marginTop: Spacing.group }]}>Not used as transaction inputs</Text>
              <Bullet tone="no">OTP messages</Bullet>
              <Bullet tone="no">Personal SMS</Bullet>
              <Bullet tone="no">Promotional and unrelated messages</Bullet>
              <Bullet tone="no">Notifications from non-banking or unsupported apps</Bullet>
              <Bullet tone="no">Personal or unrelated emails, and old emails from before you turned email on</Bullet>
            </Card>
            <Card>
              <SectionLabel>What leaves your phone</SectionLabel>
              <Body>
                Only what Arthik needs to notice a re-install: whether Automatic Logging is on, when you set it up, last used it and signed out, and the bank name and last 4 digits of your tracked accounts. Never SMS text, notification text, senders or amounts.
              </Body>
              <Body muted style={{ marginTop: Spacing.element }}>
                The transactions themselves sync like any transaction you add by hand.
              </Body>
            </Card>
            <Card>
              <SectionLabel>Sharing messages with us</SectionLabel>
              <Body>Off. Arthik does not share your messages. If we ever offer this, you choose first, private details are hidden on your phone, and you see exactly what would be shared.</Body>
            </Card>
          </>
        ) : (
          <>
            <Card>
              <SectionLabel>The three modes</SectionLabel>
              {(['discovery', 'recovery', 'live'] as const).map((k) => (
                <View key={k} style={{ marginBottom: Spacing.group }}>
                  <Text style={[styles.h2, { color: colors.textPrimary }]}>{STATE_COPY[k].title}</Text>
                  <Body muted>{STATE_COPY[k].body}</Body>
                </View>
              ))}
              <Body style={{ fontFamily: FontFamily.semibold }}>Learning only: nothing is logged.</Body>
            </Card>
            <Card>
              <SectionLabel>When a payment happens</SectionLabel>
              <Bullet>When a bank SMS or email arrives, Arthik checks the amount, time, account and reference, and if money came in or went out.</Bullet>
              <Bullet>If both an SMS and an email describe the same payment, they become one transaction.</Bullet>
              <Bullet>A confirmed payment on a tracked account is logged by itself. Arthik never guesses.</Bullet>
              <Bullet>If Arthik is not sure, the payment waits for you in Pending Review.</Bullet>
            </Card>
            <Card>
              <SectionLabel>Bank emails</SectionLabel>
              <Bullet>Some banks and cards send an email instead of an SMS. You can turn on Email notifications in Automatic Logging.</Bullet>
              <Bullet>An email alone can log a transaction only when the sender is a known bank and the account is one you track. Emails from payment apps or unknown senders are never logged on their own. They wait in Pending Review.</Bullet>
              <Bullet>If the email describes a payment Arthik already has, it is never added a second time, even if it arrives hours later.</Bullet>
              <Bullet>If it could be more than one existing payment, it waits in Pending Review.</Bullet>
            </Card>
            <Card>
              <SectionLabel>Accuracy rules</SectionLabel>
              <Bullet tone="ok">An account balance is never read as a transaction amount.</Bullet>
              <Bullet tone="ok">"Will be debited", mandates, reminders, collect requests, failed or declined payments are not transactions.</Bullet>
              <Bullet tone="ok">Two real ₹20 payments a few minutes apart stay two transactions.</Bullet>
              <Bullet tone="ok">Moving money between your own tracked accounts is not an expense. Credit-card bill payments don't double count.</Bullet>
              <Bullet tone="ok">If a payment looks like one you already added by hand, Arthik asks first.</Bullet>
            </Card>
            <Card>
              <SectionLabel>Signing out, reinstalling</SectionLabel>
              <Bullet>While you are signed out, nothing is logged. When you sign in, you choose to recover the missed payments or only learn from them.</Bullet>
              <Bullet>If you uninstall the app or clear its data, setup starts fresh. Payments from that time are never added.</Bullet>
              <Bullet>Clearing cache does not affect Automatic Logging.</Bullet>
            </Card>
            <Card>
              <SectionLabel>Teaching Arthik</SectionLabel>
              <Body>
                The more accurately you accept, correct, or reject detections, the better Automatic Logging becomes. If you ask it to remember Zomato as Food & Drinks, future Zomato payments go straight into that category. "Ignore similar" only ignores that exact message format from that sender.
              </Body>
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.gutter },
  h: { fontSize: FontSize.titleSmall, fontFamily: FontFamily.heading, marginBottom: Spacing.element },
  h2: { fontSize: FontSize.body, fontFamily: FontFamily.semibold },
  sub: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.semibold },
  acc: { fontSize: FontSize.body, fontFamily: FontFamily.semibold, marginBottom: Spacing.micro },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: Spacing.element },
  lockText: { fontSize: FontSize.caption, fontFamily: FontFamily.semibold },
});
