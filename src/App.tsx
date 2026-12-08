import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './lib/api';
import type { Settings } from './lib/types';
import Login from './pages/Login';
import NewBill from './pages/NewBill';
import Bills from './pages/Bills';
import BillView from './pages/BillView';
import Pending from './pages/Pending';
import Vehicles from './pages/Vehicles';
import SettingsPage from './pages/Settings';

interface Ctx {
  settings: Settings;
  reloadSettings: () => Promise<void>;
  email: string;
}
const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppCtx)!;

export default function App() {
  const [session, setSession] = useState<{ email: string } | null | undefined>(undefined);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState('');

  const reloadSettings = useCallback(async () => {
    try { setSettings(await api.getSettings()); } catch (e) { setError((e as Error).message); }
  }, []);

  useEffect(() => {
    const check = () => api.getSession().then(setSession).catch(() => setSession(null));
    check();
    return api.onAuthChange(check);
  }, []);

  useEffect(() => { if (session) reloadSettings(); }, [session, reloadSettings]);

  if (session === undefined) return <div className="center muted">Loading…</div>;
  if (!session) return <Login />;
  if (error) return <div className="center"><p className="err">Could not load: {error}</p><button onClick={() => location.reload()}>Try again</button></div>;
  if (!settings) return <div className="center muted">Loading…</div>;

  return (
    <AppCtx.Provider value={{ settings, reloadSettings, email: session.email }}>
      <HashRouter>
        <header className="topbar">
          <div className="brand">{settings.shop_name}</div>
          <nav className="nav">
            <NavLink to="/new">＋ New Bill</NavLink>
            <NavLink to="/bills">Bills</NavLink>
            <NavLink to="/pending">Pending</NavLink>
            <NavLink to="/vehicles">Vehicles</NavLink>
            <NavLink to="/settings">Settings</NavLink>
          </nav>
        </header>
        {api.mode === 'demo' && (
          <div className="demo-banner">Demo mode — not connected to the cloud yet. Bills are saved only in this browser.</div>
        )}
        <main>
          <Routes>
            <Route path="/" element={<Navigate to="/new" replace />} />
            <Route path="/new" element={<NewBill />} />
            <Route path="/bills" element={<Bills />} />
            <Route path="/bills/:id" element={<BillView />} />
            <Route path="/pending" element={<Pending />} />
            <Route path="/vehicles" element={<Vehicles />} />
            <Route path="/vehicles/:reg" element={<Vehicles />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/new" replace />} />
          </Routes>
        </main>
      </HashRouter>
    </AppCtx.Provider>
  );
}
