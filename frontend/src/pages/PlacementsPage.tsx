// frontend/src/pages/PlacementsPage.tsx
import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useConfirm } from '../hooks/useConfirm';
import Modal from '../components/common/Modal';
import type { Department } from '../types';

interface TreeDepartment {
  id: number;
  name: string;
  code: string;
  parent_id?: number;
  head?: string;
  phone?: string;
  email?: string;
  location?: string;
  is_active: boolean;
  rooms: TreeRoom[];
}

interface TreeRoom {
  id: number;
  name: string;
  floor?: string;
  building?: string;
  room_type?: string;
}

interface DepartmentFormData {
  name: string;
  code: string;
  parent_id?: number;
  head: string;
  phone: string;
  email: string;
  location: string;
}

interface RoomFormData {
  name: string;
  floor: string;
  building: string;
}

const PlacementsPage: React.FC<{ inline?: boolean }> = ({ inline }) => {
  const { confirm, confirmModal } = useConfirm();

  // Placements state
  const [deptTree, setDeptTree] = useState<TreeDepartment[]>([]);
  const [deptLoading, setDeptLoading] = useState(false);
  const [deptSearch, setDeptSearch] = useState('');
  const [showDeptForm, setShowDeptForm] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptFormData, setDeptFormData] = useState<DepartmentFormData>({
    name: '', code: '', head: '', phone: '', email: '', location: ''
  });

  // Rooms state
  const [expandedDepts, setExpandedDepts] = useState<Set<number>>(new Set());
  const [showRoomForm, setShowRoomForm] = useState(false);
  const [editingRoom, setEditingRoom] = useState<TreeRoom | null>(null);
  const [roomFormData, setRoomFormData] = useState<RoomFormData>({
    name: '', floor: '', building: ''
  });
  const [roomDeptId, setRoomDeptId] = useState<number | null>(null);

  // Move room state
  const [moveRoomModal, setMoveRoomModal] = useState<{open: boolean; room: TreeRoom | null; deptId: number}>({
    open: false, room: null, deptId: 0
  });
  const [moveTargetDept, setMoveTargetDept] = useState<number | null>(null);
  const [moveLoading, setMoveLoading] = useState(false);

  const fetchDepartments = async () => {
    try {
      setDeptLoading(true);
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/placements/tree', {
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      setDeptTree(data);
    } catch (err) {
      console.error(err);
      toast.error('Не удалось загрузить структуру подразделений');
    } finally {
      setDeptLoading(false);
    }
  };

  const fetchDeptOptions = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/placements/options', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      console.log('Dept options loaded:', data.length);
    } catch (err) {
      console.error(err);
      toast.error('Не удалось загрузить список подразделений');
    }
  };

  useEffect(() => {
    fetchDepartments();
    fetchDeptOptions();
  }, []);

  // Department handlers
  const handleCreateDepartment = async () => {
    if (!deptFormData.name || !deptFormData.code) {
      toast.error('Название и код обязательны');
      return;
    }
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/placements', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(deptFormData),
      });
      if (response.ok) {
        toast.success('Подразделение создано');
        setShowDeptForm(false);
        setDeptFormData({ name: '', code: '', head: '', phone: '', email: '', location: '' });
        await fetchDepartments();
      } else {
        const data = await response.json();
        toast.error(data.detail || 'Ошибка создания');
      }
    } catch (err) {
      toast.error('Ошибка создания подразделения');
    }
  };

  const handleUpdateDepartment = async () => {
    if (!editingDept) return;
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/placements/${editingDept.id}`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(deptFormData),
      });
      if (response.ok) {
        toast.success('Подразделение обновлено');
        setShowDeptForm(false);
        setEditingDept(null);
        await fetchDepartments();
      } else {
        const data = await response.json();
        toast.error(data.detail || 'Ошибка обновления');
      }
    } catch (err) {
      toast.error('Ошибка обновления подразделения');
    }
  };

  const handleDeleteDepartment = async (id: number) => {
    if (!(await confirm({ title: 'Удалить подразделение?', message: 'Действие необратимо.', confirmText: 'Удалить', confirmVariant: 'danger' }))) return;
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/placements/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (response.ok) {
        toast.success('Подразделение удалено');
        await fetchDepartments();
      } else {
        toast.error('Ошибка удаления');
      }
    } catch (err) {
      toast.error('Ошибка удаления подразделения');
    }
  };

  // Room handlers
  const toggleDeptRooms = (deptId: number) => {
    if (expandedDepts.has(deptId)) {
      setExpandedDepts(prev => {
        const next = new Set(prev);
        next.delete(deptId);
        return next;
      });
    } else {
      setExpandedDepts(prev => new Set([...prev, deptId]));
    }
  };

  const handleCreateRoom = async () => {
    if (!roomFormData.name || roomDeptId === null) {
      toast.error('Название обязательно и подразделение не выбрано');
      return;
    }
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/placements/${roomDeptId}/rooms`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(roomFormData),
      });
      if (response.ok) {
        toast.success('Кабинет добавлен');
        setShowRoomForm(false);
        setRoomFormData({ name: '', floor: '', building: '' });
        setRoomDeptId(null);
        setEditingRoom(null);
        await fetchDepartments();
      } else {
        const data = await response.json();
        toast.error(data.detail || 'Ошибка добавления');
      }
    } catch (err) {
      toast.error('Ошибка добавления кабинета');
    }
  };

  const handleUpdateRoom = async () => {
    if (!editingRoom || !roomFormData.name) return;
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/placements/rooms/${editingRoom.id}`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(roomFormData),
      });
      if (response.ok) {
        toast.success('Кабинет обновлен');
        setShowRoomForm(false);
        setEditingRoom(null);
        setRoomFormData({ name: '', floor: '', building: '' });
        await fetchDepartments();
      } else {
        const data = await response.json();
        toast.error(data.detail || 'Ошибка обновления');
      }
    } catch (err) {
      toast.error('Ошибка обновления кабинета');
    }
  };

  const handleDeleteRoom = async (roomId: number) => {
    if (!(await confirm({ title: 'Удалить кабинет?', message: 'Действие необратимо.', confirmText: 'Удалить', confirmVariant: 'danger' }))) return;
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/placements/rooms/${roomId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (response.ok) {
        toast.success('Кабинет удален');
        await fetchDepartments();
      } else {
        toast.error('Ошибка удаления');
      }
    } catch (err) {
      toast.error('Ошибка удаления кабинета');
    }
  };

  const handleMoveRoom = async () => {
    if (!moveRoomModal.room || moveTargetDept === null || moveTargetDept === moveRoomModal.deptId) {
      toast.error('Выберите другое подразделение');
      return;
    }
    try {
      setMoveLoading(true);
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/placements/rooms/${moveRoomModal.room.id}/move`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ department_id: moveTargetDept }),
      });
      if (response.ok) {
        const data = await response.json();
        toast.success(data.message || 'Кабинет перемещен');
        setMoveRoomModal({ open: false, room: null, deptId: 0 });
        setMoveTargetDept(null);
        await fetchDepartments();
      } else {
        const data = await response.json();
        toast.error(data.detail || 'Ошибка перемещения');
      }
    } catch (err) {
      toast.error('Ошибка перемещения кабинета');
    } finally {
      setMoveLoading(false);
    }
  };

  const handleEditRoom = (dept: TreeDepartment, room: TreeRoom) => {
    setEditingRoom(room);
    setRoomFormData({ name: room.name, floor: room.floor || '', building: room.building || '' });
    setRoomDeptId(dept.id);
    setShowRoomForm(true);
  };

  const handleToggleRoomType = async (dept: TreeDepartment, room: TreeRoom) => {
    let message = '';
    if (room.room_type === 'warehouse') {
      message = `Вы уверены, что хотите вернуть '${room.name}' как помещение?\n\n⚠️ Все активы, размещённые в ячейках склада, будут привязаны к этому помещению (поле «Размещение» станет пустым). Структура склада будет удалена.`;
    } else {
      message = `Вы уверены, что хотите конвертировать '${room.name}' в склад?\n\nБудет автоматически создана структура: 5 стеллажей × 5 полок × 10 ячеек (250 ячеек). Активы из помещения будут перемещены в ячейки.`;
    }
    if (!(await confirm({ title: 'Изменить тип помещения?', message: message.replace(/\n+/g, ' '), confirmText: 'Продолжить' }))) return;

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/storage-addresses/rooms/${room.id}/toggle-type`, {
        method: 'PUT',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        let successMsg = data.message || 'Успешно';
        if (data.cells_created) successMsg += `\nСоздано ячеек: ${data.cells_created}`;
        if (data.assets_assigned) successMsg += `\nАктивов назначено: ${data.assets_assigned}`;
        if (data.rooms_assigned) successMsg += `\nАктивов привязано к помещению: ${data.rooms_assigned}`;
        if (data.debug) {
          successMsg += `\n\nDebug: ${JSON.stringify(data.debug, null, 2)}`;
        }
        toast.success(successMsg);
        fetchDepartments();
      } else {
        const err = await response.json().catch(() => ({}));
        toast.error(err.detail || 'Ошибка');
      }
    } catch (err: any) {
      toast.error(err.message || 'Ошибка соединения');
    }
  };

  return (
    <div className="space-y-6">
      {confirmModal}
      {/* Header */}
      {!inline && (
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            🏢 Размещения
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Подразделения, кабинеты, склады</p>
        </div>
      )}

      <div className="flex justify-end items-center mb-4">
        <button
          onClick={() => { setShowDeptForm(true); setEditingDept(null); setDeptFormData({ name: '', code: '', head: '', phone: '', email: '', location: '' }); }}
          className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition text-sm"
        >
          ➕ Добавить подразделение
        </button>
      </div>

      {showDeptForm && (
        <div className="bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg p-4 mb-4">
          <h3 className="font-medium text-gray-700 dark:text-gray-300 mb-3">{editingDept ? 'Редактировать подразделение' : 'Новое подразделение'}</h3>
          <div className="grid grid-cols-2 gap-3">
            <input type="text" placeholder="Название *" value={deptFormData.name} onChange={(e) => setDeptFormData({...deptFormData, name: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="text" placeholder="Код *" value={deptFormData.code} onChange={(e) => setDeptFormData({...deptFormData, code: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="text" placeholder="Руководитель" value={deptFormData.head} onChange={(e) => setDeptFormData({...deptFormData, head: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="text" placeholder="Телефон" value={deptFormData.phone} onChange={(e) => setDeptFormData({...deptFormData, phone: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="email" placeholder="Email" value={deptFormData.email} onChange={(e) => setDeptFormData({...deptFormData, email: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="text" placeholder="Местоположение" value={deptFormData.location} onChange={(e) => setDeptFormData({...deptFormData, location: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
          </div>
          <div className="flex gap-2 mt-3">
            <button onClick={editingDept ? handleUpdateDepartment : handleCreateDepartment} className="bg-brand-500 text-white px-4 py-1.5 rounded-card-sm text-sm hover:bg-brand-600 transition">{editingDept ? 'Сохранить' : 'Создать'}</button>
            <button onClick={() => { setShowDeptForm(false); setEditingDept(null); }} className="bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 px-4 py-1.5 rounded text-sm hover:bg-gray-400 dark:hover:bg-gray-500 transition">Отмена</button>
          </div>
        </div>
      )}

      <div className="mb-4">
        <input
          type="text"
          placeholder="Поиск подразделений..."
          value={deptSearch}
          onChange={(e) => { setDeptSearch(e.target.value); }}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg w-full text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
        />
      </div>

      {deptLoading ? (
        <div className="text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
      ) : deptTree.length === 0 ? (
        <div className="text-center py-8 text-gray-500 dark:text-gray-400">Нет подразделений</div>
      ) : (
        <div className="space-y-2">
          {deptTree.filter(d =>
            !deptSearch ||
            d.name.toLowerCase().includes(deptSearch.toLowerCase()) ||
            d.code.toLowerCase().includes(deptSearch.toLowerCase()) ||
            (d.head || '').toLowerCase().includes(deptSearch.toLowerCase()) ||
            (d.location || '').toLowerCase().includes(deptSearch.toLowerCase())
          ).map((dept) => {
            const isExpanded = expandedDepts.has(dept.id);
            const sortedRooms = [...(dept.rooms || [])].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
            return (
              <div key={dept.id} className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-gray-50 dark:bg-gray-750 hover:bg-gray-100 dark:hover:bg-gray-700 transition cursor-pointer" onClick={() => toggleDeptRooms(dept.id)}>
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    <span className="text-purple-600 dark:text-purple-400 text-sm flex-shrink-0">{isExpanded ? '▼' : '▶'}</span>
                    <span className="font-mono text-sm font-medium text-gray-900 dark:text-gray-100 flex-shrink-0 bg-purple-50 dark:bg-purple-900/30 px-2 py-0.5 rounded">{dept.code}</span>
                    <span className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{dept.name}</span>
                    <span className="text-sm text-gray-600 dark:text-gray-400 truncate hidden sm:inline">{dept.head || '—'}</span>
                    <span className="text-sm text-gray-500 dark:text-gray-400 truncate hidden md:inline">{dept.location || '—'}</span>
                    <span className="text-xs text-gray-400 dark:text-gray-500 flex-shrink-0 ml-auto hidden sm:inline">{sortedRooms.length} комн.</span>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0 ml-4">
                    <button
                      onClick={(e) => { e.stopPropagation(); setEditingDept(dept); setDeptFormData({ name: dept.name, code: dept.code, head: dept.head || '', phone: dept.phone || '', email: dept.email || '', location: dept.location || '' }); setShowDeptForm(true); }}
                      className="p-1.5 text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded transition"
                      title="Редактировать подразделение"
                    >
                      ✏️
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteDepartment(dept.id); }}
                      className="p-1.5 text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/30 rounded transition"
                      title="Удалить подразделение"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
                {isExpanded && (
                  <div className="px-4 py-3 bg-white dark:bg-gray-800 border-t border-gray-100 dark:border-gray-700">
                    <div className="flex justify-between items-center mb-3">
                      <span className="text-xs font-semibold text-purple-700 dark:text-purple-300 uppercase tracking-wide">Кабинеты подразделения {dept.name}</span>
                      <button
                        onClick={() => { setEditingRoom(null); setRoomFormData({ name: '', floor: '', building: '' }); setRoomDeptId(dept.id); setShowRoomForm(true); }}
                        className="bg-purple-600 text-white px-3 py-1.5 rounded text-xs font-medium hover:bg-purple-700 transition"
                      >
                        ➕ Добавить кабинет
                      </button>
                    </div>

                    {showRoomForm && roomDeptId === dept.id && !editingRoom && (
                      <div className="bg-purple-50 dark:bg-purple-900/30 border border-purple-200 dark:border-purple-700 rounded-lg p-3 mb-3">
                        <div className="text-xs font-semibold text-purple-800 dark:text-purple-300 mb-2">Новый кабинет</div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-2">
                          <input type="text" placeholder="Название *" value={roomFormData.name} onChange={(e) => setRoomFormData({...roomFormData, name: e.target.value})} className="px-3 py-1.5 border border-purple-300 dark:border-purple-600 rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                          <div className="flex flex-col gap-1">
                            <label className="text-xs text-purple-700 dark:text-purple-300 font-medium">Этаж</label>
                            <input type="text" placeholder="напр. 2" value={roomFormData.floor} onChange={(e) => setRoomFormData({...roomFormData, floor: e.target.value})} className="px-3 py-1.5 border border-purple-300 dark:border-purple-600 rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-xs text-purple-700 dark:text-purple-300 font-medium">Корпус / Здание</label>
                            <input type="text" placeholder="напр. Корп. А" value={roomFormData.building} onChange={(e) => setRoomFormData({...roomFormData, building: e.target.value})} className="px-3 py-1.5 border border-purple-300 dark:border-purple-600 rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={handleCreateRoom} className="bg-brand-500 text-white px-4 py-1.5 rounded-card-sm text-sm hover:bg-brand-600 transition">Добавить</button>
                          <button onClick={() => { setShowRoomForm(false); setEditingRoom(null); setRoomDeptId(null); setRoomFormData({ name: '', floor: '', building: '' }); }} className="bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 px-4 py-1.5 rounded text-sm hover:bg-gray-400 dark:hover:bg-gray-500 transition">Отмена</button>
                        </div>
                      </div>
                    )}

                    {editingRoom && roomDeptId === dept.id && (
                      <div className="bg-yellow-50 dark:bg-yellow-900/30 border border-yellow-200 dark:border-yellow-700 rounded-lg p-3 mb-3">
                        <div className="text-xs font-semibold text-yellow-800 dark:text-yellow-300 mb-2">Редактирование: {editingRoom.name}</div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-2">
                          <input type="text" placeholder="Название *" value={roomFormData.name} onChange={(e) => setRoomFormData({...roomFormData, name: e.target.value})} className="px-3 py-1.5 border border-yellow-300 dark:border-yellow-600 rounded text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                          <div className="flex flex-col gap-1">
                            <label className="text-xs text-yellow-700 dark:text-yellow-300 font-medium">Этаж</label>
                            <input type="text" placeholder="напр. 2" value={roomFormData.floor} onChange={(e) => setRoomFormData({...roomFormData, floor: e.target.value})} className="px-3 py-1.5 border border-yellow-300 dark:border-yellow-600 rounded text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-xs text-yellow-700 dark:text-yellow-300 font-medium">Корпус / Здание</label>
                            <input type="text" placeholder="напр. Корп. А" value={roomFormData.building} onChange={(e) => setRoomFormData({...roomFormData, building: e.target.value})} className="px-3 py-1.5 border border-yellow-300 dark:border-yellow-600 rounded text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={handleUpdateRoom} className="bg-brand-500 text-white px-4 py-1.5 rounded-card-sm text-sm hover:bg-brand-600 transition">Сохранить</button>
                          <button onClick={() => { setShowRoomForm(false); setEditingRoom(null); setRoomDeptId(null); setRoomFormData({ name: '', floor: '', building: '' }); }} className="bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 px-4 py-1.5 rounded text-sm hover:bg-gray-400 dark:hover:bg-gray-500 transition">Отмена</button>
                        </div>
                      </div>
                    )}

                    {sortedRooms.length === 0 ? (
                      <div className="text-center py-4 text-gray-400 text-sm">Нет кабинетов</div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {sortedRooms.map((room) => {
                          const isWarehouse = room.room_type === 'warehouse';
                          return (
                            <div key={room.id} className={`inline-flex items-center gap-1.5 rounded-full pl-3 pr-1 py-1 border ${
                              isWarehouse
                                ? 'bg-amber-50 dark:bg-amber-900/40 border-amber-200 dark:border-amber-700'
                                : 'bg-purple-50 dark:bg-purple-900/40 border-purple-200 dark:border-purple-700'
                            }`}>
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{room.name}</span>
                                {isWarehouse && <span className="text-xs text-amber-600 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/60 px-1.5 py-0.5 rounded-full">📦 Склад</span>}
                                {room.floor && <span className={`text-xs px-1.5 py-0.5 rounded-full ${isWarehouse ? 'text-amber-600 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/60' : 'text-purple-600 dark:text-purple-300 bg-purple-100 dark:bg-purple-900/60'}`}>Эт. {room.floor}</span>}
                                {room.building && <span className={`text-xs px-1.5 py-0.5 rounded-full ${isWarehouse ? 'text-amber-600 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/60' : 'text-purple-600 dark:text-purple-300 bg-purple-100 dark:bg-purple-900/60'}`}>Корп. {room.building}</span>}
                              </div>
                              <button
                                onClick={() => handleEditRoom(dept, room)}
                                className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded-full transition flex-shrink-0"
                                title="Редактировать"
                              >
                                ✏️
                              </button>
                              <button
                                onClick={() => handleToggleRoomType(dept, room)}
                                className="p-1 text-amber-600 hover:text-amber-900 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded-full transition flex-shrink-0"
                                title={room.room_type === 'warehouse' ? 'Вернуть как помещение' : 'Конвертировать в склад'}
                              >
                                {room.room_type === 'warehouse' ? '🏢' : '📦'}
                              </button>
                              <button
                                onClick={() => { setMoveRoomModal({open: true, room, deptId: dept.id}); setMoveTargetDept(null); }}
                                className="p-1 text-orange-600 hover:text-orange-900 hover:bg-orange-100 dark:hover:bg-orange-900/40 rounded-full transition flex-shrink-0"
                                title="Переместить в другое подразделение"
                              >
                                🚚
                              </button>
                              <button
                                onClick={() => handleDeleteRoom(room.id)}
                                className="p-1 text-red-600 hover:text-red-900 hover:bg-red-100 dark:hover:bg-red-900/40 rounded-full transition flex-shrink-0"
                                title="Удалить"
                              >
                                🗑️
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-lg">
        <h3 className="text-sm font-medium text-blue-900 dark:text-blue-300 mb-2">📋 Управление размещениями</h3>
        <p className="text-xs text-blue-700 dark:text-blue-400 mb-2">На странице активов используйте фильтры по подразделению и сотруднику для поиска. Для назначения актива используйте редактирование актива.</p>
        <p className="text-xs text-blue-700 dark:text-blue-400">Сотрудники, связанные с подразделением, автоматически отображаются при выборе этого подразделения.</p>
      </div>

      <Modal
        isOpen={moveRoomModal.open && !!moveRoomModal.room}
        onClose={() => { setMoveRoomModal({open: false, room: null, deptId: 0}); setMoveTargetDept(null); }}
        title="🚚 Переместить кабинет"
      >
        {moveRoomModal.room && (
          <>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Переместить кабинет {moveRoomModal.room.name}:
            </p>
            <select
              value={moveTargetDept || ''}
              onChange={(e) => setMoveTargetDept(Number(e.target.value))}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 mb-4"
            >
              <option value="">-- Выберите подразделение --</option>
              {deptTree.filter(d => d.id !== moveRoomModal.deptId).map(d => (
                <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
              ))}
            </select>
            <div className="flex gap-2 justify-end">
              <button
                onClick={handleMoveRoom}
                disabled={!moveTargetDept || moveLoading}
                className="bg-orange-600 text-white px-4 py-2 rounded-lg hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {moveLoading ? 'Перемещаю...' : 'Переместить'}
              </button>
              <button
                onClick={() => { setMoveRoomModal({open: false, room: null, deptId: 0}); setMoveTargetDept(null); }}
                className="bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 px-4 py-2 rounded-lg hover:bg-gray-400 dark:hover:bg-gray-500 transition"
              >
                Отмена
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};

export default PlacementsPage;