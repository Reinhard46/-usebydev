import {parseWebsiteFiles} from "../projects/website-code-data";
import type {WebsiteFile} from "../projects/website-code-data";

// Keep embedded photos on the device during model calls. An edit must preserve
// every marker exactly once or the entire response is discarded.
export function protectPhotos(source:{html:string;css:string}) {
  const photos=new Map<string,string>();
  // The server regenerates the built-in actions on every accepted edit.
  // Keep the runtime out of image masking, provider context and edit size limits.
  const markup = source.html.replace(/<script data-usebydev-actions(?:="")?>[\s\S]*?<\/script>/, "");
  const masked=markup.replace(/<picture\b(?=[^>]*\bdata-ub-media\b)[^>]*>[\s\S]*?<\/picture>|<video\b(?:[^<>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/video>|<img\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi,tag=>{
    if (!/\s(?:src|srcset)="data:(?:image\/(?:jpeg|png|webp)|video\/(?:mp4|webm));base64,[A-Za-z0-9+/=]+"/i.test(tag)) return tag;
    const placeholder='<span class="ub-preserve-photo-'+photos.size+'"></span>';
    photos.set(placeholder,tag);
    return placeholder;
  });
  // Keep visual-editor attributes on the device. Only a numbered marker travels with the edit.
   const styles = new Map<string, { tag:string; attrs:string }>();
   if (source.html.includes("data-ub-local")) return;
   const html = masked.replace(/<([a-z][\w:-]*)\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi, (tag, name:string) => {
     let attrs = "";
     const stripped = tag.replace(/"[^"]*"|'[^']*'|\s+(?:style|data-usebydev-original-style)="[^"]*"/gi,
       (part:string) => {
         if (!/^\s/.test(part)) return part;
         attrs += part;
         return "";
       });
     if (!attrs) return tag;
     const marker = 'data-ub-local="' + styles.size + '"';
     styles.set(marker, { tag:name, attrs });
     return stripped.slice(0, -1) + " " + marker + ">";
   });
   if (html.length > 32000 || source.css.length > 18000) return;
   if(/data:(?:image|video)\//i.test(html+source.css) || source.html.includes("ub-preserve-photo-")) return;
  return {previous:{html,css:source.css},restore(files:WebsiteFile[]){
    if (!photos.size && !styles.size && !files.some(file => "text" in file && file.text.includes("data-ub-local"))) return files;
    const [page,...other]=files;
    if(!page || !("text" in page) ||page.path!=="index.html")return;
    let text=page.text;
    for(const [placeholder,photo] of photos){
      const parts=text.split(placeholder);
      if(parts.length!==2)return;
      text=parts[0]+photo+parts[1];
    }
    if(text.includes("ub-preserve-photo-"))return;
    const found = new Set<string>();
     text = text.replace(/<([a-z][\w:-]*)\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi, (tag,name:string) =>
       tag.replace(/"[^"]*"|'[^']*'|\sdata-ub-local="\d+"/g, (part:string) => {
         const marker = part.trim();
         const original = styles.get(marker);
         if (!original || found.has(marker) || original.tag !== name) return part;
         found.add(marker);
         return original.attrs;
       }));
     if (found.size !== styles.size || text.includes("data-ub-local")) return;
     return parseWebsiteFiles([{...page,text},...other]);
  }};
}