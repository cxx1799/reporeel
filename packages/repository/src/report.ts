import { createHash } from 'node:crypto';
import { snapshotSchema,analysisSchema,validateCitations,RepositoryError,type Snapshot,type Analysis } from './schema';
export function verifySnapshot(input:unknown):Snapshot{
 const snapshot=snapshotSchema.parse(input);
 const ids=new Set<string>();let bytes=0;
 for(const doc of snapshot.documents){
  if(ids.has(doc.id))throw new RepositoryError('INVALID_SNAPSHOT','重复资料 ID。');ids.add(doc.id);
  if(doc.text.split('\n').length!==doc.lineCount||createHash('sha256').update(doc.text).digest('hex')!==doc.contentSha256)throw new RepositoryError('INVALID_SNAPSHOT','资料行数或内容哈希不一致。');
  const encoded=doc.path.split('/').map(encodeURIComponent).join('/');const expected=`${snapshot.repository.url}/blob/${snapshot.repository.commitSha}/${encoded}`;
  if(doc.url!==expected)throw new RepositoryError('INVALID_SNAPSHOT','资料链接未固定到同一提交。');
  if(doc.bytes>snapshot.limits.maxFileBytes)throw new RepositoryError('INVALID_SNAPSHOT','单文件超出采集上限。');bytes+=doc.bytes;
 }
 if(bytes>snapshot.limits.maxTotalBytes||snapshot.documents.length>snapshot.limits.maxFiles||bytes!==snapshot.coverage.totalBytes||snapshot.documents.length!==snapshot.coverage.collectedFiles)throw new RepositoryError('INVALID_SNAPSHOT','资料数量或总字节数不一致。');
 return snapshot;
}
export function verifyAnalysis(input:unknown,snapshot:Snapshot){
 const analysis=analysisSchema.parse(input);if(analysis.commitSha!==snapshot.repository.commitSha||analysis.repositoryUrl!==snapshot.repository.url)throw new RepositoryError('REVISION_MISMATCH','分析与资料快照不属于同一仓库提交。');
 validateCitations({observations:analysis.observations,unknowns:analysis.unknowns},snapshot);return analysis;
}
const plain=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/([\\`*_\[\]])/g,'\\$1');
export function markdownReport(snapshot:Snapshot,analysis:Analysis){
 const lines=[`# ${snapshot.repository.owner}/${snapshot.repository.name} 项目分析`,'',`- 仓库：${snapshot.repository.url}`,`- 固定提交：\`${snapshot.repository.commitSha}\``,`- 模式：${analysis.provider==='extractive'?'无模型资料提取与静态结构分析':'模型语义分析（需审核）'}`,`- 采集：${snapshot.documents.length} 文件，${snapshot.coverage.totalBytes} 字节`, '- 状态：待人工审核；未运行仓库代码。',''];
 for(const kind of ['fact','inference'] as const){lines.push(`## ${kind==='fact'?'事实摘录与配置观察':'推断（需要进一步确认）'}`,'');for(const observation of analysis.observations.filter(o=>o.kind===kind)){
  lines.push(`### ${observation.id} · ${observation.category}`,'',plain(observation.text),'');
  for(const ref of observation.citations){const doc=snapshot.documents.find(d=>d.id===ref.documentId)!;lines.push(`来源：[${plain(doc.path)}:${ref.startLine}–${ref.endLine}](${doc.url}#L${ref.startLine}-L${ref.endLine})`,'',...ref.quote.split('\n').map(line=>'> '+plain(line)),'');}
 }}
 lines.push('## 未知项','',...analysis.unknowns.map(x=>'- '+plain(x)),'','## 采集与分析限制','',...analysis.warnings.map(x=>'- '+plain(x)),'','## 来源清单','',...snapshot.documents.map(d=>`- [${plain(d.path)}](${d.url}) · ${d.category} · ${d.bytes} bytes · ${d.id}`),'');
 return lines.join('\n');
}
