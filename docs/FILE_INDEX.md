# 文件索引 / File Index

更新：2026-12-09。**当前手工维护**；每次工作结束与 HANDOFF 同步更新。Phase 1 计划改为脚本生成 + CI 同步检查，脚本尚不存在。

范围：全部项目文档与配置文件；不列 Git 内部元数据（`.git`）、编辑器本地状态或被忽略的生成物。当前共 **13 个文件（12 个 Markdown + 1 个 `.gitignore`）**，尚无 `src`、脚本、依赖清单、lockfile 或 LICENSE。

本轮已逐项对照实际文件并检查索引链接，13 个文件均有条目；文档检查方式与交付状态见 [HANDOFF](HANDOFF.md)。

## 当前目录 / Current Directories

| 目录 | 一句话说明 |
|---|---|
| [仓库根目录](../) | 项目入口、跨 AI 规则与忽略配置 |
| [docs](./) | 愿景、研究、设计、内容草案、路线与交接文档 |
| [docs/decisions](decisions/) | 记录已确认选型、背景、备选与后果的 ADR |

## 当前文件 / Current Files

| 文件 | 一句话说明 |
|---|---|
| [README.md](../README.md) | 项目简介、Phase 0 状态与文档导航 |
| [AGENTS.md](../AGENTS.md) | 所有 AI 工具的阅读顺序、技术栈、规划目录与协作约定 |
| [CLAUDE.md](../CLAUDE.md) | 单行指向 AGENTS 的兼容入口 |
| [.gitignore](../.gitignore) | Node/Vite、系统、编辑器和敏感/本地数据忽略规则 |
| [docs/VISION.md](VISION.md) | 产品定位、竞品差距假设与功能愿景 |
| [docs/RESEARCH.md](RESEARCH.md) | 技术约束、外部参考数据、许可证、来源与待核实项 |
| [docs/ARCHITECTURE.md](ARCHITECTURE.md) | 计划中的模块边界、音频信号链与 Mermaid 图 |
| [docs/ROADMAP.md](ROADMAP.md) | Phase 0–4 的范围、状态、验收与待确认事项 |
| [docs/decisions/ADR-0001-web-first.md](decisions/ADR-0001-web-first.md) | Web 优先、后续可选原生音频壳的决定 |
| [docs/decisions/ADR-0002-tech-stack.md](decisions/ADR-0002-tech-stack.md) | 已选技术栈、备选与复用边界 |
| [docs/CONTENT_GUIDE.md](CONTENT_GUIDE.md) | JSON 数据草案、原创例子、内容校验与版权规则 |
| [docs/FILE_INDEX.md](FILE_INDEX.md) | 本索引及后续自动生成约定 |
| [docs/HANDOFF.md](HANDOFF.md) | 当前进展、本地提交与推送阻塞、下一步及换设备/AI 清单 |

计划中的目录见 [AGENTS](../AGENTS.md)；不要把规划目录列成现有文件。正式建立生成工具时，仍需维护每项的一句话用途和明确的排除规则。
