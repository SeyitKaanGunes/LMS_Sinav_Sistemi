'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';

interface LtiPlatform {
    id: string;
    name: string;
    url: string;
    clientId: string;
    enabled: boolean;
    createdAt: string;
}

interface ToolConfig {
    loginUrl: string;
    launchUrl: string;
    jwksUrl: string;
    deepLinkUrl: string;
}

export default function LtiSettingsPage() {
    const [loading, setLoading] = useState(true);
    const [platforms, setPlatforms] = useState<LtiPlatform[]>([]);
    const [toolConfig, setToolConfig] = useState<ToolConfig | null>(null);
    const [showModal, setShowModal] = useState(false);
    const [editingPlatform, setEditingPlatform] = useState<any>(null);

    const [formData, setFormData] = useState({
        name: '',
        url: '',
        clientId: '',
        authenticationEndpoint: '',
        accesstokenEndpoint: '',
        authorizationServer: '',
        publicKey: '',
        keySetUrl: '',
        deploymentId: '',
        enabled: true,
    });

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const [platformsRes, configRes] = await Promise.all([
                api.request('/lti/platforms'),
                api.request('/lti/tool-config'),
            ]);

            setPlatforms(platformsRes.platforms);
            setToolConfig(configRes.config);
        } catch (error) {
            console.error('Failed to load LTI data:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            if (editingPlatform) {
                await api.request(`/lti/platforms/${editingPlatform.id}`, {
                    method: 'PATCH',
                    body: formData,
                });
            } else {
                await api.request('/lti/platforms', {
                    method: 'POST',
                    body: formData,
                });
            }

            setShowModal(false);
            setEditingPlatform(null);
            resetForm();
            loadData();
        } catch (error: any) {
            alert('Hata: ' + (error.message || 'Kayıt başarısız'));
        }
    };

    const handleEdit = async (platform: LtiPlatform) => {
        try {
            const { platform: fullPlatform } = await api.request(`/lti/platforms/${platform.id}`);
            setEditingPlatform(fullPlatform);
            setFormData(fullPlatform);
            setShowModal(true);
        } catch (error: any) {
            alert('Hata: ' + (error.message || 'Yükleme başarısız'));
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Bu LTI platform yapılandırmasını silmek istediğinizden emin misiniz?'))
            return;

        try {
            await api.request(`/lti/platforms/${id}`, { method: 'DELETE' });
            loadData();
        } catch (error: any) {
            alert('Hata: ' + (error.message || 'Silme başarısız'));
        }
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        alert('📋 Panoya kopyalandı!');
    };

    const resetForm = () => {
        setFormData({
            name: '',
            url: '',
            clientId: '',
            authenticationEndpoint: '',
            accesstokenEndpoint: '',
            authorizationServer: '',
            publicKey: '',
            keySetUrl: '',
            deploymentId: '',
            enabled: true,
        });
    };

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <LoadingSpinner size="lg" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">LTI 1.3 Ayarları</h1>
                    <p className="text-gray-600 dark:text-gray-400 mt-1">
                        Learning Tools Interoperability - Canvas, Moodle, Blackboard entegrasyonu
                    </p>
                </div>
                <button
                    onClick={() => {
                        resetForm();
                        setEditingPlatform(null);
                        setShowModal(true);
                    }}
                    className="btn btn-primary"
                >
                    + Yeni Platform
                </button>
            </div>

            {/* Tool Configuration */}
            {toolConfig && (
                <div className="card bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800">
                    <h3 className="font-semibold text-blue-900 dark:text-blue-300 mb-3">
                        🔧 Tool Configuration URLs
                    </h3>
                    <p className="text-sm text-blue-800 dark:text-blue-400 mb-4">
                        Bu URL'leri LMS platformunda (Canvas, Moodle, vb.) tool registration için kullanın
                    </p>

                    <div className="space-y-2 text-sm">
                        <div className="flex items-center justify-between bg-white dark:bg-gray-800 p-2 rounded">
                            <span className="font-medium">Login URL:</span>
                            <div className="flex items-center gap-2">
                                <code className="text-xs">{toolConfig.loginUrl}</code>
                                <button
                                    onClick={() => copyToClipboard(toolConfig.loginUrl)}
                                    className="btn btn-secondary btn-sm"
                                >
                                    📋
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between bg-white dark:bg-gray-800 p-2 rounded">
                            <span className="font-medium">Launch URL:</span>
                            <div className="flex items-center gap-2">
                                <code className="text-xs">{toolConfig.launchUrl}</code>
                                <button
                                    onClick={() => copyToClipboard(toolConfig.launchUrl)}
                                    className="btn btn-secondary btn-sm"
                                >
                                    📋
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between bg-white dark:bg-gray-800 p-2 rounded">
                            <span className="font-medium">JWKS URL:</span>
                            <div className="flex items-center gap-2">
                                <code className="text-xs">{toolConfig.jwksUrl}</code>
                                <button
                                    onClick={() => copyToClipboard(toolConfig.jwksUrl)}
                                    className="btn btn-secondary btn-sm"
                                >
                                    📋
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Info Alert */}
            <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                <h3 className="font-semibold text-yellow-900 dark:text-yellow-300 mb-2">
                    ⚠️ LTI 1.3 Notları
                </h3>
                <ul className="text-sm text-yellow-800 dark:text-yellow-400 list-disc list-inside space-y-1">
                    <li>LTI platformu ekledikten sonra Canvas/Moodle'da manuel registration yapılmalı</li>
                    <li>Public key veya JWKS URL zorunludur</li>
                    <li>Test için ngrok gibi public URL gerekebilir</li>
                </ul>
            </div>

            {/* Platforms List */}
            {platforms.length === 0 ? (
                <div className="card text-center py-12">
                    <p className="text-gray-500">Henüz LTI platform yapılandırması yok</p>
                    <button onClick={() => setShowModal(true)} className="btn btn-primary mt-4">
                        İlk Platform'u Ekle
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4">
                    {platforms.map((platform) => (
                        <div key={platform.id} className="card">
                            <div className="flex items-start justify-between">
                                <div className="flex-1">
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                                            {platform.name}
                                        </h3>
                                        <span
                                            className={`px-2 py-1 text-xs font-medium rounded ${platform.enabled
                                                    ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                                                    : 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400'
                                                }`}
                                        >
                                            {platform.enabled ? 'Aktif' : 'Devre Dışı'}
                                        </span>
                                    </div>

                                    <div className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                                        <p>
                                            <span className="font-medium">URL:</span> {platform.url}
                                        </p>
                                        <p>
                                            <span className="font-medium">Client ID:</span> {platform.clientId}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        onClick={() => handleEdit(platform)}
                                        className="btn btn-secondary btn-sm"
                                    >
                                        Düzenle
                                    </button>
                                    <button
                                        onClick={() => handleDelete(platform.id)}
                                        className="btn btn-danger btn-sm"
                                    >
                                        Sil
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Create/Edit Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                        <div className="p-6">
                            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                                {editingPlatform ? 'LTI Platform Düzenle' : 'Yeni LTI Platform'}
                            </h2>

                            <form onSubmit={handleSubmit} className="space-y-4">
                                {/* Basic Info */}
                                <div>
                                    <label className="label">Platform Adı</label>
                                    <input
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        className="input"
                                        required
                                        placeholder="örn: Canvas Production"
                                    />
                                </div>

                                <div>
                                    <label className="label">Platform URL</label>
                                    <input
                                        type="text"
                                        value={formData.url}
                                        onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                                        className="input"
                                        required
                                        placeholder="https://canvas.instructure.com"
                                    />
                                </div>

                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="enabled"
                                        checked={formData.enabled}
                                        onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                                    />
                                    <label htmlFor="enabled" className="text-sm">
                                        Aktif
                                    </label>
                                </div>

                                {/* Client Info */}
                                <div className="border-t pt-4">
                                    <h3 className="font-semibold mb-3">Client Bilgileri</h3>

                                    <div className="space-y-3">
                                        <div>
                                            <label className="label">Client ID *</label>
                                            <input
                                                type="text"
                                                value={formData.clientId}
                                                onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                                                className="input"
                                                required
                                                placeholder="LMS'den alınan Client ID"
                                            />
                                        </div>

                                        <div>
                                            <label className="label">Deployment ID (opsiyonel)</label>
                                            <input
                                                type="text"
                                                value={formData.deploymentId}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, deploymentId: e.target.value })
                                                }
                                                className="input"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* OIDC Endpoints */}
                                <div className="border-t pt-4">
                                    <h3 className="font-semibold mb-3">OIDC Endpoints</h3>

                                    <div className="space-y-3">
                                        <div>
                                            <label className="label">Authentication Endpoint *</label>
                                            <input
                                                type="text"
                                                value={formData.authenticationEndpoint}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, authenticationEndpoint: e.target.value })
                                                }
                                                className="input"
                                                required
                                                placeholder="https://canvas.instructure.com/api/lti/authorize_redirect"
                                            />
                                        </div>

                                        <div>
                                            <label className="label">Access Token Endpoint *</label>
                                            <input
                                                type="text"
                                                value={formData.accesstokenEndpoint}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, accesstokenEndpoint: e.target.value })
                                                }
                                                className="input"
                                                required
                                                placeholder="https://canvas.instructure.com/login/oauth2/token"
                                            />
                                        </div>

                                        <div>
                                            <label className="label">Authorization Server (opsiyonel)</label>
                                            <input
                                                type="text"
                                                value={formData.authorizationServer}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, authorizationServer: e.target.value })
                                                }
                                                className="input"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* JWK */}
                                <div className="border-t pt-4">
                                    <h3 className="font-semibold mb-3">Public Key</h3>

                                    <div className="space-y-3">
                                        <div>
                                            <label className="label">JWKS URL (tercih edilen)</label>
                                            <input
                                                type="text"
                                                value={formData.keySetUrl}
                                                onChange={(e) => setFormData({ ...formData, keySetUrl: e.target.value })}
                                                className="input"
                                                placeholder="https://canvas.instructure.com/api/lti/security/jwks"
                                            />
                                        </div>

                                        <div>
                                            <label className="label">Public Key (PEM format, alternatif)</label>
                                            <textarea
                                                value={formData.publicKey}
                                                onChange={(e) => setFormData({ ...formData, publicKey: e.target.value })}
                                                className="input"
                                                rows={4}
                                                placeholder="-----BEGIN PUBLIC KEY-----..."
                                            />
                                            <p className="text-xs text-gray-500 mt-1">
                                                JWKS URL veya Public Key'den en az biri gerekli
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex gap-3 justify-end border-t pt-4">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowModal(false);
                                            setEditingPlatform(null);
                                            resetForm();
                                        }}
                                        className="btn btn-secondary"
                                    >
                                        İptal
                                    </button>
                                    <button type="submit" className="btn btn-primary">
                                        {editingPlatform ? 'Güncelle' : 'Oluştur'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
