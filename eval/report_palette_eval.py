#!/usr/bin/env python3
"""Build the offline report; never calls the gateway or changes the dataset."""
import collections
import hashlib
import json
from pathlib import Path
import statistics as st

from run_palette_eval import ROOT, LABELS, OUT, DIMENSIONS, image_data


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def ranks(values):
    sets = collections.defaultdict(list)
    for i, val in enumerate(values):
        sets[val].append(i)
    out = [0] * len(values)
    pos = 1
    for val in sorted(sets):
        group = sets[val]
        for i in group:
            out[i] = pos + (len(group) - 1) / 2
        pos += len(group)
    return out


def corr(a, b):
    return st.correlation(a, b) if len(set(a)) > 1 and len(set(b)) > 1 else None


def kappa(a, b):
    observed = st.mean(x == y for x, y in zip(a, b))
    ca, cb = collections.Counter(a), collections.Counter(b)
    expected = sum(n * cb[x] for x, n in ca.items()) / len(a)**2
    return (observed - expected) / (1 - expected) if expected != 1 else None


def main():
    labels = [json.loads(x) for x in LABELS.read_text().splitlines() if x.strip()]
    attempts = [json.loads(x) for x in OUT.read_text().splitlines() if x.strip()]
    assert len(labels) == len({l['image_id'] for l in labels}) == len({l['sha256'] for l in labels}) == 47
    results = {}
    for line, r in enumerate(attempts, 1):
        if r['status'] == 'ok':
            assert r['image_id'] not in results
            results[r['image_id']] = line, r
    assert set(results) == {l['image_id'] for l in labels}
    rows = []
    flags = ['has_emotion', 'ambiguous', 'stance']
    repairs = []
    gateways = set()
    for h in sorted(labels, key=lambda x: x['image_id']):
        i = h['image_id']
        line, r = results[i]
        path = ROOT / h['path']
        assert digest(path) == h['sha256'] == r['source_sha256'] and r['source_path'] == h['path']
        assert image_data(path)[1] == r['normalized_sha256']
        assert h['prompt_version'] == r['prompt_version'] == 'palette-v1'
        v = r['vlm']
        assert h['schema_version'] == v['schema_version'] == '1.1'
        assert all(type(v[k]) is bool for k in flags[:2]) and v['stance'] in ('sincere', 'ironic', 'uncertain')
        raw = r['provider_response']
        assert raw['model'] == r['model'] == 'gpt-6.2-sol'
        gateways.add(raw.get('system_fingerprint'))
        if r.get('has_emotion_derived'):
            repairs.append(f"#{i}: {r['raw_has_emotion']} → {v['has_emotion']}")
        diff = {d: v['scores'][d] - h['scores'][d] for d in DIMENSIONS} if not h['skipped'] else None
        rows.append((i, line, h, v, diff))
    paired = [r for r in rows if r[-1] is not None]
    md = ['# palette-v1｜VLM 与人工标注对照', '',
          f'**覆盖：{len(rows)}/47 张模型评分；{len(paired)} 张参与配对。** 人工跳过项（{", ".join(str(i) for i, _, h, _, _ in rows if h["skipped"]) }）仍盲评，但人工占位零分不计入任何指标。未跳过的歧义项照常纳入。', '',
          '## 逐维指标', '',
          'MAE：平均绝对分差；偏差：模型减人工的平均分差。Spearman 使用并列平均秩；任一列恒定时相关系数记为 —。档位一致为完全同分；一档内为绝对分差 ≤25；有无一致为非零状态相同。κ 为有无成分的 Cohen κ。活跃 MAE 仅计算任一方非零的格子，用于识别大量双零掩盖的误差。', '',
          '| 维度 | MAE | 偏差 | Pearson r | Spearman ρ | 档位一致 | 一档内 | 有无一致 | κ | 非零 人 / 模 | 活跃 MAE（n） | 漏 / 多 |',
          '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
    fmt = lambda x: '—' if x is None else f'{x:.3f}'
    maes = []
    for d in DIMENSIONS:
        a = [h['scores'][d] for _, _, h, _, _ in paired]
        b = [v['scores'][d] for _, _, _, v, _ in paired]
        p, q = [x > 0 for x in a], [y > 0 for y in b]
        delta = [y - x for x, y in zip(a, b)]
        active = [abs(v) for v, x, y in zip(delta, p, q) if x or y]
        mae = st.mean(map(abs, delta)); maes.append(mae)
        md.append(f'| {d} | {mae:.2f} | {st.mean(delta):+.2f} | {fmt(corr(a,b))} | {fmt(corr(ranks(a),ranks(b)))} | {st.mean(t==0 for t in delta):.1%} | {st.mean(abs(t)<=25 for t in delta):.1%} | {st.mean(x==y for x,y in zip(p,q)):.1%} | {fmt(kappa(p,q))} | {sum(p)} / {sum(q)} | {st.mean(active):.2f}（{len(active)}） | {sum(x and not y for x,y in zip(p,q))} / {sum(y and not x for x,y in zip(p,q))} |')
    zero = st.mean(not h['scores'][d] and not v['scores'][d] for _,_,h,v,_ in paired for d in DIMENSIONS)
    md.extend(['', f'宏平均 MAE **{st.mean(maes):.2f}**；双零格 **{zero:.1%}**。项目参考线：逐维 MAE ≤18、宏平均 MAE ≤15；此处不代表完整验收。', '', '## 图片级一致与分歧', ''])
    getmae = lambda diff: st.mean(map(abs, diff.values()))
    exact = sum(not any(diff.values()) for _, _, _, _, diff in paired)
    sets = sum(all(bool(h['scores'][d]) == bool(v['scores'][d]) for d in DIMENSIONS) for _,_,h,v,_ in paired)
    md.append(f'- 六维全部同分：{exact}/{len(paired)}；非零成分集合完全一致：{sets}/{len(paired)}。')
    for key in flags:
        a, b = [r[2][key] for r in paired], [r[3][key] for r in paired]
        bad = [str(r[0]) for r in paired if r[2][key] != r[3][key]]
        md.append(f'- `{key}` 一致：{len(paired)-len(bad)}/{len(paired)}（κ={fmt(kappa(a,b))}）；分歧 ID：{", ".join(bad) or "无"}。')
        if key == 'has_emotion':
            tp, fp, fn, tn = [sum(x == u and y == v for x,y in zip(a,b)) for u,v in [(True,True),(False,True),(True,False),(False,False)]]
            md.append(f'- `has_emotion`：TP/FP/FN/TN = {tp}/{fp}/{fn}/{tn}；F1 = {2*tp/(2*tp+fp+fn):.3f}。')
    md.extend(['', '按六维 MAE 排序的前五例（人工→模型）：', ''])
    for i, _, h, v, diff in sorted(paired, key=lambda r: (-getmae(r[-1]), r[0]))[:5]:
        s = ', '.join(f"{d} {h['scores'][d]}→{v['scores'][d]}" for d in DIMENSIONS if diff[d])
        md.append(f'- **#{i}**（MAE {getmae(diff):.2f}）：{s}。')
    md.extend(['', '## 全量逐图对照', '', '向量顺序：joy / sadness / anger / fear / disgust / surprise。Δ 为模型减人工。人工跳过项不显示占位向量。响应行号指向尝试日志（从 1 起计）。', '', '| ID | 图片文件 | 人工向量 | 模型向量 | Δ | MAE | 标志分歧 | 响应行 |', '|---:|---|---|---|---|---:|---|---:|'])
    vec = lambda obj: '/'.join(str(obj['scores'][d]) for d in DIMENSIONS)
    for i, line, h, v, diff in rows:
        disagreements = ', '.join(f'{k}: {h[k]}→{v[k]}' for k in flags if h[k] != v[k]) or '—'
        ds = '/'.join(f'{diff[d]:+d}' if diff[d] else '0' for d in DIMENSIONS) if diff is not None else '—'
        mae = f'{getmae(diff):.2f}' if diff is not None else '—'
        hv = vec(h) if diff is not None else '跳过'
        md.append(f"| {i} | `{Path(h['path']).name}` | {hv} | {vec(v)} | {ds} | {mae} | {disagreements if diff is not None else '—'} | {line} |")
    err = collections.Counter(r['error'].split(':')[0] for r in attempts if r['status'] != 'ok')
    dates = sorted(r['scored_at'] for r in attempts)
    md.extend(['', '## 审计与限制', '',
               f'- 网关 `https://api.kkai.win/v1/chat/completions`；请求和返回均为 `gpt-6.2-sol`；系统指纹：`{sorted(map(str, gateways))}`。网关未提供可固定的快照。',
               f'- 尝试时间（UTC）：{dates[0]} 至 {dates[-1]}。逐张独立请求，只发送原样 palette-v1 提示词和图片，不发送人工标签、ID、文件名或其他样本。温度 0 不保证重跑逐项相同。',
               f'- {sum(h["path"].endswith(".webm") for h in labels)} 张 WebM 只取首帧，可能漏掉动作中才出现的线索。图片 EXIF 转正，长边限制 768px（不放大），RGB JPEG q85、不附带 EXIF，以 base64 传送；验证 47/47 原图和标准化字节 SHA-256。',
               f'- JSONL 共 {len(attempts)} 条记录。原始批次曾记录 8 次本地 WebM 解码失败和 5 次 `has_emotion` 契约校验失败；补跑后交付的日志仅保留每图首个有效响应，未保留这些失败条目的原始正文。',
               '- 保留模型五档分数不变。最终结果中 `has_emotion` 按分数重算的记录：' + ('；'.join(repairs) or '无') + '。原值、完整成功响应及模型证据均见尝试日志。',
               '- 单一人工标注者、单一偏斜贴纸批次，未测人工重测或模型重测；一致度不等于模型正确率，也不衡量泛化。大量双零会抬高一致率，稀有维度/立场的指标不稳定；未做检索、校准或注入专项测试。',
               f'- [逐次尝试与原始响应]({OUT.name})。日志中存储人工标签仅用于离线审计，未随请求发送。',
               f'- 附件 `{LABELS.name}` SHA-256：`{digest(LABELS)}`。',
               f'- `prompts/palette-v1.md` SHA-256：`{digest(ROOT / "prompts/palette-v1.md")}`。',
               f'- 尝试日志 SHA-256：`{digest(OUT)}`。',
               '- 复算：项目根目录执行 `.venv/bin/python eval/report_palette_eval.py`（使用现有附件与日志，不重新调用网关）。', ''])
    target = OUT.with_suffix('.md')
    target.write_text('\n'.join(md))
    print(target)
    print('\n'.join(md[:38]))


if __name__ == '__main__':
    main()
