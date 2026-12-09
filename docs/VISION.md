# 产品愿景 / Product Vision

## 1. 定位与差异 / Positioning

GT Trainer 是个人可定制的电吉他学习与练习工作台：让音乐理论成为能在指板上找到、能听懂、能弹出、能用于即兴表达的知识，而不是孤立的音名测验或跟歌闯关。

主要场景：手机上短时练习与练耳；MacBook 上连接声卡开展更完整的练习、音色探索与录音。兼顾 Intel 和 Apple Silicon，不以购买 Apple Developer Program 为起点。

以下是用户规划中的竞品分组与差距假设，**不是逐产品功能审计或穷尽市场后的结论**；同一类别中各产品能力不同，尤其不能认定每个课程产品都具有真实弹奏识别。

| 类别 / Category | 参考产品 | 擅长的方向 | 本项目关注的差距（待逐项验证） |
|---|---|---|---|
| 指板 / 音名训练 | Guitar Cue: Note Trainer、Guitar Note Trainer、Fretonomy、Fretello、oolimo（Web） | 音名测验、指板可视化 | 真实弹奏反馈与音阶、和弦、曲风应用之间的连接 |
| 互动课程 / 音高识别 | Yousician、Fender Play、Rocksmith+、Pickup Music、Justin Guitar | 课程、跟歌练习；部分产品能经麦克风/线材听你弹并打分 | 理论体系与自由定制，避免只围绕跟歌闯关 |
| 音乐理论教学 | Guitar Playback（David Wallimann）、musictheory.net | 理论讲解、即兴表达；教学形式各异 | 希望把喜欢的教学思路转成自己的交互练习与反馈，而非复制课程 |
| 音箱 / 效果器 | BIAS FX 2、AmpliTube、ToneX、Tonebridge、Neural Amp Modeler（NAM）、GarageBand | 音色与音频制作 | 音色与正在学习的内容联动 |
| Looper / 练习工具 | Loopy Pro、Moises、Anytune、Guitar Pro、Soundslice | Loop、变速、分轨或谱面练习等不同强项 | 跨工具体验整合 |

规划的核心判断是：现有参考工具没有满足用户想要的一体化体验，因而自行构建 **理论体系 → 指板可视化 → 真弹判定 → 曲风应用 → 音色/Loop/录音** 的练习闭环。不是宣称市场上绝无类似产品。

参考入口：[Guitar Cue: Note Trainer TestFlight](https://testflight.apple.com/join/asCA7arK)、[Guitar Playback 曲库](https://app.guitarplayback.com/library)。前者只是竞品参考，不是 GT Trainer 的分发渠道。

## 2. 功能模块 / Modules

以下全部是**计划中，尚未实现**；完整愿景不等于每项都属于首版。阶段与验收以 [ROADMAP](ROADMAP.md) 为准。

### A. 理论与指板 / Theory & Fretboard

- 指板音名：显示/隐藏、找音、按弦/按把位测验、限时训练和错题统计。
- 音阶：大调/小调、五声、布鲁斯、调式、和声小调/旋律小调；CAGED 与 3NPS 指型；按 Blues / Rock / Jazz / Funk / Metal 风格关联练习。
- 和弦构建：从音程到三和弦（大、小、减、增）与 sus 和弦，再到七和弦（maj7、7、m7、m7b5、dim7）；9/11/13 扩展和弦留作后续扩展。指板显示组成音与 R/3/5/7 等级数。
- 调内和弦：按调式生成顺阶三和弦/七和弦，大调以 I–vii° 表示；常见进行包括 I–V–vi–IV、ii–V–I、12 小节布鲁斯，并解释和弦与可用音阶的关系。
- 每部分附原创风格应用示例，强调表达与即兴，而非只记指型。

教学边界：sus2/sus4 是以二度/四度替代三度的结构；12 小节布鲁斯常使用 I7/IV7/V7，不能误写成全部来自同一大调的顺阶七和弦。大小调的级数与和弦性质需要各自推导。

### B. 听辨与反馈 / Listening & Feedback

**App 听你弹**：单音对错、和弦组成音/和弦名称、节奏偏差。单音以 `pitchy` 的 McLeod 为已选实现方向，YIN 为算法备选；和弦以 Basic Pitch 音符转录再推断为方向，色度模板匹配为研究备选。

**App 放音你辨认**：音程、和弦及进行辨认，与理论练习关联。

识别在干声分支上执行。需区别“不确定/没听清”和“弹错”；多音转录、和弦命名、节奏评分是不同任务，不承诺一个模型同时解决。

### C. 音色与循环 / Tone & Looper

后续评估 NAM 音箱模型及 `nam-web` WASM 方向，TONE3000 作为社区模型来源线索，逐个核实模型授权。

效果器愿景包括噪声门、过载、EQ、合唱、延迟、混响。Looper 愿景包括录制、叠录、撤销、量化及与节拍器/伴奏同步。**MVP 只做少量，桌面优先，不承诺完整音色工作站。**

### D. 录音与混音 / Recording & Mixing

电脑端优先：录音、回放、A/B 对比、波形，后续简单多轨与 WAV 导出。录音架构可保留干声和湿声，便于复听与比较，但首批落地范围需要在 Phase 3 明确。

### E. 练习系统 / Practice System

节拍器、鼓机/伴奏、BPM 渐进、练习计划与统计。先支撑核心练习，避免把完整鼓机、多轨混音或内容商城当作 MVP 前提。

## 3. 首版原则 / MVP Principles

核心 MVP 跨 Phase 1–2：指板音名、音阶/指型、三/七和弦构建、调内进行、练耳、真实弹奏反馈和原创风格示例。Phase 3 只补充少量音频工具；节拍器可在节奏练习需要时先提供最小能力。

移动端以练习、练耳、识别与轻量录音为重点；桌面端承接更重音频负载。Web 在 Intel/M1/M2 上使用同一代码路线，但设备性能、浏览器、声卡驱动和延迟不同，不能省略实测。

教学结构可以借鉴 David Wallimann「以表达/即兴为中心」的思路，不复制其课程内容、谱例或录音。所有内容遵循 [CONTENT GUIDE](CONTENT_GUIDE.md)。
