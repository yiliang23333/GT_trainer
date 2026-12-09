# 项目交接 / Handoff

更新：2026-12-09。主开发环境为当前 Copilot 工作区；另一设备可由 MiniMax Code 或其他 AI 接手。本文件记录可核实状态，**每次工作结束必须更新，并同步 FILE_INDEX**。

## 1. 当前进展 / Current State

- **Phase 0 进行中；仅有文档与 `.gitignore`，无应用代码。** 文档骨架与自检已完成；设备 spike 未开始，提交/推送状态见下方。
- 已确认 Web/PWA 优先、暂不使用 TestFlight、iPhone Safari 添加到主屏幕；中文/英文界面。
- 已确认核心 MVP：指板、音阶/指型、三/七和弦构建、调内进行、双向听辨、真实弹奏反馈、原创风格乐句；音色/Loop/录音只做少量。
- 已记录选型与两个 ADR；内容 JSON 只有 Markdown 草案，架构/目录/命令均未实现。
- 研究材料区分外部参考与未核实内容；延迟数字不是项目实测，2027 SDK 截止日期仍待核实。
- 项目尚无 LICENSE、依赖、lockfile、CI、部署或运行演示；没有测量用户设备。

## 2. 进行中与阻塞 / In Progress & Blockers

| 项目 | 状态 |
|---|---|
| 文档自检 | 已完成：文件范围、链接、索引、JSON、Markdown 与 Mermaid 渲染检查通过 |
| 提交 / 推送 | 本地首次提交成功；推送失败（HTTP 403，实际凭据并非目标个人账号），本地提交保留 |
| MacBook 型号 / macOS | TODO：用户未提供 |
| Mac 声卡型号 | TODO：可能是 PreSonus，未确认，不据此选驱动 |
| 手机接口 | 尚未购买；先用内置麦克风试验 |
| 项目 LICENSE | TODO：暂不添加，待用户决定 |
| 设备 spike | 尚未开始，需设备资料及单独实现任务 |

本轮 Git 目标是个人仓库 `yiliang23333/GT_trainer` 的 `main`，用户已要求本次文档提交后直接推送；该授权不自动延伸到未来每次工作。不创建 PR、不切新分支。

## 3. 下一步 / Next Steps

1. 用户在本机运行 `git credential-manager github login`，选择 `yiliang23333` 登录，再执行 `git push -u origin main`；不要让 AI 索取密码/Token。远程尚未收到本轮文档，不把本地提交等同于交付到其他设备。
2. 收集具体 MacBook/macOS 和声卡型号；无需先买手机接口。
3. 在另行授权的 Phase 0 spike 中验证 iPhone Safari 输入/识别和 Intel Mac Chrome + 声卡监听，记录条件、结果和失败情况，再确定验收阈值。
4. 用户确认开始实现后进入 Phase 1：建立已选脚手架、理论与 JSON 边界、zh/en、PWA/Pages、测试和 FILE_INDEX 生成/CI 检查。

不要因为接手环境有 AI 自动执行能力就跳过“先考虑清楚、不写代码”的当前范围。

## 4. 换设备 / 换 AI 清单

### 取得仓库 / Clone

仓库地址：<https://github.com/yiliang23333/GT_trainer.git>。公共仓库 clone 通常无需认证；推送必须使用拥有写入权限的个人账号。Git Credential Manager 已安装时，可在本机交互登录：

```powershell
git credential-manager github login
git clone https://github.com/yiliang23333/GT_trainer.git
Set-Location .\GT_trainer
git config --local user.name "yiliang23333"
git config --local user.email "yiliang23333@users.noreply.github.com"
git status --short --branch
git log -1 --oneline
```

