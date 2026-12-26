import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Field, Loading } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useApp, useTitle } from "../lib/app.jsx";

export default function SignIn() {
  const { user, setUser, demoLogin, loading } = useApp();
  const { state } = useLocation();
  const [fresh, setFresh] = useState(false);
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useTitle(fresh ? "Create an account" : "Sign in");
  if (loading) return <Loading />;
  if (user) return <Navigate to={state?.from && state.from !== "/signin" ? state.from : "/"} replace state={state?.carry} />;

  const go = async (path, body) => {
    setBusy(true);
    setError(null);
    try { setUser((await api.post(path, body)).user); } catch (e) { setError(e); setBusy(false); }
  };
  const bind = (name) => ({ id: name, value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }), "aria-describedby": `${name}-note`, "aria-invalid": Boolean(error?.fields[name]) });
  return (
    <section className="page signin">
      <h1>{fresh ? "Create an account" : "Sign in"}</h1>
      <p>You can read and ask without an account. You need one to post, answer and add sources.</p>
      <form onSubmit={(e) => { e.preventDefault(); go(fresh ? "/auth/signup" : "/auth/login", form); }} noValidate>
        <Field label="Username" id="username" error={error?.fields.username} hint={fresh ? "3 to 20 letters, numbers or underscores." : null}><input {...bind("username")} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus /></Field>
        <Field label="Password" id="password" error={error?.fields.password} hint={fresh ? "At least 8 characters. There is no password reset, so keep it somewhere safe." : null}><input {...bind("password")} type="password" autoComplete={fresh ? "new-password" : "current-password"} /></Field>
        {error && !Object.keys(error.fields).length && <p className="field-error" role="alert">{error.message}</p>}
        <button className="button primary wide" disabled={busy || !form.username || !form.password}>{fresh ? "Create account" : "Sign in"}</button>
      </form>
      {demoLogin && <button className="button wide" disabled={busy} onClick={() => go("/auth/demo")}>Try the demo account</button>}
      <p>{fresh ? "Already have an account?" : "New here?"} <button className="link" onClick={() => { setFresh(!fresh); setError(null); }}>{fresh ? "Sign in" : "Create an account"}</button></p>
    </section>
  );
}
