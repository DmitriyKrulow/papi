// frontend/src/pages/Assets.tsx
import { useState, useEffect, useCallback, useMemo, useRef, useLayoutEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AssetStatusMap } from '../types';
import { AssetTypeNames } from '../types';
import type { Asset, AssetTypeConfig } from '../types';
import { formatMoney } from '../utils/helpers';
import toast from 'react-hot-toast';
import { UserRole } from '../domain/roles';
import { useConfirm } from '../hooks/useConfirm';
import AssetModal from '../components/assets/AssetModal';
import AddAssetForm from '../components/assets/AddAssetForm';
import EditAssetForm from '../components/assets/EditAssetForm';
import AssetDetailsModal from '../components/assets/AssetDetailsModal';
import ImportAssetsModal from '../components/assets/ImportAssetsModal';
import AssetTypeSearchSelect from '../components/assets/AssetTypeSearchSelect';
import {
  Package, Search, Eye, Plus, Upload, Edit, Trash2, Download,
  Filter, ChevronDown, ChevronUp, X,
  ArrowUpDown, ArrowUp, ArrowDown,
  MoreHorizontal, RefreshCw, ClipboardCheck, CheckCircle2, XCircle, Clock, Loader2
} from 'lucide-react';

interface PaginatedResponse {
  items: Asset[];
  total: number;
  skip: number;
  limit: number;
}

type SortDirection = 'asc' | 'desc' | null;
type SortColumn = 'inventory_number' | 'name' | 'status' | 'current_value' | 'department_name' | 'responsible_person' | 'location_address' | 'employee_name' | 'asset_type';

interface SortConfig {
  column: SortColumn | null;
  direction: SortDirection;
}

const PAGE_SIZES = [10, 25, 50, 100];
const DEFAULT_PAGE_SIZE = 25;

