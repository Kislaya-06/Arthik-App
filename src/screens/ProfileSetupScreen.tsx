import React, { useRef, useState } from 'react';
import type { TextInput } from 'react-native';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
  useAnimatedValue,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { HeaderBackButton } from '../components/ui/HeaderBackButton';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import User from 'lucide-react-native/icons/user';
import { useAuthStore } from '../store/authStore';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCategoryStore } from '../store/categoryStore';
import { useExpenseStore } from '../store/expenseStore';
import { useTheme } from '../store/themeStore';
import { AuthFormField } from '../components/ui/AuthFormField';
import { toFriendlyMessage } from '../lib/friendlyError';
import { Spacing, BorderRadius, FontSize, FontFamily, ControlHeight, LineHeight } from '../config/theme';
import {
  clampNameInput,
  calculateNameLength,
  validateProfileName,
  MAX_PROFILE_NAME_LENGTH,
} from '../lib/profileUtils';

type Props = NativeStackScreenProps<RootStackParamList, 'ProfileSetup'>;

// AnimatedButton defined outside to obey React's Rules of Hooks
type AnimatedButtonProps = {
  onPress: () => void;
  style?: any;
  disabled?: boolean;
  children: React.ReactNode;
};

const AnimatedButton: React.FC<AnimatedButtonProps> = ({ onPress, style, disabled, children }) => {
  const scaleAnim = useAnimatedValue(1);
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      onPressIn={() =>
        Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true }).start()
      }
      onPressOut={() =>
        Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }).start()
      }
    >
      <Animated.View style={[style, { transform: [{ scale: scaleAnim }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

export const ProfileSetupScreen: React.FC<Props> = ({ navigation }) => {
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const fetchCategories = useCategoryStore((s) => s.fetchCategories);
  const fetchExpenses = useExpenseStore((s) => s.fetchExpenses);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [firstNameError, setFirstNameError] = useState(false);
  const [nameLimitError, setNameLimitError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Enter on the first name moves to the last name.
  const lastNameInputRef = useRef<TextInput>(null);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const totalNameLen = calculateNameLength(firstName, lastName);

  const handleFirstNameChange = (t: string) => {
    if (t.trim()) setFirstNameError(false);
    const res = clampNameInput(t, lastName, 'first');
    setFirstName(res.text);
    if (res.limitReached) {
      setNameLimitError(`Maximum ${MAX_PROFILE_NAME_LENGTH} characters allowed. Cannot write more.`);
    } else {
      setNameLimitError(null);
    }
  };

  const handleLastNameChange = (t: string) => {
    const res = clampNameInput(t, firstName, 'last');
    setLastName(res.text);
    if (res.limitReached) {
      setNameLimitError(`Maximum ${MAX_PROFILE_NAME_LENGTH} characters allowed. Cannot write more.`);
    } else {
      setNameLimitError(null);
    }
  };

  const handleSubmit = async () => {
    if (loading) return;
    const validation = validateProfileName(firstName, lastName);
    if (!validation.isValid) {
      if (!firstName.trim()) {
        setFirstNameError(true);
      } else {
        setNameLimitError(validation.error);
      }
      return;
    }
    setFirstNameError(false);
    setNameLimitError(null);
    setSaveError(null);
    setLoading(true);

    try {
      await updateProfile(firstName.trim(), lastName.trim());

      await Promise.all([fetchCategories(), fetchExpenses()]);

      navigation.reset({
        index: 0,
        routes: [{ name: 'AppTabs' }],
      });
    } catch (e) {
      if (__DEV__) console.error('Profile update error:', e);
      setSaveError(toFriendlyMessage(e, 'Could not save your name. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, Spacing.block) + Spacing.gutter }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Back arrow */}
          <HeaderBackButton style={[styles.backBtn, { marginTop: Spacing.block }]} />

          {/* Progress Row */}
          <View style={styles.progressRow}>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Profile setup</Text>
            <Text style={[styles.progressStep, { color: colors.isDark ? colors.mintGreenDark : colors.mintText }]}>Step 1 of 1</Text>
          </View>

          {/* Progress Bar */}
          <View style={[styles.progressBarBg, { backgroundColor: colors.borderSubtle }]}>
            <View style={[styles.progressBarFill, { backgroundColor: colors.mint }]} />
          </View>

          {/* Avatar */}
          <View style={styles.avatarSection}>
            {/* Placeholder only: Arthik has no profile photo upload, so nothing here is tappable. */}
            <View style={styles.avatarWrapper} accessible={false} importantForAccessibility="no-hide-descendants">
              <View style={[
                styles.avatarOuter, 
                { 
                  backgroundColor: colors.cardSubtle,
                  borderColor: isDark ? colors.card : colors.white
                }
              ]}>
                <User size={48} color={colors.textTertiary} />
              </View>
            </View>
          </View>

          {/* Heading */}
          <Text style={[styles.heading, { color: colors.textPrimary }]}>Tell us about you</Text>
          <Text style={[styles.subtext, { color: colors.textSecondary }]}>This helps personalise your experience</Text>

          {/* First Name */}
          <AuthFormField
            label="First name"
            placeholder="First Name"
            value={firstName}
            onChangeText={handleFirstNameChange}
            isFocused={focusedField === 'firstName'}
            onFocus={() => setFocusedField('firstName')}
            onBlur={() => setFocusedField(null)}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => lastNameInputRef.current?.focus()}
            errorText={firstNameError ? 'First name is required' : null}
            rightLabel={
              <Text
                style={{
                  color: totalNameLen >= MAX_PROFILE_NAME_LENGTH ? (colors.coral || colors.danger) : colors.textTertiary,
                  fontSize: FontSize.caption,
                  fontFamily: FontFamily.medium,
                }}
              >
                {totalNameLen}/{MAX_PROFILE_NAME_LENGTH}
              </Text>
            }
            colors={colors}
            isDark={isDark}
          />

          {/* Last Name */}
          <AuthFormField
            label="Last name"
            placeholder="Last Name (optional)"
            value={lastName}
            onChangeText={handleLastNameChange}
            isFocused={focusedField === 'lastName'}
            onFocus={() => setFocusedField('lastName')}
            onBlur={() => setFocusedField(null)}
            autoCapitalize="words"
            autoComplete="family-name"
            textContentType="familyName"
            inputRef={lastNameInputRef}
            returnKeyType="done"
            onSubmitEditing={handleSubmit}
            errorText={nameLimitError}
            rightLabel={
              <View>
                <Text style={[styles.optionalBadgeText, { color: colors.isDark ? colors.mintGreenDark : colors.mintText }]}>Optional</Text>
              </View>
            }
            colors={colors}
            isDark={isDark}
          />

          {/* CTA Button */}
          <View style={styles.ctaContainer}>
            {saveError && (
              <Text accessibilityLiveRegion="polite" style={[styles.saveError, { color: colors.coralText }]}>
                {saveError}
              </Text>
            )}
            <AnimatedButton
              disabled={loading}
              style={[
                styles.ctaBtn,
                { backgroundColor: colors.mint, opacity: loading ? 0.7 : 1 }
              ]}
              onPress={handleSubmit}
            >
              <Text style={[styles.ctaBtnText, { color: colors.forestGreen }]}>
                {loading ? 'Saving...' : "Let's Go"}
              </Text>
              {!loading && <ArrowRight size={20} color={colors.forestGreen} style={{ marginLeft: Spacing.element }} />}
            </AnimatedButton>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FB',
    paddingHorizontal: Spacing.gutter,
  },
  scrollContent: {
    flexGrow: 1,
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },

  // Progress
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.section,
  },
  progressLabel: {
    fontSize: FontSize.bodySmall,
    color: '#8A8FA3',
    fontFamily: FontFamily.semibold,
  },
  progressStep: {
    fontSize: FontSize.caption,
    color: '#7FBF9E',
    fontFamily: FontFamily.semibold,
  },
  progressBarBg: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E0E2E8',
    marginTop: Spacing.group,
    width: '100%',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#B8E0C8',
    width: '100%',
  },

  // Avatar
  avatarSection: {
    alignItems: 'center',
    marginTop: Spacing.gutter,
  },
  avatarWrapper: {
    position: 'relative',
    width: 112,
    height: 112,
  },
  avatarOuter: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: '#E5E7ED',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowColor: '#1A2B4C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },

  // Heading
  heading: {
    fontSize: 28,
    color: '#1A2B4C',
    fontFamily: FontFamily.heading,
    textAlign: 'center',
    marginTop: Spacing.gutter,
  },
  subtext: {
    fontSize: FontSize.body,
    color: '#8A8FA3',
    fontFamily: FontFamily.medium,
    textAlign: 'center',
    marginTop: Spacing.element,
  },

  // Inputs
  label: {
    fontSize: FontSize.bodySmall,
    marginTop: Spacing.gutter,
    marginBottom: Spacing.element,
    color: '#8A8FA3',
    fontFamily: FontFamily.semibold,
  },
  lastNameLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.block,
    marginBottom: Spacing.element,
  },
  rowLabelText: {
    fontSize: FontSize.bodySmall,
    color: '#8A8FA3',
    fontFamily: FontFamily.semibold,
  },
  optionalBadgeText: {
    fontSize: FontSize.caption,
    color: '#7FBF9E',
    fontFamily: FontFamily.semibold,
  },
  inputWrapper: {
    backgroundColor: '#F1F2F5',
    borderRadius: BorderRadius.input,
    paddingHorizontal: Spacing.surface,
    height: ControlHeight.row,
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  inputFocused: {
    borderColor: '#B8E0C8',
  },
  inputError: {
    borderColor: '#F4B8AE',
    backgroundColor: '#FFF8F7',
  },
  input: {
    fontSize: FontSize.body,
    color: '#1A2B4C',
    fontFamily: FontFamily.medium,
  },
  errorText: {
    fontSize: FontSize.caption,
    color: '#E87070',
    fontFamily: FontFamily.medium,
    marginTop: 6,
    marginLeft: Spacing.micro,
  },

  // CTA
  ctaContainer: {
    marginTop: 'auto',
    paddingTop: Spacing.gutter,
  },
  saveError: {
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
    textAlign: 'center',
    marginBottom: Spacing.group,
  },
  ctaBtn: {
    borderRadius: BorderRadius.pill,
    backgroundColor: '#B8E0C8',
    height: ControlHeight.cta,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    shadowColor: '#1A2B4C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  ctaBtnText: {
    fontSize: FontSize.titleSmall,
    lineHeight: LineHeight.titleSmall,
    color: '#1A2B4C',
    fontFamily: FontFamily.bold,
  },
});
