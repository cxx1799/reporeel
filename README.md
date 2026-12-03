# RepoReel

把结构化项目资料、真实截图与旁白，制作成有来源依据的技术介绍视频。

## 当前状态

**M1–M3 已接通：GitHub 仓库 → 分析 → 大纲 → 分镜编辑 → 确认 → 1080p 视频。**

网页支持公开 Python 仓库分析、带来源的大纲和分镜、旁白编辑、图片替换、顺序调整、确认与本机导出。已接入阿里云百炼 Qwen Plus 脚本与 CosyVoice v3 Flash 整段配音；在网页“国内模型设置”保存密钥后启用。未配置时保留无需密钥的模板与本机配音。真实付费效果尚待用户配置密钥后验证。数据库、持久化队列与恢复属于 M4。

[国内模型配置](docs/DOMESTIC_MODELS.md) · [工作台使用说明](docs/M3_USAGE.md) · [M3 验收报告](docs/M3_REPORT.md) · [M2 使用说明](docs/M2_USAGE.md) · [M1 报告](docs/M1_REPORT.md)

## 环境

- Node.js 22.12+（npm 安装后项目自带 Node 22 二进制，避免改系统环境）与 npm。
- FFmpeg 和 ffprobe，必须在 PATH 中。
- Chromium/Chrome；macOS 默认使用已安装 Google Chrome。其他路径设置 BROWSER_EXECUTABLE；截图工具也可使用通过 `npx playwright install chromium` 安装的浏览器。
- 示例本机中文配音需要 macOS 的 Tingting 声音。其他系统可配置国内 CosyVoice 配音（需密钥和 FFmpeg）。
- 中文字体：macOS 使用苹方；Linux 需安装 Noto Sans CJK 字体。素材、字体与语音输出的使用须遵守相应授权。

## 安装与检查

```sh
npm ci
export PATH="$PWD/node_modules/.bin:$PATH"
npm run typecheck
npm test
npm run build
```

npm 使用系统 Node 18 时可能给出版本警告；运行源码请使用上述项目 Node。不要升级或改动系统 Node。

## 跑通示例

首次需生成三张自有界面的实际截图。终端一：

```sh
npm run dev
```

终端二（在项目根目录，设置相同 PATH）：

```sh
npm run demo:capture
npm run video:prepare -- --out storage/my-video
npm run video:stills -- --job my-video
npm run video:render -- --job my-video
npm run video:verify -- --job my-video
```

输出：storage/my-video/video.mp4、captions.srt、sources.json、manifest.json、prepare-report.json、render-report.json。public/ 下是渲染用截图与配音。已有非空输出目录不会被覆盖；下次使用新目录名。

## GitHub 仓库分析

```sh
npm run repo:analyze -- --url https://github.com/pallets/click --out storage/repositories/my-click
npm run repo:verify -- --job repositories/my-click
```

也可在本机网页输入公开 GitHub 链接。仅支持 Python 主语言仓库，不运行仓库代码。细节、模型配置和限制见 [M2 使用说明](docs/M2_USAGE.md)。

## 修改内容

编辑 examples/storyboard.json。narration 是短句数组，每条最多 30 字；逐句合成后测量时长，字幕不按字数估算。四种布局为 title、screenshot、code、diagram。所有资源和来源必须位于项目目录内，来源行号会检查。

自定义分镜：

```sh
npm run video:prepare -- --input examples/storyboard.json --out storage/another-video --voice Tingting --rate 185
npm run video:render -- --job another-video
```

默认语音本地合成，无供应商 API 费用；报告不包含电费与硬件成本。目标时长是参考值，最终镜头时长使用实际音频；超过目标时应修改旁白或语速，不截断音频。

国内云端配音按整个镜头合成，使用供应商字词时间戳。设置、费用预留、缓存和命令行用法见 [国内模型配置](docs/DOMESTIC_MODELS.md)。原有 OpenAI 命令行适配器保留作历史可选接口，未在本次验证。

## 开发文档

- [开发计划](docs/DEVELOPMENT_PLAN.md)
- [架构设计](docs/ARCHITECTURE.md)
- [产品范围](docs/PRODUCT.md)
- [任务清单](docs/BACKLOG.md)

## 项目边界

读取经校验的本地分镜和白名单 GitHub 公开资料，不执行输入资料代码。网页仅绑定 127.0.0.1，暂无认证与多用户隔离，不要直接公开部署。示例截图是本项目真实开发预览，流程图为说明示意，不宣称外部项目实际运行。

尚未选择本项目开源许可证；发布前需要明确许可，并单独核对 Remotion 等依赖的商业使用许可、第三方素材授权和语音服务条款。公开代码不意味着所有依赖均适用于任意商业用途。
