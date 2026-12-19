import React from 'react';
import { Mail, X, Loader2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import toast from 'react-hot-toast';

const EmailVerificationBanner: React.FC = () => {
  const { user, token } = useAuth();
  const [sending, setSending] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);

  if (!user || user.email_verified || dismissed) {
    return null;
  }

  const handleSendEmail = async () => {
    if (!token) return;
    setSending(true);
    try {
      const response = await fetch('/api/email-verification/send', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      if (response.ok) {
        toast.success('Письмо с подтверждением отправлено');
      } else {
        const data = await response.json().catch(() => ({}));
        toast.error(data.detail || 'Не удалось отправить письмо');
      }
    } catch (err) {
      toast.error('Ошибка отправки письма');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-amber-50 dark:bg-amber-900/20 border-b border-amber-200 dark:border-amber-800 px-4 py-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Mail className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
              Email не подтверждён
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Подтвердите email для доступа ко всем разделам системы
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleSendEmail}
            disabled={sending}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm rounded-lg transition disabled:opacity-50 font-medium flex items-center gap-2"
          >
            {sending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Отправка...
              </>
            ) : (
              'Отправить письмо'
            )}
          </button>
          <button
            onClick={() => setDismissed(true)}
            className="p-1.5 text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/30 rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default EmailVerificationBanner;
