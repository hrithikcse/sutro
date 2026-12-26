import { useState } from "react";
import { Icon } from "./ui.jsx";

export default function AskBox({ onAsk, busy, onStop, placeholder = "Why does Dijkstra fail with negative edges?", autoFocus, big }) {
  const [text, setText] = useState("");
  const submit = (e) => {
    e?.preventDefault();
    if (busy) return;
    if (!text.trim()) return document.getElementById("ask").focus();
    onAsk(text.trim());
    setText("");
  };
  return (
    <form className={`askbox ${big ? "big" : ""}`} onSubmit={submit}>
      <label className="sr" htmlFor="ask">Your question</label>
      <textarea id="ask" rows={1} maxLength={500} value={text} placeholder={placeholder} autoFocus={autoFocus && matchMedia("(pointer: fine)").matches}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }} />
      {busy ? <button type="button" className="button" onClick={onStop}>Stop</button>
        : <button className="button primary">Ask <Icon name="send" /></button>}
    </form>
  );
}
