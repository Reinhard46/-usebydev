import { useState } from "react";
import type { FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import { publicWebsiteAddress } from "./project-share";

type Props = {
  address?: string;
  previewPath: string;
  onSave: (address: string) => boolean;
};

export default function ProjectDomain({ address, previewPath, onSave }: Props) {
  const [draft, setDraft] = useState(address ?? "");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const preview = new URL(previewPath, window.location.origin);
    const url = publicWebsiteAddress(draft.trim(), preview);
    if (!url) {
      setError("Enter a public website address such as https://example.com.");
      return;
    }
    setError("");
    setDraft(url);
    setFeedback(onSave(url) ? "Public website address saved." : "Address saved for this visit.");
  }

  return <>
    <p>Add your domain in your hosting provider’s dashboard and follow its DNS instructions. Once the site loads there, save its address here for sharing.</p>
    <form className="project-panel-link" onSubmit={saveAddress}>
      <label htmlFor="project-hosting-address">Public website address</label>
      <input id="project-hosting-address" type="url" autoComplete="url" required placeholder="https://example.com" value={draft}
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
