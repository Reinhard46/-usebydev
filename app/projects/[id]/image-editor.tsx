"use client";
import {useEffect,useRef,useState, type RefObject} from "react";
import {ImagePlus,Upload, Sparkles} from "lucide-react";
import WorkspaceDrawer from "./workspace-drawer";
import type {WebsiteFile} from "../website-code-data";
import type {SelectionChange} from "../website-selection";

type Props={files:WebsiteFile[];path:string;anchor:RefObject<HTMLElement|null>;pending:boolean;
  onClose:()=>void;onAsk:()=>void;onApply:(change:Extract<SelectionChange,{kind:"image"}>)=>Promise<boolean>};

export default function ImageEditor({files,path,anchor,pending,onClose,onApply,onAsk}:Props){
  const [image,setImage]=useState<ImageBitmap>();
  const [original,setOriginal]=useState("");
  const [alt,setAlt]=useState("");
  const [error,setError]=useState("");
  const [reading,setReading]=useState(true);
   const [dragging, setDragging] = useState(false);
   const [invalid, setInvalid] = useState(false);
  const [drawing,setDrawing]=useState(false);
  const [zoom,setZoom]=useState(1);
  const [fit,setFit]=useState(false);
  const [x,setX]=useState(50),[y,setY]=useState(50);
  const [aspect,setAspect]=useState(0);
  const canvas=useRef<HTMLCanvasElement>(null);
  const request=useRef(0);
  const last=useRef<ImageBitmap|undefined>(undefined);
  const input=useRef<HTMLInputElement>(null);
  const base=useRef(files);
  useEffect(()=>{
    const id=++request.current;
    async function load(){
      const {copySelectionMarkup}=await import("../website-selection-source");
      const markup=copySelectionMarkup(base.current,path);
      if(request.current!==id)return;
      const svg=markup.startsWith("<svg");
      setDrawing(svg);
      if(svg){
        const sanitized=new DOMParser().parseFromString(markup,"image/svg+xml").documentElement;
        if(sanitized.localName==="svg"){
          sanitized.setAttribute("xmlns","http://www.w3.org/2000/svg");
          setOriginal("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(sanitized)));
        }
      }else{
        const tpl=document.createElement("template");
        tpl.innerHTML=markup;
        const img=tpl.content.querySelector("img");
        setAlt(img?.getAttribute("alt")??"");
        const src=img?.getAttribute("src")??"";
        if(/^data:image\/jpeg;base64,/.test(src)){
          const file=await (await fetch(src)).blob();
          if(id===request.current) return read(file);
        }
      }
      if (request.current === id) setReading(false);
    }
    load().catch(()=>{if(id===request.current){setError("Choose a photo to replace this image.");setReading(false);}});
    return ()=>{request.current++;last.current?.close();};
  },[path]);
  async function read(file:Blob) {
    const id=++request.current;
    setReading(true);setError("");
    try{
      if(file.size>12*1024*1024 || !/^image\/(png|jpeg|webp)$/.test(file.type))throw Error();
      const next=await createImageBitmap(file);
      if(request.current!==id){next.close();return;}
      if(next.width*next.height>36000000){next.close();throw Error();}
      last.current?.close();last.current=next;
      setInvalid(false);setImage(next);setZoom(1);setX(50);setY(50);
    }catch{if(request.current===id)setInvalid(true);if(request.current===id)setError("Choose a valid JPG, PNG or WebP under 12 MB and 36 megapixels.");}
    finally {if(request.current===id)setReading(false);}
  }
  useEffect(()=>{
    const node=canvas.current;
    if(!image || !node)return;
    const ratio=aspect || image.width/image.height;
    const w=node.width=Math.max(1,Math.round(1080*Math.min(ratio,1)));
    const h=node.height=Math.max(1,Math.round(1080/Math.max(ratio,1)));
    const ctx=node.getContext("2d");
    if(!ctx)return;
    ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);
    const k=(fit?Math.min:Math.max)(w/image.width,h/image.height)*zoom;
    ctx.drawImage(image,(w-image.width*k)*x/100,(h-image.height*k)*y/100,image.width*k,image.height*k);
  },[image,fit,aspect,x,y,zoom]);
  async function apply(){
    const node=canvas.current;
    if(!node || reading || pending || !image || invalid)return;
    if(files!==base.current){setError("The preview changed. Reselect the image to edit it.");return;}
    let src="";
    for(const size of [1080,840,640,480]){
      const output=document.createElement("canvas");
      output.width=Math.max(1,Math.round(node.width*size/1080));output.height=Math.max(1,Math.round(node.height*size/1080));
      const ctx=output.getContext("2d");
      if(!ctx)continue;
      ctx.drawImage(node,0,0,output.width,output.height);
      src=output.toDataURL("image/jpeg",0.82);
      if(src.length<=164000)break;
    }
    if(!src || src.length>164000 || !await onApply({kind:"image",src,alt}))setError("This image couldn’t be applied. Try a smaller photo or a simpler crop.");
  }
  return <WorkspaceDrawer anchor={anchor} extendToBottom title="Edit image" icon={<ImagePlus size={20}/>} subtitle={<p>Replace or crop a photo for this page.</p>} onClose={onClose}
    footer={<div className="ub-actions"><button type="button" className="secondary" disabled={pending} onClick={onClose}>Cancel</button>
    <button className="secondary ub-primary" type="button" onClick={apply} disabled={!image||reading||pending||invalid}>Apply image</button></div>}>
    <section className="ub-image" data-dragging={dragging}
       onDragOver={event=>{
         if (!event.dataTransfer.types.includes("Files")) return;
         event.preventDefault();
         event.dataTransfer.dropEffect = pending ? "none" : "copy";
         setDragging(!pending);
       }}
       onDragLeave={event=>{
         if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
       }}
       onDrop={event=>{
         event.preventDefault();
         setDragging(false);
         if (pending) return;
         const files = event.dataTransfer.files;
         if (files.length !== 1) {
           request.current++;
           setReading(false);
           setInvalid(true);
           setError("Drop one image at a time.");
           return;
         }
         void read(files[0]);
       }}>
      <div className="ub-crop">
        {image?<canvas ref={canvas} aria-label="Cropped photo"/>:original?<img src={original} alt="Current illustration"/>:<span>{reading?"Loading image…":"Choose a replacement photo"}</span>}
      </div>
      <input hidden ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0]; e.target.value=""; if(file)void read(file);}}/>
      <div className="ub-actions"><button className="secondary" type="button" disabled={pending} onClick={()=>input.current?.click()}><Upload size={15}/>Replace</button>
        {drawing && !image && <button className="secondary" type="button" onClick={onAsk}><Sparkles size={15}/>Ask AI to redraw</button>}</div>
      <fieldset disabled={!image||pending||reading}>
        <label>Crop<select value={aspect} onChange={e=>setAspect(+e.target.value)}><option value={0}>Original</option><option value={1}>Square</option><option value={16/9}>Landscape</option><option value={0.8}>Portrait</option></select></label>
        <div className="ub-actions">{["Fill","Fit"].map((name,i)=><button className="secondary" key={name} type="button" aria-pressed={fit===!!i} onClick={()=>setFit(!!i)}>{name}</button>)}</div>
        <label>Zoom<input type="range" min="1" max="3" step=".01" value={zoom} onChange={e=>setZoom(+e.target.value)}/></label>
        <label>Horizontal<input type="range" value={x} onChange={e=>setX(+e.target.value)}/></label>
        <label>Vertical<input type="range" value={y} onChange={e=>setY(+e.target.value)}/></label>
        <label>Alt text<input type="text" maxLength={180} value={alt} placeholder="Describe this photo" onChange={e=>setAlt(e.target.value)}/></label>
      </fieldset>
      <small>Saved as a compressed JPEG with a white background.</small>
      <p role="status">{error || (reading ? "Reading image…" : "Drop one image here or choose a file. Your original stays in place until you apply the change.")}</p>
    </section>
  </WorkspaceDrawer>;
}