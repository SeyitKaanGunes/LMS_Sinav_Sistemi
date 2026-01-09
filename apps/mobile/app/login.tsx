import { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import { ThemeColors, useTheme } from '@/context/ThemeContext';
import {
  isBiometricAvailable,
  isBiometricEnabled,
  authenticateWithBiometric,
  getStoredCredentials,
  storeCredentials,
  getBiometricTypeName,
} from '@/lib/biometric-auth';

WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const router = useRouter();
  const { login, loginWithGoogle, completeTwoFactorLogin } = useAuth();
  const { t } = useLocale();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricType, setBiometricType] = useState('Biometric');

  // 2FA
  const [requires2FA, setRequires2FA] = useState(false);
  const [tempToken, setTempToken] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');

  const googleClientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
  const googleAndroidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
  const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

  const [googleRequest, , promptGoogleLogin] = Google.useAuthRequest(
    {
      clientId: googleAndroidClientId ?? googleClientId ?? 'MISSING_GOOGLE_CLIENT_ID',
      androidClientId: googleAndroidClientId,
      iosClientId: googleIosClientId,
      webClientId: googleClientId,
      responseType: AuthSession.ResponseType.Token,
      selectAccount: true,
    },
    {
      scheme: 'minilms',
      path: 'oauthredirect',
      native: 'minilms:/oauthredirect',
    }
  );

  useEffect(() => {
    void checkBiometric();
    void tryAutoLogin();
  }, []);

  const checkBiometric = async () => {
    const available = await isBiometricAvailable();
    setBiometricAvailable(available);
    if (available) {
      const typeName = await getBiometricTypeName();
      setBiometricType(typeName);
    }
  };

  const tryAutoLogin = async () => {
    const enabled = await isBiometricEnabled();
    const available = await isBiometricAvailable();

    if (enabled && available) {
      await handleBiometricLogin();
    }
  };

  const handleBiometricLogin = async () => {
    const success = await authenticateWithBiometric(`Login with ${biometricType}`);
    if (!success) return;

    const credentials = await getStoredCredentials();
    if (!credentials.email || !credentials.password) return;

    setLoading(true);
    try {
      const result: any = await login(credentials.email, credentials.password);

      if (result?.requiresTwoFactor) {
        setRequires2FA(true);
        setTempToken(result.tempToken);
        setTwoFactorCode('');
        return;
      }

      router.replace('/(tabs)');
    } catch {
      Alert.alert('Error', 'Biometric login failed. Please login manually.');
    } finally {
      setLoading(false);
    }
  };

  const promptEnableBiometric = (nextEmail: string, nextPassword: string) => {
    Alert.alert(`Enable ${biometricType}?`, `Login faster next time with ${biometricType}`, [
      { text: 'Not Now', style: 'cancel' },
      {
        text: 'Enable',
        onPress: async () => {
          try {
            await storeCredentials(nextEmail, nextPassword);
            Alert.alert('Success', `${biometricType} login enabled!`);
          } catch (error) {
            console.error('Failed to enable biometric:', error);
          }
        },
      },
    ]);
  };

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert(t('error'), t('emailRequired'));
      return;
    }

    setLoading(true);
    setShowResend(false);
    try {
      const result: any = await login(email, password);

      if (result?.requiresTwoFactor) {
        setRequires2FA(true);
        setTempToken(result.tempToken);
        setTwoFactorCode('');
        return;
      }

      if (biometricAvailable) {
        const enabled = await isBiometricEnabled();
        if (!enabled) {
          promptEnableBiometric(email, password);
        }
      }

      router.replace('/(tabs)');
    } catch (error: any) {
      const errorMessage = error.message || t('loginError');

      if (errorMessage.includes('doğrulayın') || errorMessage.includes('verify')) {
        setShowResend(true);
      }

      Alert.alert(t('error'), errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handle2FALogin = async () => {
    if (!tempToken || twoFactorCode.length !== 6) {
      Alert.alert(t('error'), 'Lütfen 6 haneli kodu girin.');
      return;
    }

    setLoading(true);
    try {
      await completeTwoFactorLogin(tempToken, twoFactorCode);
      setRequires2FA(false);
      setTempToken('');
      setTwoFactorCode('');
      router.replace('/(tabs)');
    } catch (error: any) {
      Alert.alert(t('error'), error.message || '2FA doğrulaması başarısız.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setResendLoading(true);
    try {
      await api.resendVerification(email);
      Alert.alert(t('checkEmail'), t('resendSuccess'));
      setShowResend(false);
    } catch (error: any) {
      Alert.alert(t('error'), error.message || t('error'));
    } finally {
      setResendLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (!googleClientId && !googleAndroidClientId && !googleIosClientId) {
      Alert.alert(
        t('error'),
        'Google Client ID bulunamadı. `apps/mobile/.env` içine `EXPO_PUBLIC_GOOGLE_CLIENT_ID` (ve tercihen Android/iOS Client ID) ekleyip uygulamayı yeniden başlatın.'
      );
      return;
    }

    if (!googleRequest) {
      Alert.alert(t('error'), 'Google girişi şu anda hazır değil. Lütfen tekrar deneyin.');
      return;
    }

    setLoading(true);
    try {
      const result = await promptGoogleLogin();

      if (result.type === 'success') {
        const accessToken = result.authentication?.accessToken ?? result.params.access_token;
        if (!accessToken) throw new Error('Google erişim tokenı alınamadı.');

        const loginResult: any = await loginWithGoogle(accessToken, {});
        if (loginResult?.requiresTwoFactor) {
          setRequires2FA(true);
          setTempToken(loginResult.tempToken);
          setTwoFactorCode('');
          return;
        }

        router.replace('/(tabs)');
        return;
      }

      if (result.type === 'error') {
        throw new Error(result.error?.description || result.error?.message || 'Google ile giriş başarısız.');
      }
    } catch (error: any) {
      Alert.alert(t('error'), error.message || 'Google ile giriş başarısız.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>{t('appName')}</Text>
        <Text style={styles.subtitle}>{requires2FA ? '2FA Doğrulaması' : t('loginTitle')}</Text>

        {requires2FA ? (
          <View style={styles.form}>
            <Text style={[styles.subtitle, { marginBottom: 8, fontSize: 14 }]}>
              Authenticator uygulamanızdaki 6 haneli kodu girin.
            </Text>

            <TextInput
              style={[styles.input, { textAlign: 'center', fontSize: 20, letterSpacing: 6 }]}
              placeholder="000000"
              placeholderTextColor={colors.placeholder}
              value={twoFactorCode}
              onChangeText={(v) => setTwoFactorCode(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
            />

            <TouchableOpacity
              style={[styles.button, (loading || twoFactorCode.length !== 6) && styles.buttonDisabled]}
              onPress={handle2FALogin}
              disabled={loading || twoFactorCode.length !== 6}
            >
              <Text style={styles.buttonText}>{loading ? t('loading') : 'Doğrula'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.resendButton}
              onPress={() => {
                setRequires2FA(false);
                setTempToken('');
                setTwoFactorCode('');
              }}
              disabled={loading}
            >
              <Text style={styles.linkText}>{t('back')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.form}>
            <TextInput
              style={styles.input}
              placeholder={t('email')}
              placeholderTextColor={colors.placeholder}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
            />
            <TextInput
              style={styles.input}
              placeholder={t('password')}
              placeholderTextColor={colors.placeholder}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
            />

            {showResend && (
              <TouchableOpacity style={styles.resendButton} onPress={handleResendVerification} disabled={resendLoading}>
                <Text style={styles.resendText}>{resendLoading ? t('loading') : t('resendVerification')}</Text>
              </TouchableOpacity>
            )}

            {biometricAvailable && (
              <TouchableOpacity style={styles.biometricButton} onPress={handleBiometricLogin} disabled={loading}>
                <Text style={styles.biometricText}>🔒 {biometricType}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={[styles.button, loading && styles.buttonDisabled]} onPress={handleLogin} disabled={loading}>
              <Text style={styles.buttonText}>{loading ? t('loggingIn') : t('login')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.googleButton, (loading || !googleRequest) && styles.buttonDisabled]}
              onPress={handleGoogleLogin}
              disabled={loading || !googleRequest}
            >
              <Text style={styles.googleButtonText}>🔎 Google ile Giriş Yap</Text>
            </TouchableOpacity>
          </View>
        )}

        {!requires2FA && (
          <>
            <View style={styles.footer}>
              <Text style={styles.footerText}>{t('noAccount')} </Text>
              <TouchableOpacity onPress={() => router.push('/register')}>
                <Text style={styles.linkText}>{t('register')}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.demoBox}>
              <Text style={styles.demoTitle}>{t('demoAccounts')}</Text>
              <Text style={styles.demoText}>student@demo.com / Demo123!</Text>
              <Text style={styles.demoText}>instructor@demo.com / Demo123!</Text>
            </View>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      flex: 1,
      justifyContent: 'center',
      padding: 24,
    },
    title: {
      fontSize: 32,
      fontWeight: 'bold',
      color: colors.primary,
      textAlign: 'center',
      marginBottom: 8,
    },
    subtitle: {
      fontSize: 16,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: 32,
    },
    form: {
      gap: 16,
    },
    input: {
      backgroundColor: colors.inputBackground,
      borderRadius: 12,
      padding: 16,
      fontSize: 16,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      color: colors.text,
    },
    button: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      padding: 16,
      alignItems: 'center',
      marginTop: 8,
    },
    buttonDisabled: {
      opacity: 0.7,
    },
    buttonText: {
      color: colors.onPrimary,
      fontSize: 16,
      fontWeight: '600',
    },
    resendButton: {
      padding: 12,
      alignItems: 'center',
    },
    resendText: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: '500',
    },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginTop: 24,
    },
    footerText: {
      color: colors.textMuted,
      fontSize: 14,
    },
    linkText: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: '600',
    },
    demoBox: {
      marginTop: 32,
      padding: 16,
      backgroundColor: colors.surfaceVariant,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    demoTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 8,
    },
    demoText: {
      fontSize: 12,
      color: colors.textMuted,
      marginBottom: 4,
    },
    biometricButton: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 16,
      alignItems: 'center',
      borderWidth: 2,
      borderColor: colors.primary,
      marginTop: 8,
    },
    biometricText: {
      color: colors.primary,
      fontSize: 16,
      fontWeight: '600',
    },
    googleButton: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 16,
      alignItems: 'center',
      borderWidth: 2,
      borderColor: '#4285F4',
      marginTop: 8,
    },
    googleButtonText: {
      color: '#4285F4',
      fontSize: 16,
      fontWeight: '600',
    },
  });
