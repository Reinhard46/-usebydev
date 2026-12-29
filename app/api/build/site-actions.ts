// Shipped unchanged in generated HTML, including GitHub exports. All product and
// contact fields come from sanitized attributes and are displayed as plain text.
// No external dependency, storage, payment request or network submission.
export const siteActions = String.raw`<script data-usebydev-actions>
document.addEventListener("DOMContentLoaded", () => {
  const items = new Map();
  const counts = new Map();
  const drafts = new Map();
  let currency = "", shipping = 0;
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Website actions");
  dialog.style.cssText = "padding:0;margin:auto;width:min(420px,92vw);max-height:88vh;background:white;color:#202329;border:0;border-radius:18px;box-shadow:0 15px 80px #0003";
  const root = document.createElement("div");
  dialog.append(root);
  const ui = root.attachShadow({mode:"open"});
  const style = document.createElement("style");
  style.textContent = ":host{all:initial;display:block;padding:24px;font:15px/1.45 system-ui;color:#202329}h2{margin:0 0 18px;font-size:22px}p{margin:10px 0}small{color:#596274;display:block}button,a{font:inherit;cursor:pointer;padding:9px 14px;color:inherit;border:1px solid #dadde3;border-radius:10px;background:#fff}button:disabled{opacity:.45;cursor:default}.close{float:right}.main{display:block;text-align:center;box-sizing:border-box;width:100%;margin-top:18px;background:#1c2733;color:#fff}.row{display:flex;align-items:center;gap:10px;padding:14px 0;border-bottom:1px solid #e0e2e5}.row div{flex:1;overflow-wrap:anywhere}textarea,input{display:block;width:100%;box-sizing:border-box;margin:5px 0 12px;padding:10px;border:1px solid #b4bbc6;border-radius:8px;font:inherit;color:inherit;background:white}textarea{min-height:104px}strong,small{overflow-wrap:anywhere}form{margin-top:14px}input,textarea{font-size:16px}";
  ui.append(style);
  const panel = document.createElement("div");
  ui.append(panel);
  const node = (tag,text,parent=panel) => {
    const el = document.createElement(tag); el.textContent = text; parent.append(el); return el;
  };
  const button = (text,run,cls="",parent=panel) => {
    const b = node("button",text,parent); b.type="button"; b.className=cls; b.onclick=run; return b;
  };
  function open(title) {
    if (!dialog.isConnected) document.body.append(dialog);
    panel.replaceChildren();
    dialog.setAttribute("aria-label",title);
    button("Close",()=>dialog.close(),"close");
    node("h2",title);
    if (!dialog.open) dialog.showModal();
  }
  dialog.addEventListener("close",()=>{if (!dialog.open) {panel.replaceChildren();dialog.remove()}});
  const money = amount => new Intl.NumberFormat("en-GB",{style:"currency",currency}).format(amount/100);
  const count = () => Array.from(items.values()).reduce((n,p)=>n+p.qty,0);
  function cart(focus) {
    open("Your bag");
    const n = count();
    for (const counter of counts.values()) counter.textContent = n ? " ("+n+")" : "";
    if (!n) {node("p","Your bag is empty."); panel.firstChild.focus(); return}
    let total=0;
    for (const [name,p] of items) {
      total += p.price*p.qty;
      const row=node("div",""); row.className="row";
      const label=node("div",name,row); node("small",money(p.price*p.qty),label);
      function step(delta) {
        const b=button(delta>0?"+":"−",()=>{
          p.qty+=delta;
          if (!p.qty) items.delete(name);
          cart({name,delta});
        },"",row);
        b.setAttribute("aria-label",(delta>0?"Add one ":"Remove one ")+name);
        b.disabled = delta>0 && p.qty>=p.stock;
        if(focus && focus.name===name && focus.delta===delta) (b.disabled?row.querySelector("button"):b).focus();
      }
      step(-1); node("span",String(p.qty),row); step(1);
    }
    if (focus && !items.has(focus.name)) panel.firstChild.focus();
    node("p","Shipping  "+money(shipping));
    node("strong","Total  "+money(total+shipping)).setAttribute("aria-live","polite");
    node("small","Preview only. No order or payment will be taken.");
    button("Review test order",()=>{
      open("Order preview");
      node("p",n+" item"+(n===1?"":"s")+" including shipping");
      node("strong",money(total+shipping));
      node("p","This is a test. No order has been placed.");
      button("Back to bag",()=>cart(),"main").focus();
    },"main");
  }
  function enquire(email) {
    open("Send an enquiry");
    node("small","Prepare a message to "+email+". You send it from your own email app.");
    const form=node("form","");
    const field=(text,tag,max)=>{
      const label=node("label",text,form);
      const control=node(tag,"",label);control.required=true;control.maxLength=max;
      control.oninput=()=>control.setCustomValidity("");return control;
    };
    const name=field("Your name","input",80);
    const msg=field("Message","textarea",800);
    [name.value,msg.value]=drafts.get(email)||["",""];
    form.oninput=()=>drafts.set(email,[name.value,msg.value]);
    const submit=node("button","Prepare email",form);submit.className="main";
    // Sandboxed previews block native form submissions. Build a local draft only.
    submit.type = "button";
    form.onsubmit=e=>e.preventDefault();
    name.onkeydown=e=>{ if(e.key==="Enter" && !e.isComposing){e.preventDefault();msg.focus()} };
    submit.onclick=e=>{
      e.preventDefault();
      for(const c of [name,msg]) if(!c.value.trim()){c.setCustomValidity("Please fill in this field.");c.reportValidity();return}
      if (!form.reportValidity()) return;
      const text=msg.value.trim()+"\n\n"+name.value.trim();
      open("Your message");
      node("strong",email);
      const draft=node("textarea","");draft.readOnly=true;draft.value=text;draft.setAttribute("aria-label","Email draft");
      node("small","Nothing has been sent. Copy the message into your email app.");
      if(window===window.top){
        const link=node("a","Open email app");link.className="main";link.href="mailto:"+email+"?body="+encodeURIComponent(text);
      }
      button("Select message",()=>{draft.focus();draft.select()},"main").focus();
    };
    name.focus();
  }
  for (const b of document.querySelectorAll("button[data-ub-action]")) {
    const data=b.dataset;
    if(data.ubAction==="contact") b.onclick=()=>enquire(data.ubEmail);
    if(data.ubAction==="cart"){
      const counter=document.createTextNode("");
      counts.set(b,counter);
      b.append(counter);
      b.onclick=()=>cart();
    }
    if(data.ubAction==="add"){
      const name=data.ubProduct, stock=Number(data.ubStock??99);
      if(!stock){b.disabled=true;b.textContent="Out of stock"}
      b.onclick=()=>{
        if(items.size && currency!==data.ubCurrency){open("Different currency");node("p","Remove items in your bag before switching currency.");return}
        if(items.size && shipping!==Number(data.ubShipping||0)){open("Check shipping");node("p","These items have different flat shipping rates. Review them separately.");return}
        if(!items.size){currency=data.ubCurrency;shipping=Number(data.ubShipping||0)}
        const existing=items.get(name);
        if(existing && (existing.price!==Number(data.ubPrice) || existing.stock!==stock)){open("Check product");node("p","Two products share this name with different prices or stock.");return}
        const p=existing||{qty:0,price:Number(data.ubPrice),stock};
        if(p.qty<p.stock) p.qty++;
        items.set(name,p);
        cart();
      };
    }
  }
});
</script>`;
