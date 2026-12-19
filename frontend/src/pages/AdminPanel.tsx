// frontend/src/pages/AdminPanel.tsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useConfirm } from '../hooks/useConfirm';
import Modal from '../components/common/Modal';
import type { Department, Employee } from '../types';
import HttpSettingsPage from './HttpSettings';
import RfidKeysPage from './RfidKeysPage';
import HandoversPage from './HandoversPage';
import RegulatoryPage from './RegulatoryPage';

import AnalyticsPage from './AnalyticsPage';
import DisposalPage from './DisposalPage';
import SchedulePage from './SchedulePage';
import ReconciliationPage from './ReconciliationPage';
import RoomInventoryPrint from './RoomInventoryPrint';
import AssetsDataPanel from './AssetsDataPanel';
import AuditLog from './AuditLog';
import Warehouse from './Warehouse';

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

interface UserFormData {
  username: string;
  email: string;
  full_name: string;
  phone: string;
  max_user_id: string;
  role: string;
  is_active: boolean;
  linked_employee_id: number | null;
}

interface PasswordResetRequest {
  id: number;
  user_id: number;
  username: string;
  email: string;
  full_name?: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  admin_comment?: string;
}

interface PasswordResetData {
  password: string;
  confirmPassword: string;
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

interface EmployeeFormData {
  first_name: string;
  last_name: string;
  middle_name: string;
  department_id: number;
  user_id: number | null;
  position: string;
  phone: string;
  email: string;
  employee_number: string;
  max_user_id: string;
}

interface RoomFormData {
  name: string;
  floor: string;
  building: string;
}

type TabId = 'users' | 'placements' | 'employees' | 'password-requests' | 'notifications' | 'http-settings' | 'rfid-keys' | 'handovers' | 'analytics' | 'disposal' | 'schedule' | 'reconciliation' | 'regulatory' | 'inventory-prints' | 'assets-data' | 'warehouse' | 'audit';

interface NavSection {
  title: string;
  icon: string;
  items: { id: TabId; label: string; icon: string }[];
}

const navSections: NavSection[] = [
  {
    title: 'Управление',
    icon: '⚙️',
    items: [
      { id: 'users', label: 'Пользователи', icon: '👥' },
      { id: 'employees', label: 'Сотрудники', icon: '👤' },
      { id: 'placements', label: 'Размещения', icon: '🏢' },
      { id: 'inventory-prints', label: 'Описи', icon: '📋' },
      { id: 'assets-data', label: 'Данные для активов', icon: '🗄️' },
    ],
  },
  {
    title: 'Безопасность',
    icon: '🔒',
    items: [
      { id: 'password-requests', label: 'Заявки на сброс пароля', icon: '🔑' },
      { id: 'notifications', label: 'Уведомления', icon: '📧' },
      { id: 'http-settings', label: 'HTTPS', icon: '🔒' },
    ],
  },
  {
    title: 'Оборудование',
    icon: '📡',
    items: [
      { id: 'rfid-keys', label: 'RFID-сканеры', icon: '📡' },
      { id: 'handovers', label: 'Передачи', icon: '📦' },
    ],
  },
  {
    title: 'Отчёты',
    icon: '📊',
    items: [
      { id: 'analytics', label: 'Аналитика', icon: '📊' },
      { id: 'disposal', label: 'Списание', icon: '🗑️' },
      { id: 'schedule', label: 'Календарь', icon: '📅' },
      { id: 'reconciliation', label: 'Сверка', icon: '🔄' },
      { id: 'regulatory', label: 'Документы', icon: '📜' },
    ],
  },
  {
    title: 'Система',
    icon: '🖥️',
    items: [
      { id: 'warehouse', label: 'Склад', icon: '📦' },
      { id: 'audit', label: 'Журнал аудита', icon: '📋' },
    ],
  },
];

const AdminPanel: React.FC = () => {
  const navigate = useNavigate();
  const { confirm, confirmModal } = useConfirm();
  const [activeTab, setActiveTab] = useState<TabId>('users');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState<number | null>(null);
  const [updatingRole, setUpdatingRole] = useState<number | null>(null);
  const [viewingUser, setViewingUser] = useState<User | null>(null);
  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [showPasswordReset, setShowPasswordReset] = useState(false);
  const [passwordResetData, setPasswordResetData] = useState<PasswordResetData>({
    password: '', confirmPassword: ''
  });
  const [userFormData, setUserFormData] = useState<UserFormData>({
    username: '', email: '', full_name: '', phone: '', max_user_id: '', role: 'user', is_active: false, linked_employee_id: null
  });
  const [resettingPassword, setResettingPassword] = useState<number | null>(null);
  
  // Employee dropdown for user form
  const [allEmployees, setAllEmployees] = useState<Employee[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);

  // Placements state
  const [deptTree, setDeptTree] = useState<TreeDepartment[]>([]);
  const [deptLoading, setDeptLoading] = useState(false);
  const [deptSearch, setDeptSearch] = useState('');
  const [showDeptForm, setShowDeptForm] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptFormData, setDeptFormData] = useState<DepartmentFormData>({
    name: '', code: '', head: '', phone: '', email: '', location: ''
  });
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [empLoading, setEmpLoading] = useState(false);
  const [empSearch, setEmpSearch] = useState('');
  const [empDeptFilter, setEmpDeptFilter] = useState('');
  const [showEmpForm, setShowEmpForm] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [empFormData, setEmpFormData] = useState<EmployeeFormData>({
    first_name: '', last_name: '', middle_name: '', department_id: 0, user_id: null, position: '', phone: '', email: '', employee_number: '', max_user_id: ''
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

  // Password reset requests state
  const [passwordRequests, setPasswordRequests] = useState<PasswordResetRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsFilter, setRequestsFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  // Notifications state
  const [notifUsers, setNotifUsers] = useState<User[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<number[]>([]);
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifSending, setNotifSending] = useState(false);
  const [notifConfig, setNotifConfig] = useState<any>(null);
  const [notifSaving, setNotifSaving] = useState(false);
  const [notifSettings, setNotifSettings] = useState({
    smtp_host: '',
    smtp_port: 587,
    smtp_user: '',
    smtp_password: '',
    sender_email: '',
    system_name: 'PAPI Система',
    max_api_url: '',
    max_api_token: '',
    enable_email: true,
    enable_max: false,
  });

  // Test email state
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testEmailSubject, setTestEmailSubject] = useState('');
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{success: boolean; message: string} | null>(null);

  // Notifications functions (moved before useEffect)
  const fetchNotifUsers = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/notification-settings/users', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setNotifUsers(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchNotifConfig = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/notification-settings/config', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setNotifConfig(data);
        setNotifSettings({
          smtp_host: data.smtp_host || '',
          smtp_port: data.smtp_port || 587,
          smtp_user: data.smtp_user || '',
          smtp_password: '',
          sender_email: data.sender_email || '',
          system_name: data.system_name || 'PAPI Система',
          max_api_url: data.max_api_url || '',
          max_api_token: '',
          enable_email: data.enable_email,
          enable_max: data.enable_max,
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    if (activeTab === 'placements' || activeTab === 'employees') {
      fetchDepartments();
      fetchDeptOptions();
    }
    if (activeTab === 'employees') {
      fetchUsers();
      fetchEmployees();
      fetchEmpOptions();
    }
    if (activeTab === 'users') {
      fetchEmployeesForDropdown();
    }
    if (activeTab === 'password-requests') {
      fetchPasswordRequests();
    }
    if (activeTab === 'notifications') {
      fetchNotifUsers();
      fetchNotifConfig();
    }
  }, [activeTab]);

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

  const handleSaveNotifSettings = async () => {
    try {
      setNotifSaving(true);
      const token = localStorage.getItem('token');
      const response = await fetch('/api/notification-settings/config', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(notifSettings),
      });
      
      if (response.ok) {
        toast.success('Настройки уведомлений сохранены');
      } else {
        toast.error('Ошибка сохранения настроек');
      }
    } catch (err) {
      toast.error('Ошибка соединения');
    } finally {
      setNotifSaving(false);
    }
  };

