"""Read-only source extraction; generated corpus stays outside version control."""
import hashlib
import json
import re
from pathlib import Path
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "local-data" / "sources" / "The_Official_Guide_to_the_TOEFL_iBT_Test_Pocket_Edition.pdf"
OUT = ROOT / "local-data" / "rag" / "og-reading"


def clean(text):
    text = text.split("Brandy Brandy")[0]
    text = re.sub(r"SdkBytes\(.*", "", text, flags=re.S)
    text = re.sub(r"^.*THE OFFICIAL GUIDE.*ETS\.ORG/TOEFL.*$", "", text, flags=re.M)
    text = re.sub(r"^CHAPTER \d+:.*$", "", text, flags=re.M)
    # Repair common extraction artifacts only; preserve cloze spacing and spelling.
    for old, new in {"T ype": "Type", "T asks": "Tasks", "T ask": "Task", "T ext": "Text", "T est": "Test"}.items():
        text = text.replace(old, new)
    return text.strip()


def main():
    reader = PdfReader(SOURCE)
    OUT.mkdir(parents=True, exist_ok=True)
    source_hash = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    pages = {p: clean(reader.pages[p - 1].extract_text(extraction_mode="layout")) for p in range(1, len(reader.pages) + 1)}
    units = []

    def unit(id, title, start, end, kind, parent=None, linked=None, excluded=False):
        units.append({"id": id, "title": title, "kind": kind, "pages": [start, end],
                      "parentId": parent, "linkedIds": linked or [], "excluded": excluded,
                      "text": "\n\n".join(f"[PDF page {p}]\n{pages[p]}" for p in range(start, end + 1))})

    guides = [
        ("tasks", "Reading task types", 50, 50),
        ("complete-words", "Complete the Words: task and strategies", 51, 53),
        ("academic-passage", "Read in Daily Life and Academic Passage", 53, 55),
        ("factual", "Factual and Negative Factual Questions", 56, 59),
        ("vocabulary", "Vocabulary Questions", 60, 61),
        ("select-sentence", "Select the Sentence Questions", 62, 63),
        ("simplification", "Sentence Simplification Questions", 64, 65),
        ("reference", "Reference Questions", 66, 70),
        ("inference", "Inference Questions", 71, 73),
        ("purpose", "Rhetorical Purpose Questions", 74, 77),
        ("insert-text", "Insert Text Questions", 78, 83),
        ("strategies", "Reading strategies and time management", 84, 85),
    ]
    for key, title, start, end in guides:
        unit("guide-" + key, title, start, end, "guide")
    # A set is the lossless parent. Children are retrieval windows, not standalone questions.
    # Set 1 is quarantined because a visibly unrelated sentence occurs in the original p86.
    for index, start in enumerate(range(86, 128, 7), 1):
        prefix = f"practice-{index}"
        unit(prefix + "-questions", f"Reading Practice Set {index}: materials and questions", start, start + 3,
             "question", prefix, [prefix + "-answers"], excluded=index == 1)
        unit(prefix + "-answers", f"Reading Practice Set {index}: answers and explanations", start + 4, start + 6,
             "answer", prefix, [prefix + "-questions"], excluded=index == 1)
    unit("test-m1-questions", "Reading Practice Test Module 1", 251, 257, "question", "test-m1", ["test-m1-key", "test-m1-answers"])
    unit("test-m2-questions", "Reading Practice Test Module 2", 258, 259, "question", "test-m2", ["test-m2-key", "test-m2-answers"])
    unit("test-m1-key", "Reading Module 1 Answer Key", 292, 292, "answer", "test-m1", ["test-m1-questions"])
    unit("test-m2-key", "Reading Module 2 Answer Key", 293, 293, "answer", "test-m2", ["test-m2-questions"])
    unit("test-m1-answers", "Reading Module 1 Answer Explanations", 296, 301, "answer", "test-m1", ["test-m1-questions"])
    unit("test-m2-answers", "Reading Module 2 Answer Explanations", 302, 303, "answer", "test-m2", ["test-m2-questions"])
    # Preserve units in full, index paragraph windows; hydrate parent when presenting a question.
    chunks = []
    seen = set()
    for item in units:
        if item["excluded"]:
            continue
        paragraphs = re.split(r"\n\s*\n", item["text"])
        windows, current = [], ""
        for paragraph in paragraphs:
            if current and len(current) + len(paragraph) > 3000:
                windows.append(current)
                current = ""
            current += paragraph + "\n\n"
        if current.strip():
            windows.append(current)
        for i, text in enumerate(windows):
            # Do not silently truncate a long paragraph or disrupt its original layout.
            if not text.strip():
                continue
            signature = hashlib.sha256((item["kind"] + text).encode()).hexdigest()
            if signature in seen:
                continue
            seen.add(signature)
            chunks.append({"id": f"{item['id']}-c{i+1}", "unitId": item["id"],
                           "title": item["title"], "kind": item["kind"], "pages": item["pages"],
                           "text": text.strip(), "sourceHash": source_hash,
                           "edition": "ETS Pocket Edition 2026", "section": "reading"})
    media = []
    for p in list(range(130, 196)) + list(range(225, 248)) + list(range(260, 274)) + list(range(284, 290)) + list(range(309, 327)) + list(range(335, 338)):
        text = pages[p]
        references = re.findall(r"\b(?:track|video)\s*\d+\b", text, flags=re.I)
        if references:
            media.append({"pdfPage": p, "references": sorted(set(x.lower() for x in references)),
                          "status": "missing", "embeddedAttachmentDetected": False})
    manifest = {"source": str(SOURCE.relative_to(ROOT)), "sha256": source_hash, "pdfPages": len(reader.pages),
                "units": len(units), "chunks": len(chunks), "excludedUnits": [x["id"] for x in units if x["excluded"]],
                "questionDelivery": "Load complete unit plus linked answers only for grading; windows are retrieval locators.",
                "issues": ["p86 unrelated trailing sentence: Practice Set 1 quarantined, not embedded",
                           "Insert Text uses a duplicated Type 7 heading; indexed by name, original retained",
                           "Cloze spacing preserved; layout-sensitive questions require visual verification before student delivery"],
                "missingMedia": media}
    for name, value in [("units.json", units), ("chunks.json", chunks), ("manifest.json", manifest)]:
        (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=2))
    assert all(not re.search(r"SdkBytes|Brandy Brandy", x["text"]) for x in chunks)
    print(json.dumps({"units": len(units), "chunks": len(chunks), "mediaReferencePages": len(media),
                      "quarantinedUnits": manifest["excludedUnits"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
