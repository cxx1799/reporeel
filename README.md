<div align="center">

# RepoReel

### 让好项目，被看懂。

把 GitHub 仓库变成**有来源、能修改、带中文旁白的技术介绍视频**。

Turn GitHub repositories into source-backed technical explainer videos.

![Stage: Early Preview](https://img.shields.io/badge/stage-early_preview-b8ed79?style=flat-square)
![Output: 1080p MP4](https://img.shields.io/badge/output-1080p_MP4-8db7ff?style=flat-square)
![Input: Public GitHub Repos](https://img.shields.io/badge/input-public_GitHub_repos-f0ca72?style=flat-square)

[效果展示](#效果展示) · [快速开始](#快速开始) · [使用教程](#使用教程) · [国内模型配置](docs/DOMESTIC_MODELS.md) · [反馈建议](https://github.com/cxx1799/reporeel/issues)

</div>

代码写好了，介绍项目时却还要整理文档、写讲稿、做画面、录配音。RepoReel 把这些工作连成一条可编辑的制作流程：

**GitHub 链接 → 来源分析 → 大纲与旁白 → 分镜编辑 → 确认 → MP4 + 字幕 + 来源记录**

适合给自己的开源项目做介绍、准备技术分享，或把一个值得推荐的开发工具讲给同事听。

> **当前是早期预览版。** 已跑通公开 GitHub 仓库到 1080p 视频的本机流程，仓库采集不限制主语言，支持中文旁白和 16:9 画面。仓库理解、大纲、分镜规划与配音默认使用国内云端模型，需先配置百炼密钥。完整导出已在 macOS 验证；已使用真实百炼 Key 验证千问分析、大纲、分镜与 CosyVoice 配音，并导出 24.64 秒样片；验证包含格式兼容修复、真实响应复核和人工校稿，模型输出仍需审核。[查看云端验证记录](docs/CLOUD_VALIDATION_REPORT.md)。

## 效果展示

### 从分镜到成片

![RepoReel 实际导出视频的无声节选，展示开场、截图、代码和流程图四种布局](docs/assets/render-preview.gif)

*以上为 M1 实际导出样片的 12 秒无声节选，按镜头拼接；原片为 68.6 秒，使用本机中文配音。素材展示 RepoReel 自身的界面与制作流程，不是外部项目的运行录屏，也不代表云端配音效果。*

### 在网页里修改你的故事

![RepoReel 当前视频工作台：镜头列表、静态预览、标题与旁白编辑](docs/assets/studio.png)

*工作台界面实拍（保留的早期模板稿）：选择镜头、修改旁白、调整画面，再确认并导出。示例基于 Click 的固定提交资料，画面预览不等于运行演示。*

已经完成 **Click、Requests、Rich 三个公开仓库、四个成功视频版本**的端到端验证。M3 样片实际约 48–51 秒，均为 1920×1080 / 30 FPS，并通过完整解码和字幕时间轴检查。目标时长是参考值，实际时长随旁白变化。[查看验证记录 →](docs/M3_REPORT.md)

## 可以做什么

| 能力 | 你能得到什么 |
| --- | --- |
| **读取各语言公开仓库** | 固定 commit SHA 后采集 README、配置和部分源码，由千问理解并逐条核对引文；不运行输入仓库 |
| **让讲解有依据** | 查看文件、行号和原文引用，区分事实、推断与未知项 |
| **生成中文脚本** | 千问直接生成口语大纲、旁白与画面说明，不再先创建模板稿 |
| **仓库配色** | 从样式、Logo 和截图提取主色，统一背景、卡片、字幕和预览；保留配色出处 |
| **仓库素材** | 自动收集固定提交中的截图、GIF/WebP 动画、MP4/WebM；按文档引用核对归属，第三方/归属不明素材不自动选用 |
| **讲解动效** | 从旁白生成关键词揭示、流程流动与能力动效，按字词时间戳切换，并在同一镜头穿插真实素材；[使用说明](docs/MOTION_EXPLAINERS.md) |
| **编辑分镜** | 模型规划讲解动效、截图/演示、文字、代码和示意图布局；可修改旁白、替换素材并调整镜头顺序 |
| **选择中文配音** | CosyVoice 整段合成，支持男声、女声和语速设置；不自动回退到本机语音 |
| **导出可复用结果** | 1080p MP4、SRT 字幕、脚本与来源记录，方便发布和复核 |
| **保留每次修改** | 修改产生新版本；旧视频保留，旧渲染任务不会覆盖新稿 |

**来源与脚本一起交付。** 核心结论附带固定版本的资料引用，代码画面保留真实源码片段。引用检查不能替代事实审核，修改后的旁白仍需你确认。

## 快速开始

### 1. 准备环境

| 依赖 | 要求 |
| --- | --- |
| Node.js | **22.12+**，以及 npm |
| FFmpeg | `ffmpeg` 与 `ffprobe` 可从终端调用 |
| 浏览器 | Google Chrome / Chromium；macOS 默认查找已安装的 Google Chrome |
| 云端模型 | 阿里云百炼北京地域 API Key（工作空间 ID 可选），以及 Qwen Plus / CosyVoice 调用权限 |

macOS 已安装 Homebrew 时，可用 `brew install ffmpeg` 安装 FFmpeg。当前不需要 PostgreSQL、Redis 或 Docker。

### 2. 安装并启动

```sh
git clone https://github.com/cxx1799/reporeel.git
cd reporeel
npm ci
export PATH="$PWD/node_modules/.bin:$PATH"
npm run dev
```

打开 **[http://127.0.0.1:3000](http://127.0.0.1:3000)**。

`PATH` 设置让后续命令使用项目自带的 Node 22。端口被占用时，运行 `npm run dev -- --port 3002`，再访问对应端口。完整视频流程目前以 macOS 为验证基准，Windows / Linux 尚未完成端到端验证。

### 3. 配置模型，再开始制作

展开页面上方 **“国内模型设置”**，填写百炼北京地域 API Key（工作空间 ID 可留空），选择音色、语速及单次任务费用上限，勾选启用并保存。密钥只在本机服务端保存。

然后导入仓库，依次生成分析、大纲和分镜，审核后生成视频。**仓库理解、大纲、分镜规划和配音分别可能产生 API 费用**；缺少密钥时会提示配置，失败不自动切回模板或本机声音。

软件仍在本机运行：GitHub 采集、来源校验、文件保存、图片规范化和 Remotion / FFmpeg 编码继续由程序完成。大模型负责理解与创作，不替代这些基础处理。[哪些环节改为云端 →](docs/CLOUD_PIPELINE.md)

## 使用教程

### 从 GitHub 链接生成视频

1. **导入仓库**：在网页输入任意主语言的公开仓库，例如 `https://github.com/pallets/click`，点击“千问读取并分析（付费）”。
2. **检查资料**：查看用途、安装示例、依赖和源码观察，展开原文引用核对。
3. **生成大纲**：在“视频创作工作台”选择听众和 30 / 60 / 90 秒目标；调用千问生成大纲，修改后保存。
4. **生成分镜**：调用千问规划画面，然后选择镜头，修改标题、旁白、画面说明和要点。旁白每行最多 30 字，可用“自动分句”整理。
已有分镜可点击“升级为讲解动效（千问 · 付费）”，保持旁白、生成新视觉版本；核对锚点后重新确认导出。

5. **加入素材**：工作台自动收集仓库截图与 GIF/视频，模型生成分镜时可直接选用；先预览、核对授权，也可手动替换或上传 PNG/JPEG。旧项目点击“重新收集仓库素材”。[素材限制 →](docs/REPOSITORY_MEDIA.md) · [自动配色 →](docs/REPOSITORY_THEMES.md)
6. **确认并导出**：核对脚本与素材，勾选确认框，点击“确认当前版本”，再生成视频。
7. **下载结果**：在“视频输出”播放成片，下载 MP4、字幕、脚本和来源。修改后可生成下一版，已有视频保留。

大纲超出目标字数时会保留在编辑器，可免费修改或调整目标时长；进入后续付费步骤前须符合预算。

如果需要细调，可以从一句旁白或一张图片开始，不必重做整个项目。[完整工作台说明 →](docs/M3_USAGE.md)

### 模型与费用配置

展开网页上方的 **“国内模型设置 → 配置国内付费模型”**：

1. 在[阿里云百炼控制台](https://bailian.console.aliyun.com/)准备**北京地域 API Key（工作空间 ID 可选）**，并开通对应模型权限。
2. 在本机页面填写配置，选择声音、语速和单次任务费用上限，勾选启用并保存。
3. 新项目点击“生成大纲（千问 · 付费）”；已有项目点击“用千问重写大纲（付费）”。
4. 核对大纲、生成分镜并确认，点击“生成视频（云端配音 · 付费）”。

| 环节 | 接入模型 | 生成方式 |
| --- | --- | --- |
| 仓库理解 | Qwen Plus | 阅读固定版本资料，返回带逐行引文的项目分析 |
| 分镜规划 | Qwen Plus | 选择布局、画面短句、概念图节点与源码高亮，保留已保存旁白 |
| 脚本 | Qwen Plus | 基于已有证据生成结构化大纲、口语旁白与短画面说明 |
| 配音 | CosyVoice v3 Flash | 整个镜头一次合成，用供应商字词时间戳安排字幕 |

密钥仅保存在本机服务端，不放进分镜或下载结果。每个付费任务先检查费用预留上限；失败不自动重试。重写会创建新版本，并要求重新生成分镜和确认。[费用、配置与缓存说明 →](docs/DOMESTIC_MODELS.md)

### 命令行分析仓库

```sh
npm run repo:analyze -- --url https://github.com/pallets/click --allow-model-call --out storage/repositories/my-click
npm run repo:verify -- --job repositories/my-click
```

这一步导出固定版本资料与分析结果；网页负责后续大纲、分镜编辑和视频生成。[仓库分析说明 →](docs/M2_USAGE.md)

支持 TypeScript / JavaScript、Python、Go、Rust、Java、C/C++ 等语言，未知语言也可读取合规文本；这不代表每种语言都有语法级解析器。[采集范围与语言处理说明 →](docs/MULTILANGUAGE.md)

## 当前范围与常见问题

<details>
<summary><strong>支持任意网站、任意语言仓库或私有仓库吗？</strong></summary>

当前支持 github.com 的公开仓库首页链接，不按主要编程语言拒绝仓库；也支持无主语言的纯文档仓库。常见清单提供专门提取，其他语言以说明、配置和源码节选为依据。大仓库按请求和文件额度采样，并明确显示不完整范围。任意网页、API 文档、私有仓库和大型 monorepo 全量分析尚未实现。输入资料只读，不执行其中代码或指令。

</details>

<details>
<summary><strong>能直接生成真实产品演示或精确 60 秒的视频吗？</strong></summary>

当前提供固定布局的技术介绍视频，不会自动运行外部项目、录屏或伪造运行截图。目标时长会影响脚本策略，最终时长取决于旁白和语速，不是精确时长承诺。

</details>

<details>
<summary><strong>需要付费 API 吗？能直接部署成在线服务吗？</strong></summary>

当前网页主流程需要百炼密钥，仓库理解、脚本、分镜与配音均使用云端模型，按供应商规则计费。离线规则工具仅保留作显式开发诊断，不是网页的自动回退方案。当前是监听 127.0.0.1 的单用户工具，尚未完成公网认证、多人隔离和持久化队列，不提供一键在线托管承诺。

</details>

<details>
<summary><strong>渲染失败或找不到浏览器怎么办？</strong></summary>

先运行 `ffmpeg -version` 和 `ffprobe -version` 检查依赖。默认浏览器路径为 macOS 的 Google Chrome；其他安装位置可设置 `BROWSER_EXECUTABLE` 为浏览器可执行文件的绝对路径。缺少云端模型配置时，先检查百炼北京地域工作空间、密钥和模型权限。保留已有稿件，换新输出目录重试；付费失败先核对供应商账单。

</details>

## 开发与路线图

```sh
npm test
npm run typecheck
npm run build
```

技术栈：**Next.js · React · TypeScript · Zod · Remotion · FFmpeg**。当前以文件保存项目状态。

- [x] 本机视频渲染、中文配音与字幕
- [x] 各语言公开仓库采集、固定版本来源与分析
- [x] 大纲、分镜编辑、素材上传与版本确认
- [x] 仓库截图/演示自动采集，模型选用与动态播放
- [x] 云端仓库理解、大纲、分镜规划与整段配音，分阶段费用预留检查
- [ ] 持久化队列、重启恢复、取消与更完整的任务治理
- [ ] 跨平台端到端验证、更多示例与真实用户试用

[开发计划](docs/DEVELOPMENT_PLAN.md) · [架构](docs/ARCHITECTURE.md) · [功能边界](docs/PRODUCT.md) · [演示素材说明](docs/assets/README.md)

## 一起改进

欢迎[提交 Issue](https://github.com/cxx1799/reporeel/issues)，告诉我们你想介绍哪个项目、在哪一步遇到问题、希望成片如何改进。也欢迎针对问题提交小范围 PR。

如果 RepoReel 能帮你讲清楚一个好项目，欢迎 **[点一个 Star ⭐](https://github.com/cxx1799/reporeel)**，关注后续进展。

### 许可状态

源码已公开，项目尚未选定开源许可证。使用与分发前请确认项目及 Remotion 等依赖、第三方资料、素材与语音服务的适用许可。
