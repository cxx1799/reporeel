# RepoReel M1 验收报告

验收日期：2026-12-02。状态：**M0 工程检查与 M1 本地视频链路已完成**。

## 成果

手写分镜 + 三张自有网页真实截图 + macOS 中文语音 → 7 镜头、四种布局的技术介绍短片。

| 项目 | 实测结果 |
|---|---|
| 成片时长 | 68.608 秒（分镜时间轴 68.600 秒，AAC 封装有毫秒级尾差） |
| 画面 | 1920 × 1080，30 FPS，H.264 |
| 音轨 | AAC，中文 Tingting 本机配音 |
| 像素格式 | yuvj420p，full-range 4:2:0；不是 4:4:4 |
| 视频体积 | 4.92 MiB |
| 语音与素材准备 | 19.60 秒 |
| 渲染与输出验证 | 159.13 秒 |
| Node 进程采样峰值 RSS | 364.41 MiB |
| macOS time 报告 maximum RSS | 680.86 MiB |
| 供应商 API 费用 | 0 美元，本机语音；不含电费和硬件成本 |
| 镜头 / 字幕条数 | 7 / 20 |

内存口径：Node 采样值和系统 time 指标分别保留；不能将其中任何一个解释为所有 Chromium 子进程同时占用内存之和。原始记录位于 storage/m1/render-resources.txt。

## 已交付能力

- Zod 分镜协议与引用校验，来源越界、截图缺失、重复 ID、过长代码行会被拒绝。
- title、screenshot、code、diagram 四种模板，渐入、流程节点动画与镜头进度条。
- 语音供应商接口；已实际验证 macOS say，按文本、声音、语速缓存。
- 每条字幕独立合成并测量音频，向上对齐 30 FPS 帧边界，音频补齐后再拼接，避免逐句累计漂移。
- MP4、独立 SRT、来源清单、分镜 manifest 和制作报告。
- 命令行准备、关键帧、渲染、完整媒体验证四个步骤。
- 三页签的真实网页开发预览及自动截图命令。
- 已生成 package-lock.json，Node 22.12+，Remotion 各核心包统一 4.0.548。

## 验证证据

- npm run build：生产构建通过。
- npm run typecheck：网页与视频包通过。
- npm test：6 项通过，覆盖来源 ID、缺失素材、重复镜头、音频帧舍入/SRT 及目录穿越。
- npm run video:verify -- --job m1：通过；实际完整解码，检查视频/音频、分辨率、帧率、像素格式、镜头连续性、逐句时间与 SRT 一致性。
- 已目视检查全部七张关键帧：中文无缺字，代码和主要文字可读，字幕没有与画面内容重叠；截图内的细小正文用于展示界面，不是讲解阅读重点。
- 音轨非空；峰值音量 -5.9 dB，无数字削波。对齐通过程序验证，尚未进行独立听众的发音自然度评估。

## 输出位置

- storage/m1/video.mp4
- storage/m1/captions.srt
- storage/m1/sources.json
- storage/m1/manifest.json
- storage/m1/prepare-report.json
- storage/m1/render-report.json
- storage/m1/verification.json
- storage/m1/stills/*.png

上述 storage 文件默认不进入版本控制。examples/assets/*.png 是项目自有界面的真实截图，可用于复现演示。

## 复现

```sh
npm ci
export PATH="$PWD/node_modules/.bin:$PATH"
npm run dev
# 另开终端，项目根目录：
npm run demo:capture
npm run video:prepare -- --out storage/my-video
npm run video:stills -- --job my-video
npm run video:render -- --job my-video
npm run video:verify -- --job my-video
```

需要 FFmpeg/ffprobe、Google Chrome、中文字体和 macOS Tingting 声音。开发工具受限环境运行时，macOS 语音服务和 Chrome 可能需要额外执行权限；本次已获准使用它们。安装到普通本机终端不需要改变系统 Node。

## 已知边界

- 当前分镜手写、截图来自本项目；没有声称自动读取 GitHub 或运行外部项目。
- 可编辑是指修改 JSON 后重新导出；网页分镜编辑器属于 M3。
- OpenAI TTS 适配器已实现，需显式允许付费，未使用真实付费调用验证；本次验收只依赖本机配音。
- 音频句内不做逐字高亮，字幕以短句为单位；过长输入先由 schema 拒绝。
- 自动任务重试、队列、断点恢复和多用户权限属于 M4；失败后用新输出目录重跑，现有成品不会被覆盖。
- Windows/Linux、其他浏览器和播放器尚未做兼容性实测。
- 公开发布前仍须确定项目许可证，核对 Remotion、素材和语音服务的使用条款。

## 下个里程碑

M2：只读采集公开 Python 仓库，固定 commit SHA，建立来源行号与可审核的项目说明。暂不提前做自动录屏、任意网页抓取和自由时间轴。
