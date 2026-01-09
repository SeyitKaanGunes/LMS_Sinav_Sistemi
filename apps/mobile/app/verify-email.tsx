import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useLocale } from '@/context/LocaleContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';
import { api } from '@/lib/api';

type Status = 'loading' | 'success' | 'error';

export default function VerifyEmailScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const params = useLocalSearchParams<{ token?: string | string[] }>();

  const token = useMemo(() => {
    const tokenParam = params.token;
    if (typeof tokenParam === 'string') return tokenParam;
    if (Array.isArray(tokenParam)) return tokenParam[0];
    return '';
  }, [params.token]);

  const [status, setStatus] = useState<Status>('loading');
  const [message, setMessage] = useState('');

  const verify = async () => {
    if (!token) {
      setStatus('error');
      setMessage(t('verifyEmailError'));
      return;
    }

    setStatus('loading');
    setMessage('');
    try {
      const res = await api.verifyEmail(token);
      setStatus('success');
      setMessage(res.message || t('verifyEmailSuccess'));
    } catch (err: any) {
      setStatus('error');
      setMessage(err.message || t('verifyEmailError'));
    }
  };

  useEffect(() => {
    void verify();
  }, [token]);

  useEffect(() => {
    if (status !== 'success') return;
    const timer = setTimeout(() => router.replace('/login'), 3000);
    return () => clearTimeout(timer);
  }, [status, router]);

  const icon = status === 'success' ? 'checkmark-circle-outline' : status === 'error' ? 'close-circle-outline' : 'mail-outline';
  const iconColor = status === 'success' ? colors.success : status === 'error' ? colors.error : colors.primary;
  const title =
    status === 'loading'
      ? t('verifyEmailLoading')
      : status === 'success'
        ? t('verifyEmailSuccess')
        : t('verifyEmailTitle');

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={[styles.iconWrap, { borderColor: iconColor }]}>
          <Ionicons name={icon as any} size={42} color={iconColor} />
        </View>

        <Text style={styles.title}>{title}</Text>

        {status === 'loading' && <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 8 }} />}

        {status === 'success' && (
          <Text style={styles.message}>
            {message || t('verifyEmailSuccess')}
          </Text>
        )}

        {status === 'error' && (
          <Text style={[styles.message, { color: colors.error }]}>
            {message || t('verifyEmailError')}
          </Text>
        )}

        <View style={styles.actions}>
          {status === 'error' && (
            <TouchableOpacity style={styles.secondaryButton} onPress={verify}>
              <Text style={styles.secondaryButtonText}>{t('retry')}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.primaryButton} onPress={() => router.replace('/login')}>
            <Text style={styles.primaryButtonText}>{t('login')}</Text>
          </TouchableOpacity>

          {status === 'error' && (
            <TouchableOpacity style={styles.secondaryButton} onPress={() => router.replace('/register')}>
              <Text style={styles.secondaryButtonText}>{t('register')}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24,
      backgroundColor: colors.background,
    },
    card: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 24,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    iconWrap: {
      width: 76,
      height: 76,
      borderRadius: 38,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.surfaceVariant,
      borderWidth: 2,
      marginBottom: 16,
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      textAlign: 'center',
    },
    message: {
      marginTop: 10,
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
    },
    actions: {
      width: '100%',
      marginTop: 20,
      gap: 12,
    },
    primaryButton: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      padding: 14,
      alignItems: 'center',
    },
    primaryButtonText: {
      color: colors.onPrimary,
      fontSize: 16,
      fontWeight: '600',
    },
    secondaryButton: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 14,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryButtonText: {
      color: colors.primary,
      fontSize: 16,
      fontWeight: '600',
    },
  });

