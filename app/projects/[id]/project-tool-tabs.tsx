import { useId, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";

type Props = { label: string; tabs: { title: string; content: ReactNode }[]; initialTab?: string };

export default function ProjectToolTabs({ label, tabs, initialTab }: Props) {
  const id = useId();
  const [selected, setSelected] = useState(() => Math.max(0, tabs.findIndex(({ title }) => title === initialTab)));

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next;
    switch (event.key) {
      case "ArrowRight": next = (index + 1) % tabs.length; break;
      case "ArrowLeft": next = (index + tabs.length - 1) % tabs.length; break;
      case "Home": next = 0; break;
      case "End": next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setSelected(next);
    event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
  }

  return <div className="project-tool-tabs">
    <div role="tablist" aria-label={label}>
      {tabs.map(({ title }, index) => <button key={title} type="button" role="tab" id={`${id}-tab-${index}`}
        aria-selected={selected === index} aria-controls={`${id}-panel-${index}`} tabIndex={selected === index ? 0 : -1}
        onClick={() => setSelected(index)} onKeyDown={(event) => navigate(event, index)}>{title}</button>)}
    </div>
    {tabs.map(({ title, content }, index) => <section key={title} className="project-tool-tab-content" hidden={selected !== index}
      role="tabpanel" id={`${id}-panel-${index}`} aria-labelledby={`${id}-tab-${index}`}>{selected === index && content}</section>)}
  </div>;
}
