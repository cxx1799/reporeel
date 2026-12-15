import {SourceMotion} from './SourceMotion';
import React from 'react';
import {interpolate,spring,useCurrentFrame,useVideoConfig} from 'remotion';
import type {Scene,PreparedScene,VideoTheme} from '@reporeel/storyboard';
type ExplainScene=Extract<Scene,{layout:'explainer'}>;
export function MotionIcon({kind,color,size=150,frame=0}:{kind:string;color:string;size?:number;frame?:number}){
 const reveal=Math.min(1,Math.max(0,frame/24));
 return <svg width={size} height={size} viewBox="0 0 160 160" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
 {kind==='document'||kind==='code'?<><path d="M38 14h58l28 28v104H38z"/><path d="M96 14v30h28"/>{[0,1,2,3].map(i=><path key={i} d={`M53 ${66+i*17}h${(i===2?38:54)*Math.min(1,Math.max(0,(reveal-i*.12)*1.6))}`} opacity={Math.min(1,Math.max(0,(reveal-i*.12)*2))}/>)}{kind==='code'&&<path d="m24 67-17 13 17 13m112-26 17 13-17 13"/>}</>:kind==='image'?<><rect x="18" y="24" width="124" height="112" rx="16"/><circle cx="56" cy="59" r="11"/><path d="m29 119 35-39 23 27 17-20 28 32"/></>:kind==='video'?<><rect x="16" y="27" width="128" height="105" rx="18"/><path d="m66 57 39 23-39 23z"/></>:kind==='terminal'?<><rect x="15" y="30" width="130" height="102" rx="14"/><path d="m37 61 21 18-21 18m37 0h45"/></>:kind==='check'?<><circle cx="80" cy="80" r="59"/><path d="m48 80 22 23 44-47" strokeDasharray="100" strokeDashoffset={(1-reveal)*100}/></>:<><path d="m80 12 16 48 49 20-49 19-16 49-17-49-49-19 49-20z"/><circle cx="128" cy="30" r="8"/></>}
 </svg>;
}
export function Explanation({item,theme}:{item:PreparedScene;theme:VideoTheme}){
 const frame=useCurrentFrame(),{fps}=useVideoConfig(),scene=item.scene as ExplainScene;
 const starts=item.motion?.beatFrames??scene.beats.map((_,i)=>Math.floor(item.durationInFrames*i/(scene.beats.length+1)));
 const active=Math.max(0,starts.reduce((n,start,i)=>frame>=start?i:n,0)),beat=scene.beats[active],local=frame-starts[active],enter=spring({fps,frame:Math.max(0,local),config:{damping:20,stiffness:130}});
 const next=starts[active+1]??item.motion?.insertFrame??item.durationInFrames,progress=Math.min(1,Math.max(0,local/Math.max(1,next-starts[active])));
 if(scene.mode==='document'||scene.mode==='pipeline')return <SourceMotion item={item} theme={theme}/>;
 return <div style={{height:590,position:'relative',overflow:'hidden'}}>
  <div style={{fontSize:18,color:theme.muted,letterSpacing:3}}>CONCEPT IN MOTION · 文字概念演示{scene.timingBasis==='estimated'?' · 切换位置估算':''}</div>
  {scene.mode==='features'?<>
   <div style={{position:'absolute',left:30,top:120,width:950,opacity:enter,transform:`translateY(${(1-enter)*35}px)`}}><div style={{fontSize:20,color:theme.accent,letterSpacing:4,marginBottom:25}}>讲解点 {String(active+1).padStart(2,'0')}</div><div style={{fontSize:92,lineHeight:1.2,overflowWrap:'anywhere',fontWeight:750,letterSpacing:-2}}>{beat.label}</div><p style={{fontSize:35,lineHeight:1.6,color:theme.muted,maxWidth:900}}>{beat.detail}</p></div>
   <div style={{position:'absolute',right:95,top:105,width:390,height:330,display:'flex',alignItems:'center',justifyContent:'center',transform:`scale(${.8+enter*.2})`}}><div style={{position:'absolute',width:320,height:320,border:`1px solid ${theme.border}`,borderRadius:'50%',transform:`rotate(${frame*.22}deg)`,borderTop:`3px solid ${theme.accent}`}}/><div style={{position:'absolute',width:250,height:250,border:`1px dashed ${theme.border}`,borderRadius:'50%',transform:`rotate(${-frame*.3}deg)`}}/><MotionIcon kind={beat.icon} color={theme.accent} size={180} frame={local}/></div>
   <div style={{position:'absolute',left:30,right:30,bottom:28,display:'flex',gap:25}}>{scene.beats.map((b,i)=><div key={i} style={{flex:1,color:i===active?theme.text:theme.muted,opacity:i>active?.35:1}}><div style={{height:3,background:theme.border,marginBottom:18}}><div style={{height:3,width:i<active?'100%':i===active?`${progress*100}%`:'0%',background:theme.accent}}/></div><span style={{fontSize:25}}>{b.label}</span></div>)}</div>
  </>:<>
   <svg viewBox="0 0 1560 380" style={{position:'absolute',left:80,top:55,width:1560,height:380}}>{scene.beats.slice(1).map((_,i)=>{const gap=1400/(scene.beats.length-1),start=80+i*gap,end=80+(i+1)*gap,reached=active>i;return <g key={i}><path d={`M${start} 190 H${end}`} stroke={theme.border} strokeWidth="2"/><path d={`M${start} 190 H${end}`} stroke={theme.accent} strokeWidth="3" strokeDasharray="12 12" strokeDashoffset={-frame*1.8} opacity={reached?.8:.12}/>{reached&&<circle cx={start+(end-start)*((frame%80)/80)} cy="190" r="6" fill={theme.accent}/>}</g>;})}</svg>
   <div style={{position:'absolute',left:55,right:55,top:102,display:'flex',justifyContent:'space-between'}}>{scene.beats.map((b,i)=>{const at=frame-starts[i],p=spring({fps,frame:Math.max(0,at),config:{damping:18}});return <div key={i} style={{width:260,textAlign:'center',opacity:i>active?.13:1,transform:`translateY(${i===active?(1-p)*25:0}px) scale(${i===active?1.08:.86})`}}><div style={{width:195,height:195,margin:'0 auto 25px',borderRadius:'50%',background:i===active?theme.surfaceAlt:theme.background,display:'flex',alignItems:'center',justifyContent:'center',boxShadow:i===active?`0 0 ${35+Math.sin(frame*.08)*10}px ${theme.glow}`:undefined}}><MotionIcon kind={b.icon} color={i===active?theme.accent:theme.muted} size={126} frame={Math.max(0,at)}/></div><div style={{fontSize:34,overflowWrap:'anywhere',color:i===active?theme.text:theme.muted,lineHeight:1.35}}>{b.label}</div></div>;})}</div>
   <div style={{position:'absolute',bottom:35,left:100,right:100,display:'flex',justifyContent:'center',alignItems:'center',gap:24,opacity:enter,transform:`translateY(${(1-enter)*18}px)`}}><span style={{fontSize:22,color:theme.accent}}>0{active+1}</span><span style={{fontSize:34,color:theme.text,maxWidth:1300,textAlign:'center',lineHeight:1.6}}>{beat.detail}</span></div>
  </>}
 </div>;
}
