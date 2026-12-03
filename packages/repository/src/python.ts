import { parser } from '@lezer/python';
export function topLevelDefinitions(text:string){
 const tree=parser.parse(text);const definitions:{name:string;kind:'class'|'function';startLine:number}[]=[];let hasErrors=false;
 tree.iterate({enter:node=>{if(node.type.isError)hasErrors=true;}});
 for(let node=tree.topNode.firstChild;node;node=node.nextSibling){
  const candidate=node.name==='DecoratedStatement'?(node.getChild('ClassDefinition')??node.getChild('FunctionDefinition')):node;
  if(!candidate||!['ClassDefinition','FunctionDefinition'].includes(candidate.name))continue;
  const nameNode=candidate.getChild('VariableName');if(!nameNode)continue;
  const name=text.slice(nameNode.from,nameNode.to);if(name.startsWith('_'))continue;
  definitions.push({name,kind:candidate.name==='ClassDefinition'?'class':'function',startLine:text.slice(0,candidate.from).split('\n').length});
 }
 return {definitions,hasErrors};
}
