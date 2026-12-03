import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { readCloudSettings,requireCloud,speechReserve } from './cloud';
import type { Executor } from './store';
export function localExecutor(root:string):Executor{return async(projectId,job,hooks)=>{
 const settings=await readCloudSettings(root);const useCloud=Boolean(settings?.enabled);if(!useCloud&&process.platform!=='darwin')throw new Error('Configure domestic cloud speech on this platform.');
 const project=path.join(root,'storage/studio/projects',projectId),dir=path.join(project,'renders',job.id),media=path.join(dir,'media'),board=path.join(project,'boards',`${job.revision}.json`);
 const run=async(script:string,args:string[],timeout:number)=>new Promise<void>((resolve,reject)=>{
  const log=fs.open(path.join(dir,'worker.log'),'a');const child=spawn(process.execPath,['--import','tsx',path.join(root,script),...args],{cwd:root,env:{...process.env,REPOREEL_RENDER_CONCURRENCY:'1',...(settings?{REPOREEL_CLOUD_SETTINGS:JSON.stringify(settings)}:{})},stdio:['ignore','pipe','pipe']});let buffer='';
  const timer=setTimeout(()=>{child.kill('SIGTERM');setTimeout(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');},3000).unref();},timeout);
  const output=(chunk:Buffer)=>{void log.then(file=>file.write(chunk)).catch(()=>{});buffer=(buffer+chunk.toString()).slice(-2000);const matches=[...buffer.matchAll(/Render (\d+)%/g)];if(matches.length){const progress=Number(matches.at(-1)![1]);hooks.progress(15+progress*.75,`正在渲染视频 ${progress}%`);buffer='';}};
  child.stdout.on('data',output);child.stderr.on('data',output);child.on('error',error=>{clearTimeout(timer);void log.then(f=>f.close());reject(error);});child.on('close',code=>{clearTimeout(timer);void log.then(f=>f.close());code===0?resolve():reject(new Error(`Trusted video worker exited ${code}`));});
 });
 if(useCloud){const config=requireCloud(settings);const script=JSON.parse(await fs.readFile(board,'utf8'));if(speechReserve(script.scenes.flatMap((s:{narration:string[]})=>s.narration).join(''))>config.taskBudgetCny)throw new Error('Speech task budget exceeded');}
 await hooks.stage('preparing',useCloud?'正在生成阿里云整段配音和时间戳字幕':'正在生成本机配音和字幕');await run('packages/video/scripts/prepare.ts',['--input',path.relative(root,board),'--out',path.relative(root,media),'--tts',useCloud?'cosyvoice':'macos-say',...(useCloud?['--allow-paid-tts']:[])],600000);await fs.copyFile(board,path.join(media,'storyboard.json'));
 await hooks.stage('rendering','正在合成 1080p 视频');await run('packages/video/scripts/render.ts',['--job',path.relative(path.join(root,'storage'),media)],600000);
 await hooks.stage('verifying','正在检查音画和字幕时间轴');await run('packages/video/scripts/verify.ts',['--job',path.relative(path.join(root,'storage'),media)],180000);
 const report=JSON.parse(await fs.readFile(path.join(media,'render-report.json'),'utf8'));return {durationSeconds:report.durationSeconds};
 };}
