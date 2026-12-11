// frontend/src/pages/Reports.tsx
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Brain, Sparkles, ShieldAlert, AlertTriangle,
  TrendingDown, Wrench, Clock, Truck,
  FileText, RefreshCw,
  ChevronDown, ChevronRight, CheckCircle, ClipboardList
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { useConfirm } from '../hooks/useConfirm';

/* ============ Types ============ */

type Recommendation = {
  asset_id: number;
  inventory_number: string;
  asset_name: string;
  category: string;
  severity: string;
  probability: number;
  action: string;
  details: string;
  regulation_ref: string;
  wear_probs?: Record<string, number>;
  disposal_probs?: Record<string, number>;
};

type CategoryGroup = {
  category: string;
  label: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  borderColor: string;
  recommendations: Recommendation[];
};

type ActionButton = {
  id: string;
  label: string;
  icon: React.ReactNode;
  variant: 'primary' | 'secondary' | 'danger';
  endpoint: string;
};

/* ============ Config ============ */

const categoryConfig: Record<string, { label: string; icon: React.ReactNode; color: string; bgColor: string; borderColor: string }> = {
  wear: {
    label: 'Износ',
    icon: <TrendingDown className="w-5 h-5" />,
    color: 'text-red-700 dark:text-red-300',
    bgColor: 'bg-red-100 dark:bg-red-900/40',
    borderColor: 'border-red-200 dark:border-red-800',
  },
  disposal: {
    label: 'Утилизация',
    icon: <Truck className="w-5 h-5" />,
    color: 'text-amber-700 dark:text-amber-300',
    bgColor: 'bg-amber-100 dark:bg-amber-900/40',
    borderColor: 'border-amber-200 dark:border-amber-800',
  },
  maintenance: {
    label: 'Обслуживание',
    icon: <Wrench className="w-5 h-5" />,
    color: 'text-blue-700 dark:text-blue-300',
    bgColor: 'bg-blue-100 dark:bg-blue-900/40',
    borderColor: 'border-blue-200 dark:border-blue-800',
  },
  idle: {
    label: 'Простой',
    icon: <Clock className="w-5 h-5" />,
    color: 'text-purple-700 dark:text-purple-300',
    bgColor: 'bg-purple-100 dark:bg-purple-900/40',
    borderColor: 'border-purple-200 dark:border-purple-800',
  },
  data_quality: {
    label: 'Данные',
    icon: <FileText className="w-5 h-5" />,
    color: 'text-gray-700 dark:text-gray-300',
    bgColor: 'bg-gray-100 dark:bg-gray-700/50',
    borderColor: 'border-gray-200 dark:border-gray-700',
  },
};

const severityConfig: Record<string, { label: string; badge: string; border: string; icon: React.ReactNode }> = {
  critical: {
    label: 'Критический',
    badge: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
    border: 'border-l-red-500',
    icon: <ShieldAlert className="w-4 h-4 text-red-500" />,
  },
  high: {
    label: 'Высокий',
    badge: 'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300',
    border: 'border-l-orange-500',
    icon: <AlertTriangle className="w-4 h-4 text-orange-500" />,
  },
  medium: {
    label: 'Средний',
    badge: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300',
    border: 'border-l-yellow-500',
    icon: <AlertTriangle className="w-4 h-4 text-yellow-500" />,
  },
  low: {
    label: 'Низкий',
    badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
    border: 'border-l-blue-500',
    icon: <FileText className="w-4 h-4 text-blue-500" />,
  },
};

const severityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/* ============ Helpers ============ */

const getActionsForCategory = (category: string, isAdmin: boolean): ActionButton[] => {
  const base: ActionButton[] = [];

  if (category === 'wear' || category === 'data_quality') {
    base.push({
      id: 'initiate_inventory',
      label: 'Начать инвентаризацию',
      icon: <ClipboardList className="w-4 h-4" />,
      variant: 'primary',
      endpoint: 'initiate_inventory',
    });
  }

  if (category === 'wear' || category === 'maintenance') {
    base.push({
      id: 'create_repair',
      label: 'Создать заявку на ремонт',
      icon: <Wrench className="w-4 h-4" />,
      variant: 'secondary',
      endpoint: 'create_repair',
    });
  }

  if (isAdmin && (category === 'disposal' || category === 'idle')) {
    base.push({
      id: 'start_disposal',
      label: 'Перейти к списанию',
      icon: <Truck className="w-4 h-4" />,
      variant: 'danger',
      endpoint: 'start_disposal',
    });
  }

  base.push({
    id: 'mark_reviewed',
    label: 'Просмотрено',
    icon: <CheckCircle className="w-4 h-4" />,
    variant: 'secondary',
    endpoint: 'mark_reviewed',
  });

  return base;
};

