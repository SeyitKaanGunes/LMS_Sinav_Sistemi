import { useState, useEffect } from 'react';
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
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import {
  isBiometricAvailable,
  isBiometricEnabled,
  authenticateWithBiometric,
  getStoredCredentials,
  storeCredentials,
  getBiometricTypeName,
} from '@/lib/biometric-auth';

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const { t } = useLocale();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricType, setBiometricType] = useState('Biometric');

  useEffect(() => {
    checkBiometric();
    tryAutoLogin();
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

    if (success) {
      const credentials = await getStoredCredentials();
      if (credentials.email && credentials.password) {
        setLoading(true);
        try {
          await login(credentials.email, credentials.password);
          router.replace('/(tabs)');
        } catch (error: any) {
          Alert.alert('Error', 'Biometric login failed. Please login manually.');
        } finally {
          setLoading(false);
        }
      }
    }
  };

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert(t('error'), t('emailRequired'));
      return;
    }

    setLoading(true);
    setShowResend(false);
    try {
      await login(email, password);

      // Prompt to enable biometric after successful login
      if (biometricAvailable) {
        const enabled = await isBiometricEnabled();
        if (!enabled) {
          promptEnableBiometric(email, password);
        }
      }

      router.replace('/(tabs)');
    } catch (error: any) {
      const errorMessage = error.message || t('loginError');

      // Check if it's an email verification error
      if (errorMessage.includes('doğrulayın') || errorMessage.includes('verify')) {
        setShowResend(true);
      }

      Alert.alert(t('error'), errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const promptEnableBiometric = (email: string, password: string) => {
    Alert.alert(
      `Enable ${biometricType}?`,
      `Login faster next time with ${biometricType}`,
      [
        { text: 'Not Now', style: 'cancel' },
        {
          text: 'Enable',
          onPress: async () => {
            try {
              await storeCredentials(email, password);
              Alert.alert('Success', `${biometricType} login enabled!`);
            } catch (error) {
              console.error('Failed to enable biometric:', error);
            }
          },
        },
      ]
    );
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

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <View style={styles.content}>
        <Text style={styles.title}>{t('appName')}</Text>
        <Text style={styles.subtitle}>{t('loginTitle')}</Text>

        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder={t('email')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <TextInput
            style={styles.input}
            placeholder={t('password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
          />

          {showResend && (
            <TouchableOpacity
              style={styles.resendButton}
              onPress={handleResendVerification}
              disabled={resendLoading}
            >
              <Text style={styles.resendText}>
                {resendLoading ? t('loading') : t('resendVerification')}
              </Text>
            </TouchableOpacity>
          )}

          {biometricAvailable && (
            <TouchableOpacity
              style={styles.biometricButton}
              onPress={handleBiometricLogin}
              disabled={loading}
            >
              <Text style={styles.biometricText}>🔐 {biometricType}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading}
          >
            <Text style={styles.buttonText}>
              {loading ? t('loggingIn') : t('login')}
            </Text>
          </TouchableOpacity>
        </View>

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
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#2563eb',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 32,
  },
  form: {
    gap: 16,
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  button: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  resendButton: {
    padding: 12,
    alignItems: 'center',
  },
  resendText: {
    color: '#2563eb',
    fontSize: 14,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 24,
  },
  footerText: {
    color: '#6b7280',
    fontSize: 14,
  },
  linkText: {
    color: '#2563eb',
    fontSize: 14,
    fontWeight: '600',
  },
  demoBox: {
    marginTop: 32,
    padding: 16,
    backgroundColor: '#f0f9ff',
    borderRadius: 12,
  },
  demoTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  demoText: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 4,
  },
  biometricButton: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#2563eb',
    marginTop: 8,
  },
  biometricText: {
    color: '#2563eb',
    fontSize: 16,
    fontWeight: '600',
  },
});
