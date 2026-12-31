import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import "./bench.css";

export function BenchDialog({
  title,
  close,
  children,
  small = false,
  busy = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  small?: boolean;
  busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLElement>("[data-initial]")?.focus({ preventScroll: true });
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className={"bench" + (small ? " bench-small" : "")}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon-button" type="button" aria-label="Close" onClick={close}>
          <X size={19} />
        </button>
      </header>
      <div className="bench-body" aria-busy={busy}>
        {children}
      </div>
    </dialog>
  );
}