const Assets: React.FC = () => {
  const navigate = useNavigate();
  const { confirm, confirmModal } = useConfirm();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [totalAssets, setTotalAssets] = useState(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterAssetType, setFilterAssetType] = useState('');
  const [filterExpired, setFilterExpired] = useState(false);
  const [filterDepartment, setFilterDepartment] = useState('');
  const [filterLocation, setFilterLocation] = useState('');
  // Точный фильтр по помещению: id помещения из справочника.
  // Нужен, когда помещения с одинаковым названием есть на разных этажах.
  const [filterRoomId, setFilterRoomId] = useState<number | null>(null);
  const [filterEmployee, setFilterEmployee] = useState('');
  const [filterResponsible, setFilterResponsible] = useState('');
  const [responsiblePersons, setResponsiblePersons] = useState<Array<{id: number; full_name: string; username: string; role: string}>>([]);
  const [storageAddresses, setStorageAddresses] = useState<Array<{id: number; name: string; code?: string; level?: string; full_address?: string}>>([]);
  // Фильтры по пустым полям
  const [emptyDepartment, setEmptyDepartment] = useState(false);
  const [emptyLocation, setEmptyLocation] = useState(false);
  const [emptyResponsible, setEmptyResponsible] = useState(false);
  const [emptySerialNumber, setEmptySerialNumber] = useState(false);
  const [emptyModel, setEmptyModel] = useState(false);
  const [emptyPurchaseDate, setEmptyPurchaseDate] = useState(false);
  const [emptyWarrantyExpiry, setEmptyWarrantyExpiry] = useState(false);
  const [currentAsset, setCurrentAsset] = useState<Asset | null>(null);
  const [assetTypeConfigs, setAssetTypeConfigs] = useState<AssetTypeConfig[]>([]);
  const [departments, setDepartments] = useState<Array<{id: number; name: string; code: string; location: string; full_name: string}>>([]);
  const [employees, setEmployees] = useState<Array<{id: number; full_name: string; position: string; department_name: string; department_code: string}>>([]);
  const [rooms, setRooms] = useState<Array<{id: number; name: string; floor?: string; building?: string; department_id: number; department_name: string; full_name: string}>>([]);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [sortConfig, setSortConfig] = useState<SortConfig>({ column: null, direction: null });
  const [roomSearch, setRoomSearch] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [roomDropdownOpen, setRoomDropdownOpen] = useState(false);
  const [employeeDropdownOpen, setEmployeeDropdownOpen] = useState(false);
  const [responsibleDropdownOpen, setResponsibleDropdownOpen] = useState(false);
  const [departmentSearch, setDepartmentSearch] = useState('');
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);
  const [activeInventory, setActiveInventory] = useState<any>(null);
  const [, setSearchParams] = useSearchParams();

  // Состояние для раскрытия строк и отображения единиц актива
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  const [unitsData, setUnitsData] = useState<Record<number, any[]>>({});
  const [loadingUnits, setLoadingUnits] = useState<Record<number, boolean>>({});
  
  // Состояние для назначения сотрудника на единицу
  const [assignUnitModal, setAssignUnitModal] = useState<{
    isOpen: boolean;
    unitId: number | null;
    unitIdentifier: string;
  }>({ isOpen: false, unitId: null, unitIdentifier: '' });
  const [assignEmployeeId, setAssignEmployeeId] = useState<number | null>(null);
  const [assignLoading, setAssignLoading] = useState(false);
  
  // Состояние для модального окна разделения актива
  const [splitModal, setSplitModal] = useState<{
    isOpen: boolean;
    assetId: number | null;
    assetName: string;
    inventoryNumber: string;
    quantity: number;
  }>({ isOpen: false, assetId: null, assetName: '', inventoryNumber: '', quantity: 1 });
  const [splitRoomId, setSplitRoomId] = useState<number | null>(null);
  const [splitEmployeeId, setSplitEmployeeId] = useState<number | null>(null);
  const [splitLoading, setSplitLoading] = useState(false);
  const [splitRooms, setSplitRooms] = useState<any[]>([]);
  const [splitEmployees, setSplitEmployees] = useState<any[]>([]);

  // Токен для split-операций
  const effectiveToken = useMemo(() => localStorage.getItem('token') || '', []);

  // Загрузка помещений и сотрудников для модального окна разделения
  const loadSplitData = useCallback(async () => {
    if (!effectiveToken) {
      console.warn('No token available for loadSplitData');
      return;
    }
    try {
      const [roomsRes, empsRes] = await Promise.all([
        fetch('/api/admin/placement-assignments/rooms', {
          headers: { 'Authorization': `Bearer ${effectiveToken}` },
        }),
        fetch('/api/admin/placement-assignments/employees', {
          headers: { 'Authorization': `Bearer ${effectiveToken}` },
        }),
      ]);
      
      if (roomsRes.ok) {
        const roomsData = await roomsRes.json();
        console.log('Rooms loaded:', roomsData);
        setSplitRooms(Array.isArray(roomsData) ? roomsData : []);
      } else {
        console.error('Failed to load rooms:', roomsRes.status, roomsRes.statusText);
        setSplitRooms([]);
      }
      
      if (empsRes.ok) {
        const empsData = await empsRes.json();
        console.log('Employees loaded:', empsData);
        setSplitEmployees(Array.isArray(empsData) ? empsData : []);
      } else {
        console.error('Failed to load employees:', empsRes.status, empsRes.statusText);
        setSplitEmployees([]);
      }
    } catch (e) {
      console.error('Failed to load split data:', e);
      setSplitRooms([]);
      setSplitEmployees([]);
    }
  }, [effectiveToken]);

  // Debounce для поиска внутри dropdown-ов (чтобы input не терял фокус)
  const [debouncedRoomSearch, setDebouncedRoomSearch] = useState('');
  const [debouncedDeptSearch, setDebouncedDeptSearch] = useState('');
  const [debouncedEmployeeSearch, setDebouncedEmployeeSearch] = useState('');
  const [debouncedResponsibleSearch, setDebouncedResponsibleSearch] = useState('');
  const roomSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deptSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const employeeSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce для поиска — API вызывается только через 300мс после последнего ввода
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [responsibleSearch, setResponsibleSearch] = useState('');
  const responsibleSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Возвращаем фокус в основной поиск только если он реально был в этой строке.
  // Иначе он перехватывает ввод у полей поиска внутри фильтров.
  const searchFocusedRef = useRef(false);

  const handleSearchChange = useCallback((value: string) => {
    setSearchTerm(value);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setDebouncedSearchTerm(value);
      setCurrentPage(1);
    }, 300);
  }, []);

  // Сохраняем фокус при ререндере (используем useLayoutEffect для синхронности)
  useLayoutEffect(() => {
    if (!searchFocusedRef.current || !searchInputRef.current) return;
    if (document.activeElement === searchInputRef.current) return;
    requestAnimationFrame(() => {
      if (
        searchFocusedRef.current &&
        searchInputRef.current &&
        document.activeElement !== searchInputRef.current
      ) {
        searchInputRef.current?.focus();
      }
    });
  });

  // При открытии страницы курсор ставим в строку поиска (удобно для сканера)
  useEffect(() => {
    searchInputRef.current?.focus();
    searchFocusedRef.current = true;
  }, []);

  // Гидратация фильтров и пагинации из URL при открытии страницы
  // (позволяет делиться ссылками и сохранять состояние при перезагрузке,
  //  а также принимать фильтры из вкладки «Положенность»)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const flag = (k: string) => p.get(k) === 'true';
    const search = p.get('search');
    if (search) { setSearchTerm(search); setDebouncedSearchTerm(search); }
    if (p.get('status')) setFilterStatus(p.get('status')!);
    if (p.get('asset_type')) setFilterAssetType(p.get('asset_type')!);
    if (flag('expired')) setFilterExpired(true);
    if (p.get('department')) setFilterDepartment(p.get('department')!);
    if (p.get('location')) setFilterLocation(p.get('location')!);
    const roomId = parseInt(p.get('room_id') || '', 10);
    if (!Number.isNaN(roomId)) setFilterRoomId(roomId);
    if (p.get('employee')) setFilterEmployee(p.get('employee')!);
    if (p.get('responsible')) setFilterResponsible(p.get('responsible')!);
    if (flag('empty_department')) setEmptyDepartment(true);
    if (flag('empty_location')) setEmptyLocation(true);
    if (flag('empty_responsible')) setEmptyResponsible(true);
    if (flag('empty_serial_number')) setEmptySerialNumber(true);
    if (flag('empty_model')) setEmptyModel(true);
    if (flag('empty_purchase_date')) setEmptyPurchaseDate(true);
    if (flag('empty_warranty_expiry')) setEmptyWarrantyExpiry(true);
    const page = parseInt(p.get('page') || '1', 10);
    if (!Number.isNaN(page) && page > 1) setCurrentPage(page);
    const size = parseInt(p.get('page_size') || '', 10);
    if (PAGE_SIZES.includes(size)) setPageSize(size);
    const sortBy = p.get('sort_by');
    const sortDir = p.get('sort_dir');
    if (sortBy && (sortDir === 'asc' || sortDir === 'desc')) {
      setSortConfig({ column: sortBy as SortColumn, direction: sortDir });
    }
    if (p.toString()) setFiltersExpanded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Синхронизация фильтров и пагинации в URL (replace — без засорения истории)
  const urlSyncInitRef = useRef(false);
  useEffect(() => {
    if (!urlSyncInitRef.current) { urlSyncInitRef.current = true; return; }
    const params = new URLSearchParams();
    if (debouncedSearchTerm) params.set('search', debouncedSearchTerm);
    if (filterStatus) params.set('status', filterStatus);
    if (filterAssetType) params.set('asset_type', filterAssetType);
    if (filterExpired) params.set('expired', 'true');
    if (filterDepartment) params.set('department', filterDepartment);
    if (filterLocation) params.set('location', filterLocation);
    if (filterRoomId) params.set('room_id', String(filterRoomId));
    if (filterEmployee) params.set('employee', filterEmployee);
    if (filterResponsible) params.set('responsible', filterResponsible);
    if (emptyDepartment) params.set('empty_department', 'true');
    if (emptyLocation) params.set('empty_location', 'true');
    if (emptyResponsible) params.set('empty_responsible', 'true');
    if (emptySerialNumber) params.set('empty_serial_number', 'true');
    if (emptyModel) params.set('empty_model', 'true');
    if (emptyPurchaseDate) params.set('empty_purchase_date', 'true');
    if (emptyWarrantyExpiry) params.set('empty_warranty_expiry', 'true');
    if (currentPage > 1) params.set('page', String(currentPage));
    if (pageSize !== DEFAULT_PAGE_SIZE) params.set('page_size', String(pageSize));
    if (sortConfig.column && sortConfig.direction) {
      params.set('sort_by', sortConfig.column);
      params.set('sort_dir', sortConfig.direction);
    }
    setSearchParams(params, { replace: true });
  }, [debouncedSearchTerm, filterStatus, filterAssetType, filterExpired, filterDepartment, filterLocation, filterRoomId, filterEmployee, filterResponsible, emptyDepartment, emptyLocation, emptyResponsible, emptySerialNumber, emptyModel, emptyPurchaseDate, emptyWarrantyExpiry, currentPage, pageSize, sortConfig, setSearchParams]);


  // Debounce для поиска по комнатам внутри dropdown
  useEffect(() => {
    if (roomSearchTimerRef.current) clearTimeout(roomSearchTimerRef.current);
    roomSearchTimerRef.current = setTimeout(() => {
      setDebouncedRoomSearch(roomSearch);
    }, 200);
    return () => { if (roomSearchTimerRef.current) clearTimeout(roomSearchTimerRef.current); };
  }, [roomSearch]);

  // Debounce для поиска по отделам внутри dropdown
  useEffect(() => {
    if (deptSearchTimerRef.current) clearTimeout(deptSearchTimerRef.current);
    deptSearchTimerRef.current = setTimeout(() => {
      setDebouncedDeptSearch(departmentSearch);
    }, 200);
    return () => { if (deptSearchTimerRef.current) clearTimeout(deptSearchTimerRef.current); };
  }, [departmentSearch]);

  // Debounce для поиска по сотрудникам внутри dropdown
  useEffect(() => {
    if (employeeSearchTimerRef.current) clearTimeout(employeeSearchTimerRef.current);
    employeeSearchTimerRef.current = setTimeout(() => {
      setDebouncedEmployeeSearch(employeeSearch);
    }, 200);
    return () => { if (employeeSearchTimerRef.current) clearTimeout(employeeSearchTimerRef.current); };
  }, [employeeSearch]);

  // Debounce для поиска по ответственным внутри dropdown
  useEffect(() => {
    if (responsibleSearchTimerRef.current) clearTimeout(responsibleSearchTimerRef.current);
    responsibleSearchTimerRef.current = setTimeout(() => {
      setDebouncedResponsibleSearch(responsibleSearch);
    }, 200);
    return () => { if (responsibleSearchTimerRef.current) clearTimeout(responsibleSearchTimerRef.current); };
  }, [responsibleSearch]);

  // Очистка таймеров при размонтировании
  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      if (roomSearchTimerRef.current) clearTimeout(roomSearchTimerRef.current);
      if (deptSearchTimerRef.current) clearTimeout(deptSearchTimerRef.current);
      if (employeeSearchTimerRef.current) clearTimeout(employeeSearchTimerRef.current);
      if (responsibleSearchTimerRef.current) clearTimeout(responsibleSearchTimerRef.current);
    };
  }, []);

  // Загрузка активной инвентаризации
  useEffect(() => {
    const fetchActiveInventory = async () => {
      try {
        const token = await getToken();
        const res = await fetch('/api/inventory-checks/active', {
          headers: { 'Authorization': token ? `Bearer ${token}` : '' },
        });
        if (res.ok) {
          const data = await res.json();
          setActiveInventory(data);
        }
      } catch {
        // ignore
      }
    };
    fetchActiveInventory();
  }, []);

  const getAssetTypeLabel = (assetType: string | undefined): { icon: string; name: string } => {
    if (!assetType) return { icon: '📦', name: '—' };
    const config = AssetTypeNames[assetType];
    return config ? { icon: config.icon, name: config.label } : { icon: '📦', name: assetType };
  };

  const getSortedAndFilteredAssets = useMemo(() => {
    // Фильтрация и сортировка теперь выполняются на сервере
    return assets;
  }, [assets]);

  const activeFilterCount = [filterStatus, filterAssetType, filterDepartment, filterLocation, filterRoomId, filterEmployee, filterResponsible, filterExpired].filter(Boolean).length;

  const getToken = async () => localStorage.getItem('token') || '';
  
  const getUserRole = () => {
    const token = localStorage.getItem('token');
    if (!token) return '';
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      return payload.role || '';
    } catch {
      return '';
    }
  };