登录时选择个人账号 `yiliang23333`。不要向 AI 提供密码/Token，不写入仓库或命令历史。新设备若没有 Credential Manager，先按官方安装说明配置：[Git Credential Manager](https://github.com/git-ecosystem/git-credential-manager)。

原工作区已配置 `credential.username=yiliang23333`，不要更改；上面的作者信息只影响当前仓库，不使用 `--global`。作者信息不是认证凭据。

如果本轮尚未成功推送，其他设备 clone 不会得到本地文档提交。先由拥有本地提交的设备完成推送，不能把空远程误判为文档丢失。

### 阅读和核对 / Read & Verify

- 按 [AGENTS](../AGENTS.md) → [HANDOFF](HANDOFF.md) → [ROADMAP](ROADMAP.md) → [ARCHITECTURE](ARCHITECTURE.md) → [相关 ADR](decisions/ADR-0001-web-first.md) / [技术栈 ADR](decisions/ADR-0002-tech-stack.md) 阅读。
- 依据 [FILE INDEX](FILE_INDEX.md) 确认文件，不创建“计划中”目录当作已批准任务。
- 查看当前分支、工作区改动和最新提交，保留用户未提交内容；不要自动重置、覆盖或换分支。
- 现在没有 package.json，不能运行 npm 开发/测试/构建命令；[AGENTS](../AGENTS.md) 中命令在 Phase 1 建立后才生效。
- 新 AI 应先明确任务、阶段和验收；未知事实写 TODO，不从旧聊天猜测设备/许可/测试结果。
- 每次工作结束更新本文件和 FILE_INDEX；涉及选型、版权、命令、目录变化时同步相关文档。

### 推送失败 / Push Failure

若实际发生认证失败或需要交互登录，保留本地提交，不反复尝试或索取凭据：**需要用户在本机运行 `git credential-manager github login` 用 yiliang23333 登录后再推送**。

```powershell
git push -u origin main
```

权限审批拒绝、网络故障与认证失败应分别记录，不把任何失败都归因于账号。

## 5. 本轮检查与交付记录 / Verification & Delivery

| 检查 | 结果 |
|---|---|
| 文件范围 | 12 个 Markdown + `.gitignore`，共 13 个文件；没有应用代码、脚本或依赖文件 |
| 内部链接 / 索引覆盖 | 内部链接目标均可解析，FILE_INDEX 覆盖全部 13 个文件 |
| JSON 示例 | 5 个对象可解析；指型音级、弦/品与 MIDI、乐句拍值范围检查通过 |
| Markdown / Mermaid | 本地浏览器以 marked 15.0.12 渲染 12 篇 Markdown、18 个表格；Mermaid 11.4.1 渲染 1 张图、15 个节点，未出现渲染错误元素 |
| 应用测试 / 构建 | 不适用：Phase 0 无应用代码和脚本 |
| 本地提交 | 首次文档提交 `6819be0f90e3ece92c2efc59310e62d982bbbc29` 已创建；本次状态记录另随本地文档提交保存，最终 HEAD 以 Git 与交付消息为准 |
| 远程推送 | `git push -u origin main` 失败：HTTP 403，实际使用的账号无目标仓库权限；无交互环境不能弹出登录。不重试、不丢弃本地提交 |

检查通过文件工具读取真实文件、在会话内执行静态校验，并在本地浏览器加载渲染器完成；未在仓库新增检查脚本或安装应用依赖。渲染器从 CDN 取得，文档内容仅在本地页面处理，没有上传到第三方渲染服务。视觉截图工具超时，未取得截图；上述渲染结论来自解析与页面 DOM 检查。

本轮已用仓库本地 `git config` 设置作者 `yiliang23333` / `yiliang23333@users.noreply.github.com`，未修改原有 `credential.username`，未使用公司作者邮箱；作者配置不会修复 Git 凭据选错账号的问题。后续只需人工完成正确账号登录并推送现有提交，不需要重建文档或重新初始化仓库。

提交的文档不能包含它自身的最终提交 SHA，可在交付消息报告该 SHA，在后续交接更新时再引用。不要为了填写未来 SHA 写入虚构值或循环修改提交。当前没有 PR；应用测试/构建不适用，设备 spike 仍未执行。
