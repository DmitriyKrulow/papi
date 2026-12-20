// frontend/src/components/admin/AdminContent.tsx
// Wrapper components that provide consistent styling for page tabs inside AdminPanel.
// Each wrapper passes an `inline` prop to the page component so it knows it's inside AdminPanel
// and should skip rendering its own page header.

import React from 'react';

interface AdminPageWrapperProps {
  children: React.ReactNode;
}

/**
 * Consistent container for page tabs rendered inside AdminPanel.
 * Provides padding, max-width, and a smooth background.
 */
const AdminPageWrapper: React.FC<AdminPageWrapperProps> = ({ children }) => (
  <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
    {children}
  </div>
);

/**
 * Wrapper for inline tabs (users, placements, employees, etc.) that
 * render their own content directly inside AdminPanel without extra container.
 */
const AdminInlineContent: React.FC<AdminPageWrapperProps> = ({ children }) => (
  <>{children}</>
);

/**
 * Dashboard tile component with favorite toggle and stat badge.
 */
interface DashboardTileProps {
  tile: {
    id: string;
    label: string;
    description: string;
    icon: string;
    color: string;
    bgColor: string;
  };
  onClick: () => void;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  statValue: string;
}

const DashboardTileComponent: React.FC<DashboardTileProps> = ({
  tile,
  onClick,
  isFavorite,
  onToggleFavorite,
  statValue,
}) => (
  <button
    onClick={onClick}
    className={`${tile.bgColor} border border-gray-200 dark:border-gray-700 rounded-xl p-5 text-left hover:shadow-lg hover:border-gray-300 dark:hover:border-gray-600 transition-all duration-200 hover:-translate-y-0.5 relative group`}
  >
    {/* Favorite button */}
    <button
      onClick={(e) => {
        e.stopPropagation();
        onToggleFavorite();
      }}
      className="absolute top-3 right-3 p-1 text-gray-400 hover:text-yellow-500 transition opacity-0 group-hover:opacity-100"
      title={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}
    >
      {isFavorite ? '★' : '☆'}
    </button>

    <div className="flex items-start justify-between mb-3">
      <span className="text-3xl">{tile.icon}</span>
      {statValue && (
        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white/80 dark:bg-gray-800/80 text-sm font-bold text-gray-900 dark:text-gray-100 shadow-sm">
          {statValue}
        </span>
      )}
    </div>
    <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-1 pr-6">
      {tile.label}
    </h3>
    <p className="text-sm text-gray-600 dark:text-gray-400">{tile.description}</p>
  </button>
);

export { AdminPageWrapper, AdminInlineContent, DashboardTileComponent };
export type { AdminPageWrapperProps };
