// frontend/src/context/AuthContext.tsx
import React, { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react';
import axios, { AxiosError } from 'axios';

interface User {
  id: number;
  username: string;
  email: string;
  full_name?: string;
  phone?: string;
  role: string;
  is_active: boolean;
  linked_employee_id?: number | null;
  linked_employee?: {
    id: number;
    full_name: string;
    position?: string;
    department?: string;
  } | null;
  password_expired?: boolean;
  email_verified?: boolean;
}

interface UserToken {
  access_token: string;
  token_type: string;
  password_expired?: boolean;
}

interface UserLogin {
  username: string;
  password: string;
}

interface UserRegister {
  username: string;
  email: string;
  full_name?: string;
  phone?: string;
  password: string;
}

interface UserProfile {
  username?: string;
  email?: string;
  full_name?: string;
  phone?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  token: string | null;
  register: (userData: UserRegister) => Promise<User>;
  login: (credentials: UserLogin) => Promise<UserToken>;
  logout: () => void;
  getToken: () => Promise<string | null>;
  getCurrentUser: () => Promise<User | null>;
  updateProfile: (profileData: UserProfile) => Promise<User>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<boolean>;
  changePasswordAndRedirect: (oldPassword: string, newPassword: string, onPasswordChanged: () => void) => Promise<boolean>;
  isAuthenticated: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const register = useCallback(async (userData: UserRegister) => {
    setLoading(true);
    setError(null);
    try {
      const response = await axios.post<UserToken>('/api/auth/register', userData);
      const token = response.data.access_token;
      const meResponse = await axios.get<User>('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUser(meResponse.data);
      setToken(token);
      localStorage.setItem('token', token);
      return meResponse.data;
    } catch (err) {
      const axiosError = err as AxiosError;
      // Извлекаем понятное сообщение об ошибке от сервера (detail), а не служебное message axios
      const errorData = axiosError.response?.data;
      let errorMsg: string;
      if (errorData && typeof errorData === 'object' && 'detail' in errorData && typeof (errorData as any).detail === 'string') {
        errorMsg = (errorData as any).detail || 'Ошибка регистрации';
      } else {
        errorMsg = axiosError.message || 'Ошибка регистрации';
      }
      setError(errorMsg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (credentials: UserLogin) => {
    setLoading(true);
    setError(null);
    try {
      const response = await axios.post<UserToken>('/api/auth/login', credentials);
      const token = response.data.access_token;
      const passwordExpired = response.data.password_expired || false;
      setToken(token);
      localStorage.setItem('token', token);
      
      const meResponse = await axios.get<User>('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      const userData = meResponse.data;
      userData.password_expired = passwordExpired;
      setUser(userData);
      localStorage.setItem('user', JSON.stringify(userData));
      
      return response.data;
    } catch (err) {
      const axiosError = err as AxiosError;
      // Извлекаем понятное сообщение об ошибке от сервера
      const errorData = axiosError.response?.data;
      let errorMsg: string;
      if (errorData && typeof errorData === 'object' && 'detail' in errorData) {
        errorMsg = (errorData as any).detail || 'Неизвестная ошибка';
      } else {
        errorMsg = axiosError.message || 'Ошибка входа';
      }
      setError(errorMsg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }, []);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (token) return token;
    const storedToken = localStorage.getItem('token');
    if (storedToken) {
      setToken(storedToken);
      return storedToken;
    }
    return null;
  }, [token]);

  const getCurrentUser = useCallback(async (): Promise<User | null> => {
    try {
      const storedToken = localStorage.getItem('token');
      if (!storedToken) {
        setUser(null);
        return null;
      }
      const response = await axios.get<User>('/api/auth/me', {
        headers: { Authorization: `Bearer ${storedToken}` },
      });
      setUser(response.data);
      localStorage.setItem('user', JSON.stringify(response.data));
      return response.data;
    } catch (err) {
      const axiosError = err as AxiosError;
      // Удаляем токен только при реальном 401 от сервера, не при сетевых ошибках
      if (axiosError.response?.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
      }
      return null;
    }
  }, []);

  const changePasswordAndRedirect = useCallback(async (oldPassword: string, newPassword: string, onPasswordChanged: () => void) => {
    setLoading(true);
    setError(null);
    try {
      const storedToken = localStorage.getItem('token');
      if (!storedToken) throw new Error('Not authenticated');
      await axios.post('/api/auth/change-password', {
        old_password: oldPassword,
        new_password: newPassword,
      }, {
        headers: { Authorization: `Bearer ${storedToken}` },
      });
      // После смены пароля — перезагружаем пользователя (password_expired станет false)
      await getCurrentUser();
      onPasswordChanged();
      return true;
    } catch (err) {
      const axiosError = err as AxiosError;
      setError(axiosError.message || 'Failed to change password');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [getCurrentUser]);

  const updateProfile = useCallback(async (profileData: UserProfile) => {
    setLoading(true);
    setError(null);
    try {
      const storedToken = localStorage.getItem('token');
      if (!storedToken) throw new Error('Not authenticated');
      const response = await axios.put<User>('/api/auth/profile', profileData, {
        headers: { Authorization: `Bearer ${storedToken}` },
      });
      setUser(response.data);
      localStorage.setItem('user', JSON.stringify(response.data));
      return response.data;
    } catch (err) {
      const axiosError = err as AxiosError;
      setError(axiosError.message || 'Failed to update profile');
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const changePassword = useCallback(async (oldPassword: string, newPassword: string) => {
    setLoading(true);
    setError(null);
    try {
      const storedToken = localStorage.getItem('token');
      if (!storedToken) throw new Error('Not authenticated');
      await axios.post('/api/auth/change-password', {
        old_password: oldPassword,
        new_password: newPassword,
      }, {
        headers: { Authorization: `Bearer ${storedToken}` },
      });
      return true;
    } catch (err) {
      const axiosError = err as AxiosError;
      setError(axiosError.message || 'Failed to change password');
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initAuth = async () => {
      const storedToken = localStorage.getItem('token');
      if (storedToken) {
        setToken(storedToken);
        try {
          await getCurrentUser();
        } catch (err) {
          const axiosError = err as any;
          // Удаляем токен только при реальном 401, не при сетевых ошибках
          if (axiosError?.response?.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            setUser(null);
          }
          // При сетевых ошибках токен сохраняется!
          console.log('[Auth] Init error (server may be down):', axiosError?.message);
        }
      }
    };
    initAuth();
  }, []);

  const isAdmin = user?.role === 'admin';
  // isAuthenticated true если есть пользователь ИЛИ токен (пока загружается user)
  const isAuthenticated = !!user || !!token;

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      error,
      token,
      register,
      login,
      logout,
      getToken,
      getCurrentUser,
      updateProfile,
      changePassword,
      changePasswordAndRedirect,
      isAuthenticated,
      isAdmin,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuthContext must be used within an AuthProvider');
  }
  return context;
};
