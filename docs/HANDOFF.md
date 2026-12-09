# 项目交接 / Handoff

更新：2026-12-09。所有 AI 工具先读 [AGENTS](../AGENTS.md)，再读本文件、[ROADMAP](ROADMAP.md)、[ARCHITECTURE](ARCHITECTURE.md) 与 ADR。每次结束必须同步本文件和 [FILE_INDEX](FILE_INDEX.md)。

## 1. 当前状态 / Current State

**Phase 1 指板找音已实现，并已加上“听弹奏”监听模式和调音器；整个 Phase 1 尚未完成。** Phase 0 文档在远程 main（`8e0a446a50fa55dfad5defea4f3cf42acb280904`）上。分支 `yizu-degi-phase-one-fretboard` 已推送，并部署到 <https://yiliang23333.github.io/GT_trainer/>。

已做：

- **指板找音（第一步，提交 779f929）**
  - 技术栈：React、strict TypeScript、Vite。
  - 指板：标准调弦 EADGBE，1–6 弦，0–12 品（含空弦）。音名统一用升号拼写。
  - 支持 zh/en 切换、键盘操作和非颜色反馈。
  - PWA 使用 `/GT_trainer/` 子路径，有 manifest、原创图标和离线壳。
- **监听模式（本轮，默认作答方式）**
  - 流程：先调音，再听弹奏判对错，判定后自动下一题。
  - 点击模式保留，作为无麦克风时的备用。顶部开关可在“听弹奏（麦克风）”和“点击指板（无需麦克风）”之间切换。
  - **调音器**：
    - 用户点击后才申请麦克风，并在同一手势内创建并 resume AudioContext（iOS 要求）。
    - `getUserMedia` 关闭 echoCancellation、noiseSuppression、autoGainControl，单声道。
    - 显示检测到的音名和八度、最近的标准空弦、音分偏差（指针加文字）和调弦方向。
    - 偏差在 ±5 音分内并连续约 0.25 s，该弦标记为“✓ 已调准”。
  - **单音识别**：
    - 使用 pitchy 4.1.0（MIT，McLeod 算法），分析窗口 4096 点。AnalyserNode 加 requestAnimationFrame 在主线程分析。麦克风不接扬声器，也不录音。
    - 噪声门为 RMS 0.005，最小 clarity 为 0.9。
    - 同一音连续稳定 150 ms（中位数偏离 40 音分以内）才判定。每个音只判一次；需要静音或重新拨弦（电平跃升）才能再次判定，以避免拨弦瞬态、泛音和余音被误判。
  - **判定**：
    - 默认只看音名（pitch class），不限八度。
    - 勾选“严格八度”后，要求题目给出的具体音高；八度错单独提示。
    - “在第 N 弦弹 X”类题目只能凭音高判定，界面会说明无法确认实际用的是哪根弦。点击模式会检查弦号。
    - 每次判定记录观测音、音分、clarity 和时长，在本页内存中保留最近 8 条，不持久化。
  - **状态区分**：
    - “没声音、不清楚、仍是上一个音、正在识别”只显示提示，不计分。约 6 s 无声时提示检查麦克风。
    - 权限被拒、无设备、被占用、浏览器不支持、设备断开、切后台已释放，分别有不同的文案（role=alert）。这些状态都不算答错。
  - **生命周期**：页面隐藏或 pagehide 时停止所有音轨并关闭 AudioContext，重新开启需要用户再点一次。选择点击模式时也会关闭麦克风。

未做：

- 音阶、和弦、练耳：另一会话基于 779f929 开发，本轮未改全局导航。
- 谱例和教学 JSON、存储、录音或监听输出、音色。
- 阈值的真机调优、AudioWorklet 迁移。
- FILE_INDEX 自动生成、LICENSE。

## 2. 复现命令 / Reproduction

Node **24.x**、npm **11.x**；本轮实际使用 24.24.0 / 11.21.3。

```powershell
npm ci
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
npm run dev
```

- 开发：<http://127.0.0.1:5173/GT_trainer/>。
- 生产预览：`npm run preview`，打开 <http://127.0.0.1:4173/GT_trainer/>。`test:e2e` 需要先运行 `build`，并保持 4173 端口空闲。
- 麦克风需要安全上下文：localhost 或 HTTPS（Pages）可用；局域网 IP 的 http 无法开启麦克风。
- E2E 用 init script 替换 `getUserMedia`，改为可控的振荡器或噪声 MediaStream。Chromium 自带的 fake capture 无法改变音高，所以没有使用。这种方式测试的是真实的 AudioContext、AnalyserNode 和 pitchy 路径，但不能代替真实的麦克风和吉他。

