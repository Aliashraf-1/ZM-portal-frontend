import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
const source=await readFile(new URL('../src/lib/content.js',import.meta.url),'utf8');
const {code}=await transform(source,{format:'cjs',target:'es2022'});
const resource={id:7,type:'video',title:'Lesson',file_path:'training/7/video.mp4'};
function setup(respond){
  const calls=[];let token='admin-token';
  const compiled={exports:{}};
  new Function('require','module','exports',code)(name=>{
    assert.equal(name,'@/lib/api');return {getApiToken:()=>token,apiRequest:async(path,options)=>{calls.push({path,options});return respond(path,options,calls.length);}};
  },compiled,compiled.exports);
  return {calls,run:options=>compiled.exports.prepareAssessmentVideoSources({resources:[resource],confirm:()=>true,wait:async()=>{},...options}),changeSession:()=>{token='another-token';}};
}
test('already saved evidence and a manual transcript do not reupload media',async()=>{
  const client=setup(()=>({source_ready:true,job:null}));
  await client.run({confirm:()=>assert.fail('No new consent required for saved evidence')});
  assert.equal(client.calls.length,1);
  await client.run({transcripts:{7:'Verified manual transcript.'}});
  assert.equal(client.calls.length,1);
});
test('unprepared video automatically starts and advances saved analysis before returning',async()=>{
  let ready=false;
  const client=setup((path,options)=>{
    if(!options.method)return {source_ready:ready,job:null};
    if(path.endsWith('/step')){ready=true;return {job:{status:'complete'}};}
    assert.deepEqual(options.body,{consent:true,native_video_consent:true});
    return {job:{status:'ready',stage:'gemini_upload'}};
  });
  await client.run();
  assert.equal(ready,true);
  assert.equal(client.calls.length,4);
});
test('declined approval never starts a remote upload',async()=>{
  const client=setup(()=>({source_ready:false,job:null}));
  await assert.rejects(client.run({confirm:()=>false}),/not authorized/);
  assert.equal(client.calls.length,1);
});
test('provider failure stops before returning ready and is not retried automatically',async()=>{
  const client=setup((path,options)=>{
    if(!options.method)return {source_ready:false};
    if(path.endsWith('/step'))throw new Error('Gemini quota reached');
    return {job:{status:'ready',stage:'gemini_upload'}};
  });
  await assert.rejects(client.run(),/Lesson: Gemini quota reached/);
  assert.equal(client.calls.length,3);
});
test('a missing analysis table reports its actual error without attempting an upload',async()=>{
  const client=setup(()=>{throw new Error('Video analysis storage is not prepared.');});
  await assert.rejects(client.run(),/storage is not prepared/);
  assert.equal(client.calls.length,1);
});
test('external video links never trigger remote fetching',async()=>{
  const client=setup(()=>assert.fail('External media must not be fetched'));
  await assert.rejects(client.run({resources:[{...resource,file_path:null,url:'https://example.invalid/video'}]}),/actual transcript or captions/);
  assert.equal(client.calls.length,0);
});
