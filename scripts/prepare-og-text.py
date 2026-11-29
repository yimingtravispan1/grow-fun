"""Build a page-traceable reading/writing guide corpus; raw exam items remain quarantined."""
import hashlib
import json
import re
from pathlib import Path
import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "local-data" / "sources" / "The_Official_Guide_to_the_TOEFL_iBT_Test_Pocket_Edition.pdf"
OUT = ROOT / "local-data/rag/og-text"
SPECS = [
    ("reading-overview", "Reading tasks", "reading", 50, 50),
    ("complete-words", "Complete the Words strategies", "reading", 52, 52),
    ("daily-academic", "Read in Daily Life / Read an Academic Passage", "reading", 53, 55),
    ("factual", "Factual and Negative Factual Questions", "reading", 56, 59),
    ("vocabulary", "Vocabulary Questions", "reading", 60, 61),
    ("select-sentence", "Select the Sentence Questions", "reading", 62, 63),
    ("simplification", "Sentence Simplification Questions", "reading", 64, 65),
    ("reference", "Reference Questions", "reading", 66, 70),
    ("inference", "Inference Questions", "reading", 71, 73),
    ("purpose", "Rhetorical Purpose Questions", "reading", 74, 77),
    ("insert-text", "Insert Text Questions", "reading", 78, 83),
    ("reading-strategies", "Reading preparation and time management", "reading", 84, 85),
    ("writing-overview", "Writing tasks overview", "writing", 198, 198),
    ("build-sentence", "Build a Sentence rules", "writing", 199, 199),
    ("build-sentence-strategies", "Build a Sentence strategies", "writing", 204, 204),
    ("email", "Write an Email task and strategies", "writing", 205, 207),
    ("email-rubric", "Write an Email Scoring Guide", "writing", 208, 208),
    ("email-samples", "Write an Email examples and commentary", "writing", 209, 211),
    ("discussion", "Write for an Academic Discussion task and strategies", "writing", 212, 216),
    ("discussion-rubric", "Academic Discussion Scoring Guide", "writing", 217, 217),
    ("discussion-samples", "Academic Discussion examples and commentary", "writing", 218, 220),
    ("writing-strategies", "Writing preparation strategies", "writing", 221, 221),
]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    sha = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    pages = {}
    with pdfplumber.open(SOURCE) as pdf:
        for _, _, _, start, end in SPECS:
            for n in range(start, end + 1):
                if n in pages:
                    continue
                p = pdf.pages[n - 1]
                text = p.crop((0, 60, p.width, p.height - 55)).extract_text(x_tolerance=1, y_tolerance=3) or ""
                text = re.split(r"SdkBytes|Brandy Brandy", text)[0]
                text = re.sub(r"^.*ETS\.ORG/TOEFL.*$|^CHAPTER \d+:.*$", "", text, flags=re.M)
                pages[n] = re.sub(r"[ \t]+", " ", text).strip()
    units, chunks = [], []
    for id, title, section, start, end in SPECS:
        unit = {"id": id, "title": title, "section": section, "pages": list(range(start, end + 1)),
                "role": "rubric" if "rubric" in id else "example" if "samples" in id else "guide",
                "exam": "toefl_ibt", "examVersion": "2026", "sourceHash": sha,
                "text": "\n\n".join(pages[n] for n in range(start, end + 1))}
        units.append(unit)
        for n in range(start, end + 1):
            # Split on complete lines, keep exact page and parent. No invented blank characters.
            windows, current = [], []
            for line in pages[n].splitlines():
                if current and sum(len(x) + 1 for x in current) + len(line) > 2600:
                    windows.append("\n".join(current))
                    current = []
                current.append(line)
            if current:
                windows.append("\n".join(current))
            assert "\n".join(windows) == pages[n]
            for i, text in enumerate(windows):
                chunks.append({k: v for k, v in unit.items() if k != "text"} | {
                    "id": f"{id}-p{n}-{i+1}", "unitId": id, "pages": [n], "text": text,
                    "sourceTitle": f"ETS Official Guide Pocket Edition 2026 · PDF p.{n}",
                    "sourceUrl": "https://www.ets.org/toefl",
                })
    findings = []
    for c in chunks:
        if len(c["text"]) > 2800 or re.search(r"SdkBytes|Brandy Brandy| {20,}|[a-f0-9]{80}", c["text"]):
            findings.append(c["id"])
    assert not findings, findings
    assert "They are unique because they do not" not in "".join(c["text"] for c in chunks)  # raw practice set is excluded
    manifest = {"version": 2, "sourceHash": sha, "units": len(units), "chunks": len(chunks),
                "checks": {"pageTraceable": True, "sizeBounded": True, "contaminationFound": findings,
                           "lineReassembly": True},
                "scope": "reading/writing teaching guides, worked examples and scoring references; NOT an original-question delivery bank",
                "limitations": ["No listening/speaking media indexed", "Cloze originals and raw test sets excluded",
                                "Rubric layout is reference text, not a calibrated automated scoring engine",
                                "Technical extraction checks passed; not a full human semantic review"],
                "knownSourceIssues": ["p78 Insert Text heading repeats Type 7; use unit name, preserve original text"],
                "missingMediaManifest": "../og-reading/manifest.json"}
    for file, data in [("units.json", units), ("chunks.json", chunks), ("manifest.json", manifest)]:
        (OUT / file).write_text(json.dumps(data, ensure_ascii=False, indent=2))
    print(json.dumps({"units": len(units), "chunks": len(chunks), "maxCharacters": max(len(c["text"]) for c in chunks), "checks": manifest["checks"]}))


if __name__ == "__main__":
    main()
