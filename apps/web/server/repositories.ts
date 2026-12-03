import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { collectRepository,verifySnapshot,verifyAnalysis,markdownReport,parseRepositoryUrl,RepositoryError,type Analysis,type Snapshot } from '@reporeel/repository';
import { analyzeCloudRepository,readCloudSettings,requireCloud,StudioError } from '@reporeel/studio';
export type Job={id:string;state:'collecting'|'analyzing'|'completed'|'failed';message:string;createdAt:string;finishedAt?:string;errorCode?:string;retryAt?:string};
const state=globalThis as typeof globalThis&{repoReelJobs?:Map<string,Job>};
const jobs=state.repoReelJobs??=new Map<string,Job>();
export async function projectRoot(){let dir=process.cwd();for(let i=0;i<5;i++){try{if(JSON.parse(await fs.readFile(path.join(dir,'package.json'),'utf8')).name==='reporeel')return dir;}catch{}const parent=path.dirname(dir);if(parent===dir)break;dir=parent;}throw new Error('Project root not found');}
async function folder(id:string){if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))throw new RepositoryError('INVALID_JOB','任务 ID 无效。');return path.join(await projectRoot(),'storage/repository-jobs',id);}
async function save(file:string,value:unknown){const temp=file+'.tmp';await fs.writeFile(temp,JSON.stringify(value,null,2)+'\n');await fs.rename(temp,file);}
export function localRequest(request:Request){
 const host=request.headers.get('host')??new URL(request.url).host;let hostUrl:URL;try{hostUrl=new URL('http://'+host);}catch{throw new RepositoryError('LOCAL_ONLY','此开发接口只允许本机使用。',403);}
 if(!['localhost','127.0.0.1','[::1]'].includes(hostUrl.hostname))throw new RepositoryError('LOCAL_ONLY','此开发接口只允许本机使用。',403);
 const origin=request.headers.get('origin');if(origin){let parsed:URL;try{parsed=new URL(origin);}catch{throw new RepositoryError('ORIGIN','请求来源无效。',403);}if(parsed.host!==host||!['http:','https:'].includes(parsed.protocol))throw new RepositoryError('ORIGIN','不接受来自其他网站的请求。',403);}
}
export async function createJob(url:string){
 parseRepositoryUrl(url);
 const root=await projectRoot(),settings=requireCloud(await readCloudSettings(root));
 if([...jobs.values()].some(j=>j.state==='collecting'||j.state==='analyzing'))throw new RepositoryError('BUSY','已有一个仓库正在分析，请等待完成后再试。',429);
 const id=randomUUID();const job:Job={id,state:'collecting',message:'正在读取 GitHub 公开资料',createdAt:new Date().toISOString()};jobs.set(id,job);
 let dir:string;try{dir=await folder(id);await fs.mkdir(dir,{recursive:true});await save(path.join(dir,'status.json'),job);}catch(error){jobs.delete(id);throw error;}
 // Local Node server only. Durable scheduling and restart recovery are reserved for M4.
 void (async()=>{
  try{
   const snapshot=verifySnapshot(await collectRepository(url,{limits:{maxFiles:12},onProgress:message=>{job.message=message;}}));
   await save(path.join(dir,'snapshot.json'),snapshot);job.state='analyzing';job.message='千问正在理解项目说明、依赖与源码';await save(path.join(dir,'status.json'),job);
   const analysis=verifyAnalysis(await analyzeCloudRepository(root,snapshot,fetch,settings),snapshot);await save(path.join(dir,'analysis.json'),analysis);await fs.writeFile(path.join(dir,'analysis.md'),markdownReport(snapshot,analysis));job.state='completed';job.message='分析完成，请核对引用与推断';
  }catch(error){job.state='failed';job.message=(error instanceof RepositoryError||error instanceof StudioError)?error.message:'分析失败，请查看本机日志后重试。';job.errorCode=(error instanceof RepositoryError||error instanceof StudioError)?error.code:'INTERNAL';if(error instanceof RepositoryError)job.retryAt=error.retryAt;}
  finally{job.finishedAt=new Date().toISOString();await save(path.join(dir,'status.json'),job).catch(()=>{});jobs.delete(id);}
 })();
 return {...job};
}
export async function getJob(id:string):Promise<{job:Job;analysis?:Analysis;sources?:Snapshot['documents'] extends (infer D)[]?Omit<D,'text'>[]:never;repository?:Snapshot['repository'];coverage?:Snapshot['coverage']}>{
 const dir=await folder(id);const active=jobs.get(id);if(active)return {job:{...active}};
 let job:Job;try{job=JSON.parse(await fs.readFile(path.join(dir,'status.json'),'utf8'));}catch{throw new RepositoryError('NOT_FOUND','任务不存在。',404);}
 if(job.state==='collecting'||job.state==='analyzing')return {job:{...job,state:'failed',message:'本机服务曾重启，分析未完成，请重新提交。',errorCode:'INTERRUPTED'}};
 if(job.state!=='completed')return {job};
 const snapshot=verifySnapshot(JSON.parse(await fs.readFile(path.join(dir,'snapshot.json'),'utf8')));
 const analysis=verifyAnalysis(JSON.parse(await fs.readFile(path.join(dir,'analysis.json'),'utf8')),snapshot);
 return {job,analysis,repository:snapshot.repository,coverage:snapshot.coverage,sources:snapshot.documents.map(({text,...document})=>document)};
}
export async function downloadReport(id:string){const result=await getJob(id);if(result.job.state!=='completed')throw new RepositoryError('NOT_READY','分析尚未完成。',409);return fs.readFile(path.join(await folder(id),'analysis.md'),'utf8');}

export async function readRepositoryData(id:string){const result=await getJob(id);if(!result.analysis)throw new RepositoryError('NOT_READY','请先完成仓库分析。',409);const snapshot=verifySnapshot(JSON.parse(await fs.readFile(path.join(await folder(id),'snapshot.json'),'utf8')));return {snapshot,analysis:result.analysis};}