/* ============ Component ============ */

const Reports: React.FC = () => {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { confirm, confirmModal } = useConfirm();
  const [recommendations, setRecommendations] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [loadingTrain, setLoadingTrain] = useState(false);
  const [executingActions, setExecutingActions] = useState<Record<string, boolean>>({});
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  const fetchRecommendations = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/reports/ai-recommendations', {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setRecommendations(data);
        // Разворачиваем первую категорию по умолчанию
        if (data.recommendations?.length > 0) {
          const cats: string[] = [...new Set<string>((data.recommendations as Recommendation[]).map((r) => r.category))];
          const firstCategory = cats[0];
          if (firstCategory) {
            setExpandedCategories({ [firstCategory]: true });
          }
        }
      } else {
        const err = await res.json();
        toast.error(err.detail || 'Ошибка загрузки рекомендаций');
      }
    } catch {
      toast.error('Ошибка соединения');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleTrain = async () => {
    if (!(await confirm({
      title: 'Переобучить ML-модели?',
      message: 'Это может занять время.',
      confirmText: 'Переобучить',
    }))) return;
    setLoadingTrain(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/reports/ai-recommendations/train', {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
      });
      if (res.ok) {
        toast.success('Модели переобучены');
        fetchRecommendations();
      } else {
        const err = await res.json();
        toast.error(err.detail || 'Ошибка переобучения');
      }
    } catch {
      toast.error('Ошибка соединения');
    } finally {
      setLoadingTrain(false);
    }
  };

  const executeAction = async (rec: Recommendation, actionEndpoint: string) => {
    const actionKey = `${rec.asset_id}-${actionEndpoint}`;
    setExecutingActions(prev => ({ ...prev, [actionKey]: true }));

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(
        `/api/reports/recommendations/action?action=${actionEndpoint}&asset_id=${rec.asset_id}`,
        {
          method: 'POST',
          headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        }
      );

      if (res.ok) {
        const data = await res.json();
        toast.success(data.message || 'Действие выполнено');

        // Перенаправляем если нужно
        if (data.redirect) {
          navigate(data.redirect);
        }

        // Обновляем список
        fetchRecommendations();
      } else {
        const err = await res.json();
        toast.error(err.detail || 'Ошибка выполнения действия');
      }
    } catch {
      toast.error('Ошибка соединения');
    } finally {
      setExecutingActions(prev => ({ ...prev, [actionKey]: false }));
    }
  };

  const toggleCategory = (cat: string) => {
    setExpandedCategories(prev => ({ ...prev, [cat]: !prev[cat] }));
  };

  const groupByCategory = (recs: Recommendation[]): CategoryGroup[] => {
    const groups: Record<string, Recommendation[]> = {};
    for (const rec of recs) {
      if (!groups[rec.category]) groups[rec.category] = [];
      groups[rec.category].push(rec);
    }

    // Сортируем рекомендации внутри группы по критичности
    for (const cat of Object.keys(groups)) {
      groups[cat].sort((a, b) => (severityOrder[a.severity] ?? 4) - (severityOrder[b.severity] ?? 4));
    }

    return Object.entries(groups)
      .map(([category, recommendations]) => {
        const cfg = categoryConfig[category] || {
          label: category,
          icon: <Sparkles className="w-5 h-5" />,
          color: 'text-gray-700 dark:text-gray-300',
          bgColor: 'bg-gray-100 dark:bg-gray-700/50',
          borderColor: 'border-gray-200 dark:border-gray-700',
        };
        return { category, ...cfg, recommendations };
      })
      .sort((a, b) => {
        // Группы с критическими рекомендациями сверху
        const aHasCritical = a.recommendations.some(r => r.severity === 'critical');
        const bHasCritical = b.recommendations.some(r => r.severity === 'critical');
        if (aHasCritical && !bHasCritical) return -1;
        if (!aHasCritical && bHasCritical) return 1;
        return b.recommendations.length - a.recommendations.length;
      });
  };

  // Загружаем при открытии вкладки
  useEffect(() => {
    fetchRecommendations();
  }, [fetchRecommendations]);

  const summary = recommendations?.severity_summary || {};
  const recs = recommendations?.recommendations || [];
  const grouped = groupByCategory(recs);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center gap-2">
          <Brain className="w-7 h-7 text-purple-600" />
          <h1 className="text-2xl font-bold">AI-рекомендации</h1>
        </div>
        <div className="flex justify-center py-16">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-600 border-t-transparent"></div>
          <span className="ml-3 text-gray-500">Загрузка рекомендаций...</span>
        </div>
      </div>
    );
  }

  if (!recommendations) {
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">AI-рекомендации</h1>
          <button onClick={fetchRecommendations} className="px-4 py-2 bg-purple-600 text-white rounded-lg">
            <RefreshCw className="w-4 h-4 inline mr-1" /> Обновить
          </button>
        </div>
        <p className="text-gray-500">Не удалось загрузить рекомендации</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {confirmModal}
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Brain className="w-7 h-7 text-purple-600" />
            AI-рекомендации по активам
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Сгенерировано: {recommendations.generated_at ? new Date(recommendations.generated_at).toLocaleString('ru-RU') : '—'}
            {recommendations.model_version && <span className="ml-2 text-xs text-gray-400">v{recommendations.model_version}</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleTrain}
            disabled={loadingTrain}
            className="px-4 py-2 bg-purple-600 text-white text-sm rounded-lg hover:bg-purple-700 transition disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4 inline mr-1" />
            {loadingTrain ? 'Обучение...' : 'Переобучить модель'}
          </button>
          <button
            onClick={fetchRecommendations}
            className="px-4 py-2 bg-brand-500 text-white text-sm rounded-card-sm hover:bg-brand-600 transition"
          >
            <RefreshCw className="w-4 h-4 inline mr-1" />
            Обновить
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Активов</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">{recommendations.total_assets_analyzed}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Всего</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{recommendations.total_recommendations}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Критических</p>
          <p className="text-2xl font-bold text-red-600 mt-1">{summary.critical || 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Высоких</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{summary.high || 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Средних / низких</p>
          <p className="text-2xl font-bold text-gray-600 dark:text-gray-300 mt-1">{(summary.medium || 0) + (summary.low || 0)}</p>
        </div>
      </div>

      {/* Quick filter tabs */}
      {grouped.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setExpandedCategories(Object.fromEntries(grouped.map(g => [g.category, true])))}
            className="px-3 py-1.5 text-xs font-medium bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 rounded-full hover:bg-purple-200 dark:hover:bg-purple-800/50"
          >
            Показать все
          </button>
          {grouped.map(g => (
            <button
              key={g.category}
              onClick={() => toggleCategory(g.category)}
              className={`px-3 py-1.5 text-xs font-medium rounded-full transition ${
                expandedCategories[g.category]
                  ? g.bgColor + ' ' + g.color + ' ring-1 ' + g.borderColor
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              {g.icon}
              <span className="ml-1">{g.label}</span>
              <span className="ml-1 text-xs opacity-70">({g.recommendations.length})</span>
            </button>
          ))}
        </div>
      )}

      {/* Category groups */}
      {grouped.length > 0 ? (
        <div className="space-y-4">
          {grouped.map(group => (
            <div key={group.category} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
              {/* Category header */}
              <button
                onClick={() => toggleCategory(group.category)}
                className="w-full flex items-center justify-between p-4 hover:bg-gray-50 dark:hover:bg-gray-750 transition"
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${group.bgColor} ${group.color}`}>
                    {group.icon}
                  </div>
                  <div className="text-left">
                    <h3 className="font-semibold text-gray-900 dark:text-gray-100">{group.label}</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {group.recommendations.length} рекомендаций
                      {group.recommendations.some(r => r.severity === 'critical') && (
                        <span className="ml-2 text-red-500 font-medium">⚠️ Есть критические</span>
                      )}
                    </p>
                  </div>
                </div>
                {expandedCategories[group.category] ? (
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                ) : (
                  <ChevronRight className="w-5 h-5 text-gray-400" />
                )}
              </button>

              {/* Recommendations */}
              {expandedCategories[group.category] && (
                <div className="border-t border-gray-100 dark:border-gray-700">
                  {/* Severity sub-groups */}
                  {(['critical', 'high', 'medium', 'low'] as const).map(sev => {
                    const recsInSeverity = group.recommendations.filter(r => r.severity === sev);
                    if (recsInSeverity.length === 0) return null;
                    const sevCfg = severityConfig[sev];

                    return (
                      <div key={sev} className="p-4 space-y-2">
                        {recsInSeverity.length > 1 && (
                          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                            {sevCfg.icon}
                            {sevCfg.label} ({recsInSeverity.length})
                          </p>
                        )}
                        {recsInSeverity.map((rec, i) => (
                          <RecommendationCard
                            key={`${rec.asset_id}-${i}`}
                            rec={rec}
                            sevCfg={sevCfg}
                            actions={getActionsForCategory(rec.category, isAdmin)}
                            executingActions={executingActions}
                            onAction={executeAction}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-8 text-center">
          <Sparkles className="w-12 h-12 text-green-400 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-green-800 dark:text-green-200 mb-2">Рекомендаций нет</h3>
          <p className="text-green-700 dark:text-green-300 text-sm">
            Все активы в хорошем состоянии. Проблем не выявлено.
          </p>
        </div>
      )}
    </div>
  );
};

/* ============ Recommendation Card ============ */

type RecommendationCardProps = {
  rec: Recommendation;
  sevCfg: { label: string; badge: string; border: string; icon: React.ReactNode };
  actions: ActionButton[];
  executingActions: Record<string, boolean>;
  onAction: (rec: Recommendation, actionEndpoint: string) => void;
};

const RecommendationCard: React.FC<RecommendationCardProps> = ({
  rec,
  sevCfg,
  actions,
  executingActions,
  onAction,
}) => {
  const [expanded, setExpanded] = useState(false);
  const probPercent = Math.round((rec.probability || 0) * 100);

  return (
    <div
      className={`rounded-lg border-l-4 ${sevCfg.border} bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md transition`}
    >
      <div className="p-4">
        {/* Top row */}
        <div className="flex items-start gap-3">
          <button
            onClick={() => setExpanded(!expanded)}
            className="flex-shrink-0 mt-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          >
            {expanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="text-xs font-mono text-gray-500 dark:text-gray-400">
                {rec.inventory_number}
                {rec.asset_name && <span className="ml-1 text-gray-400">— {rec.asset_name}</span>}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${sevCfg.badge}`}>
                {sevCfg.label}
              </span>
              <span className="text-sm font-bold text-gray-700 dark:text-gray-300">
                {probPercent}%
              </span>
            </div>
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
              {rec.action}
            </p>
          </div>
        </div>

        {/* Expanded details + actions */}
        {expanded && (
          <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700 space-y-3">
            {rec.details && (
              <p className="text-xs text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-900/50 rounded-lg p-3">
                {rec.details}
              </p>
            )}

            {rec.regulation_ref && (
              <p className="text-xs text-gray-500 dark:text-gray-500 flex items-center gap-1">
                <FileText className="w-3 h-3" />
                {rec.regulation_ref}
              </p>
            )}

            {/* Actions */}
            <div className="flex flex-wrap gap-2">
              {actions.map(action => {
                const isExecuting = executingActions[`${rec.asset_id}-${action.endpoint}`];
                const isDanger = action.variant === 'danger';

                return (
                  <button
                    key={action.id}
                    onClick={() => onAction(rec, action.endpoint)}
                    disabled={isExecuting}
                    className={`
                      inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition
                      ${isDanger
                        ? 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-400'
                        : action.variant === 'primary'
                          ? 'bg-purple-600 text-white hover:bg-purple-700 disabled:bg-purple-400'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-50'
                      }
                    `}
                  >
                    {isExecuting ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      action.icon
                    )}
                    {action.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Reports;

