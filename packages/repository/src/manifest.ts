// Locate a root JSON property without confusing nested or quoted keys with package-level declarations.
// The caller parses the JSON first. Offsets are used only for exact source-line citations.
export function jsonPropertyLines(text:string,key:string){
 let depth=0,previous='';
 for(let i=0;i<text.length;i++){
  const c=text[i];if(/\s/.test(c))continue;
  if(c==='"'){
   const start=i++;while(i<text.length){if(text[i]==='\\'){i+=2;continue;}if(text[i]==='"')break;i++;}
   if(depth===1&&(previous==='{'||previous===',')&&JSON.parse(text.slice(start,i+1))===key){
    let end=i+1;while(end<text.length&&/\s/.test(text[end]))end++;
    if(text[end]!==':')return;end++;while(end<text.length&&/\s/.test(text[end]))end++;
    const first=text.slice(0,start).split('\n').length;return {startLine:first,endLine:Math.min(first+4,text.split('\n').length)};
   }
   previous='"';continue;
  }
  if(c==='{'||c==='[')depth++;else if(c==='}'||c===']')depth--;
  previous=c;
 }
}
