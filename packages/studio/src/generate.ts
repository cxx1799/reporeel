import { storyboardSchema,type Storyboard,type Scene } from '@reporeel/storyboard';
import type { Snapshot,Analysis,Observation } from '@reporeel/repository';
import { outlineSchema,type Outline,type Options,StudioError } from './schema';
export const audienceLabel={beginner:'初学者',developer:'工程师',stakeholder:'项目介绍听众'};
export function clip(value:string,max:number){return value.length<=max?value:value.slice(0,max-1)+'…';}
export function captions(text:string):string[]{
 const chunks:string[]=[];let rest=text.trim();
 while(rest){if(rest.length<=30){chunks.push(rest);break;}let end=30;for(let i=29;i>=12;i--)if(/[，。！？；,.!?;\s]/.test(rest[i])){end=i+1;break;}chunks.push(rest.slice(0,end).trim());rest=rest.slice(end).trim();}
 return chunks.filter(Boolean);
}
function purposeText(observation:Observation|undefined){
 const text=observation?.citations.map(c=>c.quote).join(' ').replace(/\s+/g,' ')??'';
 if(/command.line.interfaces?/i.test(text))return '项目说明聚焦于命令行界面的构建。画面保留原文，便于核对用途。';
 if(/HTTP library/i.test(text))return '项目说明将它描述为一个 HTTP 库。具体能力仍应结合文档和接口核对。';
 if(/formatting in the terminal/i.test(text))return '项目说明聚焦于终端文本与格式化显示。原文会随画面一起保留。';
 return text?`项目说明中的用途摘录：${clip(text,100)}`:'资料不足以确认完整用途，需要补充说明。';
}
export function generateOutline(snapshot:Snapshot,analysis:Analysis,options:Options):Outline{
 const obs=(category:string)=>analysis.observations.find(o=>o.category===category);
 const ref=(category:string)=>{const found=obs(category);return found?[found.id]:[];};
 const name=clip(snapshot.repository.name,35);
 const points:Outline['points']=[
  {id:'intro',kind:'intro',title:clip(`${name} 项目速览`,28),summary:`今天介绍开源项目 ${name}。内容基于固定版本的仓库资料，不代表实际运行演示。`,claimIds:ref('purpose')},
  {id:'purpose',kind:'purpose',title:'它解决什么问题',summary:purposeText(obs('purpose')),claimIds:ref('purpose')},
  {id:'usage',kind:'usage',title:'如何开始了解和使用',summary:obs('usage')?'文档提供了命令示例。这里仅展示原文，不执行安装；使用前要核对环境要求。':'本次资料没有提取到明确使用命令。开始使用前，需要查阅项目的完整文档。',claimIds:ref('usage')},
  {id:'code',kind:options.audience==='stakeholder'?'workflow':'code',title:options.audience==='beginner'?'从一个源码片段认识项目':'源码中的关键片段',summary:!obs('api')?'本次没有提取到可靠的源码依据。不展示未经确认的代码，还需要补充资料。':options.audience==='developer'?'接着查看一个能够定位的源码片段。片段来自固定提交，不代表全部接口或完整调用关系。':'源码片段可以帮助我们认识项目。这里展示结构线索，不把它当成已经运行成功的结果。',claimIds:ref('api')},
  {id:'workflow',kind:'workflow',title:'按照依据理解项目',summary:'可以按说明、配置和源码的顺序继续阅读。每个结论都应回到原文，区分事实与推断。',claimIds:ref('structure')},
  {id:'limits',kind:'limits',title:'使用前，还要确认什么',summary:'最后保留几个限制：没有运行测试，采样不覆盖全部模块。性能、兼容性与实际效果仍需验证。',claimIds:[]},
 ];
 if(options.targetDurationSeconds===30)points.splice(2,1),points.splice(3,1);
 if(options.targetDurationSeconds===90)points.splice(3,0,{id:'dependency',kind:'dependency',title:'先核对依赖与版本',summary:'项目配置中的版本和依赖声明是重要起点。它们不等于在当前电脑上已经安装或验证通过。',claimIds:ref('dependency')});
 return outlineSchema.parse({title:clip(`${name} · ${audienceLabel[options.audience]}介绍`,80),points});
}
export function codeExcerpt(snapshot:Snapshot,analysis:Analysis,claimIds:string[]){
 const codeDocument=(id:string)=>snapshot.documents.find(d=>d.id===id&&(d.category==='source'||d.category==='example'&&!/\.(md|rst|txt|json|toml|ya?ml)$/i.test(d.path)));
 const eligible=analysis.observations.filter(o=>o.category==='api'&&o.citations.some(c=>codeDocument(c.documentId)));
 const observation=eligible.find(o=>claimIds.includes(o.id))??eligible[0];
 const citation=observation?.citations.find(c=>codeDocument(c.documentId));const doc=citation?codeDocument(citation.documentId):undefined;
 if(!doc||!citation)return null;
 const truncate=(line:string)=>{let out='',width=0;for(const c of line.replace(/\t/g,'  ')){const n=c.charCodeAt(0)>255?2:1;if(width+n>100||out.length>=88)return out+'…';width+=n;out+=c;}return out;};
 return {filename:clip(doc.path,80),code:doc.text.split('\n').slice(citation.startLine-1,Math.min(citation.startLine+6,doc.lineCount)).map(truncate),highlightLines:[1],claimId:observation!.id};
}
export function generateStoryboard(snapshot:Snapshot,analysis:Analysis,options:Options,outline:Outline,sourcePaths:Record<string,string>,revision:number):Storyboard{
 const sources:Storyboard['sources']=[];const claims:Storyboard['claims']=analysis.observations.map((observation,i)=>({id:observation.id,text:observation.text,kind:observation.kind,sourceIds:observation.citations.map((citation,j)=>{
  const doc=snapshot.documents.find(d=>d.id===citation.documentId)!;const id=`e_${i}_${j}`;const local=sourcePaths[doc.id];if(!local)throw new StudioError('MISSING_SOURCE','缺少用于渲染的固定版本资料。');sources.push({id,path:local,startLine:citation.startLine,endLine:citation.endLine,url:doc.url});return id;
 })}));
 const scenes:Scene[]=outline.points.map(point=>{
  const common={id:point.id,revision:1,title:point.title,eyebrow:'FIXED COMMIT / REVIEWED SCRIPT',narration:captions(point.summary),claimIds:point.claimIds};
  if(point.kind==='code'){
   const code=codeExcerpt(snapshot,analysis,point.claimIds);if(code)return {...common,layout:'code',filename:code.filename,code:code.code,highlightLines:code.highlightLines,claimIds:[code.claimId]};
  }
  if(point.kind==='workflow')return {...common,layout:'diagram',nodes:[{id:'readme',label:'项目说明',detail:'确认用途与背景'},{id:'config',label:'配置与依赖',detail:'核对版本要求'},{id:'source',label:'源码片段',detail:'返回固定版本原文'}],note:'这是阅读顺序示意，不代表实际调用关系。'};
  let subtitle=point.kind==='purpose'?(analysis.observations.find(o=>o.category==='purpose')?.citations.map(c=>c.quote).join(' ').replace(/\s+/g,' ')??point.summary):point.kind==='usage'?(analysis.observations.find(o=>o.category==='usage')?.citations[0]?.quote??point.summary):point.summary;
  if(point.kind==='dependency')subtitle=analysis.observations.filter(o=>o.category==='dependency').map(o=>o.text).join('；')||point.summary;
  return {...common,layout:'title',subtitle:point.screenText??clip(subtitle,120),bullets:point.bullets??(point.kind==='limits'?['未运行代码','采样范围有限','需要实际验证']:point.kind==='intro'?['固定版本','来源可追溯','脚本可修改']:[])};
 });
 return storyboardSchema.parse({schemaVersion:1,revision,title:outline.title,language:'zh-CN',audience:audienceLabel[options.audience],targetDurationSeconds:options.targetDurationSeconds,project:{name:clip(snapshot.repository.name,80),version:snapshot.repository.commitSha.slice(0,12),kind:'repository',repositoryUrl:snapshot.repository.url,commitSha:snapshot.repository.commitSha},sources,claims,assets:[],scenes});
}
