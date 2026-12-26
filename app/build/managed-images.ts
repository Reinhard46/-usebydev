import {parseWebsiteFiles} from "../projects/website-code-data";
import type {WebsiteFile} from "../projects/website-code-data";

// Keep embedded photos on the device during model calls. An edit must preserve
// every marker exactly once or the entire response is discarded.
export function protectPhotos(source:{html:string;css:string}) {
  const photos=new Map<string,string>();
  const html=source.html.replace(/<img\s+src="data:image\/jpeg;base64,[A-Za-z0-9+/=]+"(?:[^">]|"[^"]*")*>/gi,tag=>{
    const placeholder='<span class="ub-preserve-photo-'+photos.size+'"></span>';
    photos.set(placeholder,tag);
    return placeholder;
  });
  if(/data:image\//i.test(html+source.css) || source.html.includes("ub-preserve-photo-")) return;
  return {previous:{html,css:source.css},restore(files:WebsiteFile[]){
    if(!photos.size)return files;
    const [page,...other]=files;
    if(!page || !("text" in page) ||page.path!=="index.html")return;
    let text=page.text;
    for(const [placeholder,photo] of photos){
      const parts=text.split(placeholder);
      if(parts.length!==2)return;
      text=parts[0]+photo+parts[1];
    }
    if(text.includes("ub-preserve-photo-"))return;
    return parseWebsiteFiles([{...page,text},...other]);
  }};
}