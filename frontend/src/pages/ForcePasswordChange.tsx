import React from 'react';
import { Lock, AlertTriangle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useNavigate } from 'react-router-dom';

const ForcePasswordChange: React.FC = () => {
  const [formData, setFormData] = React.useState({ oldPassword: '', newPassword: '', confirmPassword: '' });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const { changePasswordAndRedirect } = useAuth();
  const navigate = useNavigate();

  const validate = () => {
    const newErrors: Record<string, string> = {};
    
    if (!formData.oldPassword) {
      newErrors.oldPassword = 'Обязательное поле';
    }
    
    if (!formData.newPassword) {
      newErrors.newPassword = 'Обязательное поле';
    } else if (formData.newPassword.length < 8) {
      newErrors.newPassword = 'Минимум 8 символов';
    } else if (!/[A-Z]/.test(formData.newPassword)) {
      newErrors.newPassword = 'Минимум одна заглавная буква';
    } else if (!/[0-9]/.test(formData.newPassword)) {
      newErrors.newPassword = 'Минимум одна цифра';
    } else if (!/[!@#$%^&*()_+\-=\[\]{};':"\|,.<>\/?`~]/.test(formData.newPassword)) {
      newErrors.newPassword = 'Минимум один спецсимвол (!@#$%^&* и т.д.)';
    }
    
    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Подтвердите пароль';
    } else if (formData.newPassword !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Пароли не совпадают';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    
    setSubmitting(true);
    try {
      await changePasswordAndRedirect(
        formData.oldPassword,
        formData.newPassword,
        () => navigate('/', { replace: true })
      );
    } catch (err) {
      console.error('Password change failed:', err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4">
      <div className="w-full max-w-md">
        {/* Alert header */}
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4 mb-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-amber-900 dark:text-amber-200">
                Требуется смена пароля
              </h2>
              <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                Срок действия вашего пароля истёк (более 60 дней). Пожалуйста, измените пароль для продолжения работы.
              </p>
            </div>
          </div>
        </div>

        {/* Password change form */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center gap-2 mb-6">
            <Lock className="w-5 h-5 text-gray-600 dark:text-gray-400" />
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">Новый пароль</h3>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
                Старый пароль
              </label>
              <input
                name="oldPassword"
                value={formData.oldPassword}
                onChange={handleChange}
                className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 border-gray-300 dark:border-gray-600"
                placeholder="Введите старый пароль"
                type="password"
              />
              {errors.oldPassword && (
                <p className="text-red-500 text-xs mt-1">{errors.oldPassword}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
                Новый пароль
              </label>
              <input
                name="newPassword"
                value={formData.newPassword}
                onChange={handleChange}
                className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 border-gray-300 dark:border-gray-600"
                placeholder="Введите новый пароль"
                type="password"
              />
              {errors.newPassword && (
                <p className="text-red-500 text-xs mt-1">{errors.newPassword}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
                Подтвердите новый пароль
              </label>
              <input
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleChange}
                className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 border-gray-300 dark:border-gray-600"
                placeholder="Повторите новый пароль"
                type="password"
              />
              {errors.confirmPassword && (
                <p className="text-red-500 text-xs mt-1">{errors.confirmPassword}</p>
              )}
            </div>

            {/* Password requirements */}
            <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3 text-xs text-gray-600 dark:text-gray-400 space-y-1">
              <p>• Минимум 8 символов</p>
              <p>• Минимум одна заглавная буква (A-Z)</p>
              <p>• Минимум одна цифра (0-9)</p>
              <p>• Минимум один спецсимвол (!@#$%^&* и т.д.)</p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition font-medium"
            >
              {submitting ? 'Изменение...' : 'Изменить пароль и продолжить'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ForcePasswordChange;
