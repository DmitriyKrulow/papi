// frontend/src/components/navigation/navItems.tsx
import type { ReactNode } from 'react';
import {
  LayoutDashboard, Package, ClipboardList, Tag, BarChart3,
  FileText, Wrench, Calendar, Bell, Settings,
  Printer, TrendingUp, FileCheck, Scale, X, Boxes,
} from 'lucide-react';

/** Роли пользователей для навигации */
export type UserNavType = 'mor' | 'admin';

export interface NavItem {
  path: string;
  label: string;
  icon: ReactNode;
  /** Какая роль видит этот пункт: 'mor' — материально ответственные, 'admin' — администраторы */
  userRole?: UserNavType;
  /** Пункт виден только администраторам (используется фильтрацией в Sidebar/TopBar) */
  adminOnly?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

/**
 * Навигация разделена по ролям:
 * - "Основное" — доступно всем авторизованным и активным пользователям.
 *   Для обычных пользователей данные фильтруются по привязанному сотруднику/активам.
 * - "Имущество" — доступно всем, но пункты разделены по ролям:
 *   · MOR-пользователи (материально ответственные): Маркировка, Отчёты, Расписание, Аналитика, Списание, Описи, Передачи
 *   · Администраторы: все пункты из MOR + дополнительные
 * - "Управление" — доступно только администраторам (Панель управления, Положенность, Склад, Журнал аудита и т.д.)
 */
export const useNavSections = (isAdmin: boolean): NavSection[] => [
  {
    title: 'Основное',
    items: [
      { path: '/dashboard', label: 'Дашборд', icon: <LayoutDashboard className="w-5 h-5" /> },
      { path: '/assets', label: 'Активы', icon: <Package className="w-5 h-5" /> },
      { path: '/inventory', label: 'Инвентаризация', icon: <ClipboardList className="w-5 h-5" /> },
      { path: '/repairs', label: 'Ремонты', icon: <Wrench className="w-5 h-5" /> },
      { path: '/notifications', label: 'Уведомления', icon: <Bell className="w-5 h-5" /> },
    ],
  },
  {
    title: 'Имущество',
    items: [
      // Маркировка — для всех
      { path: '/marking', label: 'Маркировка', icon: <Tag className="w-5 h-5" /> },
      // Отчёты — для всех
      { path: '/reports', label: 'Отчёты', icon: <BarChart3 className="w-5 h-5" /> },
      // Расписание — для всех
      { path: '/schedule', label: 'Расписание', icon: <Calendar className="w-5 h-5" /> },
      // Аналитика — для всех
      { path: '/analytics', label: 'Аналитика', icon: <TrendingUp className="w-5 h-5" /> },
      // Списание — для всех
      { path: '/disposal', label: 'Списание', icon: <X className="w-5 h-5" /> },
      // Описи — только для MOR и админов
      { path: '/room-inventory-print', label: 'Описи', icon: <Printer className="w-5 h-5" />, userRole: 'mor' },
      // Передачи — только для MOR и админов
      { path: '/reconciliation', label: 'Передачи', icon: <FileCheck className="w-5 h-5" />, userRole: 'mor' },
    ],
  },
  {
    title: 'Управление',
    items: isAdmin ? [
      { path: '/admin', label: 'Панель управления', icon: <Settings className="w-5 h-5" /> },
      { path: '/norms', label: 'Положенность', icon: <ClipboardList className="w-5 h-5" /> },
      { path: '/regulatory', label: 'Документы', icon: <Scale className="w-5 h-5" /> },
    ] : [],
  },
];
