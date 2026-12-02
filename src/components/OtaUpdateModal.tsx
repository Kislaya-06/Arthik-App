import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import CircleArrowDown from 'lucide-react-native/icons/circle-arrow-down';
import Check from 'lucide-react-native/icons/check';
import CheckCircle2 from 'lucide-react-native/icons/circle-check';
import AlertCircle from 'lucide-react-native/icons/circle-alert';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import { useTheme } from '../store/themeStore';
import { AppButton } from './ui/AppButton';
import { Spacing, BorderRadius, FontSize, FontFamily, ControlHeight } from '../config/theme';
import { useScrimColor } from '../hooks/useScrimColor';

export interface OtaUpdateInfo {
  version?: string;
  title?: string;
  highlights?: string[];
}

export interface OtaUpdateModalProps {
  visible: boolean;
  status?: 'idle' | 'checking' | 'available' | 'upToDate';
  updateInfo: OtaUpdateInfo | null;
  isDownloading: boolean;
  downloadProgressText?: string;
  error?: string | null;
  onUpdate: () => void;
  onDismiss: () => void;
  onRetry?: () => void;
}

export const OtaUpdateModal: React.FC<OtaUpdateModalProps> = ({
  visible,
  status = 'available',
  updateInfo,
  isDownloading,
  downloadProgressText,
  error,
  onUpdate,
  onDismiss,
  onRetry,
}) => {
  const { colors, isDark } = useTheme();
  const scrim = useScrimColor();
  if (!visible) return null;

  const isUpToDate = status === 'upToDate';
  const title = isUpToDate
    ? "You're Up to Date 🎉"
    : (updateInfo?.title || 'New Update Available 🎉');
  const subtitle = isUpToDate
    ? 'Arthik is running the latest version with all recent improvements.'
    : 'A fresh update is ready to install for the best experience.';
  const highlights = updateInfo?.highlights || [];
  const baseVersion = updateInfo?.version ? `v${updateInfo.version.replace(/^v/, '')}` : 'v2.1.0';
  const versionBadge = isUpToDate ? `${baseVersion}, latest` : baseVersion;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={isDownloading ? undefined : onDismiss}>
      <View style={[styles.overlay, { backgroundColor: scrim }]}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {/* Top Hero Icon (26 radius for 52x52 circle - AGENTS.md 9.3) */}
          <View style={[styles.heroIcon, { backgroundColor: isDark ? 'rgba(184, 224, 200, 0.15)' : colors.mintGreenSoft }]}>
            {isUpToDate ? (
              <CheckCircle2 size={26} color={colors.mintGreenDark} />
            ) : (
              <CircleArrowDown size={24} color={colors.mintGreenDark} />
            )}
          </View>

          {/* Badge chip */}
          <View style={styles.badge}>
            <Text style={[styles.badgeText, { color: colors.textSecondary, fontFamily: FontFamily.semibold }]}>
              {versionBadge}
            </Text>
          </View>

          <Text style={[styles.title, { color: colors.textPrimary, fontFamily: FontFamily.heading }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}>
            {subtitle}
          </Text>

          {/* Highlights */}
          {highlights.length > 0 && (
            <View style={[styles.highlightsBox, { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle }]}>
              <View style={styles.highlightsHeader}>
                {isUpToDate ? (
                  <CheckCircle2 size={12} color={colors.textSecondary} />
                ) : (
                  <Check size={12} color={colors.textSecondary} />
                )}
                <Text style={[styles.highlightsLabel, { color: colors.textSecondary, fontFamily: FontFamily.semibold }]}>
                  {isUpToDate ? "What's in this version" : "What's new"}
                </Text>
              </View>
              <ScrollView style={{ maxHeight: 160 }} showsVerticalScrollIndicator={false} bounces={false}>
                {highlights.map((item, idx) => (
                  <View key={idx} style={styles.highlightRow}>
                    <CheckCircle2 size={14} color={colors.textSecondary} style={{ marginTop: 2 }} />
                    <Text style={[styles.highlightText, { color: colors.textPrimary, fontFamily: FontFamily.medium }]}>
                      {item}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Error Banner */}
          {Boolean(error) && (
            <View style={[styles.errorBanner, { backgroundColor: colors.peachSoft, borderColor: colors.peachCoral }]}>
              <AlertCircle size={15} color={colors.danger} />
              <Text style={[styles.errorText, { color: colors.textPrimary, fontFamily: FontFamily.medium }]}>
                {error}
              </Text>
            </View>
          )}

          {/* Action Row */}
          {isDownloading ? (
            <View style={[styles.downloadingRow, { backgroundColor: colors.cardSubtle }]}>
              <ActivityIndicator size="small" color={colors.mintGreenDark} />
              <Text style={[{ color: colors.textPrimary, fontFamily: FontFamily.semibold, fontSize: FontSize.body }]}>
                {downloadProgressText || 'Downloading update...'}
              </Text>
            </View>
          ) : isUpToDate ? (
            <View style={{ width: '100%', alignItems: 'center' }}>
              <AppButton label="Got it" onPress={onDismiss} variant="primary" size="standard" style={styles.fullWidth} />
            </View>
          ) : (
            <View style={{ width: '100%', alignItems: 'center' }}>
              <AppButton
                label={error ? 'Try Again' : 'Update Now'}
                onPress={error ? (onRetry || onUpdate) : onUpdate}
                variant="primary"
                size="standard"
                icon={error ? <RefreshCw size={16} color={colors.forestGreen} /> : undefined}
                style={styles.fullWidth}
              />
              <AppButton
                label={error ? 'Dismiss' : 'Later'}
                onPress={onDismiss}
                variant="ghost"
                size="standard"
                style={[styles.fullWidth, styles.laterBtn]}
              />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.gutter,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: BorderRadius.cardLarge,
    borderWidth: 1,
    padding: Spacing.gutter,
    alignItems: 'center',
  },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.group,
  },
  badge: {
    marginBottom: Spacing.element,
  },
  badgeText: {
    fontSize: FontSize.caption,
  },
  title: {
    fontSize: FontSize.cta,
    textAlign: 'center',
    marginBottom: Spacing.nano,
  },
  subtitle: {
    fontSize: FontSize.bodySmall,
    textAlign: 'center',
    marginBottom: Spacing.surface,
  },
  highlightsBox: {
    width: '100%',
    borderRadius: BorderRadius.input,
    borderWidth: 1,
    padding: Spacing.block,
    marginBottom: Spacing.surface,
  },
  highlightsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.group,
    gap: Spacing.micro,
  },
  highlightsLabel: {
    fontSize: FontSize.bodySmall,
  },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: Spacing.element,
    gap: Spacing.element,
  },
  highlightText: {
    flex: 1,
    fontSize: FontSize.bodySmall,
    lineHeight: 20,
  },
  errorBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: BorderRadius.input,
    padding: Spacing.group,
    marginBottom: Spacing.block,
    gap: Spacing.element,
  },
  errorText: {
    flex: 1,
    fontSize: FontSize.caption,
  },
  // Same shape as the 60px CTA it replaces while the update downloads.
  downloadingRow: {
    width: '100%',
    height: ControlHeight.cta,
    borderRadius: BorderRadius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.element,
  },
  fullWidth: {
    width: '100%',
  },
  laterBtn: {
    marginTop: Spacing.element,
  },
});
