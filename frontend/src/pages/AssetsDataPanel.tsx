// frontend/src/pages/AssetsDataPanel.tsx
import { useRef, useState } from 'react';
import { Database, Download, Upload, FileSpreadsheet, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { useConfirm } from '../hooks/useConfirm';

interface ArchiveStats {
  tables?: number;
  files_restored?: number;
  deleted?: Record<string, number>;
}

const AssetsDataPanel: React.FC<{ inline?: boolean }> = ({ inline }) => {
  const { getToken } = useAuth();
  const { confirm, confirmModal } = useConfirm();

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [lastStats, setLastStats] = useState<ArchiveStats | null>(null);

  const archiveInputRef = useRef<HTMLInputElement>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const handleExportArchive = async () => {
    try {
      setExporting(true);
      const token = await getToken();
      const response = await fetch('/api/admin/data/export/archive', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.detail || 'Ошибка выгрузки архива');
      }

      const blob = await response.blob();
      downloadBlob(blob, `papi_archive_${new Date().toISOString().slice(0, 10)}.zip`);
      toast.success('Архив данных сформирован');
    } catch (err: any) {
      toast.error(err.message || 'Ошибка выгрузки архива');
    } finally {
      setExporting(false);
    }
  };

  const handleImportArchive = async (file: File) => {
    const ok = await confirm({
      title: 'Восстановить данные из архива?',
      message:
        'Текущие данные будут полностью заменены содержимым архива. ' +
        'Действие необратимо — сначала выгрузите резервную копию.',
      confirmText: 'Восстановить',
      confirmVariant: 'danger',
    });
    if (!ok) return;

    try {
      setImporting(true);
      const token = await getToken();
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/admin/data/import/archive', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || 'Ошибка восстановления из архива');
      }

      setLastStats(data.stats || null);
      toast.success(data.message || 'Данные восстановлены из архива');
    } catch (err: any) {
      toast.error(err.message || 'Ошибка восстановления из архива');
    } finally {
      setImporting(false);
      if (archiveInputRef.current) archiveInputRef.current.value = '';
    }
  };

  const handleRestoreFromExcel = async (file: File) => {
    const ok = await confirm({
      title: 'Восстановить активы из файла?',
      message: 'Существующие активы будут обновлены по инв. номеру, новые — добавлены. Другие данные не затронуты.',
      confirmText: 'Восстановить',
      confirmVariant: 'danger',
    });
    if (!ok) return;

    try {
      setRestoring(true);
      const token = await getToken();

      // Эндпоинт принимает сырое тело запроса (байты файла), а не multipart.
      const response = await fetch('/api/admin/assets/restore-from-excel', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': file.type || 'application/octet-stream',
        },
        body: file,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || 'Ошибка восстановления активов');
      }

      toast.success(
        `Активы обновлены: обновлено ${data.updated ?? 0}, создано ${data.created ?? 0}`
      );
    } catch (err: any) {
      toast.error(err.message || 'Ошибка восстановления активов');
    } finally {
      setRestoring(false);
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  };

  const busy = exporting || importing || restoring;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {confirmModal}

      {!inline && (
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
          <Database className="w-7 h-7 text-blue-600" />
          Данные для активов
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Полный архив системы: все таблицы в Excel и файлы документов.
        </p>
      </div>
      )}

      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
        <div className="flex gap-3">
          <AlertTriangle className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-blue-800 dark:text-blue-300">
            <p className="font-semibold mb-1">Что попадает в архив</p>
            <ul className="list-disc list-inside space-y-0.5">
              <li><span className="font-medium">data.xlsx</span> — по листу на каждую сущность: активы, помещения, пользователи, сотрудники и остальные таблицы</li>
              <li><span className="font-medium">фотоматериалы/</span> — файлы документов, привязанных к фотографиям активов</li>
              <li><span className="font-medium">документы/</span> — файлы из раздела «Документы»</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <button
          onClick={handleExportArchive}
          disabled={busy}
          className="flex flex-col items-start gap-2 p-5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-purple-400 dark:hover:border-purple-500 transition disabled:opacity-50 disabled:cursor-not-allowed text-left"
        >
          <Download className="w-6 h-6 text-purple-600" />
          <span className="font-semibold text-gray-900 dark:text-gray-100">
            {exporting ? 'Формирование…' : 'Экспорт всех данных'}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Скачать ZIP-архив со всеми данными системы
          </span>
        </button>

        <button
          onClick={() => archiveInputRef.current?.click()}
          disabled={busy}
          className="flex flex-col items-start gap-2 p-5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-red-400 dark:hover:border-red-500 transition disabled:opacity-50 disabled:cursor-not-allowed text-left"
        >
          <Upload className="w-6 h-6 text-red-600" />
          <span className="font-semibold text-gray-900 dark:text-gray-100">
            {importing ? 'Восстановление…' : 'Импорт всех данных'}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Полностью восстановить систему из ZIP-архива
          </span>
        </button>

        <button
          onClick={() => excelInputRef.current?.click()}
          disabled={busy}
          className="flex flex-col items-start gap-2 p-5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-amber-400 dark:hover:border-amber-500 transition disabled:opacity-50 disabled:cursor-not-allowed text-left"
        >
          <FileSpreadsheet className="w-6 h-6 text-amber-600" />
          <span className="font-semibold text-gray-900 dark:text-gray-100">
            {restoring ? 'Восстановление…' : 'Восстановить из файла экспорта активов'}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Загрузить Excel-файл экспорта активов
          </span>
        </button>
      </div>

      <input
        ref={archiveInputRef}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleImportArchive(file);
        }}
      />
      <input
        ref={excelInputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleRestoreFromExcel(file);
        }}
      />

      {lastStats && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-5">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
            Результат последнего импорта
          </h2>
          <div className="flex flex-wrap gap-6 text-sm">
            <div>
              <span className="text-gray-500 dark:text-gray-400">Таблиц:</span>{' '}
              <span className="font-medium text-gray-900 dark:text-gray-100">{lastStats.tables ?? 0}</span>
            </div>
            <div>
              <span className="text-gray-500 dark:text-gray-400">Файлов восстановлено:</span>{' '}
              <span className="font-medium text-gray-900 dark:text-gray-100">{lastStats.files_restored ?? 0}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AssetsDataPanel;