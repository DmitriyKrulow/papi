// frontend/src/pages/EmployeesPage.tsx
import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { Search, X } from 'lucide-react';
import { useConfirm } from '../hooks/useConfirm';
import type { Employee } from '../types';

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

interface User {
  id: number;
  username: string;
  email: string;
  full_name?: string;
  phone?: string;
  max_user_id?: string;
  role: string;
  is_active: boolean;
  email_verified?: boolean;
  linked_employee_id?: number | null;
  linked_employee?: {
    id: number;
    full_name: string;
    position?: string;
    department?: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

interface EmployeeFormData {
  first_name: string;
  last_name: string;
  middle_name: string;
  department_id: number;
  room_id: number | null;
  user_id: number | null;
  position: string;
  phone: string;
  email: string;
  employee_number: string;
  max_user_id: string;
}

const EMPTY_EMP_FORM: EmployeeFormData = {
  first_name: '', last_name: '', middle_name: '', department_id: 0, room_id: null,
  user_id: null, position: '', phone: '', email: '', employee_number: '', max_user_id: ''
};

const EmployeesPage: React.FC<{ inline?: boolean }> = ({ inline }) => {
  const { confirm, confirmModal } = useConfirm();

  // Placements state (дерево подразделений нужно для выбора подразделения сотрудника)
  const [deptTree, setDeptTree] = useState<TreeDepartment[]>([]);

  // Employees state
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [empLoading, setEmpLoading] = useState(false);
  const [empSearch, setEmpSearch] = useState('');
  const [empDeptFilter, setEmpDeptFilter] = useState('');
  const [showEmpForm, setShowEmpForm] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [empFormData, setEmpFormData] = useState<EmployeeFormData>(EMPTY_EMP_FORM);
  // Поиск и раскрытие списка помещений для поля «Кабинет»
  const [roomSearch, setRoomSearch] = useState('');
  const [roomDropdownOpen, setRoomDropdownOpen] = useState(false);

  // Users state (для привязки сотрудника к учётной записи)
  const [users, setUsers] = useState<User[]>([]);

  const fetchDepartments = async () => {
    try {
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

  const fetchEmployees = async () => {
    try {
      setEmpLoading(true);
      const token = localStorage.getItem('token');
      const url = new URL('/api/admin/employees/', window.location.origin);
      if (empSearch) url.searchParams.set('search', empSearch);
      if (empDeptFilter) url.searchParams.set('department_id', String(empDeptFilter));
      const response = await fetch(url.toString(), {
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      setEmployees(data.items || []);
    } catch (err) {
      console.error(err);
      toast.error('Не удалось загрузить сотрудников');
    } finally {
      setEmpLoading(false);
    }
  };

  const fetchEmpOptions = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/employees/options', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      console.log('Emp options loaded:', data.length);
    } catch (err) {
      console.error(err);
      toast.error('Не удалось загрузить список сотрудников');
    }
  };

  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/users', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        if (response.status === 401) {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          window.location.href = '/login';
          return;
        }
        throw new Error(`Failed to fetch users: ${response.status}`);
      }

      const data = await response.json();
      setUsers(Array.isArray(data) ? data : data.items || []);
    } catch (err) {
      console.error(err);
      toast.error('Ошибка загрузки пользователей');
    }
  };

  useEffect(() => {
    fetchDepartments();
    fetchDeptOptions();
    fetchUsers();
    fetchEmployees();
    fetchEmpOptions();
  }, []);

