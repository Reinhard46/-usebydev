"use client";

import { useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { formatPlan, isPlanTurn, type ChatTurn } from "../../build/demo-chat";
import { matchesText } from "../../build/chat-state";

export function ChatSearch({ turns }: { turns: ChatTurn[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const results = !open ? [] : turns.map((turn, index) => {
    const reply = isPlanTurn(turn) ? formatPlan(turn) : turn.reply;
    const location = reply.toLowerCase().indexOf(query.trim().toLowerCase().split(/\s+/)[0]);
    return { question: turn.question, reply, index, start: Math.max(0, location - 52) };
  }).filter(item => matchesText(query, [item.question, item.reply])).reverse();

  function jump(index: number) {
    const item = document.querySelector<HTMLElement>('#demo-chat [data-chat-turn="' + index + '"]');
    if (!item) return;
    dialog.current?.close();
    const log = item.parentElement!;
    log.dispatchEvent(new Event("chat-search-jump"));
    item.focus({ preventScroll: true });
    log.scrollTop += item.getBoundingClientRect().top - log.getBoundingClientRect().top - 12;
  }

  return <>
    <button className="chat-find" type="button" aria-label="Search chat" title="Search chat" aria-haspopup="dialog"
      onClick={() => { setOpen(true); dialog.current?.showModal(); dialog.current?.querySelector("input")?.focus(); }}>
      <Search size={16} aria-hidden="true" />
    </button>
    <dialog className="chat-history" ref={dialog} onClose={() => setOpen(false)} aria-label="Search chat history">
      <header><strong>Chat history</strong><button type="button" aria-label="Close search" onClick={() => dialog.current?.close()}><X size={17} /></button></header>
      <input type="search" placeholder="Search messages and plans…" aria-label="Search messages" value={query}
        onChange={event => setQuery(event.target.value)} />
      <small role="status">{results.length ? results.length + (results.length === 1 ? " result" : " results") : "No matching messages"}</small>
      <div>
        {results.map(item => <button type="button" key={item.index} onClick={() => jump(item.index)}>
          <strong>{item.question}</strong>
          <span>{item.start ? "…" : ""}{item.reply.slice(item.start, item.start + 180)}</span>
        </button>)}
      </div>
    </dialog>
  </>;
}