const isAdmin = getUserRole() === UserRole.ADMIN;
const isResponsible = getUserRole() === 'responsible';
const canManageAssets = isAdmin || isResponsible;
  const [showHidden, setShowHidden] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchData = useCallback(async () => {
    const token = await getToken();
    const headers: Record<string, string> = {
      'Authorization': token ? `Bearer ${token}` : '',
    };

    // Загрузка справочников — при сбое показываем toast, но не блокируем страницу
    fetch('/api/asset-types/', { headers })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(setAssetTypeConfigs)
      .catch(e => { console.error('Failed to load asset types:', e); toast.error('Не удалось загрузить типы активов'); });
    fetch('/api/admin/placement-assignments/departments', { headers })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(setDepartments)
      .catch(e => { console.error('Failed to load departments:', e); toast.error('Не удалось загрузить подразделения'); });
    fetch('/api/admin/placement-assignments/employees', { headers })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(setEmployees)
      .catch(e => { console.error('Failed to load employees:', e); toast.error('Не удалось загрузить сотрудников'); });
    fetch('/api/admin/placement-assignments/rooms', { headers })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((data: any[]) => setRooms(
        data.map((room: any) => ({
          id: room.id,
          name: room.name,
          floor: room.floor,
          building: room.building,
          department_id: room.department_id,
          department_name: room.department_name || '',
          full_name: room.department_name ? `${room.department_name} - ${room.name}` : room.name,
        }))
      ))
      .catch(e => { console.error('Failed to load rooms:', e); toast.error('Не удалось загрузить помещения'); });
    fetch('/api/admin/placement-assignments/responsible-persons', { headers })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((data: any[]) => setResponsiblePersons(data))
      .catch(e => { console.error('Failed to load responsible persons:', e); });
    fetch('/api/storage-addresses', { headers })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((data: any) => {
        if (Array.isArray(data)) {
          setStorageAddresses(data.map((sa: any) => ({
            id: sa.id,
            name: sa.name,
            code: sa.code,
            level: sa.level,
            full_address: sa.full_address || sa.name,
          })));
        }
      })
      .catch(e => { console.error('Failed to load storage addresses:', e); toast.error('Не удалось загрузить адреса хранения'); });
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Управление раскрытием строк для отображения единиц актива
  const toggleRow = useCallback(async (assetId: number) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(assetId)) {
      newExpanded.delete(assetId);
      setExpandedRows(newExpanded);
    } else {
      newExpanded.add(assetId);
      setExpandedRows(newExpanded);
      
      // Загружаем единицы актива если ещё не загружены
      if (!unitsData[assetId] && !loadingUnits[assetId]) {
        setLoadingUnits(prev => ({ ...prev, [assetId]: true }));
        try {
          const token = await getToken();
          const response = await fetch(`/api/asset-units/?asset_id=${assetId}`, {
            headers: { 'Authorization': token ? `Bearer ${token}` : '' },
          });
          if (response.ok) {
            const data = await response.json();
            const units = data.units || [];
            
            // Если единиц нет и quantity > 1, создаём автоматически
            if (units.length === 0) {
              const asset = getSortedAndFilteredAssets.find(a => a.id === assetId);
              if (asset && asset.quantity && asset.quantity > 1) {
                console.log(`Создаю ${asset.quantity} единиц для актива ${asset.inventory_number}`);
                
                // Создаём единицы по одной
                for (let i = 1; i <= asset.quantity; i++) {
                  const uniqueId = `${asset.inventory_number}-${i}`;
                  try {
                    await fetch(`/api/asset-units/?asset_id=${assetId}&unit_number=${i}&unique_identifier=${encodeURIComponent(uniqueId)}`, {
                      method: 'POST',
                      headers: { 
                        'Authorization': token ? `Bearer ${token}` : '',
                        'Content-Type': 'application/json',
                      },
                    });
                  } catch (err) {
                    console.error(`Failed to create unit ${i}:`, err);
                  }
                }
                
                // Перезагружаем единицы
                const refreshResponse = await fetch(`/api/asset-units/?asset_id=${assetId}`, {
                  headers: { 'Authorization': token ? `Bearer ${token}` : '' },
                });
                if (refreshResponse.ok) {
                  const refreshData = await refreshResponse.json();
                  setUnitsData(prev => ({ ...prev, [assetId]: refreshData.units || [] }));
                }
              } else {
                setUnitsData(prev => ({ ...prev, [assetId]: units }));
              }
            } else {
              setUnitsData(prev => ({ ...prev, [assetId]: units }));
            }
          }
        } catch (err) {
          console.error('Failed to load asset units:', err);
        } finally {
          setLoadingUnits(prev => ({ ...prev, [assetId]: false }));
        }
      }
    }
  }, [expandedRows, unitsData, loadingUnits, getToken, getSortedAndFilteredAssets]);

  // Разделение актива на отдельные объекты
  const splitAsset = async (assetId: number) => {
    if (!effectiveToken) return;
    
    setSplitLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('asset_id', assetId.toString());
      if (splitRoomId) params.set('room_id', splitRoomId.toString());
      if (splitEmployeeId) params.set('employee_id', splitEmployeeId.toString());
      
      const res = await fetch(`/api/assets/split/?${params}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${effectiveToken}` },
      });
      
      if (res.ok) {
        const data = await res.json();
        toast.success(`Актив разделён на ${data.new_assets.length} объектов`);
        setSplitModal({ isOpen: false, assetId: null, assetName: '', inventoryNumber: '', quantity: 1 });
        setSplitRoomId(null);
        setSplitEmployeeId(null);
        // Перезагружаем список активов
        await loadAssets();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.detail || 'Ошибка разделения актива');
      }
    } catch (e: any) {
      console.error('Split error:', e);
      toast.error(e.message || 'Ошибка соединения');
    } finally {
      setSplitLoading(false);
    }
  };

  const openSplitModal = async (assetId: number) => {
    const asset = getSortedAndFilteredAssets.find(a => a.id === assetId);
    if (asset) {
      setSplitModal({
        isOpen: true,
        assetId: asset.id,
        assetName: asset.name || '',
        inventoryNumber: asset.inventory_number || '',
        quantity: asset.quantity || 1,
      });
      // Загружаем помещения и сотрудников
      await loadSplitData();
    }
  };

  const handleExport = async () => {
    try {
      const token = await getToken();
      const params = new URLSearchParams();
      if (debouncedSearchTerm) params.set('search', debouncedSearchTerm);
      if (filterStatus) params.set('status', filterStatus);
      if (filterAssetType) params.set('asset_type', filterAssetType);
      if (filterExpired) params.set('expired', 'true');
      if (filterDepartment) params.set('department', filterDepartment);
      if (filterRoomId) params.set('room_id', String(filterRoomId));
      if (filterLocation) params.set('location', filterLocation);
      if (filterEmployee) params.set('employee', filterEmployee);
      if (filterResponsible) params.set('responsible', filterResponsible);
      params.set('include_hidden', showHidden ? 'true' : 'false');
      if (emptyDepartment) params.set('empty_department', 'true');
      if (emptyLocation) params.set('empty_location', 'true');
      if (emptyResponsible) params.set('empty_responsible', 'true');
      if (emptySerialNumber) params.set('empty_serial_number', 'true');
      if (emptyModel) params.set('empty_model', 'true');
      if (emptyPurchaseDate) params.set('empty_purchase_date', 'true');
      if (emptyWarrantyExpiry) params.set('empty_warranty_expiry', 'true');
      if (sortConfig.column && sortConfig.direction) {
        params.set('sort_by', sortConfig.column);
        params.set('sort_dir', sortConfig.direction);
      }

      const response = await fetch(`/api/export/assets?${params}`, {
        headers: { 'Authorization': token ? `Bearer ${token}` : '' },
      });
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `assets_export_${new Date().toISOString().split('T')[0]}.xlsx`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        toast.success('Экспорт завершен');
      } else {
        toast.error('Ошибка экспорта');
      }
    } catch {
      toast.error('Ошибка соединения с сервером');
    }
  };

  const handleAddAsset = async (asset: Omit<Asset, 'id' | 'created_at' | 'updated_at'>) => {
    try {
      const token = await getToken();
      const response = await fetch('/api/assets/', {
        method: 'POST',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(asset),
      });
      
      if (response.ok) {
        const newAsset = await response.json();
        setAssets((prev) => [...prev, newAsset]);
        toast.success('Актив добавлен');
        setIsAddModalOpen(false);
      } else {
        const errorData = await response.json();
        toast.error(errorData.detail || 'Ошибка добавления актива');
      }
    } catch (err: any) {
      toast.error('Ошибка добавления актива');
    }
  };

  const handleEditAsset = async (asset: Asset) => {
    try {
      const token = await getToken();
      const response = await fetch(`/api/assets/${asset.id}`, {
        method: 'PUT',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(asset),
      });
      
      if (response.ok) {
        const updatedAsset = await response.json();
        setAssets((prev) =>
          prev.map((a) => (a.id === asset.id ? updatedAsset : a))
        );
        toast.success('Актив обновлен');
        setIsEditModalOpen(false);
        setCurrentAsset(null);
      } else {
        const errorData = await response.json();
        toast.error(errorData.detail || 'Ошибка обновления актива');
      }
    } catch (err: any) {
      toast.error('Ошибка обновления актива');
    }
  };

