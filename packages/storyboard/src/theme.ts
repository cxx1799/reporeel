import {z} from 'zod';
const color=z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const videoThemeSchema=z.object({background:color,surface:color,surfaceAlt:color,accent:color,text:color,muted:color,border:color,glow:color,codeString:color,codeKeyword:color,codeComment:color,captionBackground:color,captionText:color,seed:color,method:z.enum(['style','logo','image','default']),sources:z.array(z.object({path:z.string().min(1).max(1000),url:z.string().url().optional()})).max(4)}).strict();
export type VideoTheme=z.infer<typeof videoThemeSchema>;
export const defaultVideoTheme:VideoTheme={background:'#0b1510',surface:'#15231d',surfaceAlt:'#203323',accent:'#c5f277',text:'#eaf3ec',muted:'#a7b9af',border:'#506553',glow:'#284027',codeString:'#d9edac',codeKeyword:'#bdadff',codeComment:'#a7b9af',captionBackground:'#050b08',captionText:'#eaf3ec',seed:'#c5f277',method:'default',sources:[]};
export function rgb(hex:string){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));}
export function luminance(hex:string){const c=rgb(hex).map(v=>{const x=v/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});return c[0]*.2126+c[1]*.7152+c[2]*.0722;}
export function contrast(a:string,b:string){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function toHsl(hex:string){const [r,g,b]=rgb(hex).map(v=>v/255),hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo,l=(hi+lo)/2;let h=0;if(d){if(hi===r)h=((g-b)/d)%6;else if(hi===g)h=(b-r)/d+2;else h=(r-g)/d+4;}return {h:(h*60+360)%360,s:d===0?0:d/(1-Math.abs(2*l-1)),l};}
export function hsl(h:number,s:number,l:number){h=((h%360)+360)%360;const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;const p=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];return '#'+p.map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join('');}
export function createVideoTheme(seed:string,method:Exclude<VideoTheme['method'],'default'>,sources:VideoTheme['sources']):VideoTheme{
 color.parse(seed);const {h,s}=toHsl(seed);const neutral=s<.12;const saturation=neutral?0:Math.max(.22,Math.min(.66,s*.8));
 const background=hsl(h,saturation,.085),surface=hsl(h,saturation*.7,.13),surfaceAlt=hsl(h,saturation*.7,.18);
 const readable=(hue:number,sat:number,start:number,min=4.5)=>{for(let light=start;light<=.97;light+=.015){const candidate=hsl(hue,sat,light);if([background,surface,surfaceAlt].every(bg=>contrast(candidate,bg)>=min))return candidate;}return '#ffffff';};
 return videoThemeSchema.parse({seed:seed.toLowerCase(),method,sources,background,surface,surfaceAlt,glow:hsl(h,saturation,.27),border:readable(h,neutral?0:.2,.39,3),accent:readable(h,neutral?0:Math.max(.5,s),.62),text:readable(h,neutral?0:.12,.96),muted:readable(h,neutral?0:.15,.75),codeString:readable(h+25,neutral?0:.58,.76),codeKeyword:readable(h+65,neutral?0:.55,.78),codeComment:readable(h,neutral?0:.15,.75),captionBackground:hsl(h,saturation,.035),captionText:'#f7f8fc'});
}
