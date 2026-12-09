# 内容数据与版权 / Content Guide

**下方第 2–6 节仍是早期草案；已实现的 JSON 格式以本节为准。** 已实现文件都在 `src/content/`，由 `src/content/index.ts` 在加载时校验（失败抛 `ContentError`），`content.test.ts` 覆盖校验与 zh/en 键：

| 文件 | `kind` | 关键字段与校验 |
|---|---|---|
| `styles.json` | `styleScaleGuide` | 每种风格的 `practiceTonic`、`scaleIds`（必须是 `src/theory/scales.ts` 的 `SCALE_IDS`）、`nameKey`/`noteKey` |
| `progressions.json` | `progressionSet` | `mode`（major/minor）、`defaultTonic`、`beatsPerBar`、`bars`（tonal 罗马数字，如 `I`、`ii7`、`viidim`、`bVII`）、`styles`；`nonDiatonic` 必须与实际是否全为调内和弦一致 |
| `phrases.json` | `phraseSet` | 4/4；每条乐句 `style`、`root`、`scale`、`chords`、`bpm`(40–200)、`events`。事件为 `{ "string": 1–6, "fret": 0–22, "beats": n }` 或 `{ "rest": true, "beats": n }`；`beats` 只能是 4/3/2/1.5/1/0.75/0.5/0.25，不能跨小节，最后一小节须完整；音不在所标音阶内时必须写 `"outside": true` |

共同要求：`schemaVersion: 1`，`provenance.type` 必须为 `"original"`（其他来源会被拒绝），id 唯一，`*Key` 指向 `src/i18n/*.modules.json` 中 zh/en 都存在的键。新增乐句只写原创内容，不转录歌曲或课程。

## 1. 共同约定 / Shared Conventions

- 每个对象包含 `schemaVersion`、稳定 `id`、`kind` 和 `nameKey`；面向用户的名称/说明通过 i18n 资源映射到 zh/en，而不是硬编码在组件中。
- 示例键名、枚举、版本号 `1` 是草案值，不表示版本已经发布。新增字段和迁移策略在实现前确定。
- 音程使用理论库可表达的形式，例如 `1P`、`3M`、`5P`；展示时可映射为 R/3/5。确认 tonal 版本后验证每个值。
- 音名保留拼写（如 C# / Db）；绝对音高可用 MIDI number。标准六弦调弦按 string 1 = 高音 E、string 6 = 低音 E；`fret: 0` 表示空弦。
- 指型中的绝对弦/品位置与音阶“音级集合”分开。时间用拍，示例中 `1` 拍为四分音符；量化、连音与谱面转换细节待定。
- 内容可重复引用已定义 ID；文件组织、翻译资源、资源校验与正式 schema 仍待实现。
- 每个内容对象记录 `provenance`。下面的 `licenseStatus: "pending"` 表示项目 LICENSE 尚未选定，不是授权再分发的许可证名称。

## 2. 音阶 / Scale

以 C 大调练习为例，结构定义和练习调性分开；后续扩展自然小调、五声、布鲁斯、调式、和声/旋律小调及风格标签。

```json
{
  "schemaVersion": 1,
  "id": "scale.major",
  "kind": "scale",
  "nameKey": "content.scales.major.name",
  "descriptionKey": "content.scales.major.description",
  "intervals": ["1P", "2M", "3M", "4P", "5P", "6M", "7M"],
  "practiceTonic": "C",
  "styleTags": ["rock", "jazz"],
  "provenance": {
    "type": "original",
    "sourceUrls": [],
    "licenseStatus": "pending"
  }
}
```

风格标签是推荐入口，不意味着该音阶只能用于某风格。旋律小调上/下行的不同教学语境需要单独说明，不能依赖一个模糊标签。

## 3. 和弦构建 / Chord

此例为 Cmaj7；同类格式用于大/小/减/增三和弦、sus2/sus4，以及 maj7/7/m7/m7b5/dim7。9/11/13 属于后续扩展，不能混作首版已支持。

```json
{
  "schemaVersion": 1,
  "id": "chord.major-seventh",
  "kind": "chord",
  "nameKey": "content.chords.majorSeventh.name",
  "descriptionKey": "content.chords.majorSeventh.description",
  "symbolSuffix": "maj7",
  "intervals": ["1P", "3M", "5P", "7M"],
  "degreeLabels": ["R", "3", "5", "7"],
  "practiceTonic": "C",
  "expectedSpelling": ["C", "E", "G", "B"],
  "provenance": {
    "type": "original",
    "sourceUrls": [],
    "licenseStatus": "pending"
  }
}
```

转位、重复音、省略音、等音拼写和识别置信度属于练习/识别策略，不应在内容层隐含“必须匹配某一固定 MIDI 顺序”。

## 4. 指型 / Fingering

以下为 A 小调五声音阶第五把位练习形状，不宣称是所有教材统一编号的 CAGED 形状。`system` 可扩展 `caged` / `3nps`，命名和指法变体需要明确出处或原创说明；3NPS 示例应真实满足每弦三音，而不是给五声框型贴错标签。

