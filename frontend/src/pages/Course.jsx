import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Field, Icon, Loading, Person, Problem, QuestionRow, Toggle, useAuthed } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useApp, useLoad, useTitle } from "../lib/app.jsx";
import { NotFound } from "./Errors.jsx";

const KINDS = { article: "Article", video: "Video", docs: "Official docs", interactive: "Interactive", notes: "Notes" };

export default function Course() {
  const { code } = useParams();
  const [params, setParams] = useSearchParams();
  const { user, notify } = useApp();
  const courses = useLoad("/courses");
  const list = useLoad(`/courses/${encodeURIComponent(code)}/resources`);
  const wanted = params.get("topic");
  const filled = useLoad(`/questions?${new URLSearchParams({ status: "answered", course: code, ...(wanted && { topic: wanted }) })}`);
  const [adding, setAdding] = useState(false);
  const authed = useAuthed();
  const course = courses.data?.find((c) => c.code === code);
  useTitle(course ? `${course.code} ${course.title}` : "Course");

  const error = courses.error || list.error;
  if (error) return <Problem error={error} retry={() => { courses.reload(); list.reload(); }} />;
  if (!courses.data || !list.data) return <Loading />;
  if (!course) return <NotFound />;

  const topic = course.topics.some((t) => t.name === params.get("topic")) ? params.get("topic") : "";
  const shown = list.data.filter((r) => !topic || r.topic === topic);
  const refresh = () => { list.reload(); courses.reload(); };
  const remove = async (r) => {
    if (!confirm(`Remove “${r.title}” from the library? Ask will stop citing it.`)) return;
    try { await api.delete(`/resources/${r._id}`); notify("Source removed"); refresh(); } catch (e) { notify(e.message, "bad"); }
  };

  return (
    <section className="page">
      <p className="crumb"><Link to="/library">Library</Link></p>
      <div className="page-head">
        <div><p className="code">{course.code}</p><h1>{course.title}</h1><p className="lede">{course.summary}</p></div>
        <button className="button primary" onClick={authed(() => setAdding(true))}>Add a source</button>
      </div>
      <div className="course-layout">
        <nav className="topics" aria-label="Topics">
          {[{ name: "", label: "All topics", sources: course.topics.reduce((n, t) => n + t.sources, 0) }, ...course.topics].map((t) => (
            <button key={t.name} aria-pressed={topic === t.name} className={t.sources ? "" : "none"} onClick={() => setParams(t.name ? { topic: t.name } : {}, { replace: true })}>
              {t.label || t.name}<span>{t.sources || "empty"}</span>
            </button>
          ))}
        </nav>
        <div>
          {adding && <AddSource key={topic} course={course} topic={topic} onClose={() => setAdding(false)} onAdded={(source) => { setAdding(false); if (source.status === "held") notify("Saved, but held for a moderator. See the note on it.", "bad"); else notify("Checked and added. Ask can cite it now."); refresh(); }} />}
          {shown.length === 0 && !adding && filled.data?.items.length === 0 && (
            <div className="gap-slot">
              <h2>No sources on {topic || "this course"} yet</h2>
              <p>Know a page or video that explains it well? Add it with a few lines on what it teaches.</p>
              <button className="button gap" onClick={authed(() => setAdding(true))}>Add the first source</button>
            </div>
          )}
          <ul className="resources">
            {shown.map((r) => (
              <li key={r._id}>
                <h2><a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}<Icon name="out" /></a></h2>
                <p className="meta"><span>{r.topic}</span><span>{KINDS[r.kind]}</span><span>added by <Person name={r.addedBy?.username} /></span></p>
                {r.status === "held" && <div className="doubt"><p><strong>Held by the AI check.</strong> {r.note}</p><p>Only you and moderators can see this. Ask does not use it.</p></div>}
                <p>{r.notes}</p>
                <div className="actions">
                  <Toggle key={`${r._id}-${user?.id}`} path={`/resources/${r._id}/helpful`} on={r.markedHelpful} count={r.helpful} icon="check" onLabel="Helped me" offLabel="Helped me" />
                  {r.canEdit && <button className="link danger" onClick={() => remove(r)}>Remove</button>}
                </div>
              </li>
            ))}
          </ul>
          {filled.data?.items.length > 0 && <section className="filled"><h2>Answered by students</h2><ul className="rows">{filled.data.items.map((q) => <QuestionRow key={q._id} q={q} />)}</ul></section>}
          <p className="after"><Link to={`/questions?course=${course.code}`}>All questions in {course.code}</Link></p>
        </div>
      </div>
    </section>
  );
}

function AddSource({ course, topic, onClose, onAdded }) {
  const [form, setForm] = useState({ topic: topic || course.topics[0], title: "", url: "", kind: "article", notes: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const bind = (name) => ({ id: `source-${name}`, value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }), "aria-describedby": `source-${name}-note`, "aria-invalid": Boolean(error?.fields[name]) });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { onAdded(await api.post("/resources", { ...form, course: course.code })); } catch (err) { setError(err); setBusy(false); }
  };
  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>Add a source to {course.code}</h2>
      <Field label="Title" id="source-title" error={error?.fields.title}><input {...bind("title")} autoFocus /></Field>
      <Field label="Link" id="source-url" error={error?.fields.url}><input {...bind("url")} type="url" placeholder="https://" /></Field>
      <div className="pair">
        <Field label="Topic" id="source-topic"><select {...bind("topic")}>{course.topics.map((t) => <option key={t.name}>{t.name}</option>)}</select></Field>
        <Field label="Type" id="source-kind"><select {...bind("kind")}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      </div>
      <Field label="What does it teach?" id="source-notes" error={error?.fields.notes} hint={`Write the key points in your own words. Ask reads these notes, not the linked page. ${form.notes.trim().length} of at least 80 characters.`}><textarea {...bind("notes")} rows={6} /></Field>
      {error && !Object.keys(error.fields).length && <p className="field-error" role="alert">{error.message}</p>}
      <div className="actions"><button className="button primary" disabled={busy}>{busy ? "Checking…" : "Add source"}</button><button type="button" className="button" onClick={onClose}>Cancel</button></div>
    </form>
  );
}