  const handleSendNotification = async () => {
    if (!notifTitle || !notifMessage) {
      toast.error('Заполните заголовок и текст');
      return;
    }
    
    try {
      setNotifSending(true);
      const token = localStorage.getItem('token');
      const response = await fetch('/api/notification-settings/send', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_ids: selectedUsers,
          title: notifTitle,
          message: notifMessage,
          type: 'manual',
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        toast.success(data.message);
        setNotifTitle('');
        setNotifMessage('');
        setSelectedUsers([]);
      } else {
        const err = await response.json();
        toast.error(err.detail || 'Ошибка отправки');
      }
    } catch (err) {
      toast.error('Ошибка соединения');
    } finally {
      setNotifSending(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (!testEmailTo) {
      toast.error('Укажите email получателя');
      return;
    }
    
    try {
      setTestEmailSending(true);
      setTestEmailResult(null);
      const token = localStorage.getItem('token');
      const response = await fetch('/api/notification-settings/test-email', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to_email: testEmailTo,
          subject: testEmailSubject || 'Тестовое сообщение от сервиса сверок',
          message: 'Это тестовое сообщение, подтверждающее корректную настройку SMTP-сервера.\n\nЕсли вы получили это письмо — email-рассылка работает исправно.',
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        setTestEmailResult({ success: true, message: data.message });
        toast.success(data.message);
        setTestEmailTo('');
        setTestEmailSubject('');
      } else {
        const err = await response.json();
        setTestEmailResult({ success: false, message: err.detail || 'Ошибка отправки' });
        toast.error(err.detail || 'Ошибка отправки');
      }
    } catch (err) {
      setTestEmailResult({ success: false, message: 'Ошибка соединения' });
      toast.error('Ошибка соединения');
    } finally {
      setTestEmailSending(false);
    }
  };

  const toggleUserSelection = (userId: number) => {
    setSelectedUsers(prev => 
      prev.includes(userId) 
        ? prev.filter(id => id !== userId)
        : [...prev, userId]
    );
  };

  const selectAllUsers = () => {
    if (selectedUsers.length === notifUsers.length) {
      setSelectedUsers([]);
    } else {
      setSelectedUsers(notifUsers.map(u => u.id));
    }
  };

  const fetchUsers = async () => {
    try {
      setLoading(true);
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
      setError(null);
    } catch (err) {
      setError('Ошибка при загрузке пользователей');
      console.error(err);
      toast.error('Ошибка загрузки пользователей');
    } finally {
      setLoading(false);
    }
  };

  // Загрузка списка сотрудников для выпадающего списка в форме пользователя
  const fetchEmployeesForDropdown = async () => {
    try {
      setLoadingEmployees(true);
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/employees/', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      if (response.ok) {
        const data = await response.json();
        setAllEmployees(data.items || data);
      }
    } catch (err) {
      console.error('Failed to fetch employees for dropdown:', err);
    } finally {
      setLoadingEmployees(false);
    }
  };

  const handleDeleteUser = async (userId: number) => {
    if (!(await confirm({
      title: 'Удалить пользователя?',
      message: 'Вы уверены, что хотите удалить этого пользователя?',
      confirmText: 'Удалить',
      confirmVariant: 'danger',
    }))) {
      return;
    }

    try {
      setDeletingUser(userId);
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to delete user');
      }

      setUsers(users.filter(u => u.id !== userId));
      toast.success('Пользователь удален');
    } catch (err) {
      setError('Ошибка при удалении пользователя');
      console.error(err);
      toast.error('Ошибка удаления пользователя');
    } finally {
      setDeletingUser(null);
    }
  };

