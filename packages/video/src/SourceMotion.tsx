import React from 'react';
import {interpolate,spring,useCurrentFrame,useVideoConfig} from 'remotion';
import type {PreparedScene,SourcePage,VideoTheme} from '@reporeel/storyboard';
import {sourceMotionState,sourceRows} from './source-state';
const mono='"SFMono-Regular", Consolas, monospace';
export function SourceMotion({item,theme}:{item:PreparedScene;theme:VideoTheme}){
 const frame=useCurrentFrame(),{fps}=useVideoConfig(),scene=item.scene;if(scene.layout!=='explainer')return null;
 const {active,local,progress}=sourceMotionState(item,frame),beat=scene.beats[active],page=scene.pages?.[active];
 if(scene.mode==='pipeline')return <Pipeline item={item} theme={theme}/>;
 if(!page)return null;
 const code=page.format==='code',rows=sourceRows(page),focus=rows.find(r=>r.line===page.focusLine)!,height=rows.at(-1)!.top+rows.at(-1)!.height;
 const target=Math.max(0,Math.min(height-440,focus.top-160)),pan=interpolate(local,[0,Math.min(90,Math.max(20,(item.motion?.beatFrames[active+1]??item.durationInFrames)-(item.motion?.beatFrames[active]??0))*.55)],[0,target],{extrapolateRight:'clamp'});
 const paper=code?theme.surface:'#f4f1e9',ink=code?theme.text:'#24292f',muted=code?theme.muted:'#666b72',enter=spring({fps,frame:Math.max(0,local),config:{damping:24}});
 return <div style={{height:590,display:'flex',gap:34}}>
  <div style={{width:1190,height:590,borderRadius:20,overflow:'hidden',background:paper,boxShadow:'0 20px 60px #0006',transform:`perspective(1800px) rotateY(${-2+enter*2}deg)`}}>
   <div style={{height:52,display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 24px',background:code?theme.surfaceAlt:'#e4e0d8',color:muted,fontFamily:mono,fontSize:20}}><span>◉ {page.path}</span><span>{page.url.match(/blob\/([a-f0-9]+)/)?.[1]?.slice(0,7)} · L{page.focusLine}</span></div>
   <div style={{height:478,overflow:'hidden',position:'relative'}}>
    <div style={{transform:`translateY(${-pan}px)`,paddingTop:24}}>{rows.map((row,i)=>{const focused=row.line===page.focusLine,reveal=code?Math.max(0,Math.floor((local-i*2)*3)):row.text.length,visible=row.text.slice(0,reveal);return <div key={row.line} style={{height:row.height,display:'flex',position:'relative',background:focused?(code?theme.surfaceAlt:'#ffe8a3'):undefined,borderLeft:focused?`5px solid ${code?theme.accent:'#d59b22'}`:'5px solid transparent',opacity:code?1:interpolate(local-i,[0,14],[.3,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'})}}>
     <span style={{width:65,paddingRight:15,flexShrink:0,textAlign:'right',fontFamily:mono,fontSize:19,color:muted,lineHeight:'34px'}}>{row.line}</span>
     <div style={{paddingRight:22,color:ink,fontSize:row.text.startsWith('#')?29:25,fontWeight:row.text.startsWith('#')?700:400,fontFamily:code||row.text.startsWith('```')?mono:undefined,lineHeight:'34px',whiteSpace:'pre-wrap',overflowWrap:'anywhere',overflow:'hidden',display:'-webkit-box',WebkitLineClamp:4,WebkitBoxOrient:'vertical'}}>{visible||' '}{code&&reveal<row.text.length&&<span style={{color:theme.accent,opacity:Math.floor(frame/12)%2}}>▍</span>}</div>
     {focused&&local<70&&<div style={{position:'absolute',left:70,bottom:0,height:3,width:`${Math.min(92,local/65*92)}%`,background:code?theme.accent:'#d59b22'}}/>}
    </div>;})}</div>
    <div style={{position:'absolute',right:8,top:20,width:4,height:430,background:code?theme.border:'#d6d1c7',borderRadius:4}}><div style={{height:80,background:code?theme.accent:'#a29277',transform:`translateY(${height>440?pan/(height-440)*350:0}px)`}}/></div>
   </div>
   <div style={{height:60,padding:'16px 24px',boxSizing:'border-box',fontSize:17,color:muted,fontFamily:mono,borderTop:`1px solid ${code?theme.border:'#d7d2c8'}`}}>SOURCE DOCUMENT · 固定版本原文 · {code?'代码展开，未执行':'文档滚动定位，非产品运行界面'}</div>
  </div>
  <div style={{flex:1,minWidth:0,padding:'28px 8px',position:'relative'}}>
   <div style={{fontSize:18,letterSpacing:2,color:theme.muted}}>FOLLOW THE SOURCE{scene.timingBasis==='estimated'?' · 切换位置估算':''}</div>
   <div style={{marginTop:26,fontSize:24,color:theme.accent,fontFamily:mono}}>L{page.focusLine} / {page.path.split('/').at(-1)}</div>
   <h2 style={{fontSize:44,lineHeight:1.3,overflowWrap:'anywhere',margin:'26px 0',transform:`translateY(${(1-enter)*18}px)`,opacity:enter}}>{beat.label}</h2>
   <p style={{fontSize:29,lineHeight:1.65,color:theme.muted,margin:0}}>{beat.detail}</p>
   <div style={{position:'absolute',bottom:25,left:8,right:8}}>{scene.beats.map((b,i)=><div key={i} style={{fontSize:21,marginTop:15,color:i===active?theme.text:theme.muted,opacity:i>active?.35:1}}><span style={{color:theme.accent,marginRight:12}}>{String(i+1).padStart(2,'0')}</span>{b.label}{i===active&&<div style={{height:3,background:theme.border,marginTop:10}}><div style={{width:`${progress*100}%`,height:3,background:theme.accent}}/></div>}</div>)}</div>
  </div>
 </div>;
}
function Pipeline({item,theme}:{item:PreparedScene;theme:VideoTheme}){
 const frame=useCurrentFrame(),scene=item.scene;if(scene.layout!=='explainer')return null;
 const {active,local,progress}=sourceMotionState(item,frame),beat=scene.beats[active],columns=scene.beats.length,gap=20,width=(1704-(columns-1)*gap)/columns,cardWidth=Math.min(340,width-35),x=(i:number)=>20+i*(width+gap)+(width-cardWidth)/2;
 const move=interpolate(local,[0,38],[active?x(active-1):x(0)-50,x(active)],{extrapolateRight:'clamp'}),page=scene.pages?.[active];
 return <div style={{height:590,position:'relative',overflow:'hidden'}}>
  <div style={{fontSize:18,color:theme.muted,letterSpacing:2}}>CONCEPT TASK FLOW · 任务流转示意，非实际执行{scene.timingBasis==='estimated'?' · 切换位置估算':''}</div>
  {scene.beats.map((b,i)=><div key={i} style={{position:'absolute',left:20+i*(width+gap),top:55,width,height:415,borderRadius:15,background:theme.surface,border:`1px solid ${i===active?theme.accent:theme.border}`,opacity:i>active?.4:1}}><div style={{padding:'16px 22px',borderBottom:`1px solid ${theme.border}`,fontSize:25}}><span style={{color:theme.accent,fontFamily:mono,fontSize:18,marginRight:12}}>0{i+1}</span>{b.label}</div>{i<active&&<div style={{margin:32,padding:22,background:theme.surfaceAlt,borderRadius:10,transform:'rotate(-3deg)',fontSize:19,color:theme.muted}}><div>已讲解 · 概念记录</div>{[0,1,2].map(n=><div key={n} style={{width:`${85-n*12}%`,height:5,background:theme.border,marginTop:24}}/>)}</div>}</div>)}
  {[2,1,0].map(trail=><div key={trail} style={{position:'absolute',left:move-trail*8,top:150-trail*6,width:cardWidth,height:280,borderRadius:12,background:trail?theme.surfaceAlt:theme.text,color:theme.background,border:`1px solid ${theme.border}`,boxShadow:'0 18px 35px #0005',transform:`rotate(${trail?-trail*2:Math.sin(Math.min(local,38)/38*Math.PI)*-5}deg)`,opacity:trail?.55:1,overflow:'hidden'}}>{!trail&&<><div style={{padding:'14px 20px',fontSize:17,fontFamily:mono,borderBottom:`1px solid ${theme.muted}`}}>DOCUMENT / {active+1}</div><div style={{padding:22}}><strong style={{fontSize:28,overflowWrap:'anywhere'}}>{beat.label}</strong><p style={{fontSize:22,lineHeight:1.6,margin:'16px 0',maxHeight:110,overflow:'hidden'}}>{beat.detail.slice(0,Math.max(1,Math.floor(local*2)))}</p>{[0,1,2].map(n=><div key={n} style={{height:5,marginTop:12,width:`${Math.min(95-n*16,Math.max(0,local-n*8)*1.8)}%`,background:theme.muted,opacity:.5}}/>)}</div><div style={{position:'absolute',bottom:0,height:5,background:theme.accent,width:`${progress*100}%`}}/></>}</div>)}
  <div style={{position:'absolute',left:25,right:25,bottom:0,padding:'16px 22px',borderTop:`1px solid ${theme.border}`,height:86,boxSizing:'border-box',fontSize:21,lineHeight:1.55,color:theme.muted,overflow:'hidden'}}>{page?<><span style={{color:theme.accent,fontFamily:mono,marginRight:16}}>{page.path}:L{page.focusLine}</span>{page.lines[page.focusLine-page.startLine]}</>:beat.detail}</div>
 </div>;
}
