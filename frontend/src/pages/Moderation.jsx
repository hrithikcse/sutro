import { Link } from "react-router-dom";
import { Loading, Problem } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { plural, useApp, useLoad, useTitle } from "../lib/app.jsx";

export default function Moderation() {
  useTitle("Moderation");
  const { notify } = useApp();
  const { data, error, reload } = useLoad("/moderation");
  if (error) return <Problem error={error} />;
  if (!data) return <Loading />;
  const { ai = 0, quoted = 0, missing = 0 } = data.asks;
  const total = ai + quoted + missing, rated = data.helpful + data.unhelpful;
  const act = async (fn, text) => { try { await fn(); notify(text); reload(); } catch (e) { notify(e.message, "bad"); } };
  return (
    <section className="page">
      <h1>Moderation</h1>
      <div className="split">
        <section>
          <h2>Sources held by the AI check</h2>
          {data.held.length ? <ul className="rows held">{data.held.map((r) => (
            <li className="row stack" key={r._id}>
              <a className="row-title" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
              <p className="meta"><span className="code">{r.course}</span><span>{r.topic}</span><span>by {r.author || "deleted user"}</span></p>
              <div className="doubt"><p>{r.note}</p></div>
              <p>{r.notes}</p>
              <div className="actions"><button className="button small" onClick={() => act(() => api.post(`/resources/${r._id}/approve`), "Approved. Ask can cite it now.")}>Approve</button><button className="link danger" onClick={() => confirm("Delete this source? This can’t be undone.") && act(() => api.delete(`/resources/${r._id}`), "Source deleted")}>Delete</button></div>
            </li>))}</ul> : <p className="empty-note">Nothing is waiting.</p>}
          <h2>Reported posts</h2>
          {data.reported.length ? <ul className="rows">{data.reported.map((r) => (
            <li className="row stack" key={r._id}>
              <Link className="row-title" to={`/questions/${r.questionId}`}>{r.text}</Link>
              <p className="meta"><span>{r.type === "questions" ? "Question" : "Answer"} by {r.author || "deleted user"}</span><span>{plural(r.reports, "report")}</span></p>
              <div className="actions"><button className="button small" onClick={() => act(() => api.post(`/moderation/${r.type}/${r._id}/dismiss`), "Reports dismissed")}>Keep post</button><button className="link danger" onClick={() => confirm("Delete this post? This can’t be undone.") && act(() => api.delete(`/${r.type}/${r._id}`), "Post deleted")}>Delete post</button></div>
            </li>))}</ul> : <p className="empty-note">No reports to review.</p>}
        </section>
        <section>
          <h2>Ask, last 30 days</h2>
          {total ? <>
            <div className="bar" role="img" aria-label={`${ai + quoted} answered, ${missing} not in the library`}><span className="bar-in" style={{ flexGrow: ai + quoted }} /><span className="bar-gap" style={{ flexGrow: missing }} /></div>
            <dl className="facts">
              <div><dt>Answered from sources</dt><dd>{ai + quoted}</dd></div><div><dt>Not in the library</dt><dd>{missing}</dd></div>
              <div><dt>Rated helpful</dt><dd>{rated ? `${data.helpful} of ${rated}` : "No ratings yet"}</dd></div><div><dt>AI writing</dt><dd>{data.ai ? "On" : "Off"}</dd></div>
            </dl>
            <h3>What people couldn’t find</h3>
            {data.missed.length ? <ol className="missed">{data.missed.map((m) => <li key={m.question}><span>{m.question}</span><span>{plural(m.count, "time")}</span></li>)}</ol> : <p className="hint">Nothing missed.</p>}
          </> : <p className="empty-note">Nobody has used Ask yet.</p>}
        </section>
      </div>
    </section>
  );
}
