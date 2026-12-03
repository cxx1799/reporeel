# M2 使用说明：GitHub 仓库读取与分析

> 当前默认：百炼云端语义理解，需配置密钥；离线提取仅显式选择 `--provider extractive`。

## 网页使用

在项目根目录安装依赖并启动：

```sh
npm ci
export PATH="$PWD/node_modules/.bin:$PATH"
npm run dev
```

访问 http://127.0.0.1:3000 。如果 3000 已占用，使用 `npm run dev -- --port 3001`。在“公开 GitHub 仓库链接”中填写仓库首页，点击“千问读取并分析（付费）”。页面显示进度、固定提交、事实摘录、推断、未知项和可展开原文，支持下载 Markdown。任务 ID 保存在页面 URL，刷新后恢复结果；如果本机服务在采集中重启，则明确报告任务中断，需要重新提交。

网页先只读采集最多 12 个文件，再调用百炼 Qwen Plus 完成语义理解，并校验逐行引用。需先通过网页国内模型设置保存并启用北京地域密钥（工作空间 ID 可选）；没有配置不启动新分析，也不回退到 extractive。

## 命令行

```sh
npm run repo:analyze -- --url https://github.com/pallets/click --allow-model-call --out storage/repositories/my-click
npm run repo:verify -- --job repositories/my-click
```

常用参数：

- `--ref`：分支、标签或提交 SHA；开始采集时解析为固定 SHA，所有文件使用该 SHA。
- `--subdir`：只采集某个相对子目录。不支持 `..`、绝对目录或目录穿越。
- `--max-files`：默认 18，范围 1–100。
- `--max-total-bytes`：默认和硬上限均为 2,000,000 字节；单文件硬上限 200,000 字节。
- `--out`：项目 storage/ 下的新目录。非空目录不会被覆盖。

输出：

- snapshot.json：仓库固定版本、选中文本、行数、哈希、文件 URL、采集限制和遗漏原因。
- analysis.json：结构化事实/推断/未知项及逐条引用。
- analysis.md：可阅读和审核的报告，外部内容作为文本转义。
- report.json：耗时、文件量、分析模式和费用说明。
- verification.json：执行 repo:verify 后产生，验证哈希、上限、固定版本和逐行引文。

GITHUB_TOKEN 可通过服务端环境变量提供，以改善公开 API 额度；令牌仅发送到 api.github.com，不发送到原始文件域名。即使令牌允许访问私有仓库，本版也拒绝采集私有仓库。

## 分析模式

### bailian（默认）

复用网页保存的北京地域配置，调用 Qwen Plus；输入最多 16,000 个带行号字符，并对含元信息与提示的输入检查 60KB 字节上限，输出最多 5000 token。调用前按配置检查费用预留，缺少配置或预算不足不调用模型。


### extractive（显式离线诊断，非网页默认）

自动摘取 README 项目说明、常见生态的命令示例与配置。Python 保留顶层定义解析；package.json、Cargo.toml、go.mod 提供有原文依据的配置/依赖摘录。其他语言保留源码节选，不假装有通用语法解析器，并给出受限的目录结构观察。保留原文语言，**不冒充大模型语义理解或完整代码架构分析**。示例配置不混入主项目依赖。不运行任何仓库代码、安装或测试。

### openai-compatible（可选模型接口）

服务端环境设置 MODEL_NAME、MODEL_API_KEY 和可选 MODEL_BASE_URL，兼容 Chat Completions JSON 输出。默认服务 URL 为 https://api.openai.com/v1 。本机兼容服务可使用 localhost/127.0.0.1 的 HTTP 地址。远程服务要求 HTTPS。

```sh
npm run repo:analyze -- --url https://github.com/pallets/click --provider openai-compatible --allow-model-call --out storage/repositories/click-model
```

外部模型会收到公开仓库的选定资料：最多 60,000 个带行号字符，输出请求上限 5,000 tokens。输入、输出额度不是金额上限；请自行确认供应商价格。费用报告为 null，不能当成免费。模型错误不自动重试。CLI 不自动加载 .env，请通过进程环境配置。不要将密钥放在 URL、分镜或代码中。

系统提示将仓库内容设为不可信数据；不授予模型工具、代码执行或文件访问权限。返回的每个结论必须包含原文完整行引文，校验资料 ID、行号和引用原文，并拒绝引用没有发送给模型的内容。**引文校验不能证明语义推断一定正确，结果仍需人工审核。**

当前没有配置模型密钥，本次只验证了模拟服务下的成功、错误及引用校验；尚未实际调用付费模型或验证各家服务兼容性。

## 本地接口

- POST /api/repositories，JSON `{ "url": "https://github.com/owner/repo" }`，返回 202 与任务 ID。
- GET /api/repositories/:id，返回任务状态及完成后的结果。
- GET /api/repositories/:id?format=markdown，下载报告。

本机开发服务一次分析一个仓库，拒绝非本机 Host 和跨源浏览器请求。文件状态持久化，但执行器是进程内的临时实现，**不支持 serverless、多进程共享调度或重启后继续执行**；M4 再替换为 Redis/BullMQ。不要把当前服务直接公开部署。

## 限制

支持任意主语言以及未标注主语言的公开 GitHub 仓库，不支持 GitLab、官网、API 网站或分支网页 URL；分支通过 --ref 指定。普通仓库读取完整目录后采样文件；大于 5000 项、返回 truncated 或完整目录响应过大时，从根目录限额遍历，最多 20 次目录请求和 5000 个文件项，明确标记目录不完整。过滤依赖、构建产物、测试、敏感配置、二进制和符号链接；README、配置、文档、示例与源码交错采样，避免小预算只读文档。遗漏不代表文件不存在，也不代表未发现依赖的项目没有依赖。

原始文本存储在本地 storage/ 中。分析只反映采样资料；Python 顶层定义使用语法解析器定位，遇到未识别语法会提示不完整；其他语言按原文展示源码片段，不推断公共 API 或调用关系；不提供调用图、运行正确性或安全审计结论。

## 测试

```sh
npm test
npm run typecheck
npm run build
```

网页真实联调：先启动生产或开发服务在 127.0.0.1:3001，然后 `npm run repo:smoke`。需要 Chrome，会只读访问一个公开 Click 仓库并保存本机截图。测试覆盖输入拒绝、引用、筛选、下载、手机布局、URL 结果恢复及本机 API 边界。
