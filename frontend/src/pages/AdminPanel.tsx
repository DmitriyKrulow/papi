// frontend/src/pages/AdminPanel.tsx
// Dashboard with tiles only

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { DashboardTileComponent } from '../components/admin/AdminContent';

interface DashboardStats {
  users: { total: number; active: number };
  employees: { total: number };
  password_reset_requests: { pending: number };
  repairs: { total: number; active: number };
  handovers: { total: number };
  assets: { total: number };
}

interface DashboardTile {
  id: string;
  label: string;
  description: string;
  icon: string;
  color: string;
  bgColor: string;
  statsKey?: string;
}

interface DashboardSection {
  title: string;
  icon: string;
  tiles: DashboardTile[];
}

const dashboardSections: DashboardSection[] = [
  {
    title: 'Управление',
    icon: '⚙️',
    tiles: [
      { id: 'users', label: 'Пользователи', description: 'Управление учётными записями и ролями', icon: '👥', color: 'text-blue-600 dark:text-blue-400', bgColor: 'bg-blue-50 dark:bg-blue-900/20', statsKey: 'users' },
      { id: 'employees', label: 'Сотрудники', description: 'Кадровый учёт и привязка к активам', icon: '👤', color: 'text-green-600 dark:text-green-400', bgColor: 'bg-green-50 dark:bg-green-900/20', statsKey: 'employees' },
      { id: 'placements', label: 'Размещения', description: 'Подразделения, кабинеты, склады', icon: '🏢', color: 'text-purple-600 dark:text-purple-400', bgColor: 'bg-purple-50 dark:bg-purple-900/20' },
      { id: 'inventory-prints', label: 'Описи', description: 'Печать инвентаризационных описей', icon: '📋', color: 'text-indigo-600 dark:text-indigo-400', bgColor: 'bg-indigo-50 dark:bg-indigo-900/20' },
      { id: 'assets-data', label: 'Данные активов', description: 'Экспорт и импорт данных', icon: '🗄️', color: 'text-slate-600 dark:text-slate-400', bgColor: 'bg-slate-50 dark:bg-slate-900/20', statsKey: 'assets' },
    ],
  },
  {
    title: 'Безопасность',
    icon: '🔒',
    tiles: [
      { id: 'password-requests', label: 'Заявки на сброс', description: 'Рассмотрение запросов на смену пароля', icon: '🔑', color: 'text-amber-600 dark:text-amber-400', bgColor: 'bg-amber-50 dark:bg-amber-900/20', statsKey: 'password_reset_requests' },
      { id: 'notifications', label: 'Уведомления', description: 'Настройка email и MAX chat', icon: '📧', color: 'text-cyan-600 dark:text-cyan-400', bgColor: 'bg-cyan-50 dark:bg-cyan-900/20' },
      { id: 'http-settings', label: 'HTTPS', description: 'SSL-сертификаты и настройка шифрования', icon: '🔒', color: 'text-emerald-600 dark:text-emerald-400', bgColor: 'bg-emerald-50 dark:bg-emerald-900/20' },
    ],
  },
  {
    title: 'Оборудование',
    icon: '📡',
    tiles: [
      { id: 'rfid-keys', label: 'RFID-сканеры', description: 'Управление ключами и терминалами', icon: '📡', color: 'text-orange-600 dark:text-orange-400', bgColor: 'bg-orange-50 dark:bg-orange-900/20' },
      { id: 'handovers', label: 'Передачи', description: 'Журнал передачи активов', icon: '📦', color: 'text-yellow-600 dark:text-yellow-400', bgColor: 'bg-yellow-50 dark:bg-yellow-900/20', statsKey: 'handovers' },
    ],
  },
  {
    title: 'Отчёты и аналитика',
    icon: '📊',
    tiles: [
      { id: 'analytics', label: 'Аналитика поломок', description: 'Статистика и тренды неисправностей', icon: '📊', color: 'text-red-600 dark:text-red-400', bgColor: 'bg-red-50 dark:bg-red-900/20', statsKey: 'repairs' },
      { id: 'disposal', label: 'Списание', description: 'Учёт списанного имущества', icon: '🗑️', color: 'text-gray-600 dark:text-gray-400', bgColor: 'bg-gray-50 dark:bg-gray-900/20' },
      { id: 'schedule', label: 'Календарь', description: 'Планирование инвентаризаций', icon: '📅', color: 'text-blue-600 dark:text-blue-400', bgColor: 'bg-blue-50 dark:bg-blue-900/20' },
      { id: 'reconciliation', label: 'Сверка', description: 'Ежемесячная сверка с бухгалтерией', icon: '🔄', color: 'text-teal-600 dark:text-teal-400', bgColor: 'bg-teal-50 dark:bg-teal-900/20' },
      { id: 'regulatory', label: 'Нормативы', description: 'Документы и нормативные акты', icon: '📜', color: 'text-amber-700 dark:text-amber-500', bgColor: 'bg-amber-50 dark:bg-amber-900/20' },
    ],
  },
  {
    title: 'Система',
    icon: '🖥️',
    tiles: [
      { id: 'warehouse', label: 'Склад', description: 'Управление ячейками и стеллажами', icon: '📦', color: 'text-indigo-600 dark:text-indigo-400', bgColor: 'bg-indigo-50 dark:bg-indigo-900/20' },
      { id: 'audit', label: 'Журнал аудита', description: 'Логирование всех действий', icon: '📋', color: 'text-slate-600 dark:text-slate-400', bgColor: 'bg-slate-50 dark:bg-slate-900/20' },
    ],
  },
];

