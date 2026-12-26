import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api.js";

const Context = createContext(null);
export const useApp = () => useContext(Context);

export function AppProvider({ children }) {
  const [session, setSession] = useState({ loading: true, user: null, demoLogin: false });
  const [toast, setToast] = useState(null);
  const timer = useRef();

  const notify = useCallback((text, tone = "ok") => {
    clearTimeout(timer.current);
    setToast({ text, tone });
    timer.current = setTimeout(() => setToast(null), 4500);
  }, []);
  const setUser = useCallback((user) => setSession((s) => ({ ...s, loading: false, user })), []);

  useEffect(() => {
    api.get("/auth/session").then((s) => setSession({ loading: false, ...s })).catch(() => setUser(null));
  }, [setUser]);

  const value = useMemo(() => ({ ...session, setUser, notify }), [session, setUser, notify]);
  return (
    <Context.Provider value={value}>
      {children}
      <div className="toast-area" role="status">{toast && <p className={`toast ${toast.tone}`}>{toast.text}</p>}</div>
    </Context.Provider>
  );
}

// Loads a path and keeps the old data on screen while it reloads
export function useLoad(path) {
  const [state, setState] = useState({ path: null, data: null, error: null });
  const latest = useRef();
  const load = useCallback(async () => {
    if (!path) return;
    const ticket = (latest.current = {});
    try {
      const data = await api.get(path);
      if (latest.current === ticket) setState({ path, data, error: null });
    } catch (error) {
      if (latest.current === ticket) setState((s) => ({ path, data: s.path === path ? s.data : null, error }));
    }
  }, [path]);
  useEffect(() => {
    load();
    return () => { latest.current = null; };
  }, [load]);
  return { data: state.data, error: state.path === path ? state.error : null, stale: state.path !== path, reload: load };
}

export function useTitle(title) {
  useEffect(() => { document.title = title ? `${title} | Sutro` : "Sutro: answers with sources"; }, [title]);
}

export function ago(date) {
  const seconds = (Date.now() - new Date(date)) / 1000;
  for (const [unit, size] of [["year", 31536e3], ["month", 2592e3], ["day", 86400], ["hour", 3600], ["minute", 60]]) {
    if (seconds >= size) return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-Math.floor(seconds / size), unit);
  }
  return "just now";
}
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
