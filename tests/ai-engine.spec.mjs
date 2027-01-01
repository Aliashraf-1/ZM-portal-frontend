import { test, expect } from '@playwright/test';

const account={id:1,name:'AI fixture admin',role:'admin',roles:[]};
const moduleFixture={id:42,slug:'ai-fixture',title:'Assessment fixture',sections:[],resources:[],is_active:true,estimated_minutes:10};
const id='6bd8352e-05b6-4c94-bd83-8b47e5e72137';
const settings={configured:true,model:'mock-model',limits:{maxQuestions:200,batchSize:10,dailyCalls:100}};
function job(n,status='ready'){return {id,test_id:n?81:null,title:'Assessment fixture — AI assessment',requested:25,generated:n,status,calls:Math.ceil(n/10),max_calls:20,input_tokens:100*n,output_tokens:30*n,unknown_usage_calls:0,total_marks:25,message:status==='paused'?'Generation paused. Saved questions remain.':null};}

test('mobile AI engine saves large batch progress, pauses on quota error and resumes without creating another job',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript((user)=>localStorage.setItem('zd_auth',JSON.stringify({user,token:'fixture-token'})),account);
  let creates=0,steps=0,current=null;
  await page.route('**/api/**',async(route)=>{
    const request=route.request();const url=new URL(request.url());const path=url.pathname;
    if(path==='/api/auth/me')return route.fulfill({json:{user:account}});
    if(path==='/api/admin/training-modules/42')return route.fulfill({json:{module:moduleFixture}});
    if(path==='/api/admin/training-modules/42/resources')return route.fulfill({json:{resources:[]}});
    if(path==='/api/admin/training-modules/42/test')return route.fulfill({json:{tests:[],test:null}});
    if(path==='/api/admin/ai-assessments/configuration')return route.fulfill({json:settings});
    if(path==='/api/admin/training-modules/42/ai-jobs'){
      if(request.method()==='GET')return route.fulfill({json:{jobs:current?[current]:[]}});
      creates++;
      const body=request.postDataJSON();
      expect(body.count).toBe(25);
      expect(body.distribution).toEqual({multiple_choice:25});
      expect(body.custom_material).toContain('Verify ownership');
      current=job(0);
      return route.fulfill({status:201,json:{job:current}});
    }
    if(path==='/api/admin/ai-jobs/'+id)return route.fulfill({json:{job:current}});
    if(path==='/api/admin/ai-jobs/'+id+'/step'){
      steps++;
      if(steps===1)current=job(10);
      if(steps===2){current=job(10,'paused');return route.fulfill({status:429,json:{job:current,message:'Provider quota reached'}});}
      if(steps===3)current=job(20);
      if(steps===4)current=job(25,'complete');
      return route.fulfill({json:{job:current}});
    }
    return route.fulfill({status:404,json:{message:'Fixture endpoint unavailable'}});
  });
  await page.goto('/admin/trainings/42');
  await page.getByRole('tab',{name:'AI Assessment Engine'}).click();
  await expect(page.getByText('Provider settings present')).toBeVisible();
  await page.getByLabel('Custom learning text').fill('Verify ownership before payment. Keep written transaction records to support buyer communications.');
  await page.getByRole('button',{name:'Generate AI assessment'}).click();
  await expect(page.getByText('10 / 25 questions validated and saved')).toBeVisible();
  await expect(page.getByRole('button',{name:'Resume generation'})).toBeEnabled();
  await page.getByRole('button',{name:'Resume generation'}).click();
  await expect(page.getByText('25 / 25 questions validated and saved')).toBeVisible();
  await expect(page.getByText('All requested questions are saved. Review and publish the draft explicitly.')).toBeVisible();
  expect(creates).toBe(1);
  expect(steps).toBe(4);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test('AI assessment prepares a stored video before creating the question job, without manual captions',async({page})=>{
  await page.addInitScript((user)=>localStorage.setItem('zd_auth',JSON.stringify({user,token:'fixture-token'})),account);
  const video={id:32,type:'video',source:'upload',file_path:'training/42/video.mp4',title:'Uploaded video lesson'};
  let ready=false,starts=0,steps=0,creates=0,approvals=0;
  page.on('dialog',async dialog=>{expect(dialog.message()).toContain('Uploaded video lesson');expect(dialog.message()).toContain('Gemini');approvals++;await dialog.accept();});
  await page.route('**/api/**',async route=>{
    const request=route.request(),path=new URL(request.url()).pathname,method=request.method();
    if(path==='/api/auth/me')return route.fulfill({json:{user:account}});
    if(path==='/api/admin/training-modules/42')return route.fulfill({json:{module:moduleFixture}});
    if(path==='/api/admin/training-modules/42/resources')return route.fulfill({json:{resources:[video]}});
    if(path==='/api/admin/training-modules/42/test')return route.fulfill({json:{tests:[],test:null}});
    if(path==='/api/admin/ai-assessments/configuration')return route.fulfill({json:settings});
    if(path==='/api/admin/training-resources/32/video-analysis'){
      if(method==='GET')return route.fulfill({json:{source_ready:ready,job:ready?{id:1,status:'complete',stage:'complete'}:null}});
      starts++;expect(request.postDataJSON()).toMatchObject({consent:true,native_video_consent:true});
      return route.fulfill({json:{job:{id:1,status:'ready',stage:'gemini_upload'}}});
    }
    if(path==='/api/admin/training-resources/32/video-analysis/step'){
      steps++;ready=true;return route.fulfill({json:{job:{id:1,status:'complete',stage:'complete'}}});
    }
    if(path==='/api/admin/training-modules/42/ai-jobs'){
      if(method==='GET')return route.fulfill({json:{jobs:[]}});
      creates++;expect(ready).toBe(true);
      expect(request.postDataJSON()).toMatchObject({source_resource_ids:[32],video_transcripts:[]});
      return route.fulfill({status:201,json:{job:job(25,'complete')}});
    }
    return route.fulfill({status:404,json:{message:'Unmocked fixture endpoint '+path}});
  });
  await page.goto('/admin/trainings/42');
  await page.getByRole('tab',{name:'AI Assessment Engine'}).click();
  await expect(page.getByText('Provider settings present')).toBeVisible();
  await page.getByRole('checkbox',{name:'Uploaded video lesson (video)',exact:true}).check();
  await page.getByRole('button',{name:'Generate AI assessment',exact:true}).click();
  await expect(page.getByText('25 / 25 questions validated and saved')).toBeVisible();
  expect({starts,steps,creates,approvals}).toEqual({starts:1,steps:1,creates:1,approvals:1});
  await page.getByRole('button',{name:'Generate AI assessment',exact:true}).click();
  await expect.poll(()=>creates).toBe(2);
  expect({starts,steps,approvals}).toEqual({starts:1,steps:1,approvals:1});
});
