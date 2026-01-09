'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';

interface BbbConfig {
    id: string;
    name: string;
    serverUrl: string;
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
}

export default function BbbSettingsPage() {
    const { isSuperAdmin, isAdmin } = useAuth();
    const [configs, setConfigs] = useState<BbbConfig[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingConfig, setEditingConfig] = useState<BbbConfig | null>(null);
    const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

    const [formData, setFormData] = useState({
        name: '',
        serverUrl: '',
        secret: '',
        enabled: true,
    });

    useEffect(() => {
        if (isSuperAdmin || isAdmin) {
            loadConfigs();
        }
    }, [isSuperAdmin, isAdmin]);

    const loadConfigs = async () => {
        try {
            setLoading(true);
            const response = await api.get('/bbb/admin/configs');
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
                await api.patch(`/bbb/admin/configs/${editingConfig.id}`, formData);
            } else {
                await api.post('/bbb/admin/configs', formData);
            }

            setShowModal(false);
            resetForm();
            loadConfigs();
        } catch (error: any) {
            alert(error.response?.data?.error || 'Failed to save configuration');
        }
    };

    const handleEdit = (config: BbbConfig) => {
        setEditingConfig(config);
        setFormData({
            name: config.name,
            serverUrl: config.serverUrl,
            secret: '', // Don't pre-fill secret for security
            enabled: config.enabled,
        });
        setShowModal(true);
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this configuration?')) return;

        try {
            await api.delete(`/bbb/admin/configs/${id}`);
            loadConfigs();
        } catch (error: any) {
            alert(error.response?.data?.error || 'Failed to delete configuration');
        }
    };

    const handleTestConnection = async () => {
        if (!formData.serverUrl || !formData.secret) {
            setTestResult({ success: false, message: 'Server URL and Secret are required' });
            return;
        }

        try {
            const response = await api.post('/bbb/admin/configs/test', {
                serverUrl: formData.serverUrl,
                secret: formData.secret,
            });

            setTestResult({
                success: response.data.isValid,
                message: response.data.message,
            });
        } catch (error: any) {
            setTestResult({
                success: false,
                message: error.response?.data?.error || 'Connection test failed',
            });
        }
    };

    const resetForm = () => {
        setFormData({
            name: '',
            serverUrl: '',
            secret: '',
            enabled: true,
        });
        setEditingConfig(null);
        setTestResult(null);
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
                <h1 className="text-2xl font-bold mb-2">BigBlueButton Configuration</h1>
                <p className="text-gray-600 dark:text-gray-400">
                    Configure BigBlueButton video conferencing for live sessions and proctored exams.
                </p>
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
                    + Add BBB Server
                </button>
            </div>

            {/* Configs List */}
            <div className="space-y-4">
                {configs.length === 0 ? (
                    <div className="bg-gray-50 dark:bg-gray-800 p-6 rounded-md text-center">
                        <p className="text-gray-600 dark:text-gray-400">
                            No BBB servers configured. Add one to get started.
                        </p>
                    </div>
                ) : (
                    configs.map((config) => (
                        <div
                            key={config.id}
                            className="bg-white dark:bg-gray-800 p-4 rounded-md border border-gray-200 dark:border-gray-700"
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex-1">
                                    <div className="flex items-center gap-3">
                                        <h3 className="font-semibold">{config.name}</h3>
                                        <span
                                            className={`px-2 py-1 text-xs rounded ${config.enabled
                                                    ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
                                                    : 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                                                }`}
                                        >
                                            {config.enabled ? 'Enabled' : 'Disabled'}
                                        </span>
                                    </div>
                                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                                        {config.serverUrl}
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
                        </div>
                    ))
                )}
            </div>

            {/* Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                        <h2 className="text-xl font-bold mb-4">
                            {editingConfig ? 'Edit BBB Server' : 'Add BBB Server'}
                        </h2>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="label">Server Name *</label>
                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    className="input"
                                    placeholder="e.g., Production BBB Server"
                                    required
                                />
                            </div>

                            <div>
                                <label className="label">Server URL *</label>
                                <input
                                    type="url"
                                    value={formData.serverUrl}
                                    onChange={(e) => setFormData({ ...formData, serverUrl: e.target.value })}
                                    className="input"
                                    placeholder="https://bbb.example.com/bigbluebutton/"
                                    required
                                />
                                <p className="text-xs text-gray-500 mt-1">
                                    Must end with /bigbluebutton/
                                </p>
                            </div>

                            <div>
                                <label className="label">Shared Secret *</label>
                                <input
                                    type="password"
                                    value={formData.secret}
                                    onChange={(e) => setFormData({ ...formData, secret: e.target.value })}
                                    className="input"
                                    placeholder="Enter shared secret"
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
                                <label htmlFor="enabled">Enable this server</label>
                            </div>

                            {/* Test Connection */}
                            <div>
                                <button
                                    type="button"
                                    onClick={handleTestConnection}
                                    className="btn btn-secondary btn-sm"
                                >
                                    Test Connection
                                </button>

                                {testResult && (
                                    <div
                                        className={`mt-2 p-3 rounded ${testResult.success
                                                ? 'bg-green-50 text-green-800 dark:bg-green-900/20 dark:text-green-300'
                                                : 'bg-red-50 text-red-800 dark:bg-red-900/20 dark:text-red-300'
                                            }`}
                                    >
                                        {testResult.message}
                                    </div>
                                )}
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