const AdminPanel: React.FC = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem('admin_favorites');
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const toggleFavorite = (tabId: string) => {
    const next = new Set(favorites);
    if (next.has(tabId)) { next.delete(tabId); }
    else { next.add(tabId); }
    setFavorites(next);
    localStorage.setItem('admin_favorites', JSON.stringify([...next]));
  };

  const isFavorite = (tabId: string) => favorites.has(tabId);

  const fetchDashboardStats = async () => {
    try {
      setStatsLoading(true);
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/dashboard/stats', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (response.ok) { setStats(await response.json()); }
    } catch (err) { console.error('Failed to fetch dashboard stats:', err); }
    finally { setStatsLoading(false); }
  };

  const getStatValue = (tile: DashboardTile): string => {
    if (!tile.statsKey || !stats) return '';
    const key = tile.statsKey as keyof DashboardStats;
    const section = stats[key];
    if (!section) return '';
    const values = Object.values(section as object);
    if (values.length === 0) return '';
    const num = values.find(v => typeof v === 'number') as number | undefined;
    return num !== undefined ? String(num) : '';
  };

  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return dashboardSections;
    const query = searchQuery.toLowerCase().trim();
    return dashboardSections
      .map(section => ({
        ...section,
        tiles: section.tiles.filter(
          tile => tile.label.toLowerCase().includes(query) || tile.description.toLowerCase().includes(query)
        ),
      }))
      .filter(section => section.tiles.length > 0);
  }, [searchQuery]);

  const favoriteTiles = useMemo(() => {
    if (favorites.size === 0) return [];
    const result: DashboardTile[] = [];
    for (const section of dashboardSections) {
      for (const tile of section.tiles) {
        if (favorites.has(tile.id)) { result.push(tile); }
      }
    }
    return result;
  }, [favorites]);

  const handleTileClick = (tileId: string) => {
    navigate(`/${tileId}`);
  };

  useEffect(() => { fetchDashboardStats(); }, []);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-graphite-950">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">👑 Админ-панель</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">Выберите раздел для работы</p>
        </div>

        {/* Search bar */}
        <div className="relative mb-8">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск раздела..."
            className="w-full pl-12 pr-4 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-gray-600"
            >
              ✕
            </button>
          )}
        </div>

        {/* Stats loading */}
        {statsLoading && (
          <div className="text-center py-4 text-gray-400 dark:text-gray-500 text-sm">Загрузка статистики...</div>
        )}

        {/* Favorites */}
        {favoriteTiles.length > 0 && (
          <div className="mb-8">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xl">⭐</span>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Избранное</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {favoriteTiles.map((tile) => (
                <DashboardTileComponent
                  key={tile.id}
                  tile={tile}
                  onClick={() => handleTileClick(tile.id)}
                  isFavorite={isFavorite(tile.id)}
                  onToggleFavorite={() => toggleFavorite(tile.id)}
                  statValue={getStatValue(tile)}
                />
              ))}
            </div>
          </div>
        )}

        {/* All sections */}
        {filteredSections.map((section) => (
          <div key={section.title} className="mb-8">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xl">{section.icon}</span>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{section.title}</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {section.tiles.map((tile) => (
                <DashboardTileComponent
                  key={tile.id}
                  tile={tile}
                  onClick={() => handleTileClick(tile.id)}
                  isFavorite={isFavorite(tile.id)}
                  onToggleFavorite={() => toggleFavorite(tile.id)}
                  statValue={getStatValue(tile)}
                />
              ))}
            </div>
          </div>
        ))}

        {/* No results */}
        {searchQuery && filteredSections.length === 0 && (
          <div className="text-center py-12">
            <div className="text-4xl mb-3">🔍</div>
            <p className="text-gray-500 dark:text-gray-400">
              По запросу "{searchQuery}" ничего не найдено
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminPanel;