const handleDeleteAsset = async (id: number) => {
    if (!(await confirm({
      title: 'Списать актив?',
      message: 'Вы уверены, что хотите списать этот актив? Он будет скрыт из общего списка.',
      confirmText: 'Списать',
      confirmVariant: 'danger',
    }))) return;
    try {
      const token = await getToken();
      const response = await fetch(`/api/assets/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
        },
      });
      
      if (response.ok) {
        setAssets((prev) => prev.filter((a) => a.id !== id));
        setTotalAssets((prev) => Math.max(0, prev - 1));
        toast.success('Актив списан');
      } else {
        const errorData = await response.json();
        toast.error(errorData.detail || 'Ошибка удаления актива');
      }
    } catch (err: any) {
      toast.error('Ошибка удаления актива');
    }
  };

  const handleRestoreAsset = async (id: number) => {
    try {
      const token = await getToken();
      const response = await fetch(`/api/assets/${id}/restore`, {
        method: 'PUT',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
        },
      });
      
      if (response.ok) {
        const updatedAsset = await response.json();
        setAssets((prev) => prev.map((a) => (a.id === id ? updatedAsset : a)));
        toast.success('Актив восстановлен');
        setIsDetailsModalOpen(false);
        setCurrentAsset(null);
      } else {
        const errorData = await response.json();
        toast.error(errorData.detail || 'Ошибка восстановления');
      }
    } catch (err: any) {
      toast.error('Ошибка соединения с сервером');
    }
  };

  const handleHardDeleteAsset = async (id: number) => {
    if (!(await confirm({
      title: 'Удалить актив навсегда?',
      message: 'ВНИМАНИЕ! Актив будет удалён НАВСЕГДА вместе со всеми связанными заявками на ремонт. Это действие необратимо. Продолжить?',
      confirmText: 'Удалить',
      confirmVariant: 'danger',
    }))) return;
    try {
      const token = await getToken();
      const response = await fetch(`/api/assets/${id}/hard`, {
        method: 'DELETE',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
        },
      });
      
      if (response.ok) {
        setAssets((prev) => prev.filter((a) => a.id !== id));
        setTotalAssets((prev) => Math.max(0, prev - 1));
        toast.success('Актив удален навсегда');
        setIsDetailsModalOpen(false);
        setCurrentAsset(null);
      } else {
        const errorData = await response.json();
        toast.error(errorData.detail || 'Ошибка удаления');
      }
    } catch (err: any) {
      toast.error('Ошибка соединения с сервером');
    }
  };

  const handleViewDetails = (asset: Asset) => {
    setCurrentAsset(asset);
    setIsDetailsModalOpen(true);
  };

const handleEditClick = (asset: Asset) => {
    setCurrentAsset(asset);
    setIsDetailsModalOpen(false);
    setIsEditModalOpen(true);
  };

  const getStatusBadge = (status: string) => {
    const statusInfo = AssetStatusMap[status as keyof typeof AssetStatusMap];
    const colors: Record<string, string> = {
      green: 'bg-green-100 text-green-700',
      yellow: 'bg-yellow-100 text-yellow-700',
      blue: 'bg-blue-100 text-blue-700',
      gray: 'bg-gray-100 text-gray-700',
      red: 'bg-red-100 text-red-700',
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${colors[statusInfo?.color || 'gray']}`}>
        {statusInfo?.label || status}
      </span>
    );
  };

  const loadAssets = useCallback(async () => {
    try {
      setLoading(true);
      const skip = (currentPage - 1) * pageSize;
      const params = new URLSearchParams({
        skip: String(skip),
        limit: String(pageSize),
      });
      if (debouncedSearchTerm) params.set('search', debouncedSearchTerm);
      if (filterStatus) params.set('status', filterStatus);
      if (filterAssetType) params.set('asset_type', filterAssetType);
      if (filterExpired) params.set('expired', 'true');
      if (filterDepartment) params.set('department', filterDepartment);
      if (filterEmployee) params.set('employee', filterEmployee);
      if (filterResponsible) params.set('responsible', filterResponsible);
      if (filterRoomId) params.set('room_id', String(filterRoomId));
      if (filterLocation) params.set('location', filterLocation);
      if (showHidden) params.set('include_hidden', 'true');
      if (emptyDepartment) params.set('empty_department', 'true');
      if (emptyLocation) params.set('empty_location', 'true');
      if (emptyResponsible) params.set('empty_responsible', 'true');
      if (emptySerialNumber) params.set('empty_serial_number', 'true');
      if (emptyModel) params.set('empty_model', 'true');
      if (emptyPurchaseDate) params.set('empty_purchase_date', 'true');
      if (emptyWarrantyExpiry) params.set('empty_warranty_expiry', 'true');
      // Передаём сортировку на сервер
      if (sortConfig.column && sortConfig.direction) {
        params.set('sort_by', sortConfig.column);
        params.set('sort_dir', sortConfig.direction);
      }

      const token = await getToken();
      const response = await fetch(`/api/assets/?${params}`, {
        headers: { 
          'Authorization': token ? `Bearer ${token}` : '',
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache',
        },
      });

      if (response.ok) {
        const data: PaginatedResponse = await response.json();
        setAssets(data.items || []);
        setTotalAssets(data.total);
        setError(null);
      } else {
        setError('Ошибка загрузки активов');
        toast.error('Ошибка загрузки активов');
      }
    } catch (err: any) {
      setError('Ошибка загрузки активов: ' + (err.message || 'Неизвестная ошибка'));
      toast.error('Ошибка загрузки активов');
    } finally {
      setLoading(false);
    }
  }, [currentPage, pageSize, debouncedSearchTerm, filterStatus, filterAssetType, filterExpired, filterDepartment, filterLocation, filterRoomId, filterEmployee, filterResponsible, showHidden, sortConfig, emptyDepartment, emptyLocation, emptyResponsible, emptySerialNumber, emptyModel, emptyPurchaseDate, emptyWarrantyExpiry]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  // Перезагружаем данные при возвращении на страницу
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setRefreshKey(k => k + 1);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const handleSort = (column: SortColumn) => {
    setSortConfig(prev => ({
      column,
      direction: prev.column === column
        ? prev.direction === 'asc' ? 'desc' : prev.direction === 'desc' ? null : 'asc'
        : 'asc',
    }));
  };

  const SortIcon = ({ column }: { column: SortColumn }) => {
    if (sortConfig.column !== column) return <ArrowUpDown className="w-3 h-3 ml-1 opacity-40" />;
    if (sortConfig.direction === 'asc') return <ArrowUp className="w-3 h-3 ml-1" />;
    if (sortConfig.direction === 'desc') return <ArrowDown className="w-3 h-3 ml-1" />;
    return <ArrowUpDown className="w-3 h-3 ml-1 opacity-40" />;
  };

  if (loading && assets.length === 0) {
    return (
      <div className="flex justify-center items-center py-16">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-600 border-t-transparent"></div>
          <p className="mt-3 text-gray-500 text-sm">Загрузка активов...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center gap-2">
        <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span>{error}</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {confirmModal}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Package className="w-7 h-7 text-blue-600" />
            Активы
          </h1>
          <p className="text-sm text-gray-500 mt-1">Всего: {totalAssets} в базе</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {canManageAssets && (
            <>
              <button
                onClick={() => navigate('/assets/create')}
                className="bg-brand-500 text-white px-4 py-2 rounded-card-sm hover:bg-brand-600 transition flex items-center gap-2 whitespace-nowrap shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Добавить
              </button>
              <button
                onClick={() => setIsImportModalOpen(true)}
                className="bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition flex items-center gap-2 whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                Импорт из описей
              </button>
              <button
                onClick={handleExport}
                className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition flex items-center gap-2 whitespace-nowrap shadow-sm"
              >
                <Download className="w-4 h-4" />
                Экспорт
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4">
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <Search className="w-4 h-4 text-gray-400 dark:text-gray-500 flex-shrink-0" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Поиск по названию, инв. номеру..."
            value={searchTerm}
            onChange={(e) => handleSearchChange(e.target.value)}
            onFocus={() => { searchFocusedRef.current = true; }}
            onBlur={() => { searchFocusedRef.current = false; }}
            className="flex-1 min-w-0 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
          />
          {isAdmin && (
            <button
              onClick={() => { setShowHidden(!showHidden); setCurrentPage(1); }}
              className={`px-3 py-2 rounded-lg transition flex items-center gap-1.5 whitespace-nowrap text-sm border ${
                showHidden
                  ? 'bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-900 dark:text-amber-300 dark:border-amber-700'
                  : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-600'
              }`}
            >
              {showHidden ? '👁️' : '🙈'} <span className="hidden sm:inline">Скрытые</span>
            </button>
          )}
          <button
            onClick={() => setFiltersExpanded(!filtersExpanded)}
            className={`px-3 py-2 rounded-lg transition flex items-center gap-1.5 whitespace-nowrap text-sm border ${
              filtersExpanded || activeFilterCount > 0
                ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900 dark:text-blue-300 dark:border-blue-700'
                : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-600'
            }`}
          >
            <Filter className="w-4 h-4" />
            <span className="hidden sm:inline">Фильтры</span>
            {activeFilterCount > 0 && (
              <span className="bg-brand-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
            {filtersExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          {activeFilterCount > 0 && (
            <button
              onClick={() => { setFilterStatus(''); setFilterAssetType(''); setFilterExpired(false); setFilterDepartment(''); setFilterLocation(''); setFilterRoomId(null); setFilterEmployee(''); setFilterResponsible(''); setCurrentPage(1); setEmptyDepartment(false); setEmptyLocation(false); setEmptyResponsible(false); setEmptySerialNumber(false); setEmptyModel(false); setEmptyPurchaseDate(false); setEmptyWarrantyExpiry(false); }}
              className="px-3 py-2 text-sm text-blue-600 hover:text-blue-800 border border-blue-200 rounded-lg hover:bg-blue-50 transition whitespace-nowrap dark:text-blue-400 dark:hover:text-blue-300 dark:border-blue-700 dark:hover:bg-blue-900"
            >
              Сбросить
            </button>
          )}
        </div>

        {filtersExpanded && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-gray-100 dark:border-gray-700">
            <select
              value={filterStatus}
              onChange={(e) => { setFilterStatus(e.target.value); setCurrentPage(1); }}
              className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="">Все статусы</option>
              {Object.entries(AssetStatusMap).map(([code, info]) => (
                <option key={code} value={code}>{info.label}</option>
              ))}
            </select>
            <AssetTypeSearchSelect
              types={assetTypeConfigs}
              value={filterAssetType}
              emptyLabel="Все типы"
              placeholder="Поиск типа..."
              inputClassName="w-full px-3 py-2 pr-8 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              onChange={(code) => { setFilterAssetType(code); setCurrentPage(1); }}
            />
            <label
              className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer transition select-none ${
                filterExpired
                  ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-600'
              }`}
              title="Показать только активы с истёкшим сроком эксплуатации"
            >
              <input
                type="checkbox"
                checked={filterExpired}
                onChange={(e) => { setFilterExpired(e.target.checked); setCurrentPage(1); }}
                className="rounded"
              />
              Превысили срок эксплуатации
            </label>
            <div className="relative">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                <button
                  type="button"
                  onClick={() => { setDeptDropdownOpen(!deptDropdownOpen); setRoomDropdownOpen(false); setEmployeeDropdownOpen(false); }}
                  className="w-full pl-7 pr-8 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm text-left bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-600 transition"
                >
                  {filterDepartment
                    ? departments.find(d => d.code === filterDepartment)?.full_name
                    : 'Все подразделения'}
                </button>
                {filterDepartment && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setFilterDepartment(''); setCurrentPage(1); }}
                    className="absolute right-7 top-1.5 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <ChevronDown className={`absolute right-2.5 top-2.5 w-3.5 h-3.5 text-gray-400 transition-transform ${deptDropdownOpen ? 'rotate-180' : ''}`} />
              </div>
              {deptDropdownOpen && (
                <div
                  className="absolute z-20 mt-1 w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg max-h-60 overflow-hidden"
                  style={{ top: '100%' }}
                  onClick={(e) => e.stopPropagation()}
                >
                    <div className="p-2 border-b border-gray-100 dark:border-gray-700">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Поиск..."
                          value={departmentSearch}
                          onChange={(e) => setDepartmentSearch(e.target.value)}
                          autoFocus
                          className="w-full pl-7 pr-2 py-1.5 border border-gray-200 dark:border-gray-600 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>
                    <div className="overflow-y-auto max-h-48">
                      {departments
                        .filter(dept =>
                          !debouncedDeptSearch ||
                          dept.full_name.toLowerCase().includes(debouncedDeptSearch.toLowerCase()) ||
                          dept.code.toLowerCase().includes(debouncedDeptSearch.toLowerCase()) ||
                          dept.name.toLowerCase().includes(debouncedDeptSearch.toLowerCase())
                        )
                        .map(dept => (
                          <button
                            key={dept.id}
                            onClick={() => { setFilterDepartment(dept.code); setCurrentPage(1); setDeptDropdownOpen(false); setDepartmentSearch(''); }}
                            className={`w-full px-3 py-2 text-left text-sm hover:bg-blue-50 dark:hover:bg-gray-700 transition ${filterDepartment === dept.code ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-900 dark:text-blue-300' : 'text-gray-700 dark:text-gray-300'}`}
                          >
                            <div className="truncate">{dept.full_name}</div>
                            <div className="text-xs text-gray-400 truncate dark:text-gray-500">{dept.code}</div>
                          </button>
                        ))}
                      {departments.filter(dept =>
                        !debouncedDeptSearch ||
                        dept.full_name.toLowerCase().includes(debouncedDeptSearch.toLowerCase()) ||
                        dept.code.toLowerCase().includes(debouncedDeptSearch.toLowerCase()) ||
                        dept.name.toLowerCase().includes(debouncedDeptSearch.toLowerCase())
                      ).length === 0 && (
                        <div className="px-3 py-4 text-sm text-gray-400 text-center dark:text-gray-500">Ничего не найдено</div>
                      )}
                    </div>
                  </div>
              )}
            </div>
            <div className="relative">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                <button
                  type="button"
                  onClick={() => { setRoomDropdownOpen(!roomDropdownOpen); setDeptDropdownOpen(false); setEmployeeDropdownOpen(false); }}
                  className="w-full pl-7 pr-8 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm text-left bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-600 transition"
                >
                  {filterRoomId
                    ? (() => {
                        const room = rooms.find(r => r.id === filterRoomId);
                        if (room) return room.full_name;
                        return `Помещение #${filterRoomId}`;
                      })()
                    : filterLocation
                    ? (() => {
                        const sa = storageAddresses.find(s => s.full_address === filterLocation || s.name === filterLocation);
                        if (sa) return sa.full_address || sa.name;
                        return filterLocation;
                      })()
                    : 'Все местоположения'}
                </button>
                {(filterRoomId || filterLocation) && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setFilterLocation(''); setFilterRoomId(null); setCurrentPage(1); }}
                    className="absolute right-7 top-1.5 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <ChevronDown className={`absolute right-2.5 top-2.5 w-3.5 h-3.5 text-gray-400 transition-transform ${roomDropdownOpen ? 'rotate-180' : ''}`} />
              </div>
              {roomDropdownOpen && (
                <div
                  className="absolute z-20 mt-1 w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg max-h-80 overflow-hidden"
                  style={{ top: '100%' }}
                  onClick={(e) => e.stopPropagation()}
                >
                    <div className="p-2 border-b border-gray-100 dark:border-gray-700">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Поиск..."
                          value={roomSearch}
                          onChange={(e) => setRoomSearch(e.target.value)}
                          autoFocus
                          className="w-full pl-7 pr-2 py-1.5 border border-gray-200 dark:border-gray-600 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>
                    <div className="overflow-y-auto max-h-64">
                      {rooms.filter(room =>
                        !roomSearch ||
                        room.full_name.toLowerCase().includes(roomSearch.toLowerCase()) ||
                        room.name.toLowerCase().includes(roomSearch.toLowerCase()) ||
                        (room.department_name || '').toLowerCase().includes(roomSearch.toLowerCase())
                      ).length > 0 && (
                        <>
                          <div className="px-3 py-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900">
                            Помещения
                          </div>
                          {rooms
                            .filter(room =>
                              !roomSearch ||
                              room.full_name.toLowerCase().includes(roomSearch.toLowerCase()) ||
                              room.name.toLowerCase().includes(roomSearch.toLowerCase()) ||
                              (room.department_name || '').toLowerCase().includes(roomSearch.toLowerCase())
                            )
                            .map(room => (
                              <button
                                key={room.id}
                                onClick={() => { setFilterRoomId(room.id); setFilterLocation(''); setCurrentPage(1); setRoomDropdownOpen(false); setRoomSearch(''); }}
                                className={`w-full px-3 py-2 text-left text-sm hover:bg-blue-50 dark:hover:bg-gray-700 transition ${filterRoomId === room.id ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-900 dark:text-blue-300' : 'text-gray-700 dark:text-gray-300'}`}
                              >
                                <div className="truncate">{room.full_name}</div>
                                {(room.floor || room.building) && (
                                  <div className="text-xs text-gray-400 truncate dark:text-gray-500">
                                    {room.floor ? `Этаж: ${room.floor}` : ''} {room.building ? `Корпус: ${room.building}` : ''}
                                  </div>
                                )}
                              </button>
                            ))}
                        </>
                      )}
                      {storageAddresses.filter(sa =>
                        !roomSearch ||
                        sa.full_address?.toLowerCase().includes(roomSearch.toLowerCase()) ||
                        sa.name.toLowerCase().includes(roomSearch.toLowerCase()) ||
                        (sa.code || '').toLowerCase().includes(roomSearch.toLowerCase()) ||
                        (sa.level || '').toLowerCase().includes(roomSearch.toLowerCase())
                      ).length > 0 && (
                        <>
                          <div className="px-3 py-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900 border-t border-gray-100 dark:border-gray-700">
                            Склады
                          </div>
                          {storageAddresses
                            .filter(sa =>
                              !roomSearch ||
                              sa.full_address?.toLowerCase().includes(roomSearch.toLowerCase()) ||
                              sa.name.toLowerCase().includes(roomSearch.toLowerCase()) ||
                              (sa.code || '').toLowerCase().includes(roomSearch.toLowerCase()) ||
                              (sa.level || '').toLowerCase().includes(roomSearch.toLowerCase())
                            )
                            .map(sa => (
                              <button
                                key={sa.id}
                                onClick={() => { setFilterLocation(sa.full_address || sa.name); setFilterRoomId(null); setCurrentPage(1); setRoomDropdownOpen(false); setRoomSearch(''); }}
                                className={`w-full px-3 py-2 text-left text-sm hover:bg-blue-50 dark:hover:bg-gray-700 transition ${filterLocation === (sa.full_address || sa.name) ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-900 dark:text-blue-300' : 'text-gray-700 dark:text-gray-300'}`}
                              >
                                <div className="truncate">{sa.full_address || sa.name}</div>
                                {(sa.code || sa.level) && (
                                  <div className="text-xs text-gray-400 truncate dark:text-gray-500">
                                    {sa.code ? `Код: ${sa.code}` : ''} {sa.level ? `Уровень: ${sa.level}` : ''}
                                  </div>
                                )}
                              </button>
                            ))}
                        </>
                      )}
                      {rooms.filter(room =>
                        !roomSearch ||
                        room.full_name.toLowerCase().includes(roomSearch.toLowerCase()) ||
                        room.name.toLowerCase().includes(roomSearch.toLowerCase()) ||
                        (room.department_name || '').toLowerCase().includes(roomSearch.toLowerCase())
                      ).length === 0 && storageAddresses.filter(sa =>
                        !roomSearch ||
                        sa.full_address?.toLowerCase().includes(roomSearch.toLowerCase()) ||
                        sa.name.toLowerCase().includes(roomSearch.toLowerCase()) ||
                        (sa.code || '').toLowerCase().includes(roomSearch.toLowerCase()) ||
                        (sa.level || '').toLowerCase().includes(roomSearch.toLowerCase())
                      ).length === 0 && (
                        <div className="px-3 py-4 text-sm text-gray-400 text-center dark:text-gray-500">Ничего не найдено</div>
                      )}
                    </div>
                  </div>
              )}
            </div>
            <div className="relative">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                <button
                  type="button"
                  onClick={() => { setEmployeeDropdownOpen(!employeeDropdownOpen); setDeptDropdownOpen(false); setRoomDropdownOpen(false); }}
                  className="w-full pl-7 pr-8 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm text-left bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-600 transition"
                >
                  {filterEmployee
                    ? employees.find(e => e.full_name === filterEmployee)?.full_name
                    : 'Все сотрудники'}
                </button>
                {filterEmployee && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setFilterEmployee(''); setCurrentPage(1); }}
                    className="absolute right-7 top-1.5 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <ChevronDown className={`absolute right-2.5 top-2.5 w-3.5 h-3.5 text-gray-400 transition-transform ${employeeDropdownOpen ? 'rotate-180' : ''}`} />
              </div>
              {employeeDropdownOpen && (
                <div
                  className="absolute z-20 mt-1 w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg max-h-60 overflow-hidden"
                  style={{ top: '100%' }}
                  onClick={(e) => e.stopPropagation()}
                >
                    <div className="p-2 border-b border-gray-100 dark:border-gray-700">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Поиск..."
                          value={employeeSearch}
                          onChange={(e) => setEmployeeSearch(e.target.value)}
                          autoFocus
                          className="w-full pl-7 pr-2 py-1.5 border border-gray-200 dark:border-gray-600 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>
                    <div className="overflow-y-auto max-h-48">
                      {employees
                        .filter(emp =>
                          !debouncedEmployeeSearch ||
                          emp.full_name.toLowerCase().includes(debouncedEmployeeSearch.toLowerCase()) ||
                          (emp.position || '').toLowerCase().includes(debouncedEmployeeSearch.toLowerCase()) ||
                          (emp.department_name || '').toLowerCase().includes(debouncedEmployeeSearch.toLowerCase())
                        )
                        .map(emp => (
                          <button
                            key={emp.id}
                            onClick={() => { setFilterEmployee(emp.full_name); setCurrentPage(1); setEmployeeDropdownOpen(false); setEmployeeSearch(''); }}
                            className={`w-full px-3 py-2 text-left text-sm hover:bg-blue-50 dark:hover:bg-gray-700 transition ${filterEmployee === emp.full_name ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-900 dark:text-blue-300' : 'text-gray-700 dark:text-gray-300'}`}
                          >
                            <div className="truncate">{emp.full_name}</div>
                            {emp.position && (
                              <div className="text-xs text-gray-400 truncate dark:text-gray-500">{emp.position}</div>
                            )}
                          </button>
                        ))}
                      {employees.filter(emp =>
                        !debouncedEmployeeSearch ||
                        emp.full_name.toLowerCase().includes(debouncedEmployeeSearch.toLowerCase()) ||
                        (emp.position || '').toLowerCase().includes(debouncedEmployeeSearch.toLowerCase()) ||
                        (emp.department_name || '').toLowerCase().includes(debouncedEmployeeSearch.toLowerCase())
                      ).length === 0 && (
                        <div className="px-3 py-4 text-sm text-gray-400 text-center dark:text-gray-500">Ничего не найдено</div>
                      )}
                    </div>
                  </div>
              )}
            </div>
            <div className="relative">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                <button
                  type="button"
                  onClick={() => { setResponsibleDropdownOpen(!responsibleDropdownOpen); setDeptDropdownOpen(false); setRoomDropdownOpen(false); setEmployeeDropdownOpen(false); }}
                  className="w-full pl-7 pr-8 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm text-left bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-600 transition"
                >
                  {filterResponsible
                    ? responsiblePersons.find(r => r.full_name === filterResponsible)?.full_name
                    : 'Все ответственные'}
                </button>
                {filterResponsible && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setFilterResponsible(''); setCurrentPage(1); }}
                    className="absolute right-7 top-1.5 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <ChevronDown className={`absolute right-2.5 top-2.5 w-3.5 h-3.5 text-gray-400 transition-transform ${responsibleDropdownOpen ? 'rotate-180' : ''}`} />
              </div>
              {responsibleDropdownOpen && (
                <div
                  className="absolute z-20 mt-1 w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg max-h-60 overflow-hidden"
                  style={{ top: '100%' }}
                  onClick={(e) => e.stopPropagation()}
                >
                    <div className="p-2 border-b border-gray-100 dark:border-gray-700">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Поиск..."
                          value={responsibleSearch}
                          onChange={(e) => setResponsibleSearch(e.target.value)}
                          autoFocus
                          className="w-full pl-7 pr-2 py-1.5 border border-gray-200 dark:border-gray-600 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>
                    <div className="overflow-y-auto max-h-48">
                      {responsiblePersons
                        .filter(rp =>
                          !debouncedResponsibleSearch ||
                          rp.full_name.toLowerCase().includes(debouncedResponsibleSearch.toLowerCase()) ||
                          rp.username.toLowerCase().includes(debouncedResponsibleSearch.toLowerCase())
                        )
                        .map(rp => (
                          <button
                            key={rp.id}
                            onClick={() => { setFilterResponsible(rp.full_name); setCurrentPage(1); setResponsibleDropdownOpen(false); setResponsibleSearch(''); }}
                            className={`w-full px-3 py-2 text-left text-sm hover:bg-blue-50 dark:hover:bg-gray-700 transition ${filterResponsible === rp.full_name ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-900 dark:text-blue-300' : 'text-gray-700 dark:text-gray-300'}`}
                          >
                            <div className="truncate">{rp.full_name}</div>
                            <div className="text-xs text-gray-400 truncate dark:text-gray-500">@{rp.username} · {rp.role}</div>
                          </button>
                        ))}
                      {responsiblePersons.filter(rp =>
                        !debouncedResponsibleSearch ||
                        rp.full_name.toLowerCase().includes(debouncedResponsibleSearch.toLowerCase()) ||
                        rp.username.toLowerCase().includes(debouncedResponsibleSearch.toLowerCase())
                      ).length === 0 && (
                        <div className="px-3 py-4 text-sm text-gray-400 text-center dark:text-gray-500">Ничего не найдено</div>
                      )}
                    </div>
                  </div>
              )}
            </div>
            {/* Empty fields filters */}
            <div className="sm:col-span-3 pt-2 border-t border-gray-100 dark:border-gray-700">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-2">Показать активы:</p>
              <div className="flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={emptyDepartment}
                    onChange={(e) => { setEmptyDepartment(e.target.checked); setCurrentPage(1); }}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Без подразделения
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={emptyLocation}
                    onChange={(e) => { setEmptyLocation(e.target.checked); setCurrentPage(1); }}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Без местоположения
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={emptyResponsible}
                    onChange={(e) => { setEmptyResponsible(e.target.checked); setCurrentPage(1); }}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Без ответственного
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={emptySerialNumber}
                    onChange={(e) => { setEmptySerialNumber(e.target.checked); setCurrentPage(1); }}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Без серийного номера
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={emptyModel}
                    onChange={(e) => { setEmptyModel(e.target.checked); setCurrentPage(1); }}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Без модели
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={emptyPurchaseDate}
                    onChange={(e) => { setEmptyPurchaseDate(e.target.checked); setCurrentPage(1); }}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Без даты покупки
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={emptyWarrantyExpiry}
                    onChange={(e) => { setEmptyWarrantyExpiry(e.target.checked); setCurrentPage(1); }}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Без гарантии
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Table / Mobile Cards */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
        {/* Desktop Table (>=768px) */}
        <div className="hidden md:block overflow-x-auto">
              <table className="w-full table-fixed min-w-[1395px]">
                {/* Фиксированные ширины колонок, чтобы при смене набора строк (фильтрация/сортировка) столбцы не «прыгали» */}
                <colgroup>
                  <col className="w-[95px]" />
                  <col className="w-[150px]" />
                  <col className="w-[140px]" />
                  <col className="w-[100px]" />
                  <col className="w-[95px]" />
                  <col className="w-[115px]" />
                  <col className="w-[120px]" />
                  <col className="w-[135px]" />
                  <col className="w-[120px]" />
                  <col className="w-[80px]" />
                  <col className="w-[80px]" />
                  <col className="w-[85px]" />
                  <col className="w-[80px]" />
                </colgroup>
                <thead className="bg-gray-50 dark:bg-gray-700 border-b">
                  <tr>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600">
                      <button onClick={() => handleSort('inventory_number')} className="flex items-center hover:text-gray-700 dark:hover:text-gray-300 transition">
                        Инв. № <SortIcon column="inventory_number" />
                      </button>
                    </th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600">
                      <button onClick={() => handleSort('name')} className="flex items-center hover:text-gray-700 dark:hover:text-gray-300 transition">
                        Название <SortIcon column="name" />
                      </button>
                    </th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600">
                      <button onClick={() => handleSort('asset_type')} className="flex items-center hover:text-gray-700 dark:hover:text-gray-300 transition">
                        Тип <SortIcon column="asset_type" />
                      </button>
                    </th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600">
                      <button onClick={() => handleSort('current_value')} className="flex items-center hover:text-gray-700 dark:hover:text-gray-300 transition">
                        Стоимость <SortIcon column="current_value" />
                      </button>
                    </th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600">
                      Статус
                    </th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600">
                      <button onClick={() => handleSort('department_name')} className="flex items-center hover:text-gray-700 dark:hover:text-gray-300 transition">
                        Подразделение <SortIcon column="department_name" />
                      </button>
                    </th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600">
                      <button onClick={() => handleSort('employee_name')} className="flex items-center hover:text-gray-700 dark:hover:text-gray-300 transition">
                        Сотрудник <SortIcon column="employee_name" />
                      </button>
                    </th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600">
                      <button onClick={() => handleSort('location_address')} className="flex items-center hover:text-gray-700 dark:hover:text-gray-300 transition">
                        Местоположение <SortIcon column="location_address" />
                      </button>
                    </th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600">
                      <button onClick={() => handleSort('responsible_person')} className="flex items-center hover:text-gray-700 dark:hover:text-gray-300 transition">
                        Ответственный <SortIcon column="responsible_person" />
                      </button>
                    </th>
                    <th className="px-3 py-2 text-center text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600 w-24">
                      Проверка
                    </th>
                    <th className="px-3 py-2 text-center text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide border-r border-gray-100 dark:border-gray-600 w-24">
                      RFID
                    </th>
                    <th className="px-3 py-2 text-center text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide w-28">
                      Единицы
                    </th>
                    <th className="px-3 py-2 text-center text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide w-24 sticky right-0 z-10 bg-gray-50 dark:bg-gray-700 shadow-[inset_1px_0_0_0_rgba(0,0,0,0.06)]">
                      Действия
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {getSortedAndFilteredAssets.map((asset) => {
                    const typeInfo = getAssetTypeLabel(asset.asset_type);
                    return (
                      <>
                      <tr key={asset.id} className="group hover:bg-gray-50 dark:hover:bg-gray-700 transition">
                        <td className="px-3 py-2.5 text-sm font-mono text-gray-900 dark:text-gray-100 border-r border-gray-50 dark:border-gray-700">
                          <span className="block truncate" title={asset.inventory_number}>{asset.inventory_number}</span>
                        </td>
                        <td className="px-3 py-2.5 text-sm text-gray-900 dark:text-gray-100 font-medium border-r border-gray-50 dark:border-gray-700">
                          <span className="block truncate" title={asset.name}>{asset.name}</span>
                        </td>
                        <td className="px-3 py-2.5 text-sm text-gray-600 dark:text-gray-400 border-r border-gray-50 dark:border-gray-700">
                          <span className="block truncate" title={`${typeInfo.icon} ${typeInfo.name}`}>
                            {typeInfo.icon} {typeInfo.name}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-sm text-gray-900 dark:text-gray-100 whitespace-nowrap border-r border-gray-50 dark:border-gray-700">
                          {formatMoney(asset.current_value)}
                        </td>
                        <td className="px-3 py-2.5 border-r border-gray-50 dark:border-gray-700">
                          {getStatusBadge(asset.status)}
                        </td>
                        <td className="px-3 py-2.5 text-sm text-gray-700 dark:text-gray-300 border-r border-gray-50 dark:border-gray-700">
                          <span className="block truncate" title={asset.department_name || asset.department_code || '—'}>
                            {asset.department_name || asset.department_code || '—'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-sm text-gray-600 dark:text-gray-400 border-r border-gray-50 dark:border-gray-700">
                          <span className="block truncate" title={asset.employee_name || '—'}>{asset.employee_name || '—'}</span>
                        </td>
                        <td className="px-3 py-2.5 text-sm text-gray-700 dark:text-gray-300 border-r border-gray-50 dark:border-gray-700">
                          <span className="block truncate" title={asset.location_address || asset.storage_address_name || '—'}>
                            {asset.location_address || asset.storage_address_name || '—'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-sm text-gray-600 dark:text-gray-400">
                          <span className="block truncate" title={asset.responsible_person || '—'}>{asset.responsible_person || '—'}</span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {activeInventory ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                              <span className="text-xs text-blue-600 dark:text-blue-400 font-medium">Проверяется</span>
                            </div>
                          ) : asset.last_inventory_confirmed ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <CheckCircle2 className="w-4 h-4 text-green-500" />
                              <span className="text-xs text-gray-400 truncate max-w-[80px]" title={asset.last_inventory_date}>
                                {asset.last_inventory_date ? new Date(asset.last_inventory_date).toLocaleDateString('ru-RU') : '—'}
                              </span>
                            </div>
                          ) : asset.last_inventory_date ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <Clock className="w-4 h-4 text-amber-500" />
                              <span className="text-xs text-gray-400 truncate max-w-[80px]" title={asset.last_inventory_date}>
                                {new Date(asset.last_inventory_date).toLocaleDateString('ru-RU')}
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-0.5">
                              <ClipboardCheck className="w-4 h-4 text-gray-300 dark:text-gray-600" />
                              <span className="text-xs text-gray-400">—</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center border-r border-gray-50 dark:border-gray-700">
                          {asset.rfid_tag ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <CheckCircle2 className="w-4 h-4 text-green-500" />
                              <span className="text-xs text-green-600 dark:text-green-400 font-medium">Присвоена</span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-0.5">
                              <XCircle className="w-4 h-4 text-gray-300 dark:text-gray-600" />
                              <span className="text-xs text-gray-400">Неприсвоен</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {asset.quantity && asset.quantity > 1 ? (
                            <div className="flex flex-col items-center gap-1">
                              <button
                                onClick={() => toggleRow(asset.id)}
                                className="flex items-center justify-center gap-1 px-2 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-gray-700 rounded transition"
                              >
                                {expandedRows.has(asset.id) ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                                <span>{asset.quantity}</span>
                              </button>
                              <button
                                onClick={() => openSplitModal(asset.id)}
                                className="text-xs px-2 py-0.5 bg-yellow-100 hover:bg-yellow-200 dark:bg-yellow-900 dark:hover:bg-yellow-800 text-yellow-700 dark:text-yellow-300 rounded transition"
                                title="Разделить на отдельные объекты"
                              >
                                ✂️ Разделить
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center sticky right-0 bg-white dark:bg-gray-800 group-hover:bg-gray-50 dark:group-hover:bg-gray-700 shadow-[inset_1px_0_0_0_rgba(0,0,0,0.06)]">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => { setCurrentAsset(asset); setIsDetailsModalOpen(true); }}
                              className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition dark:hover:bg-gray-700"
                              title="Просмотреть"
                              aria-label="Просмотреть"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => { setCurrentAsset(asset); setIsEditModalOpen(true); }}
                              className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition dark:hover:bg-gray-700"
                              title="Редактировать"
                              aria-label="Редактировать"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteAsset(asset.id)}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition dark:hover:bg-gray-700"
                              title="Скрыть актив"
                              aria-label="Скрыть актив"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {/* Раскрывающаяся строка с деталями единиц актива */}
                      {expandedRows.has(asset.id) && (
                        <tr className="bg-blue-50 dark:bg-gray-750">
                          <td colSpan={13} className="px-4 py-3">
                            <div className="ml-8 space-y-2">
                              {loadingUnits[asset.id] ? (
                                <div className="text-sm text-gray-500 dark:text-gray-400">Загрузка единиц...</div>
                              ) : unitsData[asset.id] && unitsData[asset.id].length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                  {unitsData[asset.id].map((unit: any) => (
                                    <div
                                      key={unit.id}
                                      className="bg-white dark:bg-gray-800 rounded-lg p-3 border border-gray-200 dark:border-gray-600"
                                    >
                                      <div className="flex items-center justify-between mb-1">
                                        <span className="text-xs font-mono font-semibold text-gray-700 dark:text-gray-300">
                                          {unit.unique_identifier}
                                        </span>
                                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                          unit.status === 'active'
                                            ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                                            : unit.status === 'in_repair'
                                            ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300'
                                            : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                                        }`}>
                                          {unit.status === 'active' ? 'В работе' : unit.status === 'in_repair' ? 'В ремонте' : unit.status}
                                        </span>
                                      </div>
                                      <div className="text-xs text-gray-600 dark:text-gray-400 space-y-0.5 mb-2">
                                        {unit.current_employee_name ? (
                                          <div className="flex items-center gap-1">
                                            <span>👤</span>
                                            <span className="font-medium">{unit.current_employee_name}</span>
                                          </div>
                                        ) : (
                                          <div className="text-gray-400 italic">Не выдан</div>
                                        )}
                                        {unit.current_department_code && (
                                          <div className="flex items-center gap-1">
                                            <span>🏢</span>
                                            <span>{unit.current_department_code}</span>
                                          </div>
                                        )}
                                        {unit.rfid_tag && (
                                          <div className="flex items-center gap-1">
                                            <span>📡</span>
                                            <span>{unit.rfid_tag}</span>
                                          </div>
                                        )}
                                      </div>
                                      <button
                                        onClick={() => setAssignUnitModal({
                                          isOpen: true,
                                          unitId: unit.id,
                                          unitIdentifier: unit.unique_identifier,
                                        })}
                                        className="w-full text-xs px-2 py-1 bg-blue-100 hover:bg-blue-200 dark:bg-blue-900 dark:hover:bg-blue-800 text-blue-700 dark:text-blue-300 rounded transition"
                                      >
                                        {unit.current_employee_name ? '🔄 Переназначить' : '👤 Назначить'}
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="text-sm text-gray-500 dark:text-gray-400">
                                  Нет зарегистрированных единиц. Создайте единицы через API.
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                      </>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards (<768px) */}
            <div className="md:hidden divide-y divide-gray-200 dark:divide-gray-700">
              {getSortedAndFilteredAssets.map((asset) => {
                const typeInfo = getAssetTypeLabel(asset.asset_type);
                return (
                  <div 
                    key={asset.id} 
                    className="p-4 space-y-2 active:bg-gray-50 dark:active:bg-gray-700 transition cursor-pointer"
                    onClick={() => { setCurrentAsset(asset); setIsDetailsModalOpen(true); }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-mono font-semibold text-gray-900 dark:text-gray-100 truncate">
                          {asset.inventory_number}
                        </div>
                        <div className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate">
                          {asset.name}
                        </div>
                      </div>
                      {getStatusBadge(asset.status)}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="text-gray-600 dark:text-gray-400 truncate min-w-0" title={`${typeInfo.icon} ${typeInfo.name}`}>
                        {typeInfo.icon} {typeInfo.name}
                      </div>
                      <div className="text-gray-900 dark:text-gray-100 font-medium">
                        {formatMoney(asset.current_value)}
                      </div>
                      <div className="text-gray-600 dark:text-gray-400 col-span-2 truncate">
                        🏢 {asset.department_name || asset.department_code || '—'}
                      </div>
                      <div className="text-gray-600 dark:text-gray-400 truncate">
                        👤 {asset.employee_name || '—'}
                      </div>
                      <div className="text-gray-600 dark:text-gray-400 truncate">
                        📍 {asset.location_address || asset.storage_address_name || '—'}
                      </div>
                      <div className="text-gray-600 dark:text-gray-400 col-span-2 truncate">
                        🎯 {asset.responsible_person || '—'}
                      </div>
                      {/* Строка проверки наличия */}
                      <div className="col-span-2 flex items-center gap-2 text-xs pt-1">
                        {asset.last_inventory_confirmed ? (
                          <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />
                        ) : asset.last_inventory_date ? (
                          <Clock className="w-4 h-4 text-amber-500 flex-shrink-0" />
                        ) : (
                          <ClipboardCheck className="w-4 h-4 text-gray-300 dark:text-gray-600 flex-shrink-0" />
                        )}
                        <span className="text-gray-500 dark:text-gray-400 truncate">
                          {asset.last_inventory_confirmed ? 'Подтверждён' : asset.last_inventory_date ? `Проверен ${new Date(asset.last_inventory_date).toLocaleDateString('ru-RU')}` : 'Не проверен'}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-2 pt-2 border-t border-gray-200 dark:border-gray-700" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => { setCurrentAsset(asset); setIsDetailsModalOpen(true); }}
                        className="flex-1 px-3 py-2 text-xs bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/50 transition font-medium"
                      >
                        👁️ Просмотр
                      </button>
                      <button
                        onClick={() => { setCurrentAsset(asset); setIsEditModalOpen(true); }}
                        className="flex-1 px-3 py-2 text-xs bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 rounded-lg hover:bg-green-100 dark:hover:bg-green-900/50 transition font-medium"
                      >
                        ✏️ Изменить
                      </button>
                      <button
                        onClick={() => handleDeleteAsset(asset.id)}
                        className="px-3 py-2 text-xs bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/50 transition"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <span>Показано:</span>
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                  className="px-2 py-1 border border-gray-300 dark:border-gray-600 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                >
                  {PAGE_SIZES.map(size => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
                <span>из {totalAssets} записей</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage(1)}
                  disabled={currentPage === 1}
                  className="px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed text-gray-700 dark:text-gray-300"
                >
                  ‹‹
                </button>
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed text-gray-700 dark:text-gray-300"
                >
                  ‹
                </button>
                <span className="px-3 py-1 text-sm text-gray-700 dark:text-gray-300">
                  Стр. {currentPage}
                </span>
                <button
                  onClick={() => setCurrentPage(p => p + 1)}
                  disabled={currentPage * pageSize >= totalAssets}
                  className="px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed text-gray-700 dark:text-gray-300"
                >
                  ›
                </button>
                <button
                  onClick={() => setCurrentPage(p => p + 1)}
                  disabled={currentPage * pageSize >= totalAssets}
                  className="px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed text-gray-700 dark:text-gray-300"
                >
                  ››
                </button>
              </div>
            </div>
      </div>

      <AssetModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Добавить актив"
      >
        <AddAssetForm
          onSubmit={handleAddAsset}
          onClose={() => setIsAddModalOpen(false)}
        />
      </AssetModal>

      <ImportAssetsModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => { setCurrentPage(1); setRefreshKey(k => k + 1); }}
      />

      {currentAsset && (
        <>
          <AssetModal
            isOpen={isEditModalOpen}
            onClose={() => {
              setIsEditModalOpen(false);
              setCurrentAsset(null);
            }}
            title="Редактировать актив"
          >
            <EditAssetForm
              existingAsset={currentAsset}
              onSubmit={handleEditAsset}
              onClose={() => {
                setIsEditModalOpen(false);
                setCurrentAsset(null);
              }}
            />
          </AssetModal>

<AssetModal
            isOpen={isDetailsModalOpen}
            onClose={() => setIsDetailsModalOpen(false)}
            title={`Детали: ${currentAsset.inventory_number}`}
            className="max-w-4xl"
          >
<AssetDetailsModal
              asset={currentAsset}
              onClose={() => setIsDetailsModalOpen(false)}
              onEdit={handleEditClick}
              onDelete={handleDeleteAsset}
              onHardDelete={isAdmin ? handleHardDeleteAsset : undefined}
              onRestore={isAdmin ? handleRestoreAsset : undefined}
            />
          </AssetModal>
        </>
      )}
      
      {/* Модальное окно разделения актива */}
      {splitModal.isOpen && (
        <AssetModal
          isOpen={splitModal.isOpen}
          onClose={() => {
            setSplitModal({ isOpen: false, assetId: null, assetName: '', inventoryNumber: '', quantity: 1 });
            setSplitRoomId(null);
            setSplitEmployeeId(null);
          }}
          title={`Разделить: ${splitModal.inventoryNumber}`}
          className="max-w-2xl"
        >
          <div className="space-y-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-blue-900 dark:text-blue-100 mb-2">
                ⚠️ Внимание!
              </h3>
              <p className="text-xs text-blue-800 dark:text-blue-200">
                Актив "{splitModal.assetName}" (инв. {splitModal.inventoryNumber}) с количеством {splitModal.quantity} будет разделён на {splitModal.quantity} отдельных объекта:
              </p>
              <div className="mt-2 space-y-1">
                {Array.from({ length: splitModal.quantity }, (_, i) => i + 1).map((num) => (
                  <div key={num} className="text-xs font-mono text-blue-700 dark:text-blue-300">
                    • {splitModal.inventoryNumber}-{num}
                  </div>
                ))}
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Помещение для хранения (опционально)
              </label>
              <select
                value={splitRoomId ?? ''}
                onChange={(e) => setSplitRoomId(e.target.value ? Number(e.target.value) : null)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              >
                <option value="">— Не выбрано —</option>
                {splitRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.full_name || r.name || `Помещение ${r.id}`}
                  </option>
                ))}
                {splitRooms.length === 0 && (
                  <option value="" disabled>
                    Нет доступных помещений
                  </option>
                )}
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Сотрудник (опционально)
              </label>
              <select
                value={splitEmployeeId ?? ''}
                onChange={(e) => setSplitEmployeeId(e.target.value ? Number(e.target.value) : null)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              >
                <option value="">— Не выбрано —</option>
                {splitEmployees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.full_name} — {e.position || '—'} ({e.department_name || '—'})
                  </option>
                ))}
                {splitEmployees.length === 0 && (
                  <option value="" disabled>
                    Нет доступных сотрудников
                  </option>
                )}
              </select>
            </div>
            
            <button
              onClick={() => splitModal.assetId && splitAsset(splitModal.assetId)}
              disabled={splitLoading}
              className={`w-full py-3 px-4 rounded-lg text-white font-medium transition flex items-center justify-center gap-2 ${
                splitLoading
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-yellow-600 hover:bg-yellow-700'
              }`}
            >
              {splitLoading ? (
                <span className="flex items-center gap-2">
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Разделение...
                </span>
              ) : (
                <>✂️ Разделить на {splitModal.quantity} объектов</>
              )}
            </button>
          </div>
        </AssetModal>
      )}
    </div>
  );
};

export default Assets;