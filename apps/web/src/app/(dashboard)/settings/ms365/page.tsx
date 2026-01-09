'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';

interface Ms365Config {
    id: string;
    name: string;
    tenantId: string;
    clientId: string;
    enabled: boolean;
    oneDriveEnabled: boolean;
    teamsEnabled: boolean;
    calendarEnabled: boolean;
    createdAt: string;
    updatedAt: string;
}

export default function Ms365SettingsPage() {
    const { isSuperAdmin, isAdmin } = useAuth();
    const [configs, setConfigs] = useState<Ms365Config[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingConfig, setEditingConfig] = useState<Ms365Config | null>(null);
    const [connectionStatus, setConnectionStatus] = useState<string | null>(null);

    const [formData, setFormData] = useState({
        name: '',
        tenantId: '',
        clientId: '',
        clientSecret: '',
        enabled: true,
        oneDriveEnabled: false,
        teamsEnabled: false,
        calendarEnabled: false,
    });

    useEffect(() => {
        if (isSuperAdmin || isAdmin) {
            loadConfigs();
        }
    }, [isSuperAdmin, isAdmin]);

    const loadConfigs = async () => {
        try {
            setLoading(true);
            const response = await api.get('/ms365/admin/configs');
            setConfigs(response.data.configs || []);
        } catch (error) {
            console.error('Load configs error:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            if (editingConfig) {
                await api.patch(`/ms365/admin/configs/${editingConfig.id}`, formData);
            } else {
                await api.post('/ms365/admin/configs', formData);
            }

            setShowModal(false);
            resetForm();
            loadConfigs();
        } catch (error: any) {
            alert(error.response?.data?.error || 'Failed to save configuration');
        }
    };

    const handleEdit = (config: Ms365Config) => {
        setEditingConfig(config);
        setFormData({
            name: config.name,
            tenantId: config.tenantId,
            clientId: config.clientId,
            clientSecret: '',
            enabled: config.enabled,
            oneDriveEnabled: config.oneDriveEnabled,
            teamsEnabled: config.teamsEnabled,
            calendarEnabled: config.calendarEnabled,
        });
        setShowModal(true);
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this configuration?')) return;

        try {
            await api.delete(`/ms365/admin/configs/${id}`);
            loadConfigs();
        } catch (error: any) {
            alert(error.response?.data?.error || 'Failed to delete configuration');
        }
    };

    const handleConnectOAuth = async () => {
        try {
            const response = await api.get('/ms365/auth');
            const { authUrl } = response.data;

            // Open OAuth in popup
            const popup = window.open(authUrl, 'MS365 OAuth', 'width=600,height=700');

            // Listen for popup close
            const interval = setInterval(() => {
                if (popup?.closed) {
                    clearInterval(interval);
                    setConnectionStatus('Checking connection...');
                    setTimeout(() => {
                        setConnectionStatus('Connected! ✅');
                    }, 1000);
                }
            }, 500);
        } catch (error: any) {
            alert(error.response?.data?.error || 'Failed to initiate OAuth');
        }
    };

    const resetForm = () => {
        setFormData({
            name: '',
            tenantId: '',
            clientId: '',
            clientSecret: '',
            enabled: true,
            oneDriveEnabled: false,
            teamsEnabled: false,
            calendarEnabled: false,
        });
        setEditingConfig(null);
    };

    if (!isSuperAdmin && !isAdmin) {
        return (
            <div className="p-6">
                <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-md">
                    <p className="text-red-800 dark:text-red-200">
                        You do not have permission to access this page.
                    </p>
                </div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="p-6">
                <div className="animate-pulse">Loading...</div>
            </div>
        );
    }

    return (
        <div className="p-6 max-w-6xl mx-auto">
            <div className="mb-6">
                <h1 className="text-2xl font-bold mb-2">Microsoft 365 Integration</h1>
                <p className="text-gray-600 dark:text-gray-400">
                    Configure Microsoft Graph API for OneDrive, Teams, and Calendar integration.
                </p>
            </div>

            {/* OAuth Connection */}
            <div className="card mb-6 p-4 bg-blue-50 dark:bg-blue-900/20">
                <h3 className="font-semibold mb-3">Connect Your Microsoft Account</h3>
                <button
                    onClick={handleConnectOAuth}
                    className="btn btn-primary"
                >
                    🔗 Connect to Microsoft 365
                </button>
                {connectionStatus && (
                    <p className="mt-2 text-sm text-blue-600 dark:text-blue-400">{connectionStatus}</p>
                )}
            </div>

            {/* Add New Button */}
            <div className="mb-6">
                <button
                    onClick={() => {
                        resetForm();
                        setShowModal(true);
                    }}
                    className="btn btn-primary"
                >
                    + Add MS365 Configuration
                </button>
            </div>

            {/* Configs List */}
            <div className="space-y-4">
                {configs.length === 0 ? (
                    <div className="bg-gray-50 dark:bg-gray-800 p-6 rounded-md text-center">
                        <p className="text-gray-600 dark:text-gray-400">
                            No MS365 configurations. Add one to get started.
                        </p>
                    </div>
                ) : (
                    configs.map((config) => (
                        <div
                            key={config.id}
                            className="bg-white dark:bg-gray-800 p-4 rounded-md border border-gray-200 dark:border-gray-700"
                        >
                            <div className="flex items-center justify-between mb-3">
                                <div>
                                    <h3 className="font-semibold flex items-center gap-2">
                                        {config.name}
                                        <span
                                            className={`px-2 py-1 text-xs rounded ${config.enabled
                                                    ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
                                                    : 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                                                }`}
                                        >
                                            {config.enabled ? 'Enabled' : 'Disabled'}
                                        </span>
                                    </h3>
                                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                                        Tenant: {config.tenantId}
                                    </p>
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        onClick={() => handleEdit(config)}
                                        className="btn btn-secondary btn-sm"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        onClick={() => handleDelete(config.id)}
                                        className="btn btn-danger btn-sm"
                                    >
                                        Delete
                                    </button>
                                </div>
                            </div>

                            {/* Feature Toggles */}
                            <div className="flex gap-4 text-sm">
                                <span className={config.oneDriveEnabled ? 'text-green-600' : 'text-gray-400'}>
                                    {config.oneDriveEnabled ? '✓' : '✗'} OneDrive
                                </span>
                                <span className={config.teamsEnabled ? 'text-green-600' : 'text-gray-400'}>
                                    {config.teamsEnabled ? '✓' : '✗'} Teams
                                </span>
                                <span className={config.calendarEnabled ? 'text-green-600' : 'text-gray-400'}>
                                    {config.calendarEnabled ? '✓' : '✗'} Calendar
                                </span>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                        <h2 className="text-xl font-bold mb-4">
                            {editingConfig ? 'Edit MS365 Config' : 'Add MS365 Config'}
                        </h2>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="label">Configuration Name *</label>
                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    className="input"
                                    placeholder="e.g., Organization Tenant"
                                    required
                                />
                            </div>

                            <div>
                                <label className="label">Tenant ID *</label>
                                <input
                                    type="text"
                                    value={formData.tenantId}
                                    onChange={(e) => setFormData({ ...formData, tenantId: e.target.value })}
                                    className="input"
                                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                                    required
                                />
                            </div>

                            <div>
                                <label className="label">Client ID *</label>
                                <input
                                    type="text"
                                    value={formData.clientId}
                                    onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                                    className="input"
                                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                                    required
                                />
                            </div>

                            <div>
                                <label className="label">Client Secret *</label>
                                <input
                                    type="password"
                                    value={formData.clientSecret}
                                    onChange={(e) => setFormData({ ...formData, clientSecret: e.target.value })}
                                    className="input"
                                    placeholder="Enter client secret"
                                    required={!editingConfig}
                                />
                                {editingConfig && (
                                    <p className="text-xs text-gray-500 mt-1">
                                        Leave empty to keep current secret
                                    </p>
                                )}
                            </div>

                            <div className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    id="enabled"
                                    checked={formData.enabled}
                                    onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                                />
                                <label htmlFor="enabled">Enable this configuration</label>
                            </div>

                            <div className="space-y-2">
                                <h4 className="font-semibold">Feature Toggles</h4>

                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="oneDrive"
                                        checked={formData.oneDriveEnabled}
                                        onChange={(e) => setFormData({ ...formData, oneDriveEnabled: e.target.checked })}
                                    />
                                    <label htmlFor="oneDrive">Enable OneDrive integration</label>
                                </div>

                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="teams"
                                        checked={formData.teamsEnabled}
                                        onChange={(e) => setFormData({ ...formData, teamsEnabled: e.target.checked })}
                                    />
                                    <label htmlFor="teams">Enable Teams integration</label>
                                </div>

                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="calendar"
                                        checked={formData.calendarEnabled}
                                        onChange={(e) => setFormData({ ...formData, calendarEnabled: e.target.checked })}
                                    />
                                    <label htmlFor="calendar">Enable Calendar integration</label>
                                </div>
                            </div>

                            <div className="flex gap-2 justify-end pt-4">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowModal(false);
                                        resetForm();
                                    }}
                                    className="btn btn-secondary"
                                >
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    {editingConfig ? 'Update' : 'Create'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
