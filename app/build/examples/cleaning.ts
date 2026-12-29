import type { WebsiteFile } from "../../projects/website-code-data";

export const cleaningBrief = "Brightnest Cleaning • London end-of-tenancy cleaning. Give customers an instant estimate based on rooms and extras, then show sample requests in a demo inbox.";

const html = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Brightnest Cleaning | Moving out in London</title>
<link rel="stylesheet" href="style.css">
<script defer src="quote.js"></script>
</head>
<body>
<header><strong>✳ Brightnest</strong><button id="switch">Demo inbox (0)</button></header>
<main>
<section>
<small>London · End of tenancy</small>
<h1>Move out.<br>Leave it <i>spotless.</i></h1>
<p>Get a cleaning estimate for your London home. Every clean includes the kitchen, floors and inside windows.</p>
<svg viewBox="0 0 380 180" aria-hidden="true" fill="none" stroke="#154c43" stroke-width="3" stroke-linejoin="round">
<circle cx="269" cy="80" r="73" fill="#ffca65" stroke="none"/>
<path d="M5 173H375M60 173V70L128 19H246L312 70V173Z" fill="#fffdf4"/>
<path d="M128 19L194 70H312L246 19Z" fill="#86c3ac"/>
<path d="M194 70V173M102 173V103H150V173M126 103V173M225 93H282V145H225ZM253 93V145M225 119H282M114 62H139V81H114Z"/>
<path d="M12 173Q-2 130 30 140Q27 96 51 110Q72 117 63 148Q86 135 87 173ZM289 173Q287 140 314 145Q310 103 337 115Q350 122 343 148Q370 133 367 173Z" fill="#86c3ac"/>
<path d="M45 21Q45 46 23 46Q45 46 45 71Q45 46 67 46Q45 46 45 21ZM332 9Q332 40 307 40Q332 40 332 71Q332 40 357 40Q332 40 332 9Z" fill="#fff"/>
</svg>
</section>
<article>
<div id="quote">
<h2 tabindex="-1">Your estimate</h2>
<div class="row">Bedrooms <span><button aria-label="Remove bedroom">−</button><b>1</b><button aria-label="Add bedroom">+</button></span></div>
<div class="row">Bathrooms <span><button aria-label="Remove bathroom">−</button><b>1</b><button aria-label="Add bathroom">+</button></span></div>
<label><input type="checkbox" value="30"> Oven clean <strong>+£30</strong></label>
<label><input type="checkbox" value="45"> Carpet (one room) <strong>+£45</strong></label>
<div class="total">Estimated total <output aria-live="polite"></output></div>
<button class="primary" id="next">Request a clean →</button>
</div>
<div id="request" hidden>
<h2 tabindex="-1">Request a clean</h2>
<p id="summary"></p>
<label>Preferred day <input type="date" required></label>
<p id="error" role="alert"></p>
<button class="primary" id="send">Send sample request</button>
<button class="back">Edit estimate</button>
</div>
<div id="done" hidden>
<h2 tabindex="-1">Sample request added</h2>
<p>Open the demo inbox to review it. No booking was made.</p>
<button class="back">Another estimate</button>
</div>
<div id="inbox" hidden>
<h2 tabindex="-1">Demo inbox</h2>
<div id="jobs"><p>No requests yet. Try sending a sample from the estimate.</p></div>
</div>
<footer>Demo only · Requests disappear on reload.</footer>
</article>
</main>
</body></html>`;

const css = `*{box-sizing:border-box}
body{margin:0;background:#f6f5e9;color:#154c43;font:16px/1.5 system-ui,sans-serif}
header,main{width:min(90%,1080px);margin:auto}
header,.row,.total,label,span{display:flex;align-items:center;gap:10px}
header,.row,.total{justify-content:space-between}
header{padding:22px 0;border-bottom:1px solid #154c4326;font-size:clamp(18px,3vw,26px);letter-spacing:-1px}
main{display:grid;grid-template-columns:1fr 1fr;gap:7%;align-items:center;padding:6% 0}
small{font-weight:700;text-transform:uppercase;letter-spacing:.14em;font-size:11px}
h1{font:normal clamp(40px,6.2vw,78px)/1 Georgia,serif;letter-spacing:-.055em;margin:18px 0}
p{max-width:40ch;color:#455f59}
svg{display:block;width:85%;margin:28px auto 0}
article{background:white;border-radius:26px;padding:clamp(20px,4vw,42px);box-shadow:0 12px 36px #154c4310}
h2{margin:0 0 16px;letter-spacing:-.04em;font-size:26px}
button,input{font:inherit;color:inherit;cursor:pointer}
button,input[type=date]{border-radius:24px;background:white;border:1px solid #cadad5;padding:9px 14px;font-size:14px;font-weight:600}
button:hover{background:#eef7ef}
button:disabled{opacity:.4;cursor:default}
.row,label{padding:14px 0;border-bottom:1px solid #edf1ee}
span button{width:38px;height:38px;padding:0;font-size:20px}
label{cursor:pointer;flex-wrap:wrap}
input[type=checkbox]{margin:0;accent-color:#154c43;width:19px;height:19px}
label strong{margin-left:auto}
.total{margin:20px 0}
output{font-size:32px;font-weight:700;letter-spacing:-1px}
.primary,.back{width:100%;padding:15px;font-size:16px}
.primary{background:#154c43;color:white}
.primary:hover{background:#236659}
.back{margin-top:10px}
footer{margin-top:18px;text-align:center;font-size:12px;color:#586e68}
#error{color:#a43125}
#jobs p{padding:12px;background:#f5f8f5;border-radius:12px}
@media(max-width:740px){main{grid-template-columns:1fr;gap:12px}svg{display:none}header{padding:14px 0}h1{margin:10px 0}section p{font-size:14px;margin:10px 0}}
`;

const js = `const get = id => document.getElementById(id);
const extras = [...document.querySelectorAll('input[type=checkbox]')];
const rooms = [...document.querySelectorAll('.row')];
const day = document.querySelector('input[type=date]');
const toggle = get('switch');
let count = 0;
let previous = 'quote';

function estimate() {
  const [beds, baths] = rooms.map(row => Number(row.querySelector('b').textContent));
  const price = 149 + (beds - 1) * 35 + (baths - 1) * 25
    + extras.reduce((sum, box) => sum + (box.checked ? Number(box.value) : 0), 0);
  document.querySelector('output').value = '£' + price;
  get('summary').textContent = [beds + ' bed', baths + ' bath',
    ...extras.filter(box => box.checked).map(box => box.nextSibling.textContent.trim()),
    '£' + price].join(' · ');
}

rooms.forEach(row => {
  const [less, more] = row.querySelectorAll('button');
  const number = row.querySelector('b');
  function change(delta) {
    const value = Number(number.textContent) + delta;
    number.textContent = value;
    less.disabled = value <= 1;
    more.disabled = value >= 8;
    estimate();
  }
  less.onclick = () => change(-1);
  more.onclick = () => change(1);
  change(0);
});
extras.forEach(box => box.onchange = estimate);

function show(id) {
  for (const panel of document.querySelectorAll('article > div')) panel.hidden = panel.id !== id;
  if (id !== 'inbox') previous = id;
  toggle.textContent = id === 'inbox' ? 'Back to site' : 'Demo inbox (' + count + ')';
  get(id).querySelector('h2').focus();
}
toggle.onclick = () => show(get('inbox').hidden ? 'inbox' : previous);
document.querySelectorAll('.back').forEach(button => button.onclick = () => show('quote'));
get('next').onclick = () => {
  const now = new Date();
  day.min = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  get('error').textContent = '';
  show('request');
};
get('send').onclick = () => {
  if (!day.validity.valid) {
    get('error').textContent = 'Choose today or a future date.';
    day.focus();
    return;
  }
  if (!count) get('jobs').replaceChildren();
  const job = document.createElement('p');
  job.textContent = '#' + (++count) + ' · ' + day.value + ' · ' + get('summary').textContent;
  get('jobs').prepend(job);
  day.value = '';
  show('done');
};`;

export const cleaningFiles: WebsiteFile[] = [
  { path: "index.html", text: html },
  { path: "style.css", text: css },
  { path: "quote.js", text: js },
];
