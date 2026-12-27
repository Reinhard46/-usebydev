import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import { publicWebsiteAddress } from "./project-share";

type Props = {
  address?: string;
  previewPath: string;
  destination?: string;
  onSave: (address: string) => boolean;
};

export default function ProjectDomain({ address, previewPath, onSave, destination }: Props) {
  const [copied,setCopied] = useState<{target:string; message:string}>();
   const copy = useRef(0);
   const [draft, setDraft] = useState(address ?? "");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const preview = new URL(previewPath, window.location.origin);
    const address = draft.trim();
    const url = address && publicWebsiteAddress(address.includes("://") ? address : "https://" + address, preview);
    if (!url) {
      setError("Enter a public website address such as https://example.com.");
      return;
    }
    setError("");
    setDraft(url);
    setFeedback(onSave(url) ? "Public website address saved." : "Address saved for this visit.");
  }

  return <>
    <p>Add a public address for sharing. Saving the address here does not change DNS or set up hosting.</p>
    <details className="build-report">
      <summary>How to use your domain</summary>
      <p>Publish first and copy the public link. At your domain provider, set up HTTPS forwarding to that link.
        Open the domain in a private window and check the page before saving it here.</p>
      <p>Each changed snapshot gets a new link. Update forwarding after publishing a new version.</p>
    {destination ? <div className="domain-forwarding" key={destination}>
         <label>Forward your domain to this published page
           <input readOnly value={new URL(destination, window.location.origin).href}
             onFocus={event=>event.currentTarget.select()} />
         </label>
         <button className="secondary" type="button" onClick={async () => {
           const id = ++copy.current;
           try {
             await navigator.clipboard.writeText(new URL(destination,window.location.origin).href);
             if (copy.current === id) setCopied({target:destination, message:"Published link copied."});
           } catch {
             if (copy.current === id) setCopied({target:destination, message:"Select the published link and copy it manually."});
           }
         }}>Copy published link</button>
         <p role="status">{copied?.target === destination ? copied.message : ""}</p>
         <p>After publishing a new version, update the forwarding link with your domain provider. Open your domain in a private tab to check it.</p>
       </div> : <p>Publish a version first to get a forwarding link.</p>}
     </details>
    <form className="project-panel-link" onSubmit={saveAddress}>
      <label htmlFor="project-hosting-address">Public website address</label>
      <input id="project-hosting-address" type="text" inputMode="url" autoComplete="url" required placeholder="https://example.com" value={draft}
        aria-invalid={Boolean(error)} aria-describedby={error ? "project-hosting-address-error" : undefined} onChange={(event) => {
          setDraft(event.target.value);
          setError("");
          setFeedback("");
        }} />
      {error && <p id="project-hosting-address-error" role="alert">{error}</p>}
      <div className="project-panel-actions">
        <button type="submit" className="secondary">Save address</button>
        {address && <a className="secondary" href={address} rel="noreferrer"><ExternalLink size={15} aria-hidden="true" />Open website</a>}
      </div>
    </form>
    {feedback && <p className="project-tool-feedback" role="status">{feedback}</p>}
  </>;
}
