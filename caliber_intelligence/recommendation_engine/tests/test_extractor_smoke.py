from __future__ import annotations

from pathlib import Path

from recommendation_engine.profile.extractor import ResumeTextExtractor


def _write_pdf(path: Path, lines: list[str]) -> None:
    stream = "BT /F1 12 Tf 50 750 Td "
    for index, line in enumerate(lines):
        escaped = line.replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)")
        stream += f"({escaped}) Tj " + ("0 -20 Td " if index < len(lines) - 1 else "")
    stream += "ET"
    data = stream.encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(data)).encode() + b" >>\nstream\n" + data + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for offset in offsets:
        out += f"{offset:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    path.write_bytes(bytes(out))


def test_extractor_reads_text_pdf(tmp_path: Path) -> None:
    pdf = tmp_path / "resume.pdf"
    _write_pdf(pdf, ["SUMMARY", "Python engineer"])
    text = ResumeTextExtractor().extract(pdf)
    assert "Python engineer" in text


def test_extractor_blank_pdf_yields_empty_text(tmp_path: Path) -> None:
    pdf = tmp_path / "blank.pdf"
    _write_pdf(pdf, [""])
    assert ResumeTextExtractor().extract(pdf) == ""
