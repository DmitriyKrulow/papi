// frontend/src/pages/InventoryAssetMobile.tsx
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, useParams, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  ArrowLeft, CheckCircle2, XCircle, Loader2, Camera, ArrowRight, Wrench, ClipboardCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import { AssetStatusMap, AssetTypeNames } from '../types';
import { formatMoney } from '../utils/helpers';

interface Asset {
  id: number;
  inventory_number: string;
  name: string;
  description?: string;
  model?: string;
  asset_type?: string;
  status?: string;
  purchase_price?: number;
  current_value?: number;
  quantity?: number;
  department_code?: string;
  department_name?: string;
  responsible_person?: string;
  employee_name?: string;
  location_address?: string;
  storage_address_name?: string;
  manufacturer_name?: string;
  serial_number?: string;
  purchase_date?: string;
  commissioning_date?: string;
  warranty_expiry?: string;
  depreciation_years?: number;
  last_inventory_date?: string;
  last_inventory_by_name?: string;
  last_inventory_confirmed?: boolean;
  is_active?: boolean;
  asset_photos?: Array<{
    id: number;
    photo_url: string;
    photo_category: string;
    description?: string;
    uploaded_at: string;
  }>;
  useful_life_expired?: boolean;
  useful_life_expiry_date?: string;
  useful_life_remaining_days?: number;
}

/** Активная инвентаризация (для перехода к отметке актива из QR-ссылки) */
interface ActiveCheck {
  id: number;
  name: string;
  check_type: string;
  items: Array<{ asset_id: number; result?: string }>;
}

interface InventoryCheck {
  id: number;
  name: string;
  check_type: string;
  started_at: string;
  found: number;
  missing: number;
  total_checked: number;
}

interface ChangeOptions {
  rooms: Array<{ id: number; name: string; building?: string; floor?: string }>;
  employees: Array<{ id: number; full_name: string; position?: string }>;
}

/** Поле «Метка: значение» полной карточки актива — скрывается, если значение пустое */
const DetailField: React.FC<{ label: string; value?: string | number | null }> = ({ label, value }) => {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="flex items-start gap-2 text-sm">
      <span className="text-gray-500 dark:text-gray-400 w-32 shrink-0">{label}:</span>
      <span className="text-gray-900 dark:text-gray-100 break-words min-w-0">{value}</span>
    </div>
  );
};

const fmtDateOnly = (dateStr?: string): string | undefined =>
  dateStr ? new Date(dateStr).toLocaleDateString('ru-RU') : undefined;

/** Форматирование срока полезного использования */
const formatUsefulLife = (
  expired?: boolean,
  expiryDate?: string,
  remainingDays?: number
): { label: string; color: string } | undefined => {
  if (remainingDays === undefined || remainingDays === null) return undefined;
  
  const expiryStr = expiryDate ? fmtDateOnly(expiryDate) : '—';
  
  if (expired) {
    return {
      label: `Истёк ${expiryStr} (${Math.abs(remainingDays)} дн. назад)`,
      color: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
    };
  }
  
  if (remainingDays <= 30) {
    return {
      label: `Осталось ${remainingDays} дн. (до ${expiryStr})`,
      color: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    };
  }
  
  return {
    label: `Осталось ${remainingDays} дн. (до ${expiryStr})`,
    color: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800',
  };
};

/** Цвета бейджа статуса актива (по AssetStatusMap.color) */
const STATUS_BADGE: Record<string, string> = {
  green: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300',
  yellow: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300',
  blue: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300',
  gray: 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300',
  red: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300',
};

