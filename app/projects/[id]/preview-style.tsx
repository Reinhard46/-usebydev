import { useState } from "react";
import type { FormEvent } from "react";
import { Check } from "lucide-react";
import { fontFamilies, styleHex } from "../website-selection";
import type { ElementStyleChange, PreviewStyle } from "../website-selection";

const families = [
  ["inherit", "Inherit"], ["georgia", "Georgia"], ["arial", "Arial"], ["verdana", "Verdana"], ["sans", "System sans"], ["mono", "System mono"],
] as const satisfies readonly [keyof typeof fontFamilies, string][];
const weights = [[400, "Regular"], [600, "Semibold"], [700, "Bold"]] as const;
const alignments = [["left", "Left"], ["center", "Centre"], ["right", "Right"]] as const;

type Props = {
  current?: PreviewStyle;
  blocked: boolean;
  pending: boolean;
  notice: string;
  onApply: (change: ElementStyleChange) => void;
  onClose: () => void;
};

export default function PreviewStyleForm({ current, blocked, pending, notice, onApply, onClose }: Props) {
  const [family, setFamily] = useState<ElementStyleChange["family"]>();
  const [weight, setWeight] = useState<ElementStyleChange["weight"]>();
  const [align, setAlign] = useState<ElementStyleChange["align"]>();
  const [size, setSize] = useState("");
  const [lineHeight, setLineHeight] = useState("");
  const [spacing, setSpacing] = useState("");
  const [color, setColor] = useState("");
  const [background, setBackground] = useState("");
  const [paletteTarget, setPaletteTarget] = useState<"text" | "background">("text");
  const dirty = Boolean(family || weight || align || size || lineHeight || spacing || color.trim() || background.trim());
  const invalidColor = Boolean(color.trim() && !styleHex(color));
  const invalidBackground = Boolean(background.trim() && !styleHex(background));

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || invalidColor || invalidBackground) return;
    if (!dirty) { onClose(); return; }
    onApply({ kind: "style", family, weight, align, size: size ? Number(size) : undefined, lineHeight: lineHeight ? Number(lineHeight) : undefined,
      spacing: spacing ? Number(spacing) : undefined, color: styleHex(color), background: styleHex(background) });
  }

  function reset() {
    if (current?.hasOverrides) { onApply({ kind: "style", reset: true }); return; }
    setFamily(undefined);
    setWeight(undefined);
    setAlign(undefined);
    setSize("");
    setLineHeight("");
    setSpacing("");
    setColor("");
    setBackground("");
  }

  return <form className="project-templates-form project-style-form" onSubmit={apply}>
    <fieldset disabled={blocked} className="project-templates-field">
      <legend>Font family</legend>
      <div className="project-templates-options">{families.map(([value, label]) => <button key={value} type="button" className="secondary" aria-pressed={value === family} onClick={() => setFamily(value)}>{label}</button>)}</div>
      {current && <p className="project-templates-notice">Current font {current.family} · {current.size}</p>}
    </fieldset>
    <div className="project-style-grid">
      <label className="project-templates-field">Size (px)<input type="number" min="0" step="any" value={size} disabled={blocked} onChange={(event) => setSize(event.target.value)} placeholder={current?.size.replace(/px$/, "")} /></label>
      <label className="project-templates-field">Line height<input type="number" min="0" step="any" value={lineHeight} disabled={blocked} onChange={(event) => setLineHeight(event.target.value)} placeholder="1.5" /></label>
      <label className="project-templates-field">Letter spacing (px)<input type="number" step="any" value={spacing} disabled={blocked} onChange={(event) => setSpacing(event.target.value)} /></label>
      <fieldset disabled={blocked} className="project-templates-field"><legend>Weight</legend><div className="project-templates-options">
        {weights.map(([value, label]) => <button key={value} type="button" className="secondary" aria-pressed={weight === value} onClick={() => setWeight(value)}>{label}</button>)}
      </div></fieldset>
    </div>
    <fieldset disabled={blocked} className="project-templates-field"><legend>Alignment</legend><div className="project-templates-options">
      {alignments.map(([value, label]) => <button key={value} type="button" className="secondary" aria-pressed={align === value} onClick={() => setAlign(value)}>{label}</button>)}
    </div></fieldset>
    <div className="project-style-grid">
      <label className="project-templates-field">Text colour (hex)<input value={color} disabled={blocked} maxLength={9} aria-invalid={invalidColor} onFocus={() => setPaletteTarget("text")} onChange={(event) => setColor(event.target.value)} /></label>
      <label className="project-templates-field">Background (hex)<input value={background} disabled={blocked} maxLength={9} aria-invalid={invalidBackground} onFocus={() => setPaletteTarget("background")} onChange={(event) => setBackground(event.target.value)} /></label>
    </div>
    {(invalidColor || invalidBackground) && <p className="project-templates-notice" role="status">Enter a hex colour such as #245356.</p>}
    {Boolean(current?.colours.length) && <fieldset disabled={blocked} className="project-templates-field"><legend>Project colours</legend>
      <div className="project-templates-options" role="group" aria-label="Apply project colour to">
        <button type="button" className="secondary" aria-pressed={paletteTarget === "text"} onClick={() => setPaletteTarget("text")}>Text</button>
        <button type="button" className="secondary" aria-pressed={paletteTarget === "background"} onClick={() => setPaletteTarget("background")}>Background</button>
      </div>
      <div className="project-templates-options">{current?.colours.map((colour) => <button key={colour} type="button" className="project-style-swatch"
        aria-label={`Use project colour ${colour} for ${paletteTarget}`} aria-pressed={colour === (paletteTarget === "text" ? color : background)}
        style={{ backgroundColor: colour }} onClick={() => (paletteTarget === "text" ? setColor : setBackground)(colour)} />)}</div>
    </fieldset>}
    {notice && <p className="project-templates-notice" role="status">{notice}</p>}
    <div className="project-templates-actions">
      <button type="button" className="secondary" disabled={blocked || (!dirty && !current?.hasOverrides)} onClick={reset}>Reset to project style</button>
      <button type="submit" className="secondary project-selection-done" disabled={blocked || invalidColor || invalidBackground}><Check size={16} aria-hidden="true" />{pending ? "Saving…" : "Done"}</button>
    </div>
  </form>;
}
