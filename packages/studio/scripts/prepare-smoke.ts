import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { root,base,output,seed,api,writeJson } from './test-support';
await fs.mkdir(output,{recursive:true});
const repositoryJobId=await seed('click');
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});await page.goto(`${base}/?job=${repositoryJobId}`,{waitUntil:'networkidle'});await page.getByRole('button',{name:'生成大纲',exact:true}).click();await page.getByLabel('大纲视频标题').waitFor();
 await page.getByLabel('大纲第1段内容').fill('今天介绍开源项目 Click。内容依据固定提交的仓库资料，不是实际运行演示。');await page.getByRole('button',{name:'保存大纲',exact:true}).click();await page.getByRole('button',{name:'生成分镜',exact:true}).click();await page.getByLabel('镜头标题').waitFor();
 const projectId=new URL(page.url()).searchParams.get('studio')!;
 await page.locator('.scene-select').nth(3).click();await page.locator('.scene-preview pre').waitFor();await page.locator('.scene-fields .scene-evidence summary').click();assert.ok(await page.locator('.scene-fields .scene-evidence a').count()>0);
 await page.locator('.scene-select').nth(2).click();await page.getByRole('checkbox',{name:'我有权使用上传的图片',exact:true}).check();await page.getByLabel('上传分镜图片').setInputFiles(path.join(root,'examples/assets/overview.png'));await page.getByLabel('图片说明').waitFor();await page.getByLabel('图片说明').fill('RepoReel 自有界面，用于素材替换演示；不是 Click 运行截图。');await page.getByLabel('镜头旁白').fill('这张图片由用户提供。\n它仅用于演示素材替换。\n并不是 Click 的实际运行画面。');await page.getByRole('button',{name:'下移镜头3',exact:true}).click();await page.getByRole('button',{name:'保存分镜',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.studio-savebar')?.textContent?.includes('已保存'));
 let project=await api(`/api/studio/${projectId}`,undefined,'GET');const firstRevision=project.draft.revision;assert.equal(project.draft.board.scenes[3].layout,'screenshot');
 const conflict=await fetch(`${base}/api/studio/${projectId}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'scenes',expectedRevision:firstRevision-1,scenes:project.draft.board.scenes})});assert.equal(conflict.status,409);
 const unapproved=await fetch(`${base}/api/studio/${projectId}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'render',expectedRevision:firstRevision})});assert.equal(unapproved.status,409);
 await page.getByRole('checkbox',{name:'确认脚本与素材',exact:true}).check();await page.getByRole('button',{name:'确认当前版本',exact:true}).click();await page.getByRole('button',{name:'生成视频（本机配音）',exact:true}).click();await page.locator('[data-render-id]').first().waitFor();const firstRender=await page.locator('[data-render-id]').first().getAttribute('data-render-id');
 await page.locator('.scene-select').nth(0).click();await page.getByLabel('镜头标题').fill('Click · 修订版');await page.getByLabel('镜头旁白').fill('今天介绍 Click 项目的修订版。\n资料来自固定提交。\n这不是实际运行演示。');await page.getByRole('button',{name:'保存分镜',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.studio-savebar')?.textContent?.includes('已保存'));
 project=await api(`/api/studio/${projectId}`,undefined,'GET');assert.equal(project.draft.revision,firstRevision+1);assert.equal(project.approved,false);
 await writeJson(path.join(output,'run.json'),{projectId,repositoryJobId,firstRender,firstRevision,newRevision:project.draft.revision,resultUrl:page.url()});console.log('Browser editor verified; original render running while newer revision is saved.');
}catch(error){const page=browser.contexts()[0]?.pages()[0];await page?.screenshot({path:path.join(output,'failure.png'),fullPage:true});throw error;}finally{await browser.close();}