const InventoryAssetMobile: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { getToken, user } = useAuth();
  const [searchParams] = useSearchParams();
  const params = useParams<{ assetId: string }>();
  
  const checkId = parseInt(searchParams.get('check_id') || '0');
  const assetId = parseInt(params.assetId || '0');
  
  const [asset, setAsset] = useState<Asset | null>(null);
  const [inventory, setInventory] = useState<InventoryCheck | null>(null);
  // Активная инвентаризация, в которую входит этот актив (для кнопки перехода)
  const [activeCheck, setActiveCheck] = useState<ActiveCheck | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState<'found' | 'missing' | 'skip' | null>(null);
  const [confirmResult, setConfirmResult] = useState<'found' | 'missing' | null>(null);
  const [newPhoto, setNewPhoto] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Состояние для смены помещения/ответственного
  const [showChangeModal, setShowChangeModal] = useState(false);
  const [changeRoomId, setChangeRoomId] = useState<number | null>(null);
  const [changeResponsible, setChangeResponsible] = useState('');
  const [changeOptions, setChangeOptions] = useState<ChangeOptions>({ rooms: [], employees: [] });
  const [loadingChangeOptions, setLoadingChangeOptions] = useState(false);

  useEffect(() => {
    fetchData();
  }, [assetId, checkId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const token = await getToken();
      
      if (!token) {
        toast.error('Необходима авторизация');
        // Сохраняем текущий путь, чтобы после входа вернуться к этому же активу
        navigate('/login', { state: { from: location } });
        return;
      }
      
      // Получаем данные актива
      const assetRes = await fetch(`/api/assets/${assetId}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      
      if (!assetRes.ok) {
        toast.error('Актив не найден');
        return;
      }
      
      const assetData = await assetRes.json();
      setAsset(assetData);
      
      // Получаем активную инвентаризацию по check_id из URL
      if (checkId > 0) {
        const invRes = await fetch(`/api/inventory-checks/${checkId}`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        
        if (invRes.ok) {
          const invData = await invRes.json();
          if (invData && invData.status === 'in_progress') {
            setInventory({
              id: invData.id,
              name: invData.name,
              check_type: invData.check_type,
              started_at: invData.started_at || '',
              found: invData.found || 0,
              missing: invData.missing || 0,
              total_checked: invData.total_checked || 0,
            });
          }
        }
      } else {
        // Переход по QR-ссылке без контекста инвентаризации: ищем активную
        // инвентаризацию, в которую входит этот актив, чтобы показать кнопку перехода
        try {
          const activeRes = await fetch('/api/inventory-checks/active', {
            headers: { 'Authorization': `Bearer ${token}` },
          });
          
          if (activeRes.ok) {
            const activeData = await activeRes.json();
            if (activeData && Array.isArray(activeData.items)) {
              const isInCheck = activeData.items.some(
                (item: { asset_id: number }) => item.asset_id === assetId
              );
              if (isInCheck) {
                setActiveCheck({
                  id: activeData.id,
                  name: activeData.name,
                  check_type: activeData.check_type,
                  items: activeData.items,
                });
              }
            }
          }
        } catch {
          // Отсутствие активной инвентаризации — не ошибка, просто нет кнопки
        }
      }
    } catch (err) {
      console.error('Error fetching data:', err);
      toast.error('Ошибка загрузки данных');
    } finally {
      setLoading(false);
    }
  };

  // ID пропущенных активов — чтобы не зацикливаться при автопереходе
  const skippedIdsRef = useRef<Set<number>>(new Set());

  /**
   * Переход к следующему непроверенному активу.
   * Если все проверены — возврат к списку с сохранением check_id.
   */
  const goToNextAsset = async () => {
    try {
      const token = await getToken();
      if (!token) {
        navigate(checkId ? `/inventory-mobile?check_id=${checkId}` : '/inventory-mobile');
        return;
      }
      const res = await fetch('/api/inventory-checks/my-assets', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const assets: Array<{ id: number; last_inventory_confirmed?: boolean }> = await res.json();

      const next = assets.find(
        (a) => !a.last_inventory_confirmed && a.id !== assetId && !skippedIdsRef.current.has(a.id)
      );

      if (next) {
        navigate(`/inventory/asset/${next.id}?check_id=${checkId}`);
      } else {
        navigate(checkId ? `/inventory-mobile?check_id=${checkId}` : '/inventory-mobile');
      }
    } catch (err) {
      console.error('goToNextAsset error:', err);
      navigate(checkId ? `/inventory-mobile?check_id=${checkId}` : '/inventory-mobile');
    }
  };

  const handleConfirm = async (found: boolean) => {
    if (!asset || !checkId || !assetId) return;
    
    try {
      setConfirming('found');
      const token = await getToken();
      
      if (!token) {
        toast.error('Необходима авторизация');
        return;
      }
      
      const res = await fetch(
        `/api/inventory-checks/${checkId}/confirm/${assetId}?found=${found}`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (res.ok) {
        const data = await res.json();
        setConfirmResult(found ? 'found' : 'missing');
        toast.success(data.message);
        
        // Обновляем данные актива
        const updatedAssetRes = await fetch(`/api/assets/${assetId}`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (updatedAssetRes.ok) {
          setAsset(await updatedAssetRes.json());
        }
        
        // Обновляем данные инвентаризации
        const updatedInvRes = await fetch(`/api/inventory-checks/${checkId}`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (updatedInvRes.ok) {
          const updatedInvData = await updatedInvRes.json();
          setInventory({
            id: updatedInvData.id,
            name: updatedInvData.name,
            check_type: updatedInvData.check_type,
            started_at: updatedInvData.started_at || '',
            found: updatedInvData.found || 0,
            missing: updatedInvData.missing || 0,
            total_checked: updatedInvData.total_checked || 0,
          });
        }
        
        // Переходим к следующему активу через 1 секунду
        setTimeout(() => {
          goToNextAsset();
        }, 1000);
      } else {
        const err = await res.json();
        toast.error(err.detail || 'Ошибка подтверждения');
      }
    } catch (err) {
      console.error('Confirm error:', err);
      toast.error('Ошибка соединения');
    } finally {
      setConfirming(null);
      setTimeout(() => setConfirmResult(null), 2000);
    }
  };

  const handleSkip = async () => {
    if (!asset || !checkId || !assetId) return;
    
    try {
      setConfirming('skip');
      const token = await getToken();
      
      if (!token) {
        toast.error('Необходима авторизация');
        return;
      }
      
      const res = await fetch(
        `/api/inventory-checks/${checkId}/confirm/${assetId}?skip=true`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (res.ok) {
        const data = await res.json();
        toast.success(data.message || 'Актив пропущен');
        
        // Запоминаем пропущенный актив и переходим к следующему
        skippedIdsRef.current.add(assetId);
        setTimeout(() => {
          goToNextAsset();
        }, 1000);
      } else {
        const err = await res.json();
        toast.error(err.detail || 'Ошибка пропуска');
      }
    } catch (err) {
      console.error('Skip error:', err);
      toast.error('Ошибка соединения');
    } finally {
      setConfirming(null);
    }
  };

  // Загрузка опций для смены
  const loadChangeOptions = async () => {
    if (!checkId) return;
    setLoadingChangeOptions(true);
    try {
      const token = await getToken();
      const res = await fetch(`/api/inventory-checks/${checkId}/change-options`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setChangeOptions(data);
      }
    } catch (err) {
      console.error('loadChangeOptions error:', err);
    } finally {
      setLoadingChangeOptions(false);
    }
  };

  // Открыть модальное окно смены
  const openChangeModal = () => {
    setChangeRoomId(null);
    setChangeResponsible('');
    setShowChangeModal(true);
    loadChangeOptions();
  };

  // Подтверждение с изменением
  const handleConfirmWithChange = async (found: boolean) => {
    if (!asset || !checkId || !assetId) return;
    
    try {
      setConfirming('found');
      const token = await getToken();
      
      if (!token) {
        toast.error('Необходима авторизация');
        return;
      }
      
      const params = new URLSearchParams({
        found: String(found),
      });
      if (changeRoomId) params.append('new_room_id', String(changeRoomId));
      if (changeResponsible.trim()) params.append('new_responsible_person', changeResponsible.trim());

      const res = await fetch(
        `/api/inventory-checks/${checkId}/confirm/${assetId}?${params.toString()}`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (res.ok) {
        const data = await res.json();
        setConfirmResult(found ? 'found' : 'missing');
        let message = data.message;
        if (data.changes && data.changes.length > 0) {
          message += '. ' + data.changes.join('; ');
        }
        toast.success(message);
        
        // Обновляем данные актива
        const updatedAssetRes = await fetch(`/api/assets/${assetId}`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (updatedAssetRes.ok) {
          setAsset(await updatedAssetRes.json());
        }
        
        setShowChangeModal(false);
        
        // Переходим к следующему активу через 1 секунду
        setTimeout(() => {
          goToNextAsset();
        }, 1000);
      } else {
        const err = await res.json();
        toast.error(err.detail || 'Ошибка подтверждения');
      }
    } catch (err) {
      console.error('ConfirmWithChange error:', err);
      toast.error('Ошибка соединения');
    } finally {
      setConfirming(null);
      setTimeout(() => setConfirmResult(null), 2000);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setNewPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUploadPhoto = async () => {
    if (!newPhoto || !asset) return;
    
    try {
      setUploadingPhoto(true);
      const token = await getToken();
      
      if (!token) {
        toast.error('Необходима авторизация');
        return;
      }
      
      // Отправляем фото на сервер
      const formData = new FormData();
      const response = await fetch(newPhoto);
      const blob = await response.blob();
      formData.append('file', blob, `${asset.inventory_number}_${Date.now()}.jpg`);
      formData.append('stage', 'inventory');
      formData.append('description', `Фото ${new Date().toLocaleDateString('ru-RU')}`);
      
      const uploadRes = await fetch(`/api/asset-photos/${assetId}/upload`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });
      
      if (uploadRes.ok) {
        toast.success('Фото загружено');
        setNewPhoto(null);
        // Обновляем данные актива (включая фото)
        const updatedAssetRes = await fetch(`/api/assets/${assetId}`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (updatedAssetRes.ok) {
          setAsset(await updatedAssetRes.json());
        }
      } else {
        const err = await uploadRes.json().catch(() => ({}));
        toast.error(err.detail || 'Ошибка загрузки фото');
      }
    } catch (err) {
      console.error('Upload photo error:', err);
      toast.error('Ошибка соединения');
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-blue-600 dark:text-blue-400 mx-auto mb-4" />
          <p className="text-gray-500 dark:text-gray-400">Загрузка данных...</p>
        </div>
      </div>
    );
  }

  if (!asset) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center p-4">
          <XCircle className="w-12 h-12 text-red-600 dark:text-red-400 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-2">
            Актив не найден
          </h2>
          <p className="text-gray-500 dark:text-gray-400 mb-4">
            Возможно, актив был удален или не существует
          </p>
          <button
            onClick={() => navigate(checkId ? `/inventory-mobile?check_id=${checkId}` : '/assets')}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
          >
            {checkId ? 'Вернуться к инвентаризации' : 'К списку активов'}
          </button>
        </div>
      </div>
    );
  }

  const isConfirmed = asset.last_inventory_confirmed;
  const isInInventory = inventory && assetId > 0;

  // Статус и тип актива для полной карточки
  const statusInfo = asset.status
    ? (AssetStatusMap as Record<string, { label: string; color: string }>)[asset.status]
    : undefined;
  const typeInfo = asset.asset_type ? AssetTypeNames[asset.asset_type] : undefined;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700 sticky top-0 z-10">
        <div className="flex items-center justify-between p-4">
          <button
            onClick={() => navigate(checkId ? `/inventory-mobile?check_id=${checkId}` : '/assets')}
            className="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-medium">Назад</span>
          </button>
          {isConfirmed && (
            <div className="flex items-center gap-1 px-3 py-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 rounded-full text-sm">
              <CheckCircle2 className="w-4 h-4" />
              <span>Проверен</span>
            </div>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Inventory Info */}
        {isInInventory && inventory && (
          <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
            <div className="flex items-center gap-2 mb-2">
              <Loader2 className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-spin" />
              <h2 className="text-lg font-bold text-blue-900 dark:text-blue-100">
                {inventory.name}
              </h2>
            </div>
            <div className="flex justify-between text-sm text-blue-700 dark:text-blue-300">
              <span>Найдено: {inventory.found}</span>
              <span>Отсутствует: {inventory.missing}</span>
              <span>Осталось: {inventory.total_checked - inventory.found - inventory.missing}</span>
            </div>
          </div>
        )}

        {/* Активная инвентаризация — переход к отметке актива (при переходе по QR без check_id) */}
        {!checkId && activeCheck && (
          <div className="bg-amber-50 dark:bg-amber-900/20 rounded-lg p-4 border border-amber-200 dark:border-amber-800">
            <div className="flex items-start gap-3">
              <ClipboardCheck className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-amber-900 dark:text-amber-200">
                  Актив входит в активную инвентаризацию
                </h3>
                <p className="text-sm text-amber-700 dark:text-amber-300 mt-0.5">
                  {activeCheck.name}
                </p>
                <button
                  onClick={() => navigate(`/inventory/asset/${assetId}?check_id=${activeCheck.id}`)}
                  className="mt-3 w-full px-4 py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition font-medium flex items-center justify-center gap-2"
                >
                  <ArrowRight className="w-5 h-5" />
                  Перейти к инвентаризации
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Asset Info — полная карточка данных актива */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          {/* Шапка: название, инв. номер, статус */}
          <div className="p-4 border-b border-gray-100 dark:border-gray-700">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100 break-words">
                  {asset.name}
                </h1>
                <p className="text-sm text-gray-500 dark:text-gray-400 font-mono mt-1">
                  Инв. № {asset.inventory_number}
                </p>
              </div>
              {statusInfo && (
                <span className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium ${STATUS_BADGE[statusInfo.color] || STATUS_BADGE.gray}`}>
                  {statusInfo.label}
                </span>
              )}
            </div>
            {typeInfo && (
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                {typeInfo.icon} {typeInfo.label}
              </p>
            )}
          </div>

          {/* Поля данных */}
          <div className="p-4 space-y-2">
            <DetailField label="Модель" value={asset.model} />
            <DetailField label="Серийный №" value={asset.serial_number} />
            <DetailField label="Производитель" value={asset.manufacturer_name} />
            <DetailField label="Подразделение" value={asset.department_name || asset.department_code} />
            <DetailField label="Ответственный" value={asset.responsible_person || asset.employee_name} />
            <DetailField label="Местоположение" value={asset.location_address || asset.storage_address_name} />
            <DetailField label="Стоимость покупки" value={asset.purchase_price != null ? formatMoney(asset.purchase_price) : undefined} />
            <DetailField label="Текущая стоимость" value={asset.current_value != null ? formatMoney(asset.current_value) : undefined} />
            <DetailField label="Срок службы" value={asset.depreciation_years ? `${asset.depreciation_years} лет` : undefined} />
            <DetailField label="Дата покупки" value={fmtDateOnly(asset.purchase_date)} />
            <DetailField label="Ввод в эксплуатац." value={fmtDateOnly(asset.commissioning_date)} />
            <DetailField label="Гарантия до" value={fmtDateOnly(asset.warranty_expiry)} />
            
            {/* Срок полезного использования */}
            {asset.useful_life_remaining_days !== undefined && (
              <div className={`mt-2 p-3 rounded-lg border ${
                formatUsefulLife(asset.useful_life_expired, asset.useful_life_expiry_date, asset.useful_life_remaining_days)?.color || 'bg-gray-50 dark:bg-gray-700/50 border-gray-200 dark:border-gray-600'
              }`}>
                <div className="flex items-center gap-2">
                  {asset.useful_life_expired ? (
                    <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
                  ) : asset.useful_life_remaining_days !== null && asset.useful_life_remaining_days <= 30 ? (
                    <Loader2 className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 shrink-0" />
                  )}
                  <span className={`text-sm font-medium ${
                    asset.useful_life_expired 
                      ? 'text-red-700 dark:text-red-300' 
                      : asset.useful_life_remaining_days !== null && asset.useful_life_remaining_days <= 30
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-green-700 dark:text-green-300'
                  }`}>
                    {formatUsefulLife(asset.useful_life_expired, asset.useful_life_expiry_date, asset.useful_life_remaining_days)?.label}
                  </span>
                </div>
              </div>
            )}
            {asset.description && (
              <div className="pt-2 mt-2 border-t border-gray-100 dark:border-gray-700">
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Описание</p>
                <p className="text-sm text-gray-900 dark:text-gray-100 whitespace-pre-wrap break-words">
                  {asset.description}
                </p>
              </div>
            )}
          </div>

          {/* Статус инвентаризации */}
          <div className="px-4 py-3 bg-gray-50 dark:bg-gray-700/30 border-t border-gray-100 dark:border-gray-700 text-sm">
            {asset.last_inventory_confirmed ? (
              <div className="flex items-center gap-2 text-green-700 dark:text-green-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Инвентаризация подтверждена{asset.last_inventory_date ? ` — ${fmtDateOnly(asset.last_inventory_date)}` : ''}
                  {asset.last_inventory_by_name ? ` (проверял: ${asset.last_inventory_by_name})` : ''}
                </span>
              </div>
            ) : asset.last_inventory_date ? (
              <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span>
                  Последняя проверка: {fmtDateOnly(asset.last_inventory_date)}
                  {asset.last_inventory_by_name ? ` (проверял: ${asset.last_inventory_by_name})` : ''}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span>Инвентаризация не проводилась</span>
              </div>
            )}
          </div>
        </div>

        {/* Photos */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 border border-gray-200 dark:border-gray-700">
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-3 flex items-center gap-2">
            <Camera className="w-5 h-5" />
            Фотографии ({asset.asset_photos?.length || 0})
          </h2>
          
          {asset.asset_photos && asset.asset_photos.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 mb-3">
              {asset.asset_photos.map((photo) => (
                <div key={photo.id} className="relative group">
                  <img
                    src={photo.photo_url}
                    alt={photo.description || 'Фото актива'}
                    className="w-full h-32 object-cover rounded-lg"
                  />
                  <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-40 transition rounded-lg flex flex-col items-center justify-center gap-1">
                    <span className="text-white text-xs opacity-0 group-hover:opacity-100 text-center px-1">
                      {photo.description && <span className="block truncate">{photo.description}</span>}
                      <span className="block">{new Date(photo.uploaded_at).toLocaleDateString('ru-RU')}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-4 mb-3">
              <p className="text-sm text-gray-400 dark:text-gray-500">Нет фотографий</p>
            </div>
          )}
        </div>

        {/* Upload New Photo */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 border border-gray-200 dark:border-gray-700">
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-3 flex items-center gap-2">
            <Camera className="w-5 h-5" />
            Добавить фото
          </h2>
          
          {newPhoto ? (
            <div className="space-y-3">
              <img
                src={newPhoto}
                alt="Предпросмотр"
                className="w-full h-48 object-cover rounded-lg"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => setNewPhoto(null)}
                  className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm hover:bg-gray-50 dark:hover:bg-gray-700 transition text-gray-700 dark:text-gray-300"
                >
                  Отмена
                </button>
                <button
                  onClick={handleUploadPhoto}
                  disabled={uploadingPhoto}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition disabled:opacity-50"
                >
                  {uploadingPhoto ? (
                    <span className="flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Загрузка...
                    </span>
                  ) : (
                    'Загрузить'
                  )}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full px-4 py-3 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg text-sm hover:border-blue-500 dark:hover:border-blue-400 transition text-gray-600 dark:text-gray-400"
            >
              <Camera className="w-6 h-6 mx-auto mb-2" />
              <span>Сделать фото или выбрать файл</span>
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoUpload}
            className="hidden"
          />
        </div>

        {/* Confirm Actions */}
        {isInInventory && !isConfirmed && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 border border-gray-200 dark:border-gray-700">
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-3">
              Подтвердить наличие
            </h2>
            
            <div className="space-y-3">
              {/* Кнопка изменения */}
              <button
                onClick={openChangeModal}
                disabled={confirming !== null}
                className="w-full px-4 py-3 bg-blue-600 dark:bg-blue-700 text-white rounded-lg hover:bg-blue-700 dark:hover:bg-blue-600 transition disabled:opacity-50 font-medium flex items-center justify-center gap-2"
              >
                <Wrench className="w-5 h-5" />
                Изменить помещение и ответственного
              </button>
              
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => handleConfirm(true)}
                  disabled={confirming !== null}
                  className="px-4 py-3 bg-green-600 dark:bg-green-700 text-white rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition disabled:opacity-50 font-medium flex items-center justify-center gap-2"
                >
                  {confirming === 'found' ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                  Найден
                </button>
                
                <button
                  onClick={() => handleConfirm(false)}
                  disabled={confirming !== null}
                  className="px-4 py-3 bg-red-600 dark:bg-red-700 text-white rounded-lg hover:bg-red-700 dark:hover:bg-red-600 transition disabled:opacity-50 font-medium flex items-center justify-center gap-2"
                >
                  {confirming === 'missing' ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <XCircle className="w-5 h-5" />
                  )}
                  Отсутствует
                </button>
              </div>
              
              {/* Skip button */}
              <button
                onClick={handleSkip}
                disabled={confirming !== null}
                className="w-full px-4 py-2 border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition disabled:opacity-50 font-medium flex items-center justify-center gap-2"
              >
                {confirming === 'skip' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <ArrowRight className="w-5 h-5" />
                )}
                Пропустить
              </button>
            </div>
          </div>
        )}

        {/* Change Modal */}
        {showChangeModal && (
          <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50" onClick={() => setShowChangeModal(false)}>
            <div
              className="bg-white dark:bg-gray-800 rounded-t-xl sm:rounded-xl shadow-xl w-full sm:max-w-md max-h-[85vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4">
                <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-1 flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-blue-600" />
                  Изменить данные
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                  {asset?.inventory_number} — {asset?.name}
                </p>

                {/* Текущие данные */}
                <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500 dark:text-gray-400">Помещение:</span>
                    <span className="text-gray-800 dark:text-gray-200">{asset?.location_address || '—'}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500 dark:text-gray-400">Ответственный:</span>
                    <span className="text-gray-800 dark:text-gray-200">{asset?.responsible_person || '—'}</span>
                  </div>
                </div>

                {/* Новое помещение */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Новое помещение
                    </label>
                    {loadingChangeOptions ? (
                      <p className="text-xs text-gray-400">Загрузка...</p>
                    ) : (
                      <select
                        value={changeRoomId || ''}
                        onChange={(e) => setChangeRoomId(Number(e.target.value) || null)}
                        className="w-full px-3 py-2.5 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">— Без изменений —</option>
                        {changeOptions.rooms.map((room) => (
                          <option key={room.id} value={room.id}>
                            {room.name}
                            {room.building ? ` (${room.building})` : ''}
                            {room.floor ? `, этаж ${room.floor}` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Новый ответственный */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Новый ответственный
                    </label>
                    {loadingChangeOptions ? (
                      <p className="text-xs text-gray-400">Загрузка...</p>
                    ) : (
                      <select
                        value={changeResponsible}
                        onChange={(e) => setChangeResponsible(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">— Без изменений —</option>
                        {changeOptions.employees.map((emp) => (
                          <option key={emp.id} value={emp.full_name}>
                            {emp.full_name}{emp.position ? ` (${emp.position})` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Предупреждение */}
                  {(changeRoomId || changeResponsible.trim()) && (
                    <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                      <p className="text-xs text-blue-700 dark:text-blue-300">
                        ⚠️ При подтверждении будут изменены:
                      </p>
                      <ul className="text-xs text-blue-600 dark:text-blue-400 mt-1 space-y-0.5 list-disc list-inside">
                        {changeRoomId && <li>Помещение изменено</li>}
                        {changeResponsible.trim() && <li>Ответственный изменён</li>}
                      </ul>
                    </div>
                  )}

                  {/* Кнопки подтверждения */}
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => handleConfirmWithChange(true)}
                      disabled={confirming !== null}
                      className="flex-1 px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50 font-medium flex items-center justify-center gap-2 text-sm"
                    >
                      {confirming === 'found' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      Найден
                    </button>
                    <button
                      onClick={() => handleConfirmWithChange(false)}
                      disabled={confirming !== null}
                      className="flex-1 px-4 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50 font-medium flex items-center justify-center gap-2 text-sm"
                    >
                      {confirming === 'missing' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <XCircle className="w-4 h-4" />
                      )}
                      Нет
                    </button>
                  </div>
                </div>

                <button
                  onClick={() => setShowChangeModal(false)}
                  className="w-full mt-4 px-4 py-2 text-sm border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-400 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                >
                  Отмена
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Already Confirmed */}
        {isConfirmed && (
          <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-4 border border-green-200 dark:border-green-800">
            <div className="flex items-center gap-2 text-green-700 dark:text-green-300">
              <CheckCircle2 className="w-6 h-6" />
              <div>
                <h3 className="font-semibold">Актив проверен</h3>
                <p className="text-sm">
                  {asset.last_inventory_date && (
                    <span>
                      Проверен: {new Date(asset.last_inventory_date).toLocaleDateString('ru-RU')}
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default InventoryAssetMobile;
