// frontend/src/components/common/AccessDenied.tsx
import React from 'react';
import { XCircle } from 'lucide-react';

interface AccessDeniedProps {
  title?: string;
  message?: string;
}

/**
 * Экран «Доступ запрещён» по аналогии с разделом маркировки.
 * Показывается вместо содержимого раздела, когда у пользователя
 * нет прав (например, аккаунт ещё не активирован администратором).
 */
const AccessDenied: React.FC<AccessDeniedProps> = ({
  title = 'Доступ запрещён',
  message = 'У вас нет прав для доступа к этому разделу',
}) => {
  return (
    <div className="text-center py-12">
      <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
      <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-200 mb-2">{title}</h2>
      <p className="text-gray-600 dark:text-gray-400">{message}</p>
    </div>
  );
};

export default AccessDenied;
