# palette-v1｜VLM 与人工标注对照

**覆盖：47/47 张模型评分；43 张参与配对。** 人工跳过项（20, 22, 31, 33）仍盲评，但人工占位零分不计入任何指标。未跳过的歧义项照常纳入。

## 逐维指标

MAE：平均绝对分差；偏差：模型减人工的平均分差。Spearman 使用并列平均秩；任一列恒定时相关系数记为 —。档位一致为完全同分；一档内为绝对分差 ≤25；有无一致为非零状态相同。κ 为有无成分的 Cohen κ。活跃 MAE 仅计算任一方非零的格子，用于识别大量双零掩盖的误差。

| 维度 | MAE | 偏差 | Pearson r | Spearman ρ | 档位一致 | 一档内 | 有无一致 | κ | 非零 人 / 模 | 活跃 MAE（n） | 漏 / 多 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| joy | 13.37 | -2.91 | 0.417 | 0.552 | 67.4% | 86.0% | 81.4% | 0.577 | 13 / 15 | 31.94（18） | 3 / 5 |
| sadness | 12.21 | -8.72 | 0.209 | 0.092 | 69.8% | 86.0% | 72.1% | 0.037 | 11 / 3 | 40.38（13） | 10 / 2 |
| anger | 9.88 | -1.74 | 0.397 | 0.312 | 79.1% | 83.7% | 83.7% | 0.278 | 7 / 4 | 47.22（9） | 5 / 2 |
| fear | 10.47 | -9.30 | 0.369 | 0.336 | 74.4% | 88.4% | 76.7% | 0.274 | 12 / 4 | 34.62（13） | 9 / 1 |
| disgust | 17.44 | -16.28 | -0.104 | -0.121 | 58.1% | 81.4% | 58.1% | -0.046 | 17 / 1 | 41.67（18） | 17 / 1 |
| surprise | 23.26 | -5.81 | 0.246 | 0.153 | 41.9% | 72.1% | 55.8% | 0.071 | 18 / 15 | 38.46（26） | 11 / 8 |

宏平均 MAE **14.44**；双零格 **62.4%**。项目参考线：逐维 MAE ≤18、宏平均 MAE ≤15；此处不代表完整验收。

## 图片级一致与分歧

- 六维全部同分：6/43；非零成分集合完全一致：7/43。
- `has_emotion` 一致：32/43（κ=0.307）；分歧 ID：5, 11, 15, 16, 17, 26, 28, 36, 40, 41, 46。
- `has_emotion`：TP/FP/FN/TN = 27/5/6/5；F1 = 0.831。
- `ambiguous` 一致：34/43（κ=0.396）；分歧 ID：5, 11, 15, 16, 17, 28, 32, 36, 43。
- `stance` 一致：24/43（κ=-0.023）；分歧 ID：1, 2, 4, 5, 10, 14, 15, 16, 17, 18, 19, 26, 28, 38, 40, 41, 42, 44, 45。

按六维 MAE 排序的前五例（人工→模型）：

- **#9**（MAE 33.33）：joy 0→75, anger 50→0, surprise 75→0。
- **#34**（MAE 33.33）：anger 50→0, disgust 75→0, surprise 0→75。
- **#8**（MAE 29.17）：sadness 100→0, fear 50→0, surprise 0→25。
- **#42**（MAE 29.17）：anger 75→0, disgust 50→0, surprise 0→50。
- **#47**（MAE 29.17）：anger 25→0, fear 75→0, disgust 25→0, surprise 0→50。

## 全量逐图对照

向量顺序：joy / sadness / anger / fear / disgust / surprise。Δ 为模型减人工。人工跳过项不显示占位向量。响应行号指向尝试日志（从 1 起计）。