## 3. 本轮验证 / Verification

| 检查 | 真实结果 |
|---|---|
| `npm run test` | 17 项通过：指板映射；合成正弦/带强二次谐波的低 E/A2/A3/E4/E5 识别；静音与噪声拒绝；调音偏差与最近空弦；稳定器（瞬态不判、单次判定、静音/重拨后再判）；麦克风错误分类；pitch class/严格八度/错弦/跳过判分 |
| `npm run build` | strict 类型检查与 Vite/PWA 构建通过（precache 11 项约 326 KiB） |
| `npm run test:e2e` | 14 项通过（移动与桌面 Chromium 各 7 项）：原点击流程 3 项（含缓存后离线）；监听流程 4 项：约束三项为 false、调音器 A2/5 弦/0 音分已调准与 +20 音分“调低”、弹 E4 判正确并自动下一题、切英文保留进度、错音判错并显示观测音、噪声只提示“不清楚”不计分、切后台释放音轨（readyState ended）、断开提示、权限拒绝提示与切换点击模式；权限请求未返回时切到点击模式，之后返回的音轨会被立即停止、不进入监听（去掉修复时该用例失败，音轨仍为 live）。一次全量运行中桌面端调音用例偶发失败 1 次，随后监听用例重复 3 轮 24/24、全量 14/14 通过；可能是时序抖动，未定位，后续如复现需排查 |
| 真实设备 | **未运行**：iPhone Safari 麦克风权限/AudioContext、真实吉他与环境噪声、阈值是否合适、Intel Mac、声卡 |
| Pages | 推送本分支触发 workflow（test、build、deploy）；线上确认结果见交付消息 |

已知限制和风险：

- 手机内置麦克风离吉他远时可能电平不足；高把位的低音弦泛音可能导致八度判断偏差。在默认的音名模式下影响较小。
- clarity 阈值 0.9 和噪声门可能需要按真机数据调整。
- 分析在主线程上运行，后台标签页的 rAF 会暂停（此时麦克风本就已释放）。

## 4. Git 与交付 / Delivery

- 远程 main 保持 Phase 0 不动，没有建 PR。
- 本分支推送后由 [.github/workflows/pages.yml](../.github/workflows/pages.yml) 部署。
- 作者使用个人 noreply 邮箱，只在 git 命令中临时指定。
- 本文件不写自己所在提交的 SHA，最终 SHA 见交付消息。
- 另一设备接力：先 `git fetch origin`，再 `git checkout yizu-degi-phase-one-fretboard`。
- 合并到 main 后，需要把 workflow 触发分支和 `github-pages` 环境的分支策略改为 main。
- 另一会话基于 779f929 开发其他模块，合并时注意 `src/ui/App.tsx`、`src/practice/session.ts` 和 i18n JSON 可能冲突。

## 5. 下一任务与接力 / Next Handoff

### iPhone 验收步骤

1. Safari 打开 <https://yiliang23333.github.io/GT_trainer/>。如之前装过主屏幕版本，按提示“重新加载”获取新版本。
2. 点“开启麦克风”，然后允许权限。逐根弹空弦，看音名、弦号和音分是否合理，把吉他调准。
3. 点“调好了，开始练习”。每次弹一个单音并让它响住，看判定、“听到 …”行和自动下一题是否稳定；故意弹错，确认会判错。
4. 切到其他 App 再回来，应提示“已停止并释放麦克风”，状态栏的麦克风指示应消失。
5. 拒绝权限，或改用“点击指板”模式，确认备用流程可用。
6. 记录误判、漏判和延迟的情况（机型、iOS 版本、环境、弦和品），作为调整阈值的依据。

### 后续候选任务

- 按真机数据调整 `src/audio/tracker.ts` 中的 DEFAULT_TRACKER 阈值。
- 必要时把分析迁移到 AudioWorklet。
- FILE_INDEX 自动生成和 CI。
- 与音阶、和弦会话的结果合并。

### MiniMax Code 或其他工具接力

只需要仓库，不需要旧聊天记录。按 AGENTS → HANDOFF → ROADMAP → ARCHITECTURE → ADR 的顺序阅读，并按上方命令复现。每次先说明本次的小步范围。真机、权限、网络问题分别记录；不确定的写 TODO。不得写入 Token；提交、推送和部署需要明确授权。

当前没有 LICENSE，这不等于公共领域。仓库内没有受版权保护的歌曲谱、录音或课程素材。
