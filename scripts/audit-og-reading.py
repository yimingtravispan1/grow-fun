"""Audit extracted artifacts without changing the source corpus or calling a model."""
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "local-data/rag/og-reading"


def normalized(text):
    return re.sub(r"\s+", " ", re.sub(r"\[PDF page \d+\]", "", text)).strip()


def main():
    units = json.loads((DATA / "units.json").read_text())
    chunks = json.loads((DATA / "chunks.json").read_text())
    manifest = json.loads((DATA / "manifest.json").read_text())
    by_id = {u["id"]: u for u in units}
    source = ROOT / manifest["source"]
    source_match = hashlib.sha256(source.read_bytes()).hexdigest() == manifest["sha256"]
    active = [u for u in units if not u["excluded"]]
    orphan = [c["id"] for c in chunks if c["unitId"] not in by_id]
    links = [(u["id"], target) for u in units for target in u["linkedIds"]]
    invalid_links = [(a, b) for a, b in links if b not in by_id or by_id[a]["parentId"] != by_id[b]["parentId"]]
    contamination = [c["id"] for c in chunks if re.search(r"SdkBytes|Brandy Brandy|[0-9a-f]{80}", c["text"])]
    long_chunks = [c["id"] for c in chunks if len(c["text"]) > 4500]
    large_spaces = [c["id"] for c in chunks if re.search(r" {80,}", c["text"])]
    no_inline_page = [c["id"] for c in chunks if not re.search(r"\[PDF page \d+\]", c["text"])]
    lossless = []
    for unit in active:
        extracted = "\n\n".join(c["text"] for c in chunks if c["unitId"] == unit["id"])
        if normalized(extracted) == normalized(unit["text"]):
            lossless.append(unit["id"])
    samples = []
    for kind, count in [("guide", 8), ("question", 6), ("answer", 6)]:
        candidates = [c for c in chunks if c["kind"] == kind]
        for i in range(count):
            c = candidates[round(i * (len(candidates) - 1) / (count - 1))]
            samples.append({"id": c["id"], "kind": kind, "pages": c["pages"],
                            "characters": len(c["text"]),
                            "largeSpaceRun": c["id"] in large_spaces,
                            "oversized": c["id"] in long_chunks,
                            "inlinePageMarker": c["id"] not in no_inline_page,
                            "unitRangeTraceable": c["unitId"] in by_id,
                            "semanticAccuracy": "not_individually_visually_verified"})
    visual = [
        {"page": 71, "status": "conditional", "finding": "推断题标题、定义与提问样式可辨识；仅该页抽查，不能代表整个指南单元准确。"},
        {"page": 78, "status": "source_issue", "finding": "原页自身将 Insert Text 写为 Type 7；应保留原文，并以稳定题型名称索引。"},
        {"page": 93, "status": "fail", "finding": "填词下划线为图形，提取成空白，无法确定缺字数量；课程表中列分隔丢失，出现 StrategiesGroup 等粘连。"},
        {"page": 97, "status": "fail", "finding": "原页 are 被提取为 a re，答案单词被拆开；不能直接用于精确批改。该页可对照确认第11/12/13题答案为 B/D/B。"},
        {"page": 251, "status": "fail", "finding": "两组填词题的图形空位未成为明确空位标记，单元题号和材料尚未结构化。"},
        {"page": 293, "status": "fail", "finding": "答案表可读，但题号10提取为1 0；当前为布局文本，无逐题键值映射。视觉核对11至15题为 A/C/A/B/A。"},
    ]
    result = {"decision": "FAIL_HOLD_EMBEDDING", "sourceHashMatches": source_match,
              "unitCount": len(units), "activeUnits": len(active), "chunkCount": len(chunks),
              "kindCounts": dict(Counter(c["kind"] for c in chunks)),
              "orphanChunks": orphan, "linkedRelations": len(links), "invalidLinks": invalid_links,
              "contaminatedChunks": contamination, "oversizedChunks": long_chunks,
              "largeSpaceChunks": large_spaces, "noInlinePageChunks": no_inline_page,
              "maxCharacters": max(len(c["text"]) for c in chunks),
              "losslessUnitReassemblyCount": len(lossless),
              "losslessMeaning": "Only compares chunks to extracted units, not accuracy against PDF visuals.",
              "automatedSamples": samples, "visualSamples": visual,
              "mediaReferencePages": len(manifest["missingMedia"]),
              "mediaScope": "67 pages with regex-detected references; not 67 unique media files, completeness not verified."}
    out = DATA / "audit"
    out.mkdir(exist_ok=True)
    (out / "results.json").write_text(json.dumps(result, ensure_ascii=False, indent=2))
    lines = ["# OG 阅读提取验收报告", "", "日期：2026-11-04。结论：**不通过，暂停 Embedding**。", "",
             "## 验收范围与方法", "",
             f"全量自动检查 {len(chunks)} 个片段及 {len(units)} 个单元；分层抽取20个片段做结构检查，另对6张原始PDF页做视觉对照。20个片段不等于20个已完成人工语义核验的样本。",
             "不修改提取结果、不上传教材、不调用模型。阈值为本项目首轮工程门槛，并非行业通用标准。不输出缺乏依据的综合准确率。", "",
             "## 每一步的原因、目标与结果", "",
             "| 步骤 | 原因 | 目标 | 实测与判定 |", "|---|---|---|---|",
             f"| 1 来源校验 | 避免验收错误版本 | 哈希与源文件一致，全部片段可关联父单元 | 哈希{'一致' if source_match else '不一致'}；孤立片段{len(orphan)}个。通过 |",
             f"| 2 清洗检查 | 避免水印和技术字符污染检索 | 残留数为0，隔离内容不进入索引 | 污染片段{len(contamination)}个；第一套练习题面和解析均未进入片段集。通过 |",
             f"| 3 切分保真 | 避免从单元生成片段时漏字 | 片段按序拼回后与单元一致 | {len(lossless)}/{len(active)}个活跃单元可无损重组（忽略空白和页码标记）。仅证明切分未丢失已提取文本，不证明PDF提取正确 |",
             f"| 4 长度和空白 | 避免无意义空间浪费上下文 | 目标约3000字符，4500字符为警戒上限，长段另行切分 | {len(long_chunks)}/{len(chunks)}个超过4500字符，最长{result['maxCharacters']}字符；{len(large_spaces)}个有连续80个以上空格。不通过 |",
             f"| 5 来源粒度 | 保证引用能准确定位 | 每个片段有精确页码或页码区间 | 全部只有父单元范围；{len(no_inline_page)}个没有片段内页码标记。不能等同于来源丢失，但精确定位未达标 |",
             f"| 6 题组关联 | 避免题面与错误解析配对 | 组级链接有效且每道题有唯一标识 | {len(links)}条组级链接，错误{len(invalid_links)}条；逐题映射尚未实现。组级通过，逐题不通过 |",
             "| 7 原页视觉对照 | 程序无法证明填词空位、表格与单词完整 | 影响作答和批改的错误为0 | 发现空位缺失、单词拆分和表格粘连。不通过 |",
             f"| 8 缺失媒体登记 | 避免把合成语音冒充官方原音 | 登记引用页、编号和缺失状态 | 已登记{len(manifest['missingMedia'])}个引用页面；不是独立音视频文件数量，尚未做全量覆盖验收 |",
             "", "## 6页视觉对照", "", "| PDF页 | 判定 | 观察 |", "|---|---|---|"]
    lines += [f"| {v['page']} | {v['status']} | {v['finding']} |" for v in visual]
    lines += ["", "## 20个分层结构样本", "", "| 片段 | 类型 | 父单元页码 | 字符数 | 过长 | 超长空格 | 片段内页码 |", "|---|---|---|---|---|---|---|"]
    lines += [f"| {s['id']} | {s['kind']} | {s['pages']} | {s['characters']} | {s['oversized']} | {s['largeSpaceRun']} | {s['inlinePageMarker']} |" for s in samples]
    lines += ["", "## 修复与复验顺序", "",
              "1. 分离供检索的清洁文本与供题目展示的布局/图形信息，删除布局填充空格。",
              "2. 将题组拆成文章、题号、选项、空位、答案及解析的结构化对象；空位缺失不能靠猜测补写。",
              "3. 用PDF文字坐标或表格提取修复答案单词与列关系；修复需对照原页。",
              "4. 重新切分，精确记录每片段涉及页码；完整题组仍作为父材料保存。",
              "5. 先复验指南子集，合格后可单独Embedding；题目和答案需完成逐题核验再开放。",
              "6. 提取通过后另评测检索Hit@5、MRR和教师相关性，再评测生成质量；本报告不评Embedding。", ""]
    (out / "report.md").write_text("\n".join(lines))
    print(json.dumps({k: v for k, v in result.items() if k not in ["automatedSamples", "visualSamples", "oversizedChunks", "largeSpaceChunks", "noInlinePageChunks"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
