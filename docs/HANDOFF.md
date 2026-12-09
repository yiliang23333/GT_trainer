# 项目交接 / Handoff

更新：2026-12-09（理论模块轮）。所有 AI 工具先读 [AGENTS](../AGENTS.md)，再读本文件、[ROADMAP](ROADMAP.md)、[ARCHITECTURE](ARCHITECTURE.md) 与 ADR。每次结束必须同步本文件和 [FILE_INDEX](FILE_INDEX.md)。

## 1. 当前状态 / Current State

**Phase 1 的理论与练耳模块已在分支 `yizu-degi-phase-one-theory-modules` 实现并本地提交；未推送、未建 PR、未部署。** 该分支基于 `yizu-degi-phase-one-fretboard` 的 779f929（指板找音纵切）。远程 main 仍只有 Phase 0 文档。

已实现（每个模块一个提交，按顺序）：

1. **音阶与指型**（`#/scales`）：13 个根音 × 14 种音阶，音名/级数显示；CAGED 五种与 3NPS 七种指型高亮（非指型音淡显，文字列表可选）；Blues/Rock/Jazz/Funk/Metal 推荐音阶；把位找音测验。同时加入顶部模块导航（hash 路由，兼容 `/GT_trainer/` 与离线）。
2. **和弦构建**（`#/chords`）：音程计算器；三和弦（大/小/减/增/sus2/sus4）、七和弦（maj7/7/m7/m7b5/dim7）、扩展（9/maj9/m9/11/13）；组成音 + R/3/5/7 级数；根音在 6/5/4 弦的自动按法（开放把位仅当其余音都 ≤4 品）；名→音（多选音级）与音→名测验。
3. **调内和弦与进行**（`#/keys`）：大/小调 I–vii° 三和弦与七和弦、各和弦可用音阶；6 条原创整理的常见进行（I–V–vi–IV、I–vi–IV–V、ii–V–I、12 小节布鲁斯、i–bVII–bVI–V、i7–IV7），可移调、调速，Web Audio 合成播放并以 ▶/粗边框高亮当前小节。
4. **练耳**（`#/ear`）：音程（m2–P8）、9 种和弦性质、≤4 小节进行；播放/重播（需用户点击启动 AudioContext）、首答计分与连对、解释、答错后可对比播放正确答案与所选答案。
5. **原创风格乐句**（`#/phrases`）：6 条原创短乐句（Blues ×2，Rock/Jazz/Funk/Metal 各 1），标明音阶与和弦；alphaTab 1.9.0 懒加载显示六线谱（生产预览 `/GT_trainer/` 下实测 `data-state=ready`），失败时自动显示纯文本 Tab；合成器播放并高亮当前音。

**没有**：麦克风、调音器、弹奏识别（另一会话在 `yizu-degi-phase-one-fretboard` 实现）、持久统计/存储、Pages 部署配置改动、FILE_INDEX 自动生成/CI、LICENSE。

## 2. 复现命令 / Reproduction

Node **24.x**、npm **11.x**（本轮 24.24.0 / 11.21.3，便携版仅在会话目录）。在仓库目录：

```powershell
npm ci
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
npm run dev
```

开发访问 <http://127.0.0.1:5173/GT_trainer/>，模块用 `#/scales`、`#/chords`、`#/keys`、`#/ear`、`#/phrases`。`test:e2e` 需先 `build` 并占用 4173 端口；本机 4173 被另一会话的预览占用，本轮用未提交的端口 4273 配置副本运行同一套测试（见 AGENTS）。

播放说明：浏览器只允许在点击后发声；iPhone 需关闭静音开关（界面已提示）。

## 3. 本轮验证 / Verification

| 检查 | 真实结果 |
|---|---|
| `npm run test` | 11 个文件、48 项通过：音阶/指型、和弦/按法、调内和弦/进行、播放计划、练耳、Tab 生成、内容校验（含乐句音阶一致性、完整小节、原创来源）、zh/en 键一致 |
| `npm run build` | strict 类型检查与 Vite/PWA 构建通过；预缓存 13 项约 1.9 MiB（含 alphaTab 主块约 1.25 MB 与 Bravura woff2；未用的 alphaTab worker 块已排除）。有 >500 kB chunk 警告（alphaTab，已懒加载） |
| E2E（Chromium，移动+桌面） | 16 项通过：原找音 3×2，加 scales/chords/keys/ear/phrases 各 ×2；含页面无横向溢出、播放状态“Playing”、当前小节/音高亮、alphaTab 渲染或降级 |
| 截图 | 390 px 宽各模块截图保存在会话文件目录（不提交） |
| 真机 | **未运行**：iPhone Safari 主屏幕/离线/发声（静音开关）、alphaTab 在 iOS 的渲染与内存、Intel Mac |
| Pages / CI | **未运行**；由另一会话处理 Pages |

## 4. Git 与交付 / Delivery

本轮提交（作者 yiliang23333 noreply，仅命令作用域设置）：`097b044` 音阶与导航，`3db0b31` 和弦，`af5cf9c` 调内和弦与进行，`232a24c` 练耳，`69bd480` 原创乐句，之后一个文档提交（SHA 见交付消息）。**未推送**；另一设备 clone 远程拿不到这些提交，需用户授权推送此分支。

与 `yizu-degi-phase-one-fretboard`（麦克风/调音分支）合并时可能冲突的文件：`src/ui/App.tsx`（导入、导航包裹）、`src/i18n/index.ts`（合并 modules 资源）、`package.json`/`package-lock.json`（tonal、alphaTab）、`vite.config.ts`（woff2 预缓存与 globIgnores）、`src/audio/`（本分支新增 `schedule.ts`/`synth.ts`，对方新增输入/调音文件，注意同名与共享 AudioContext）、`tests/`、本文件与 FILE_INDEX/ROADMAP/AGENTS。

## 5. 下一任务与接力 / Next Handoff

1. 与麦克风/调音分支合并：统一 AudioContext（输出合成器与输入共用或明确分离），解决上面列出的冲突，重跑全部检查。
2. 真机验收：iPhone Safari 主屏幕、离线、发声与 alphaTab 渲染。
3. FILE_INDEX 生成脚本与 CI；持久练习统计（Dexie）另行授权。
4. 内容扩展：更多原创乐句须通过 `parsePhrases` 校验（见 CONTENT_GUIDE）。

MiniMax Code 或其他工具只需仓库：核对分支与提交，按 AGENTS → HANDOFF → ROADMAP → ARCHITECTURE → ADR 阅读，用 Node 24/npm 11 复现上面命令；提交、推送、PR、部署须有对应明确授权，不使用公司邮箱，不写入 Token。

无 LICENSE 不意味着公共领域；仓库内乐句均为原创，无受保护歌曲谱/录音/课程素材。alphaTab（MPL-2.0）与其 Bravura 字体（OFL）的分发义务见 ADR-0002。
