// frontend/src/components/common/Modal.tsx
import React, { useEffect } from 'react';

type ModalMaxWidth = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Необязательный заголовок. Если не передан — заголовок рендерится внутри children. */
  title?: React.ReactNode;
  maxWidth?: ModalMaxWidth;
  /** Закрывать по клику на подложку (по умолчанию — да). */
  closeOnBackdrop?: boolean;
  /** Закрывать по Escape (по умолчанию — да). */
  closeOnEscape?: boolean;
  children: React.ReactNode;
}

const MAX_WIDTH_CLASSES: Record<ModalMaxWidth, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
};

/**
 * Универсальное модальное окно с единообразной подложкой и панелью.
 * Заменяет повторяющуюся разметку «fixed inset-0 … + панель» в разных местах.
 */
const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  maxWidth = 'md',
  closeOnBackdrop = true,
  closeOnEscape = true,
  children,
}) => {
  useEffect(() => {
    if (!isOpen || !closeOnEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeOnEscape, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
      onClick={closeOnBackdrop ? onClose : undefined}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 w-full ${MAX_WIDTH_CLASSES[maxWidth]}`}
        onClick={(e) => e.stopPropagation()}
      >
        {title != null && (
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">{title}</h3>
        )}
        {children}
      </div>
    </div>
  );
};

export default Modal;
