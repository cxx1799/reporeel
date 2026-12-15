# 架构设计

实施状态：M1 完成本地视频渲染；M2 已新增 packages/repository（GitHub 采集、来源、资料提取、可选模型接口）及本机异步任务 API。M3 已新增 packages/studio：大纲/分镜生成、不可变版本文件存储、乐观锁、图片处理与独立本机视频进程。数据库与 BullMQ 仍为 M4 设计。分镜协议位于 packages/storyboard/src/index.ts，仓库协议位于 packages/repository/src/schema.ts。

M2 实际 API 为 POST /api/repositories、GET /api/repositories/:id 和 ?format=markdown。任务状态保存在 storage/repository-jobs，进程内执行、同一时刻一个任务、刷新可恢复结果；重启不能继续执行，返回 INTERRUPTED。以下 /api/projects 等仍为未来草案。

M3 实际 API 位于 /api/studio：项目创建、GET/PUT、generate/approve/render、图片上传/读取、视频任务与 artifact 下载。FileStudio 负责同进程串行写入与 expectedRevision 比较；revisions/ 和 boards/ 不可覆盖。确认记录绑定当前版本，内容变更即失效。渲染只读取固定 boards/N.json，完成时只写自己的任务状态，不改 head。视频文件通过带 Range 的流响应提供。

图片以服务端生成的 ID 保存，实际解码后去元数据并转成 PNG。来源文本按 ID 哈希命名，不使用远程路径作为本地写入路径。M1 prepare 的用户图片标签与自有示例截图标签已区分。

当前网页渲染一次一个任务，Chromium 一页并发，单帧等待上限 90 秒，外层渲染进程超时 10 分钟。状态文件保留，但服务重启不会恢复执行。这是 M4 持久化队列之前的本机实现。

## 技术决策

网页/API：Next.js + TypeScript；持久化：PostgreSQL + Prisma；队列：BullMQ + Redis；视频：Remotion + FFmpeg；存储：本地文件起步，部署时 S3 兼容对象存储。模型与 TTS 各接一个供应商，再通过接口扩展。M1 不需要数据库和队列，先用本地文件验证视频链路。

## 数据流

采集 → SourceDocument → ProjectAnalysis（facts/inferences/unknowns）→ StoryboardRevision → 人工审核 → SceneAudio → RenderManifest → MP4/SRT/sources.json。

网页服务创建任务并返回 taskId，worker 执行长任务。MVP 使用轮询读取状态。渲染与分析使用不同队列和并发限制。

## 实体

Project：仓库、固定 SHA、语言、听众。
SourceDocument：路径、固定版本 URL、原文、哈希、行号。
Claim：结论、事实/推断标记、来源 ID。
StoryboardRevision：不可变版本、场景、用户确认时间。
Asset：文件位置、类型、来源、授权说明、哈希。
Job：阶段、输入版本、状态、尝试次数、取消标记、错误码、费用。
Artifact：关联版本、视频/字幕/来源文件、生成参数。

## API 草案（尚未实现）

POST /api/projects：校验公开 GitHub URL 并创建项目。
POST /api/projects/:id/analyze：启动采集分析任务。
GET /api/jobs/:id：查询状态和可解释的进度。
PUT /api/projects/:id/storyboard：带 expectedRevision 保存编辑；冲突返回 409。
POST /api/projects/:id/assets：限制格式、大小的截图上传。
POST /api/projects/:id/render：指定已确认 revision 与预算上限。
POST /api/jobs/:id/cancel：请求取消，worker 在阶段边界检查。
GET /api/projects/:id/artifacts：下载对应版本输出。

## 采集限制初值

仅 github.com 公开仓库及受控 GitHub API/原始文件地址；输入固定 owner/repo，拒绝内网或任意重定向。优先 README、文档、配置、示例，源码按需读取。初值：单文件 200 KB、最多 100 个文本文件、总文本 2 MB；超限提示并允许用户选子目录。跳过二进制、vendor、node_modules、构建文件和敏感配置。每次分析固定 SHA，禁止在分析期间混用分支新版本。

## 渲染约定

模板由确定性代码控制；AI 只输出经过 schema 校验的数据，不输出可执行 JSX/HTML。TTS 音频时长决定镜头长度，字幕使用真实时间标记或对齐结果。模板预留字幕安全区、限制文字长度和代码行数。缺失素材使用明确替代布局。

