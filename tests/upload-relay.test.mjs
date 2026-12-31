import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { relayUpload, uploadTarget } from "../src/lib/upload-relay.mjs";

const id = "7490f469-a309-4a4b-99fe-e9740a9ddbf3";
const origin = "https://api.example.test";
const auth = { Authorization: "Bearer test-only-token", "X-Request-ID": id };
const direct = "admin/training-modules/42/resources/upload";
const receipt = "admin/training-modules/42/uploads/" + id;
const checkpoint = "admin/uploads/" + id + "/chunks/0?total_chunks=2&chunk_bytes=10&sha256=" + "a".repeat(64);
function request(path, options = {}) {
  return new Request("https://frontend.example.test/portal-upload?path=" + encodeURIComponent(path), { headers: auth, ...options });
}
function multipart(path = direct, options = {}) {
  const form = new FormData();
  form.append("upload_id", id);
  form.append("type", "video");
  form.append("duration_minutes", "2");
  form.append("file", new Blob([new Uint8Array([0,1,2,255,13,10,128])], {type:"video/mp4"}), "test-video.mp4");
  return request(path, {method:"POST", body:form, ...options});
}

test("relay sends the exact multipart boundary and binary bytes through a real HTTP connection", async () => {
  const incoming = multipart();
  const expected = Buffer.from(await incoming.clone().arrayBuffer());
  const expectedType = incoming.headers.get("content-type");
  let received;
  const server = createServer(async (req,res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    received = { url:req.url, method:req.method, headers:req.headers, bytes:Buffer.concat(chunks) };
    res.writeHead(201, {"Content-Type":"application/json"});
    res.end(JSON.stringify({resource:{id:91,module_id:42,type:"video"}}));
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  try {
    const response = await relayUpload(incoming, {origin:"http://127.0.0.1:"+server.address().port});
    assert.equal(response.status,201);
    assert.equal(response.headers.get("x-zd-upload-transport"),"relay-v1");
    assert.equal(response.headers.get("cache-control"),"private, no-store");
    assert.equal((await response.json()).resource.id,91);
    assert.equal(received.url,"/api/"+direct);
    assert.equal(received.method,"POST");
    assert.equal(received.headers.authorization,auth.Authorization);
    assert.equal(received.headers["x-request-id"],id);
    assert.equal(received.headers["content-type"],expectedType);
    assert.equal(Number(received.headers["content-length"]),expected.length);
    assert.deepEqual(received.bytes,expected);
  } finally { server.closeAllConnections?.(); await new Promise(resolve=>server.close(resolve)); }
});

test("only the specific upload methods and paths are allowed", async () => {
  for (const path of ["https://elsewhere.test/api/"+direct,"admin/users","admin/training-modules/42","../"+direct,direct+"?a=b",checkpoint+"&other=1"]) {
    assert.equal(uploadTarget(path,"POST"),null);
  }
  assert.equal(uploadTarget(direct,"DELETE"),null);
  assert.equal(uploadTarget(receipt,"POST"),null);
  assert.equal(uploadTarget("admin/uploads/complete","GET"),null);
  assert.equal(uploadTarget(checkpoint,"GET").kind,"checkpoint");
  assert.equal(uploadTarget(checkpoint.replace("total_chunks=2","total_chunks=0"),"GET"),null);
  assert.equal(uploadTarget(checkpoint+"&sha256="+"b".repeat(64),"GET"),null);
  const blocked = await relayUpload(multipart("admin/users"), {origin,fetcher:()=>assert.fail("must not send credentials")});
  assert.equal(blocked.status,400);
  const anonymous = await relayUpload(request(receipt,{headers:{}}), {origin,fetcher:()=>assert.fail("must not reach backend")});
  assert.equal(anonymous.status,401);
});

test("relay does not follow redirects or mistake HTML 200 for a saved file", async () => {
  for (const upstream of [new Response("<html>secret proxy error</html>",{status:200}),new Response(null,{status:302,headers:{location:"https://elsewhere.test"}})]) {
    let calls = 0;
    const response = await relayUpload(multipart(), {origin,fetcher:async (_url,opts)=>{calls++;assert.equal(opts.redirect,"manual");return upstream;}});
    assert.equal(response.status,502);
    assert.equal(calls,1);
    const body = await response.json();
    assert.equal(body.upstream_status,upstream.status);
    assert.doesNotMatch(body.message,/secret proxy error|elsewhere/);
  }
});

test("valid JSON receipt not-found is different from a proxy HTML not-found", async () => {
  const missing = await relayUpload(request(receipt),{origin,fetcher:async()=>Response.json({message:"No completed upload was found for this reference."},{status:404})});
  assert.equal(missing.status,404);
  assert.equal(missing.headers.get("x-zd-upload-transport"),"relay-v1");
  const html = await relayUpload(request(receipt),{origin,fetcher:async()=>new Response("<html>404</html>",{status:404})});
  assert.equal(html.status,502);
  const wrongRoute = await relayUpload(request(receipt),{origin,fetcher:async()=>Response.json({message:"Not Found"},{status:404})});
  assert.equal(wrongRoute.status,502);
  const forbidden = await relayUpload(request(receipt),{origin,fetcher:async()=>Response.json({message:"Forbidden"},{status:403})});
  assert.equal(forbidden.status,403);
});

test("rejects incomplete and oversized bodies before calling Laravel", async () => {
  const tooLarge = multipart(direct,{headers:{...auth,"Content-Type":"multipart/form-data; boundary=example","Content-Length":String(10*1024*1024)}});
  const limited = await relayUpload(tooLarge,{origin,fetcher:()=>assert.fail("oversize body forwarded")});
  assert.equal(limited.status,413);
  const incomplete = request(direct,{method:"POST",headers:{...auth,"Content-Type":"multipart/form-data; boundary=example","Content-Length":"100"},body:"short"});
  const result = await relayUpload(incomplete,{origin,fetcher:()=>assert.fail("incomplete body forwarded")});
  assert.equal(result.status,400);
});

test("finalization forwards the original JSON exactly once and preserves failure status", async () => {
  const body = JSON.stringify({upload_id:id,module_id:42,total_chunks:2,file_name:"lesson.mp4",type:"video"});
  let calls = 0;
  const response = await relayUpload(request("admin/uploads/complete",{method:"POST",headers:{...auth,"Content-Type":"application/json"},body}),{origin,fetcher:async (target,opts)=>{
    calls++;
    assert.equal(target.href,origin+"/api/admin/uploads/complete");
    assert.equal(opts.method,"POST");
    assert.equal(new TextDecoder().decode(opts.body),body);
    return Response.json({message:"Validation failed",errors:{file:["File is incomplete"]}},{status:422});
  }});
  assert.equal(calls,1);
  assert.equal(response.status,422);
  assert.deepEqual((await response.json()).errors,{file:["File is incomplete"]});
});

const apiSource = await readFile(new URL("../src/lib/api.js",import.meta.url),"utf8");
const { apiRequest } = await import("data:text/javascript;base64,"+Buffer.from(apiSource).toString("base64"));
test("browser API helper uses the dedicated upload route and rejects a false missing receipt",async()=>{
  const previous = globalThis.fetch;
  try {
    globalThis.fetch=async(url,options)=>{
      assert.equal(url,"/portal-upload?path="+encodeURIComponent(receipt));
      assert.equal(options.headers.Authorization,"Bearer test-only-token");
      return new Response("<html>Not found</html>",{status:404});
    };
    await assert.rejects(apiRequest(receipt,{auth:"test-only-token",uploadTransport:true}),error=>error.status===502);
    globalThis.fetch=async()=>Response.json({message:"No completed upload was found for this reference."},{status:404,headers:{"X-ZD-Upload-Transport":"relay-v1"}});
    await assert.rejects(apiRequest(receipt,{auth:"test-only-token",uploadTransport:true}),error=>error.status===404);
  } finally {globalThis.fetch=previous;}
});
