import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;
const AuthContext = createContext();

// Refresh interval: poll backend every 20s for latest balance/profile when logged in
const POLL_INTERVAL_MS = 20000;

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('ai-bazaar-user');
    return saved ? JSON.parse(saved) : null;
  });
  const userIdRef = useRef(user?.id || null);

  useEffect(() => {
    userIdRef.current = user?.id || null;
    if (user) {
      localStorage.setItem('ai-bazaar-user', JSON.stringify(user));
    } else {
      localStorage.removeItem('ai-bazaar-user');
    }
  }, [user]);

  const login = (userData) => {
    setUser(userData);
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('ai-bazaar-user');
  };

  const updateBalance = (newBalance) => {
    setUser(prev => prev ? { ...prev, balance: newBalance } : null);
  };

  const refreshUser = useCallback(async () => {
    const uid = userIdRef.current;
    if (!uid) return;
    try {
      const response = await axios.get(`${API_URL}/api/store/user/${uid}`);
      if (response.data) {
        setUser(prev => prev ? {
          ...prev,
          ...response.data,
          balance: response.data.balance || 0
        } : null);
      }
    } catch (error) {
      console.error('Failed to refresh user:', error);
    }
  }, []);

  // Cross-tab sync: when balance/user changes in another tab, propagate here
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === 'ai-bazaar-user') {
        if (e.newValue) {
          try {
            setUser(JSON.parse(e.newValue));
          } catch (_) {
            // ignore parse errors
          }
        } else {
          setUser(null);
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Real-time balance sync: poll periodically + refresh on window focus
  useEffect(() => {
    if (!user?.id) return undefined;

    // Refresh immediately so stale localStorage values get reconciled
    refreshUser();

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshUser();
      }
    }, POLL_INTERVAL_MS);

    const handleFocus = () => refreshUser();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshUser();
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user?.id, refreshUser]);

  return (
    <AuthContext.Provider value={{ user, login, logout, updateBalance, refreshUser, isLoggedIn: !!user }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
