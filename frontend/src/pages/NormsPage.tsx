// frontend/src/pages/NormsPage.tsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

interface NormRow {
  type_code: string;
  type_name: string;
  type_icon: string;
  norm_value: number;
  actual_count: number;
  discrepancy: number;
  percentage: number;
  overdue_count: number;
  repaired_count: number;
}

interface NormSummary {
  total_assets: number;
  total_units: number;
  unclassified_assets: number;
  unclassified_units: number;
  total_overdue: number;
  total_repaired: number;
  equipment_percentage: number;
  total_types: number;
  types_with_norm: number;
}

const NormsPage: React.FC = () => {
  const navigate = useNavigate();
  const [rows, setRows] = useState<NormRow[]>([]);
  const [summary, setSummary] = useState<NormSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const res = await fetch('/api/norms/', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      setRows(data.norms || []);
      setSummary(data.summary || null);
      setEdits({});
      setError(null);
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки');
      toast.error('Не удалось загрузить данные положенности');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const recomputeSummary = (updated: NormRow[]) => {
    setSummary(prev => {
      if (!prev) return prev;
      let typesWithNorm = 0;
      let equipped = 0;
      updated.forEach(r => {
        if (r.norm_value > 0) {
          typesWithNorm += 1;
          if (r.actual_count >= r.norm_value) equipped += 1;
        }
      });
      return {
        ...prev,
        types_with_norm: typesWithNorm,
        equipment_percentage: typesWithNorm
          ? Math.round((equipped / typesWithNorm) * 1000) / 10
          : 0,
      };
    });
  };

  const saveNorm = async (row: NormRow, rawValue: string) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      toast.error('Норма должна быть неотрицательным числом');
      setEdits(prev => {
        const next = { ...prev };
        delete next[row.type_code];
        return next;
      });
      return;
    }

    const normValue = Math.round(parsed);
    if (normValue === row.norm_value) {
      setEdits(prev => {
        const next = { ...prev };
        delete next[row.type_code];
        return next;
      });
      return;
    }

    try {
      setSavingCode(row.type_code);
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/norms/update-norm/${encodeURIComponent(row.type_code)}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ norm_value: normValue }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Ошибка сохранения');
      }

      const updated = rows.map(r =>
        r.type_code === row.type_code
          ? {
              ...r,
              norm_value: normValue,
              discrepancy: r.actual_count - normValue,
              percentage:
                normValue > 0
                  ? Math.round(((r.actual_count - normValue) / normValue) * 1000) / 10
                  : 0,
            }
          : r,
      );
      setRows(updated);
      recomputeSummary(updated);
      setEdits(prev => {
        const next = { ...prev };
        delete next[row.type_code];
        return next;
      });
      toast.success('Норма сохранена');
    } catch (e: any) {
      toast.error(e.message || 'Ошибка сохранения нормы');
    } finally {
      setSavingCode(null);
    }
  };

  const goToAssets = (code: string) => {
    navigate(`/assets?asset_type=${encodeURIComponent(code)}`);
  };

  const goToExpired = (code?: string) => {
    const query = code
      ? `asset_type=${encodeURIComponent(code)}&expired=true`
      : 'expired=true';
    navigate(`/assets?${query}`);
  };

  const discrepancyCell = (row: NormRow) => {
    if (row.norm_value <= 0) {
      return {
        className: 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400',
        text: '—',
      };
    }
    if (row.actual_count < row.norm_value) {
      return {
        className:
          'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
        text: row.discrepancy > 0 ? `+${row.discrepancy}` : String(row.discrepancy),
      };
    }
    if (row.actual_count === row.norm_value) {
      return {
        className:
          'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
        text: '0',
      };
    }
    return {
      className: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
      text: `+${row.discrepancy}`,
    };
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      r => r.type_name.toLowerCase().includes(q) || r.type_code.toLowerCase().includes(q),
    );
  }, [rows, search]);

  if (loading) {
    return <div className="text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>;
  }

  if (error) {
    return (
      <div className="bg-red-100 dark:bg-red-900 border border-red-400 dark:border-red-700 text-red-700 dark:text-red-300 px-4 py-3 rounded">
        ❌ {error}
        <button
          onClick={fetchData}
          className="ml-3 underline hover:no-underline"
        >
          Повторить
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Сводная статистика */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Переоснащённость
          </div>
          <div className="mt-1 text-2xl font-bold text-blue-600 dark:text-blue-400">
            {summary?.equipment_percentage ?? 0}%
          </div>
          <div className="text-xs text-gray-400 dark:text-gray-500">
            типов по норме: {summary?.types_with_norm ?? 0} из {summary?.total_types ?? 0}
          </div>
        </div>

        <button
          onClick={() => navigate('/assets')}
          className="text-left bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 hover:border-blue-400 dark:hover:border-blue-500 transition"
        >
          <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Количество активов
          </div>
          <div className="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-100">
            {summary?.total_assets ?? 0}
          </div>
          <div className="text-xs text-gray-400 dark:text-gray-500">
            {summary && summary.total_units !== summary.total_assets
              ? `${summary.total_units} единиц · перейти к активам →`
              : 'перейти к активам →'}
          </div>
        </button>

        <button
          onClick={() => goToExpired()}
          className="text-left bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 hover:border-amber-400 dark:hover:border-amber-500 transition"
        >
          <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Превысили срок эксплуатации
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {summary?.total_overdue ?? 0}
          </div>
          <div className="text-xs text-gray-400 dark:text-gray-500">перейти к активам →</div>
        </button>

        <button
          onClick={() => navigate('/repairs')}
          className="text-left bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 hover:border-purple-400 dark:hover:border-purple-500 transition"
        >
          <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Были в ремонте
          </div>
          <div className="mt-1 text-2xl font-bold text-purple-600 dark:text-purple-400">
            {summary?.total_repaired ?? 0}
          </div>
          <div className="text-xs text-gray-400 dark:text-gray-500">перейти к ремонтам →</div>
        </button>
      </div>

      {/* Таблица положенности */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">
        <div className="flex items-center justify-between gap-3 p-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Положенность по типам имущества
          </h2>
          <input
            type="text"
            placeholder="Поиск по типу..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-56 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full table-fixed divide-y divide-gray-200 dark:divide-gray-700 text-sm">
            <colgroup>
              <col style={{ width: '32%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '11%' }} />
              <col style={{ width: '11%' }} />
              <col style={{ width: '10%' }} />
            </colgroup>
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Тип имущества
                </th>
                <th className="px-2 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Норма положенности
                </th>
                <th
                  className="px-2 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider"
                  title="Единиц с учётом количества в карточке актива"
                >
                  В базе
                </th>
                <th className="px-2 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Расхождение
                </th>
                <th className="px-2 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  % отклонения
                </th>
                <th className="px-2 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Превысили срок
                </th>
                <th className="px-2 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  В ремонте
                </th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-gray-500 dark:text-gray-400"
                  >
                    {rows.length === 0 ? 'Типы имущества не найдены' : 'Ничего не найдено'}
                  </td>
                </tr>
              ) : (
                filteredRows.map(row => {
                  const cell = discrepancyCell(row);
                  const editValue = edits[row.type_code] ?? String(row.norm_value);
                  return (
                    <tr
                      key={row.type_code}
                      className="hover:bg-gray-50 dark:hover:bg-gray-750 transition"
                    >
                      <td className="px-3 py-2.5">
                        <button
                          onClick={() => goToAssets(row.type_code)}
                          className="flex items-center gap-2 w-full min-w-0 text-left text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          title={`${row.type_name} — показать активы этого типа`}
                        >
                          <span className="text-base shrink-0">{row.type_icon || '📦'}</span>
                          <span className="truncate">{row.type_name}</span>
                        </button>
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <input
                          type="number"
                          min={0}
                          value={editValue}
                          disabled={savingCode === row.type_code}
                          onChange={e =>
                            setEdits(prev => ({ ...prev, [row.type_code]: e.target.value }))
                          }
                          onBlur={e => saveNorm(row, e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                          }}
                          className="w-full max-w-[80px] px-1 py-1 text-center text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-60"
                        />
                      </td>
                      <td className="px-2 py-2.5 text-center text-sm font-medium text-gray-900 dark:text-gray-100">
                        {row.actual_count}
                      </td>
                      <td
                        className={`px-2 py-2.5 text-center text-sm font-semibold ${cell.className}`}
                      >
                        {cell.text}
                      </td>
                      <td className="px-2 py-2.5 text-center text-sm text-gray-700 dark:text-gray-300">
                        {row.norm_value > 0
                          ? `${row.percentage > 0 ? '+' : ''}${row.percentage}%`
                          : '—'}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {row.overdue_count > 0 ? (
                          <button
                            onClick={() => goToExpired(row.type_code)}
                            className="text-sm font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                            title="Показать активы с истёкшим сроком эксплуатации"
                          >
                            {row.overdue_count}
                          </button>
                        ) : (
                          <span className="text-sm text-gray-400 dark:text-gray-500">0</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-center text-sm text-gray-700 dark:text-gray-300">
                        {row.repaired_count}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {summary && summary.unclassified_assets > 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Не распределено по типам: <span className="font-semibold">{summary.unclassified_assets}</span>{' '}
          активов ({summary.unclassified_units} ед.) — у них не заполнен тип или тип отключён в
          справочнике. В таблицу положенности они не попадают.
        </p>
      )}

      <p className="text-xs text-gray-400 dark:text-gray-500">
        Норму положенности можно изменить прямо в таблице — значение сохранится автоматически.
        Расхождение: <span className="text-green-600 dark:text-green-400">зелёный</span> — меньше
        нормы, <span className="text-yellow-600 dark:text-yellow-400">жёлтый</span> — совпадает,{' '}
        <span className="text-red-600 dark:text-red-400">красный</span> — больше нормы.
      </p>
    </div>
  );
};

export default NormsPage;