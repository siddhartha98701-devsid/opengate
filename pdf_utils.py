"""Zero-dependency PDF 1.4 and iCalendar (.ics) generators for OpenGate."""

from datetime import datetime, timedelta
import os
import re
import struct
from typing import Optional

LOGO_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "public",
    "assets",
    "images",
    "opengate-logo.jpg",
)


def _read_jpeg_logo() -> Optional[tuple[bytes, int, int]]:
    """Read the raw JPEG company logo bytes and dimensions using stdlib only."""
    if not os.path.isfile(LOGO_PATH):
        return None
    with open(LOGO_PATH, "rb") as f:
        data = f.read()
    if not data.startswith(b"\xff\xd8"):
        return None
    width, height = 1024, 1024
    i = 2
    n = len(data)
    while i + 9 < n:
        if data[i] != 0xFF:
            break
        marker = data[i + 1]
        if marker in (0xC0, 0xC1, 0xC2):
            height, width = struct.unpack(">HH", data[i + 5 : i + 9])
            break
        if marker in (0xD8, 0xD9, 0x01) or (0xD0 <= marker <= 0xD7):
            i += 2
            continue
        seg_len = struct.unpack(">H", data[i + 2 : i + 4])[0]
        i += 2 + seg_len
    return data, width, height


def _pdf_escape(text: str) -> str:
    """Escape text for PDF literal strings and normalize non-ASCII characters."""
    replacements = {
        "\u2014": "--",
        "\u2013": "-",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2022": "*",
        "\u2192": "->",
        "\u00a3": "GBP ",
        "\u20ac": "EUR ",
        "\u00fc": "u",
    }
    for src, dst in replacements.items():
        text = text.replace(src, dst)
    ascii_text = text.encode("ascii", "replace").decode("ascii")
    return ascii_text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap_lines(text: str, width: int = 86) -> list[str]:
    words = text.split()
    if not words:
        return [""]
    lines: list[str] = []
    current = words[0]
    for word in words[1:]:
        if len(current) + 1 + len(word) <= width:
            current += " " + word
        else:
            lines.append(current)
            current = word
    lines.append(current)
    return lines


