// frontend/src/pages/AssetsImportExport.tsx
import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { Upload, Download, FileSpreadsheet, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

interface ImportResults {
  processed: number;
  updated: number;
  not_found: number;
  errors: string[];
}

const AssetsImportExport: React.FC = () => {
  const { getToken } = useAuth();
  const [importing, setImporting] = useState(false);
  const [importResults, setImportResults] = useState<ImportResults | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Скачивание шаблона
  const handleDownloadTemplate = async () => {
    try {
      const token = await getToken();
      if (!token) {
        toast.error('Необходима авторизация');
        return;
      }

      const response = await fetch('/api/admin/assets-import/template', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Ошибка при скачивании шаблона');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `assets_import_template_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast.success('Шаблон скачан');
    } catch (err: any) {
      toast.error(err.message || 'Ошибка при скачивании шаблона');
    }
  };

  // Импорт данных
  const handleImport = async (file: File) => {
    try {
      setImporting(true);
      setError(null);
      setImportResults(null);

      const token = await getToken();
      if (!token) {
        toast.error('Необходима авторизация');
        return;
      }

      const formData = new FormData();
      formData.append('file', file);
      formData.append('skip_errors', 'false');

      const response = await fetch('/api/admin/assets-import/import', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Ошибка при импорте');
      }

      const data = await response.json();
      setImportResults(data.results);

      if (data.status === 'error') {
        toast.error('Импорт завершён с ошибками. Проверьте детали ниже.');
      } else {
        toast.success(`Импорт завершён успешно! Обновлено: ${data.results.updated}`);
      }
    } catch (err: any) {
      setError(err.message || 'Ошибка при импорте');
      toast.error(err.message || 'Ошибка при импорте');
    } finally {
      setImporting(false);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.xlsx')) {
      toast.error('Поддерживаются только файлы Excel (.xlsx)');
      return;
    }

    handleImport(file);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 border border-gray-200 dark:border-gray-700">
        <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-2 flex items-center gap-2">
          <FileSpreadsheet className="w-6 h-6 text-blue-600" />
          Импорт/Экспорт активов
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
          Скачайте шаблон Excel, заполните данные ответственных и помещений, затем загрузите обратно.
        </p>

        {/* Инструкция */}
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 mb-6">
          <h3 className="font-semibold text-blue-900 dark:text-blue-100 mb-2">Как использовать:</h3>
          <ol className="list-decimal list-inside space-y-1 text-sm text-blue-800 dark:text-blue-200">
            <li>Нажмите <strong>"Скачать шаблон"</strong> — шаблон уже содержит все активы из базы</li>
            <li>Откройте файл в Excel</li>
            <li>На листе <strong>"Пользователи"</strong> посмотрите список пользователей системы (ответственные)</li>
            <li>На листе <strong>"Сотрудники"</strong> посмотрите список сотрудников (кому вручено имущество)</li>
            <li>На листе <strong>"Помещения"</strong> посмотрите список доступных комнат (название, этаж, здание, отдел)</li>
            <li>На листе <strong>"Активы"</strong> заполните столбцы:
              <ul className="list-disc list-inside mt-1 ml-4">
                <li><strong>Ответственный за хранение</strong> — выберите логин или ФИО пользователя из листа "Пользователи"</li>
                <li><strong>Сотрудник (вручено)</strong> — выберите сотрудника из листа "Сотрудники" (опционально)</li>
                <li><strong>Помещение: Название</strong> — название помещения из листа "Помещения" (например, "Кабинет 101")</li>
                <li><strong>Помещение: Этаж</strong> — этаж помещения из листа "Помещения"</li>
                <li><strong>Помещение: Здание</strong> — здание помещения из листа "Помещения"</li>
                <li><strong>Помещение: Отдел</strong> — отдел помещения из листа "Помещения"</li>
                <li><strong>Описание</strong> — произвольный текст; при импорте заменяет текущее описание актива</li>
              </ul>
              <p className="mt-1">Все 4 столбца помещения уже заполнены значениями из листа "Помещения" для каждого актива — при необходимости отредактируйте их. Для импорта достаточно совпадения названия, остальные столбцы помогают точно определить помещение при одинаковых названиях.</p>
            </li>
            <li>Нажмите <strong>"Загрузить файл"</strong> и выберите заполненный Excel</li>
          </ol>
        </div>

        {/* Кнопки */}
        <div className="flex flex-wrap gap-4 mb-6">
          <button
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-medium"
          >
            <Download className="w-5 h-5" />
            Скачать шаблон
          </button>

          <label className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium cursor-pointer">
            <Upload className="w-5 h-5" />
            Загрузить файл
            <input
              type="file"
              accept=".xlsx"
              onChange={onFileChange}
              className="hidden"
              disabled={importing}
            />
          </label>
        </div>

        {/* Индикатор загрузки */}
        {importing && (
          <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4 mb-6 flex items-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <div>
              <p className="font-medium text-gray-900 dark:text-gray-100">Импорт данных...</p>
              <p className="text-sm text-gray-600 dark:text-gray-400">Пожалуйста, подождите</p>
            </div>
          </div>
        )}

        {/* Ошибки */}
        {error && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 mb-6">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-red-900 dark:text-red-100">Ошибка импорта</p>
                <p className="text-sm text-red-800 dark:text-red-200 mt-1">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Результаты */}
        {importResults && (
          <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4">
            <div className="flex items-start gap-2 mb-4">
              <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-green-900 dark:text-green-100">Результаты импорта</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div className="bg-white dark:bg-gray-800 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{importResults.processed}</p>
                <p className="text-xs text-gray-600 dark:text-gray-400">Обработано</p>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-green-600">{importResults.updated}</p>
                <p className="text-xs text-gray-600 dark:text-gray-400">Обновлено</p>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-red-600">{importResults.not_found}</p>
                <p className="text-xs text-gray-600 dark:text-gray-400">Не найдено</p>
              </div>
            </div>

            {importResults.errors.length > 0 && (
              <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-3">
                <p className="font-medium text-yellow-900 dark:text-yellow-100 mb-2">Ошибки:</p>
                <ul className="space-y-1 text-sm text-yellow-800 dark:text-yellow-200 max-h-40 overflow-y-auto">
                  {importResults.errors.map((err, idx) => (
                    <li key={idx} className="flex items-start gap-1">
                      <span className="text-yellow-600">•</span>
                      <span>{err}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AssetsImportExport;
