import type { BriefImage } from "./brief-images";
import { Check } from "lucide-react";
import Image from "next/image";
import "./visual-reference.css";

export function VisualReference({ photos, chosen, onChange, busy, remove, draft }: {
  draft?: boolean;
  remove?: (id: string) => void;
  photos?: BriefImage[]; chosen?: BriefImage; onChange: (photo?: BriefImage) => void; busy: boolean;
}) {
  if (!photos?.length) return null;
  return <div className="ub-reference" role="group" aria-label="Design reference">
    <div className="ub-ref-options">
      {photos.map(photo => <div key={photo.id} style={{display:"flex",alignItems:"center",gap:2}}>
        <button type="button" disabled={busy}
          title={photo.name} aria-label={"Use " + photo.name + " as design reference"}
          aria-pressed={photo === chosen} onClick={() => onChange(photo === chosen ? undefined : photo)}>
          <Image src={photo.src} alt="" width={40} height={40} unoptimized />
          {photo === chosen && <Check size={14} aria-hidden />}
        </button>
        {remove && <button type="button" disabled={busy} aria-label={"Remove " + photo.name}
          className="ub-ref-remove" onClick={()=>remove(photo.id)}>×</button>}
      </div>)}
    </div>
    <div><strong>Design reference</strong>
      <span role="status">{draft
        ? chosen
          ? "OpenAI will use this photo for Ask, Plan and Build in this draft. Tap again to stop sharing."
          : "Saved with the project when you build. Select a photo to share it with OpenAI for this draft."
        : chosen ? "Selected photo goes to OpenAI with your next request." :
        "Select one photo to share with OpenAI for this request."}</span>
    </div>
  </div>;
}
