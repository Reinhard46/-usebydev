import { useState } from "react";
import Image from "next/image";
import { ArrowUpRight, Copy } from "lucide-react";

type Props = {
  name: string;
  description: string;
  address?: string;
};

export default function ProjectEmailOptions({ name, description, address }: Props) {
  const [copyStatus, setCopyStatus] = useState<"copied" | "manual">();
  const subject = name.replace(/\s+/g, " ").trim();
  const body = [description.trim(), address].filter(Boolean).join("\r\n\r\n");
  const draft = `${subject}\r\n\r\n${body}`;
  const encodedSubject = encodeURIComponent(subject);
  const encodedBody = encodeURIComponent(body);
  const compose = `subject=${encodedSubject}&body=${encodedBody}`;
  const mailto = `mailto:?${compose}`;

  const services = [
    { id: "gmail", name: "Gmail", detail: "Open Gmail compose", href: `https://mail.google.com/mail/?view=cm&fs=1&su=${encodedSubject}&body=${encodedBody}` },
    { id: "outlook", name: "Outlook", detail: "Open Outlook compose", href: `https://outlook.live.com/mail/0/deeplink/compose?${compose}` },
    { id: "yahoo", name: "Yahoo Mail", detail: "Open Yahoo Mail compose", href: `https://compose.mail.yahoo.com/?${compose}` },
    { id: "apple", name: "Apple Mail", detail: "Open the draft for Apple Mail", href: `/share/email#app=apple&${compose}` },
    { id: "proton", name: "Proton Mail", detail: "Open Proton Mail compose", href: `https://mail.proton.me/inbox/#mailto=${encodeURIComponent(mailto)}` },
    { id: "icloud", name: "iCloud Mail", detail: "Open iCloud Mail and copy the draft", href: "https://www.icloud.com/mail/" },
    { id: "default-mail", name: "Default mail app", detail: "Open the draft for your preferred mail app", href: `/share/email#${compose}` },
  ];

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("manual");
    }
  }

  return <>
    {address && <p className="project-share-address-note">Your draft includes the project name, description and website link.</p>}
    <ul className="project-share-option-list" aria-label="Email services">
      {services.map(({ id, name, detail, href }) => <li key={id}>
        <a className="project-share-option" data-service={id} href={href} rel="noreferrer"
          data-tooltip={`Share by ${name}`} onClick={id === "icloud" ? copyDraft : undefined}>
          <span className="project-share-target-icon" aria-hidden="true"><Image src="/social/mail.svg" width={20} height={20} alt="" /></span>
          <span><strong>{name}</strong><small>{detail}</small></span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </li>)}
    </ul>
    <div className="project-email-copy">
      <button type="button" className="secondary" onClick={() => void copyDraft()}><Copy size={16} aria-hidden="true" />Copy email draft</button>
      {copyStatus === "copied" && <p role="status">Draft copied. Paste it into a new message.</p>}
      {copyStatus === "manual" && <label>Copy the draft below
        <textarea readOnly value={draft} rows={4} onFocus={(event) => event.currentTarget.select()} />
      </label>}
    </div>
  </>;
}
