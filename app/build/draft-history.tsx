"use client";

import { matchesText } from "./chat-state";
import { useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, X } from "lucide-react";
import { workspaceDateFormatter } from "../settings/workspace-region";
import { isPlanTurn, type ChatTurn } from "./demo-chat";

export default function DraftHistory({ drafts, onPick, onClose }: {
  drafts: { turns: ChatTurn[]; name?: string; prompt?: string; images?: { name: string }[] }[];
  onPick: (index: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const matches = drafts.map(({ turns, prompt, images, name }) => matchesText(query, [
    name ?? "",
    prompt ?? "", ...(images ?? []).map(item => item.name), ...turns.map(turn =>
      turn.question + " " + (isPlanTurn(turn) ? turn.brief + " " + turn.sections.flatMap(s => s.items).join(" ") : turn.reply)),
  ]));
  const formatter = workspaceDateFormatter({ dateStyle: "short", timeStyle: "medium" });
  useLayoutEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => panel?.close();
  }, []);

  return <dialog ref={dialog} className="account-dialog draft-history" aria-labelledby="draft-history-title"
    onCancel={(event) => event.stopPropagation()} onClose={(event) => {
      event.stopPropagation();
      if (!event.currentTarget.open) onClose();
    }}>
    <header className="account-dialog-heading">
      <h2 id="draft-history-title">Draft history</h2>
      <button type="button" className="icon-button" aria-label="Close draft list" onClick={() => dialog.current?.close()}>
        <X size={18} aria-hidden="true" />
      </button>
    </header>
    <input type="search" value={query} aria-label="Search draft history" placeholder="Find a draft in this tab…"
      onChange={event => setQuery(event.target.value)} />
    {!matches.some(Boolean) && <p role="status">No matching drafts.</p>}
    <ul>
      {drafts.map(({ turns, prompt, images, name }, index) => {
        if (!matches[index]) return null;
        const title = turns.find(isPlanTurn)?.question ?? turns[0]?.question;
        const timestamp = Date.parse(turns.at(-1)?.createdAt ?? "");
        return <li key={index}>
          <button type="button" onClick={() => {
            dialog.current?.close();
            onPick(index);
          }}>
            <span>{name || title || prompt?.trim() || images?.[0]?.name || "Photo draft · reattach photos"}</span>
            <small>{Number.isFinite(timestamp) && formatter.format(timestamp) + " · "}
              {!turns.length ? "Unsent" : turns.length === 1 ? "1 message" : turns.length + " messages"}</small>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </li>;
      })}
    </ul>
  </dialog>;
}