```json
{
  "schemaVersion": 1,
  "id": "fingering.a-minor-pentatonic-position-5",
  "kind": "fingering",
  "nameKey": "content.fingerings.aMinorPentatonicPosition5.name",
  "tonic": "A",
  "intervals": ["1P", "3m", "4P", "5P", "7m"],
  "system": "position",
  "position": 5,
  "tuningMidiByString": [64, 59, 55, 50, 45, 40],
  "positions": [
    { "string": 6, "fret": 5, "degree": "R" },
    { "string": 6, "fret": 8, "degree": "b3" },
    { "string": 5, "fret": 5, "degree": "4" },
    { "string": 5, "fret": 7, "degree": "5" },
    { "string": 4, "fret": 5, "degree": "b7" },
    { "string": 4, "fret": 7, "degree": "R" },
    { "string": 3, "fret": 5, "degree": "b3" },
    { "string": 3, "fret": 7, "degree": "4" },
    { "string": 2, "fret": 5, "degree": "5" },
    { "string": 2, "fret": 8, "degree": "b7" },
    { "string": 1, "fret": 5, "degree": "R" },
    { "string": 1, "fret": 8, "degree": "b3" }
  ],
  "provenance": {
    "type": "original",
    "sourceUrls": [],
    "licenseStatus": "pending"
  }
}
```

调弦数组索引 0 对应第 1 弦。实际 MIDI 音高等于该弦空弦 MIDI 加品数；内容校验须验证 degree 与音高相符，不只检查 JSON 可解析。

## 5. 调内进行 / Diatonic Progression

以下是 C 大调 ii–V–I：Dm7 → G7 → Cmaj7。`suggestedParentScaleId` 指定母音阶，不声称每个音在每个和弦上的张力都相同；guide tones 和落点说明走 i18n 教学文本。

```json
{
  "schemaVersion": 1,
  "id": "progression.c-major-ii-v-i",
  "kind": "progression",
  "nameKey": "content.progressions.majorTwoFiveOne.name",
  "tonic": "C",
  "mode": "major",
  "meter": { "beatsPerBar": 4, "beatUnit": 4 },
  "steps": [
    { "degree": 2, "roman": "ii7", "chord": "Dm7", "bars": 1 },
    { "degree": 5, "roman": "V7", "chord": "G7", "bars": 1 },
    { "degree": 1, "roman": "Imaj7", "chord": "Cmaj7", "bars": 2 }
  ],
  "suggestedParentScaleId": "scale.major",
  "guideKey": "content.progressions.majorTwoFiveOne.guide",
  "styleTags": ["jazz"],
  "provenance": {
    "type": "original",
    "sourceUrls": [],
    "licenseStatus": "pending"
  }
}
```

后续还需 I–V–vi–IV 与 12 小节布鲁斯等示例。布鲁斯 I7/IV7/V7 应明确标记非严格大调顺阶用法；小调和借用和弦不能强行套用大调 I–vii° 规则。

## 6. 原创风格乐句 / Original Style Phrase

以下是本项目草拟的一小节 A 小调五声音阶练习，不摘自歌曲或课程。它示范结构和风格标签，不代表完整课程编排或 alphaTab 已能读取此 JSON。

```json
{
  "schemaVersion": 1,
  "id": "phrase.original-a-minor-rock-01",
  "kind": "phrase",
  "nameKey": "content.phrases.aMinorRock01.name",
  "explanationKey": "content.phrases.aMinorRock01.explanation",
  "styleTags": ["rock"],
  "fingeringId": "fingering.a-minor-pentatonic-position-5",
  "tonic": "A",
  "bpm": 80,
  "meter": { "beatsPerBar": 4, "beatUnit": 4 },
  "bars": 1,
  "notes": [
    { "startBeat": 0, "durationBeats": 1, "midi": 69, "string": 1, "fret": 5 },
    { "startBeat": 1, "durationBeats": 1, "midi": 72, "string": 1, "fret": 8 },
    { "startBeat": 2, "durationBeats": 1, "midi": 67, "string": 2, "fret": 8 },
    { "startBeat": 3, "durationBeats": 1, "midi": 69, "string": 1, "fret": 5 }
  ],
  "provenance": {
    "type": "original",
    "sourceUrls": [],
    "licenseStatus": "pending"
  }
}
```

Blues / Jazz / Funk / Metal 的示例采用相同原则：明确音阶/和弦背景、节奏、落点和原创来源。休止、连音、推弦、滑音、复音、力度、拍号变化及谱面资源格式是后续 schema 设计事项，不虚构已有支持。

## 7. 内容检查 / Planned Validation

Phase 1 的校验至少覆盖：必填字段与枚举、稳定 ID 唯一、引用存在、翻译键有 zh/en、音程与音高一致、弦/品合法、拍值与小节一致、来源/许可明确。上面的 80 BPM 只是示例速度，不是训练或性能阈值。

乐句转换为 alphaTab 支持的输入格式应在独立适配层实现；Guitar Pro / MusicXML 用户本地导入需另做解析、安全与授权边界验证。

## 8. 版权与导入规则 / Copyright & Imports

- 不内置受版权保护的歌曲谱、录音、伴奏或 Guitar Playback 课程内容，不复制课程文本/谱例改几个音冒充原创。
- 可以创作“某风格”的短乐句与进行；只引用歌曲名和和弦进行事实时，链接原课程/视频，不附受保护的具体配器、谱面或录音。
- 教学结构可参考 David Wallimann「以表达/即兴为中心」的思路，不复制其表达、素材与课程资产。
- 未来允许用户本地导入 Guitar Pro / MusicXML；默认留在用户设备。导入不自动取得上传、再分发或仓库收录授权。
- 每个外来资源记录来源、作者、许可证/授权证据与允许的使用方式；无授权依据的内容不纳入发布。
- 免费、可试听或代码库为 MIT，都不意味着对应歌曲/音色模型/采样可再分发。
- 项目 LICENSE 尚待用户选择；本轮不添加，不把原创示例标成 CC0 或其他未获确认的许可。
