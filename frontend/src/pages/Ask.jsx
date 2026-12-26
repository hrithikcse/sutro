import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AskBox from "../components/AskBox.jsx";
import { Prose } from "../components/ui.jsx";
import { api, streamAsk } from "../lib/api.js";
import { useApp, useLoad, useTitle } from "../lib/app.jsx";
import { plainMath } from "../lib/math.js";

export default function Ask() {
  useTitle("Ask");
  const { state } = useLocation();
  const navigate = useNavigate();
  const [turns, setTurns] = useState([]);
  const [course, setCourse] = useState("");
  const [focus, setFocus] = useState(null); // { turn, n }: the source a citation points at
  const courses = useLoad("/courses");
  const stats = useLoad("/stats");
  const running = useRef(null);
  const latest = useRef([]);
  latest.current = turns;
  const end = useRef(null);

  const ask = useCallback(async (question, only) => {
    running.current?.abort();
    const control = (running.current = new AbortController());
    const id = `${Date.now()}-${Math.random()}`;
    const update = (change) => setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...change(t) } : t)));
    const history = latest.current.filter((t) => t.mode === "ai" || t.mode === "quoted").slice(-3)
      .map((t) => ({ question: t.question, answer: t.text.slice(0, 4000) }));
    setTurns((all) => [...all.map((t) => (t.busy ? { ...t, busy: false, stopped: true } : t)), { id, question, text: "", sources: [], busy: true }]);
    try {
      await streamAsk({ question, course: only || undefined, history }, (e) => {
        if (e.type === "sources") update(() => ({ sources: e.sources }));
        if (e.type === "delta") update((t) => ({ text: t.text + e.text }));
        if (e.type === "restart") update(() => ({ text: "" }));
        if (e.type === "done") update(() => ({ text: e.text, sources: e.sources, mode: e.mode, similar: e.similar, logId: e.id }));
      }, control.signal);
      update((t) => ({ busy: false, stopped: !t.mode }));
    } catch (error) {
      update(() => ({ busy: false, error }));
    }
  }, []);

  useEffect(() => () => running.current?.abort(), []);
  // A question handed over from the home page runs once, then leaves the history entry.
  // The timer matters in development: StrictMode mounts twice, and only the second mount may ask.
  useEffect(() => {
    if (!state?.question) return;
    const timer = setTimeout(() => {
      navigate(".", { replace: true, state: null });
      ask(state.question);
    });
    return () => clearTimeout(timer);
  }, [state, ask, navigate]);
  useEffect(() => { if (turns.length) end.current?.scrollIntoView({ block: "nearest" }); }, [turns.length]);

  const missed = turns.at(-1)?.mode === "missing";
  useEffect(() => { if (missed) end.current?.scrollIntoView({ block: "nearest" }); }, [missed, turns.length]);

  const busy = turns.some((t) => t.busy);
  return (
    <section className="ask-page">
      {!turns.length && (
        <div className="ask-intro">
          <h1>Ask the library</h1>
          <p className="lede">Write in English, Bangla or Banglish. Answers use only what is on the shelf, with a link to each source.</p>
          {stats.data && !stats.data.ai && <p className="hint">AI writing is off on this server, so answers are quoted straight from the sources.</p>}
        </div>
      )}
      <ol className="turns">
        {turns.map((t) => <Turn key={t.id} turn={t} focus={focus?.turn === t.id ? focus.n : null} onCite={(n) => setFocus({ turn: t.id, n })} onRetry={() => ask(t.question, course)} course={course} />)}
      </ol>
      <div className="ask-dock">
        <AskBox onAsk={(q) => ask(q, course)} busy={busy} onStop={() => running.current?.abort()} autoFocus placeholder={turns.length ? "Ask a follow-up" : undefined} />
        <label className="scope">Search in{" "}
          <select value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="">all courses</option>
            {courses.data?.map((c) => <option key={c.code} value={c.code}>{c.code} {c.title}</option>)}
          </select>
        </label>
      </div>
      <div ref={end} />
    </section>
  );
}

function Turn({ turn: t, focus, onCite, onRetry, course }) {
  const cite = (n) => {
    const source = t.sources.find((s) => s.n === n);
    return source ? <button className={`cite ${focus === n ? "on" : ""}`} onClick={() => {
      onCite(n);
      document.getElementById(`${t.id}-${n}`)?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }} aria-label={`Source ${n}: ${source.title}`}>{n}</button> : null;
  };
  return (
    <li className="turn">
      <h2 className="asked">{t.question}</h2>
      <div className={`turn-body ${t.sources.length ? "with-sources" : ""}`}>
        <div className="answer" aria-busy={t.busy}>
          {t.busy && !t.text && <p className="loading" role="status">{t.sources.length ? "Reading the sources…" : "Searching the shelf…"}</p>}
          {t.text && <Prose text={plainMath(t.text)} cite={cite} />}
          {t.error && <div className="notice bad" role="alert"><p>{t.error.message}</p><button className="button small" onClick={onRetry}>Ask again</button></div>}
          {t.stopped && <p className="hint">Stopped before the answer finished.</p>}
          {t.mode === "missing" && <Missing turn={t} course={course} />}
          {(t.mode === "ai" || t.mode === "quoted") && <Verdict turn={t} />}
        </div>
        {t.sources.length > 0 && (
          <aside className="sources" aria-label="Sources">
            <h3>{t.busy ? "Reading" : t.sources.length === 1 ? "The source" : "The sources"}</h3>
            <ol>
              {t.sources.map((s) => (
                <li key={s.n} id={`${t.id}-${s.n}`} className={focus === s.n ? "on" : ""}>
                  <span className="source-n">{s.n}</span>
                  <div>
                    {s.kind === "answer" ? <Link to={`/questions/${s.questionId}`}>{s.title}</Link> : <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>}
                    <p className="meta"><span className="code">{s.course}</span><span>{s.topic}</span><span>{s.kind === "answer" ? "Accepted student answer" : "Library source"}</span></p>
                    <details open={focus === s.n || undefined}><summary>Passage used</summary><Prose text={s.text} /></details>
                  </div>
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>
    </li>
  );
}

function Verdict({ turn }) {
  const [sent, setSent] = useState(false);
  const { notify } = useApp();
  const rate = async (helpful) => {
    setSent(true);
    try { await api.post(`/ask/${turn.logId}/feedback`, { helpful }); } catch (error) { setSent(false); notify(error.message, "bad"); }
  };
  return (
    <div className="verdict">
      <p className="hint">{turn.mode === "ai" ? "Written by AI from the sources shown. Check them before an exam." : "Quoted word for word from the sources."}</p>
      {sent ? <p className="hint" role="status">Thanks, noted.</p> : <p className="rate">Did this help? <button onClick={() => rate(true)}>Yes</button><button onClick={() => rate(false)}>No</button></p>}
    </div>
  );
}

function Missing({ turn, course }) {
  return (
    <div className="gap-slot">
      <h3>The library has nothing on this yet</h3>
      {turn.similar?.length > 0 && (
        <>
          <p>Other students asked something close. Open it to follow the answer:</p>
          <ul className="similar">
            {turn.similar.map((s) => <li key={s.id}><Link to={`/questions/${s.id}`}>{s.title}</Link></li>)}
          </ul>
        </>
      )}
      <p>{turn.similar?.length ? "Not the same question?" : "Post it, and once an answer is accepted, Ask will know it for everyone."}</p>
      <Link className="button gap" to="/questions/new" state={{ title: turn.question, course }}>Post this question</Link>
    </div>
  );
}
