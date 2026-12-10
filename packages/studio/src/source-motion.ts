import type {Snapshot} from '@reporeel/repository';
import {storyboardSchema,type Storyboard,type Scene,type SourcePage} from '@reporeel/storyboard';
import {StudioError} from './schema';
// Source text is assembled from the verified snapshot, never supplied by a model.
export function sourcePage(board:Storyboard,snapshot:Snapshot,claimId:string,hint:string,choice?:{sourceId:string;line:number}):SourcePage{
 const aliases:Record<string,string[]>={'任务':['task','plan'],'测试':['test'],'证据':['evidence'],'复杂':['complex','simplicity'],'代码':['code'],'需求':['design','brainstorming'],'最后':['test-driven','refactor']};
 const expanded=hint+' '+Object.entries(aliases).filter(([word])=>hint.includes(word)).flatMap(([,terms])=>terms).join(' ');
 const claim=board.claims.find(c=>c.id===claimId);const tokens=[...new Set(expanded.toLowerCase().match(/[a-z][a-z0-9_-]{2,}/g)??[])].filter(t=>!['the','and','with','for','that','this','superpowers'].includes(t));
 const candidates=(claim?.sourceIds??[]).flatMap(id=>{const source=board.sources.find(s=>s.id===id),doc=snapshot.documents.find(d=>d.url===source?.url);if(!source||!doc)return [];return doc.text.split('\n').slice(source.startLine-1,source.endLine).map((text,i)=>({source,doc,line:source.startLine+i,score:tokens.reduce((n,t)=>n+(text.toLowerCase().includes(t)?3:0),0)+(text.trim().length>35?1:0)-(/^\s*[-*] \[/.test(text)?2:0)}));});
 const selected=choice?candidates.find(c=>c.source.id===choice.sourceId&&c.line===choice.line):candidates.sort((a,b)=>b.score-a.score)[0];
 if(!selected)throw new StudioError('SOURCE_PAGE','文档画面缺少对应结论的原文行。');
 const {source,doc,line}=selected,all=doc.text.split('\n'),startLine=Math.max(1,line-8);
 return {sourceId:source.id,documentId:doc.id,path:doc.path,url:doc.url,format:/\.(md|mdx|rst)$/i.test(doc.path)?'markdown':doc.category==='source'||doc.category==='config'?'code':'text',startLine,focusLine:line,lines:all.slice(startLine-1,Math.min(all.length,startLine+20))};
}
export function enrichSourceBoard(board:Storyboard,snapshot:Snapshot):Storyboard{
 const scenes=board.scenes.map((scene):Scene=>{
  if(scene.layout!=='explainer'||scene.insert)return scene;
  const mode=scene.mode==='flow'||scene.mode==='pipeline'?'pipeline' as const:'document' as const;
  const pages=scene.pages??scene.beats.map(b=>sourcePage(board,snapshot,b.claimId,b.anchor));
  return {...scene,mode,pages};
 });const next=storyboardSchema.parse({...board,scenes});assertSourcePages(snapshot,next);return next;
}
export function assertSourcePages(snapshot:Snapshot,board:Storyboard){
 for(const scene of board.scenes){if(scene.layout!=='explainer')continue;for(const page of scene.pages??[]){const doc=snapshot.documents.find(d=>d.id===page.documentId);if(!doc||doc.path!==page.path||doc.url!==page.url||page.format!=(/\.(md|mdx|rst)$/i.test(doc.path)?'markdown':doc.category==='source'||doc.category==='config'?'code':'text')||JSON.stringify(doc.text.split('\n').slice(page.startLine-1,page.startLine-1+page.lines.length))!==JSON.stringify(page.lines)||page.startLine+page.lines.length-1>doc.lineCount)throw new StudioError('SOURCE_PAGE_BINDING','文档画面原文、路径或行号与固定提交不一致。');}}
}
