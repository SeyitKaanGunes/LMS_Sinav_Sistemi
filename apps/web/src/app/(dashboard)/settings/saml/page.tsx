'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';

interface SamlConfig {
    id: string;
    name: string;
    enabled: boolean;
    spEntityId: string;
    spCallbackUrl: string;
    idpSsoUrl: string;
    autoCreateUsers: boolean;
    defaultRole: string;
    createdAt: string;
}

export default function SamlSettingsPage() {
    const [loading, setLoading] = useState(true);
    const [configs, setConfigs] = useState<SamlConfig[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [showMetadataImport, setShowMetadataImport] = useState(false);
    const [editingConfig, setEditingConfig] = useState<any>(null);
    const [metadataXml, setMetadataXml] = useState('');

    const [formData, setFormData] = useState({
        name: '',
        enabled: true,
        spEntityId: `${window.location.origin}/saml/metadata`,
        spCallbackUrl: `${window.location.origin.replace('3000', '4000')}/api/auth/saml/callback`,
        idpEntityId: '',
        idpSsoUrl: '',
        idpCertificate: '',
        idpLogoutUrl: '',
        idpMetadataUrl: '',
        nameIdFormat: 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress',
        emailAttr: 'email',
        firstNameAttr: 'firstName',
        lastNameAttr: 'lastName',
        autoCreateUsers: true,
        defaultRole: 'STUDENT',
        signRequest: false,
    });

    useEffect(() => {
        loadConfigs();
    }, []);

    const loadConfigs = async () => {
        try {
            const { configs } = await api.request('/saml/configs');
            setConfigs(configs);
        } catch (error) {
            console.error('Failed to load SAML configs:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleImportMetadata = async () => {
        try {
            const { data } = await api.request('/saml/configs/import-metadata', {
                method: 'POST',
                body: { metadataXml },
            });

            // Auto-fill form with parsed metadata
            setFormData({
                ...formData,
                idpEntityId: data.entityId || '',
                idpSsoUrl: data.ssoUrl,
                idpCertificate: data.certificate,
                idpLogoutUrl: data.logoutUrl || '',
            });

            setShowMetadataImport(false);
            setMetadataXml('');
            alert('✅ Metadata başarıyla import edildi!');
        } catch (error: any) {
            alert('❌ Import hatası: ' + (error.message || 'Bilinmeyen hata'));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            if (editingConfig) {
                await api.request(`/saml/configs/${editingConfig.id}`, {
                    method: 'PATCH',
                    body: formData,
                });
            } else {
                await api.request('/saml/configs', {
                    method: 'POST',
                    body: formData,
                });
            }

            setShowModal(false);
            setEditingConfig(null);
            resetForm();
            loadConfigs();
        } catch (error: any) {
            alert('Hata: ' + (error.message || 'Kayıt başarısız'));
        }
    };

    const handleEdit = async (config: SamlConfig) => {
        try {
            const { config: fullConfig } = await api.request(`/saml/configs/${config.id}`);
            setEditingConfig(fullConfig);
            setFormData(fullConfig);
            setShowModal(true);
        } catch (error: any) {
            alert('Hata: ' + (error.message || 'Yükleme başarısız'));
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Bu SAML yapılandırmasını silmek istediğinizden emin misiniz?')) return;

        try {
            await api.request(`/saml/configs/${id}`, { method: 'DELETE' });
            loadConfigs();
        } catch (error: any) {
            alert('Hata: ' + (error.message || 'Silme başarısız'));
        }
    };

    const handleDownloadMetadata = (configId: string, configName: string) => {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
        const metadataUrl = `${apiUrl}/api/auth/saml/${configId}/metadata`;

        // Open in new tab
        window.open(metadataUrl, '_blank');
    };

    const resetForm = () => {
        setFormData({
            name: '',
            enabled: true,
            spEntityId: `${window.location.origin}/saml/metadata`,
            spCallbackUrl: `${window.location.origin.replace('3000', '4000')}/api/auth/saml/callback`,
            idpEntityId: '',
            idpSsoUrl: '',
            idpCertificate: '',
            idpLogoutUrl: '',
            idpMetadataUrl: '',
            nameIdFormat: 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress',
            emailAttr: 'email',
            firstNameAttr: 'firstName',
            lastNameAttr: 'lastName',
            autoCreateUsers: true,
            defaultRole: 'STUDENT',
            signRequest: false,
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
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">SAML/SSO Ayarları</h1>
                    <p className="text-gray-600 dark:text-gray-400 mt-1">
                        Kurumsal Tekli Oturum Açma (Single Sign-On) yapılandırması
                    </p>
                </div>
                <button
                    onClick={() => {
                        resetForm();
                        setEditingConfig(null);
                        setShowModal(true);
                    }}
                    className="btn btn-primary"
                >
                    + Yeni Yapılandırma
                </button>
            </div>

            {/* Info Alert */}
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                <h3 className="font-semibold text-blue-900 dark:text-blue-300 mb-2">
                    💡 SAML 2.0 SSO Entegrasyonu
                </h3>
                <p className="text-sm text-blue-800 dark:text-blue-400">
                    Okta, Azure AD (Microsoft Entra), Google Workspace, OneLogin gibi kurumsal kimlik sağlayıcıları ile entegrasyon.
                </p>
            </div>

            {/* Configs List */}
            {configs.length === 0 ? (
                <div className="card text-center py-12">
                    <p className="text-gray-500">Henüz SAML yapılandırması yok</p>
                    <button
                        onClick={() => setShowModal(true)}
                        className="btn btn-primary mt-4"
                    >
                        İlk Yapılandırmayı Oluştur
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4">
                    {configs.map((config) => (
                        <div key={config.id} className="card">
                            <div className="flex items-start justify-between">
                                <div className="flex-1">
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                                            {config.name}
                                        </h3>
                                        <span
                                            className={`px-2 py-1 text-xs font-medium rounded ${config.enabled
                                                    ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                                                    : 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400'
                                                }`}
                                        >
                                            {config.enabled ? 'Aktif' : 'Devre Dışı'}
                                        </span>
                                    </div>

                                    <div className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                                        <p>
                                            <span className="font-medium">SP Entity ID:</span> {config.spEntityId}
                                        </p>
                                        <p>
                                            <span className="font-medium">IdP SSO URL:</span> {config.idpSsoUrl}
                                        </p>
                                        <p>
                                            <span className="font-medium">Varsayılan Rol:</span> {config.defaultRole}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        onClick={() => handleDownloadMetadata(config.id, config.name)}
                                        className="btn btn-secondary btn-sm"
                                    >
                                        📥 SP Metadata
                                    </button>
                                    <button
                                        onClick={() => handleEdit(config)}
                                        className="btn btn-secondary btn-sm"
                                    >
                                        Düzenle
                                    </button>
                                    <button
                                        onClick={() => handleDelete(config.id)}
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
                    <div className="bg-white dark:bg-gray-800 rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                        <div className="p-6">
                            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                                {editingConfig ? 'SAML Yapılandırmasını Düzenle' : 'Yeni SAML Yapılandırması'}
                            </h2>

                            <form onSubmit={handleSubmit} className="space-y-4">
                                {/* Basic Info */}
                                <div>
                                    <label className="label">Yapılandırma Adı</label>
                                    <input
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        className="input"
                                        required
                                        placeholder="örn: Okta SSO"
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

                                {/* Service Provider (SP) - Read-only */}
                                <div className="border-t pt-4">
                                    <h3 className="font-semibold mb-3">Service Provider (SP) - Mini LMS</h3>

                                    <div className="space-y-3">
                                        <div>
                                            <label className="label">SP Entity ID</label>
                                            <input
                                                type="text"
                                                value={formData.spEntityId}
                                                onChange={(e) => setFormData({ ...formData, spEntityId: e.target.value })}
                                                className="input bg-gray-50 dark:bg-gray-900"
                                                required
                                            />
                                            <p className="text-xs text-gray-500 mt-1">
                                                Bu değeri IdP yapılandırmasında kullanın (Audience URI)
                                            </p>
                                        </div>

                                        <div>
                                            <label className="label">SP Callback URL (ACS URL)</label>
                                            <input
                                                type="text"
                                                value={formData.spCallbackUrl}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, spCallbackUrl: e.target.value })
                                                }
                                                className="input bg-gray-50 dark:bg-gray-900"
                                                required
                                            />
                                            <p className="text-xs text-gray-500 mt-1">
                                                Bu değeri IdP yapılandırmasında kullanın (Single Sign On URL)
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Identity Provider (IdP) */}
                                <div className="border-t pt-4">
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className="font-semibold">Identity Provider (IdP)</h3>
                                        <button
                                            type="button"
                                            onClick={() => setShowMetadataImport(true)}
                                            className="btn btn-secondary btn-sm"
                                        >
                                            📥 Import Metadata XML
                                        </button>
                                    </div>

                                    <div className="space-y-3">
                                        <div>
                                            <label className="label">IdP Entity ID (opsiyonel)</label>
                                            <input
                                                type="text"
                                                value={formData.idpEntityId}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, idpEntityId: e.target.value })
                                                }
                                                className="input"
                                                placeholder="https://idp.example.com/saml/metadata"
                                            />
                                        </div>

                                        <div>
                                            <label className="label">IdP SSO URL *</label>
                                            <input
                                                type="text"
                                                value={formData.idpSsoUrl}
                                                onChange={(e) => setFormData({ ...formData, idpSsoUrl: e.target.value })}
                                                className="input"
                                                required
                                                placeholder="https://idp.example.com/sso/saml"
                                            />
                                        </div>

                                        <div>
                                            <label className="label">IdP Certificate (X.509) *</label>
                                            <textarea
                                                value={formData.idpCertificate}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, idpCertificate: e.target.value })
                                                }
                                                className="input"
                                                required={!editingConfig}
                                                rows={6}
                                                placeholder="-----BEGIN CERTIFICATE-----&#10;MIIDdDCCAlygAwIBAgIGAXo...&#10;-----END CERTIFICATE-----"
                                            />
                                            <p className="text-xs text-gray-500 mt-1">
                                                BEGIN/END satırları dahil, tam certificate
                                            </p>
                                        </div>

                                        <div>
                                            <label className="label">IdP Logout URL (opsiyonel)</label>
                                            <input
                                                type="text"
                                                value={formData.idpLogoutUrl}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, idpLogoutUrl: e.target.value })
                                                }
                                                className="input"
                                                placeholder="https://idp.example.com/logout"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Attribute Mapping */}
                                <div className="border-t pt-4">
                                    <h3 className="font-semibold mb-3">Attribute Mapping</h3>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="label">Email Attribute</label>
                                            <input
                                                type="text"
                                                value={formData.emailAttr}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, emailAttr: e.target.value })
                                                }
                                                className="input"
                                            />
                                        </div>

                                        <div>
                                            <label className="label">NameID Format</label>
                                            <select
                                                value={formData.nameIdFormat}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, nameIdFormat: e.target.value })
                                                }
                                                className="input"
                                            >
                                                <option value="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">
                                                    Email Address
                                                </option>
                                                <option value="urn:oasis:names:tc:SAML:2.0:nameid-format:persistent">
                                                    Persistent
                                                </option>
                                                <option value="urn:oasis:names:tc:SAML:2.0:nameid-format:transient">
                                                    Transient
                                                </option>
                                            </select>
                                        </div>

                                        <div>
                                            <label className="label">First Name Attribute</label>
                                            <input
                                                type="text"
                                                value={formData.firstNameAttr}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, firstNameAttr: e.target.value })
                                                }
                                                className="input"
                                            />
                                        </div>

                                        <div>
                                            <label className="label">Last Name Attribute</label>
                                            <input
                                                type="text"
                                                value={formData.lastNameAttr}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, lastNameAttr: e.target.value })
                                                }
                                                className="input"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Options */}
                                <div className="border-t pt-4">
                                    <h3 className="font-semibold mb-3">Seçenekler</h3>

                                    <div className="space-y-3">
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                id="autoCreateUsers"
                                                checked={formData.autoCreateUsers}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, autoCreateUsers: e.target.checked })
                                                }
                                            />
                                            <label htmlFor="autoCreateUsers" className="text-sm">
                                                Otomatik Kullanıcı Oluştur
                                            </label>
                                        </div>

                                        <div>
                                            <label className="label">Varsayılan Rol</label>
                                            <select
                                                value={formData.defaultRole}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, defaultRole: e.target.value })
                                                }
                                                className="input"
                                            >
                                                <option value="STUDENT">Öğrenci</option>
                                                <option value="INSTRUCTOR">Eğitmen</option>
                                                <option value="ASSISTANT">Asistan</option>
                                                <option value="ADMIN">Admin</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex gap-3 justify-end border-t pt-4">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowModal(false);
                                            setEditingConfig(null);
                                            resetForm();
                                        }}
                                        className="btn btn-secondary"
                                    >
                                        İptal
                                    </button>
                                    <button type="submit" className="btn btn-primary">
                                        {editingConfig ? 'Güncelle' : 'Oluştur'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Metadata Import Modal */}
            {showMetadataImport && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-lg max-w-2xl w-full">
                        <div className="p-6">
                            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                                IdP Metadata XML Import
                            </h2>

                            <div className="space-y-4">
                                <div>
                                    <label className="label">Metadata XML</label>
                                    <textarea
                                        value={metadataXml}
                                        onChange={(e) => setMetadataXml(e.target.value)}
                                        className="input"
                                        rows={12}
                                        placeholder="<?xml version='1.0' encoding='UTF-8'?>..."
                                    />
                                    <p className="text-xs text-gray-500 mt-1">
                                        IdP'den indirdiğiniz metadata.xml dosyasının tüm içeriğini buraya yapıştırın
                                    </p>
                                </div>

                                <div className="flex gap-3 justify-end">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowMetadataImport(false);
                                            setMetadataXml('');
                                        }}
                                        className="btn btn-secondary"
                                    >
                                        İptal
                                    </button>
                                    <button
                                        onClick={handleImportMetadata}
                                        className="btn btn-primary"
                                        disabled={!metadataXml.trim()}
                                    >
                                        Import
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
