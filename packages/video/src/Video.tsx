import React from 'react';
import {Explanation} from './Explanation';
import { AbsoluteFill, Audio, Img, Loop, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Manifest, PreparedScene } from './schema';
import {defaultVideoTheme,type VideoTheme} from '@reporeel/storyboard';
const family='"PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
const mono='"SFMono-Regular", Consolas, monospace';
function CodeLine({line,theme}:{line:string;theme:VideoTheme}) {
  const parts=line.split(/("[^"\n]*"|'[^'\n]*'|\b(?:const|import|from|return|export|await|async|type|interface|true|false)\b|\/\/.*$)/g);
  return <>{parts.map((part,i)=><span key={i} style={{color:/^["']/.test(part)?theme.codeString:/^(const|import|from|return|export|await|async|type|interface|true|false)$/.test(part)?theme.codeKeyword:part.startsWith('//')?theme.codeComment:theme.text}}>{part}</span>)}</>;
}
function SceneView({item,index,total,label,theme}:{item:PreparedScene;index:number;total:number;label:string;theme:VideoTheme}){
 const frame=useCurrentFrame();const {fps}=useVideoConfig();const scene=item.scene;const {text:ink,muted,accent}=theme;const panel:React.CSSProperties={border:`1px solid ${theme.border}`,background:theme.surface,borderRadius:28};
 const entrance=interpolate(frame,[0,15],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
 const showInsert=scene.layout==='explainer'&&scene.insert&&frame>=(item.motion?.insertFrame??item.durationInFrames);
 const caption=item.captions.find(c=>frame>=c.startFrame&&frame<c.endFrame);
 return <AbsoluteFill style={{background:theme.background,color:ink,fontFamily:family,padding:'64px 88px'}}>
  <div style={{position:'absolute',width:850,height:850,right:-220,top:-400,borderRadius:'50%',background:`radial-gradient(circle,${theme.glow} 0%,transparent 70%)`}}/>
  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',height:36,fontSize:21,letterSpacing:3,color:muted}}><span style={{color:accent,fontWeight:700}}>◈ REPOREEL</span><span>{scene.eyebrow??'TECHNICAL STORY'}</span></div>
  <div style={{position:'relative',marginTop:40,opacity:entrance,transform:`translateY(${(1-entrance)*18}px)`}}>
   {scene.layout==='title'?<div style={{paddingTop:75}}>
    <div style={{fontSize:23,color:accent,letterSpacing:5,marginBottom:27}}>FROM SOURCE TO STORY</div>
    <h1 style={{fontSize:88,lineHeight:1.2,letterSpacing:-3,maxWidth:1450,margin:'0 0 32px',fontWeight:700}}>{scene.title}</h1>
    <p style={{fontSize:34,color:muted,maxWidth:1400,lineHeight:1.65,margin:0}}>{scene.subtitle}</p>
    <div style={{display:'flex',gap:18,marginTop:56}}>{scene.bullets.map((x,i)=><div key={i} style={{...panel,padding:'20px 27px',fontSize:25,maxWidth:'31%',overflowWrap:'anywhere'}}><span style={{color:accent,marginRight:14}}>0{i+1}</span>{x}</div>)}</div>
   </div>:<>
    <h1 style={{fontSize:51,margin:'0 0 26px',lineHeight:1.3,letterSpacing:-1}}>{scene.title}</h1>
    {scene.layout==='explainer'&&!showInsert&&<Explanation item={item} theme={theme}/>}
    {(scene.layout==='screenshot'||showInsert)&&<div style={{...panel,height:590,padding:16,display:'flex',gap:28,alignItems:'center'}}>
     <div style={{width:1280,height:552,background:theme.background,borderRadius:16,overflow:'hidden',display:'flex',justifyContent:'center',alignItems:'center'}}><Sequence from={scene.layout==='explainer'?(item.motion?.insertFrame??0):0} layout="none">{item.videoPath?<Loop layout="none" durationInFrames={Math.max(1,Math.round((item.visualDurationSeconds??1)*fps))}><OffthreadVideo src={staticFile(item.videoPath)} muted style={{width:'100%',height:'100%',objectFit:'contain'}}/></Loop>:item.imagePath?<Img src={staticFile(item.imagePath)} style={{width:'100%',height:'100%',objectFit:'contain',transform:`scale(${interpolate(frame,[0,item.durationInFrames],[1,1.035],{extrapolateRight:'clamp'})})`}}/>:<span>未提供截图</span>}</Sequence></div>
     <div style={{flex:1,padding:24}}><div style={{fontSize:18,color:accent,letterSpacing:3}}>{item.videoPath?'REPOSITORY DEMO':item.imageLabel?.startsWith('仓库')?'REPOSITORY IMAGE':item.imageLabel?'USER IMAGE':'PROJECT SCREENSHOT'}</div><p style={{fontSize:26,lineHeight:1.6}}>{scene.layout==='screenshot'?scene.caption:scene.layout==='explainer'?scene.insert?.caption:''}</p><span style={{fontSize:20,color:muted}}>{item.imageLabel??'项目自身界面 · 开发预览'}</span></div>
    </div>}
    {scene.layout==='code'&&<div style={{...panel,overflow:'hidden',height:590}}><div style={{padding:'20px 30px',borderBottom:`1px solid ${theme.border}`,color:muted,fontSize:23,fontFamily:mono}}>● ● ● <span style={{marginLeft:30}}>{scene.filename}</span><span style={{float:'right',fontSize:18}}>原文展开 · 未执行</span></div><div style={{padding:'18px 0',fontSize:25,lineHeight:'36px',fontFamily:mono}}>{scene.code.map((line,i)=><div key={i} style={{whiteSpace:'pre',display:'flex',background:Math.min(scene.code.length-1,Math.floor(frame/Math.max(1,item.durationInFrames/scene.code.length)))===i?theme.surfaceAlt:undefined,borderLeft:scene.highlightLines.includes(i+1)?`4px solid ${accent}`:'4px solid transparent'}}><span style={{width:80,textAlign:'right',paddingRight:26,color:theme.muted,flexShrink:0}}>{i+1}</span><CodeLine line={line.slice(0,Math.max(0,Math.floor((frame-i*8)*4)))} theme={theme}/></div>)}</div></div>}
    {scene.layout==='diagram'&&<div style={{...panel,height:590,padding:'95px 48px 35px'}}><div style={{display:'flex',alignItems:'center',justifyContent:'center'}}>{scene.nodes.map((node,i)=><React.Fragment key={node.id}>{i>0&&<span style={{fontSize:42,color:accent,margin:'0 18px',opacity:interpolate(frame,[i*10,i*10+12],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'})}}>→</span>}<div style={{width:scene.nodes.length===4?300:380,padding:'38px 20px',border:`1px solid ${theme.border}`,borderRadius:22,background:theme.surfaceAlt,opacity:interpolate(frame,[i*10,i*10+12],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'})}}><div style={{fontSize:20,color:accent}}>STEP 0{i+1}</div><div style={{fontSize:34,margin:'20px 0 12px'}}>{node.label}</div><div style={{fontSize:22,color:muted}}>{node.detail}</div></div></React.Fragment>)}</div><p style={{fontSize:25,color:muted,textAlign:'center',marginTop:65}}>{scene.note}</p></div>}
   </>}
  </div>
  <div style={{position:'absolute',left:88,right:88,bottom:100,minHeight:75,display:'flex',alignItems:'center',justifyContent:'center'}}>{caption&&<div style={{background:theme.captionBackground,color:theme.captionText,padding:'15px 32px',borderRadius:12,fontSize:32,lineHeight:1.4,maxWidth:1600,textAlign:'center'}}>{caption.text}</div>}</div>
  <div style={{position:'absolute',left:88,right:88,bottom:44,display:'flex',justifyContent:'space-between',fontSize:18,color:theme.muted}}><span>{label}</span><span>{String(index+1).padStart(2,'0')} / {String(total).padStart(2,'0')}</span></div>
  <div style={{position:'absolute',left:0,bottom:0,height:4,background:accent,width:`${Math.min(100,(frame+1)/item.durationInFrames*100)}%`}}/>
  <Audio src={staticFile(item.audioPath)} />
 </AbsoluteFill>;
}
export function Video({manifest}:{manifest:Manifest}){
 return <AbsoluteFill>{manifest.scenes.map((item,i)=><Sequence key={item.scene.id} from={item.startFrame} durationInFrames={item.durationInFrames}><SceneView item={item} index={i} total={manifest.scenes.length} label={manifest.provenanceLabel} theme={manifest.theme??defaultVideoTheme}/></Sequence>)}</AbsoluteFill>;
}
