import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ago, plural, useApp } from "../lib/app.jsx";
import { api } from "../lib/api.js";

const PATHS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4.5 4.5", up: "M12 19V5m-6 6 6-6 6 6", bell: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 5h4",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5", moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z",
  check: "m5 12.5 4.5 4.5L19 7.5", save: "M7 4h10v16l-5-4-5 4V4Z", flag: "M6 21V4h11l-2 4 2 4H6", send: "M5 12h14m-6-6 6 6-6 6", out: "M14 5h5v5m0-5-9 9M10 5H5v14h14v-5",
};
export const Icon = ({ name, filled }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
);

// Three leaves of a manuscript on one string. The middle leaf is missing.
export const Logo = () => (
  <svg className="logo" viewBox="0 0 32 26" aria-hidden="true">
    <path fillRule="evenodd" fill="var(--lapis)" d="M2 0h28a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2Zm14 1.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6ZM2 19h28a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2Zm14 1.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Z" />
    <rect x="1" y="10.25" width="30" height="5.5" fill="none" stroke="var(--ochre-line)" strokeWidth="1.8" pathLength="50" strokeDasharray="3 2" />
  </svg>
);

export const Loading = ({ label = "Loading" }) => <p className="loading" role="status">{label}…</p>;

export const Problem = ({ error, retry }) => (
  <div className="notice bad" role="alert">
    <p>{error.message}</p>
    {retry && error.status !== 404 && <button className="button small" onClick={retry}>Try again</button>}
  </div>
);

export const Field = ({ label, hint, error, id, children }) => (
  <div className="field">
    <label htmlFor={id}>{label}</label>
    {children}
    {error ? <p className="field-error" id={`${id}-note`} role="alert">{error}</p> : hint && <p className="hint" id={`${id}-note`}>{hint}</p>}
  </div>
);

// Sends people to sign in and back again
export function useAuthed() {
  const { user } = useApp();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return (fn) => (...args) => (user ? fn(...args) : navigate("/signin", { state: { from: pathname + search } }));
}

// A button for vote-like actions: updates at once, then settles on the server's answer
export function Toggle({ path, on: startOn, count: startCount, onLabel, offLabel, icon, onChange, className = "" }) {
  const [state, setState] = useState({ on: startOn, count: startCount });
  const [busy, setBusy] = useState(false);
  const { notify } = useApp();
  const authed = useAuthed();
  const press = authed(async () => {
    const before = state;
    setBusy(true);
    setState({ on: !before.on, count: before.count + (before.on ? -1 : 1) });
    try {
      const res = await api.post(path);
      const next = { on: res.on ?? res.markedHelpful, count: res.count ?? res.helpful ?? before.count };
      setState(next);
      onChange?.(next);
    } catch (error) {
      setState(before);
      notify(error.message, "bad");
    }
    setBusy(false);
  });
  return (
    <button type="button" className={`toggle ${state.on ? "on" : ""} ${className}`} aria-pressed={state.on} disabled={busy} onClick={press}>
      <Icon name={icon} filled={state.on && icon !== "up" && icon !== "check"} />
      {state.on ? onLabel : offLabel}{startCount !== undefined && <span className="count">{state.count}</span>}
    </button>
  );
}

export const Person = ({ name }) => (name ? <Link to={`/people/${name}`}>{name}</Link> : <span>deleted user</span>);

export function QuestionRow({ q }) {
  return (
    <li className="row">
      <div className="row-main">
        <Link className="row-title" to={`/questions/${q._id}`}>{q.title}</Link>
        <p className="meta"><span className="code">{q.course}</span>{q.topic && <span>{q.topic}</span>}<span>{q.author ? `${q.author}, ` : ""}{ago(q.createdAt)}</span></p>
      </div>
      <p className={`status ${q.answered ?? q.acceptedAnswer ? "in" : "gap"}`}>
        {q.answered ?? q.acceptedAnswer ? "In the library" : q.waiting > 1 ? `${q.waiting} people waiting` : q.answerCount ? `${plural(q.answerCount, "answer")}, none accepted` : "No answer yet"}
      </p>
    </li>
  );
}

/* Renders the small subset of Markdown people use here. Everything goes through React as text,
   so posts can't inject HTML. `cite` turns [1] into a citation button. */
function inline(text, cite) {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[\d+\]|https?:\/\/[^\s<>)]+)/g).map((part, i) => {
    if (/^`.+`$/.test(part)) return <code key={i}>{part.slice(1, -1)}</code>;
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const n = cite && part.match(/^\[(\d+)\]$/)?.[1];
    if (n) return <span key={i}>{cite(Number(n))}</span>;
    if (/^https?:\/\//.test(part)) return <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow">{part}</a>;
    return part;
  });
}
export function Prose({ text, cite }) {
  return (
    <div className="prose">
      {text.split(/(```[\s\S]*?(?:```|$))/g).map((block, b) => {
        if (block.startsWith("```")) return <pre key={b} tabIndex={0}><code>{block.replace(/^```[^\n]*\n?/, "").replace(/```$/, "")}</code></pre>;
        return block.split(/\n{2,}/).filter((p) => p.trim()).map((para, i) => {
          const groups = [];
          for (const line of para.trim().split("\n")) {
            const type = /^\s*[-*]\s+/.test(line) ? "ul" : /^\s*\d+[.)]\s+/.test(line) ? "ol" : "p";
            const last = groups.at(-1);
            if (last?.type === type) last.lines.push(line);
            else groups.push({ type, lines: [line] });
          }
          return groups.map(({ type: Tag, lines }, g) => {
            const key = `${b}-${i}-${g}`;
            if (Tag === "p") return <p key={key}>{lines.map((l, j) => <span key={j}>{j > 0 && <br />}{inline(l.replace(/^#+\s+/, ""), cite)}</span>)}</p>;
            return <Tag key={key}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*(?:[-*]|\d+[.)])\s+/, ""), cite)}</li>)}</Tag>;
          });
        });
      })}
    </div>
  );
}
