'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import { useTheme } from '@/context/ThemeContext';
import { api } from '@/lib/api';
import { Locale } from '@/lib/i18n';

export default function ProfilePage() {
  const { user } = useAuth();
  const { locale, setLocale, t, localeNames } = useLocale();
  const { theme, toggleTheme } = useTheme();

  const [name, setName] = useState(user?.name || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await api.updateUser(user!.id, { name });
      // Update localStorage
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        const parsed = JSON.parse(storedUser);
        parsed.name = name;
        localStorage.setItem('user', JSON.stringify(parsed));
      }
      setMessage({ type: 'success', text: t('profileUpdated') });
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || t('error') });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: t('passwordMismatch') });
      return;
    }
    setChangingPassword(true);
    setMessage(null);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage({ type: 'success', text: t('passwordChanged') });
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || t('passwordChangeError') });
    } finally {
      setChangingPassword(false);
    }
  };

  const locales: Locale[] = ['tr', 'en', 'de'];

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
        {t('profile')}
      </h1>

      {message && (
        <div
          className={`p-4 rounded-lg ${message.type === 'success'
            ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
            : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
            }`}
        >
          {message.text}
        </div>
      )}

      {/* Profile Info */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          {t('profileInfo')}
        </h2>

        <div className="mb-4 flex items-center space-x-4">
          <div className="w-16 h-16 rounded-full bg-blue-600 flex items-center justify-center text-white text-2xl font-bold">
            {user?.name?.charAt(0).toUpperCase() || '?'}
          </div>
          <div>
            <p className="font-medium text-gray-900 dark:text-white">{user?.name}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400">{user?.email}</p>
            <span className="inline-block mt-1 text-xs px-2 py-1 bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 rounded">
              {t(user?.role as any)}
            </span>
          </div>
        </div>

        <form onSubmit={handleUpdateProfile} className="space-y-4">
          <div>
            <label className="label">{t('name')}</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input"
              required
            />
          </div>
          <div>
            <label className="label">{t('email')}</label>
            <input
              type="email"
              value={user?.email || ''}
              className="input bg-gray-100 dark:bg-gray-700"
              disabled
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="btn btn-primary"
          >
            {saving ? t('loading') : t('updateProfile')}
          </button>
        </form>
      </div>

      {/* Account Settings */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          {t('accountSettings')}
        </h2>

        <div className="space-y-4">
          {/* Language */}
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900 dark:text-white">{t('language')}</p>
              <p className="text-sm text-gray-500 dark:text-gray-400">{localeNames[locale]}</p>
            </div>
            <div className="flex space-x-2">
              {locales.map((loc) => (
                <button
                  key={loc}
                  onClick={() => setLocale(loc)}
                  className={`px-3 py-1 rounded text-sm ${locale === loc
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                    }`}
                >
                  {localeNames[loc]}
                </button>
              ))}
            </div>
          </div>

          {/* Theme */}
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900 dark:text-white">{t('theme')}</p>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {theme === 'light' ? t('lightMode') : t('darkMode')}
              </p>
            </div>
            <button
              onClick={toggleTheme}
              className="px-4 py-2 rounded bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300"
            >
              {theme === 'light' ? '🌙' : '☀️'} {theme === 'light' ? t('darkMode') : t('lightMode')}
            </button>
          </div>
        </div>
      </div>

      {/* Security Settings */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          🔐 Güvenlik Ayarları
        </h2>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900 dark:text-white">İki Faktörlü Doğrulama (2FA)</p>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {(user as any)?.twoFactorEnabled
                  ? '✓ Etkin - Hesabınız ekstra güvenlikle korunuyor'
                  : 'Hesabınıza ekstra güvenlik katmanı ekleyin'}
              </p>
            </div>
            <a
              href="/profile/security"
              className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700"
            >
              {(user as any)?.twoFactorEnabled ? 'Yönet' : 'Etkinleştir'}
            </a>
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          {t('changePassword')}
        </h2>

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="label">{t('currentPassword')}</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="input"
              required
            />
          </div>
          <div>
            <label className="label">{t('newPassword')}</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="input"
              required
            />
          </div>
          <div>
            <label className="label">{t('confirmPassword')}</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="input"
              required
            />
          </div>
          <button
            type="submit"
            disabled={changingPassword}
            className="btn btn-primary"
          >
            {changingPassword ? t('loading') : t('changePassword')}
          </button>
        </form>
      </div>
    </div>
  );
}

