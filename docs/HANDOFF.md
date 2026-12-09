# 项目交接 / Handoff

更新：2026-12-09。所有 AI 工具先读 [AGENTS](../AGENTS.md)，再读本文件、[ROADMAP](ROADMAP.md)、[ARCHITECTURE](ARCHITECTURE.md) 与 ADR。每次结束必须同步本文件和 [FILE_INDEX](FILE_INDEX.md)。

## 1. 当前状态 / Current State

**Phase 1 第一小步已实现：指板找音；不是整个 Phase 1 完成。** Phase 0 文档已在远程 main（`8e0a446a50fa55dfad5defea4f3cf42acb280904`）；2026-12-09 `git ls-remote origin refs/heads/main` 再次确认。历史 HTTP 403 不再是当前阻塞，无需为此重建仓库或重做登录。

本轮由明确的“继续下一步”任务授权，仅在隔离工作分支 `yizu-degi-phase-one-fretboard` 实现：

- React + strict TypeScript + Vite、准确依赖版本与 lockfile。
- 标准 EADGBE、1–6 弦、0–12 品（含空弦）。音名统一用升号，等音关系有说明；跨弦/八度同音名全部接受。第一题 E，后续随机出题且不重复上一题。
- 纯函数理论/指板映射与判分，首次答题计数、正误说明、全部正确位置、下一题。题目/计数仅内存保存。
- 手机优先、指板区域横向滚动；zh/en 切换不重置题目/进度；键盘 Tab/Shift+Tab、Enter/空格，清晰焦点与 ✓/✕、文字反馈。
- `/GT_trainer/` 项目子路径、manifest、原创 PNG 图标与生产离线壳。首次缓存成功显示“离线练习已就绪”；更新提示需用户确认重新加载，重新加载会重置题目/计数/语言。

未做：音阶、和弦、练耳、谱例/教学 JSON、音频权限/识别/录音/监听、存储、FILE_INDEX 自动生成/完整 CI、LICENSE。未装当前未使用的 tonal/alphaTab/音频/存储库；简单半音映射不改变后续 tonal 选型。

## 2. 复现命令 / Reproduction

Node **24.x**、npm **11.x**；本轮实际 24.24.0 / 11.21.3。版本范围在 package.json，精确包版本在 package-lock.json。安装 Node 后，在仓库目录：

```powershell
npm ci
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
npm run dev
```

开发访问 <http://127.0.0.1:5173/GT_trainer/>；生产验证用 `npm run preview`，访问 <http://127.0.0.1:4173/GT_trainer/>。`test:e2e` 自动启动生产预览，必须先 `build` 且 4173 空闲。开发模式不注册离线缓存。

本轮 shell 原无 Node/npm；从 nodejs.org 取得 Node 24 官方便携包并校验 SHA256，仅解压到会话文件目录、单命令临时加 PATH，未改共享系统配置。Playwright 浏览器也安装到会话目录。本轮临时运行时不是仓库依赖，新设备正常安装 Node 即可，不依赖本机绝对路径。

首次离线检查：先在线打开生产页，等“离线练习已就绪”再断网重新加载并答题。缓存约 297 KiB，只包含当前壳/资源，不包含未来模型/媒体。浏览器可清理缓存，离线不是永久保证；首次未缓存不能断网使用。

## 3. 本轮验证 / Verification

| 检查 | 真实结果 |
|---|---|
| `npm ci` | lockfile 复现通过；Windows 下先停止使用依赖的预览进程，避免原生绑定文件被锁定 |
| `npm run test` | 6 项通过：全部空弦/十二品、跨弦/八度、等音与无效输入、首次判分及下一题 |
| `npm run build` | strict 类型检查与 Vite/PWA 生产构建通过 |
| `npm run test:e2e` | 6 项通过：移动/桌面 Chromium 各 3 项，键盘作答与下一题、切语言保留状态、错误解释、所有 E 位置、manifest/图标/子路径及缓存后离线重载答题 |
| 移动与桌面布局 | Chromium 实测 320/390/1280 CSS px：页面无横向溢出，指板内部横滚，最小作答目标宽约 50.9 px、高 52 px；无 pageerror |
| 预览 | 本地生产预览 HTTP 200；Browser 面板实际读取页面成功，390 px 初始/正确反馈截图保存在会话文件，不提交截图；检查结束停止临时服务器 |
| 文档/索引 | 全部 33 个项目文件逐项对照，内部链接与索引同步；无自动索引脚本 |
| 真实设备 | **未运行**：iPhone Safari 主屏幕安装/离线/升级，Intel Mac，声卡及音频测量 |
| Pages / CI | 经用户授权启用 Pages（来源 GitHub Actions），`github-pages` 环境允许本分支部署；workflow 运行 `npm ci`、`npm run test`、`npm run build` 后部署。线上结果见交付消息，iPhone Safari 真机仍待用户验收 |

初次 E2E 因缺 Chromium 失败，安装后暴露初次 SW 未接管页面的问题；已用 `clientsClaim` 修复首次接管，保留手动确认更新策略。测试重复点击已答位置使用强制点击验证判分幂等，不把 aria-disabled 的等待超时误报成业务故障。最终命令结果见上表。

安装有传递依赖 `glob@11.1.0` deprecated 提示；未在本轮擅自覆盖依赖树。完整许可证/传递依赖升级检查、PWA 版本升级的跨版本浏览器测试待后续，不宣称全部依赖无风险。

## 4. Git 与交付 / Delivery

远程 main 保持 Phase 0 提交不动，未建 PR。经用户授权，本轮分支 `yizu-degi-phase-one-fretboard` 已推送到 origin，并由 [.github/workflows/pages.yml](../.github/workflows/pages.yml) 部署到 <https://yiliang23333.github.io/GT_trainer/>。作者使用个人公开 noreply 邮箱，仅在 git 命令作用域覆写，不改共享配置。最终提交 SHA 在交付消息报告（文件不能包含其自身最终 SHA）。

另一设备 clone 后，远程 main **仍只有 Phase 0**；接力需 `git fetch origin` 后 `git checkout yizu-degi-phase-one-fretboard`。合并到 main 后需把 workflow 触发分支与 `github-pages` 环境分支策略改为 main。

## 5. 下一任务与接力 / Next Handoff

建议下一小步先实现 FILE_INDEX 生成/同步检查与基础 CI，再另行选择一个理论模块。真实 iPhone PWA 安装、离线恢复与版本更新可独立验收；设备音频 spike 仍待硬件资料，不阻塞当前纯理论功能。MacBook/macOS 与声卡具体型号待确认，手机接口未购买；不捏造测量。

MiniMax Code 或其他工具只需仓库，不需要旧聊天：

1. 核对取得的分支/最新提交与本轮交付 SHA，保留未提交改动，按 AGENTS → HANDOFF → ROADMAP → ARCHITECTURE → ADR 阅读。
2. 使用 Node 24.x/npm 11.x，按上方命令复现。先说明本次下一小步范围，不一次做完整 Phase 1，不静默换栈。
3. 真机、权限、网络、认证失败分别记录；未知事实写 TODO。不得索取或写入 Token，作者不使用公司邮箱。
4. 完成后更新 HANDOFF/FILE_INDEX；提交、推送、PR、部署须有对应明确授权。

当前无 LICENSE，不意味着公共领域；无受保护歌曲谱/录音/课程素材。识别走干声、默认不上传录音、监听默认关闭等后续边界仍按 AGENTS/ADR 保留。
