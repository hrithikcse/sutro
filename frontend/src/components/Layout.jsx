import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from "react-router-dom";
import { api } from "../lib/api.js";
import { ago, useApp } from "../lib/app.jsx";
import { Icon, Logo } from "./ui.jsx";

function Menu({ label, children, trigger, className = "" }) {
  const [open, setOpen] = useState(false);
  const box = useRef();
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (e.key === "Escape" || (e.type === "pointerdown" && !box.current?.contains(e.target))) setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div className="menu" ref={box}>
      <button className={`icon-button ${className}`} aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>{trigger}</button>
      {open && <div className="menu-panel">{typeof children === "function" ? children() : children}</div>}
    </div>
  );
}

function Notices({ list, onRead }) {
  useEffect(() => { onRead(); }, [onRead]);
  if (!list.length) return <p className="menu-empty">Nothing yet. You will hear here when a question you wait on gets an accepted answer.</p>;
  return list.map((n) => (
    <Link key={n._id} className={`menu-item ${n.read ? "" : "unread"}`} to={`/questions/${n.question}`}>{n.text}<small>{ago(n.createdAt)}</small></Link>
  ));
}

export default function Layout() {
  const { user, setUser, loading, notify } = useApp();
  const [notices, setNotices] = useState([]);
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const username = user?.username;

  useEffect(() => {
    if (username) api.get("/users/me/notifications").then(setNotices).catch(() => {});
    else setNotices([]);
  }, [username, pathname]);

  const unread = notices.filter((n) => !n.read).length;
  const markRead = useRef(() => {});
  markRead.current = () => { if (unread) api.post("/users/me/notifications/read").catch(() => {}); };
  const [read] = useState(() => () => markRead.current());

  const switchTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch { /* private mode: the choice lasts for this visit */ }
    setTheme(next);
  };
  const signOut = async () => {
    try {
      await api.post("/auth/logout");
      setUser(null);
      navigate("/");
    } catch (error) { notify(error.message, "bad"); }
  };

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <div className="wrap top-row">
          <Link className="wordmark" to="/"><Logo />Puthi</Link>
          <nav aria-label="Main">
            <NavLink to="/ask">Ask</NavLink><NavLink to="/library">Library</NavLink><NavLink to="/questions">Questions</NavLink>
          </nav>
          <div className="top-end">
            <button className="icon-button" onClick={switchTheme} aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}><Icon name={theme === "dark" ? "sun" : "moon"} /></button>
            {user && (
              <Menu label={unread ? `Notifications, ${unread} unread` : "Notifications"} trigger={<><Icon name="bell" />{unread > 0 && <span className="dot" />}</>}>
                {() => <Notices list={notices} onRead={read} />}
              </Menu>
            )}
            {user ? (
              <Menu label="Account" className="avatar" trigger={user.username[0].toUpperCase()}>
                <p className="menu-empty">Signed in as <strong>{user.username}</strong></p>
                <Link className="menu-item" to={`/people/${user.username}`}>Profile and bookmarks</Link>
                {user.role === "moderator" && <Link className="menu-item" to="/moderation">Moderation</Link>}
                <button className="menu-item" onClick={signOut}>Sign out</button>
              </Menu>
            ) : !loading && <Link className="button small" to="/signin" state={{ from: pathname }}>Sign in</Link>}
          </div>
        </div>
      </header>
      <main id="main" className="wrap" tabIndex={-1}><Outlet /></main>
      <footer className="wrap foot">
        <p><strong lang="bn">পুঁথি</strong> (puthi): a handwritten Bengali manuscript, copied and passed from person to person. Many survive with pages missing.</p>
      </footer>
      <ScrollRestoration />
    </>
  );
}
