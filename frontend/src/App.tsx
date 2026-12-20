// frontend/src/App.tsx
import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './hooks/useTheme';
import { useAuth } from './hooks/useAuth';
import Sidebar from './components/navigation/Sidebar';
import TopBar from './components/common/TopBar';
import AccessDenied from './components/common/AccessDenied';
import EmailVerificationBanner from './components/common/EmailVerificationBanner';
import { Toaster } from 'react-hot-toast';
import './index.css';

// Ленивая загрузка страниц — уменьшает размер начального бандла.
const Home = lazy(() => import('./pages/Home'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Assets = lazy(() => import('./pages/Assets'));
const AssetCreate = lazy(() => import('./pages/AssetCreate'));
const AssetDetail = lazy(() => import('./pages/AssetDetail'));
const AssetEdit = lazy(() => import('./pages/AssetEdit'));
const Reports = lazy(() => import('./pages/Reports'));
const Inventory = lazy(() => import('./pages/Inventory'));
const Marking = lazy(() => import('./pages/Marking'));
const RepairList = lazy(() => import('./pages/RepairList'));
const RepairCreate = lazy(() => import('./pages/RepairCreate'));
const RepairEdit = lazy(() => import('./pages/RepairEdit'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const PasswordReset = lazy(() => import('./pages/PasswordReset'));
const Profile = lazy(() => import('./pages/Profile'));
const AdminPanel = lazy(() => import('./pages/AdminPanel'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const EmployeesPage = lazy(() => import('./pages/EmployeesPage'));
const PlacementsPage = lazy(() => import('./pages/PlacementsPage'));
const PasswordRequestsPage = lazy(() => import('./pages/PasswordRequestsPage'));
const AssetsDataPanel = lazy(() => import('./pages/AssetsDataPanel'));
const HttpSettings = lazy(() => import('./pages/HttpSettings'));
const RfidKeysPage = lazy(() => import('./pages/RfidKeysPage'));
const HandoversPage = lazy(() => import('./pages/HandoversPage'));
const InventoryMobile = lazy(() => import('./pages/InventoryMobile'));
const InventoryAssetMobile = lazy(() => import('./pages/InventoryAssetMobile'));
const AuditLog = lazy(() => import('./pages/AuditLog'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const SchedulePage = lazy(() => import('./pages/SchedulePage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const DisposalPage = lazy(() => import('./pages/DisposalPage'));
const RegulatoryPage = lazy(() => import('./pages/RegulatoryPage'));
const ReconciliationPage = lazy(() => import('./pages/ReconciliationPage'));
const NormsPage = lazy(() => import('./pages/NormsPage'));
const Warehouse = lazy(() => import('./pages/Warehouse'));
const RoomInventoryPrint = lazy(() => import('./pages/RoomInventoryPrint'));
const ForcePasswordChange = lazy(() => import('./pages/ForcePasswordChange'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));

// Фолбэк для лениво загружаемых страниц
const PageLoader: React.FC = () => (
  <div className="flex justify-center items-center py-24">
    <div className="text-center">
      <div className="w-10 h-10 mx-auto mb-3 border-4 border-gray-200 dark:border-graphite-800 border-t-brand-500 dark:border-t-accent-400 rounded-full animate-spin" />
      <p className="text-gray-500 dark:text-gray-400 text-sm">Загрузка...</p>
    </div>
  </div>
);

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    // Логгируем ошибку в консоль для разработчиков, но не показываем stack trace пользователю
    console.error('[ErrorBoundary] Application error:', error);
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
          <div className="text-center p-8 max-w-md">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
              <svg className="w-8 h-8 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-2">Что-то пошло не так</h1>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Приложение столкнулось с непредвиденной ошибкой. Попробуйте перезагрузить страницу.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => window.location.reload()}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
              >
                Перезагрузить страницу
              </button>
            </div>
            {/* Скрываем детальную информацию для безопасности */}
            <details className="mt-6 text-left text-xs text-gray-400 dark:text-gray-600">
              <summary className="cursor-pointer hover:text-gray-600 dark:hover:text-gray-400">
                Для разработчиков
              </summary>
              <pre className="mt-2 p-3 bg-gray-100 dark:bg-gray-800 rounded overflow-auto max-h-32">
                {this.state.error?.message}
              </pre>
            </details>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Компонент для защиты маршрутов (требуется авторизация)
const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { loading, isAuthenticated, user } = useAuth();
  const location = useLocation();

  // Если всё ещё загружается — показываем спиннер
  if (loading) {
    return <div className="flex justify-center items-center py-12"><div className="text-gray-500">⏳ Загрузка...</div></div>;
  }
  
  // Если не авторизован — редиректим на логин, сохраняя исходный путь,
  // чтобы после входа вернуться именно сюда (например, на актив из QR-кода бирки)
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Неактивированный (новый) пользователь: разделы закрыты до одобрения администратором.
  // Меню-ссылки при этом остаются видимыми.
  if (user && user.is_active === false) {
    return (
      <AccessDenied
        title="Доступ запрещён"
        message="Аккаунт ещё не активирован администратором. Доступ к разделам будет открыт после активации."
      />
    );
  }
  
  // Если авторизован и активирован — показываем контент
  return <>{children}</>;
};

// Компонент для защиты админ-маршрутов (требуется роль admin)
const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { loading, user, isAuthenticated } = useAuth();
  const location = useLocation();

  // Если всё ещё загружается — показываем спиннер
  if (loading) {
    return <div className="flex justify-center items-center py-12"><div className="text-gray-500">⏳ Загрузка...</div></div>;
  }
  
  // Если не авторизован — редиректим на логин, сохраняя исходный путь
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  
  // Если авторизован, но не админ — редиректим на дашборд
  if (user && user.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }
  
  // Если админ — показываем контент
  return <>{children}</>;
};

function App() {
  return (
    <ErrorBoundary>
    <Router>
      <AuthProvider>
        <ThemeProvider>
          <LayoutWithSidebar>
            <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Публичные маршруты (доступны без авторизации) */}
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/password-reset" element={<PasswordReset />} />
              
              {/* Защищенные маршруты (требуется авторизация) */}
              <Route path="/dashboard" element={
                <PrivateRoute>
                  <Dashboard />
                </PrivateRoute>
              } />
              <Route path="/assets" element={
                <PrivateRoute>
                  <Assets />
                </PrivateRoute>
              } />
              <Route path="/assets/create" element={
                <PrivateRoute>
                  <AssetCreate />
                </PrivateRoute>
              } />
              <Route path="/assets/:id" element={
                <PrivateRoute>
                  <AssetDetail />
                </PrivateRoute>
              } />
              <Route path="/assets/:id/edit" element={
                <PrivateRoute>
                  <AssetEdit />
                </PrivateRoute>
              } />
<Route path="/reports" element={
                <PrivateRoute>
                  <Reports />
                </PrivateRoute>
              } />
              <Route path="/inventory" element={
                <PrivateRoute>
                  <Inventory />
                </PrivateRoute>
              } />
              <Route path="/inventory-mobile" element={
                <PrivateRoute>
                  <InventoryMobile />
                </PrivateRoute>
              } />
              <Route path="/inventory/asset/:assetId" element={
                <PrivateRoute>
                  <InventoryAssetMobile />
                </PrivateRoute>
              } />
              {/* Маркировка — доступна всем авторизованным пользователям (перенесено в "Имущество") */}
              <Route path="/marking" element={
                <PrivateRoute>
                  <Marking />
                </PrivateRoute>
              } />
              
              {/* Маршруты для заявок на ремонт */}
              <Route path="/repairs" element={
                <PrivateRoute>
                  <RepairList />
                </PrivateRoute>
              } />
              <Route path="/repairs/create" element={
                <PrivateRoute>
                  <RepairCreate />
                </PrivateRoute>
              } />
              <Route path="/repairs/:id" element={
                <PrivateRoute>
                  <RepairEdit />
                </PrivateRoute>
              } />
              <Route path="/repairs/:id/edit" element={
                <PrivateRoute>
                  <RepairEdit />
                </PrivateRoute>
              } />
              <Route path="/profile" element={
                <PrivateRoute>
                  <Profile />
                </PrivateRoute>
              } />
              
              {/* Админ-маршрут (требуется роль admin) */}
              <Route path="/admin" element={
                <AdminRoute>
                  <AdminPanel />
                </AdminRoute>
              } />

              {/* Разделы админ-панели (только админ) */}
              <Route path="/users" element={
                <AdminRoute>
                  <UsersPage />
                </AdminRoute>
              } />
              <Route path="/employees" element={
                <AdminRoute>
                  <EmployeesPage />
                </AdminRoute>
              } />
              <Route path="/placements" element={
                <AdminRoute>
                  <PlacementsPage />
                </AdminRoute>
              } />
              <Route path="/password-requests" element={
                <AdminRoute>
                  <PasswordRequestsPage />
                </AdminRoute>
              } />
              <Route path="/inventory-prints" element={
                <AdminRoute>
                  <RoomInventoryPrint />
                </AdminRoute>
              } />
              <Route path="/assets-data" element={
                <AdminRoute>
                  <AssetsDataPanel />
                </AdminRoute>
              } />
              <Route path="/http-settings" element={
                <AdminRoute>
                  <HttpSettings />
                </AdminRoute>
              } />
              <Route path="/rfid-keys" element={
                <AdminRoute>
                  <RfidKeysPage />
                </AdminRoute>
              } />
              <Route path="/handovers" element={
                <AdminRoute>
                  <HandoversPage />
                </AdminRoute>
              } />
              
              {/* Положенность (только админ) */}
              <Route path="/norms" element={
                <AdminRoute>
                  <NormsPage />
                </AdminRoute>
              } />
              
              {/* Журнал аудита (только админ, раздел "Управление") */}
              <Route path="/audit" element={
                <AdminRoute>
                  <AuditLog />
                </AdminRoute>
              } />
              
              {/* Уведомления */}
              <Route path="/notifications" element={
                <PrivateRoute>
                  <NotificationsPage />
                </PrivateRoute>
              } />
              
              {/* Календарь событий — доступен всем авторизованным пользователям (перенесено в "Имущество") */}
              <Route path="/schedule" element={
                <PrivateRoute>
                  <SchedulePage />
                </PrivateRoute>
              } />
              
              {/* Аналитика — доступна всем авторизованным пользователям (раздел "Имущество") */}
              <Route path="/analytics" element={
                <PrivateRoute>
                  <AnalyticsPage />
                </PrivateRoute>
              } />
              
              {/* Списание активов — доступно всем авторизованным пользователям (раздел "Имущество") */}
              <Route path="/disposal" element={
                <PrivateRoute>
                  <DisposalPage />
                </PrivateRoute>
              } />
              
              {/* Нормативные документы (только админ, раздел "Управление") */}
              <Route path="/regulatory" element={
                <AdminRoute>
                  <RegulatoryPage />
                </AdminRoute>
              } />
              
              {/* Передачи — доступны всем авторизованным пользователям (раздел "Имущество") */}
              <Route path="/reconciliation" element={
                <PrivateRoute>
                  <ReconciliationPage />
                </PrivateRoute>
              } />
              
              {/* Описи помещения — доступны всем авторизованным пользователям (раздел "Имущество") */}
              <Route path="/room-inventory-print" element={
                <PrivateRoute>
                  <RoomInventoryPrint />
                </PrivateRoute>
              } />
              
              {/* Склады (только админ, раздел "Управление") */}
              <Route path="/warehouse" element={
                <AdminRoute>
                  <Warehouse />
                </AdminRoute>
              } />
              
              {/* Принудительная смена пароля (доступно всем авторизованным) */}
              <Route path="/force-password-change" element={
                <PrivateRoute>
                  <ForcePasswordChange />
                </PrivateRoute>
              } />
              
              {/* Подтверждение email (публичный маршрут по ссылке из письма) */}
              <Route path="/verify-email" element={<VerifyEmail />} />
              
              {/* 404 - перенаправление на главную */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </LayoutWithSidebar>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: {
                borderRadius: '10px',
                background: '#2C323A',
                color: '#E5E7EB',
                fontSize: '13px',
              },
              success: {
                iconTheme: { primary: '#22c55e', secondary: '#ffffff' },
              },
              error: {
                iconTheme: { primary: '#ef4444', secondary: '#ffffff' },
              },
            }}
          />
        </ThemeProvider>
      </AuthProvider>
    </Router>
    </ErrorBoundary>
  );
}

// Компонент проверки истечения пароля — перенаправляет на /force-password-change
const CheckPasswordExpiry: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (isAuthenticated && user?.password_expired) {
      navigate('/force-password-change', { replace: true });
    }
  }, [isAuthenticated, user?.password_expired, navigate]);

  if (isAuthenticated && user?.password_expired) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 mx-auto mb-3 border-4 border-gray-200 dark:border-graphite-800 border-t-blue-500 rounded-full animate-spin" />
          <p className="text-gray-500 dark:text-gray-400 text-sm">Проверка статуса пароля...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

// Компонент layout с боковой панелью и верхней панелью
const LayoutWithSidebar: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return (
      <>
        <TopBar />
        <main className="flex-grow">
          {children}
        </main>
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-gray-50 dark:bg-graphite-950">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <EmailVerificationBanner />
        <main className="flex-grow px-4 py-6 lg:px-6 lg:py-8">
          <CheckPasswordExpiry>{children}</CheckPasswordExpiry>
        </main>
      </div>
    </div>
  );
};

export default App;