| ID | 图片文件 | 人工向量 | 模型向量 | Δ | MAE | 标志分歧 | 响应行 |
|---:|---|---|---|---|---:|---|---:|
| 1 | `AgAD1RAAAvOcgVU.webp` | 0/0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | 0.00 | stance: sincere→uncertain | 1 |
| 2 | `AgAD4CUAAokIqEo.webp` | 0/50/0/25/25/0 | 0/0/0/0/0/50 | 0/-50/0/-25/-25/+50 | 25.00 | stance: sincere→uncertain | 2 |
| 3 | `AgAD61EAAuQ8YEk.webp` | 0/0/0/25/0/100 | 0/0/0/0/0/75 | 0/0/0/-25/0/-25 | 8.33 | — | 3 |
| 4 | `AgAD8CMAAjxISFQ.webm` | 0/0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | 0.00 | stance: sincere→uncertain | 4 |
| 5 | `AgAD8REAAsPxmVQ.webm` | 0/50/0/0/0/25 | 0/0/0/0/0/0 | 0/-50/0/0/0/-25 | 12.50 | has_emotion: True→False, ambiguous: False→True, stance: sincere→uncertain | 5 |
| 6 | `AgADAh8AAr-s0FY.webp` | 75/0/0/0/0/50 | 25/0/0/0/0/0 | -50/0/0/0/0/-50 | 16.67 | — | 6 |
| 7 | `AgADaVQAAlvGaUk.webp` | 75/0/0/0/25/50 | 25/0/0/0/0/25 | -50/0/0/0/-25/-25 | 16.67 | — | 7 |
| 8 | `AgADBCkAArjn6Vc.webp` | 0/100/0/50/0/0 | 0/0/0/0/0/25 | 0/-100/0/-50/0/+25 | 29.17 | — | 8 |
| 9 | `AgADCCUAArhWsUo.webp` | 0/0/50/25/0/75 | 75/0/0/25/0/0 | +75/0/-50/0/0/-75 | 33.33 | — | 9 |
| 10 | `AgADChEAAmWP4VU.webp` | 25/0/75/0/50/0 | 25/0/100/0/0/0 | 0/0/+25/0/-50/0 | 12.50 | stance: sincere→uncertain | 10 |
| 11 | `AgADClYAAkiXaEk.webp` | 0/0/0/0/0/0 | 25/0/0/0/0/25 | +25/0/0/0/0/+25 | 8.33 | has_emotion: False→True, ambiguous: True→False | 11 |
| 12 | `AgADdBMAAnPmYVQ.webp` | 100/0/0/0/0/0 | 25/0/0/0/0/0 | -75/0/0/0/0/0 | 12.50 | — | 12 |
| 13 | `AgADDCYAAuokgVQ.webp` | 75/0/0/25/0/25 | 0/25/0/0/0/0 | -75/+25/0/-25/0/-25 | 25.00 | — | 13 |
| 14 | `AgADdhkAAq7ioFc.webm` | 0/0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | 0.00 | stance: sincere→uncertain | 14 |
| 15 | `AgADdiMAAkH4UUo.webp` | 0/0/0/0/0/0 | 0/0/0/25/0/0 | 0/0/0/+25/0/0 | 4.17 | has_emotion: False→True, ambiguous: True→False, stance: sincere→uncertain | 15 |
| 16 | `AgADdQADbZWvAAE.webp` | 0/50/0/50/25/0 | 0/0/0/0/0/0 | 0/-50/0/-50/-25/0 | 20.83 | has_emotion: True→False, ambiguous: False→True, stance: sincere→uncertain | 16 |
| 17 | `AgADeRMAAv1M-VQ.webm` | 0/0/0/0/25/50 | 0/0/0/0/0/0 | 0/0/0/0/-25/-50 | 12.50 | has_emotion: True→False, ambiguous: False→True, stance: sincere→uncertain | 17 |
| 18 | `AgADExEAAnKG-FY.webp` | 25/0/0/0/50/25 | 25/0/0/0/0/0 | 0/0/0/0/-50/-25 | 12.50 | stance: sincere→uncertain | 18 |
| 19 | `AgADfF8AAvqoYUk.webp` | 0/0/0/25/50/75 | 25/0/0/25/0/50 | +25/0/0/0/-50/-25 | 16.67 | stance: sincere→uncertain | 19 |
| 20 | `AgADfhwAAp0NGFc.webp` | 跳过 | 25/0/0/0/0/0 | — | — | — | 20 |
| 21 | `AgADg08AAqZImUk.webp` | 0/0/25/0/75/0 | 0/0/75/0/0/0 | 0/0/+50/0/-75/0 | 20.83 | — | 21 |
| 22 | `AgADkCIAAh8HoFA.webm` | 跳过 | 0/0/0/0/0/0 | — | — | — | 22 |
| 23 | `AgADKhsAAvUpGFc.webp` | 50/0/0/0/0/50 | 25/0/0/0/0/0 | -25/0/0/0/0/-50 | 12.50 | — | 23 |
| 24 | `AgADKUwAAuEomEk.webp` | 0/25/0/0/0/50 | 50/0/0/0/0/0 | +50/-25/0/0/0/-50 | 20.83 | — | 24 |
| 25 | `AgADkVgAAvgBYUk.webp` | 25/0/0/0/0/75 | 50/0/0/0/0/0 | +25/0/0/0/0/-75 | 16.67 | — | 25 |
| 26 | `AgADLA0AAjqfuVE.webp` | 0/25/50/0/25/0 | 0/0/0/0/0/0 | 0/-25/-50/0/-25/0 | 16.67 | has_emotion: True→False, stance: sincere→uncertain | 26 |
| 27 | `AgADLFIAAmXxaEk.webp` | 0/0/0/50/25/50 | 0/0/0/0/0/25 | 0/0/0/-50/-25/-25 | 16.67 | — | 27 |
| 28 | `AgADNBUAAt9QqFc.webp` | 0/25/0/0/100/0 | 0/0/0/0/0/0 | 0/-25/0/0/-100/0 | 20.83 | has_emotion: True→False, ambiguous: False→True, stance: sincere→uncertain | 28 |
| 29 | `AgADnFMAArvZYEk.webp` | 25/0/0/0/0/0 | 25/0/0/0/0/0 | 0/0/0/0/0/0 | 0.00 | — | 29 |
| 30 | `AgADoSQAApFIqUo.webp` | 25/0/0/0/0/50 | 0/50/0/0/0/0 | -25/+50/0/0/0/-50 | 20.83 | — | 30 |
| 31 | `AgADoTQAAiK_IFQ.webm` | 跳过 | 0/0/0/0/0/0 | — | — | — | 31 |
| 32 | `AgADPgwAAnexYFY.webp` | 50/0/0/0/25/0 | 25/0/0/0/0/0 | -25/0/0/0/-25/0 | 8.33 | ambiguous: False→True | 32 |
| 33 | `AgADPiEAArElKEs.webp` | 跳过 | 0/0/0/0/0/0 | — | — | — | 33 |
| 34 | `AgADPVIAAsv-aUk.webp` | 0/0/50/0/75/0 | 0/0/0/0/0/75 | 0/0/-50/0/-75/+75 | 33.33 | — | 34 |
| 35 | `AgADPyQAAg_aQVY.webm` | 0/75/0/100/0/25 | 0/50/50/25/0/25 | 0/-25/+50/-75/0/0 | 25.00 | — | 35 |
| 36 | `AgADQRQAAusY8FU.webp` | 0/0/0/0/0/0 | 0/0/0/0/0/50 | 0/0/0/0/0/+50 | 8.33 | has_emotion: False→True, ambiguous: True→False | 36 |
| 37 | `AgADRBcAAgH1SFY.webm` | 25/0/0/0/0/50 | 0/0/0/0/0/75 | -25/0/0/0/0/+25 | 8.33 | — | 37 |
| 38 | `AgADRCEAAsH-yFA.webp` | 0/0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | 0.00 | stance: sincere→uncertain | 38 |
| 39 | `AgADrRsAArwJoVc.webp` | 0/25/0/25/0/75 | 0/0/0/0/0/50 | 0/-25/0/-25/0/-25 | 12.50 | — | 39 |
| 40 | `AgADT2YAAq0AAWFJ.webp` | 0/25/0/0/50/0 | 0/0/0/0/0/0 | 0/-25/0/0/-50/0 | 12.50 | has_emotion: True→False, stance: sincere→uncertain | 40 |
| 41 | `AgADuSIAAm8LmFQ.webp` | 0/0/0/0/0/0 | 0/0/0/0/0/25 | 0/0/0/0/0/+25 | 4.17 | has_emotion: False→True, stance: sincere→uncertain | 41 |
| 42 | `AgADxB8AAoNskFE.webp` | 0/0/75/0/50/0 | 0/0/0/0/0/50 | 0/0/-75/0/-50/+50 | 29.17 | stance: sincere→uncertain | 42 |
| 43 | `AgADyiQAAjakiVc.webm` | 0/50/0/25/0/25 | 25/0/0/0/0/0 | +25/-50/0/-25/0/-25 | 20.83 | ambiguous: False→True | 43 |
| 44 | `AgADyRgAAqtKUUs.webm` | 0/0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | 0.00 | stance: sincere→uncertain | 44 |
| 45 | `AgADzR8AApgc-Fc.webp` | 75/0/0/0/25/0 | 75/0/0/0/0/0 | 0/0/0/0/-25/0 | 4.17 | stance: ironic→sincere | 45 |
| 46 | `AgADZx4AAuPEaFQ.webp` | 0/0/0/0/0/0 | 0/0/50/0/25/0 | 0/0/+50/0/+25/0 | 12.50 | has_emotion: False→True | 46 |
| 47 | `AgAEYAACJ_5gSQ.webp` | 0/0/25/75/25/0 | 0/0/0/0/0/50 | 0/0/-25/-75/-25/+50 | 29.17 | — | 47 |

