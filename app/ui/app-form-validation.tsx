"use client";

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";

type ValidatedField = HTMLInputElement | HTMLTextAreaElement;

export default function AppFormValidation() {
  const messageId = useId();
  const [invalidField, setInvalidField] = useState<ValidatedField>();

  useEffect(() => {
    let firstInvalid = true;

    function presentError(event: Event) {
      const field = event.target;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) || !field.form) return;
      event.preventDefault();
      if (!firstInvalid) return;
      firstInvalid = false;
      queueMicrotask(() => { firstInvalid = true; });
      field.focus();
      setInvalidField(field);
    }

    document.addEventListener("invalid", presentError, true);
    return () => document.removeEventListener("invalid", presentError, true);
  }, []);

  useEffect(() => {
    if (!invalidField) return;
    const previous = invalidField.getAttribute("aria-describedby");
    invalidField.setAttribute("aria-describedby", [previous, messageId].filter(Boolean).join(" "));
    function clear() { setInvalidField(undefined); }
    invalidField.form?.addEventListener("input", clear);
    invalidField.form?.addEventListener("change", clear);
    const form = invalidField.form;
    return () => {
      form?.removeEventListener("input", clear);
      form?.removeEventListener("change", clear);
      if (previous) invalidField.setAttribute("aria-describedby", previous);
      else invalidField.removeAttribute("aria-describedby");
    };
  }, [invalidField, messageId]);

  const form = invalidField?.form;
  return form?.isConnected ? createPortal(<p id={messageId} className="app-form-error" role="alert">{invalidField.validationMessage}</p>, form) : null;
}
