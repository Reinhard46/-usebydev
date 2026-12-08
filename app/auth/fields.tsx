import type { ComponentProps } from "react";

export function AccountField({ label, id, ...props }: ComponentProps<"input"> & { label: string; id: string }) {
  return <label className="auth-field" htmlFor={id}><span>{label}</span><input id={id} {...props} /></label>;
}

export function formValue(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}