## 审计与限制

- 网关 `https://api.kkai.win/v1/chat/completions`；请求和返回均为 `gpt-6.2-sol`；系统指纹：`['None']`。网关未提供可固定的快照。
- 尝试时间（UTC）：2026-12-13T08:01:32.409714+00:00 至 2026-12-13T08:08:32.122836+00:00。逐张独立请求，只发送原样 palette-v1 提示词和图片，不发送人工标签、ID、文件名或其他样本。温度 0 不保证重跑逐项相同。
- 10 张 WebM 只取首帧，可能漏掉动作中才出现的线索。图片 EXIF 转正，长边限制 768px（不放大），RGB JPEG q85、不附带 EXIF，以 base64 传送；验证 47/47 原图和标准化字节 SHA-256。
- JSONL 共 47 条记录。原始批次曾记录 8 次本地 WebM 解码失败和 5 次 `has_emotion` 契约校验失败；补跑后交付的日志仅保留每图首个有效响应，未保留这些失败条目的原始正文。
- 保留模型五档分数不变。最终结果中 `has_emotion` 按分数重算的记录：无。原值、完整成功响应及模型证据均见尝试日志。
- 单一人工标注者、单一偏斜贴纸批次，未测人工重测或模型重测；一致度不等于模型正确率，也不衡量泛化。大量双零会抬高一致率，稀有维度/立场的指标不稳定；未做检索、校准或注入专项测试。
- [逐次尝试与原始响应](palette-v1-kkai-gpt-20261213.jsonl)。日志中存储人工标签仅用于离线审计，未随请求发送。
- 附件 `doc_e66cf6cbb9ed_labels-bighu-20261213-1555.jsonl` SHA-256：`db1d8658d3b070741a09fae9a178da3106730ed9ea9e1f8461be9d99d7dd17b2`。
- `prompts/palette-v1.md` SHA-256：`46dabda144eaec2390cfb3ce556414db62f2612bde628e2beb5e1f84efbf4054`。
- 尝试日志 SHA-256：`16931b38189047d312d2739ff8b04ded31cbdae9bee5d334254922593027e28a`。
- 复算：项目根目录执行 `.venv/bin/python eval/report_palette_eval.py`（使用现有附件与日志，不重新调用网关）。
