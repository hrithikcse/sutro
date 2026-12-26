import { Link, useRouteError } from "react-router-dom";
import { useTitle } from "../lib/app.jsx";

export function NotFound() {
  useTitle("Page not found");
  return <section className="page narrow"><h1>This page isn’t on the shelf</h1><p>The link may be old, or the post was deleted.</p><p><Link className="button" to="/library">Browse the library</Link></p></section>;
}
export function Crash() {
  console.error(useRouteError());
  return <section className="page narrow wrap"><h1>This page stopped working</h1><p>Reload to try again. Anything you already posted is saved.</p><p><button className="button" onClick={() => location.reload()}>Reload</button></p></section>;
}
