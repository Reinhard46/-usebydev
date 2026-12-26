import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {checkout,validCatalogue,catalogueBrief} from "../app/build/catalog.ts";
import {providerStream,streamBuild} from "../app/api/build/progress.ts";
const resolver=registerHooks({
  resolve(name,context,next){
    return next(name==="../projects/website-code-data"?name+".ts":name,context);
  }
});
const {protectPhotos}=await import("../app/build/managed-images.ts");
resolver.deregister();

test("the stream reports sizes, keeps incomplete edits private and requires completion",async()=>{
  const encoder=new TextEncoder();
  const text="an interim message";
  const lines=[
    "event: response.output_text.delta",
    "data: "+JSON.stringify({type:"response.output_text.delta",delta:text}),
    "",
    "data: "+JSON.stringify({type:"response.completed",response:{status:"completed"}})
  ].join("\r\n");
  const response=new Response(new ReadableStream({start(c){
    for(const byte of encoder.encode(lines))c.enqueue(Uint8Array.of(byte));
    c.close();
  }}));
  const events=[];
  assert.deepEqual(await providerStream(response,(...args)=>events.push(args)),{status:"completed"});
  assert.deepEqual(events,[["writing",text.length]]);
  await assert.rejects(providerStream(new Response("data: [DONE]\n\n"),()=>{}));
  await assert.rejects(providerStream(new Response('data: {"type":"response.failed"}\n'),()=>{}));
});

test("progress and provider errors are delivered once in the right order",async()=>{
  const res=streamBuild(async send=>{
    send("accepted");send("writing",512);
    return Response.json({error:"Try again"},{status:429});
  });
  const records=(await res.text()).trim().split("\n").map(v=>JSON.parse(v));
  assert.deepEqual(records,[{stage:"accepted"},{stage:"writing",size:512},{status:429,result:{error:"Try again"}}]);
});

test("cancelling the browser stream cancels the pending provider request",async()=>{
  let aborted=false;
  const res=streamBuild(async (send,signal)=>{
    send("accepted");
    await new Promise(resolve=>signal.addEventListener("abort",()=>{aborted=true;resolve();}));
    return Response.json({});
  });
  const reader=res.body.getReader();
  await reader.read();
  await reader.cancel();
  assert.equal(aborted,true);
});

test("saved photos never leave with model input and missing or duplicate photos stop an edit",()=>{
  const photo='<img src="data:image/jpeg;base64,/9j/AA==" alt="A &amp; B">';
  const source={html:"<main>"+photo+"<p>Shop</p></main>",css:"main{display:grid}"};
  const page=protectPhotos(source);
  assert.ok(!page.previous.html.includes("data:image"));
  const files=text=>[{path:"index.html",text},{path:"styles.css",text:source.css}];
  assert.deepEqual(page.restore(files(page.previous.html.replace("Shop","Goods"))),files(source.html.replace("Shop","Goods")));
  assert.equal(page.restore(files("<main>Changed</main>")),undefined);
  assert.equal(page.restore(files(page.previous.html.repeat(2))),undefined);
  assert.equal(protectPhotos({...source,css:"a{background:url(data:image/png;base64,AA==)}"}),undefined);
});

test("test checkout counts one shipping fee and rejects invalid products or quantities",()=>{
  const c={currency:"GBP",shipping:250,items:[{id:"one",name:"Cup",price:1215,stock:2}]};
  assert.deepEqual(checkout(c,{one:2}),{count:2,subtotal:2430,total:2680});
  for(const q of [0,-1,3,1.5])assert.equal(checkout(c,{one:q}),undefined);
  for(const invalid of [{currency:""},{shipping:-1},{items:[...c.items,...c.items]},{items:[{...c.items[0],name:"  "}]}])
    assert.equal(validCatalogue({...c,...invalid}),false);
  assert.match(catalogueBrief(c),/Cup · 12.15/);
});