## 失败与费用

幂等键包含项目、revision、阶段、模型、声音、模板版本和内容哈希；缓存不得跨用户泄露。只对限流、超时等瞬态错误做有上限的重试。避免超时后盲目重复计费；供应商支持时保存请求 ID 并查询结果。任务输出写入独立临时目录，成功后原子发布。任务结束清理临时文件，成品设可配置保留期。

## 安全与部署边界

只读输入，不执行远程代码；防止提示注入，外部内容与系统指令分离。校验模型 JSON、引用 ID 和素材路径。不要向用户暴露服务端文件系统路径。渲染限制 CPU、内存和执行时间；用容器隔离，禁止任意命令插值。

开源自托管版默认单用户、仅监听本机。公开托管前必须加认证、项目归属检查、下载授权、额度与速率限制；不能直接把开发服务暴露公网。后续接入任意网站时单独设计 SSRF、登录、访问权限和网页内容授权边界。

## 国内模型增量

2026-12-03：增加本机 /api/settings/cloud 配置入口和 studio rewrite 动作。Qwen Plus 基于 M2 证据生成结构化口语大纲，写入新 revision；CosyVoice HTTP SSE 整段语音与字词时间戳接入原 M1 渲染。storage/private 保存权限受限密钥、计费锁及费用预留记录。真实 API 质量尚待配置密钥验证；详见 DOMESTIC_MODELS.md。数据库/队列仍未迁移。

## 多语言仓库增量

2026-12-03：采集不再要求 metadata.language 为 Python。分类覆盖常见源码与构建清单，未知后缀或无后缀文本在 UTF-8、NUL 和容量检查后也可读取。Python 保留语法解析，其他源码提供有行号的原文节选。package.json、Cargo.toml、go.mod 增加配置证据提取；其余清单明确标注未完整解析。大目录改为固定提交下的限额遍历，coverage.treeComplete=false 和 warnings 披露不完整范围；历史快照没有此字段仍兼容。详见 MULTILANGUAGE.md。

## 云端创作主流程（当前默认）

2026-12-03：网页仓库理解统一调用 Qwen Plus；FileStudio 在网页由 CreativeEngine 注入云端大纲和视觉分镜规划，不再创建模板大纲后再改写。分镜模型只输出受限 JSON 布局与文字；来源、源码、旁白、revision 和素材路径仍由本地组装器绑定。网页配音强制 CosyVoice，不再回退 macOS say。四个付费阶段各检查费用预留、共用计费锁，失败不自动重试。无配置时 API 提前返回 CLOUD_NOT_READY；旧稿和已有视频仍可读取。CLI 默认百炼与 CosyVoice，离线规则/本机声音仅可显式选择用于诊断。基础采集、校验、存储、图片规范化和 Remotion/FFmpeg 保留本地。详见 CLOUD_PIPELINE.md。

## 仓库素材增量

仓库快照新增可选 mediaCandidates，依据固定提交目录与 README/文档引用发现素材，兼容旧快照。工作台创建时导入；旧项目可显式 import-media，重新读取原 SHA 目录。GithubClient 共用受限二进制传输，拒绝外站与重定向。studio collectMedia 负责图像解码、动画/视频静音转码、大小/时长限制、来源记录与失败提示。模型只选择已存在的 assetId；素材路径、提交和旁白由本地校验绑定。prepare 将规范化 MP4/海报复制到渲染 public 目录，Remotion Loop + OffthreadVideo 播放真实片段；动画不再被压平。来源和授权待核对信息随 sources.json 导出。详见 REPOSITORY_MEDIA.md。

## 仓库主题增量

brandingCandidates 保存受限的样式/Logo 路径；studio inferRepositoryTheme 提取字面量与图片颜色，storyboard theme 协议承载受校验的十六进制色值和来源。主题由确定性程序计算与检查对比度，不交给模型生成 CSS。refresh-theme 创建新版本并重置确认；prepare 把主题冻结到 manifest/sources，工作台和 Remotion 共用颜色。历史文件没有主题时使用默认主题。详见 REPOSITORY_THEMES.md。

## 讲解动效增量

