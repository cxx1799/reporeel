import { createHash } from 'node:crypto';
import { RepositoryError,limitsSchema,type Limits,type Snapshot,type SourceDocument } from './schema';
export type FetchLike=(url:string,init?:RequestInit)=>Promise<Response>;
export function parseRepositoryUrl(input:string){
 let url:URL;try{url=new URL(input);}catch{throw new RepositoryError('INVALID_URL','请输入完整的 https://github.com/所有者/仓库 地址。');}
 if(url.protocol!=='https:'||url.hostname!=='github.com'||url.port||url.username||url.password||url.search||url.hash)throw new RepositoryError('INVALID_URL','仅支持不带账号、查询参数或片段的公开 GitHub 仓库链接。');
 const match=url.pathname.match(/^\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9_.-]{1,100})\/?$/);
 if(!match)throw new RepositoryError('INVALID_URL','请输入仓库首页链接；分支通过 ref 参数指定。');
 const owner=match[1],name=match[2].replace(/\.git$/,'');if(!name||name==='.'||name==='..')throw new RepositoryError('INVALID_URL','仓库名称无效。');
 return {owner,name,url:`https://github.com/${owner}/${name}`};
}
export function safeSubdir(input=''){
 const value=input.replace(/\/$/,'');
 if(value&&(value.startsWith('/')||value.includes('\\')||value.split('/').some(p=>!p||p==='.'||p==='..'||!/^[-\w.]+$/.test(p))))throw new RepositoryError('INVALID_SUBDIR','子目录只能使用相对目录名，不支持 .. 或绝对路径。');
 return value;
}
export async function limitedText(response:Response,maxBytes:number){
 if(Number(response.headers.get('content-length'))>maxBytes){await response.body?.cancel();throw new RepositoryError('TOO_LARGE','远程内容超过读取上限。');}
 const reader=response.body?.getReader();if(!reader)return '';
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.length;if(size>maxBytes)throw new RepositoryError('TOO_LARGE','远程内容超过读取上限。');chunks.push(next.value);}}
 catch(error){await reader.cancel();throw error;}finally{reader.releaseLock();}
 return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
}
export class GithubClient {
 constructor(private fetcher:FetchLike=fetch,private token=process.env.GITHUB_TOKEN){}
 async read(url:string,maxBytes:number,api=false){
  const parsed=new URL(url);
  if(parsed.protocol!=='https:'||parsed.port||!['api.github.com','raw.githubusercontent.com'].includes(parsed.hostname))throw new RepositoryError('UNSAFE_URL','远程地址不在 GitHub 读取白名单。');
  let response:Response;
  try{response=await this.fetcher(url,{redirect:'manual',signal:AbortSignal.timeout(20000),headers:{'User-Agent':'RepoReel-M2','Accept':api?'application/vnd.github+json':'text/plain',...(api?{'X-GitHub-Api-Version':'2022-11-28'}:{}),...(api&&parsed.hostname==='api.github.com'&&this.token?{Authorization:`Bearer ${this.token}`}:{})}});}
  catch{throw new RepositoryError('NETWORK_ERROR','GitHub 连接超时或不可达，请稍后重试。',502);}
  if(response.status>=300&&response.status<400)throw new RepositoryError('REDIRECT_REJECTED','仓库地址发生重定向，请使用最终的 GitHub 仓库链接。');
  if(response.status===429||(response.status===403&&response.headers.get('x-ratelimit-remaining')==='0')){
   const reset=Number(response.headers.get('x-ratelimit-reset'));const retryAt=Number.isFinite(reset)&&reset>0?new Date(reset*1000).toISOString():undefined;
   throw new RepositoryError('RATE_LIMITED','GitHub 请求额度已用完。可稍后重试，或在服务端配置 GITHUB_TOKEN。',429,retryAt);
  }
  if(response.status===404)throw new RepositoryError('NOT_FOUND','仓库、分支或文件不存在，或不可公开访问。',404);
  if(response.status===401||response.status===403)throw new RepositoryError('ACCESS_DENIED','GitHub 拒绝访问，请检查服务端凭据和仓库权限。',403);
  if(!response.ok)throw new RepositoryError('GITHUB_ERROR',`GitHub 返回 HTTP ${response.status}。`,502);
  try{return await limitedText(response,maxBytes);}catch(error){if(error instanceof RepositoryError)throw error;throw new RepositoryError('INVALID_TEXT','文件不是有效 UTF-8 文本，或读取中断。');}
 }
 async json(apiPath:string,maxBytes=1_000_000){try{return JSON.parse(await this.read(`https://api.github.com${apiPath}`,maxBytes,true));}catch(error){if(error instanceof RepositoryError)throw error;throw new RepositoryError('INVALID_RESPONSE','GitHub 返回了无效的数据。',502);}}
}
interface TreeEntry {path:string;type:string;mode:string;sha:string;size?:number}
const ignored=/(^|\/)(node_modules|vendor|dist|build|\.git|\.github|\.venv|venv|tests?|fixtures?|benchmarks?|__pycache__)(\/|$)/i;
const sensitive=/(^|\/)(\.env[^/]*|credentials[^/]*|secrets?[^/]*|id_rsa[^/]*|[^/]+\.(pem|key|p12))$/i;
export function classify(path:string):SourceDocument['category']|undefined{
 if(ignored.test(path)||sensitive.test(path)||path.includes('\\')||path.split('/').some(p=>p==='..'||p==='.'))return;
 const base=path.split('/').at(-1)!;
 if(/^readme\.(md|rst|txt)$/i.test(base)&&!/(^|\/)(examples?|samples?)\//i.test(path))return 'readme';
 if(/(^|\/)(examples?|samples?)\//i.test(path)&&/\.(py|md|rst|toml)$/i.test(path))return 'example';
 if(/^(pyproject\.toml|setup\.cfg|setup\.py|requirements(?:[-\w]*)\.txt)$/i.test(base))return 'config';
 if(/(^|\/)docs?\//i.test(path)&&/\.(md|rst|txt)$/i.test(path))return 'docs';
 if(/(^|\/)(examples?|samples?)\//i.test(path)&&/\.(py|md|rst)$/i.test(path))return 'example';
 if(/\.py$/i.test(path)&&!/(^|\/)docs?\//i.test(path))return 'source';
}
export function selectFiles(tree:TreeEntry[],limits:Limits,subdir=''){
 const omitted:{path:string;reason:string}[]=[];
 const groups:Record<string,TreeEntry[]>={readme:[],config:[],docs:[],example:[],source:[]};
 for(const item of tree){
  if(item.type!=='blob')continue;
  if(subdir&&!item.path.startsWith(subdir+'/'))continue;
  const category=classify(item.path);if(!category)continue;
  if(item.mode==='120000'){omitted.push({path:item.path,reason:'symlink'});continue;}
  if((item.size??0)>limits.maxFileBytes){omitted.push({path:item.path,reason:'file-size-limit'});continue;}
  groups[category].push(item);
 }
 const score=(entry:TreeEntry)=>{const base=entry.path.split('/').at(-1)!;const priority=/^(__init__|core|api|sessions|console|main|__main__|quickstart|usage|index)\./i.test(base)?-20:0;return entry.path.split('/').length*10+priority+(base.startsWith('_')&&!base.startsWith('__')?25:0);};
 for(const entries of Object.values(groups))entries.sort((a,b)=>score(a)-score(b)||a.path.localeCompare(b.path));
 const ordered:TreeEntry[]=[];
 // Interleave categories so a smaller maxFiles still includes core code and documents.
 const schedule=['readme','config','source','source','docs','example','source','docs','source','config','docs','example','source','readme','source'];
 for(const category of schedule){const item=groups[category].shift();if(item)ordered.push(item);}
 ordered.push(...Object.values(groups).flat());
 let bytes=0;const accepted:TreeEntry[]=[];
 for(const entry of ordered){if(accepted.length>=limits.maxFiles){omitted.push({path:entry.path,reason:'file-count-limit'});continue;}if(bytes+(entry.size??0)>limits.maxTotalBytes){omitted.push({path:entry.path,reason:'total-size-limit'});continue;}accepted.push(entry);bytes+=entry.size??0;}
 return {selected:accepted,omitted,eligibleFiles:ordered.length+omitted.filter(x=>x.reason==='file-size-limit'||x.reason==='symlink').length};
}
export async function collectRepository(input:string,options:{ref?:string;subdir?:string;limits?:Partial<Limits>;client?:GithubClient;onProgress?:(message:string)=>void}={}):Promise<Snapshot>{
 const deadline=Date.now()+120000;
 const locator=parseRepositoryUrl(input);const limits=limitsSchema.parse(options.limits??{});const subdir=safeSubdir(options.subdir);const client=options.client??new GithubClient();
 const repoPath=`/repos/${locator.owner}/${locator.name}`;
 options.onProgress?.('读取公开仓库信息');
 const metadata=await client.json(repoPath);
 if(metadata.private!==false)throw new RepositoryError('PRIVATE_REPOSITORY','M2 仅支持公开仓库，即使令牌有权限也不会采集私有仓库。');
 if(metadata.language!=='Python')throw new RepositoryError('UNSUPPORTED_LANGUAGE','M2 暂仅支持以 Python 为主要语言的仓库。');
 const requestedRef=options.ref??metadata.default_branch;
 if(typeof requestedRef!=='string'||!requestedRef||requestedRef.length>200||/[\u0000-\u001f]/.test(requestedRef))throw new RepositoryError('INVALID_REF','分支或提交版本无效。');
 const commit=await client.json(`${repoPath}/commits/${encodeURIComponent(requestedRef)}`);
 if(!/^[a-f0-9]{40}$/.test(commit.sha))throw new RepositoryError('INVALID_RESPONSE','GitHub 没有返回有效的固定提交。',502);
 const sha=commit.sha;
 options.onProgress?.(`固定提交 ${sha.slice(0,8)}，读取目录`);
 const treeResponse=await client.json(`${repoPath}/git/trees/${sha}?recursive=1`,4_000_000);
 if(treeResponse.truncated)throw new RepositoryError('TREE_TRUNCATED','目录过大，GitHub 返回了不完整目录。请改用较小仓库；本版不会把不完整目录视为完整分析。');
 if(!Array.isArray(treeResponse.tree)||treeResponse.tree.length>5000)throw new RepositoryError('TREE_LIMIT','目录超过 5000 项，超出当前中小型仓库范围。');
 const tree=treeResponse.tree as TreeEntry[];
 if(subdir&&!tree.some(e=>e.path.startsWith(subdir+'/')))throw new RepositoryError('INVALID_SUBDIR','选定子目录不存在。');
 const selection=selectFiles(tree,limits,subdir);if(!selection.selected.length)throw new RepositoryError('NO_DOCUMENTS','没有找到可读取的 Python、说明或配置文件。');
 const documents:SourceDocument[]=[];const omitted=[...selection.omitted];let totalBytes=0;
 // Sequential reads enforce the actual global byte budget and keep anonymous API/network use modest.
 for(const item of selection.selected){
  if(Date.now()>deadline)throw new RepositoryError('TIME_BUDGET','采集超过两分钟，请减少文件数量后重试。',504);
  const category=classify(item.path)!;
  const encoded=item.path.split('/').map(encodeURIComponent).join('/');
  options.onProgress?.(`读取 ${documents.length+1}/${selection.selected.length}：${item.path}`);
  try{
   const raw=await client.read(`https://raw.githubusercontent.com/${locator.owner}/${locator.name}/${sha}/${encoded}`,limits.maxFileBytes);
   if(raw.includes('\0')){omitted.push({path:item.path,reason:'binary'});continue;}
   const bytes=Buffer.byteLength(raw);if(totalBytes+bytes>limits.maxTotalBytes){omitted.push({path:item.path,reason:'actual-total-size-limit'});continue;}
   const text=raw.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
   const contentSha256=createHash('sha256').update(text).digest('hex');
   documents.push({id:'src_'+createHash('sha256').update(`${sha}:${item.path}`).digest('hex').slice(0,16),path:item.path,category,url:`${locator.url}/blob/${sha}/${encoded}`,blobSha:item.sha,contentSha256,bytes,text,lineCount:text.split('\n').length});totalBytes+=bytes;
  }catch(error){if(error instanceof RepositoryError&&['TOO_LARGE','INVALID_TEXT','NOT_FOUND'].includes(error.code)){omitted.push({path:item.path,reason:error.code});continue;}throw error;}
 }
 if(!documents.length)throw new RepositoryError('NO_DOCUMENTS','所选文件均不可读取。');
 const warnings=['本次只读选定资料，没有运行仓库、测试、安装命令或示例。','结构分析只覆盖已读取文件，不代表整个仓库。'];
 if(omitted.length)warnings.push(`共有 ${omitted.length} 个候选文件因数量、体积或读取限制未纳入。`);
 return {schemaVersion:1,collectedAt:new Date().toISOString(),repository:{...locator,commitSha:sha,requestedRef,defaultBranch:metadata.default_branch,language:metadata.language,description:metadata.description},limits,documents,coverage:{treeFiles:tree.filter(x=>x.type==='blob').length,eligibleFiles:selection.eligibleFiles,selectedFiles:selection.selected.length,collectedFiles:documents.length,totalBytes,omitted,warnings}};
}
