# ADR-0004：用户导入分轨练习 / User-imported stems

状态：已采纳（本地候选，2026-12-11；未发布）

## 背景

用户希望“用真实曲目去掉吉他、贝斯，跟原版伴奏练”。应用不能内置、下载、抓取或代理受版权保护的录音/分轨（包括 YouTube、Spotify），也不搬运谱子。

## 决定

1. **只用用户自己提供的音频**：`#/songs`（`src/ui/SongsView.tsx`）导入本地文件——ZIP（`fflate`，MIT）或多选音频文件。忽略 `__MACOSX/`、`._*` 与非音频文件。按文件名归类（lead/rhythm guitar、Guitar* → 吉他；bass；drums；vox/vocal/VoxBg → 人声；organ/rhodes/keys → 键盘；其余 → 其他），用户可改。每轨静音/独奏/音量；“静音吉他和贝斯”一键。
2. **只有一个混音文件时**如实说明：去掉吉他需要先用外部分轨工具；不提供“近似去吉他”处理。
3. **不做浏览器内 AI 分轨**。评估：Demucs（htdemucs_6s 可分出 guitar）代码为 MIT，但预训练权重作者说明主要用于研究，吉他分离质量有限，CPU 很慢，仓库已归档；没有找到许可清楚、可在 iPhone Safari 内存/算力内运行的方案。只在来源清单中作为“在电脑上自行处理你合法拥有的歌曲”的外部工具说明，不集成。
4. **公开分轨来源清单**（`src/content/stemSources.json`，中英）：每条原页面链接、作者、协议名与协议链接、风格，以及来源页写明的 BPM/调（只写来源给出的值，不填和弦）。应用不转存、不内置、不代理下载任何音频；用户在原站下载后回到应用导入。导入的文件名/ZIP 名匹配清单条目，或用户填写了来源信息时，播放区显示署名、协议与原链接（满足 CC BY 署名）；无法确认来源的只标“我的文件”，不显示任何协议。
5. **同步播放**（`src/audio/stemPlayer.ts`）：所有轨解码为 AudioBuffer，在同一 AudioContext 上以同一个 `start(when, offset)` 启动，采样级同步；A–B 循环、预备拍、BPM/拍号/起始偏移、Tap tempo。按小节和弦（复用 Jam 的调内级数与 `jamChords`）显示当前/下一和弦，并可按和弦谱合成简单鼓组（复用 Jam 的合成鼓，开关和音量），与分轨使用同一时钟。
6. **内存策略**：IndexedDB 只存原始压缩字节（Dexie v3 新表 `songs`/`songFiles`；v1/v2 的 attempts 与录音库原样保留）。手机（`pointer: coarse`）解码时降为 22.05 kHz 单声道（OfflineAudioContext 重采样），桌面为设备采样率单声道。例：6 轨 × 221 s × 22.05 kHz × 4 字节 ≈ 117 MB。预算：手机软上限 120 MB（提示“建议在 Mac 上使用”）、硬上限 220 MB（拒绝解码）；桌面 600 MB / 1.2 GB。界面显示本机占用空间，删除需确认。
7. **变速推迟**：`AudioBufferSourceNode.playbackRate` 会改变音高；带 `preservesPitch` 的媒体元素各轨独立播放会漂移失步。在能同时保持音高与各轨同步之前不提供变速。

## 后果

- 降为单声道失去立体声声像，可接受（练习用途）；同步误差为 0（同一上下文同一启动时刻），与用户的弹奏/监听延迟另计。
- 未验证：iPhone Safari 对大文件的真实内存峰值、Safari 中 OfflineAudioContext 22.05 kHz 重采样、真实 ccMixter ZIP（测试只用合成 ZIP，沿用 ccMixter 文件名）。