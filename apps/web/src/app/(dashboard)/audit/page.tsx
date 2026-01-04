'use client';

import { useEffect, useState } from 'react';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';

export default function AuditPage() {
  const { t } = useLocale();
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    loadLogs();
  }, []);

  const loadLogs = async () => {
    try {
      const data = await api.getAuditLogs({ limit: 100 });
      setLogs(data.logs);
      setTotal(data.total);
    } catch (error) {
      console.error('Failed to load audit logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const getActionColor = (action: string) => {
    if (action.includes('LOGIN') || action.includes('LOGOUT')) return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300';
    if (action.includes('CREATED')) return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300';
    if (action.includes('UPDATED')) return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300';
    if (action.includes('DELETED')) return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300';
    return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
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
          {t('auditLogs')}
        </h1>
        <span className="text-sm text-gray-500">
          Toplam: {total} kayıt
        </span>
      </div>

      <div className="card">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left border-b dark:border-gray-700">
                <th className="pb-3 text-sm font-medium text-gray-500">Tarih</th>
                <th className="pb-3 text-sm font-medium text-gray-500">Kullanıcı</th>
                <th className="pb-3 text-sm font-medium text-gray-500">Aksiyon</th>
                <th className="pb-3 text-sm font-medium text-gray-500">Detaylar</th>
              </tr>
            </thead>
            <tbody className="divide-y dark:divide-gray-700">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-3">
                    <span className="text-sm text-gray-500">
                      {new Date(log.createdAt).toLocaleString('tr-TR')}
                    </span>
                  </td>
                  <td className="py-3">
                    {log.user ? (
                      <div>
                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                          {log.user.name}
                        </p>
                        <p className="text-xs text-gray-500">{log.user.email}</p>
                      </div>
                    ) : (
                      <span className="text-sm text-gray-400">-</span>
                    )}
                  </td>
                  <td className="py-3">
                    <span className={`text-xs px-2 py-1 rounded ${getActionColor(log.action)}`}>
                      {log.action}
                    </span>
                  </td>
                  <td className="py-3">
                    {log.meta && (
                      <pre className="text-xs text-gray-500 max-w-xs overflow-hidden text-ellipsis">
                        {JSON.stringify(log.meta, null, 2)}
                      </pre>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
