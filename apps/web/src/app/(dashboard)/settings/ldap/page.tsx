'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';

interface LdapConfig {
    id: string;
    name: string;
    enabled: boolean;
    url: string;
    baseDn: string;
    autoCreateUsers: boolean;
    defaultRole: string;
    syncEnabled: boolean;
    lastSyncAt?: string;
    createdAt: string;
}

export default function LdapSettingsPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [configs, setConfigs] = useState<LdapConfig[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [editingConfig, setEditingConfig] = useState<any>(null);
    const [testing, setTesting] = useState<string | null>(null);
    const [syncing, setSyncing] = useState<string | null>(null);

    const [formData, setFormData] = useState({
        name: '',
        enabled: true,
        url: '',
        bindDn: '',
        bindPassword: '',
        baseDn: '',
        searchFilter: '(uid={{username}})',
        usernameAttr: 'uid',
        emailAttr: 'mail',
        firstNameAttr: 'givenName',
        lastNameAttr: 'sn',
        tlsEnabled: false,
        autoCreateUsers: true,
        defaultRole: 'STUDENT',
        syncEnabled: false,
    });

    useEffect(() => {
        loadConfigs();
    }, []);

    const loadConfigs = async () => {
        try {
            const { configs } = await api.request('/ldap/configs');
            setConfigs(configs);
        } catch (error) {
            console.error('Failed to load LDAP configs:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            if (editingConfig) {
                await api.request(`/ldap/configs/${editingConfig.id}`, {
                    method: 'PATCH',
                    body: formData,
                });
            } else {
                await api.request('/ldap/configs', {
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

    const handleEdit = async (config: LdapConfig) => {
        try {
            // Load full config with sensitive data
            const { config: fullConfig } = await api.request(`/ldap/configs/${config.id}`);
            setEditingConfig(fullConfig);
            setFormData(fullConfig);
            setShowModal(true);
        } catch (error: any) {
            alert('Hata: ' + (error.message || 'Yükleme başarısız'));
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Bu LDAP yapılandırmasını silmek istediğinizden emin misiniz?')) return;

        try {
            await api.request(`/ldap/configs/${id}`, { method: 'DELETE' });
            loadConfigs();
        } catch (error: any) {
            alert('Hata: ' + (error.message || 'Silme başarısız'));
        }
    };

    const handleTest = async (id: string) => {
        setTesting(id);
        try {
            const result = await api.request(`/ldap/configs/${id}/test`, { method: 'POST' });
            if (result.success) {
                alert('✅ Bağlantı başarılı!');
            } else {
                alert('❌ Bağlantı başarısız: ' + result.error);
            }
        } catch (error: any) {
            alert('❌ Test hatası: ' + (error.message || 'Bilinmeyen hata'));
        } finally {
            setTesting(null);
        }
    };

    const handleSync = async (id: string) => {
        if (!confirm('Tüm kullanıcıları LDAP\'den senkronize etmek istediğinizden emin misiniz?')) return;

        setSyncing(id);
        try {
            const result = await api.request(`/ldap/configs/${id}/sync`, { method: 'POST' });
            alert(`✅ ${result.message}`);
            loadConfigs();
        } catch (error: any) {
            alert('❌ Sync hatası: ' + (error.message || 'Bilinmeyen hata'));
        } finally {
            setSyncing(null);
        }
    };

    const resetForm = () => {
        setFormData({
            name: '',
            enabled: true,
            url: '',
            bindDn: '',
            bindPassword: '',
            baseDn: '',
            searchFilter: '(uid={{username}})',
            usernameAttr: 'uid',
            emailAttr: 'mail',
            firstNameAttr: 'givenName',
            lastNameAttr: 'sn',
            tlsEnabled: false,
            autoCreateUsers: true,
            defaultRole: 'STUDENT',
            syncEnabled: false,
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
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">LDAP/AD Ayarları</h1>
                    <p className="text-gray-600 dark:text-gray-400 mt-1">
                        Kurumsal dizin entegrasyonu ve kullanıcı senkronizasyonu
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

            {/* Configs List */}
            {configs.length === 0 ? (
                <div className="card text-center py-12">
                    <p className="text-gray-500">Henüz LDAP yapılandırması yok</p>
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
                                            <span className="font-medium">URL:</span> {config.url}
                                        </p>
                                        <p>
                                            <span className="font-medium">Base DN:</span> {config.baseDn}
                                        </p>
                                        <p>
                                            <span className="font-medium">Varsayılan Rol:</span> {config.defaultRole}
                                        </p>
                                        {config.lastSyncAt && (
                                            <p>
                                                <span className="font-medium">Son Sync:</span>{' '}
                                                {new Date(config.lastSyncAt).toLocaleString('tr-TR')}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        onClick={() => handleTest(config.id)}
                                        disabled={testing === config.id}
                                        className="btn btn-secondary btn-sm"
                                    >
                                        {testing === config.id ? 'Test Ediliyor...' : 'Test Et'}
                                    </button>
                                    {config.syncEnabled && (
                                        <button
                                            onClick={() => handleSync(config.id)}
                                            disabled={syncing === config.id}
                                            className="btn btn-secondary btn-sm"
                                        >
                                            {syncing === config.id ? 'Senkronize Ediliyor...' : 'Sync'}
                                        </button>
                                    )}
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

            {/* Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                        <div className="p-6">
                            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                                {editingConfig ? 'LDAP Yapılandırmasını Düzenle' : 'Yeni LDAP Yapılandırması'}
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
                                        placeholder="örn: Şirket LDAP"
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

                                {/* Connection */}
                                <div className="border-t pt-4">
                                    <h3 className="font-semibold mb-3">Bağlantı Ayarları</h3>

                                    <div className="space-y-3">
                                        <div>
                                            <label className="label">LDAP URL</label>
                                            <input
                                                type="text"
                                                value={formData.url}
                                                onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                                                className="input"
                                                required
                                                placeholder="ldap://ldap.example.com:389"
                                            />
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                id="tlsEnabled"
                                                checked={formData.tlsEnabled}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, tlsEnabled: e.target.checked })
                                                }
                                            />
                                            <label htmlFor="tlsEnabled" className="text-sm">
                                                TLS/SSL Kullan
                                            </label>
                                        </div>

                                        <div>
                                            <label className="label">Bind DN (Admin Kullanıcı)</label>
                                            <input
                                                type="text"
                                                value={formData.bindDn}
                                                onChange={(e) => setFormData({ ...formData, bindDn: e.target.value })}
                                                className="input"
                                                required
                                                placeholder="cn=admin,dc=example,dc=com"
                                            />
                                        </div>

                                        <div>
                                            <label className="label">Bind Password</label>
                                            <input
                                                type="password"
                                                value={formData.bindPassword}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, bindPassword: e.target.value })
                                                }
                                                className="input"
                                                required={!editingConfig}
                                                placeholder={editingConfig ? '(değiştirmek için girin)' : ''}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Search */}
                                <div className="border-t pt-4">
                                    <h3 className="font-semibold mb-3">Arama Ayarları</h3>

                                    <div className="space-y-3">
                                        <div>
                                            <label className="label">Base DN</label>
                                            <input
                                                type="text"
                                                value={formData.baseDn}
                                                onChange={(e) => setFormData({ ...formData, baseDn: e.target.value })}
                                                className="input"
                                                required
                                                placeholder="ou=users,dc=example,dc=com"
                                            />
                                        </div>

                                        <div>
                                            <label className="label">
                                                Search Filter ({'{username}'} placeholder)
                                            </label>
                                            <input
                                                type="text"
                                                value={formData.searchFilter}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, searchFilter: e.target.value })
                                                }
                                                className="input"
                                                required
                                                placeholder="(uid={{username}})"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Attribute Mapping */}
                                <div className="border-t pt-4">
                                    <h3 className="font-semibold mb-3">Attribute Mapping</h3>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="label">Username Attribute</label>
                                            <input
                                                type="text"
                                                value={formData.usernameAttr}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, usernameAttr: e.target.value })
                                                }
                                                className="input"
                                            />
                                        </div>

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

                                        <div className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                id="syncEnabled"
                                                checked={formData.syncEnabled}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, syncEnabled: e.target.checked })
                                                }
                                            />
                                            <label htmlFor="syncEnabled" className="text-sm">
                                                Manuel Sync Etkinleştir
                                            </label>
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
        </div>
    );
}
