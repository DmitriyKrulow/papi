// frontend/src/hooks/useConfirm.tsx
import { useCallback, useRef, useState } from 'react';
import ConfirmationModal from '../components/common/ConfirmationModal';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  confirmVariant?: 'primary' | 'danger';
}

interface ConfirmState extends ConfirmOptions {
  open: boolean;
  isLoading?: boolean;
}

/**
 * Хук для показа стилизованного ConfirmationModal вместо нативного window.confirm().
 *
 * Использование:
 *   const { confirm, confirmModal } = useConfirm();
 *   ...
 *   if (!(await confirm({ title: 'Удалить?', message: '...', confirmVariant: 'danger' }))) return;
 *   ...
 *   return (<> ... {confirmModal} </>);
 */
export function useConfirm() {
  const [state, setState] = useState<ConfirmState>({ open: false, title: '', message: '' });
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    // Если предыдущее окно ещё открыто — завершаем его отменой.
    resolverRef.current?.(false);
    setState({ ...options, open: true });
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const handleConfirm = useCallback(() => {
    setState((s) => ({ ...s, open: false }));
    resolverRef.current?.(true);
    resolverRef.current = null;
  }, []);

  const handleCancel = useCallback(() => {
    setState((s) => ({ ...s, open: false }));
    resolverRef.current?.(false);
    resolverRef.current = null;
  }, []);

  const confirmModal = (
    <ConfirmationModal
      isOpen={state.open}
      title={state.title}
      message={state.message}
      confirmText={state.confirmText}
      cancelText={state.cancelText}
      confirmVariant={state.confirmVariant}
      isLoading={state.isLoading}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
    />
  );

  return { confirm, confirmModal };
}

export default useConfirm;