def build_checklist_pdf(title: str, subtitle: str, sections: list[tuple[str, list[str]]], ref_code: str) -> bytes:
    """Generate a valid single- or multi-page PDF 1.4 document with embedded company logo."""
    page_w, page_h = 612, 792
    margin_x = 48
    pages_ops: list[list[str]] = []
    logo_info = _read_jpeg_logo()

    def new_page() -> tuple[list[str], int]:
        ops = [
            # Top navy bar with crimson accent stripe matching OpenGate Overseas branding
            f"0.051 0.067 0.090 rg {margin_x} {page_h - 80} {page_w - 2 * margin_x} 42 re f",
            f"0.788 0.231 0.169 rg {margin_x} {page_h - 84} {page_w - 2 * margin_x} 4 re f",
        ]
        if logo_info:
            ops.extend([
                f"1 1 1 rg {margin_x + 6} {page_h - 76} 34 34 re f",
                f"q 32 0 0 32 {margin_x + 7} {page_h - 75} cm /Im1 Do Q",
                f"BT /F2 11.5 Tf 1 1 1 rg {margin_x + 48} {page_h - 56} Td ({_pdf_escape('OPENGATE OVERSEAS — ADMISSIONS & VISA CHECKLIST')}) Tj ET",
                f"BT /F1 8 Tf 0.82 0.85 0.90 rg {margin_x + 48} {page_h - 69} Td ({_pdf_escape('Italy, Germany, Austria, Canada, Europe & Global Advisory')}) Tj ET",
            ])
        else:
            ops.extend([
                f"BT /F2 11.5 Tf 1 1 1 rg {margin_x + 12} {page_h - 56} Td ({_pdf_escape('OPENGATE OVERSEAS — ADMISSIONS & VISA CHECKLIST')}) Tj ET",
                f"BT /F1 8 Tf 0.82 0.85 0.90 rg {margin_x + 12} {page_h - 69} Td ({_pdf_escape('Italy, Germany, Austria, Canada, Europe & Global Advisory')}) Tj ET",
            ])
        ops.append(
            f"BT /F1 8.5 Tf 0.95 0.95 0.95 rg {page_w - margin_x - 128} {page_h - 62} Td ({_pdf_escape('REF: ' + ref_code)}) Tj ET"
        )
        return ops, page_h - 114

    ops, y = new_page()

    # Document Title & Subtitle
    ops.append(f"BT /F2 17 Tf 0.051 0.067 0.090 rg {margin_x} {y} Td ({_pdf_escape(title.upper())}) Tj ET")
    y -= 20
    for line in _wrap_lines(subtitle, 88):
        ops.append(f"BT /F1 10 Tf 0.29 0.29 0.29 rg {margin_x} {y} Td ({_pdf_escape(line)}) Tj ET")
        y -= 14
    ops.append(f"0.051 0.067 0.090 RG 1.5 w {margin_x} {y - 2} m {page_w - margin_x} {y - 2} l S")
    y -= 22

    for heading, items in sections:
        if y < 120:
            pages_ops.append(ops)
            ops, y = new_page()
        ops.append(f"0.93 0.91 0.88 rg {margin_x} {y - 4} {page_w - 2 * margin_x} 18 re f")
        ops.append(f"0.788 0.231 0.169 rg {margin_x} {y - 4} 5 18 re f")
        ops.append(f"BT /F2 10 Tf 0.051 0.067 0.090 rg {margin_x + 12} {y + 1} Td ({_pdf_escape(heading.upper())}) Tj ET")
        y -= 22
        for item in items:
            wrapped = _wrap_lines(item, 80)
            needed = len(wrapped) * 13 + 6
            if y - needed < 68:
                pages_ops.append(ops)
                ops, y = new_page()
            # Checkbox square
            ops.append(f"0.102 0.102 0.102 RG 1 w {margin_x + 4} {y - 1} 8 8 re S")
            for idx, line in enumerate(wrapped):
                x_pos = margin_x + 20
                ops.append(f"BT /F1 9.5 Tf 0.102 0.102 0.102 rg {x_pos} {y} Td ({_pdf_escape(line)}) Tj ET")
                y -= 13
            y -= 4
        y -= 8

    # Footer stamp
    ops.append(f"0.102 0.102 0.102 RG 1 w {margin_x} 46 m {page_w - margin_x} 46 l S")
    footer_txt = f"Generated by OpenGate Overseas — Education & Visa Advisory | {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}"
    ops.append(f"BT /F1 8 Tf 0.35 0.35 0.35 rg {margin_x} 32 Td ({_pdf_escape(footer_txt)}) Tj ET")
    pages_ops.append(ops)

    # Assemble PDF objects
    objects: list[bytes] = []
    # 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, optional 5: Im1 JPEG Logo
    first_page_obj_id = 6 if logo_info else 5
    num_pages = len(pages_ops)
    page_obj_ids = [first_page_obj_id + i * 2 for i in range(num_pages)]

    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    kids = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {num_pages} >>\nendobj\n".encode("ascii"))
    objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")
    objects.append(b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n")

    if logo_info:
        logo_bytes, logo_w, logo_h = logo_info
        img_obj = (
            f"5 0 obj\n"
            f"<< /Type /XObject /Subtype /Image /Width {logo_w} /Height {logo_h} "
            f"/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {len(logo_bytes)} >>\n"
            f"stream\n".encode("ascii")
            + logo_bytes
            + b"\nendstream\nendobj\n"
        )
        objects.append(img_obj)

    xobj_dict = " /XObject << /Im1 5 0 R >>" if logo_info else ""
    for i, ops in enumerate(pages_ops):
        page_id = first_page_obj_id + i * 2
        content_id = page_id + 1
        stream_data = ("\n".join(ops)).encode("ascii")
        page_obj = (
            f"{page_id} 0 obj\n"
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {page_w} {page_h}] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >>{xobj_dict} >> /Contents {content_id} 0 R >>\n"
            f"endobj\n"
        ).encode("ascii")
        content_obj = (
            f"{content_id} 0 obj\n<< /Length {len(stream_data)} >>\nstream\n".encode("ascii")
            + stream_data
            + b"\nendstream\nendobj\n"
        )
        objects.append(page_obj)
        objects.append(content_obj)

    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(out))
        out.extend(obj)

    xref_pos = len(out)
    out.extend(f"xref\n0 {len(offsets)}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        (
            f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(out)


def build_consultation_ics(booking: dict) -> str:
    """Generate an RFC 5545 calendar invite for a confirmed strategy consultation."""
    now = datetime.utcnow()
    # Map friendly date labels to upcoming dates
    date_label = (booking.get("preferred_date") or "").upper()
    day_offset = 0
    if "TOMORROW" in date_label:
        day_offset = 1
    elif "FRIDAY" in date_label:
        day_offset = 2
    elif "SATURDAY" in date_label:
        day_offset = 3
    elif "NEXT" in date_label:
        day_offset = 4

    time_label = (booking.get("preferred_time") or "03:30 PM").strip()
    m = re.search(r"(\d{1,2}):(\d{2})\s*(AM|PM)", time_label, re.IGNORECASE)
    hour, minute = 15, 30
    if m:
        hour = int(m.group(1))
        minute = int(m.group(2))
        ampm = m.group(3).upper()
        if ampm == "PM" and hour != 12:
            hour += 12
        elif ampm == "AM" and hour == 12:
            hour = 0

    start_dt = (now + timedelta(days=day_offset)).replace(hour=hour, minute=minute, second=0, microsecond=0)
    end_dt = start_dt + timedelta(minutes=45)

    fmt = "%Y%m%dT%H%M%SZ"
    uid = f"{booking.get('confirmation_code', 'OPG')}@opengate.edu"
    summary = f"OpenGate Overseas 1-on-1 Admissions Strategy Consultation ({booking.get('confirmation_code', '')})"
    desc = (
        f"Candidate: {booking.get('full_name', '')}\\n"
        f"Advisor: {booking.get('counselor_name', 'OpenGate Overseas Advisory Team')}\\n"
        f"Targets: {booking.get('countries', '')} | Intake: {booking.get('intake', '')}\\n"
        f"Format: {booking.get('counseling_mode', 'Virtual (Google Meet)')}\\n"
        f"Deliverables: 5-8 Curated Matches, Scholarship Matrix (DSU/DAAD/Merit), Visa Solvency Checklist."
    )
    location = (
        "Google Meet (Link dispatched via OpenGate Overseas Advisory Desk)"
        if "inperson" not in (booking.get("counseling_mode") or "").lower()
        else "OpenGate Overseas Regional Advisory Hub"
    )
    return "\r\n".join(
        [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//OpenGate Overseas//Consultation Dispatch//EN",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            "BEGIN:VEVENT",
            f"UID:{uid}",
            f"DTSTAMP:{now.strftime(fmt)}",
            f"DTSTART:{start_dt.strftime(fmt)}",
            f"DTEND:{end_dt.strftime(fmt)}",
            f"SUMMARY:{summary}",
            f"DESCRIPTION:{desc}",
            f"LOCATION:{location}",
            "STATUS:CONFIRMED",
            "END:VEVENT",
            "END:VCALENDAR",
            "",
        ]
    )
