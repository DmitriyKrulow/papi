// frontend/src/components/common/ErrorState.tsx
import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
  className?: string;
  compact?: boolean;
}

/**
 * Блок ошибки с кнопкой "Повторить".
 * Используется вместо пустых состояний, когда данные не загрузились.
 */
const ErrorState: React.FC<ErrorStateProps> = ({
  message = 'Не удалось загрузить данные',
  onRetry,
  className = '',
  compact = false,
}) => {
  return (
    <div
      role="alert"
      className={`text-center ${compact ? 'py-6' : 'py-12'} ${className}`}
    >
      <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 mb-3">
        <AlertTriangle className="w-6 h-6 text-red-600 dark:text-red-400" />
      </div>
      <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition"
        >
          <RefreshCw className="w-4 h-4" />
          Повторить
        </button>
      )}
    </div>
  );
};

export default ErrorState;