  const handleRoleChange = async (userId: number, newRole: string) => {
    try {
      setUpdatingRole(userId);
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/users/${userId}/role`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role: newRole }),
      });

      if (!response.ok) {
        throw new Error('Failed to update role');
      }

      setUsers(users.map(u => 
        u.id === userId ? { ...u, role: newRole } : u
      ));
      toast.success('Роль обновлена');
    } catch (err) {
      setError('Ошибка при изменении роли');
      console.error(err);
      toast.error('Ошибка изменения роли');
    } finally {
      setUpdatingRole(null);
    }
  };

  const handleEmailVerifiedChange = async (userId: number, newEmailVerified: boolean) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/users/${userId}/email-verified`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email_verified: newEmailVerified }),
      });

      if (!response.ok) {
        throw new Error('Failed to update email verified');
      }

      setUsers(users.map(u => 
        u.id === userId ? { ...u, email_verified: newEmailVerified } : u
      ));
      toast.success(newEmailVerified ? 'Email подтверждён' : 'Подтверждение email отменено');
    } catch (err) {
      setError('Ошибка при изменении статуса email');
      console.error(err);
      toast.error('Ошибка изменения статуса email');
    }
  };

  const handleViewUser = async (userId: number) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/users/${userId}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      if (response.ok) {
        const user = await response.json();
        setViewingUser(user);
      }
    } catch (err) {
      console.error(err);
      toast.error('Ошибка загрузки данных пользователя');
    }
  };

  const handleEditUser = async () => {
    if (!userFormData.username || !userFormData.email) {
      toast.error('Имя пользователя и email обязательны');
      return;
    }
    try {
      const token = localStorage.getItem('token');
      const url = editingUser ? `/api/admin/users/${editingUser.id}` : `/api/admin/users`;
      const method = editingUser ? 'PUT' : 'POST';
      const response = await fetch(url, {
        method,
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(userFormData),
      });
      if (response.ok) {
        toast.success('Пользователь обновлен');
        setShowUserForm(false);
        setEditingUser(null);
        fetchUsers();
      } else {
        const data = await response.json();
        toast.error(data.detail || 'Ошибка обновления');
      }
    } catch (err) {
      toast.error('Ошибка обновления пользователя');
    }
  };

  const handlePasswordReset = async (userId: number) => {
    if (passwordResetData.password.length < 6) {
      toast.error('Пароль должен быть не менее 6 символов');
      return;
    }
    if (passwordResetData.password !== passwordResetData.confirmPassword) {
      toast.error('Пароли не совпадают');
      return;
    }
    try {
      setResettingPassword(userId);
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/users/${userId}/password`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordResetData.password }),
      });
      if (response.ok) {
        toast.success('Пароль успешно сброшен');
        setShowPasswordReset(false);
        setPasswordResetData({ password: '', confirmPassword: '' });
      } else {
        const data = await response.json();
        toast.error(data.detail || 'Ошибка сброса пароля');
      }
    } catch (err) {
      toast.error('Ошибка сброса пароля');
    } finally {
      setResettingPassword(null);
    }
  };

  // Password reset request handlers
  const fetchPasswordRequests = async () => {
    try {
      setRequestsLoading(true);
      const token = localStorage.getItem('token');
      const response = await fetch('/api/admin/password-reset/requests', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (response.ok) {
        const data = await response.json();
        setPasswordRequests(Array.isArray(data) ? data : data.items || []);
      }
    } catch (err) {
      console.error('Failed to fetch password requests:', err);
    } finally {
      setRequestsLoading(false);
    }
  };

  const handlePasswordRequestAction = async (requestId: number, action: 'approve' | 'reject') => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/admin/password-reset/requests/${requestId}/${action}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (response.ok) {
        toast.success(action === 'approve' ? 'Заявка одобрена, пароль отправлен пользователю' : 'Заявка отклонена');
        fetchPasswordRequests();
      } else {
        toast.error('Ошибка обработки заявки');
      }
    } catch (err) {
      toast.error('Ошибка обработки заявки');
    }
  };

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
  const toggleDeptRooms = async (deptId: number) => {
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

  const findDeptInTree = (tree: TreeDepartment[], id: number): TreeDepartment | null => {
    for (const dept of tree) {
      if (dept.id === id) return dept;
      if (dept.rooms) {
        for (const room of dept.rooms) {
          if (room.id === id) return dept;
        }
      }
      const found = findDeptInTree(dept.rooms ? [] : [], id);
      if (found) return found;
    }
    return null;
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
        setEmpFormData({ first_name: '', last_name: '', middle_name: '', department_id: 0, user_id: null, position: '', phone: '', email: '', employee_number: '', max_user_id: '' });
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
    <div className="min-h-screen flex bg-gray-50 dark:bg-graphite-950">
      {confirmModal}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-20 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}
      <aside className={`fixed lg:static inset-y-0 left-0 z-30 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col transition-all duration-300 ${
        sidebarOpen ? 'w-64 translate-x-0' : 'w-64 -translate-x-full lg:translate-x-0 lg:w-0 overflow-hidden'
      }`}>
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">👑 Админ</h1>
          <button onClick={() => setSidebarOpen(false)} className="p-1.5 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition">✕</button>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-4">
          {navSections.map((section) => (
            <div key={section.title}>
              <div className="flex items-center gap-2 px-2 py-1.5 text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                <span>{section.icon}</span><span>{section.title}</span>
              </div>
              <div className="space-y-1 mt-1">
                {section.items.map((item) => {
                  const isActive = activeTab === item.id;
                  const hasPending = item.id === 'password-requests' && passwordRequests.filter(r => r.status === 'pending').length > 0;
                  return (
                    <button key={item.id} onClick={() => { setActiveTab(item.id); if (window.innerWidth < 1024) setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition ${
                        isActive ? 'bg-blue-600 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>
                      <span className="text-base">{item.icon}</span><span className="truncate">{item.label}</span>
                      {hasPending && !isActive && <span className="ml-auto bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full">{passwordRequests.filter(r => r.status === 'pending').length}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="p-3 border-t border-gray-200 dark:border-gray-700">
          <button onClick={() => navigate('/dashboard')} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition">
            <span>←</span><span>Назад в дашборд</span>
          </button>
        </div>
      </aside>
      <main className="flex-1 flex flex-col min-h-screen">
        <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-4 py-3 flex items-center gap-3">
          {!sidebarOpen && (
            <button onClick={() => setSidebarOpen(true)} className="p-2 text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition">☰</button>
          )}
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
              {(() => { for (const s of navSections) { const i = s.items.find(x => x.id === activeTab); if (i) return `${i.icon} ${i.label}`; } return 'Админ-панель'; })()}
            </h2>
          </div>
        </div>
        <div className="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {loading ? (
              <div className="text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
            ) : (
              <>
                
                {error && activeTab === 'users' && (
                  <div className="bg-red-100 dark:bg-red-900 border border-red-400 dark:border-red-700 text-red-700 dark:text-red-300 px-4 py-3 rounded mb-4">
                    ❌ {error}
                  </div>
                )}

            {activeTab === 'users' && (
              <>
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100">Пользователи системы</h2>
                  <button
                    onClick={() => { setEditingUser(null); setUserFormData({ username: '', email: '', full_name: '', phone: '', max_user_id: '', role: 'user', is_active: true, linked_employee_id: null }); setShowUserForm(true); setShowPasswordReset(false); }}
                    className="btn-primary-modern"
                  >
                    ➕ Создать пользователя
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-700">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">ID</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Имя пользователя</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Email</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">ФИО</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Сотрудник</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Роль</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Email</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Статус</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Действия</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                      {users.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-6 py-4 text-center text-gray-500 dark:text-gray-400">
                            Пользователей пока нет
                          </td>
                        </tr>
                      ) : (
                        users.map((user) => (
                          <tr key={user.id} className="hover:bg-gray-50 dark:hover:bg-gray-750 transition">
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{user.id}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">{user.username}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{user.email}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                              {user.full_name || '-'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                              {user.linked_employee ? (
                                <span className="text-gray-900 dark:text-gray-100">
                                  {user.linked_employee.full_name}
                                  {user.linked_employee.position && <span className="text-gray-400 dark:text-gray-500"> — {user.linked_employee.position}</span>}
                                </span>
                              ) : (
                                <span className="text-gray-400 dark:text-gray-600 italic">Не привязан</span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <select
                                value={user.role}
                                onChange={(e) => handleRoleChange(user.id, e.target.value)}
                                disabled={updatingRole === user.id}
                                className="px-2 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 disabled:opacity-50"
                              >
                                <option value="user">Пользователь</option>
                                <option value="admin">Администратор</option>
                                <option value="responsible">Ответственный</option>
                              </select>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <button
                                onClick={() => handleEmailVerifiedChange(user.id, !user.email_verified)}
                                className="flex items-center gap-1 hover:opacity-80 transition"
                                title={user.email_verified ? 'Email подтверждён (нажмите, чтобы отменить)' : 'Email не подтверждён (нажмите, чтобы подтвердить)'}
                              >
                                {user.email_verified ? (
                                  <span className="text-green-600 dark:text-green-400">
                                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                    </svg>
                                  </span>
                                ) : (
                                  <span className="text-red-600 dark:text-red-400">
                                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                                    </svg>
                                  </span>
                                )}
                              </button>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`px-2 py-1 text-xs rounded-full ${user.is_active ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300'}`}>
                                {user.is_active ? 'Активен' : 'Неактивен'}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                              <div className="flex justify-end gap-2">
                                <button onClick={() => handleViewUser(user.id)} className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300" title="Просмотреть">👁️</button>
                                <button onClick={() => { setEditingUser(user); setUserFormData({ username: user.username, email: user.email, full_name: user.full_name || '', phone: user.phone || '', max_user_id: user.max_user_id || '', role: user.role, is_active: user.is_active, linked_employee_id: user.linked_employee_id || null }); setShowUserForm(true); setShowPasswordReset(false); }} className="text-green-600 dark:text-green-400 hover:text-green-800 dark:hover:text-green-300" title="Редактировать">✏️</button>
                                <button onClick={() => { setEditingUser(user); setShowPasswordReset(true); setPasswordResetData({ password: '', confirmPassword: '' }); }} className="text-yellow-600 dark:text-yellow-400 hover:text-yellow-800 dark:hover:text-yellow-300" title="Сменить пароль">🔑</button>
                                <button onClick={() => handleDeleteUser(user.id)} disabled={deletingUser === user.id} className="text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300 disabled:opacity-50">{deletingUser === user.id ? '...' : '🗑️'}</button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {users.length > 0 && (
                  <div className="mt-4 text-sm text-gray-500 dark:text-gray-400">
                    Всего пользователей: {users.length}
                  </div>
                )}
              </>
            )}

            {showUserForm && activeTab === 'users' && (
              <div className="bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg p-4 mb-4">
                <h3 className="font-medium text-gray-700 dark:text-gray-300 mb-3">{editingUser ? 'Редактировать пользователя' : 'Новый пользователь'}</h3>
                {!showPasswordReset && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <input type="text" placeholder="Имя пользователя *" value={userFormData.username} onChange={(e) => setUserFormData({...userFormData, username: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                      <input type="email" placeholder="Email *" value={userFormData.email} onChange={(e) => setUserFormData({...userFormData, email: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                      <input type="text" placeholder="ФИО" value={userFormData.full_name} onChange={(e) => setUserFormData({...userFormData, full_name: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                      <input type="text" placeholder="Телефон" value={userFormData.phone} onChange={(e) => setUserFormData({...userFormData, phone: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                      <input type="text" placeholder="MAX ID (для уведомлений)" value={userFormData.max_user_id || ''} onChange={(e) => setUserFormData({...userFormData, max_user_id: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                      <select
                        value={userFormData.linked_employee_id || ''}
                        onChange={(e) => setUserFormData({...userFormData, linked_employee_id: e.target.value ? Number(e.target.value) : null})}
                        className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                      >
                        <option value="">— Не привязан к сотруднику —</option>
                        {loadingEmployees ? (
                          <option value="" disabled>Загрузка...</option>
                        ) : (
                          allEmployees.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.last_name} {emp.first_name} — {emp.position || 'Без должности'} ({emp.department?.name || 'Без подразделения'})
                            </option>
                          ))
                        )}
                      </select>
                      <select value={userFormData.role} onChange={(e) => setUserFormData({...userFormData, role: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100">
                        <option value="user">Пользователь</option>
                        <option value="admin">Администратор</option>
                        <option value="responsible">Ответственный</option>
                      </select>
                      <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                        <input type="checkbox" checked={userFormData.is_active} onChange={(e) => setUserFormData({...userFormData, is_active: e.target.checked})} className="rounded" />
                        {userFormData.is_active ? '✅ Активен' : '❌ Неактивен'}
                      </label>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button onClick={handleEditUser} className="bg-brand-500 text-white px-4 py-1.5 rounded-card-sm text-sm hover:bg-brand-600 transition">Сохранить</button>
                      <button onClick={() => { setShowUserForm(false); setEditingUser(null); }} className="bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 px-4 py-1.5 rounded text-sm hover:bg-gray-400 dark:hover:bg-gray-500 transition">Отмена</button>
                    </div>
                  </>
                )}
              </div>
            )}

            {showPasswordReset && editingUser && (
              <div className="bg-yellow-50 dark:bg-yellow-900/30 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 mb-4">
                <h3 className="font-medium text-yellow-900 dark:text-yellow-300 mb-3">🔑 Сброс пароля для {editingUser.username}</h3>
                <div className="grid grid-cols-2 gap-3">
                  <input type="password" placeholder="Новый пароль (мин. 6 символов)" value={passwordResetData.password} onChange={(e) => setPasswordResetData({...passwordResetData, password: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                  <input type="password" placeholder="Подтвердите пароль" value={passwordResetData.confirmPassword} onChange={(e) => setPasswordResetData({...passwordResetData, confirmPassword: e.target.value})} className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
                </div>
                <div className="flex gap-2 mt-3">
                  <button onClick={() => handlePasswordReset(editingUser.id)} disabled={resettingPassword === editingUser.id} className="bg-yellow-600 text-white px-4 py-1.5 rounded text-sm hover:bg-yellow-700 transition disabled:opacity-50">{resettingPassword === editingUser.id ? '...' : 'Сбросить пароль'}</button>
                  <button onClick={() => setShowPasswordReset(false)} className="bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 px-4 py-1.5 rounded text-sm hover:bg-gray-400 dark:hover:bg-gray-500 transition">Отмена</button>
                </div>
              </div>
            )}

            {viewingUser && activeTab === 'users' && (
              <div className="bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg p-4 mb-4">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-medium text-gray-700 dark:text-gray-300">👤 Информация о пользователе</h3>
                  <button onClick={() => setViewingUser(null)} className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 text-xl">&times;</button>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-xs text-gray-500 dark:text-gray-400">ID</span>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{viewingUser.id}</p>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500 dark:text-gray-400">Имя пользователя</span>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{viewingUser.username}</p>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500 dark:text-gray-400">Email</span>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{viewingUser.email}</p>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500 dark:text-gray-400">ФИО</span>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{viewingUser.full_name || '—'}</p>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500 dark:text-gray-400">Телефон</span>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{viewingUser.phone || '—'}</p>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500 dark:text-gray-400">MAX ID</span>
                    <p className="text-sm font-medium text-blue-600 dark:text-blue-400">{viewingUser.max_user_id || '—'}</p>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500 dark:text-gray-400">Роль</span>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{viewingUser.role === 'admin' ? 'Администратор' : viewingUser.role === 'responsible' ? 'Ответственный' : 'Пользователь'}</p>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500 dark:text-gray-400">Статус</span>
                    <p className="text-sm font-medium">
                      <span className={`px-2 py-0.5 text-xs rounded-full ${viewingUser.is_active ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300'}`}>
                        {viewingUser.is_active ? 'Активен' : 'Неактивен'}
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500 dark:text-gray-400">Дата регистрации</span>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{viewingUser.created_at ? new Date(viewingUser.created_at).toLocaleDateString('ru-RU') : '—'}</p>
                  </div>
                </div>
                <div className="flex gap-2 mt-4">
                  <button onClick={() => { setViewingUser(null); setEditingUser(viewingUser); setUserFormData({ username: viewingUser.username, email: viewingUser.email, full_name: viewingUser.full_name || '', phone: viewingUser.phone || '', max_user_id: viewingUser.max_user_id || '', role: viewingUser.role, is_active: viewingUser.is_active, linked_employee_id: viewingUser.linked_employee_id || null }); setShowUserForm(true); setShowPasswordReset(false); }} className="bg-green-600 text-white px-3 py-1.5 rounded text-sm hover:bg-green-700 transition">✏️ Редактировать</button>
                  <button onClick={() => { setViewingUser(null); setEditingUser(viewingUser); setShowPasswordReset(true); setPasswordResetData({ password: '', confirmPassword: '' }); }} className="bg-yellow-600 text-white px-3 py-1.5 rounded text-sm hover:bg-yellow-700 transition">🔑 Сменить пароль</button>
                </div>
              </div>
            )}

            {activeTab === 'placements' && (
              <>
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100">Подразделения и размещения</h2>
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
              </>
            )}

            {activeTab === 'employees' && (
              <>
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100">Сотрудники</h2>
                  <button
                    onClick={() => { setShowEmpForm(true); setEditingEmp(null); setEmpFormData({ first_name: '', last_name: '', middle_name: '', department_id: 0, user_id: null, position: '', phone: '', email: '', employee_number: '', max_user_id: '' }); }}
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
                      <button onClick={() => { setShowEmpForm(false); setEditingEmp(null); }} className="bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 px-4 py-1.5 rounded text-sm hover:bg-gray-400 dark:hover:bg-gray-500 transition">Отмена</button>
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
                          <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Телефон</th>
                          <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Email</th>
                          <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Действия</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                        {employees.length === 0 ? (
                          <tr><td colSpan={6} className="px-4 py-4 text-center text-gray-500 dark:text-gray-400 text-sm">Нет сотрудников</td></tr>
                        ) : (
                          employees.map((emp) => (
                            <tr key={emp.id} className="hover:bg-gray-50 dark:hover:bg-gray-750 transition">
                              <td className="px-4 py-2 text-sm text-gray-900 dark:text-gray-100">{emp.last_name} {emp.first_name}{emp.middle_name ? ` ${emp.middle_name}` : ''}</td>
                              <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">{emp.position || '—'}</td>
                              <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">{emp.department_name || emp.department_code || '—'}</td>
                              <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">{emp.phone || '—'}</td>
                              <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">{emp.email || '—'}</td>
                              <td className="px-4 py-2 text-right text-sm">
                                <button onClick={() => { setEditingEmp(emp); setEmpFormData({ first_name: emp.first_name, last_name: emp.last_name, middle_name: emp.middle_name || '', department_id: emp.department_id || 0, user_id: emp.user_id || null, position: emp.position || '', phone: emp.phone || '', email: emp.email || '', employee_number: emp.employee_number || '', max_user_id: emp.max_user_id || '' }); setShowEmpForm(true); }} className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 mr-3">✏️</button>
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
              </>
            )}

            {activeTab === 'password-requests' && (
              <>
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100">🔑 Заявки на сброс пароля</h2>
                  <button
                    onClick={fetchPasswordRequests}
                    disabled={requestsLoading}
                    className="bg-brand-500 text-white px-4 py-2 rounded-card-sm hover:bg-brand-600 transition text-sm disabled:opacity-50"
                  >
                    {requestsLoading ? 'Загрузка...' : '🔄 Обновить'}
                  </button>
                </div>

                {/* Filter buttons */}
                <div className="flex gap-2 mb-4">
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((filter) => {
                    const labels = { all: 'Все', pending: 'Ожидают', approved: 'Одобреные', rejected: 'Отклонённые' };
                    const counts = {
                      all: passwordRequests.length,
                      pending: passwordRequests.filter(r => r.status === 'pending').length,
                      approved: passwordRequests.filter(r => r.status === 'approved').length,
                      rejected: passwordRequests.filter(r => r.status === 'rejected').length,
                    };
                    return (
                      <button
                        key={filter}
                        onClick={() => setRequestsFilter(filter)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                          requestsFilter === filter
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'
                        }`}
                      >
                        {labels[filter]} ({counts[filter]})
                      </button>
                    );
                  })}
                </div>

                {requestsLoading ? (
                  <div className="text-center py-8 text-gray-500 dark:text-gray-400">Загрузка заявок...</div>
                ) : passwordRequests.filter(r => requestsFilter === 'all' || r.status === requestsFilter).length === 0 ? (
                  <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                    {requestsFilter === 'all' ? 'Заявок пока нет' : 'Нет заявок с таким статусом'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {passwordRequests
                      .filter(r => requestsFilter === 'all' || r.status === requestsFilter)
                      .sort((a, b) => {
                        const order = { pending: 0, approved: 1, rejected: 2 };
                        return order[a.status] - order[b.status];
                      })
                      .map((req) => {
                        const statusMap = {
                          pending: { text: 'Ожидает', class: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300' },
                          approved: { text: 'Одобрен', class: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' },
                          rejected: { text: 'Отклонён', class: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300' },
                        };
                        const status = statusMap[req.status];
                        return (
                          <div key={req.id} className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 hover:shadow-md transition">
                            <div className="flex justify-between items-start mb-2">
                              <div>
                                <h3 className="font-medium text-gray-900 dark:text-gray-100">{req.username}</h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                  {req.full_name && <span>{req.full_name} | </span>}
                                  {req.email && <span>{req.email} | </span>}
                                  {new Date(req.created_at).toLocaleString('ru-RU')}
                                </p>
                              </div>
                              <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${status.class}`}>
                                {status.text}
                              </span>
                            </div>
                            <div className="bg-gray-50 dark:bg-gray-700 rounded p-2 mb-3">
                              <p className="text-sm text-gray-700 dark:text-gray-300">{req.reason}</p>
                            </div>
                            {req.status === 'pending' && (
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handlePasswordRequestAction(req.id, 'approve')}
                                  className="bg-green-600 text-white px-3 py-1.5 rounded text-xs font-medium hover:bg-green-700 transition"
                                >
                                  ✅ Одобрить
                                </button>
                                <button
                                  onClick={() => handlePasswordRequestAction(req.id, 'reject')}
                                  className="bg-red-600 text-white px-3 py-1.5 rounded text-xs font-medium hover:bg-red-700 transition"
                                >
                                  ❌ Отклонить
                                </button>
                              </div>
                            )}
                            {req.admin_comment && (
                              <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                                💬 {req.admin_comment}
                              </p>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </>
            )}

            {activeTab === 'notifications' && (
              <>
                {/* Settings */}
                <div className="card-modern p-5 mb-6">
                  <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-4">⚙️ Настройки уведомлений</h2>
                  
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={notifSettings.enable_email}
                        onChange={(e) => setNotifSettings({...notifSettings, enable_email: e.target.checked})}
                        className="rounded"
                      />
                      <span className="text-sm text-gray-700 dark:text-gray-300">Включить email</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={notifSettings.enable_max}
                        onChange={(e) => setNotifSettings({...notifSettings, enable_max: e.target.checked})}
                        className="rounded"
                      />
                      <span className="text-sm text-gray-700 dark:text-gray-300">Включить MAX chat</span>
                    </label>
                  </div>

                  <h3 className="font-medium text-gray-700 dark:text-gray-300 mb-2">SMTP (Email)</h3>
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <input
                      type="text"
                      placeholder="SMTP хост (smtp.gmail.com)"
                      value={notifSettings.smtp_host}
                      onChange={(e) => setNotifSettings({...notifSettings, smtp_host: e.target.value})}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                    <input
                      type="number"
                      placeholder="Порт"
                      value={notifSettings.smtp_port}
                      onChange={(e) => setNotifSettings({...notifSettings, smtp_port: parseInt(e.target.value)})}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                    <input
                      type="text"
                      placeholder="Логин SMTP"
                      value={notifSettings.smtp_user}
                      onChange={(e) => setNotifSettings({...notifSettings, smtp_user: e.target.value})}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                    <input
                      type="password"
                      placeholder="Пароль SMTP (оставьте пустым, чтобы не менять)"
                      value={notifSettings.smtp_password}
                      onChange={(e) => setNotifSettings({...notifSettings, smtp_password: e.target.value})}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                    <input
                      type="email"
                      placeholder="Отправитель (noreply@company.com)"
                      value={notifSettings.sender_email}
                      onChange={(e) => setNotifSettings({...notifSettings, sender_email: e.target.value})}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                    <input
                      type="text"
                      placeholder="Название системы (отображается как: Название <email>)"
                      value={notifSettings.system_name}
                      onChange={(e) => setNotifSettings({...notifSettings, system_name: e.target.value})}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                  </div>

                  {/* Test Email */}
                  <div className="mt-6 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
                    <h3 className="font-medium text-green-800 dark:text-green-200 mb-3">📧 Тестовое email-сообщение</h3>
                    <div className="space-y-3">
                      <input
                        type="email"
                        placeholder="Email получателя (любой адрес)"
                        value={testEmailTo}
                        onChange={(e) => setTestEmailTo(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="Тема (опционально)"
                          value={testEmailSubject}
                          onChange={(e) => setTestEmailSubject(e.target.value)}
                          className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                        />
                        <button
                          onClick={handleSendTestEmail}
                          disabled={testEmailSending || !testEmailTo}
                          className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          {testEmailSending ? 'Отправка...' : '📨 Отправить тест'}
                        </button>
                      </div>
                      {testEmailResult && (
                        <p className={`text-sm ${testEmailResult.success ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}`}>
                          {testEmailResult.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <h3 className="font-medium text-gray-700 dark:text-gray-300 mb-2">MAX chat</h3>
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <input
                      type="text"
                      placeholder="API URL (http://localhost:8080/api/notify)"
                      value={notifSettings.max_api_url}
                      onChange={(e) => setNotifSettings({...notifSettings, max_api_url: e.target.value})}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 col-span-2"
                    />
                    <input
                      type="password"
                      placeholder="API токен MAX"
                      value={notifSettings.max_api_token}
                      onChange={(e) => setNotifSettings({...notifSettings, max_api_token: e.target.value})}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 col-span-2"
                    />
                  </div>

                  <button
                    onClick={handleSaveNotifSettings}
                    disabled={notifSaving}
                    className="bg-brand-500 text-white px-4 py-2 rounded-card-sm hover:bg-brand-600 transition disabled:opacity-50"
                  >
                    {notifSaving ? 'Сохранение...' : '💾 Сохранить настройки'}
                  </button>
                </div>

                {/* Send Notification */}
                <div className="card-modern p-5 mb-6">
                  <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-4">📤 Отправить уведомление</h2>
                  
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <input
                      type="text"
                      placeholder="Заголовок"
                      value={notifTitle}
                      onChange={(e) => setNotifTitle(e.target.value)}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                    <input
                      type="text"
                      placeholder="Текст сообщения"
                      value={notifMessage}
                      onChange={(e) => setNotifMessage(e.target.value)}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                  </div>

                  {/* User selection */}
                  <div className="mb-4">
                    <div className="flex justify-between items-center mb-2">
                      <h3 className="font-medium text-gray-700 dark:text-gray-300">Выберите пользователей</h3>
                      <button
                        onClick={selectAllUsers}
                        className="text-sm text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300"
                      >
                        {selectedUsers.length === notifUsers.length ? 'Отменить выбор' : 'Выбрать всех'}
                      </button>
                    </div>
                    
                    <div className="max-h-48 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded p-2">
                      {notifUsers.map(user => (
                        <label
                          key={user.id}
                          className="flex items-center gap-2 p-2 hover:bg-gray-50 dark:hover:bg-gray-700 rounded cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedUsers.includes(user.id)}
                            onChange={() => toggleUserSelection(user.id)}
                            className="rounded"
                          />
                          <span className="text-sm text-gray-700 dark:text-gray-300">
                            {user.full_name || user.username} ({user.email})
                            {user.max_user_id && <span className="text-xs text-blue-600 dark:text-blue-400 ml-2">[MAX]</span>}
                          </span>
                        </label>
                      ))}
                    </div>
                    
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                      Выбрано: {selectedUsers.length} из {notifUsers.length}
                    </p>
                  </div>

                  <button
                    onClick={handleSendNotification}
                    disabled={notifSending || selectedUsers.length === 0}
                    className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 transition disabled:opacity-50"
                  >
                    {notifSending ? 'Отправка...' : `📤 Отправить (${selectedUsers.length} получателей)`}
                  </button>
                </div>

                {/* Info */}
                <div className="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                  <h3 className="text-lg font-medium text-blue-900 dark:text-blue-300 mb-2">ℹ️ Как использовать</h3>
                  <ul className="list-disc list-inside text-sm text-blue-700 dark:text-blue-400 space-y-1">
                    <li>Настройте SMTP для отправки email уведомлений</li>
                    <li>Настройте MAX chat API для отправки в мессенджер</li>
                    <li>Для каждого пользователя укажите <strong>MAX ID</strong> в профиле пользователя</li>
                    <li>Выберите пользователей из списка или выберите всех</li>
                    <li>Введите заголовок и текст сообщения</li>
                    <li>Нажмите "Отправить"</li>
                  </ul>
                </div>
              </>
            )}

            <div className="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
              <h3 className="text-lg font-medium text-blue-900 dark:text-blue-300 mb-2">ℹ️ Информация</h3>
              <ul className="list-disc list-inside text-sm text-blue-700 dark:text-blue-400 space-y-1">
                <li>Здесь вы можете управлять пользователями, подразделениями и сотрудниками</li>
                <li>Подразделения используются для размещения активов</li>
                <li>Сотрудники могут быть назначены ответственными за активы</li>
              </ul>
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
            </>
          )}

          {/* HTTPS Settings Tab */}
          {activeTab === 'http-settings' && <HttpSettingsPage />}
          {activeTab === 'rfid-keys' && <RfidKeysPage />}
          {activeTab === 'handovers' && <HandoversPage />}
          {activeTab === 'analytics' && <AnalyticsPage />}
          {activeTab === 'disposal' && <DisposalPage />}
          {activeTab === 'schedule' && <SchedulePage />}
          {activeTab === 'reconciliation' && <ReconciliationPage />}
          {activeTab === 'regulatory' && <RegulatoryPage />}
          {activeTab === 'inventory-prints' && <RoomInventoryPrint />}
          {activeTab === 'assets-data' && <AssetsDataPanel />}
          {activeTab === 'warehouse' && <Warehouse />}
          {activeTab === 'audit' && <AuditLog />}
          </div>
      </main>
    </div>
  );
};

export default AdminPanel;
