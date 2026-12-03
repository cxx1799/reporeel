"use client";
import { useState } from 'react';
import CloudSettings from './components/CloudSettings';
import RepositoryAnalyzer from './components/RepositoryAnalyzer';
const steps=['01 · 分镜数据','02 · 中文配音','03 · 字幕对齐','04 · 视频渲染'];
export default function Home(){
 const [tab,setTab]=useState('overview');
 return <main><header><a className="brand" href="/">◈ <b>RepoReel</b></a><span className="badge">M3 · 视频创作工作台</span></header>
 <div className="hero"><div className="eyebrow">SOURCE CODE. HUMAN STORIES.</div><h1>让好项目，<br/><em>被看懂。</em></h1><p>把项目资料、截图与旁白，编排为一段清楚的技术介绍。</p></div>
 <CloudSettings/>
 <RepositoryAnalyzer/>
 <nav>{[['overview','项目概览'],['storyboard','分镜结构'],['pipeline','制作流程']].map(([id,label])=><button key={id} data-testid={`tab-${id}`} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
 <section>{tab==='overview'?<><div className="section-head"><div><small>PROJECT / 001</small><h2>从源码，到讲解短片</h2></div><span className="tag">云端创作 · 本机渲染</span></div><div className="grid"><article><span>01 / INPUT</span><h3>结构化分镜</h3><p>固定模板与真实截图。每一段内容都有明确的位置。</p></article><article><span>02 / VOICE</span><h3>中文旁白</h3><p>整段云端语音，使用供应商字词时间戳安排字幕。</p></article><article><span>03 / EXPORT</span><h3>1080p 成片</h3><p>输出 MP4、字幕文件、来源记录及渲染报告。</p></article></div></>:tab==='storyboard'?<><div className="section-head"><div><small>STORYBOARD / FOUR LAYOUTS</small><h2>先讲清楚，再动起来</h2></div><span className="tag">手写示例 · 非编辑器</span></div><div className="grid four">{[['Aa','开场','一句话介绍项目'],['▧','截图','展示真实界面'],['⌘','代码','解释关键结构'],['→','流程图','拆解制作流程']].map(([icon,title,text])=><article key={title}><div className="icon">{icon}</div><h3>{title}</h3><p>{text}</p></article>)}</div></>:<><div className="section-head"><div><small>PIPELINE / LOCAL FIRST</small><h2>一步一步，生成你的短片</h2></div><span className="tag">不运行外部仓库代码</span></div><div className="pipeline">{steps.map((x,i)=><article key={x}><span>STEP 0{i+1}</span><h3>{x.slice(5)}</h3><p>{['读取经过校验的 JSON','调用 CosyVoice 云端语音','根据语音时间戳确定字幕','固定模板合成 MP4'][i]}</p></article>)}</div></>}
 </section><footer><span>千问理解与创作 · CosyVoice 配音 · 本机视频渲染。</span><span>1920 × 1080 / 30 FPS</span></footer></main>;
}