分镜增加 explainer（flow/features）、来源绑定的 beats 和可选 insert。模型只生成视觉数据，程序校验精确旁白锚点、来源与素材归属；长原文引用可确定性收敛为短锚点。prepare 将锚点对齐整段配音时间戳，manifest 保存 motion；Remotion 渲染 SVG 动效与从切入帧开始的真实素材。animate API 动作保留原旁白数组，旧视频不变、新版本重新确认。详见 [动效说明](MOTION_EXPLAINERS.md)。

## 长文档引用处理

模型选中的连续行范围若超过单条引用的 10,000 字符上限，服务端先核对可见范围和模型自带引文，再按完整行拆成相邻引用；保留全部原文，不缩短或改写证据。单行超过上限、拆分后超过每结论 5 条引用、越界或伪造引文仍拒绝。weekly 真实失败响应已本地重放恢复，无新增模型调用；补充纯文档仓库提示以减少技术栈和编号混淆。

## 分析分类与结构化输出

千问仓库分析请求启用严格 JSON Schema，分类枚举复用 observationCategorySchema，并限定来源 ID 为本次实际发送的文件；仍由服务端校验完整行号、引文和固定提交。其他兼容服务保留显式 JSON Object 模式。旧响应中仅将已知分类别名 workflow → usage、philosophy → purpose 归一化，不改结论、事实/推断标记或引用；未知分类仍拒绝，并提供分类或来源错误的具体提示。

2026-12-04：superpowers 真实失败响应经本地重放恢复，未新增模型调用；人工收敛了平台适配与技能文件结构的无据断言。99 项测试覆盖别名、未知分类、严格请求结构、伪造引用与不自动重试。此轮没有重新付费验证供应商对新分析 Schema 的实际响应。

## 旁白压缩

超长稿可调用 compact 动作。程序先按完整句精简：每段至少保留一句，开场疑问保留后续回答，再按剩余容量轮流补充后续句子；不截断命令中的 `./`，不在引号内切句。满足预算时无需模型或密钥。

若各段最少完整句仍超过总预算，才调用一次千问。模型只返回以原 ID 为键的 summaries，以每段预估配额引导简写，同时保留较宽的字符串结构上限，避免供应商强制按字符截断。程序再按完整句验算，舍弃末尾残句；某段没有完整句时仅尝试原稿完整句，仍无法满足预算则失败保留原稿，不自动重试。

压缩大纲或当前分镜旁白可分别选择 scope。标题、段落顺序、来源由程序保留，合格后创建新版本；当前分镜清空，旧版本和已导出视频保留，需重新规划并确认。字数预算不保证最终配音恰好等于目标秒数，也不自动提高语速。语义删减仍需人工核对。

2026-12-04：真实 680 字符 / 90 秒稿由整句规则精简为 441 字符，6 段与来源绑定保留。真实千问压缩曾返回截断句并被拒绝，未覆盖原稿；随后只用原稿完成免费精简，没有再次调用模型。

## 来源文档与任务流转画面

explainer 增加 document / pipeline 模式。document 按旁白时间戳切换来源页，滚动定位并高亮实际原文；源码页逐行展开。pipeline 让概念任务纸张在阶段间移动并展示相应来源。旧 code 布局增加逐字展开与巡视高亮，保留原文约束。

来源页由服务端从固定快照组装，模型只能选择现有 sourceId 和引用范围内行号；路径、URL、原文和格式不接受模型提供。每个讲解点的来源页须绑定其 claim 的 citation。保存、确认、渲染前以及独立 prepare 均检查原文一致性。来源窗口最多 21 行，长行只在显示层限制可见行数，不改存储原文；外部 HTML/命令只显示文本，不执行。

无可用媒体时，模型的 features/flow 规划自动增强为 document/pipeline。已有分镜可使用“文档 / 流程画面增强（免费）”，保留旁白并建立新版本，取消旧确认；旧视频保留。该免费转换只处理已有讲解镜头，文字开场、静态图和真实媒体不被强行替换。模式及原文定位可在编辑器查看，源文本不可编辑。新增画面不调用生成式视频模型。

## 视觉计划兼容性

