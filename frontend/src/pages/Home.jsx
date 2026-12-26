import { Link, useNavigate } from "react-router-dom";
import AskBox from "../components/AskBox.jsx";
import Shelf from "../components/Shelf.jsx";
import { Loading, Problem, QuestionRow } from "../components/ui.jsx";
import { useLoad, useTitle } from "../lib/app.jsx";

const TRY = ["What is a phantom read?", "Quick sort er worst case ki?", "How many hosts fit in a /26 subnet?"];

export default function Home() {
  useTitle();
  const navigate = useNavigate();
  const ask = (question) => navigate("/ask", { state: { question, key: Date.now() } });
  const courses = useLoad("/courses");
  const open = useLoad("/questions?status=open");
  const answered = useLoad("/questions?status=answered");

  return (
    <>
      <section className="hero">
        <h1>Written by students. Honest about its missing pages.</h1>
        <p className="lede">Ask a course question and Puthi answers only from sources students have added, with a link to each one. When it doesn’t know, it says so, and your question becomes the next page to fill.</p>
        <AskBox big onAsk={ask} />
        <ul className="tries" aria-label="Example questions">{TRY.map((q) => <li key={q}><button onClick={() => ask(q)}>{q}</button></li>)}</ul>
      </section>

      <section aria-labelledby="shelf-title">
        <div className="section-head">
          <h2 id="shelf-title">The shelf today</h2>
          <p className="hint">Each book is a topic, and taller books have more sources. Dashed slots have none yet.</p>
        </div>
        {courses.error ? <Problem error={courses.error} retry={courses.reload} /> : courses.data ? <Shelf courses={courses.data} /> : <div className="shelf ghost"><Loading label="Loading the shelf" /></div>}
      </section>

      <div className="split">
        <section aria-labelledby="gaps-title">
          <div className="section-head"><h2 id="gaps-title">Gaps people are waiting on</h2><Link to="/questions?status=open">All gaps</Link></div>
          <List load={open} empty="No gaps right now. Every question has an accepted answer." />
        </section>
        <section aria-labelledby="new-title">
          <div className="section-head"><h2 id="new-title">Filled by students</h2><Link to="/questions?status=answered">All answered</Link></div>
          <List load={answered} empty="Nothing here yet. Accept an answer and it joins the library." />
        </section>
      </div>
    </>
  );
}

function List({ load, empty }) {
  if (load.error) return <Problem error={load.error} retry={load.reload} />;
  if (!load.data) return <Loading />;
  if (!load.data.items.length) return <p className="empty-note">{empty}</p>;
  return <ul className="rows">{load.data.items.slice(0, 4).map((q) => <QuestionRow key={q._id} q={q} />)}</ul>;
}
