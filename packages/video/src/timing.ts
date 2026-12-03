export const FPS=30;
export const secondsToFrames=(seconds:number,fps=FPS)=>{
  if(!Number.isFinite(seconds)||seconds<=0)throw new Error('Audio duration must be positive and finite');
  return Math.ceil(seconds*fps);
};
export const timestamp=(ms:number)=>{
  const n=Math.max(0,Math.round(ms));
  return `${String(Math.floor(n/3600000)).padStart(2,'0')}:${String(Math.floor(n/60000)%60).padStart(2,'0')}:${String(Math.floor(n/1000)%60).padStart(2,'0')},${String(n%1000).padStart(3,'0')}`;
};
export const toSrt=(cues:{text:string;startFrame:number;endFrame:number}[],fps=FPS)=>cues.map((cue,i)=>`${i+1}\n${timestamp(cue.startFrame/fps*1000)} --> ${timestamp(cue.endFrame/fps*1000)}\n${cue.text}\n`).join('\n');
