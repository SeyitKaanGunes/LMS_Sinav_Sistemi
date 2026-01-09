'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function SettingsSecurityPage() {
    const router = useRouter();
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);

    // 2FA Setup
    const [showSetup, setShowSetup] = useState(false);
    const [qrCodeUri, setQrCodeUri] = useState('');
    const [secret, setSecret] = useState('');
    const [verificationCode, setVerificationCode] = useState('');
    const [setupLoading, setSetupLoading] = useState(false);

    // 2FA Disable
    const [showDisable, setShowDisable] = useState(false);
    const [disableCode, setDisableCode] = useState('');

    useEffect(() => {
        fetchUser();
    }, []);

    const fetchUser = async () => {
        try {
            const token = localStorage.getItem('accessToken');
            const res = await fetch('http://localhost:4000/api/auth/me', {
                headers: { Authorization: `Bearer ${token}` },
            });

            if (res.ok) {
                const data = await res.json();
                setUser(data.user);
                setTwoFactorEnabled(data.user.twoFactorEnabled);
            }
        } catch (error) {
            console.error('Failed to fetch user:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSetup2FA = async () => {
        setSetupLoading(true);
        try {
            const token = localStorage.getItem('accessToken');
            const res = await fetch('http://localhost:4000/api/2fa/enable', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            if (res.ok) {
                const data = await res.json();
                setSecret(data.secret);
                setQrCodeUri(data.qrCode);
                setShowSetup(true);
            } else {
                const errorData = await res.json();
                alert(errorData.message || 'Failed to setup 2FA');
            }
        } catch (error) {
            console.error('2FA setup error:', error);
            alert('Error setting up 2FA');
        } finally {
            setSetupLoading(false);
        }
    };

    const handleVerify2FA = async () => {
        if (verificationCode.length !== 6) {
            alert('Please enter a 6-digit code');
            return;
        }

        try {
            const token = localStorage.getItem('accessToken');
            const res = await fetch('http://localhost:4000/api/2fa/verify', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ token: verificationCode }),
            });

            if (res.ok) {
                alert('2FA enabled successfully!');
                setShowSetup(false);
                setTwoFactorEnabled(true);
                setVerificationCode('');
                fetchUser();
            } else {
                const data = await res.json();
                alert(data.message || 'Invalid verification code');
            }
        } catch (error) {
            console.error('2FA verify error:', error);
            alert('Error verifying code');
        }
    };

    const handleDisable2FA = async () => {
        if (disableCode.length !== 6) {
            alert('Please enter a 6-digit code');
            return;
        }

        const password = prompt('Please enter your password to disable 2FA:');
        if (!password) return;

        try {
            const token = localStorage.getItem('accessToken');
            const res = await fetch('http://localhost:4000/api/2fa/disable', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ token: disableCode, password }),
            });

            if (res.ok) {
                alert('2FA disabled successfully!');
                setShowDisable(false);
                setTwoFactorEnabled(false);
                setDisableCode('');
                fetchUser();
            } else {
                const data = await res.json();
                alert(data.message || 'Invalid verification code');
            }
        } catch (error) {
            console.error('2FA disable error:', error);
            alert('Error disabling 2FA');
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <div className="text-lg">Loading...</div>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto p-6">
            <h1 className="text-3xl font-bold mb-8">Security Settings</h1>

            {/* 2FA Section */}
            <div className="bg-white rounded-lg shadow-md p-6 mb-6">
                <div className="flex items-center justify-between mb-4">
                    <div>
                        <h2 className="text-xl font-semibold">Two-Factor Authentication (2FA)</h2>
                        <p className="text-sm text-gray-600 mt-1">
                            Add an extra layer of security to your account
                        </p>
                    </div>
                    <div className="flex items-center">
                        {twoFactorEnabled ? (
                            <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium">
                                ✓ Enabled
                            </span>
                        ) : (
                            <span className="px-3 py-1 bg-gray-100 text-gray-800 rounded-full text-sm font-medium">
                                Disabled
                            </span>
                        )}
                    </div>
                </div>

                {!twoFactorEnabled ? (
                    <>
                        <p className="text-gray-700 mb-4">
                            Protect your account with two-factor authentication using an authenticator app like Google Authenticator or Authy.
                        </p>
                        <button
                            onClick={handleSetup2FA}
                            disabled={setupLoading}
                            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                        >
                            {setupLoading ? 'Setting up...' : 'Enable 2FA'}
                        </button>
                    </>
                ) : (
                    <>
                        <p className="text-gray-700 mb-4">
                            Two-factor authentication is currently enabled. You'll need to enter a code from your authenticator app when logging in.
                        </p>
                        <button
                            onClick={() => setShowDisable(true)}
                            className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                        >
                            Disable 2FA
                        </button>
                    </>
                )}
            </div>

            {/* 2FA Setup Modal */}
            {showSetup && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-lg p-8 max-w-md w-full">
                        <h3 className="text-2xl font-bold mb-4">Setup 2FA</h3>

                        <div className="mb-6">
                            <p className="text-sm text-gray-600 mb-4">
                                1. Scan this QR code with your authenticator app:
                            </p>
                            <div className="flex justify-center mb-4">
                                <img src={qrCodeUri} alt="QR Code" className="w-64 h-64" />
                            </div>

                            <p className="text-sm text-gray-600 mb-2">
                                Or enter this code manually:
                            </p>
                            <div className="bg-gray-100 p-3 rounded font-mono text-center text-sm break-all">
                                {secret}
                            </div>
                        </div>

                        <div className="mb-6">
                            <p className="text-sm text-gray-600 mb-2">
                                2. Enter the 6-digit code from your app:
                            </p>
                            <input
                                type="text"
                                value={verificationCode}
                                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                placeholder="000000"
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg text-center text-2xl tracking-widest"
                                maxLength={6}
                            />
                        </div>

                        <div className="flex gap-3">
                            <button
                                onClick={() => {
                                    setShowSetup(false);
                                    setVerificationCode('');
                                }}
                                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleVerify2FA}
                                disabled={verificationCode.length !== 6}
                                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                            >
                                Verify & Enable
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 2FA Disable Modal */}
            {showDisable && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-lg p-8 max-w-md w-full">
                        <h3 className="text-2xl font-bold mb-4">Disable 2FA</h3>

                        <p className="text-gray-700 mb-4">
                            To disable two-factor authentication, please enter the 6-digit code from your authenticator app:
                        </p>

                        <input
                            type="text"
                            value={disableCode}
                            onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="000000"
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg text-center text-2xl tracking-widest mb-6"
                            maxLength={6}
                        />

                        <div className="flex gap-3">
                            <button
                                onClick={() => {
                                    setShowDisable(false);
                                    setDisableCode('');
                                }}
                                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDisable2FA}
                                disabled={disableCode.length !== 6}
                                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                            >
                                Disable 2FA
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
