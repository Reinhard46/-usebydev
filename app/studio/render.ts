import type { Site } from "./model";
import { ink } from "./model";

function html(input: string) {
  return input.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
}

// Only the validated public fields are rendered. Project code, chat and private notes stay separate.
export function renderSite(site: Site, options: { request?: string; contact?: string; received?: boolean; retry?: Record<string,string> } = {}) {
  const accent = /^#[a-f0-9]{6}$/i.test(site.accent) ? site.accent : "#216859";
  const theme=html(site.theme);
  const name = html(site.name);
  const link = options.contact ? html(options.contact) : "#enquiry";
  const retry=options.retry;
  const contact = options.received ? '<section id="enquiry"><h2>Thank you</h2><p>We received your enquiry.</p></section>'
    : options.request ? `<section id="enquiry"><h2>${html(site.action)}</h2>
      <form method="post" action="#enquiry">
        ${retry ? '<p role="alert">We couldn’t save this enquiry. Check the fields and try again.</p>' : ""}
        <input type="hidden" name="request" value="${html(options.request)}">
        <input name="company" hidden tabindex="-1" autocomplete="off">
        <label>Your name<input name="name" value="${html(retry?.name ?? "")}" maxlength="100" autocomplete="name" required></label>
        <label>Email<input type="email" name="email" value="${html(retry?.email ?? "")}" maxlength="254" autocomplete="email" required></label>
        <label>How can we help?<textarea rows="4" maxlength="2000" name="message" required>${html(retry?.message ?? "")}</textarea></label>
        <p>Your contact details will be shared with ${name} to respond to your enquiry.</p>
        <button type="submit">Send enquiry</button>
      </form></section>`
    : options.contact ? "" : '<section id="enquiry"><p>Enquiries open when this site is published.</p></section>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name}</title><meta name="description" content="${html(site.summary)}">
<style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#182423;font:16px/1.6 system-ui,sans-serif;overflow-wrap:anywhere;--a:${accent};--ink:${ink(accent)}}
main,header,footer{width:min(1080px,89%);margin:auto}header,footer{display:flex;align-items:center;justify-content:space-between;gap:1.5rem;padding:24px 0}header strong{font-size:1.22rem;letter-spacing:-.04em}header span{font-size:.9rem;text-align:right}
section{padding:clamp(30px,6vw,76px) 0}.intro{background:color-mix(in srgb,var(--a) 9%,white);padding:clamp(24px,6vw,74px);border-radius:28px}
h1,h2{font-family:Georgia,serif;font-weight:500;letter-spacing:-.045em;line-height:1.04;margin:0 0 24px}h1{font-size:clamp(36px,6.2vw,88px);max-width:20ch}h2{font-size:clamp(30px,4vw,54px)}
p{max-width:60ch;margin:0 0 24px;white-space:pre-line}a,button{display:inline-block;text-decoration:none;cursor:pointer;font:inherit;font-weight:650;background:var(--a);color:var(--ink);padding:14px 22px;border:0;border-radius:12px}
ol{padding:0;display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));list-style:none}li{border:1px solid #dce2df;padding:24px;border-radius:16px;font-size:1.18rem;font-weight:550}li span{display:block;font:16px/2 system-ui;color:#59635f;margin-bottom:22px}
#enquiry,footer{border-top:1px solid #dce2df}form{max-width:640px}form p,footer{font-size:.9rem}label{font-weight:600}input,textarea{width:100%;font:inherit;font-weight:400;display:block;margin:5px 0 18px;padding:12px;border:1px solid #9ca8a4;border-radius:10px}input[hidden],input[type=hidden]{display:none}
.salon .intro{text-align:center;border-radius:120px 120px 8px 8px;padding-top:72px}.salon .intro>*{margin-inline:auto}.salon a{border-radius:40px}
.studio .intro{color:var(--ink);background:var(--a);border-radius:0}.studio a{background:var(--ink);color:var(--a)}.studio h1,.trades h1{font-family:system-ui;font-weight:750}
.trades .intro,.trades li,.trades a{border-radius:2px}.trades .intro{border-left:8px solid var(--a)}
</style></head><body class="${theme}"><header><strong>${name}</strong><span>${html(site.area)}</span></header>
<main><section class="intro"><h1>${html(site.heading)}</h1><p>${html(site.summary)}</p><a href="${link}">${html(site.action)} →</a></section>
<section><h2>Our services</h2><ol>${site.services.map((service,i)=>`<li><span>0${i+1}</span>${html(service)}</li>`).join("")}</ol></section>
${contact}</main><footer><strong>${name}</strong><span>${site.phone ? html(site.phone) : ""}</span></footer></body></html>`;
}
