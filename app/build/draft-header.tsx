import { useLayoutEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Folder, Pencil, X } from "lucide-react";
import "./draft-header.css";

type Props = {
  name: string;
  suggestion: string;
  change: (name: string) => void;
  saved: string;
  photos: boolean;
  failed: boolean;
  retry: () => void;
  close: () => void;
  active: boolean;
  busy: boolean;
};

export function DraftHeader({ name, suggestion, change, saved, photos, failed, retry, close, active, busy }: Props) {
  const [editing, setEditing] = useState(false);
  const initial = useRef("");
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const title = name.trim() || suggestion;

  useLayoutEffect(() => {
    if (editing) {
      field.current?.focus({ preventScroll: true });
      field.current?.select();
    }
  }, [editing]);

  function finish(restore = false) {
    const text = field.current?.value.trim() ?? "";
    change(restore ? initial.current : text);
    setEditing(false);
  }

  return <div className="draft-header">
    <div className="draft-title">
      <Folder size={18} aria-hidden />
      {editing ? <input ref={field} type="text" maxLength={120} aria-label="Project name"
        autoComplete="off" defaultValue={name || (suggestion === "Untitled project" ? "" : suggestion)}
        placeholder="Project name" onChange={e => change(e.target.value)}
        onBlur={() => finish()} onKeyDown={e => {
          if (e.nativeEvent.isComposing || !["Enter", "Escape"].includes(e.key)) return;
          e.preventDefault();
          e.stopPropagation();
          finish(e.key === "Escape");
          requestAnimationFrame(() => {
            if (document.activeElement === document.body) trigger.current?.focus({ preventScroll: true });
          });
        }} /> :
        <button type="button" ref={trigger} aria-label={"Edit project name, " + title} title={title}
          onClick={() => { initial.current = name; setEditing(true); }}>
          <span>{title}</span><Pencil size={14} aria-hidden />
        </button>}
    </div>
    <div className="draft-save" data-failed={failed || undefined}>
      <span role="status">{failed ? <><CircleAlert size={15} aria-hidden />Draft not saved</> :
        photos ? <>{saved && "Text saved · "}Reattach photos on reload</> :
        saved && <><CircleCheck size={15} aria-hidden />{saved}</>}</span>
      {failed && <button ref={saveButton} type="button" onClick={() => {
        retry();
        requestAnimationFrame(() => {
          if (!saveButton.current && document.activeElement === document.body) trigger.current?.focus({ preventScroll: true });
        });
      }}>Retry</button>}
    </div>
    {active && <button type="button" className="brief-close" disabled={busy} onClick={close}
      aria-label="Close draft" title="Close draft"><X size={17} aria-hidden /></button>}
  </div>;
}
