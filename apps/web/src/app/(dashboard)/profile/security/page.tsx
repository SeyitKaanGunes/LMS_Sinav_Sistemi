'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export default function SecurityPage() {
  const { user } = useAuth();
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [setupMode, setSetupMode] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    // Check if 2FA is enabled
    if (user?.twoFactorEnabled) {
      setTwoFactorEnabled(true);
    }
  }, [user]);

  const startSetup = async () => {
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/2fa/enable`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Setup failed');
      }

      const data = await res.json();
      setSecret(data.secret);
      // Backend already returns data URL in qrCode field
      setQrCodeUrl(data.qrCode);
      setSetupMode(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const verifyAndEnable = async () => {
    if (verifyCode.length !== 6) {
      setError('Lütfen 6 haneli kodu girin');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/2fa/verify`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token: verifyCode }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Verification failed');
      }

      setTwoFactorEnabled(true);
      setSetupMode(false);
      setSuccess('2FA başarıyla etkinleştirildi!');
      setVerifyCode('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const disable2FA = async () => {
    if (disableCode.length !== 6) {
      setError('Lütfen 6 haneli kodu girin');
      return;
    }

    const password = prompt('2FA\'yı devre dışı bırakmak için şifrenizi girin:');
    if (!password) return;

    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/2fa/disable`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token: disableCode, password }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Disable failed');
      }

      setTwoFactorEnabled(false);
      setSuccess('2FA devre dışı bırakıldı');
      setDisableCode('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold dark:text-white">Güvenlik Ayarları</h1>

      {error && (
        <div className="p-4 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 rounded-lg">
          {error}
        </div>
      )}

      {success && (
        <div className="p-4 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded-lg">
          {success}
        </div>
      )}

      {/* 2FA Section */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4 dark:text-white">
          İki Faktörlü Kimlik Doğrulama (2FA)
        </h2>

        {!twoFactorEnabled && !setupMode && (
          <div className="space-y-4">
            <p className="text-gray-600 dark:text-gray-400">
              Hesabınızı daha güvenli hale getirmek için 2FA'yı etkinleştirin.
              Google Authenticator veya benzeri bir uygulama kullanmanız gerekecek.
            </p>
            <button
              onClick={startSetup}
              disabled={loading}
              className="btn btn-primary"
            >
              {loading ? 'Yükleniyor...' : '2FA Etkinleştir'}
            </button>
          </div>
        )}

        {setupMode && (
          <div className="space-y-4">
            <div className="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg">
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                1. Authenticator uygulamanızla QR kodu tarayın veya aşağıdaki kodu manuel olarak girin.
              </p>

              {qrCodeUrl && (
                <div className="flex justify-center mb-4">
                  <img src={qrCodeUrl} alt="2FA QR Code" className="w-48 h-48" />
                </div>
              )}

              <div className="bg-gray-100 dark:bg-gray-600 p-2 rounded text-center font-mono text-sm break-all">
                {secret}
              </div>
            </div>

            <div>
              <label className="label">2. Uygulamadaki 6 haneli kodu girin:</label>
              <input
                type="text"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="input text-center text-2xl tracking-widest"
                maxLength={6}
              />
            </div>

            <div className="flex space-x-2">
              <button
                onClick={() => setSetupMode(false)}
                className="btn btn-secondary"
              >
                İptal
              </button>
              <button
                onClick={verifyAndEnable}
                disabled={loading || verifyCode.length !== 6}
                className="btn btn-primary"
              >
                {loading ? 'Doğrulanıyor...' : 'Doğrula ve Etkinleştir'}
              </button>
            </div>
          </div>
        )}

        {twoFactorEnabled && !setupMode && (
          <div className="space-y-4">
            <div className="flex items-center space-x-2 text-green-600 dark:text-green-400">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
              <span className="font-medium">2FA Aktif</span>
            </div>

            <div className="border-t dark:border-gray-600 pt-4">
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                2FA'yı devre dışı bırakmak için authenticator uygulamanızdaki kodu girin:
              </p>
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="input w-32 text-center"
                  maxLength={6}
                />
                <button
                  onClick={disable2FA}
                  disabled={loading || disableCode.length !== 6}
                  className="btn bg-red-600 hover:bg-red-700 text-white"
                >
                  {loading ? 'İşleniyor...' : 'Devre Dışı Bırak'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Connected Accounts */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4 dark:text-white">Bağlı Hesaplar</h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
            <div className="flex items-center space-x-3">
              <svg className="w-6 h-6" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span className="dark:text-white">Google</span>
            </div>
            {user?.googleId ? (
              <span className="text-sm text-green-600 dark:text-green-400">Bağlı</span>
            ) : (
              <span className="text-sm text-gray-500">Bağlı değil</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
