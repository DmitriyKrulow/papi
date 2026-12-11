import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAssets } from '../hooks/useAssets';
import { useAuth } from '../hooks/useAuth';
import { useConfirm } from '../hooks/useConfirm';
import { UserRole } from '../domain/roles';

const AssetList: React.FC = () => {
  const { assets, loading, error, deleteAsset, restoreAsset, fetchAssets } = useAssets();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { confirm, confirmModal } = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '');
  const [showHidden, setShowHidden] = useState(searchParams.get('hidden') === '1');

  // Sync state → URL
  const updateUrl = useCallback((q: string, hidden: boolean) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (hidden) params.set('hidden', '1');
    setSearchParams(params, { replace: true });
  }, [setSearchParams]);

  useEffect(() => {
    fetchAssets();
  }, []);

  // Sync URL → state on mount / back-navigation
  useEffect(() => {
    setSearchParams((prev) => {
      const q = prev.get('q') || '';
      const hidden = prev.get('hidden') === '1';
      if (q !== searchTerm || hidden !== showHidden) {
        // Only update if different — prevents infinite loop
        if (q !== searchTerm) setSearchTerm(q);
        if (hidden !== showHidden) setShowHidden(hidden);
      }
      return prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    updateUrl(val, showHidden);
  };

  const handleHiddenToggle = () => {
    const next = !showHidden;
    setShowHidden(next);
    updateUrl(searchTerm, next);
  };

  const filteredAssets = assets.filter((asset) => {
    if (!showHidden && !asset.is_active) return false;
    return (
      (asset.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (asset.inventory_number || '').toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const handleDelete = async (id: number) => {
    const asset = assets.find(a => a.id === id);
    if (asset && asset.is_active) {
      if (await confirm({
        title: 'Скрыть актив?',
        message: 'Вы уверены, что хотите скрыть этот актив?',
        confirmText: 'Скрыть',
        confirmVariant: 'danger',
      })) {
        try {
          await deleteAsset(id);
        } catch (err) {
          console.error('Failed to delete asset:', err);
        }
      }
    } else if (asset && !asset.is_active) {
      if (await confirm({
        title: 'Восстановить актив?',
        message: 'Вы уверены, что хотите восстановить этот актив?',
        confirmText: 'Восстановить',
      })) {
        try {
          await restoreAsset(id);
        } catch (err) {
          console.error('Failed to restore asset:', err);
        }
      }
    }
  };

  if (loading) return <div>Загрузка...</div>;
  if (error) return <div className="text-red-500">Ошибка: {error}</div>;

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
      {confirmModal}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Список активов</h1>
        {user?.role === UserRole.ADMIN && (
          <button
            onClick={() => navigate('/assets/create')}
            className="px-4 py-2 bg-brand-500 text-white rounded-card-sm hover:bg-brand-600 transition"
          >
            Добавить актив
          </button>
        )}
      </div>

      <div className="mb-4 flex gap-4">
        <input
          type="text"
          placeholder="Поиск..."
          value={searchTerm}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
        <button
          onClick={handleHiddenToggle}
          className={`px-4 py-2 rounded-md transition whitespace-nowrap ${
            showHidden
              ? 'bg-amber-600 text-white hover:bg-amber-700'
              : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600'
          }`}
        >
          {showHidden ? '👁️' : '🙈'} Скрытые
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 shadow sm:rounded-lg border border-gray-100 dark:border-gray-700">
        {filteredAssets.length > 0 ? (
          <ul className="divide-y divide-gray-200 dark:divide-gray-700">
            {filteredAssets.map((asset) => (
              <li key={asset.id} className={`px-4 py-4 sm:px-6 hover:bg-gray-50 dark:hover:bg-gray-750 ${!asset.is_active ? 'opacity-50' : ''}`}>
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-blue-600 dark:text-blue-400 truncate">
                      <Link to={`/assets/${asset.id}`} className="hover:underline">
                        {asset.name}
                      </Link>
                    </p>
                    <div className="mt-1 flex items-center text-sm text-gray-500 dark:text-gray-400">
                      <span className="mr-2">Инв. № {asset.inventory_number}</span>
                      <span className="mx-2">•</span>
                      <span>{asset.department_code || 'Без подразделения'}</span>
                    </div>
                  </div>
                  <div className="ml-2 flex-shrink-0 flex gap-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        !asset.is_active
                          ? 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                          : asset.status === 'active'
                          ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300'
                          : asset.status === 'written_off'
                          ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300'
                          : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300'
                      }`}
                    >
                      {asset.is_active ? asset.status : 'Скрыт'}
                    </span>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <div className="text-sm text-gray-500 dark:text-gray-400">
                    {asset.current_value
                      ? new Intl.NumberFormat('ru-RU', {
                          style: 'currency',
                          currency: 'RUB',
                        }).format(Number(asset.current_value))
                      : 'Цена не указана'}
                  </div>
                  {user?.role === UserRole.ADMIN && (
                    <div className="flex space-x-2">
                      <Link
                        to={`/assets/${asset.id}/edit`}
                        className="text-blue-600 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300"
                      >
                        Редактировать
                      </Link>
                      <button
                        onClick={() => handleDelete(asset.id)}
                        className="text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300"
                      >
                        {asset.is_active ? 'Удалить' : 'Восстановить'}
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-4 py-5 sm:p-6 text-center text-gray-500 dark:text-gray-400">
            {searchTerm ? 'Ничего не найдено' : 'Список активов пуст'}
          </div>
        )}
      </div>
    </div>
  );
};

export default AssetList;
