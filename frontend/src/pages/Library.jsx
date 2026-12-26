import { useState } from "react";
import { Link } from "react-router-dom";
import Shelf from "../components/Shelf.jsx";
import { Loading, Problem } from "../components/ui.jsx";
import { plural, useLoad, useTitle } from "../lib/app.jsx";

export default function Library() {
  useTitle("Library");
  const { data, error, reload } = useLoad("/courses");
  const [filter, setFilter] = useState("");
  const words = filter.toLowerCase().trim();
  const shown = data?.map((c, i) => ({ ...c, glaze: i })).filter((c) => [c.code, c.title, ...c.topics.map((t) => t.name)].some((s) => s.toLowerCase().includes(words)));
  return (
    <section className="page">
      <div className="page-head">
        <h1>Library</h1>
        <div><label className="sr" htmlFor="filter">Filter courses and topics</label><input id="filter" type="search" placeholder="Filter courses and topics" value={filter} onChange={(e) => setFilter(e.target.value)} /></div>
      </div>
      {error && <Problem error={error} retry={reload} />}
      {!data && !error && <Loading />}
      <div className="courses">{shown?.map((c) => (
        <article className="course" key={c.code}>
          <div className="course-text">
            <p className="code">{c.code}</p>
            <h2><Link to={`/library/${c.code}`}>{c.title}</Link></h2>
            <p>{c.summary}</p>
            <p className="hint">{plural(c.topics.reduce((n, t) => n + t.sources, 0), "source")}{c.openQuestions > 0 && <>, {plural(c.openQuestions, "open question")}</>}</p>
          </div>
          <Shelf courses={[c]} single />
        </article>
      ))}</div>
      {shown?.length === 0 && <p className="empty-note">No course or topic matches “{filter}”. <button className="link" onClick={() => setFilter("")}>Clear the filter</button></p>}
    </section>
  );
}
