# GT Trainer — 吉他练习工作台 / Guitar Practice Studio

把「音乐理论 → 指板可视化 → 真实弹奏反馈 → 风格应用 → 音色、Loop 与录音」连接成一个可定制的电吉他练习闭环，而不只是跟歌打分。

## 当前状态 / Status

**Phase 0：仅文档，进行中。** 本仓库尚无应用代码、依赖清单、开发脚本、可运行演示或已部署的 PWA。本文提及的功能、目录和命令均为规划，不代表已经实现。

- **Web 优先（PWA）**：先覆盖手机练习与桌面扩展功能；iPhone 通过 Safari「添加到主屏幕」使用，暂不走 TestFlight。
- **听辨有两个方向**：App 听你弹（单音、和弦、节奏反馈）；App 放音、你辨认（练耳）。
- **学习核心**：指板音名、音阶与指型、三和弦/七和弦构建、调内和弦与进行、原创风格乐句。
- **使用目标**：移动端优先练习；桌面端逐步加入声卡、少量音色/Looper/录音功能。兼顾 Intel Mac 与 Apple Silicon（M1/M2 等），实际音频性能须分设备验证。
- **界面语言**：中文与英文（`zh` / `en`）；项目文档以中文为主。

已选技术栈为 React、TypeScript、Vite、PWA、GitHub Pages；理论、内容数据与 UI 解耦，保留未来原生音频壳的可能性。详见 [技术栈 ADR](docs/decisions/ADR-0002-tech-stack.md)。

## 文档导航 / Documentation

| 文档 | 用途 |
|---|---|
| [AGENTS](AGENTS.md) | 所有 AI 编码工具的入口，含 MiniMax Code |
| [CLAUDE](CLAUDE.md) | 指向统一 AI 入口 |
| [HANDOFF](docs/HANDOFF.md) | 当前进展、阻塞、下一步与换设备交接 |
| [ROADMAP](docs/ROADMAP.md) | Phase 0–4、MVP 边界与验收标准 |
| [VISION](docs/VISION.md) | 产品定位、参考产品与功能模块 |
| [RESEARCH](docs/RESEARCH.md) | 音频/平台约束、参考数据、许可证与来源 |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | 计划中的分层与音频信号链 |
| [CONTENT GUIDE](docs/CONTENT_GUIDE.md) | JSON 内容格式草案与版权规则 |
| [ADR-0001](docs/decisions/ADR-0001-web-first.md) | Web 优先与后续原生音频壳 |
| [ADR-0002](docs/decisions/ADR-0002-tech-stack.md) | 技术栈与分层复用决定 |
| [FILE INDEX](docs/FILE_INDEX.md) | 当前全部文件/目录索引 |

换设备或换 AI 时，按 **AGENTS → HANDOFF → ROADMAP → ARCHITECTURE → 相关 ADR** 阅读；每次工作结束更新 HANDOFF 和 FILE INDEX。

## 当前待确认 / Open Questions

MacBook 的具体型号与 macOS 版本、Mac 声卡型号（可能为 PreSonus，未确认）、手机接口选择，以及是否添加项目 LICENSE。暂不添加 LICENSE；公开仓库不等于授予开源使用许可。

不内置受版权保护的歌曲谱、录音或 Guitar Playback 课程内容。风格示例以原创为主，参考资料只链接原出处。
