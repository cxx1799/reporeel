# 各语言 GitHub 仓库支持

2026-12-03：仓库入口取消 Python 主语言限制。输入 `https://github.com/owner/repository`，通过同一个网页流程读取、审核、大纲、分镜和导出。不需要按语言选择入口；主语言为空的文档仓库同样可以读取。

## 采集与分析

- Python、JavaScript / TypeScript、Go、Rust、Java、Kotlin、C/C++、C#、Ruby、PHP、Swift、Dart、Shell、Haskell 等常见源码会被识别为候选文件。
- 未知后缀、无后缀程序文本也保留候选资格，读取后检查有效 UTF-8 与 NUL 字节，不假定任何文件可执行。
- README（含无后缀和本地化名称）、Markdown / reStructuredText / AsciiDoc 文档、常见配置、构建清单和示例交错采样；纯文档仓库也能生成说明。
- Python 保留原来的语法解析与顶层定义定位。其他源码仅提供真实的“源码节选”，不把正则匹配冒充可靠的顶层 API 解析。没有源码时不虚构代码镜头。
- pyproject.toml 保留既有逻辑；package.json 提取根级 dependencies / engines / scripts 原文，Cargo.toml 与 go.mod 提取依赖节选。其他清单提供配置节选，标注未完整解析。
- 示例目录中的清单不会作为主包配置。monorepo 的嵌套包配置带具体路径，不能被当成整个仓库的完整依赖表。

这些能力提供可追溯资料，不能证明已经理解所有语言的完整架构。启用千问后可据证据写脚本，事实仍需人工核对。

## 大仓库与读取额度

保留单文件 200KB、总文本 2MB、文件数量及两分钟采集时间上限；网页一次采集最多 12 个文件。普通目录先固定提交并读取目录，再选取文本。

递归目录响应过大、GitHub 返回 truncated，或目录超过 5000 项时，改为从根目录优先遍历，最多 20 次目录请求与 5000 个文件项。报告明确标记“不是完整目录”，`coverage.treeComplete=false`。候选与遗漏数量只反映已经枚举的部分，不等于全仓库统计。限额遍历未找到子目录时也不会断言该子目录不存在。

所有来源链接和原始文件都固定到同一 commit SHA；不跟随重定向，不执行仓库、安装、脚本或测试。二进制、敏感文件、依赖目录、构建产物、锁文件和符号链接继续排除。没有可读取文本的仓库会明确失败。

仅支持公开 github.com 仓库首页 URL；私有仓库、GitHub Enterprise、任意网站和仓库子页面 URL 不在这次增量范围。CLI 指定分支使用 `--ref`。支持各语言不代表取消访问权限或容量限制。

## 本次验证

- 55 项测试通过，包括保留 Python 行为、多主语言/纯文档/未知语言采集、JavaScript/TypeScript、Rust、Go、Java 证据与分镜、配置根级引用、二进制过滤、大目录采样及固定提交约束。
- 工作区类型检查与 Next.js 生产构建通过。
- 四个真实公开仓库完成采集 → 快照校验 → 分析与引用校验 → 大纲 → 分镜，各采集 8 个文件：

| 仓库 | 主语言 | 固定提交 |
| --- | --- | --- |
| cxx1799/reporeel | TypeScript | `d6fb4e4235eefa5eb4a240234272a6b35a065d34` |
| BurntSushi/ripgrep | Rust | `3e85c6c148fdce38a99ceeb9d2780dc7b03b4a4f` |
| go-chi/chi | Go | `c64ed7d6635f33a8b2feaff7dcfa55677023ac7d` |
| mdn/beginner-html-site | HTML | `391e2ebcc3aea8f4d29da78e62b8a049123063f2` |

真实 Chrome 验证 TypeScript 仓库从网页导入、完成分析、生成大纲及代码分镜，390px 布局无横向溢出。纯文档与未知语言、大目录降级使用模拟响应验证。

本次没有执行输入仓库，没有调用付费模型，也没有为以上各语言重新渲染完整视频；验证范围到生成兼容既有视频协议的分镜。采集不拒绝语言，不等于所有语言都已实测或具备专用语法解析。
