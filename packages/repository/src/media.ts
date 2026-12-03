import path from 'node:path';
import { createHash } from 'node:crypto';
import { GithubClient,repositoryTree } from './github';
import type { Snapshot,SourceDocument } from './schema';
export interface MediaCandidate {id:string;path:string;kind:'image'|'animation'|'video';url:string;bytes:number;description:string;referencedBy?:{path:string;line:number}}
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
 const refs=new Map<string,{description:string;path:string;line:number}>();
 for(const doc of documents.filter(d=>d.category==='readme'||d.category==='docs')){
  const referenceDefinitions=new Map<string,string>();for(const match of doc.text.matchAll(/^\s*\[([^\]]+)\]:\s*<?([^\s>]+)>?/gm))referenceDefinitions.set(match[1].toLowerCase(),match[2]);
  for(const [i,line] of doc.text.split('\n').entries()){
   const values:{url:string;label:string}[]=[];
   for(const m of line.matchAll(/!\[([^\]]*)\]\(\s*<?([^\s)>]+)>?[^)]*\)/g))values.push({url:m[2],label:m[1]});
   for(const m of line.matchAll(/!\[([^\]]*)\]\[([^\]]*)\]/g)){const url=referenceDefinitions.get((m[2]||m[1]).toLowerCase());if(url)values.push({url,label:m[1]});}
   for(const m of line.matchAll(/<(?:img|video|source)\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi))values.push({url:m[1],label:(m[0].match(/\balt=["']([^"']*)/i)?.[1]??'')});
   for(const m of line.matchAll(/\[([^\]]+)\]\(\s*<?([^\s)>]+\.(?:mp4|webm|gif)(?:\?[^\s)>]*)?)>?[^)]*\)/gi))values.push({url:m[2],label:m[1]});
   for(const value of values){const resolved=localReference(value.url,doc.path,repo);if(resolved&&eligible.has(resolved)&&!refs.has(resolved))refs.set(resolved,{description:value.label.slice(0,240)||`仓库文档引用：${resolved}`,path:doc.path,line:i+1});}
  }
 }
 const selected=[...eligible.values()].filter(e=>refs.has(e.path)||/(^|\/)(assets?|media|screenshots?|images?|demos?|docs?|examples?|\.github)(\/|$)/i.test(e.path));
 selected.sort((a,b)=>Number(refs.has(b.path))-Number(refs.has(a.path))||Number(/\.(gif|mp4|webm)$/i.test(b.path))-Number(/\.(gif|mp4|webm)$/i.test(a.path))||a.path.localeCompare(b.path));
 return selected.slice(0,12).map(e=>{const ref=refs.get(e.path);return {id:'repo_'+createHash('sha256').update(`${repo.commitSha}:${e.path}`).digest('hex').slice(0,20),path:e.path,kind:/\.gif$/i.test(e.path)?'animation':/\.(mp4|webm)$/i.test(e.path)?'video':'image',url:`${repo.url}/blob/${repo.commitSha}/${e.path.split('/').map(encodeURIComponent).join('/')}`,bytes:e.size??0,description:ref?.description??`仓库素材：${e.path}`,...(ref?{referencedBy:{path:ref.path,line:ref.line}}:{})};});
}
// Older snapshots can discover media against their original SHA, never the current branch.
export async function repositoryMediaCandidates(snapshot:Snapshot,client=new GithubClient()){
 if(snapshot.mediaCandidates)return snapshot.mediaCandidates;
 const inventory=await repositoryTree(client,`/repos/${snapshot.repository.owner}/${snapshot.repository.name}`,snapshot.repository.commitSha,Date.now()+60000);
 return discoverMedia(inventory.tree,snapshot.documents,snapshot.repository);
}

export function discoverBranding(tree:{path:string;type:string;mode:string;size?:number}[],repositoryName=''){
 const safe=tree.filter(e=>e.type==='blob'&&e.mode!=='120000'&&(e.size??0)<=200000&&!/(^|\/)(node_modules|vendor|dist|build|tests?|fixtures?)(\/|$)/i.test(e.path)&&!e.path.includes('\\')&&!e.path.split('/').some(p=>!p||p==='..'||p==='.'));
 const styles=safe.filter(e=>/(^|\/)(theme|colors?|brand|globals?|index|app)(?:[-.][^/]*)?\.(css|scss|sass)$|tailwind\.config\.[cm]?[jt]s$/i.test(e.path)).sort((a,b)=>a.path.split('/').length-b.path.split('/').length||a.path.localeCompare(b.path));
 const repoKey=repositoryName.toLowerCase().replace(/[^a-z0-9]/g,'');const belongs=(p:string)=>repoKey&&p.split('/').at(-1)!.toLowerCase().replace(/[^a-z0-9]/g,'').includes(repoKey)?0:1;
 const logos=safe.filter(e=>/(^|[\/_.-])(logo|brand)([_.-]|$)/i.test(e.path)&&/\.(svg|png|webp|jpe?g)$/i.test(e.path)).sort((a,b)=>belongs(a.path)-belongs(b.path)||Number(/white|black|mono|dark|light/i.test(a.path))-Number(/white|black|mono|dark|light/i.test(b.path))||a.path.length-b.path.length||a.path.localeCompare(b.path));
 return [...styles.slice(0,2).map(e=>({path:e.path,kind:'style' as const})),...logos.slice(0,2).map(e=>({path:e.path,kind:'logo' as const}))];
}
