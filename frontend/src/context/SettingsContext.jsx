import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axios';

const SettingsContext = createContext(null);

const API_BASE = import.meta.env.VITE_API_URL?.replace('/api', '') || 'http://localhost:5000';

export const SettingsProvider = ({ children }) => {
  const [companyName, setCompanyName] = useState('مخزني');
  const [logo, setLogo] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const { data } = await api.get('/settings');
      setCompanyName(data.companyName || 'مخزني');
      setLogo(data.logo ? API_BASE + data.logo : null);
    } catch {
      // keep defaults
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const logoUrl = logo || '/default-logo.svg';

  return (
    <SettingsContext.Provider value={{ companyName, logo, logoUrl, loading, refresh, setCompanyName, setLogo }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be inside SettingsProvider');
  return ctx;
};
