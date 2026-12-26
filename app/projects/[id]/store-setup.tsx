"use client";
import {useState, type RefObject} from "react";
import {ShoppingBag, Plus, Trash2, CheckCircle2} from "lucide-react";
import {catalogueBrief, checkout, validCatalogue, type Catalogue} from "../../build/catalog";
import WorkspaceDrawer from "./workspace-drawer";

type Props={anchor:RefObject<HTMLElement|null>;initial?:Catalogue;onClose:()=>void;
  onSave:(catalogue:Catalogue)=>boolean;onDraft:(brief:string)=>void};
const money=(value:string)=>/^\d+(\.\d{1,2})?$/.test(value)?Math.round(+value*100):-1;
export default function StoreSetup({anchor,initial,onClose,onSave,onDraft}:Props){
  const [currency,setCurrency]=useState<Catalogue["currency"]>(initial?.currency??"GBP");
  const [shipping,rate]=useState(((initial?.shipping??0)/100).toFixed(2));
  const [rows,setRows]=useState(()=>initial?.items.map(p=>({...p,price:(p.price/100).toFixed(2), stock:String(p.stock)}))??[]);
  const [qty,pick]=useState<Record<string,number>>({});
  const [message,note]=useState("");
  const [receipt,setReceipt]=useState("");
  const [remove,confirmRemove]=useState("");
  const data:Catalogue={currency,shipping:money(shipping),items:rows.map(row=>({...row,name:row.name.trim(),price:money(row.price),stock:/^\d+$/.test(row.stock)?+row.stock:-1}))};
  const valid=validCatalogue(data);
  const total=checkout(data,qty);
  const format=(n:number)=>new Intl.NumberFormat("en-GB",{style:"currency",currency}).format(n/100);
  const save=()=>{
    if(!valid){note("Enter a name, a positive price, stock from 0 to 9999 and shipping with up to two decimal places.");return false;}
    if(!onSave(data)){note("Couldn’t save the catalogue. Check storage and reload if another tab changed it.");return false;}
    note("Catalogue saved. Use Build to update the storefront."); return true;
  };
  const change=(id:string,part:{name?:string;price?:string;stock?:string})=>setRows(rows.map(p=>p.id===id?{...p,...part}:p));
  return <WorkspaceDrawer anchor={anchor} title="Store setup" extendToBottom icon={<ShoppingBag size={20}/>}
    onClose={onClose} subtitle={<p>Test mode · No payments or real orders</p>}
    footer={<><p className="workspace-drawer-feedback" role="status">{message}</p><div className="ub-actions">
      <button type="button" className="secondary" onClick={save}>Save catalogue</button>
      <button type="button" className="secondary ub-primary" disabled={!rows.length} onClick={()=>{if(save())onDraft(catalogueBrief(data));}}>Use in Build</button>
    </div></>}>
    <div className="ub-store" onChange={()=>{note("");setReceipt("");}}>
      <label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value as Catalogue["currency"])}>{["GBP","EUR","USD"].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Shipping per order<input type="text" inputMode="decimal" value={shipping} onChange={e=>rate(e.target.value)} /></label>
      <strong>Products</strong>
      {!rows.length&&<small>Add a product to test prices, stock and shipping. Existing page content stays as it is until you build an update.</small>}
      {rows.map((row,i)=><article key={row.id}>
        <div><input type="text" aria-label={"Product "+(i+1)+" name"} maxLength={80} value={row.name} placeholder="Product name" onChange={e=>change(row.id,{name:e.target.value})}/>
        <button type="button" aria-label="Remove product" onClick={()=>confirmRemove(row.id)}><Trash2 size={16}/></button></div>
        {remove===row.id&&<div className="ub-actions"><button type="button" className="secondary" onClick={()=>{setRows(rows.filter(p=>p.id!==row.id));setReceipt("");note("");confirmRemove("");}}>Remove from list</button><button type="button" onClick={()=>confirmRemove("")}>Keep</button></div>}
        <div><label>Price ({currency})<input type="text" inputMode="decimal" value={row.price} onChange={e=>change(row.id,{price:e.target.value})}/></label>
        <label>Stock<input type="number" min={0} max={9999} value={row.stock} onChange={e=>change(row.id,{stock:e.target.value})}/></label></div>
        <label>Test quantity<input type="number" min={0} max={+row.stock||0} value={qty[row.id]??0} onChange={e=>pick({...qty,[row.id]:Number(e.target.value)})}/></label>
      </article>)}
      <button type="button" className="secondary" disabled={rows.length>=25} onClick={()=>{setRows([...rows,{id:crypto.randomUUID(),name:"",price:"",stock:""}]);note("");setReceipt("");}}><Plus size={15}/>Add product</button>
      <div className="ub-test"><strong>Test checkout</strong>
      {total?<><p>{total.count} items · {format(total.subtotal)} + {format(data.shipping)} shipping</p><div className="ub-total">Total<span>{format(total.total)}</span></div></>:<small>Set a test quantity within available stock and fill in each price.</small>}
      <button type="button" className="secondary" disabled={!total} onClick={()=>total&&setReceipt("Test order complete · "+format(total.total))}>Run test checkout</button>
      {receipt&&<p role="status"><CheckCircle2 size={15}/> {receipt}</p>}
      </div>
      <small>This checks totals only. Live payments require merchant setup. Test orders don’t change stock.</small>
    </div>
  </WorkspaceDrawer>;
}