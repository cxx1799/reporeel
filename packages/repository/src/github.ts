import { discoverMedia,discoverBranding } from './media';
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
export async function limitedBytes(response:Response,maxBytes:number){
 if(Number(response.headers.get('content-length'))>maxBytes){await response.body?.cancel();throw new RepositoryError('TOO_LARGE','远程内容超过读取上限。');}
 const reader=response.body?.getReader();if(!reader)return Buffer.alloc(0);
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.length;if(size>maxBytes)throw new RepositoryError('TOO_LARGE','远程内容超过读取上限。');chunks.push(next.value);}}
 catch(error){await reader.cancel();throw error;}finally{reader.releaseLock();}
 return Buffer.concat(chunks);
}
export async function limitedText(response:Response,maxBytes:number){return new TextDecoder('utf-8',{fatal:true}).decode(await limitedBytes(response,maxBytes));}
export class GithubClient {
 constructor(private fetcher:FetchLike=fetch,private token=process.env.GITHUB_TOKEN){}
 async bytes(url:string,maxBytes:number,api=false){
  const parsed=new URL(url);
  if(parsed.protocol!=='https:'||parsed.port||parsed.username||parsed.password||parsed.hash||!['api.github.com','raw.githubusercontent.com'].includes(parsed.hostname))throw new RepositoryError('UNSAFE_URL','远程地址不在 GitHub 读取白名单。');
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
  return limitedBytes(response,maxBytes);
 }
 async read(url:string,maxBytes:number,api=false){try{return new TextDecoder('utf-8',{fatal:true}).decode(await this.bytes(url,maxBytes,api));}catch(error){if(error instanceof RepositoryError)throw error;throw new RepositoryError('INVALID_TEXT','文件不是有效 UTF-8 文本，或读取中断。');}
 }
 async json(apiPath:string,maxBytes=1_000_000){try{return JSON.parse(await this.read(`https://api.github.com${apiPath}`,maxBytes,true));}catch(error){if(error instanceof RepositoryError)throw error;throw new RepositoryError('INVALID_RESPONSE','GitHub 返回了无效的数据。',502);}}
}
interface TreeEntry {path:string;type:string;mode:string;sha:string;size?:number}
const ignored=/(^|\/)(node_modules|vendor|dist|build|target|out|coverage|\.idea|\.vscode|\.git|\.github|\.venv|venv|tests?|fixtures?|benchmarks?|__pycache__)(\/|$)/i;
const sensitive=/(^|\/)(\.env[^/]*|\.npmrc|\.pypirc|credentials[^/]*|secrets?[^/]*|id_(rsa|ed25519)[^/]*|[^/]+\.(pem|key|p12|pfx|keystore))$/i;
const binary=/\.(png|jpe?g|gif|webp|svg|ico|bmp|avif|tiff?|mp[34]|m4[av]|mov|avi|webm|wav|ogg|flac|pdf|docx?|xlsx?|pptx?|zip|gz|tgz|bz2|xz|7z|rar|tar|exe|dll|so|dylib|a|o|obj|class|jar|war|wasm|bin|dat|db|sqlite3?|woff2?|ttf|otf|eot|pyc|pyo|lock)$/i;
const generated=/(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|go\.sum|composer\.lock|Gemfile\.lock|pubspec\.lock)$|\.(min\.(js|css)|map|generated\.[^/]+)$/i;
const source=/\.(py|pyi|[cm]?[jt]sx?|vue|svelte|astro|go|rs|java|kt|kts|scala|sc|c|h|cc|cpp|cxx|hpp|hxx|cs|fs|fsx|vb|swift|m|mm|rb|php|phtml|dart|ex|exs|erl|hrl|hs|lhs|clj|cljs|cljc|edn|lua|pl|pm|r|rmd|jl|sh|bash|zsh|fish|ps1|psm1|sql|sol|zig|nim|v|d|f|f90|f95|pas|asm|s|elm|ml|mli|re|rei|purs|rkt|scm|lisp|lsp|el|tcl|groovy|tf|hcl|html?|css|scss|sass|less|graphql|gql|proto|w\w*|vhdl?|sv|svh)$/i;
const config=/^(pyproject\.toml|setup\.cfg|setup\.py|requirements(?:[-\w]*)\.txt|package\.json|tsconfig(?:\.[-\w]+)?\.json|go\.mod|Cargo\.toml|pom\.xml|build\.gradle(?:\.kts)?|settings\.gradle(?:\.kts)?|gradle\.properties|build\.sbt|composer\.json|Gemfile|Rakefile|pubspec\.yaml|mix\.exs|rebar\.config|Package\.swift|CMakeLists\.txt|Makefile|GNUmakefile|Dockerfile(?:\.[-\w]+)?|docker-compose\.ya?ml|compose\.ya?ml|deno\.jsonc?|Brewfile|DESCRIPTION|Project\.toml|build\.zig|flake\.nix|meson\.build)$/i;
export function classify(path:string):SourceDocument['category']|undefined{
 if(ignored.test(path)||sensitive.test(path)||binary.test(path)||generated.test(path)||path.includes('\\')||path.split('/').some(p=>p==='..'||p==='.'||!p))return;
 const base=path.split('/').at(-1)!;
 if(/^(test_[^/]+\.py|[^/]+_test\.(go|rs)|[^/]+\.(test|spec)\.[cm]?[jt]sx?)$/i.test(base))return;
 if(/^readme(?:[._-][^/]+)?$/i.test(base)&&!/(^|\/)(_?examples?|samples?)\//i.test(path))return 'readme';
 if(/(^|\/)(_?examples?|samples?)\//i.test(path))return 'example';
 if(config.test(base)||/\.(csproj|fsproj|vbproj|sln|gemspec|podspec|cabal|opam)$/i.test(base))return 'config';
 if(/\.(md|mdx|rst|txt|adoc|asciidoc)$/i.test(path)||/^(LICENSE|LICENCE|COPYING|CHANGELOG|CONTRIBUTING|AUTHORS|NOTICE)([._-]|$)/i.test(base))return 'docs';
 if(/(^|\/)docs?\//i.test(path))return;
 if(base.startsWith('.'))return;
 if(source.test(path))return 'source';
 // Unknown languages and extensionless programs remain readable: UTF-8 and NUL checks run after fetch.
 // Data/config formats are retained as documents, not parsed as executable source.
 if(/\.(json|jsonc|toml|ya?ml|xml|csv|ini|cfg|conf|ipynb)$/i.test(path))return 'docs';
 if(!base.startsWith('.'))return 'source';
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
 const score=(entry:TreeEntry)=>{const base=entry.path.split('/').at(-1)!;const priority=/^readme(?:\.(md|markdown|rst|txt))?$/i.test(base)?-5:/^(__init__|core|api|sessions|console|main|__main__|quickstart|usage|index)\./i.test(base)?-20:0;return entry.path.split('/').length*10+priority+(base.startsWith('_')&&!base.startsWith('__')?25:0);};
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
export async function repositoryTree(client:GithubClient,repoPath:string,sha:string,deadline:number){
 let recursive:{tree?:TreeEntry[];truncated?:boolean}|undefined;
 try{recursive=await client.json(`${repoPath}/git/trees/${sha}?recursive=1`,4_000_000);}catch(error){if(!(error instanceof RepositoryError)||error.code!=='TOO_LARGE')throw error;}
 if(recursive&&!Array.isArray(recursive.tree))throw new RepositoryError('INVALID_RESPONSE','GitHub 没有返回有效目录。',502);
 if(recursive&&!recursive.truncated&&recursive.tree!.length<=5000)return {tree:recursive.tree!,complete:true};
 // Large repositories are traversed from their root using a bounded, prioritized breadth-first sample.
 // No incomplete tree is presented as a complete inventory; every raw file still uses the fixed commit SHA.
 const tree:TreeEntry[]=[],queue:{sha:string;prefix:string}[]=[{sha,prefix:''}];let requests=0;
 const priority=(p:string)=>/^(src|lib|pkg|internal|cmd|crates|packages|apps|docs?|examples?)$/i.test(p.split('/').at(-1)!)?0:1;
 while(queue.length&&requests<20&&tree.length<5000&&Date.now()<deadline){
  const current=queue.shift()!;const result=await client.json(`${repoPath}/git/trees/${current.sha}`,2_000_000);requests++;
  if(!Array.isArray(result.tree))throw new RepositoryError('INVALID_RESPONSE','GitHub 没有返回有效目录。',502);
  const entries=(result.tree as TreeEntry[]).map(item=>({...item,path:current.prefix+item.path}));
  const files=entries.filter(e=>e.type==='blob').sort((a,b)=>{const ca=classify(a.path),cb=classify(b.path);return (ca==='readme'?-2:ca==='config'?-1:0)-(cb==='readme'?-2:cb==='config'?-1:0)||a.path.localeCompare(b.path);});
  tree.push(...files.slice(0,5000-tree.length));
  for(const entry of entries.filter(e=>e.type==='tree'&&!ignored.test(e.path)&&!sensitive.test(e.path)).sort((a,b)=>priority(a.path)-priority(b.path)||a.path.localeCompare(b.path))){if(!/^[a-f0-9]{40}$/.test(entry.sha))continue;queue.push({sha:entry.sha,prefix:entry.path+'/'});}
 }
 return {tree,complete:false};
}
export async function collectRepository(input:string,options:{ref?:string;subdir?:string;limits?:Partial<Limits>;client?:GithubClient;onProgress?:(message:string)=>void}={}):Promise<Snapshot>{
 const deadline=Date.now()+120000;
 const locator=parseRepositoryUrl(input);const limits=limitsSchema.parse(options.limits??{});const subdir=safeSubdir(options.subdir);const client=options.client??new GithubClient();
 const repoPath=`/repos/${locator.owner}/${locator.name}`;
 options.onProgress?.('读取公开仓库信息');
 const metadata=await client.json(repoPath);
 if(metadata.private!==false)throw new RepositoryError('PRIVATE_REPOSITORY','仅支持公开仓库，即使令牌有权限也不会采集私有仓库。');
 const requestedRef=options.ref??metadata.default_branch;
 if(typeof requestedRef!=='string'||!requestedRef||requestedRef.length>200||/[\u0000-\u001f]/.test(requestedRef))throw new RepositoryError('INVALID_REF','分支或提交版本无效。');
 const commit=await client.json(`${repoPath}/commits/${encodeURIComponent(requestedRef)}`);
 if(!/^[a-f0-9]{40}$/.test(commit.sha))throw new RepositoryError('INVALID_RESPONSE','GitHub 没有返回有效的固定提交。',502);
 const sha=commit.sha;
 options.onProgress?.(`固定提交 ${sha.slice(0,8)}，读取目录`);
 const inventory=await repositoryTree(client,repoPath,sha,deadline);const tree=inventory.tree;
 if(subdir&&!tree.some(e=>e.path.startsWith(subdir+'/')))throw new RepositoryError('INVALID_SUBDIR',inventory.complete?'选定子目录不存在。':'选定子目录未在限额目录采样中找到，请缩小仓库或选择已列出的目录。');
 const selection=selectFiles(tree,limits,subdir);if(!selection.selected.length)throw new RepositoryError('NO_DOCUMENTS','没有找到符合采集规则的源码、说明或配置文件；二进制和敏感文件不会读取。');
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
 if(!inventory.complete)warnings.push('大仓库目录采用限额采样（最多 20 次目录请求、5000 个文件项），不是完整目录；未枚举的模块不会计入候选文件数。');
 if(omitted.length)warnings.push(`共有 ${omitted.length} 个候选文件因数量、体积或读取限制未纳入。`);
 return {brandingCandidates:discoverBranding(tree,locator.name),mediaCandidates:discoverMedia(tree,documents,{...locator,commitSha:sha,requestedRef,defaultBranch:metadata.default_branch,language:metadata.language??null,description:metadata.description??null}),schemaVersion:1,collectedAt:new Date().toISOString(),repository:{...locator,commitSha:sha,requestedRef,defaultBranch:metadata.default_branch,language:metadata.language??null,description:metadata.description??null},limits,documents,coverage:{treeComplete:inventory.complete,treeFiles:tree.filter(x=>x.type==='blob').length,eligibleFiles:selection.eligibleFiles,selectedFiles:selection.selected.length,collectedFiles:documents.length,totalBytes,omitted,warnings}};
}
