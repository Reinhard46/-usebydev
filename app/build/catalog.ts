export type Item = {id:string; name:string; price:number; stock:number};
export type Catalogue = {currency:"GBP"|"EUR"|"USD"; shipping:number; items:Item[]};
const amount=(n:unknown)=>typeof n==="number" && Number.isSafeInteger(n) && n>=0 && n<=100000000;

export function validCatalogue(value:unknown):value is Catalogue{
  const c=value as Catalogue;
  return !!c && ["GBP","EUR","USD"].includes(c.currency) && amount(c.shipping)
    && Array.isArray(c.items) && c.items.length<=25
    && c.items.every(p=>p && typeof p.id==="string" && /^[a-z0-9-]{1,64}$/i.test(p.id)
      && typeof p.name==="string" && p.name.trim() && p.name.length<=80 && amount(p.price) && p.price>0
      && amount(p.stock) && p.stock<=9999) && new Set(c.items.map(p=>p.id)).size===c.items.length;
}
export function checkout(c:Catalogue,qty:Record<string,number>){
  if(!validCatalogue(c)) return;
  let subtotal=0, count=0;
  for(const item of c.items){
    const units=qty[item.id]??0;
    if(!amount(units) || units>item.stock)return;
    count+=units;
    subtotal+=item.price*units;
  }
  return count ? {count,subtotal,total:subtotal+c.shipping} : undefined;
}
export function catalogueBrief(c:Catalogue){
  return "Update this storefront using the product list below. Keep the existing layout. Show prices in "+c.currency+
    " and charge a flat "+(c.shipping/100).toFixed(2)+" shipping per order in the demo. This is a preview only. Do not collect payment or personal information.\n"+
    c.items.map(p=>p.name+" · "+(p.price/100).toFixed(2)+" · "+p.stock+" in stock").join("\n");
}
