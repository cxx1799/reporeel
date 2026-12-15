import type {Analysis,Snapshot} from '@reporeel/repository';
import {outlineSchema,type Options,type Outline} from './schema';
import {completeNarrationSentences} from './compact';
// A visibly labelled, evidence-bound draft; never salvage facts from malformed model output.
export function evidenceOutline(snapshot:Snapshot,analysis:Analysis,options:Options):Outline{
 if(!analysis.observations.length)throw Error('No verified evidence');
 const count=options.targetDurationSeconds<=30?3:options.targetDurationSeconds<=60?4:6,limit=Math.floor(options.targetDurationSeconds*5/count)-1;
 const labels:Record<string,string>={purpose:'项目用途',usage:'使用说明',api:'源码片段',dependency:'依赖声明',structure:'资料结构',limitation:'使用边界'};
 const neutral:Record<string,string>={purpose:'先看仓库自己的用途说明。具体能力请结合画面中的固定版本原文核对。',usage:'接着查看文档中的使用说明。请按原文核对前提条件，再决定如何使用。',api:'这里查看资料中的源码片段。片段不代表完整接口，也没有在此执行。',dependency:'这里定位文档中的依赖声明。实际安装与环境兼容性仍需另行验证。',structure:'顺着原文了解资料结构。保留文件和行号，方便继续阅读与核对。',limitation:'资料来自有限采样。项目实际运行效果和适用条件仍需继续核对。'};
 const selected=[...analysis.observations].sort((a,b)=>['purpose','usage','api','structure','dependency','limitation'].indexOf(a.category)-['purpose','usage','api','structure','dependency','limitation'].indexOf(b.category));
 const points=Array.from({length:count},(_,i)=>{if(i===count-1)return {id:`point_${String(i+1).padStart(2,'0')}`,kind:'limits' as const,title:'使用前核对',summary:'资料来自有限采样。尚未运行项目，兼容性和实际效果需要另行验证。',claimIds:[],screenText:'采样资料 · 未运行项目',bullets:[]};const obs=selected[i%selected.length],sentence=completeNarrationSentences(obs.text)[0],summary=sentence&&sentence.length<=limit?sentence:neutral[obs.category];return {id:`point_${String(i+1).padStart(2,'0')}`,kind:obs.category==='api'?'code' as const:obs.category==='usage'?'usage' as const:obs.category==='dependency'?'dependency' as const:'purpose' as const,title:labels[obs.category],summary,claimIds:[obs.id],screenText:labels[obs.category],bullets:[]};});
 return outlineSchema.parse({title:'仓库资料备用稿',fallbackReason:'模型大纲未通过格式或来源校验，已弃用该输出，采用程序组装的资料备用稿；请核对并编辑后再确认。',points});
}
