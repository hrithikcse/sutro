import { Link } from "react-router-dom";
import { plural } from "../lib/app.jsx";

// Each topic is a book. Height shows how many sources it has; a topic with none is an empty slot.
export default function Shelf({ courses, single }) {
  return (
    <div className={`shelf ${single ? "single" : ""}`}>
      <ul className="shelf-scroll" tabIndex={0} aria-label="Topics on the shelf">
        {courses.map((course, c) => (
          <li className="shelf-group" key={course.code}>
            <ul className="spines">
              {course.topics.map((topic) => (
                <li key={topic.name}>
                  <Link
                    to={`/library/${course.code}?topic=${encodeURIComponent(topic.name)}`}
                    className={`spine ${topic.sources ? `glaze-${(course.glaze ?? c) % 6}` : "empty"}`}
                    style={{ "--h": `${Math.min(142 + topic.sources * 26, 220)}px` }}
                    aria-label={`${course.code}, ${topic.name}: ${topic.sources ? plural(topic.sources, "source") : "no sources yet"}`}
                  >
                    <span>{topic.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {!single && <Link className="shelf-label" to={`/library/${course.code}`}>{course.code}</Link>}
          </li>
        ))}
      </ul>
    </div>
  );
}
