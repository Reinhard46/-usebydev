import { useState, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";

export type FieldIssue = { id: string; message: string };

// Read validity without triggering the browser's invalid events for every field.
export function firstIssue(form: HTMLFormElement): FieldIssue | undefined {
  for (const input of form.elements) {
    if (!(input instanceof HTMLInputElement) || !input.willValidate) continue;
    let message = "";
    if (input.name === "name" && !input.value.trim()) message = "Enter your name.";
    else if (input.name === "email" && !input.validity.valid) message = "Enter a valid email address.";
    else if (input.name === "code" && !input.validity.valid) message = input.pattern ? "Enter the six-digit code." : "Enter a recovery code.";
    else if (input.name === "password" && !input.value) message = "Enter your password.";
    else if (input.name === "confirm" && !input.value) message = "Confirm your password.";
    else if (input.minLength > 0 && input.value.length < input.minLength) message = "Use at least 12 characters.";
    else if (input.name === "confirm" && input.value !== form.querySelector<HTMLInputElement>('[name="password"]')?.value)
      message = "The passwords must match.";
    else if (!input.validity.valid) message = "Check this field.";
    if (message) {
      input.focus();
      return { id: input.id, message };
    }
  }
}

type Props = ComponentProps<"input"> & {
  id: string;
  label: string;
  issue?: FieldIssue;
  extra?: ReactNode;
  hint?: string;
};

export function PublicField({ label, id, issue, extra, hint, type, ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const password = type === "password";
  const error = issue?.id === id ? issue.message : "";
  const toggleName = (visible ? "Hide " : "Show ") + (props.name === "confirm" ? "password confirmation" : "password");
  return <div className="auth-field">
    <div className="account-field-label"><label htmlFor={id}>{label}</label>{extra}</div>
    <div className="account-input">
      <input id={id} type={password && visible ? "text" : type} {...props}
        aria-invalid={error ? true : undefined} aria-describedby={error || hint ? id + "-help" : undefined} />
      {password && <button className="password-toggle" type="button" aria-label={toggleName} aria-controls={id}
        onMouseDown={event => event.preventDefault()} onClick={() => setVisible(show => !show)}>
        {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
      </button>}
    </div>
    <span className="field-hint" id={id + "-help"} role={error ? "alert" : undefined}>{error || hint}</span>
  </div>;
}
