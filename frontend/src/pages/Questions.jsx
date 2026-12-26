import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loading, Problem, QuestionRow } from "../components/ui.jsx";
import { plural, useLoad, useTitle } from "../lib/app.jsx";

const TABS = [["all", "All"], ["open", "Gaps"], ["answered", "In the library"]];

export default function Questions() {
  useTitle("Questions");
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "all", course = params.get("course") || "", q = params.get("q") || "", page = Number(params.get("page")) || 1;
  const [text, setText] = useState(q);
  const courses = useLoad("/courses");
  const query = new URLSearchParams({ status, page, ...(course && { course }), ...(q && { q }) });
  const { data, error, reload } = useLoad(`/questions?${query}`);
  const set = (change) => {
    const next = { status, course, q, page: 1, ...change };
    setParams(Object.fromEntries(Object.entries(next).filter(([k, v]) => v && !(k === "status" && v === "all") && !(k === "page" && v === 1))));
  };
  return (
    <section className="page">
      <div className="page-head"><h1>Questions</h1><Link className="button primary" to="/questions/new">Post a question</Link></div>
      <div className="filters">
        <div className="tabs">{TABS.map(([key, label]) => <button key={key} aria-pressed={status === key} onClick={() => set({ status: key })}>{label}</button>)}</div>
        <form role="search" onSubmit={(e) => { e.preventDefault(); set({ q: text.trim() }); }}>
          <label className="sr" htmlFor="q">Search questions</label>
          <input id="q" type="search" placeholder="Search questions" value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value) set({ q: "" }); }} />
        </form>
        <div><label className="sr" htmlFor="course">Course</label>
          <select id="course" value={course} onChange={(e) => set({ course: e.target.value })}><option value="">All courses</option>{courses.data?.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}</select></div>
      </div>
      {status === "open" && <p className="hint">These have no accepted answer yet. The most awaited come first.</p>}
      {error && <Problem error={error} retry={reload} />}
      {!data && !error && <Loading />}
      {data && (data.items.length ? <ul className="rows">{data.items.map((x) => <QuestionRow key={x._id} q={x} />)}</ul>
        : <p className="empty-note">{q ? `No question matches “${q}”.` : "No questions here yet."} <Link to="/questions/new" state={{ title: q }}>Post one</Link></p>)}
      {data?.pages > 1 && (
        <nav className="pager" aria-label="Pages">
          <button className="button small" disabled={page <= 1} onClick={() => set({ page: page - 1 })}>Newer</button>
          <span>Page {page} of {data.pages}, {plural(data.total, "question")}</span>
          <button className="button small" disabled={page >= data.pages} onClick={() => set({ page: page + 1 })}>Older</button>
        </nav>
      )}
    </section>
  );
}