  // Закрытие списка помещений при клике вне поля
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.room-search-container')) {
        setRoomDropdownOpen(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // Плоский список помещений с подразделениями (для поля «Кабинет» с поиском)
  const allRooms = useMemo(() => {
    const rooms: Array<{ id: number; name: string; fullName: string; departmentName: string }> = [];
    (deptTree || []).forEach(dept => {
      (dept.rooms || []).forEach(room => {
        let loc = room.name || '';
        if (room.floor) loc += ` - ${room.floor}`;
        if (room.building) loc += ` (${room.building})`;
        rooms.push({
          id: room.id,
          name: room.name || '',
          fullName: `${dept.name} - ${loc}`,
          departmentName: dept.name || '',
        });
      });
    });
    return rooms;
  }, [deptTree]);

  const selectedRoom = allRooms.find(r => r.id === empFormData.room_id) || null;
  const filteredRooms = roomSearch.trim()
    ? allRooms.filter(r => r.fullName.toLowerCase().includes(roomSearch.trim().toLowerCase()))
    : allRooms;

  // Employee handlers
  const handleCreateEmployee = async () => {
    if (!empFormData.first_name || !empFormData.last_name || !empFormData.department_id || empFormData.department_id === 0) {
      toast.error('Имя, фамилия и подразделение обязательны');
      return;
    }
    try {
      const token = localStorage.getItem('token');
      const body: Record<string, any> = {
        first_name: empFormData.first_name,
        last_name: empFormData.last_name,
        middle_name: empFormData.middle_name || undefined,
        department_id: empFormData.department_id,
        room_id: empFormData.room_id || undefined,
        position: empFormData.position || undefined,
        phone: empFormData.phone || undefined,
        email: empFormData.email || undefined,
        employee_number: empFormData.employee_number || undefined,
        max_user_id: empFormData.max_user_id || undefined,
      };
      if (empFormData.user_id) {
        body.user_id = empFormData.user_id;
      }
      const response = await fetch('/api/admin/employees', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.ok) {
        toast.success('Сотрудник создан');
        setShowEmpForm(false);
        setEmpFormData(EMPTY_EMP_FORM);
        fetchEmployees();
      } else {
        const data = await response.json();
        toast.error(data.detail || 'Ошибка создания');
      }
    } catch (err) {
      toast.error('Ошибка создания сотрудника');
    }
  };

  const handleUpdateEmployee = async () => {
    if (!editingEmp) return;
    try {
      const token = localStorage.getItem('token');
      const body: Record<string, any> = {
        first_name: empFormData.first_name,
        last_name: empFormData.last_name,
        middle_name: empFormData.middle_name || undefined,
        position: empFormData.position || undefined,
        phone: empFormData.phone || undefined,
        email: empFormData.email || undefined,
        employee_number: empFormData.employee_number || undefined,
        max_user_id: empFormData.max_user_id || undefined,
      };
      if (empFormData.department_id && empFormData.department_id !== 0) {
        body.department_id = empFormData.department_id;
      }
      // Кабинет отправляем всегда, чтобы можно было очистить значение
      body.room_id = empFormData.room_id || null;
      if (empFormData.user_id) {
        body.user_id = empFormData.user_id;
      }
      const response = await fetch(`/api/admin/employees/${editingEmp.id}`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.ok) {
        toast.success('Сотрудник обновлен');
        setShowEmpForm(false);
        setEditingEmp(null);
        fetchEmployees();
      } else {
        const data = await response.json();
        toast.error(data.detail || 'Ошибка обновления');
      }
    } catch (err) {
      toast.error('Ошибка обновления сотрудника');
    }
  };

  const handleDeleteEmployee = async (id: number) => {
    if (!(await confirm({ title: 'Удалить сотрудника?', message: 'Действие необратимо.', confirmText: 'Удалить', confirmVariant: 'danger' }))) return;
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/employees/${id}/`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (response.ok) {
        toast.success('Сотрудник удален');
        fetchEmployees();
      } else {
        toast.error('Ошибка удаления');
      }
    } catch (err) {
      toast.error('Ошибка удаления сотрудника');
    }
  };

  return (
    <div className="space-y-6">
      {confirmModal}
      {/* Header */}
      {!inline && (
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            👤 Сотрудники
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Кадровый учёт и привязка к активам</p>
        </div>
      )}

      <div className="flex justify-end items-center mb-4">
        <button
          onClick={() => { setShowEmpForm(true); setEditingEmp(null); setEmpFormData(EMPTY_EMP_FORM); setRoomSearch(''); setRoomDropdownOpen(false); }}
          className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition text-sm"
        >
          ➕ Добавить сотрудника
        </button>
      </div>

      {showEmpForm && (
        <div className="bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg p-4 mb-4">
          <h3 className="font-medium text-gray-700 dark:text-gray-300 mb-3">{editingEmp ? 'Редактировать сотрудника' : 'Новый сотрудник'}</h3>
          <div className="grid grid-cols-2 gap-3">
            <input type="text" placeholder="Фамилия *" value={empFormData.last_name} onChange={(e) => setEmpFormData({...empFormData, last_name: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="text" placeholder="Имя *" value={empFormData.first_name} onChange={(e) => setEmpFormData({...empFormData, first_name: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="text" placeholder="Отчество" value={empFormData.middle_name} onChange={(e) => setEmpFormData({...empFormData, middle_name: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <select value={empFormData.department_id} onChange={(e) => setEmpFormData({...empFormData, department_id: Number(e.target.value)})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100">
              <option value={0}>Выберите подразделение</option>
              {deptTree.map(d => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}
            </select>
            <div className="relative room-search-container">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  value={roomDropdownOpen ? roomSearch : (selectedRoom?.fullName || '')}
                  onChange={(e) => {
                    setRoomSearch(e.target.value);
                    setRoomDropdownOpen(true);
                    // Ручной ввод — сбрасываем выбранный кабинет
                    setEmpFormData(prev => ({ ...prev, room_id: null }));
                  }}
                  onFocus={() => { setRoomSearch(''); setRoomDropdownOpen(true); }}
                  placeholder="Кабинет (поиск по помещению)"
                  className="w-full pl-8 pr-8 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
                {selectedRoom && !roomDropdownOpen && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setEmpFormData(prev => ({ ...prev, room_id: null })); setRoomSearch(''); }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                    title="Очистить"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {roomDropdownOpen && (
                <div className="absolute z-50 mt-1 w-full max-h-60 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded shadow-lg">
                  {filteredRooms.length === 0 ? (
                    <div className="px-3 py-3 text-sm text-gray-500 dark:text-gray-400">
                      {roomSearch ? 'Ничего не найдено' : 'Нет доступных помещений'}
                    </div>
                  ) : (
                    filteredRooms.map(room => (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => {
                          setEmpFormData(prev => ({ ...prev, room_id: room.id }));
                          setRoomSearch('');
                          setRoomDropdownOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-sm hover:bg-blue-50 dark:hover:bg-gray-700 transition ${empFormData.room_id === room.id ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 font-medium' : 'text-gray-900 dark:text-gray-100'}`}
                      >
                        <div className="truncate">{room.fullName}</div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <select value={empFormData.user_id ?? ''} onChange={(e) => setEmpFormData({...empFormData, user_id: e.target.value ? Number(e.target.value) : null})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100">
              <option value="">Пользователь (необязательно)</option>
              {users.filter(u => u.is_active).map(u => <option key={u.id} value={u.id}>{u.full_name || u.username}</option>)}
            </select>
            <input type="text" placeholder="Должность" value={empFormData.position} onChange={(e) => setEmpFormData({...empFormData, position: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="text" placeholder="Телефон" value={empFormData.phone} onChange={(e) => setEmpFormData({...empFormData, phone: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="email" placeholder="Email" value={empFormData.email} onChange={(e) => setEmpFormData({...empFormData, email: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="text" placeholder="Табельный номер" value={empFormData.employee_number} onChange={(e) => setEmpFormData({...empFormData, employee_number: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
            <input type="text" placeholder="ID для MAX (уведомления)" value={empFormData.max_user_id} onChange={(e) => setEmpFormData({...empFormData, max_user_id: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
          </div>
          <div className="flex gap-2 mt-3">
            <button onClick={editingEmp ? handleUpdateEmployee : handleCreateEmployee} className="bg-brand-500 text-white px-4 py-1.5 rounded-card-sm text-sm hover:bg-brand-600 transition">{editingEmp ? 'Сохранить' : 'Создать'}</button>
            <button onClick={() => { setShowEmpForm(false); setEditingEmp(null); setRoomSearch(''); setRoomDropdownOpen(false); }} className="bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 px-4 py-1.5 rounded text-sm hover:bg-gray-400 dark:hover:bg-gray-500 transition">Отмена</button>
          </div>
        </div>
      )}

      <div className="flex gap-3 mb-4">
        <input
          type="text"
          placeholder="Поиск сотрудников..."
          value={empSearch}
          onChange={(e) => setEmpSearch(e.target.value)}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg flex-1 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
        />
        <select
          value={empDeptFilter}
          onChange={(e) => setEmpDeptFilter(e.target.value)}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
        >
          <option value="">Все подразделения</option>
          {deptTree.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>

      {empLoading ? (
        <div className="text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">ФИО</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Должность</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Подразделение</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Кабинет</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Телефон</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Email</th>
                <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Действия</th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
              {employees.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-4 text-center text-gray-500 dark:text-gray-400 text-sm">Нет сотрудников</td></tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-gray-50 dark:hover:bg-gray-750 transition">
                    <td className="px-4 py-2 text-sm text-gray-900 dark:text-gray-100">{emp.last_name} {emp.first_name}{emp.middle_name ? ` ${emp.middle_name}` : ''}</td>
                    <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">{emp.position || '—'}</td>
                    <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">{emp.department_name || emp.department_code || '—'}</td>
                    <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">{emp.room_name || '—'}</td>
                    <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">{emp.phone || '—'}</td>
                    <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">{emp.email || '—'}</td>
                    <td className="px-4 py-2 text-right text-sm">
                      <button onClick={() => { setEditingEmp(emp); setEmpFormData({ first_name: emp.first_name, last_name: emp.last_name, middle_name: emp.middle_name || '', department_id: emp.department_id || 0, room_id: emp.room_id ?? null, user_id: emp.user_id || null, position: emp.position || '', phone: emp.phone || '', email: emp.email || '', employee_number: emp.employee_number || '', max_user_id: emp.max_user_id || '' }); setRoomSearch(''); setRoomDropdownOpen(false); setShowEmpForm(true); }} className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 mr-3">✏️</button>
                      <button onClick={() => handleDeleteEmployee(emp.id)} className="text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300">🗑️</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-4 p-4 bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 rounded-lg">
        <h3 className="text-sm font-medium text-green-900 dark:text-green-300 mb-2">👤 Сотрудники и активы</h3>
        <p className="text-xs text-green-700 dark:text-green-400">Сотрудники могут быть назначены ответственными за активы. При назначении актива сотруднику его ФИО автоматически подтягивается из списка сотрудников подразделения.</p>
      </div>
    </div>
  );
};

export default EmployeesPage;