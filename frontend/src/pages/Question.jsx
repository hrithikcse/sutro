import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Icon, Loading, Person, Problem, Prose, Toggle, useAuthed } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, plural, useApp, useLoad, useTitle } from "../lib/app.jsx";
import { NotFound } from "./Errors.jsx";

export default function Question() {
  const { id } = useParams();
  const { data: q, error, reload } = useLoad(`/questions/${id}`);
  const { user, notify, setUser } = useApp();
  const [editing, setEditing] = useState(false);
  const navigate = useNavigate();
  useTitle(q?.title || "Question");

  if (error?.status === 404) return <NotFound />;
  if (!q) return error ? <Problem error={error} retry={reload} /> : <Loading />;

  const act = async (fn, done) => {
    try { await fn(); if (done) notify(done); await reload(); return true; } catch (e) { notify(e.message, "bad"); return false; }
  };
  const remove = async () => {
    if (!confirm("Delete this question and all its answers? This can’t be undone.")) return;
    try { await api.delete(`/questions/${id}`); notify("Question deleted"); navigate("/questions", { replace: true }); } catch (e) { notify(e.message, "bad"); }
  };
  const viewer = user?.id || "guest"; // remounts the toggles when the person signs in or out

  return (
    <article className="page thread">
      <p className="crumb"><Link to="/questions">Questions</Link> <Link className="code" to={`/library/${q.course}`}>{q.course}</Link> {q.topic}</p>
      {editing ? <EditQuestion q={q} onCancel={() => setEditing(false)} onSave={async (body) => (await act(() => api.patch(`/questions/${id}`, body), "Question saved")) && setEditing(false)} /> : (
        <>
          <h1>{q.title}</h1>
          <p className="meta"><span>Asked by <Person name={q.author} /></span><span>{ago(q.createdAt)}</span><span className={`status ${q.answered ? "in" : "gap"}`}>{q.answered ? "In the library" : "Gap"}</span></p>
          {q.body && <Prose text={q.body} />}
          {q.images.length > 0 && <div className="images">{q.images.map((img, i) => <a key={img} href={`/api/images/${img}`} target="_blank" rel="noreferrer"><img src={`/api/images/${img}`} alt={`Attachment ${i + 1} from ${q.author || "the author"}`} loading="lazy" /></a>)}</div>}
        </>
      )}
      <div className="actions" key={viewer}>
        {!q.answered && <Toggle className="wait" path={`/questions/${id}/wait`} on={q.isWaiting} count={q.waiting} icon="bell" onLabel="Waiting" offLabel="I need this too" />}
        <Toggle path={`/questions/${id}/vote`} on={q.voted} count={q.votes} icon="up" onLabel="Good question" offLabel="Good question" />
        <Toggle path={`/questions/${id}/bookmark`} on={q.bookmarked} icon="save" onLabel="Saved" offLabel="Save" onChange={({ on }) => setUser({ ...user, bookmarks: on ? [...user.bookmarks, id] : user.bookmarks.filter((b) => b !== id) })} />
        {q.canEdit ? <><button className="link" onClick={() => setEditing(!editing)}>Edit</button><button className="link danger" onClick={remove}>Delete</button></> : <Report path={`/questions/${id}/report`} />}
      </div>

      <h2 className="answers-title">{q.answers.length ? plural(q.answers.length, "answer") : "No answers yet"}</h2>
      {q.answers.map((a) => <Answer key={`${a._id}-${viewer}`} a={a} q={q} act={act} />)}
      <Reply id={id} answered={q.answered} onSend={(body) => act(() => api.post(`/questions/${id}/answers`, { body }), "Answer posted")} />
    </article>
  );
}

function Report({ path }) {
  const { notify } = useApp();
  const [done, setDone] = useState(false);
  const authed = useAuthed();
  const send = authed(async () => {
    try {
      const { on } = await api.post(path);
      setDone(on);
      notify(on ? "Reported. A moderator will look at it." : "Report withdrawn");
    } catch (e) { notify(e.message, "bad"); }
  });
  return <button className="link quiet" onClick={send}>{done ? "Withdraw report" : "Report"}</button>;
}

