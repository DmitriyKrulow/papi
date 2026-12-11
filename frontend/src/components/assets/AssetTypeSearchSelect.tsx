// frontend/src/components/assets/AssetTypeSearchSelect.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AssetTypeConfig } from '../../types';

interface AssetTypeSearchSelectProps {
  types: AssetTypeConfig[];
  value: string;
  onChange: (code: string) => void;
  placeholder?: string;
  /**
   * Если задано — в списке появляется пункт сброса выбора (например «Все типы»
   * или «Не выбран»), а при пустом значении в поле отображается эта надпись.
   */
  emptyLabel?: string;
  /** Классы поля ввода (переопределяют стандартные отступы/размер) */
  inputClassName?: string;
}

const DEFAULT_INPUT_CLASS =
  'w-full px-4 py-2 pr-8 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent';

/**
 * Селект типа актива с возможностью ввода для поиска.
 * Список типов всегда отсортирован по алфавиту; при вводе текста
 * показывает только совпадения по названию.
 */
const AssetTypeSearchSelect: React.FC<AssetTypeSearchSelectProps> = ({
  types,
  value,
  onChange,
  placeholder = 'Поиск типа...',
  emptyLabel,
  inputClassName,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = types.find(t => t.code === value);

  const displayText = open
    ? query
    : selected
      ? `${selected.icon} ${selected.name}`
      : (emptyLabel ?? '');

  const sortedTypes = useMemo(
    () => [...types].sort((a, b) => a.name.localeCompare(b.name, 'ru')),
    [types]
  );

  const filteredTypes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedTypes;
    return sortedTypes.filter(t =>
      t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q)
    );
  }, [sortedTypes, query]);

  const handleInputFocus = () => {
    setOpen(true);
    setQuery('');
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setOpen(true);
  };

  const handleSelect = (code: string) => {
    onChange(code);
    setOpen(false);
    setQuery('');
  };

  // Закрытие при клике вне компонента
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="asset-type-search-container relative" ref={containerRef}>
      <div className="relative">
        <input
          type="text"
          value={displayText}
          onChange={handleInputChange}
          onFocus={handleInputFocus}
          placeholder={placeholder}
          autoComplete="off"
          className={inputClassName ?? DEFAULT_INPUT_CLASS}
        />
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => {
            e.preventDefault();
            setOpen(prev => !prev);
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          aria-label="Открыть список типов"
        >
          ▼
        </button>
      </div>

      {open && (
        <div className="absolute z-50 mt-1 w-full max-h-60 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg shadow-lg">
          {emptyLabel !== undefined && !query.trim() && (
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelect('');
              }}
              className={`px-4 py-2.5 cursor-pointer text-sm hover:bg-blue-50 dark:hover:bg-blue-900/20 ${
                !value
                  ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-900 dark:text-blue-200 font-medium'
                  : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              {emptyLabel}
            </div>
          )}
          {filteredTypes.length === 0 ? (
            <div className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">
              {query.trim() ? 'Ничего не найдено' : 'Нет доступных типов'}
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700">
              {filteredTypes.map(type => (
                <div
                  key={type.code}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(type.code);
                  }}
                  className={`px-4 py-2.5 cursor-pointer text-sm hover:bg-blue-50 dark:hover:bg-blue-900/20 ${
                    type.code === value
                      ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-900 dark:text-blue-200 font-medium'
                      : 'text-gray-900 dark:text-gray-100'
                  }`}
                >
                  {type.icon} {type.name}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AssetTypeSearchSelect;