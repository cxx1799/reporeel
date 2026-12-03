import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID,createHash } from 'node:crypto';
import sharp from 'sharp';
import { sceneSchema,storyboardSchema,type Scene,type Storyboard } from '@reporeel/storyboard';
import { verifySnapshot,verifyAnalysis,type Snapshot,type Analysis } from '@reporeel/repository';
import { uuid,optionsSchema,outlineSchema,editSchema,StudioError,type Draft,type Head,type StudioAsset,type Options,type ProjectView,type RenderJob,type Evidence,type Edit,type Outline } from './schema';
import { generateCloudOutline } from './cloud';
import { generateOutline,generateStoryboard,codeExcerpt } from './generate';
export interface Executor{(projectId:string,job:RenderJob,hooks:{stage:(state:'preparing'|'rendering'|'verifying',message:string)=>Promise<void>;progress:(value:number,message:string)=>void}):Promise<{durationSeconds:number}>}
export interface CreativeEngine{
 outline:(snapshot:Snapshot,analysis:Analysis,options:Options)=>Promise<Outline>;
 storyboard:(snapshot:Snapshot,analysis:Analysis,options:Options,outline:Outline,paths:Record<string,string>,revision:number)=>Promise<Storyboard>;
 beforeRender:()=>Promise<unknown>;
}
const terminal=(state:RenderJob['state'])=>state==='completed'||state==='failed';
export class FileStudio {
 private locks=new Map<string,Promise<void>>();private active=new Map<string,RenderJob>();
 constructor(public root:string,private execute:Executor=async()=>{throw new Error('No renderer configured');},private creative?:CreativeEngine){}
 dir(id:string){if(!uuid.safeParse(id).success)throw new StudioError('INVALID_ID','项目或任务 ID 无效。');return path.join(this.root,'storage/studio/projects',id);}
 private async serial<T>(id:string,fn:()=>Promise<T>):Promise<T>{const previous=this.locks.get(id)??Promise.resolve();let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});const current=previous.then(()=>gate);this.locks.set(id,current);await previous;try{return await fn();}finally{release();if(this.locks.get(id)===current)this.locks.delete(id);}}
 private async json<T>(file:string):Promise<T>{try{return JSON.parse(await fs.readFile(file,'utf8'));}catch{throw new StudioError('NOT_FOUND','项目文件不存在或无法读取。',404);}}
 private async write(file:string,value:unknown){const tmp=file+'.'+randomUUID()+'.tmp';await fs.writeFile(tmp,JSON.stringify(value,null,2)+'\n');await fs.rename(tmp,file);}
 private async head(id:string){return this.json<Head>(path.join(this.dir(id),'head.json'));}
 private async draft(id:string,revision:number){return this.json<Draft>(path.join(this.dir(id),'revisions',`${revision}.json`));}
 private async data(id:string){const dir=this.dir(id);const snapshot=verifySnapshot(await this.json(path.join(dir,'snapshot.json')));const analysis=verifyAnalysis(await this.json(path.join(dir,'analysis.json')),snapshot);return {snapshot,analysis};}
 private async record(id:string,draft:Draft,head:Head){const dir=this.dir(id);await fs.writeFile(path.join(dir,'revisions',`${draft.revision}.json`),JSON.stringify(draft,null,2)+'\n',{flag:'wx'});if(draft.board)await fs.writeFile(path.join(dir,'boards',`${draft.revision}.json`),JSON.stringify(draft.board,null,2)+'\n',{flag:'wx'});await this.write(path.join(dir,'head.json'),head);}
 private current(head:Head,expected:number){if(head.revision!==expected)throw new StudioError('REVISION_CONFLICT','稿件已被其他窗口更新，请重新载入后再修改。',409);}
 async create(repositoryJobId:string,rawSnapshot:unknown,rawAnalysis:unknown,rawOptions:unknown):Promise<ProjectView>{
  uuid.parse(repositoryJobId);const options=optionsSchema.parse(rawOptions);const snapshot=verifySnapshot(rawSnapshot),analysis=verifyAnalysis(rawAnalysis,snapshot);const outline=this.creative?await this.creative.outline(snapshot,analysis,options):generateOutline(snapshot,analysis,options);const id=randomUUID();const dir=this.dir(id);await fs.mkdir(dir,{recursive:true});for(const name of ['revisions','boards','sources','assets','renders'])await fs.mkdir(path.join(/*turbopackIgnore: true*/dir,name));
  await this.write(path.join(dir,'snapshot.json'),snapshot);await this.write(path.join(dir,'analysis.json'),analysis);await this.write(path.join(dir,'assets.json'),[]);
  for(const doc of snapshot.documents)await fs.writeFile(path.join(dir,'sources',`${createHash('sha256').update(doc.id).digest('hex')}.txt`),doc.text);
  const now=new Date().toISOString();const draft:Draft={schemaVersion:1,id,repositoryJobId,revision:1,options,outline,board:null,createdAt:now,updatedAt:now,generationMode:this.creative?'qwen-plus':'evidence-template'};
  await this.record(id,draft,{revision:1,approvedRevision:null,renderIds:[]});return this.view(id);
 }
 async view(id:string):Promise<ProjectView>{const head=await this.head(id),draft=await this.draft(id,head.revision),{snapshot,analysis}=await this.data(id);const assets=await this.json<StudioAsset[]>(path.join(this.dir(id),'assets.json'));const evidence:Evidence[]=analysis.observations.map(o=>({id:o.id,text:o.text,kind:o.kind,citations:o.citations.map(c=>{const doc=snapshot.documents.find(d=>d.id===c.documentId)!;return {path:doc.path,url:doc.url,startLine:c.startLine,endLine:c.endLine,quote:c.quote};})}));return {draft,approved:head.approvedRevision===head.revision,assets:assets.map(a=>({...a,url:`/api/studio/${id}/assets/${a.id}`})),evidence,renders:await Promise.all(head.renderIds.slice(-8).reverse().map(renderId=>this.renderJob(id,renderId)))};}
 async save(id:string,input:unknown){const edit=editSchema.parse(input);await this.serial(id,async()=>{
  const head=await this.head(id);this.current(head,edit.expectedRevision);const old=await this.draft(id,head.revision);const next=structuredClone(old);next.revision++;next.updatedAt=new Date().toISOString();
  if(edit.action==='outline'){
   const outline=outlineSchema.parse(edit.outline);if(outline.points.length!==old.outline.points.length||outline.points.some((point,i)=>point.id!==old.outline.points[i].id||point.kind!==old.outline.points[i].kind||JSON.stringify(point.claimIds)!==JSON.stringify(old.outline.points[i].claimIds)))throw new StudioError('OUTLINE_BINDING','大纲结构和来源绑定不可篡改，请只修改标题与讲解内容。');
   next.outline=outline;next.board=null;
  }else{
   if(!old.board)throw new StudioError('NO_STORYBOARD','请先生成分镜。');const scenes=edit.scenes.map(s=>sceneSchema.parse(s));
   if(scenes.length!==old.board.scenes.length||new Set(scenes.map(s=>s.id)).size!==scenes.length||scenes.some(s=>!old.board!.scenes.some(o=>o.id===s.id)))throw new StudioError('SCENE_ID','只能调整已有镜头的顺序和内容。');
   const {snapshot,analysis}=await this.data(id);
   for(const scene of scenes){const before=old.board.scenes.find(s=>s.id===scene.id)!;
    if(JSON.stringify(scene.claimIds)!==JSON.stringify(before.claimIds))throw new StudioError('SOURCE_BINDING','不能移除或更换镜头的来源绑定。');
    if(scene.layout==='code'){const actual=codeExcerpt(snapshot,analysis,scene.claimIds);if(!actual||!scene.claimIds.includes(actual.claimId)||scene.filename!==actual.filename||JSON.stringify(scene.code)!==JSON.stringify(actual.code))throw new StudioError('CODE_BINDING','代码画面必须保留来源中的片段。');}
    scene.revision=JSON.stringify({...before,revision:0})===JSON.stringify({...scene,revision:0})?before.revision:before.revision+1;
   }
   const assets=await this.json<StudioAsset[]>(path.join(this.dir(id),'assets.json'));
   next.board=storyboardSchema.parse({...old.board,revision:next.revision,scenes,assets:assets.filter(a=>scenes.some(s=>s.layout==='screenshot'&&s.assetId===a.id)).map(({width,height,sha256,createdAt,...asset})=>asset)});
  }
  await this.record(id,next,{...head,revision:next.revision,approvedRevision:null});
 });return this.view(id);}
 async rewrite(id:string,expected:number){await this.serial(id,async()=>{const head=await this.head(id);this.current(head,expected);const old=await this.draft(id,head.revision);const {snapshot,analysis}=await this.data(id);const outline=this.creative?await this.creative.outline(snapshot,analysis,old.options):await generateCloudOutline(this.root,snapshot,analysis,old.options);const next:Draft={...old,revision:old.revision+1,outline,board:null,generationMode:'qwen-plus',updatedAt:new Date().toISOString()};await this.record(id,next,{...head,revision:next.revision,approvedRevision:null});});return this.view(id);}
 async generate(id:string,expected:number){await this.serial(id,async()=>{const head=await this.head(id);this.current(head,expected);const old=await this.draft(id,head.revision);const {snapshot,analysis}=await this.data(id);const revision=old.revision+1;const paths=Object.fromEntries(snapshot.documents.map(d=>[d.id,path.relative(this.root,path.join(this.dir(id),'sources',`${createHash('sha256').update(d.id).digest('hex')}.txt`))]));const next={...old,revision,updatedAt:new Date().toISOString(),board:this.creative?await this.creative.storyboard(snapshot,analysis,old.options,old.outline,paths,revision):generateStoryboard(snapshot,analysis,old.options,old.outline,paths,revision),storyboardMode:this.creative?'qwen-plus' as const:'template' as const};await this.record(id,next,{...head,revision,approvedRevision:null});});return this.view(id);}
 async approve(id:string,expected:number,confirmed:boolean){if(!confirmed)throw new StudioError('CONFIRM_REQUIRED','请先核对脚本、来源和素材。');await this.serial(id,async()=>{const head=await this.head(id);this.current(head,expected);const draft=await this.draft(id,head.revision);if(!draft.board)throw new StudioError('NO_STORYBOARD','请先生成分镜。');const chars=draft.board.scenes.flatMap(s=>s.narration).join('').length;if(chars>1200)throw new StudioError('CHARACTER_BUDGET','旁白超过 1200 字符，请精简后再生成。');await this.write(path.join(this.dir(id),'head.json'),{...head,approvedRevision:head.revision});});return this.view(id);}
 async upload(id:string,expected:number,buffer:Buffer,contentType:string,authorized:boolean){
  if(!authorized)throw new StudioError('ASSET_RIGHTS','请确认你有权使用这张图片。');if(buffer.length>5_000_000)throw new StudioError('ASSET_SIZE','图片不得超过 5 MB。',413);
  const png=buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),jpeg=buffer[0]===255&&buffer[1]===216&&buffer[2]===255;
  if(!((png&&contentType==='image/png')||(jpeg&&contentType==='image/jpeg')))throw new StudioError('ASSET_FORMAT','只接受真实的 PNG 或 JPEG 图片。',415);
  let normalized:Buffer,width:number,height:number;
  try{const image=sharp(buffer,{limitInputPixels:16_000_000});const info=await image.metadata();if(!info.width||!info.height||info.pages&&info.pages>1)throw new Error('dimensions');const result=await image.rotate().resize({width:1920,height:1080,fit:'inside',withoutEnlargement:true}).png().toBuffer({resolveWithObject:true});normalized=result.data;width=result.info.width;height=result.info.height;}catch{throw new StudioError('ASSET_DECODE','图片无法解码，或尺寸过大；不接受动画图片。');}
  const assetId='asset_'+randomUUID().replaceAll('-','');await this.serial(id,async()=>{const head=await this.head(id);this.current(head,expected);const file=path.join(this.dir(id),'assets',assetId+'.png');const assets=await this.json<StudioAsset[]>(path.join(this.dir(id),'assets.json'));if(assets.length>=12)throw new StudioError('ASSET_LIMIT','每个项目最多保存 12 张图片。');await fs.writeFile(file,normalized,{flag:'wx'});assets.push({id:assetId,path:path.relative(this.root,file),description:'用户提供的图片，未验证对应项目功能。',license:'User confirmed permission to use the uploaded image.',width,height,sha256:createHash('sha256').update(normalized).digest('hex'),createdAt:new Date().toISOString()});await this.write(path.join(this.dir(id),'assets.json'),assets);});return this.view(id);
 }
 async assetFile(id:string,assetId:string){const assets=await this.json<StudioAsset[]>(path.join(this.dir(id),'assets.json'));const asset=assets.find(a=>a.id===assetId);if(!asset)throw new StudioError('NOT_FOUND','图片不存在。',404);return path.join(this.dir(id),'assets',asset.id+'.png');}
 async render(id:string,expected:number){let job!:RenderJob;await this.serial('renderer',async()=>{if(this.active.size)throw new StudioError('RENDER_BUSY','本机正在生成一个视频，请等待完成。',429);await this.serial(id,async()=>{const head=await this.head(id);this.current(head,expected);if(head.approvedRevision!==expected)throw new StudioError('NOT_APPROVED','请先确认当前版本的脚本。',409);await this.creative?.beforeRender();job={id:randomUUID(),projectId:id,revision:expected,state:'queued',message:'准备生成已确认的脚本版本',progress:0,createdAt:new Date().toISOString()};this.active.set(job.id,job);try{await fs.mkdir(path.join(this.dir(id),'renders',job.id));await this.persistJob(job);await this.write(path.join(this.dir(id),'head.json'),{...head,renderIds:[...head.renderIds,job.id]});}catch(error){this.active.delete(job.id);throw error;}});});
  void this.run(job);return {...job,isStale:false};
 }
 private async persistJob(job:RenderJob){await this.write(path.join(this.dir(job.projectId),'renders',job.id,'status.json'),job);}
 private async run(job:RenderJob){try{const result=await this.execute(job.projectId,job,{stage:async(state,message)=>{job.state=state;job.message=message;await this.persistJob(job);},progress:(value,message)=>{job.progress=Math.max(job.progress,Math.min(99,value));job.message=message;}});job.state='completed';job.progress=100;job.durationSeconds=result.durationSeconds;job.message='视频已完成，输出绑定到生成时的脚本版本';}catch(error){job.state='failed';job.errorCode=error instanceof StudioError?error.code:'RENDER_FAILED';job.message=error instanceof StudioError?error.message:'视频生成失败，可检查本机日志后重新生成；稿件和已有视频未被覆盖。';}finally{job.finishedAt=new Date().toISOString();await this.persistJob(job).catch(()=>{});this.active.delete(job.id);}}
 async renderJob(id:string,renderId:string):Promise<RenderJob>{uuid.parse(renderId);const active=this.active.get(renderId);let job:RenderJob=active?{...active}:await this.json(path.join(this.dir(id),'renders',renderId,'status.json'));if(job.projectId!==id)throw new StudioError('NOT_FOUND','该视频不属于当前项目。',404);if(!active&&!terminal(job.state))job={...job,state:'failed',errorCode:'INTERRUPTED',message:'本机服务重启，生成任务已中断，请重新生成。'};const head=await this.head(id);return {...job,isStale:job.revision!==head.revision};}
 async artifact(id:string,renderId:string,kind:string){const job=await this.renderJob(id,renderId);if(job.state!=='completed')throw new StudioError('NOT_READY','视频尚未完成。',409);const allowed:Record<string,string>={video:'video.mp4',subtitles:'captions.srt',sources:'sources.json',manifest:'manifest.json',report:'render-report.json',script:'storyboard.json'};const filename=allowed[kind];if(!filename)throw new StudioError('INVALID_ARTIFACT','不支持的下载类型。');return {file:path.join(this.dir(id),'renders',renderId,'media',filename),job,filename};}
}
