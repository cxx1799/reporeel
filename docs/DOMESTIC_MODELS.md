# 国内付费脚本与配音

实现日期：2026-12-03。默认国内供应商为阿里云百炼北京地域：Qwen Plus 理解仓库、生成大纲/旁白及规划分镜，CosyVoice v3 Flash 合成中文语音。仓库资料仍由程序按固定提交采集；模型直接返回有原文引证的分析，再完成脚本与视觉规划，不运行仓库。

## 本机配置

1. 启动网页，展开页面上方“国内模型设置 → 配置国内付费模型”。
2. 在 [百炼控制台](https://bailian.console.aliyun.com/) 创建北京地域 API Key，并开通 Qwen Plus、CosyVoice v3 Flash 的模型调用权限。工作空间 ID 为可选项；没有就留空，不要填写账号 UID 或工作空间名称。
3. 将 Key 填入本机网页；工作空间 ID 可留空。选择龙安阳男声或龙小淳女声，设置语速（默认 1.03）和每次任务费用上限（默认 1 元）。勾选启用，再保存。
4. 导入仓库后点“生成大纲（千问 · 付费）”。已有项目点“用千问重写大纲（付费）”。生成后核对来源与事实，点击“生成分镜（千问 · 付费）”并编辑分镜，确认当前版本，再点“生成视频（云端配音 · 付费）”。

设置保存成功只表示本机配置格式通过，不表示远端密钥和权限已验证。首次分析或生成时才调用服务。没有密钥不会伪造模型结果。关闭云服务后可查看旧稿和已有视频；新的分析、创作和配音会被阻止，不会切换回本地方案。

> 当前默认流程的替换范围和本地保留项见 [云端主流程](CLOUD_PIPELINE.md)。

## 生成方式

脚本要求具体痛点、项目机制、可核对的用法和适用边界；旁白与画面说明分别生成。避免每段重复“固定版本、未运行”等制作说明，这些仍在页脚和来源中保留。每段内容绑定现有 claimIds，代码镜头必须引用 API 类证据，模型只能提供结构化 JSON，不能生成可执行 JSX 或修改原始代码。

重写会新增不可变 revision、清除旧确认，并要求重新生成分镜。旧视频保留。重写会替换当前大纲和分镜草稿，已有修改保存在旧 revision 文件中。

配音按整个镜头提交一次，保留句间语气，不按每条字幕单独请求。通过 HTTP SSE 接收 24kHz PCM 和字词时间戳，转成 48kHz WAV。字幕按真实字词时间戳分组，空隙延续上一条，整段音频只在末尾补齐帧边界。若缺少时间戳、音频不完整或时间戳越界，明确失败，不按字数猜时间。下载字幕可能采用供应商返回的发音规范化文本（如数字读法），需听审成片。

声音缓存包含模型、文本、音色、语速和账号指纹；换声音或语速会重新合成。脚本或语音调用失败不自动切回本地结果，也不自动重试计费。

## 费用与密钥

参考北京公共模型列表价（2026-12-03）：Qwen Plus 输入 0.8 元/百万 token，非思考输出 2 元/百万 token；CosyVoice v3 Flash 1 元/万字符。服务端固定模型和北京 endpoint，不允许浏览器提交任意服务地址。使用 UTF-8 字节数保守计输入上界、大纲与分镜最多输出 4000 token、仓库理解最多输出 5000 token，并预留双倍估算费用；语音总旁白最多 1200 字符。价格可能变化，双倍预留不是供应商账单的硬性限额。

仓库语义分析、大纲生成/重写、视觉分镜规划和一次视频的整批配音分别视为一个任务。每次任务检查设置中的金额上限（0.05–10 元），超过即拒绝发起。计费阶段跨网页与 worker 使用同一文件锁，一次只允许一个付费阶段。成功与失败均保留费用预留记录，失败记录为 uncertain（超时或处理失败可能已经计费）。缓存命中无需调用，但仍按整批最大费用检查预算。费用记录不是实扣账单；服务商控制台是实扣依据。

Key 只保存在 storage/private/cloud.json，目录权限 0700、文件权限 0600，属于 gitignore 的 storage/。状态 API 只返回 hasKey，不返回 Key。留空保存保留旧 Key，删除按钮清除配置。Key 不写入分镜、下载结果或浏览器本地存储。运行中的语音任务将配置快照通过子进程环境传递，避免途中修改设置改变声音。

若进程在付费阶段被强制终止，锁会保守保留。先确认没有相关网页/worker 进程运行，并在阿里云核对该次调用与费用，再手动删除 storage/private/paid.lock 空目录，重启服务；不要在调用中删除锁。

## 命令行

在网页保存配置后，可以复用同一配置：

```sh
export PATH="$PWD/node_modules/.bin:$PATH"
npm run video:prepare -- --input examples/storyboard.json --tts cosyvoice --allow-paid-tts --out storage/new-cloud-video
npm run video:render -- --job new-cloud-video
npm run video:verify -- --job new-cloud-video
```

不要在聊天中发送密钥。没有真实密钥时，只能验证模拟协议和本机流程，不能声称已生成真实付费样片。

## 官方参考

- [千问 OpenAI 兼容接口](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions)
- [CosyVoice HTTP/SSE API](https://help.aliyun.com/en/model-studio/cosyvoice-tts-http-api)
- [音色与时间戳支持](https://help.aliyun.com/en/model-studio/cosyvoice-voice-list)
- [百炼模型价格](https://help.aliyun.com/zh/model-studio/model-pricing)

## 仅使用 Key

没有工作空间 ID 时使用北京公共域名 `https://dashscope.aliyuncs.com`：文本为 `/compatible-mode/v1/chat/completions`，语音为 `/api/v1/services/audio/tts/SpeechSynthesizer`。填写 ID 后仍使用对应北京工作空间专属域名。不会将密钥自动重试到其他地域或任意地址。

参考：[百炼 Base URL 总览](https://help.aliyun.com/zh/model-studio/base-url)、[北京接入域名](https://help.aliyun.com/zh/model-studio/beijing-access-information)。不同地域或套餐的 Key 可能有不同接口权限；当前配置适用于北京地域标准模型服务。

## 超长旁白处理

“一键压缩旁白（优先免费）”先按完整句精简已保存的超长稿，无需模型或密钥。只有本地整句方案无法满足预算时，才在现有单次预算检查下调用一次千问；失败不自动重试。程序保留来源并验算字数、完整句，通过后另存版本。

此操作不会调用配音或渲染；修改后的旁白下次导出通常需要重新配音。原稿和旧视频保留，需核对新稿、重新生成分镜并确认。自动删减不等于语义核验，请检查核心信息和条件是否仍充分。