function Answer({ a, q, act }) {
  const { user } = useApp();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(a.body);
  const [busy, setBusy] = useState(false);
  const accept = async () => {
    setBusy(true);
    await act(() => api.post(`/answers/${a._id}/accept`), a.accepted ? "Taken out of the library" : "Accepted. Ask can cite this answer now.");
    setBusy(false);
  };
  return (
    <section className={`answer-card ${a.accepted ? "accepted" : ""}`} aria-label={`Answer by ${a.author || "deleted user"}`}>
      {a.accepted && <p className="stamp"><Icon name="check" /> Accepted, and now part of the library</p>}
      {editing ? (
        <form onSubmit={async (e) => { e.preventDefault(); if (await act(() => api.patch(`/answers/${a._id}`, { body: text }), "Answer saved")) setEditing(false); }}>
          <label className="sr" htmlFor={`edit-${a._id}`}>Edit answer</label>
          <textarea id={`edit-${a._id}`} rows={8} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          <div className="actions"><button className="button primary small">Save answer</button><button type="button" className="button small" onClick={() => { setText(a.body); setEditing(false); }}>Cancel</button></div>
        </form>
      ) : <Prose text={a.body} />}
      {a.doubt && <div className="doubt"><p><strong>The AI check doubts this answer.</strong> {a.doubt}</p><p>AI can be wrong too. Until the author fixes it or a moderator accepts it, Ask won’t use it.</p></div>}
      <p className="meta"><Person name={a.author} /><span>{ago(a.createdAt)}</span></p>
      <div className="actions">
        <Toggle path={`/answers/${a._id}/vote`} on={a.voted} count={a.votes} icon="up" onLabel="Useful" offLabel="Useful" />
        {q.canAccept && <button className={`button small ${a.accepted ? "" : "primary"}`} disabled={busy || (a.doubt && !a.accepted && user?.role !== "moderator")} onClick={accept}>{a.accepted ? "Undo accept" : "Accept answer"}</button>}
        {a.canEdit ? <><button className="link" onClick={() => setEditing(!editing)}>Edit</button><button className="link danger" onClick={() => confirm("Delete this answer? This can’t be undone.") && act(() => api.delete(`/answers/${a._id}`), "Answer deleted")}>Delete</button></> : <Report path={`/answers/${a._id}/report`} />}
      </div>
    </section>
  );
}

function Reply({ id, answered, onSend }) {
  const { user } = useApp();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  if (!user) return <p className="empty-note"><Link to="/signin" state={{ from: `/questions/${id}` }}>Sign in</Link> to answer this question.</p>;
  return (
    <form className="reply" onSubmit={async (e) => { e.preventDefault(); setBusy(true); if (await onSend(text)) setText(""); setBusy(false); }}>
      <label htmlFor="reply">{answered ? "Add another answer" : "Fill this gap"}</label>
      <textarea id="reply" rows={6} value={text} onChange={(e) => setText(e.target.value)} aria-describedby="reply-note" />
      <p className="hint" id="reply-note">Write it so it makes sense on its own. If it’s accepted, Ask will quote it. Use ``` around code.</p>
      <button className="button primary" disabled={busy || text.trim().length < 20}>{busy ? "Checking…" : "Post answer"}</button>
    </form>
  );
}

function EditQuestion({ q, onSave, onCancel }) {
  const [form, setForm] = useState({ title: q.title, body: q.body });
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); onSave(form); }}>
      <div className="field"><label htmlFor="edit-title">Your question</label><input id="edit-title" value={form.title} maxLength={160} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></div>
      <div className="field"><label htmlFor="edit-body">Details</label><textarea id="edit-body" rows={7} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
      <div className="actions"><button className="button primary small">Save question</button><button type="button" className="button small" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
