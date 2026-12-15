import path from 'node:path';
import { createHash } from 'node:crypto';
import { GithubClient,repositoryTree } from './github';
import type { Snapshot,SourceDocument } from './schema';
export type MediaRole='project'|'third-party'|'unknown';
export interface MediaCandidate {mediaRole?:MediaRole;roleReason?:string;referenceContext?:string;id:string;path:string;kind:'image'|'animation'|'video';url:string;bytes:number;description:string;referencedBy?:{path:string;line:number}}
const media=/\.(png|jpe?g|webp|gif|mp4|webm)$/i;
const excluded=/(^|\/)(node_modules|vendor|dist|build|coverage|\.git|fixtures?|tests?)(\/|$)|(?:^|[\/_.-])(logo|icon|badge|avatar|favicon)(?:[\/_.-]|$)/i;
function localReference(value:string,doc:string,repo:Snapshot['repository']):string|undefined{
 try{
  value=value.replace(/&amp;/g,'&');let result:string;
  if(/^https?:\/\//i.test(value)){
   const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.port)return;
   const parts=url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
   if(parts[0]?.toLowerCase()!==repo.owner.toLowerCase()||parts[1]?.toLowerCase()!==repo.name.toLowerCase())return;
   if(url.hostname==='github.com'&&['blob','raw'].includes(parts[2]))result=parts.slice(4).join('/');
   else if(url.hostname==='raw.githubusercontent.com')result=parts.slice(3).join('/');else return;
  }else{if(value.startsWith('//')||value.startsWith('#')||/^[a-z][\w+.-]*:/i.test(value))return;result=path.posix.normalize(value.startsWith('/')?decodeURIComponent(value.slice(1)):path.posix.join(path.posix.dirname(doc),decodeURIComponent(value.split(/[?#]/)[0])));}
  if(result.startsWith('../')||result.includes('\\')||result.startsWith('/')||result.split('/').some(p=>!p||p==='..'||p==='.'))return;
  return result;
 }catch{return;}
}
export function discoverMedia(tree:{path:string;type:string;mode:string;size?:number}[],documents:SourceDocument[],repo:Snapshot['repository']):MediaCandidate[]{
 const eligible=new Map(tree.filter(e=>e.type==='blob'&&e.mode!=='120000'&&media.test(e.path)&&!excluded.test(e.path)&&!e.path.includes('\\')&&!e.path.split('/').some(p=>!p||p==='.'||p==='..')&&(e.size??0)<=10_000_000).map(e=>[e.path,e]));
 const refs=new Map<string,{description:string;path:string;line:number;context:string;heading:string}>();
 for(const doc of documents.filter(d=>d.category==='readme'||d.category==='docs')){
  const referenceDefinitions=new Map<string,string>();for(const match of doc.text.matchAll(/^\s*\[([^\]]+)\]:\s*<?([^\s>]+)>?/gm))referenceDefinitions.set(match[1].toLowerCase(),match[2]);
  const lines=doc.text.split('\n');const headings=new Map<number,string>();
  for(const [i,line] of lines.entries()){
   const heading=line.match(/^(#{1,6})\s+(.+)/);if(heading){for(const level of [...headings.keys()])if(level>=heading[1].length)headings.delete(level);headings.set(heading[1].length,heading[2]);}
   const values:{url:string;label:string}[]=[];
   for(const m of line.matchAll(/!\[([^\]]*)\]\(\s*<?([^\s)>]+)>?[^)]*\)/g))values.push({url:m[2],label:m[1]});
   for(const m of line.matchAll(/!\[([^\]]*)\]\[([^\]]*)\]/g)){const url=referenceDefinitions.get((m[2]||m[1]).toLowerCase());if(url)values.push({url,label:m[1]});}
   for(const m of line.matchAll(/<(?:img|video|source)\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi))values.push({url:m[1],label:(m[0].match(/\balt=["']([^"']*)/i)?.[1]??'')});
   for(const m of line.matchAll(/\[([^\]]+)\]\(\s*<?([^\s)>]+\.(?:mp4|webm|gif)(?:\?[^\s)>]*)?)>?[^)]*\)/gi))values.push({url:m[2],label:m[1]});
   for(const value of values){const resolved=localReference(value.url,doc.path,repo);if(!resolved||!eligible.has(resolved))continue;const next={description:value.label.slice(0,240)||`仓库文档引用：${resolved}`,path:doc.path,line:i+1,heading:[...headings.values()].join(' / ').slice(0,300),context:lines.slice(Math.max(0,i-2),i+3).join(' ').slice(0,700)};const old=refs.get(resolved);const role=classifyMediaRole(resolved,next,repo).mediaRole;if(!old||role==='third-party'||classifyMediaRole(resolved,old,repo).mediaRole==='unknown'&&role==='project')refs.set(resolved,next);}

  }
 }
 const selected=[...eligible.values()].filter(e=>refs.has(e.path)||/(^|\/)(assets?|media|screenshots?|images?|demos?|docs?|examples?|\.github)(\/|$)/i.test(e.path));
 const roleFor=(file:string)=>classifyMediaRole(file,refs.get(file),repo);
 selected.sort((a,b)=>Number(roleFor(b.path).mediaRole==='project')-Number(roleFor(a.path).mediaRole==='project')||Number(refs.has(b.path))-Number(refs.has(a.path))||Number(/\.(gif|mp4|webm)$/i.test(b.path))-Number(/\.(gif|mp4|webm)$/i.test(a.path))||a.path.localeCompare(b.path));
 return selected.slice(0,12).map(e=>{const ref=refs.get(e.path);return {...roleFor(e.path),id:'repo_'+createHash('sha256').update(`${repo.commitSha}:${e.path}`).digest('hex').slice(0,20),path:e.path,kind:/\.gif$/i.test(e.path)?'animation':/\.(mp4|webm)$/i.test(e.path)?'video':'image',url:`${repo.url}/blob/${repo.commitSha}/${e.path.split('/').map(encodeURIComponent).join('/')}`,bytes:e.size??0,description:ref?.description??`仓库素材：${e.path}`,...(ref?{referencedBy:{path:ref.path,line:ref.line},referenceContext:(ref.heading+' · '+ref.context).slice(0,700)}:{})};});
}
const genericWords=new Set('screen screenshot screenshots web ui webui demo preview render walkthrough overview pipeline storyboard example examples usage output result interface dashboard showcase studio main app desktop mobile page home shot full fullscreen new dark light en zh cn png jpg jpeg webp gif mp4 webm'.split(' '));
function classifyMediaRole(file:string,ref:{description:string;heading:string;context:string}|undefined,repo:Snapshot['repository']):{mediaRole:MediaRole;roleReason:string}{
 if(!ref)return {mediaRole:'unknown',roleReason:'仅在目录中发现，没有文档引用证明对应项目界面。'};
 if(/(?:^|\/)(integrations?|partners?|sponsors?|ecosystem|third[-_]?party)(?:\/|$)/i.test(file)||/third.party|integrations?|partners?|sponsors?|ecosystem|第三方|生态|合作|赞助|集成|相关项目|社区项目/i.test(ref.heading+' '+ref.description))return {mediaRole:'third-party',roleReason:'文档章节或路径标记为第三方、集成或合作资料。'};
 const own=repo.name.toLowerCase().replace(/[^a-z0-9]/g,'');const base=file.split('/').at(-1)!.replace(/\.[^.]+$/,'');const compact=(t:string)=>t.toLowerCase().replace(/[^a-z0-9]/g,'');
 if(own.length>=3&&compact(base).includes(own))return {mediaRole:'project',roleReason:'文档明确引用，素材名称或说明指向当前项目。'};
 const words=base.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w&&!/^\d+$/.test(w));const named=words.filter(w=>!genericWords.has(w));
 if(named.length&&compact(ref.heading).includes(named.join('')))return {mediaRole:'third-party',roleReason:'图片名称与文档中的其他产品章节对应。'};
 if(!named.length&&ref.description&&!ref.description.startsWith('仓库文档引用：'))return {mediaRole:'project',roleReason:'文档直接引用通用界面/演示文件，章节未标记第三方。'};
 return {mediaRole:'unknown',roleReason:'缺少明确的当前项目界面归属说明，不参与自动匹配。'};
}
export function assessMedia(snapshot:Snapshot,file:string){
 const found=discoverMedia([{path:file,type:'blob',mode:'100644',size:0}],snapshot.documents,snapshot.repository)[0];
 return found??{mediaRole:'unknown' as const,roleReason:'素材路径不符合仓库界面采集规则。',description:'未确认归属的仓库素材'};
}
// Older snapshots can discover media against their original SHA, never the current branch.
export async function repositoryMediaCandidates(snapshot:Snapshot,client=new GithubClient()){
 if(snapshot.mediaCandidates)return discoverMedia(snapshot.mediaCandidates.map(c=>({path:c.path,type:'blob',mode:'100644',size:c.bytes})),snapshot.documents,snapshot.repository);
 const inventory=await repositoryTree(client,`/repos/${snapshot.repository.owner}/${snapshot.repository.name}`,snapshot.repository.commitSha,Date.now()+60000);
 return discoverMedia(inventory.tree,snapshot.documents,snapshot.repository);
}

// A partner's named logo is not evidence of this repository's own brand.
export function isProjectLogoPath(file:string,repositoryName=''){
 if(/(^|\/)(partners?|sponsors?|integrations?|third[-_]party|vendor)(\/|$)/i.test(file))return false;
 const stem=(file.split('/').at(-1)??'').replace(/\.[^.]+$/,'').toLowerCase(),key=repositoryName.toLowerCase().replace(/[^a-z0-9]/g,'');
 if(key&&(key.length>=4?stem.replace(/[^a-z0-9]/g,'').includes(key):stem.split(/[^a-z0-9]+/).includes(key)))return true;
 return /^(?:logo|brand)(?:[-_.](?:dark|light|white|black|mono|color|horizontal|vertical|full|small|large|icon|mark|[0-9]+))*$/.test(stem);
}

export function discoverBranding(tree:{path:string;type:string;mode:string;size?:number}[],repositoryName=''){
 const safe=tree.filter(e=>e.type==='blob'&&e.mode!=='120000'&&(e.size??0)<=200000&&!/(^|\/)(node_modules|vendor|dist|build|tests?|fixtures?)(\/|$)/i.test(e.path)&&!e.path.includes('\\')&&!e.path.split('/').some(p=>!p||p==='..'||p==='.'));
 const styles=safe.filter(e=>/(^|\/)(theme|colors?|brand|globals?|index|app)(?:[-.][^/]*)?\.(css|scss|sass)$|tailwind\.config\.[cm]?[jt]s$/i.test(e.path)).sort((a,b)=>a.path.split('/').length-b.path.split('/').length||a.path.localeCompare(b.path));
 const repoKey=repositoryName.toLowerCase().replace(/[^a-z0-9]/g,'');const belongs=(p:string)=>repoKey&&p.split('/').at(-1)!.toLowerCase().replace(/[^a-z0-9]/g,'').includes(repoKey)?0:1;
 const logos=safe.filter(e=>isProjectLogoPath(e.path,repositoryName)&&/(^|[\/_.-])(logo|brand)([_.-]|$)/i.test(e.path)&&/\.(svg|png|webp|jpe?g)$/i.test(e.path)).sort((a,b)=>belongs(a.path)-belongs(b.path)||Number(/white|black|mono|dark|light/i.test(a.path))-Number(/white|black|mono|dark|light/i.test(b.path))||a.path.length-b.path.length||a.path.localeCompare(b.path));
 return [...styles.slice(0,2).map(e=>({path:e.path,kind:'style' as const})),...logos.slice(0,2).map(e=>({path:e.path,kind:'logo' as const}))];
}
