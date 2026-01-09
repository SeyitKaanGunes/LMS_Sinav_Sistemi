import { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Switch,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/context/AuthContext';
import { useNotificationSettings } from '@/context/NotificationSettingsContext';
import { useLocale } from '@/context/LocaleContext';
import { useTheme } from '@/context/ThemeContext';
import { Locale } from '@/lib/i18n';
import { api, type TwoFactorEnableResponse } from '@/lib/api';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();
  const { pushEnabled, setPushEnabled } = useNotificationSettings();
  const { locale, setLocale, t, localeNames } = useLocale();
  const { colors, themeMode, setThemeMode } = useTheme();

  const twoFactorEnabled = !!user?.twoFactorEnabled;

  const [emailEnabled, setEmailEnabled] = useState(true);
  const [sendingTest, setSendingTest] = useState<string | null>(null);

  // 2FA
  const [twoFactorSetup, setTwoFactorSetup] = useState<TwoFactorEnableResponse | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableToken, setDisableToken] = useState('');

  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    void loadSettings();
  }, []);

  useEffect(() => {
    if (!twoFactorEnabled) return;
    setTwoFactorSetup(null);
    setTwoFactorCode('');
    setDisableOpen(false);
    setDisablePassword('');
    setDisableToken('');
  }, [twoFactorEnabled]);

  const loadSettings = async () => {
    try {
      const email = await AsyncStorage.getItem('notifications_email');
      if (email !== null) setEmailEnabled(email === 'true');
    } catch (e) {
      console.error('Failed to load settings:', e);
    }
  };

  const toggleEmail = async (value: boolean) => {
    setEmailEnabled(value);
    await AsyncStorage.setItem('notifications_email', String(value));
  };

  const toggleDarkMode = async (value: boolean) => {
    await setThemeMode(value ? 'dark' : 'light');
  };

  const handleLogout = () => {
    Alert.alert(t('logout'), t('logoutConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('logout'),
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/login');
        },
      },
    ]);
  };

  const handleLanguageChange = () => {
    const locales: Locale[] = ['tr', 'en', 'de'];
    Alert.alert(
      t('language'),
      '',
      locales.map((loc) => ({
        text: localeNames[loc] + (loc === locale ? ' ✓' : ''),
        onPress: () => setLocale(loc),
      }))
    );
  };

  const sendTestPush = async (type: 'quiz_result' | 'live_session') => {
    if (!pushEnabled) {
      Alert.alert('Push kapalı', 'Push bildirimleri kapalı. Profil ekranından açabilirsiniz.');
      return;
    }

    try {
      setSendingTest(type);
      await api.request('/push/test-self', {
        method: 'POST',
        body: { type },
      });
      Alert.alert('Gönderildi', 'Test bildirimi gönderildi. Bildirim gelmesi birkaç saniye sürebilir.');
    } catch (err: any) {
      Alert.alert('Hata', err.message || 'Test bildirimi gönderilemedi');
    } finally {
      setSendingTest(null);
    }
  };

  const startTwoFactorSetup = async () => {
    setTwoFactorBusy(true);
    try {
      const data = await api.enableTwoFactor();
      setTwoFactorSetup(data);
      setTwoFactorCode('');
      Alert.alert('2FA Kurulumu', 'Authenticator uygulamanızla QR kodu tarayın veya gizli anahtarı manuel ekleyin.');
    } catch (err: any) {
      Alert.alert(t('error'), err.message || '2FA kurulumu başlatılamadı');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const verifyTwoFactorSetup = async () => {
    if (!twoFactorSetup) return;
    if (twoFactorCode.length !== 6) {
      Alert.alert(t('error'), 'Lütfen 6 haneli kodu girin.');
      return;
    }

    setTwoFactorBusy(true);
    try {
      await api.verifyTwoFactor(twoFactorCode, twoFactorSetup.backupCodes);
      setTwoFactorSetup(null);
      setTwoFactorCode('');
      await refreshUser();
      Alert.alert('Başarılı', '2FA etkinleştirildi.');
    } catch (err: any) {
      Alert.alert(t('error'), err.message || 'Kod doğrulanamadı');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const disableTwoFactor = async () => {
    if (!disablePassword) {
      Alert.alert(t('error'), 'Şifre gerekli.');
      return;
    }
    if (disableToken.length !== 6) {
      Alert.alert(t('error'), 'Lütfen 6 haneli 2FA kodunu girin.');
      return;
    }

    setTwoFactorBusy(true);
    try {
      await api.disableTwoFactor({ password: disablePassword, token: disableToken });
      setDisableOpen(false);
      setDisablePassword('');
      setDisableToken('');
      await refreshUser();
      Alert.alert('Başarılı', '2FA kapatıldı.');
    } catch (err: any) {
      Alert.alert(t('error'), err.message || '2FA kapatılamadı');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{user?.name?.charAt(0).toUpperCase() || '?'}</Text>
        </View>
        <Text style={styles.name}>{user?.name}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        <View style={styles.roleBadge}>
          <Text style={styles.roleText}>{t(user?.role || '')}</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('notifications')}</Text>

        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Ionicons name="notifications-outline" size={22} color={colors.text} />
            <Text style={styles.settingLabel}>{t('pushNotifications')}</Text>
          </View>
          <Switch
            value={pushEnabled}
            onValueChange={setPushEnabled}
            trackColor={{ false: colors.divider, true: colors.primaryLight }}
            thumbColor={pushEnabled ? colors.primary : colors.surfaceVariant}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Ionicons name="mail-outline" size={22} color={colors.text} />
            <Text style={styles.settingLabel}>{t('emailNotifications')}</Text>
          </View>
          <Switch
            value={emailEnabled}
            onValueChange={toggleEmail}
            trackColor={{ false: colors.divider, true: colors.primaryLight }}
            thumbColor={emailEnabled ? colors.primary : colors.surfaceVariant}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Bildirim Testi</Text>

        <TouchableOpacity
          style={[styles.testButton, sendingTest ? styles.buttonDisabled : null]}
          onPress={() => sendTestPush('quiz_result')}
          disabled={!!sendingTest}
        >
          <View style={styles.settingInfo}>
            <Ionicons name="trophy-outline" size={20} color={colors.primary} />
            <Text style={styles.testButtonText}>Quiz sonucu bildirimi gönder</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.testButton, sendingTest ? styles.buttonDisabled : null]}
          onPress={() => sendTestPush('live_session')}
          disabled={!!sendingTest}
        >
          <View style={styles.settingInfo}>
            <Ionicons name="time-outline" size={20} color={colors.primary} />
            <Text style={styles.testButtonText}>Canlı ders hatırlatma bildirimi gönder</Text>
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Güvenlik</Text>

        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Ionicons name="shield-checkmark-outline" size={22} color={colors.text} />
            <Text style={styles.settingLabel}>İki adımlı doğrulama (2FA)</Text>
          </View>
          <Text style={[styles.settingValue, { color: twoFactorEnabled ? colors.success : colors.textMuted }]}>
            {twoFactorEnabled ? 'Aktif' : 'Kapalı'}
          </Text>
        </View>

        {!twoFactorEnabled && !twoFactorSetup && (
          <TouchableOpacity
            style={[styles.primaryAction, twoFactorBusy ? styles.buttonDisabled : null]}
            onPress={startTwoFactorSetup}
            disabled={twoFactorBusy}
          >
            {twoFactorBusy ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.primaryActionText}>2FA Etkinleştir</Text>
            )}
          </TouchableOpacity>
        )}

        {!twoFactorEnabled && twoFactorSetup && (
          <View style={styles.twoFactorBox}>
            <Text style={styles.helperText}>
              1) QR kodu tarayın veya gizli anahtarı manuel ekleyin. 2) Uygulamadaki 6 haneli kodu girip onaylayın.
            </Text>

            <View style={styles.qrContainer}>
              <Image source={{ uri: twoFactorSetup.qrCode }} style={styles.qrImage} />
            </View>

            <Text style={styles.helperText}>Gizli anahtar:</Text>
            <View style={styles.monoBox}>
              <Text style={styles.monoText}>{twoFactorSetup.secret}</Text>
            </View>

            <Text style={[styles.helperText, { marginTop: 12 }]}>
              Yedek kodlar (kaybederseniz giriş için kullanılır):
            </Text>
            <View style={styles.backupCodesBox}>
              {twoFactorSetup.backupCodes.map((code) => (
                <Text key={code} style={styles.backupCodeText}>
                  {code}
                </Text>
              ))}
            </View>

            <TextInput
              style={styles.twoFactorInput}
              placeholder="000000"
              placeholderTextColor={colors.placeholder}
              value={twoFactorCode}
              onChangeText={(v) => setTwoFactorCode(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
            />

            <TouchableOpacity
              style={[
                styles.primaryAction,
                (twoFactorBusy || twoFactorCode.length !== 6) ? styles.buttonDisabled : null,
              ]}
              onPress={verifyTwoFactorSetup}
              disabled={twoFactorBusy || twoFactorCode.length !== 6}
            >
              {twoFactorBusy ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={styles.primaryActionText}>Doğrula ve Aç</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryAction}
              onPress={() => {
                setTwoFactorSetup(null);
                setTwoFactorCode('');
              }}
              disabled={twoFactorBusy}
            >
              <Text style={styles.secondaryActionText}>{t('cancel')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {twoFactorEnabled && (
          <>
            {!disableOpen ? (
              <TouchableOpacity style={styles.dangerAction} onPress={() => setDisableOpen(true)}>
                <Text style={styles.dangerActionText}>2FA Kapat</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.twoFactorBox}>
                <Text style={styles.helperText}>
                  2FA kapatmak için şifrenizi ve authenticator kodunu girin.
                </Text>

                <TextInput
                  style={styles.input}
                  placeholder="Şifre"
                  placeholderTextColor={colors.placeholder}
                  value={disablePassword}
                  onChangeText={setDisablePassword}
                  secureTextEntry
                  autoComplete="password"
                />

                <TextInput
                  style={styles.twoFactorInput}
                  placeholder="000000"
                  placeholderTextColor={colors.placeholder}
                  value={disableToken}
                  onChangeText={(v) => setDisableToken(v.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                />

                <TouchableOpacity
                  style={[styles.dangerAction, twoFactorBusy ? styles.buttonDisabled : null]}
                  onPress={disableTwoFactor}
                  disabled={twoFactorBusy}
                >
                  {twoFactorBusy ? (
                    <ActivityIndicator color={colors.onPrimary} />
                  ) : (
                    <Text style={styles.dangerActionText}>Kapatmayı Onayla</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryAction}
                  onPress={() => {
                    setDisableOpen(false);
                    setDisablePassword('');
                    setDisableToken('');
                  }}
                  disabled={twoFactorBusy}
                >
                  <Text style={styles.secondaryActionText}>{t('cancel')}</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('settings')}</Text>

        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Ionicons name="moon-outline" size={22} color={colors.text} />
            <Text style={styles.settingLabel}>{t('darkMode')}</Text>
          </View>
          <Switch
            value={themeMode === 'dark'}
            onValueChange={toggleDarkMode}
            trackColor={{ false: colors.divider, true: colors.primaryLight }}
            thumbColor={themeMode === 'dark' ? colors.primary : colors.surfaceVariant}
          />
        </View>

        <TouchableOpacity style={styles.settingRow} onPress={handleLanguageChange}>
          <View style={styles.settingInfo}>
            <Ionicons name="language-outline" size={22} color={colors.text} />
            <Text style={styles.settingLabel}>{t('language')}</Text>
          </View>
          <View style={styles.settingRight}>
            <Text style={styles.settingValue}>{localeNames[locale]}</Text>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('about')}</Text>
        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Ionicons name="information-circle-outline" size={22} color={colors.text} />
            <Text style={styles.settingLabel}>{t('version')}</Text>
          </View>
          <Text style={styles.settingValue}>1.0.0</Text>
        </View>
      </View>

      <View style={styles.section}>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={22} color={colors.error} />
          <Text style={[styles.logoutText, { color: colors.error }]}>{t('logout')}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>{t('appName')} © 2026</Text>
      </View>
    </ScrollView>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      backgroundColor: colors.surface,
      padding: 24,
      alignItems: 'center',
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    avatar: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 12,
    },
    avatarText: {
      fontSize: 32,
      fontWeight: 'bold',
      color: colors.onPrimary,
    },
    name: {
      fontSize: 20,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 4,
    },
    email: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 8,
    },
    roleBadge: {
      backgroundColor: colors.surfaceVariant,
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 12,
    },
    roleText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
    },
    section: {
      backgroundColor: colors.surface,
      marginTop: 16,
      paddingHorizontal: 16,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textMuted,
      textTransform: 'uppercase',
      paddingTop: 16,
      paddingBottom: 8,
    },
    settingRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    settingInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    settingLabel: {
      fontSize: 16,
      color: colors.text,
    },
    settingRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    settingValue: {
      fontSize: 15,
      color: colors.textMuted,
    },
    testButton: {
      marginBottom: 10,
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.border,
    },
    testButtonText: {
      fontSize: 15,
      color: colors.text,
      fontWeight: '600',
    },
    input: {
      backgroundColor: colors.inputBackground,
      borderRadius: 12,
      padding: 14,
      fontSize: 16,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      color: colors.text,
    },
    primaryAction: {
      marginTop: 12,
      backgroundColor: colors.primary,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: 'center',
    },
    primaryActionText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: '700',
    },
    dangerAction: {
      marginTop: 12,
      backgroundColor: colors.error,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: 'center',
    },
    dangerActionText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: '700',
    },
    secondaryAction: {
      marginTop: 10,
      paddingVertical: 10,
      borderRadius: 10,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceVariant,
    },
    secondaryActionText: {
      color: colors.textSecondary,
      fontSize: 14,
      fontWeight: '600',
    },
    buttonDisabled: {
      opacity: 0.6,
    },
    twoFactorBox: {
      marginTop: 12,
      marginBottom: 16,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceVariant,
      gap: 10,
    },
    helperText: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    qrContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
    },
    qrImage: {
      width: 200,
      height: 200,
      borderRadius: 12,
      backgroundColor: colors.surface,
    },
    monoBox: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 10,
    },
    monoText: {
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      color: colors.text,
      fontSize: 13,
    },
    backupCodesBox: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 10,
      gap: 4,
    },
    backupCodeText: {
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      color: colors.text,
      fontSize: 13,
    },
    twoFactorInput: {
      backgroundColor: colors.inputBackground,
      borderRadius: 12,
      padding: 14,
      fontSize: 20,
      letterSpacing: 6,
      textAlign: 'center',
      borderWidth: 1,
      borderColor: colors.inputBorder,
      color: colors.text,
    },
    logoutButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 16,
    },
    logoutText: {
      fontSize: 16,
      fontWeight: '500',
    },
    footer: {
      alignItems: 'center',
      padding: 24,
    },
    footerText: {
      fontSize: 12,
      color: colors.textMuted,
    },
  });
