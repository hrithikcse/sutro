import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Loading, Problem, QuestionRow } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, plural, useApp, useLoad, useTitle } from "../lib/app.jsx";
import { NotFound } from "./Errors.jsx";

export default function Profile() {
  const { username } = useParams();
  const { user, setUser, notify } = useApp();
  const { data: p, error, reload } = useLoad(`/users/${encodeURIComponent(username)}`);
  const mine = user?.username === p?.username;
  const saved = useLoad(mine ? "/users/me/bookmarks" : null);
  const [tab, setTab] = useState("answers");
  const [bio, setBio] = useState(null);
  useTitle(username);

  if (error?.status === 404) return <NotFound />;
  if (!p) return error ? <Problem error={error} retry={reload} /> : <Loading />;
  const save = async (e) => {
    e.preventDefault();
    try { setUser((await api.patch("/users/me", { bio })).user); setBio(null); reload(); notify("Bio saved"); } catch (err) { notify(err.message, "bad"); }
  };
  const accepted = p.answers.filter((a) => a.accepted).length;
  const tabs = [["answers", "Answers"], ["questions", "Questions"], ...(mine ? [["saved", "Saved"]] : [])];
  return (
    <section className="page narrow">
      <h1>{p.username}</h1>
      <p className="meta"><span>{p.role === "moderator" ? "Moderator" : "Student"}</span><span>joined {ago(p.joined)}</span><span>{accepted ? `filled ${plural(accepted, "gap")} in the library` : "no accepted answers yet"}</span></p>
      {bio === null ? <p>{p.bio || (mine ? "You haven’t written a bio." : "")} {mine && <button className="link" onClick={() => setBio(p.bio)}>Edit bio</button>}</p> : (
        <form onSubmit={save}><label htmlFor="bio">Bio</label><textarea id="bio" rows={3} maxLength={280} value={bio} onChange={(e) => setBio(e.target.value)} autoFocus /><div className="actions"><button className="button primary small">Save bio</button><button type="button" className="button small" onClick={() => setBio(null)}>Cancel</button></div></form>
      )}
      <div className="tabs">{tabs.map(([key, label]) => <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}</div>
      {tab === "answers" && (p.answers.length ? <ul className="rows">{p.answers.map((a) => (
        <li className="row" key={a._id}><div className="row-main"><Link className="row-title" to={`/questions/${a.question._id}`}>{a.question.title}</Link><p className="snippet">{a.body}</p></div>{a.accepted && <p className="status in">In the library</p>}</li>
      ))}</ul> : <p className="empty-note">No answers yet. {mine && <Link to="/questions?status=open">Find a gap to fill</Link>}</p>)}
      {tab === "questions" && (p.questions.length ? <ul className="rows">{p.questions.map((q) => <QuestionRow key={q._id} q={q} />)}</ul> : <p className="empty-note">No questions yet.</p>)}
      {tab === "saved" && (saved.data?.length ? <ul className="rows">{saved.data.map((q) => <QuestionRow key={q._id} q={q} />)}</ul> : <p className="empty-note">Nothing saved. Press Save on a question to keep it here.</p>)}
    </section>
  );
}
