# ADR-0005：内置 CC 分轨练习曲 / Built-in CC-licensed stems

状态：已采纳（2026-12-11；已随 c2f2885 发布）。部分取代 [ADR-0004](ADR-0004-user-imported-stems.md) 中“应用不托管任何音频”的规定，仅限本文列出的范围。

## 背景

用户要求在“我的分轨”页内置 3 套适合练习的分轨，打开即可使用。ADR-0004 原先只允许用户导入自己的音频。

## 决定

1. **只内置协议允许转载的 Creative Commons 分轨**：CC BY、BY-SA、BY-NC、BY-NC-SA（不允许 ND、不允许无协议或“仅个人使用”）。`src/content/builtinStems.ts` 的校验会拒绝其他协议，并要求协议链接与名称/版本一致、原页面为 ccMixter 链接、每轨文件名与大小与磁盘一致。Mixing Secrets / Cambridge MT、Karaoke Version、MedleyDB、NIN 等仍然只给链接（`stemSources.json`），不内置。
2. **当前 3 套**（均来自 ccMixter，作者 Admiral Bob）：
   - 《Slow Blues Backing Track in Cm》（2010，CC BY 3.0，<https://ccmixter.org/files/admiralbob77/28495>），C 小调，55 BPM。作者要求署名并附原页面链接，且不得登记 ContentID——这两点写入 `ATTRIBUTION.txt` 与界面说明。
   - 《Vocalist Sting Operation》（2022，CC BY 3.0，<https://ccmixter.org/files/admiralbob77/65897>），A，79 BPM。
   - 《Chardonnay 2007 (A good year)》feat. Mind Map That!（2010，CC BY-NC 3.0，<https://ccmixter.org/files/admiralbob77/28658>），105 BPM，调为分析估计（E 小调）。界面明示“非商业（NC）”。
   - 原计划的 brad sucks《Total Breakdown》(16636, CC BY-NC 3.0) 的下载主机 ccmixtermedia.org 在开发网络中无法解析，没有绕过网络限制去取；以 Admiral Bob（与前两首同作者，非 brad sucks）的同协议（CC BY-NC 3.0）、同为 105 BPM 摇滚风格的 Chardonnay 2007 替代。Total Breakdown 仍保留在来源清单中作为外链。
3. **改动并如实标注**：全部转码为单声道 44.1 kHz、96 kbps MP3，按最短轨对齐尾部并加 0.5 s 淡出；为控制手机解码内存，把非练习用的伴奏轨合并（Slow Blues：鼓 + Rhodes → `drums-rhodes.mp3`；Vocalist：Organ + Rhodes → `keys-organ-rhodes.mp3`）。每个目录的 `ATTRIBUTION.txt` 写明曲名、作者、年份、原页面、协议与协议链接和全部改动；界面显示“已转码/压缩并合并部分轨，非原始文件”。
4. **按需加载，不预缓存**：音频放在同源静态目录 `public/stems/<id>/`，Workbox `globIgnores` 排除 `stems/**`，首次安装不下载。用户点击“加载”才逐轨下载（显示进度、可失败重试，失败不保存半成品），解码成功后存进 IndexedDB（与用户导入共用 `songs`/`songFiles` 表，`SongMeta.builtinId` 标记，无需新的 Dexie 版本），之后离线可用；删除需确认，删除后可重新加载；重复点击直接打开已存副本、不重复建库。内置曲与“我导入的分轨”分开展示。
5. **预填但不编造**：打开后自动填好轨道角色、默认静音吉他（贝斯/鼓/键盘保留）、来源页的 BPM/调/拍号。第 1 小节起点和初始和弦谱只来自对分轨的分析（鼓轨起拍、按小节贝斯根音），界面标“自动估计，可能有误，可编辑”；准确度不够就留空：
   - Slow Blues：起点 8.73 s（鼓入点，= 55 BPM 的 2 小节，贝斯弱起在 3.26 s），12 小节 `i i i i iv iv i i v v i i`，根音逐小节吻合；v 是 Gm 还是 G7 未确认，界面注明。
   - Vocalist：起点 0（DAW 网格），A | D–G 小节中换和弦，和弦谱留空。
   - Chardonnay：起点 2.29 s（= 105 BPM 1 小节，鼓入点），调为估计，和弦谱留空。
6. **内存**：手机按 22.05 kHz 单声道解码（88.2 KB/s/轨）。三首解码后约 99.3 / 96.6 / 56.8 MB，均低于 120 MB 软上限。切换歌曲时先停止播放、清空播放器缓冲并不在 React 状态里保存 AudioBuffer，旧歌的 PCM 在新歌解码前即可回收；不靠自动删除用户库数据来降低占用。
7. **许可边界**：项目代码没有 LICENSE 文件；这些音频不属于项目代码的任何许可范围，各自按其 CC 协议授权。`public/third-party-notices.txt` 指向各目录的 `ATTRIBUTION.txt`。

## 后果

- 仓库与部署增加约 34 MB 静态音频（只在用户点击时下载）。
- 降为单声道并压缩，音质低于原始分轨，可接受（练习用途）。
- 未验证：物理 iPhone Safari 的真实内存峰值与解码；各轨实际耳感平衡（只做了电平测量）；Slow Blues v 级和弦性质。
