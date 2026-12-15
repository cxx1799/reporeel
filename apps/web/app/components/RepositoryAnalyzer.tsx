"use client";
import { useEffect,useState } from 'react';
import StudioEditor from './StudioEditor';
import type { Analysis,Snapshot } from '@reporeel/repository';
type Result={job:{id:string;state:string;message:string;errorCode?:string;retryAt?:string};analysis?:Analysis;sources?:Omit<Snapshot['documents'][number],'text'>[];repository?:Snapshot['repository'];coverage?:Snapshot['coverage']};
const category:Record<string,string>={purpose:'项目用途',usage:'使用方式',dependency:'依赖要求',api:'源码依据',structure:'结构观察',limitation:'限制'};
export default function RepositoryAnalyzer(){
 const [url,setUrl]=useState('https://github.com/cxx1799/reporeel');const [result,setResult]=useState<Result|null>(null);const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [jobId,setJobId]=useState<string|null>(null);const [filter,setFilter]=useState('all');const [cloudReady,setCloudReady]=useState(false);
 useEffect(()=>{const reload=()=>{fetch('/api/settings/cloud',{cache:'no-store'}).then(r=>r.json()).then(s=>setCloudReady(s.ready===true)).catch(()=>setCloudReady(false));};reload();window.addEventListener('cloud-settings-changed',reload);return()=>window.removeEventListener('cloud-settings-changed',reload);},[]);
 useEffect(()=>{const saved=new URLSearchParams(window.location.search).get('job');if(saved&&/^[0-9a-f-]{36}$/.test(saved)){setBusy(true);setJobId(saved);}},[]);
 useEffect(()=>{
  if(!jobId)return;const controller=new AbortController();let timer:ReturnType<typeof setTimeout>;
  const poll=async()=>{try{const response=await fetch(`/api/repositories/${jobId}`,{signal:controller.signal,cache:'no-store'});const data=await response.json();if(!response.ok)throw new Error(data.error?.message??'读取失败');setResult(data);if(data.repository?.url)setUrl(data.repository.url);if(['completed','failed'].includes(data.job.state)){setBusy(false);if(data.job.state==='failed')setError(data.job.message);return;}timer=setTimeout(poll,1000);}catch(e){if(!controller.signal.aborted){setError(e instanceof Error?e.message:'读取失败');setBusy(false);}}};void poll();return()=>{controller.abort();clearTimeout(timer);};
 },[jobId]);
 async function submit(event:React.FormEvent){event.preventDefault();setError('');setResult(null);setJobId(null);setBusy(true);setFilter('all');try{const response=await fetch('/api/repositories',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});const data=await response.json();if(!response.ok)throw new Error(data.error?.message??'启动失败');setResult(data);window.history.replaceState(null,'',`?job=${data.job.id}`);setJobId(data.job.id);}catch(e){setError(e instanceof Error?e.message:'启动失败');setBusy(false);}}
 return <section className="repo-tool" aria-label="GitHub 仓库分析"><div className="section-head"><div><small>MILESTONE 02 / REPOSITORY UNDERSTANDING</small><h2>先读懂项目，再讲给别人听</h2></div><span className="tag">只读 · 不限语言</span></div>
 <form onSubmit={submit}><label htmlFor="repo-url">公开 GitHub 仓库链接</label><div className="repo-input"><input id="repo-url" type="url" required value={url} disabled={busy} onChange={e=>setUrl(e.target.value)} placeholder="https://github.com/owner/repository"/><button className="primary" disabled={busy||!cloudReady} type="submit">{busy?'正在分析…':'千问读取并分析（付费）'}</button></div></form>
 <p className="repo-note">支持各语言公开仓库和纯文档仓库。GitHub 资料由程序只读采集，千问理解用途、用法与结构，并逐条校验来源。请先配置国内模型；分析会产生 API 费用。</p>
 {busy&&<div role="status" className="job-progress"><span className="pulse"/>{result?.job.message??'正在创建任务…'}</div>}
 {error&&<div role="alert" className="repo-error">{error}{result?.job.retryAt&&<p>建议重试时间：{new Date(result.job.retryAt).toLocaleString()}</p>}</div>}
 {result?.analysis&&<div className="analysis-result"><div className="result-meta"><div><strong>{result.repository?.owner}/{result.repository?.name}</strong><p>{result.repository?.language??'文档 / 未标注语言'} · 固定提交 {result.analysis.commitSha.slice(0,12)} · {result.coverage?.collectedFiles} 个文件 · 待人工审核</p></div><div className="result-links"><a className="download" href="#story-studio">制作视频 ↓</a><a className="download" href={`/api/repositories/${result.job.id}?format=markdown`}>下载分析报告 ↗</a></div></div>
 {result.analysis.quality==='partial'&&<p className="repo-note" role="status">部分可用：{result.analysis.rejectedObservations?.length??0} 条结论未通过校验，已从后续脚本依据中排除。请核对保留的结论。</p>}<div className="filters" aria-label="结论筛选">{[['all','全部结论'],['fact','事实摘录'],['inference','推断']].map(([id,label])=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}</div>
 <div className="observations">{result.analysis.observations.filter(o=>filter==='all'||o.kind===filter).map(o=><article key={o.id}><div className="observation-label"><span>{category[o.category]}</span><b className={o.kind==='fact'?'fact':'inference'}>{o.kind==='fact'?'事实 / 原文观察':'推断 / 需确认'}</b></div><p className="observation-text">{o.text}</p>{o.citations.map((ref,i)=>{const doc=result.sources?.find(d=>d.id===ref.documentId);return <details key={i}><summary>查看依据：{doc?.path}:{ref.startLine}–{ref.endLine}</summary><pre>{ref.quote}</pre>{doc&&<a href={`${doc.url}#L${ref.startLine}-L${ref.endLine}`} target="_blank" rel="noreferrer">打开固定版本原文 ↗</a>}</details>;})}</article>)}</div>
 <div className="unknowns"><h3>还不能确认什么</h3><ul>{result.analysis.unknowns.map((x,i)=><li key={i}>{x}</li>)}</ul></div><details className="coverage"><summary>采集范围与限制</summary><ul>{result.analysis.warnings.map((x,i)=><li key={i}>{x}</li>)}</ul></details>
 <StudioEditor key={result.job.id} repositoryJobId={result.job.id}/>
 </div>}
 </section>;
}
