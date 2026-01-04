'use client';

import { useEffect, useState } from 'react';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import Modal from '@/components/Modal';
import LoadingSpinner from '@/components/LoadingSpinner';

export default function UsersPage() {
  const { t } = useLocale();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editData, setEditData] = useState({ name: '', role: '' });
  const [filter, setFilter] = useState({ role: '', search: '' });

  useEffect(() => {
    loadUsers();
  }, [filter]);

  const loadUsers = async () => {
    try {
      const params: any = {};
      if (filter.role) params.role = filter.role;
      if (filter.search) params.search = filter.search;
      const { users } = await api.getUsers(params);
      setUsers(users);
    } catch (error) {
      console.error('Failed to load users:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (user: any) => {
    setSelectedUser(user);
    setEditData({ name: user.name, role: user.role });
    setShowEditModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateUser(selectedUser.id, editData);
      setShowEditModal(false);
      loadUsers();
    } catch (error) {
      console.error('Failed to update user:', error);
    }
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
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          {t('users')}
        </h1>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              placeholder={t('search')}
              value={filter.search}
              onChange={(e) => setFilter({ ...filter, search: e.target.value })}
              className="input"
            />
          </div>
          <select
            value={filter.role}
            onChange={(e) => setFilter({ ...filter, role: e.target.value })}
            className="input w-auto"
          >
            <option value="">Tüm Roller</option>
            <option value="ADMIN">{t('ADMIN')}</option>
            <option value="INSTRUCTOR">{t('INSTRUCTOR')}</option>
            <option value="ASSISTANT">{t('ASSISTANT')}</option>
            <option value="STUDENT">{t('STUDENT')}</option>
            <option value="GUEST">{t('GUEST')}</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="card">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left border-b dark:border-gray-700">
                <th className="pb-3 text-sm font-medium text-gray-500">Ad</th>
                <th className="pb-3 text-sm font-medium text-gray-500">E-posta</th>
                <th className="pb-3 text-sm font-medium text-gray-500">Rol</th>
                <th className="pb-3 text-sm font-medium text-gray-500">Kayıt Tarihi</th>
                <th className="pb-3 text-sm font-medium text-gray-500">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y dark:divide-gray-700">
              {users.map((user) => (
                <tr key={user.id}>
                  <td className="py-3">
                    <span className="text-sm font-medium text-gray-900 dark:text-white">
                      {user.name}
                    </span>
                  </td>
                  <td className="py-3">
                    <span className="text-sm text-gray-500">{user.email}</span>
                  </td>
                  <td className="py-3">
                    <span className={`text-xs px-2 py-1 rounded ${
                      user.role === 'SUPER_ADMIN' ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300' :
                      user.role === 'ADMIN' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' :
                      user.role === 'INSTRUCTOR' ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' :
                      user.role === 'ASSISTANT' ? 'bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-300' :
                      user.role === 'GUEST' ? 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300' :
                      'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                    }`}>
                      {t(user.role)}
                    </span>
                  </td>
                  <td className="py-3">
                    <span className="text-sm text-gray-500">
                      {new Date(user.createdAt).toLocaleDateString('tr-TR')}
                    </span>
                  </td>
                  <td className="py-3">
                    {user.role !== 'SUPER_ADMIN' && (
                      <button
                        onClick={() => handleEdit(user)}
                        className="text-blue-600 hover:text-blue-700 text-sm"
                      >
                        {t('edit')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title="Kullanıcı Düzenle"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="label">Ad</label>
            <input
              type="text"
              value={editData.name}
              onChange={(e) => setEditData({ ...editData, name: e.target.value })}
              className="input"
              required
            />
          </div>
          <div>
            <label className="label">Rol</label>
            <select
              value={editData.role}
              onChange={(e) => setEditData({ ...editData, role: e.target.value })}
              className="input"
            >
              <option value="ADMIN">{t('ADMIN')}</option>
              <option value="INSTRUCTOR">{t('INSTRUCTOR')}</option>
              <option value="ASSISTANT">{t('ASSISTANT')}</option>
              <option value="STUDENT">{t('STUDENT')}</option>
              <option value="GUEST">{t('GUEST')}</option>
            </select>
          </div>
          <div className="flex justify-end space-x-3">
            <button type="button" onClick={() => setShowEditModal(false)} className="btn btn-secondary">
              {t('cancel')}
            </button>
            <button type="submit" className="btn btn-primary">
              {t('save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
