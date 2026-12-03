# M3 使用说明：大纲、分镜编辑与视频导出

> 2026-12-03 更新：网页现已支持千问脚本与 CosyVoice 整段配音；配置方法见 [国内模型说明](DOMESTIC_MODELS.md)。下文同时保留无需密钥的本机流程。

## 启动

```sh
npm ci
export PATH="$PWD/node_modules/.bin:$PATH"
npm run dev
```

访问 http://127.0.0.1:3000 。端口被占用时，可用 `npm run dev -- --port 3002`。当前网页视频导出依赖 macOS Tingting 本机语音、Chrome、FFmpeg 和 ffprobe；其他系统尚未做完整导出适配。普通本机终端直接启动即可，受限代理运行时可能需要访问系统语音服务和临时浏览器的额外权限。

## 从仓库到视频

1. 在网页输入公开 Python GitHub 仓库，完成 M2 只读分析。
2. 在“视频创作工作台”选择听众和目标时长，点击“生成大纲”。
3. 核对大纲各段标题、讲解与来源，修改后点击“保存大纲”。
4. 点击“生成分镜”，得到文字、代码与流程图等画面。没有图片时不生成虚假的运行截图。
5. 在左侧选择镜头；右侧修改标题、旁白、画面说明和要点。每行旁白最多 30 字，可以用“自动分句”。
6. 如需图片，确认拥有使用权后上传 PNG/JPEG。上传后应用到当前镜头；可编辑图片说明，或改回文字画面。
7. 使用 ↑ / ↓ 调整镜头顺序，再点击“保存分镜”。
8. 勾选脚本与素材确认框，点击“确认当前版本”，再点击“生成视频（本机配音）”。
9. 在“视频输出”查看进度、播放成片、下载 MP4、SRT、脚本和来源。

刷新页面后，URL 中的仓库任务和工作台 ID 可恢复已保存稿件。未保存的浏览器修改不会自动写入磁盘。

## 生成方式与时长

未启用国内模型时，使用有来源的模板生成，不调用付费大模型。启用后，千问依据 M2 证据重写大纲和旁白，仍需人工核对。目的段保留原文摘录，安装命令只展示而不执行，代码从固定版本资料提取；结构图默认是阅读顺序示意，不是仓库实际调用图。

支持初学者、工程师、项目介绍听众，目标 30/60/90 秒；目标会影响段落数量和讲解方式。**实际时长由修改后的旁白与本机配音决定，并非精确时长承诺**。过短或过长时可修改内容后重新导出；不会截断音频或用无意义长停顿凑时长。最多 1200 个旁白字符，超过上限会在确认阶段阻止生成。

本机配音无供应商 API 调用费；不包含电费、硬件成本。网页可通过“国内模型设置”启用千问脚本与 CosyVoice 配音；该部分会产生供应商费用，见 [国内模型说明](DOMESTIC_MODELS.md)。

## 来源与人工修改

每段可展开原始分析和固定提交的文件行号。编辑旁白不会自动改变这些依据，也不能证明新文字与原文语义一致，需自行核对。镜头来源绑定不可移除；代码画面必须保留所引用的原始片段，不能通过接口替换成无来源代码。

上传图片只标为“用户提供”，不自动断言它来自该仓库或证明功能运行成功。请在旁白和说明里准确描述图片的用途。

## 版本、确认和旧视频

- 每次保存大纲或分镜都会增加稿件版本，保留旧文件。
- 修改大纲并保存会清除当前分镜，需要重新生成；旧视频保留。
- 每次修改内容后必须重新确认，旧的确认不会延续到新版本。
- 导出任务固定读取启动时的稿件版本和不可变图片。
- 渲染期间可继续编辑下一版。旧视频完成时只写自己的结果，不改动当前稿件，也不会把新稿自动标成已确认。
- 视频列表明确显示版本；旧版本仍可下载，不冒充当前稿件。
- 语音缓存按文字、声音和语速复用，修改一个镜头后重新导出，其余相同语句可以复用。最终 MP4 仍重新合成，不是视频片段增量编码。

两个窗口同时修改会返回版本冲突，提示重新载入；不会静默覆盖另一窗口的内容。重新载入会舍弃当前浏览器里尚未保存的改动。

## 图片限制

只接受真实 PNG/JPEG 字节，最大 5 MB、输入最多 1600 万像素、单项目最多 12 张。不接受 SVG 或动画。服务端解码、处理方向、缩放到不超过 1920×1080 并转成 PNG，去除原始元数据。每次上传生成新的不可变 ID，不使用用户文件名作为路径。

下载的脚本保留项目内来源和图片的相对路径；它不是独立素材包。请在原项目中复用，或连同所需素材迁移。

## 本地 API

所有接口仅本机使用，继承 M2 的 Host/Origin 校验：

- POST /api/studio：指定已完成的 repositoryJobId 和 options，创建大纲。
- GET /api/studio/:id：读取当前稿件、来源、图片和视频历史。
- PUT /api/studio/:id：保存 outline 或 scenes，必须提供 expectedRevision。
- POST /api/studio/:id：generate / rewrite / approve / render，同样必须提供 expectedRevision；approve 要求 confirmed=true。
- POST /api/studio/:id/assets?revision=N：原始 PNG/JPEG body，并提供 X-Asset-Rights: confirmed。
- GET /api/studio/:id/assets/:assetId：读取规范化图片。
- GET /api/studio/:id/renders/:renderId：视频任务状态。
- GET /api/studio/:id/renders/:renderId/artifact?type=video|subtitles|script|sources|manifest|report：读取输出。

视频支持 HTTP Range，以便浏览器读取元数据和播放。任务 ID 与项目 ID 均校验，输出类型是固定白名单。

## 存储与边界

storage/studio/projects/:id/ 下保存 snapshot.json、analysis.json、head.json、不可变 revisions/、boards/、sources/、assets/ 与 renders/。运行产物不进入版本控制。

这是单进程、本机文件存储实现，写入操作按项目串行，渲染全局同时一个。未实现跨进程锁、数据库事务、队列恢复、远程部署、多用户身份验证、取消与自动重试；这些属于 M4。服务重启后未完成的任务会标为中断，已有稿件和成片仍保留。

## 验证

```sh
npm test
npm run typecheck
npm run build
```

完整联调使用 M2 的真实快照。首次准备时运行：

```sh
npm run repo:analyze -- --url https://github.com/pallets/click --max-files 12 --out storage/repositories/click-m2
npm run repo:analyze -- --url https://github.com/psf/requests --max-files 12 --out storage/repositories/requests-m2
npm run repo:analyze -- --url https://github.com/Textualize/rich --max-files 12 --out storage/repositories/rich-m2
```

已有目录时不覆盖，先复核现有结果，或显式另行准备。审阅后，在 127.0.0.1:3002 启动本机服务，再运行 `npm run studio:smoke`。它复用 M2 已实际采集的 Click、Requests、Rich 快照，在网页编辑 Click，并通过真实本机语音和渲染链路输出四个视频。预计需要数分钟，消耗本机计算资源；无需供应商 API。测试会创建独立项目，不覆盖已有用户稿件。
