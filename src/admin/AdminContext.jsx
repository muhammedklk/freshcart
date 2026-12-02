import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { adminService, onAdminUnauthorized } from '../services/adminService';

const AdminContext = createContext(null);

export function AdminProvider({ children }) {
  const [adminUser, setAdminUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [toast, setToast] = useState(null);
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState('');
  const toastTimer = useRef(null);

  const notify = useCallback((message, type = 'success') => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const res = await adminService.listNotifications({ audience: 'admin', limit: 1 });
      if (res?.data?.unreadCount !== undefined) {
        setUnreadAlerts(res.data.unreadCount);
      }
    } catch {
      // Ignore background counter errors
    }
  }, []);

  const verifySession = useCallback(async () => {
    setAuthLoading(true);
    try {
      const user = await adminService.fetchSession();
      setAdminUser(user);
      if (user) {
        refreshUnreadCount();
      }
    } catch {
      setAdminUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, [refreshUnreadCount]);

  useEffect(() => {
    verifySession();
    return onAdminUnauthorized(() => {
      setAdminUser(null);
      setSessionExpiredMsg('Your administrator session expired. Please sign in again.');
    });
  }, [verifySession]);

  const login = useCallback(async (credentials) => {
    const user = await adminService.login(credentials);
    setSessionExpiredMsg('');
    setAdminUser(user);
    refreshUnreadCount();
    notify(`Signed in as ${user.name}`);
    return user;
  }, [notify, refreshUnreadCount]);

  const logout = useCallback(async () => {
    await adminService.logout();
    setAdminUser(null);
    notify('Signed out of Admin Console', 'neutral');
  }, [notify]);

  const hasPermission = useCallback(
    (perm) => {
      if (!adminUser || adminUser.role !== 'admin') return false;
      const perms = adminUser.permissions || [];
      if (!perms.length || perms.includes('all')) return true;
      return perms.includes(perm);
    },
    [adminUser],
  );

  const value = useMemo(
    () => ({
      adminUser,
      authLoading,
      unreadAlerts,
      setUnreadAlerts,
      refreshUnreadCount,
      toast,
      notify,
      sessionExpiredMsg,
      setSessionExpiredMsg,
      login,
      logout,
      hasPermission,
    }),
    [
      adminUser,
      authLoading,
      unreadAlerts,
      refreshUnreadCount,
      toast,
      notify,
      sessionExpiredMsg,
      login,
      logout,
      hasPermission,
    ],
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside AdminProvider');
  return ctx;
}

