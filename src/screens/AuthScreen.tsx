import { toFriendlyMessage } from '../lib/friendlyError';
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
import { supabase } from '../config/supabase';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../store/themeStore';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { makeRedirectUri } from 'expo-auth-session';
import { GoogleIcon } from '../components/GoogleIcon';
import { AuthFormField } from '../components/ui/AuthFormField';
import { AuthMessageBanner } from '../components/ui/AuthMessageBanner';
import { Spacing, BorderRadius, FontSize, FontFamily, ControlHeight, LineHeight } from '../config/theme';
import { useAuthStore } from '../store/authStore';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';

WebBrowser.maybeCompleteAuthSession();

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;

// --- AnimatedButton must be defined OUTSIDE the screen component to obey React's Rules of Hooks ---
type AnimatedButtonProps = {
  onPress: () => void;
  style: any;
  disabled?: boolean;
  children: React.ReactNode;
};

const AnimatedButton: React.FC<AnimatedButtonProps> = ({ onPress, style, disabled, children }) => {
  const scaleAnim = useAnimatedValue(1);
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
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

// --- Main Screen ---
export const AuthScreen: React.FC<Props> = ({ navigation }) => {
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  // A problem with one field is shown under it; wrong email or password stays a banner (it must not say which).
  const [fieldError, setFieldError] = useState<{ name?: string; email?: string; password?: string }>({});
  const [authLoading, setAuthLoading] = useState(false);
  // Enter on one field moves to the next; Enter on the password submits the form.
  const emailInputRef = useRef<TextInput>(null);
  const passwordInputRef = useRef<TextInput>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);

  const errorOpacity = useAnimatedValue(0);
  const errorTranslateY = useAnimatedValue(-12);

  const opacityAnim = useAnimatedValue(1);
  const translateYAnim = useAnimatedValue(0);
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();

  const toggleMode = () => {
    const nextMode = mode === 'signup' ? 'login' : 'signup';
    setErrorMessage(null);
    setFieldError({});
    errorOpacity.setValue(0);

    Animated.parallel([
      Animated.timing(opacityAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
      Animated.timing(translateYAnim, { toValue: -10, duration: 150, useNativeDriver: true }),
    ]).start(() => {
      setMode(nextMode);
      translateYAnim.setValue(10);
      Animated.parallel([
        Animated.timing(opacityAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateYAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start();
    });
  };

  const showBanner = (msg: string, type: 'error' | 'success') => {
    setErrorMessage(type === 'error' ? msg : null);
    setSuccessMessage(type === 'success' ? msg : null);
    errorTranslateY.setValue(-12);
    Animated.parallel([
      Animated.timing(errorOpacity, { toValue: 1, duration: 250, useNativeDriver: true }),
      Animated.timing(errorTranslateY, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start();
  };

  const dismissError = () => {
    Animated.timing(errorOpacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
      setErrorMessage(null);
      setSuccessMessage(null);
    });
  };

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setFieldError({ email: 'Enter your email first, then tap Forgot Password.' });
      return;
    }
    setForgotLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: 'arthik://reset-password',
    });
    setForgotLoading(false);
    if (error) {
      showBanner(getFriendlyError(error.message, 'login'), 'error');
    } else {
      showBanner(`Password reset link sent to ${cleanEmail}. Check your inbox!`, 'success');
    }
  };

  // Maps raw Supabase/API error messages to friendly, readable messages
  const getFriendlyError = (message: string, _currentMode?: 'login' | 'signup'): string => {
    const msg = message.toLowerCase();
    if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
      return "No account found with this email, or the password is incorrect. Please check your details or sign up first.";
    }
    if (msg.includes('email not confirmed')) {
      return "Please verify your email address before logging in. Check your inbox for a confirmation link.";
    }
    if (msg.includes('user already registered') || msg.includes('already been registered')) {
      return "This email is already registered. Try logging in instead.";
    }
    if (msg.includes('password should be at least')) {
      return "Password must be at least 8 characters long.";
    }
    if (msg.includes('unable to validate email address') || msg.includes('invalid email')) {
      return "Please enter a valid email address.";
    }
    if (msg.includes('email rate limit') || msg.includes('too many requests') || msg.includes('rate limit') || msg.includes('over_email_send_rate_limit')) {
      return "Too many attempts. Please wait a little while before requesting a new reset link.";
    }
    if (msg.includes('missing email or phone')) {
      return "Please enter your email address.";
    }
    return message; // fallback to raw message
  };

  const handleAuth = async () => {
    if (authLoading || googleLoading || forgotLoading) return;
    const cleanEmail = email.trim().toLowerCase();
    // Client-side validation first
    const missing: typeof fieldError = {};
    if (mode === 'signup' && !fullName.trim()) missing.name = 'Enter your full name.';
    if (!cleanEmail) missing.email = 'Enter your email address.';
    if (!password) missing.password = 'Enter your password.';
    else if (mode === 'signup' && password.length < 8) missing.password = 'Use at least 8 characters.';
    setFieldError(missing);
    if (Object.keys(missing).length > 0) return;

    setAuthLoading(true);
    dismissError();

    if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: 'arthik://auth/callback',
        },
      });
      if (error) {
        const text = getFriendlyError(error.message, 'signup');
        if (/email/i.test(error.message) && !/rate limit/i.test(error.message)) setFieldError({ email: text });
        else if (/password/i.test(error.message)) setFieldError({ password: text });
        else showBanner(text, 'error');
      } else if (!data.session) {
        showBanner('Please check your email to verify your account before logging in.', 'success');
        setMode('login');
      } else {
        navigation.navigate('ProfileSetup');
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) {
        showBanner(getFriendlyError(error.message, 'login'), 'error');
      } else {
        navigation.reset({
          index: 0,
          routes: [{ name: 'AppTabs' }],
        });
      }
    }
    setAuthLoading(false);
  };


  // Checks profile completeness after Google OAuth and navigates accordingly.
  // Extracted to avoid repeating the same logic in token-present and PKCE fallback paths.
  const navigateAfterGoogleAuth = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user?.id)
      .single();
    if (!profile || !profile.first_name) {
      navigation.navigate('ProfileSetup');
    } else {
      navigation.reset({
        index: 0,
        routes: [{ name: 'AppTabs' }],
      });
    }
  };

  const handleGoogleAuth = async () => {
    if (googleLoading || authLoading || forgotLoading) return;
    setGoogleLoading(true);
    try {
      // Use native scheme so the APK can intercept the OAuth callback correctly.
      // In production APK, this generates: arthik://
      const redirectTo = makeRedirectUri({
        scheme: 'arthik',
        path: 'auth/callback',
      });

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;

      if (data?.url) {
        const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

        if (result.type === 'success') {
          // Supabase returns the token or code in the URL. Convert hash fragments to query for parsing.
          const urlWithQuery = result.url.replace('#', '?');
          const parsed = Linking.parse(urlWithQuery);

          const code = parsed.queryParams?.code as string;

          if (code) {
            // PKCE flow: Exchange authorization code for a session
            let session = useAuthStore.getState().session;
            if (!session) {
              const { data: currentSessionRes } = await supabase.auth.getSession();
              session = currentSessionRes?.session ?? null;
            }

            if (!session) {
              const { data: exchangeData, error: exchangeError } =
                await supabase.auth.exchangeCodeForSession(code);

              if (exchangeError) {
                // If code was already consumed by background deep link handler, check if session is active
                const { data: fallbackSessionRes } = await supabase.auth.getSession();
                if (fallbackSessionRes?.session) {
                  session = fallbackSessionRes.session;
                } else {
                  throw exchangeError;
                }
              } else {
                session = exchangeData?.session ?? null;
              }
            }

            if (session) {
              await useAuthStore.getState().setSession(session);
            }
            await navigateAfterGoogleAuth();
          } else {
            // PKCE only: raw tokens in the return URL are never trusted (another app can fire this URL).
            // Fallback: Check if session is already active
            const { data: { session } } = await supabase.auth.getSession();
            if (session) {
              await useAuthStore.getState().setSession(session);
              await navigateAfterGoogleAuth();
            }
          }
        }
      }
    } catch (e: any) {
      showBanner(toFriendlyMessage(e, 'Error with Google Authentication'), 'error');
    } finally {
      setGoogleLoading(false);
    }
  };

  const isSignUp = mode === 'signup';

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {navigation.canGoBack() && (
            <HeaderBackButton style={[styles.backBtn, { marginTop: Spacing.block }]} />
          )}

          {/* In-UI Message Banner (error or success) */}
          <AuthMessageBanner
            message={successMessage || errorMessage}
            type={successMessage ? 'success' : 'error'}
            onDismiss={dismissError}
            opacity={errorOpacity}
            translateY={errorTranslateY}
            isDark={isDark}
            colors={colors}
          />

          <Animated.View
            style={{ opacity: opacityAnim, transform: [{ translateY: translateYAnim }] }}
          >
            <Text style={[styles.heading, { color: colors.textPrimary }]}>
              {isSignUp ? 'Create Account' : 'Welcome Back'}
            </Text>
            <Text style={[styles.subtext, { color: colors.textSecondary }]}>
              {isSignUp ? 'Start your expense journey' : 'Log in to continue tracking'}
            </Text>

            <View style={styles.formContainer}>
              {isSignUp && (
                <AuthFormField
                  label="Full name"
                  placeholder="Your name"
                  value={fullName}
                  onChangeText={(t) => { setFullName(t); setFieldError((e) => ({ ...e, name: undefined })); }}
                  errorText={fieldError.name}
                  isFocused={focusedField === 'name'}
                  onFocus={() => setFocusedField('name')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  maxLength={50}
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => emailInputRef.current?.focus()}
                  colors={colors}
                  isDark={isDark}
                />
              )}

              <AuthFormField
                label="Email"
                placeholder="you@example.com"
                value={email}
                onChangeText={(t) => { setEmail(t); setFieldError((e) => ({ ...e, email: undefined })); }}
                errorText={fieldError.email}
                isFocused={focusedField === 'email'}
                onFocus={() => setFocusedField('email')}
                onBlur={() => setFocusedField(null)}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                textContentType="emailAddress"
                autoCorrect={false}
                inputRef={emailInputRef}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordInputRef.current?.focus()}
                colors={colors}
                isDark={isDark}
              />

              <AuthFormField
                label="Password"
                placeholder={isSignUp ? 'Create a password (min 8 chars)' : 'Enter password'}
                value={password}
                onChangeText={(t) => { setPassword(t); setFieldError((e) => ({ ...e, password: undefined })); }}
                errorText={fieldError.password}
                isFocused={focusedField === 'password'}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                isPassword
                showPassword={showPassword}
                onToggleShowPassword={() => setShowPassword(!showPassword)}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                textContentType={isSignUp ? 'newPassword' : 'password'}
                inputRef={passwordInputRef}
                returnKeyType="go"
                onSubmitEditing={handleAuth}
                colors={colors}
                isDark={isDark}
              />

              {!isSignUp && (
                <PressableOpacity activeOpacity={PRESS_DIM_OPACITY} onPress={forgotLoading ? undefined : handleForgotPassword}>
                  <Text style={styles.forgotPassword}>
                    {forgotLoading ? 'Sending...' : 'Forgot Password?'}
                  </Text>
                </PressableOpacity>
              )}

              <AnimatedButton
                disabled={authLoading || googleLoading}
                style={[
                  styles.btn,
                  styles.primaryBtn,
                  { backgroundColor: colors.mint, opacity: (authLoading || googleLoading) ? 0.7 : 1 },
                  authLoading && styles.primaryBtnLoading
                ]}
                onPress={handleAuth}
              >
                <Text style={[styles.primaryBtnText, { color: colors.forestGreen }]}>
                  {authLoading ? 'Please wait...' : (isSignUp ? 'Sign Up' : 'Log In')}
                </Text>
              </AnimatedButton>

              <View style={styles.dividerContainer}>
                <View style={[styles.dividerLine, { backgroundColor: colors.borderSubtle }]} />
                <Text style={[styles.dividerText, { color: colors.textSecondary }]}>or</Text>
                <View style={[styles.dividerLine, { backgroundColor: colors.borderSubtle }]} />
              </View>

              <AnimatedButton
                disabled={authLoading || googleLoading}
                style={[
                  styles.btn,
                  styles.googleBtn,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.borderSubtle,
                    opacity: (authLoading || googleLoading) ? 0.6 : 1,
                  }
                ]}
                onPress={handleGoogleAuth}
              >
                <GoogleIcon size={20} />
                <Text style={[styles.googleBtnText, { color: colors.textPrimary }]}>
                  {googleLoading ? 'Connecting...' : 'Continue with Google'}
                </Text>
              </AnimatedButton>
            </View>
          </Animated.View>

          <PressableOpacity activeOpacity={PRESS_DIM_OPACITY} onPress={toggleMode} style={styles.toggleBtn}>
            <Text style={[styles.toggleText, { color: colors.textSecondary }]}>
              {isSignUp ? 'Already have an account? ' : 'New here? '}
              <Text style={[styles.toggleTextBold, { color: colors.textPrimary }]}>
                {isSignUp ? 'Log in' : 'Sign up'}
              </Text>
            </Text>
          </PressableOpacity>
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
  heading: {
    fontSize: FontSize.display,
    lineHeight: LineHeight.display,
    marginTop: Spacing.section,
    color: '#1A2B4C',
    fontFamily: FontFamily.heading,
  },
  subtext: {
    fontSize: FontSize.body,
    marginTop: Spacing.element,
    color: '#8A8FA3',
    fontFamily: FontFamily.medium,
  },
  formContainer: {
    marginTop: Spacing.element,
  },
  label: {
    fontSize: FontSize.bodySmall,
    marginTop: Spacing.gutter,
    marginBottom: Spacing.element,
    color: '#8A8FA3',
    fontFamily: FontFamily.medium,
  },
  inputWrapper: {
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 18,
  },

  inputContainer: {
    backgroundColor: '#F1F2F5',
    borderRadius: BorderRadius.input,
    paddingHorizontal: Spacing.surface,
    height: ControlHeight.row,
    justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    fontSize: FontSize.body,
    color: '#1A2B4C',
    fontFamily: FontFamily.medium,
    flex: 1,
  },
  eyeIcon: {
    position: 'absolute',
    right: Spacing.block,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  forgotPassword: {
    textAlign: 'right',
    marginTop: Spacing.element,
    color: '#7FBF9E',
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.semibold,
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.gutter,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E0E2E8',
  },
  dividerText: {
    marginHorizontal: Spacing.block,
    color: '#8A8FA3',
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.medium,
  },
  btn: {
    width: '100%',
    height: ControlHeight.cta,
    borderRadius: BorderRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBtn: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginTop: Spacing.gutter,
    borderWidth: 1,
    borderColor: '#E8E9ED',
  },
  googleBtnText: {
    marginLeft: Spacing.element,
    fontSize: FontSize.titleSmall,
    lineHeight: LineHeight.titleSmall,
    color: '#1A2B4C',
    fontFamily: FontFamily.semibold,
  },
  primaryBtn: {
    backgroundColor: '#B8E0C8',
    marginTop: Spacing.group,
  },
  primaryBtnText: {
    fontSize: FontSize.titleSmall,
    lineHeight: LineHeight.titleSmall,
    color: '#1A2B4C',
    fontFamily: FontFamily.bold,
  },
  toggleBtn: {
    marginTop: Spacing.gutter,
    alignItems: 'center',
  },
  toggleText: {
    color: '#8A8FA3',
    fontSize: FontSize.body,
    fontFamily: FontFamily.medium,
    textAlign: 'center',
  },
  toggleTextBold: {
    color: '#1A2B4C',
    fontFamily: FontFamily.semibold,
  },
  // Error Banner
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#FACACA',
    borderRadius: BorderRadius.input,
    paddingHorizontal: Spacing.block,
    paddingVertical: Spacing.row,
    marginTop: Spacing.block,
    gap: Spacing.micro,
  },
  errorBannerText: {
    flex: 1,
    color: '#C0392B',
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.medium,
    lineHeight: 20,
  },
  errorBannerClose: {
    padding: Spacing.micro,
    marginLeft: Spacing.micro,
  },
  successBanner: {
    backgroundColor: '#F0FFF4',
    borderColor: '#C3E6CB',
  },
  successBannerText: {
    color: '#276749',
  },
  primaryBtnLoading: {
    opacity: 0.6,
  },
});
