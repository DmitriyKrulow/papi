// frontend/src/pages/UsersPage.tsx
import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useConfirm } from '../hooks/useConfirm';
import type { Employee } from '../types';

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

interface PasswordResetData {
  password: string;
  confirmPassword: string;
}

const UsersPage: React.FC<{ inline?: boolean }> = ({ inline }) => {
  const { confirm, confirmModal } = useConfirm();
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

  useEffect(() => {
    fetchUsers();
    fetchEmployeesForDropdown();
  }, []);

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

  return (
    <div className="space-y-6">
      {confirmModal}
      {!inline && (
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            👥 Пользователи
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Управление учётными записями и ролями
          </p>
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
      ) : (
        <>
          {error && (
            <div className="bg-red-100 dark:bg-red-900 border border-red-400 dark:border-red-700 text-red-700 dark:text-red-300 px-4 py-3 rounded">
              ❌ {error}
            </div>
          )}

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

          {showUserForm && (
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
                            {emp.last_name} {emp.first_name} — {emp.position || 'Без должности'} ({emp.department_name || 'Без подразделения'})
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

          {viewingUser && (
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
        </>
      )}
    </div>
  );
};

export default UsersPage;
