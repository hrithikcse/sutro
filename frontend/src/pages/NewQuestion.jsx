import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Field, Loading } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useApp, useLoad, useTitle } from "../lib/app.jsx";
import { shrink } from "../lib/image.js";

export default function NewQuestion() {
  useTitle("Post a question");
  const { user, loading, notify } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const courses = useLoad("/courses");
  const [form, setForm] = useState({ title: location.state?.title || "", body: "", course: location.state?.course || "", topic: "" });
  const [images, setImages] = useState([]);
  const [similar, setSimilar] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (form.title.trim().length < 12) { setSimilar([]); return; }
    let live = true;
    const timer = setTimeout(() => api.get(`/questions/similar?q=${encodeURIComponent(form.title.slice(0, 200))}`).then((s) => live && setSimilar(s)).catch(() => {}), 450);
    return () => { live = false; clearTimeout(timer); };
  }, [form.title]);

  if (loading) return <Loading />;
  if (!user) return <Navigate to="/signin" replace state={{ from: "/questions/new", carry: location.state }} />;

  const topics = courses.data?.find((c) => c.code === form.course)?.topics || [];
  const bind = (name) => ({ id: `q-${name}`, value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value, ...(name === "course" && { topic: "" }) }), "aria-describedby": `q-${name}-note`, "aria-invalid": Boolean(error?.fields?.[name]) });
  const pick = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    try {
      const small = await Promise.all(files.slice(0, 3 - images.length).map((f) => shrink(f)));
      setImages([...images, ...small.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
      if (files.length + images.length > 3) notify("You can attach 3 images. The rest were left out.", "bad");
    } catch (err) { notify(err.message, "bad"); }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!form.course) return setError({ fields: { course: "Pick the course this belongs to." } });
    setBusy(true);
    const body = new FormData();
    for (const [k, v] of Object.entries(form)) body.append(k, v);
    for (const { file } of images) body.append("images", file);
    try {
      const { _id } = await api.post("/questions", body);
      notify("Question posted. You’ll be told when it’s answered.");
      navigate(`/questions/${_id}`, { replace: true });
    } catch (err) { setError(err); setBusy(false); }
  };

  return (
    <section className="page narrow">
      <h1>Post a question</h1>
      <form onSubmit={submit} noValidate>
        <Field label="Your question" id="q-title" error={error?.fields.title} hint="One clear sentence works best."><input {...bind("title")} maxLength={160} autoFocus /></Field>
        {similar.length > 0 && (
          <div className="gap-slot compact" role="status">
            <p>Already asked? Open one and press “I need this too” to follow it.</p>
            <ul className="similar">{similar.map((s) => <li key={s.id}><Link to={`/questions/${s.id}`} target="_blank">{s.title}</Link> <span className="code">{s.course}</span></li>)}</ul>
          </div>
        )}
        <div className="pair">
          <Field label="Course" id="q-course" error={error?.fields.course}><select {...bind("course")}><option value="">Pick a course</option>{courses.data?.map((c) => <option key={c.code} value={c.code}>{c.code} {c.title}</option>)}</select></Field>
          <Field label="Topic (optional)" id="q-topic"><select {...bind("topic")} disabled={!topics.length}><option value="">Not sure</option>{topics.map((t) => <option key={t.name}>{t.name}</option>)}</select></Field>
        </div>
        <Field label="Details (optional)" id="q-body" error={error?.fields.body} hint="What have you tried, and where did you get stuck? Use ``` around code."><textarea {...bind("body")} rows={7} /></Field>
        <div className="field">
          <span className="label">Images (optional)</span>
          <div className="thumbs">
            {images.map((img, i) => <figure key={img.url}><img src={img.url} alt={`Attachment ${i + 1}`} /><button type="button" className="link danger" onClick={() => setImages(images.filter((x) => x !== img))}>Remove</button></figure>)}
            {images.length < 3 && <label className="button small file">Attach images<input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={pick} /></label>}
          </div>
          {error?.fields.images && <p className="field-error">{error.fields.images}</p>}
        </div>
        {error?.message && !Object.keys(error.fields).length && <p className="field-error" role="alert">{error.message}</p>}
        <button className="button primary" disabled={busy}>{busy ? "Checking…" : "Post question"}</button>
      </form>
    </section>
  );
}