normalizeVisualPlan 在严格画面 schema 前处理装饰图标与时序偏好：未知字符串图标使用通用文档；无法按顺序匹配旁白的锚点，由程序从真实旁白中按讲解点数量安排，并写入 timingBasis=estimated 和 visualWarnings。motionTiming 不会将这种安排标为精确字词对齐。叙述、claimIds 与素材引用不被修复或放宽。

可选 sources 接受单个合法定位；先检验其归属与行号，再按每个 beat 的 claim 进行分配或自动定位。不存在的来源、越界行号、错误素材仍拒绝。格式失败消息包含字段路径，不展示密钥或整段原始响应。

Orca 两份真实失败响应已免费重放并通过；恢复为待审核的新版本，3 段使用估算切换，未触发配音或渲染。

## 模型引用窗口与倒置行号（2026-12-14）

发送给模型的每个文档包含显式 startLine/endLine，结构化请求对行号设置已发送资料的全局上界；服务端仍按各文档原始可见窗口逐条核验。模型颠倒起止行号时，先确认两端都在本次实际发送范围及快照内，再按升序提取完整原文，并在 warnings 中记录。模型附带引文也必须与该范围逐行一致；未知文档、真实越界或错误引文仍拒绝，不截断引用范围，也不补用未发送内容。

主 README（如根目录 README.md）在同层翻译版本之前采集，避免翻译文件按字典序挤掉主文档。旧失败任务只允许用原始快照和原窗口重放，不能用新采集资料倒补证据。last30days-skill 的两处倒置范围已免费重放恢复；保持人工审核要求。

## 中英文讲解标题宽度

讲解点标签按显示字宽估算限制，而非统一限制为 14 个字符串字符：普通英文约计 1 单位，汉字等宽文字约计 2 单位，组合音标不另占宽度，总上限 28 单位。保留完整英文名称（如 Yahoo Finance需CLI），不自动截断。编辑器与模型规划共用该校验，排版允许长英文词换行；真正超宽或类型错误仍拒绝，并提示字段及原因。

## 批量兼容与失败隔离（2026-12-15）

分析输入在固定的字符预算内按 README、源码、配置和其他文档分配完整行窗口，避免长 README 挤掉全部源码。诊断记录实际发送的文档窗口、提交 SHA 和输入摘要。历史响应仍按原窗口重放，不能用新窗口为旧引用补证。

模型分析逐条严格校验；错误引用或分类的结论整体隔离，不进入大纲。只保留通过原文校验的结论，界面显示 partial 与排除数量。全部失败时阻止后续流程。缺失未知项只补程序定义的采样限制，不补项目功能。完整外层 JSON 代码围栏可移除；不从混杂文本中猜取 JSON。

分镜按已保存镜头 ID 逐镜编译。缺失、重复、规格错误、假来源或错误素材的模型画面整体弃用，替换为程序组装的原文定位画面；无法安全显示原文时采用资料说明画面。合格镜头继续保留，旁白和来源绑定不变。visualQuality / recoveredSceneIds / visualWarnings 明示处理结果；严格 applyCloudVisuals 不放宽来源或素材校验。网络、鉴权、预算错误仍报错，不伪装成成功。

新生成或重写的模型稿超出时长字数预算时，免费尝试整句精简，另存新 revision 并保留原稿。最少完整句仍超预算则保留超长稿，等待用户调整。不会自动追加模型调用，也不会通过加速配音掩盖超长。字幕分段保留英文空格，解析后拼接与旁白一致。

`npm run compat:regression` 是离线检查：复用本机固定快照、已保存分析、历史失败响应，检查不合格画面隔离与旁白/来源不变。报告保存在 storage/compatibility/offline.json；它不代表任意新仓库的真实模型成功率。真实调用的样本与检查结果另记于 COMPATIBILITY_REPORT.md。

大纲阶段：模型返回不可解析 JSON、残缺段落、无效字段或错误引用时，该模型稿整体弃用并私存诊断；使用 evidenceOutline 从已校验分析组装备用稿。可采用足够短的完整分析句，否则采用按类别定义的中性来源阅读说明；不使用失败输出里的事实。fallbackReason 与 evidence-fallback 标识在编辑器显示。它是质量较低的备用稿，需要编辑与审核；不是完整模型稿，也不是修复后的模型原文。严格 validateCloudOutline 保持拒绝错误引用和残句。模型服务连接、鉴权和预算错误不触发该备用路径。
