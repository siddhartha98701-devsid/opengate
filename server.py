"""OpenGate Overseas Education Consultancy — Production HTTP & REST API Server."""

from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import base64
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import time
from urllib.parse import parse_qs, urlparse

from db import (
    VISA_CHECKLISTS,
    evaluate_eligibility,
    get_conn,
    get_visa_checklist,
    init_db,
    make_code,
    utc_now,
)
from pdf_utils import build_checklist_pdf, build_consultation_ics

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")

PAGE_ROUTES = {
    "/": "index.html",
    "/index.html": "index.html",
    "/home": "index.html",
    "/destinations": "destinations.html",
    "/destinations-programs": "destinations.html",
    "/destinations.html": "destinations.html",
    "/services": "services.html",
    "/services-visa": "services.html",
    "/services.html": "services.html",
    "/success": "success.html",
    "/student-success": "success.html",
    "/success.html": "success.html",
    "/contact": "contact.html",
    "/contact.html": "contact.html",
    "/book": "book.html",
    "/book-consultation": "book.html",
    "/book.html": "book.html",
    "/admin": "admin.html",
    "/admin.html": "admin.html",
}

SUBMISSIONS_DIR = os.path.join(PUBLIC_DIR, "data", "submissions")
ADMIN_CFG_PATH = os.path.join(SUBMISSIONS_DIR, ".admin.json")


def _load_admin_cfg() -> dict:
    defaults = {
        "password_hash": "",
        "hmac_secret": "",
        "notify_email": "info@opengateoverseas.it",
        "notify_enabled": True,
        "smtp_enabled": False,
        "smtp_host": "smtp.ionos.it",
        "smtp_port": 465,
        "smtp_user": "info@opengateoverseas.it",
        "smtp_pass": "",
    }
    if os.path.isfile(ADMIN_CFG_PATH):
        try:
            with open(ADMIN_CFG_PATH, "r", encoding="utf-8") as f:
                loaded = json.load(f)
            if isinstance(loaded, dict):
                defaults.update(loaded)
        except Exception:
            pass
    return defaults


def _save_admin_cfg(cfg: dict) -> None:
    os.makedirs(SUBMISSIONS_DIR, exist_ok=True)
    with open(ADMIN_CFG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2)


def _hash_passphrase(passphrase: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", passphrase.encode("utf-8"), salt.encode("utf-8"), 120000).hex()
    return f"pbkdf2${salt}${dk}"


def _verify_passphrase(passphrase: str, stored: str) -> bool:
    if not stored.startswith("pbkdf2$"):
        return False
    parts = stored.split("$")
    if len(parts) != 3:
        return False
    _, salt, expected = parts
    dk = hashlib.pbkdf2_hmac("sha256", passphrase.encode("utf-8"), salt.encode("utf-8"), 120000).hex()
    return hmac.compare_digest(expected, dk)


def _sign_session(cfg: dict) -> str:
    exp = int(time.time()) + 43200
    payload = base64.b64encode(json.dumps({"exp": exp, "v": 1}).encode("utf-8")).decode("ascii")
    sig = hmac.new(cfg["hmac_secret"].encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def _is_admin_authed(headers, cfg: dict) -> bool:
    if not cfg.get("password_hash") or not cfg.get("hmac_secret"):
        return False
    cookie_hdr = headers.get("Cookie", "")
    if not cookie_hdr:
        return False
    c = SimpleCookie()
    c.load(cookie_hdr)
    if "og_admin_session" not in c:
        return False
    raw = c["og_admin_session"].value
    if "." not in raw:
        return False
    payload_b64, sig = raw.split(".", 1)
    expected = hmac.new(cfg["hmac_secret"].encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, sig):
        return False
    try:
        dec = json.loads(base64.b64decode(payload_b64).decode("utf-8"))
        return int(dec.get("exp", 0)) >= int(time.time())
    except Exception:
        return False

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class OpenGateHandler(BaseHTTPRequestHandler):
    server_version = "OpenGateHTTP/1.0"

    def log_message(self, format: str, *args) -> None:
        # Concise structured access log
        print(f"[OpenGate] {self.address_string()} - {format % args}")

    def _send_json(self, status: int, payload: dict, extra_headers: list = None) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in extra_headers or []:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _send_bytes(self, status: int, data: bytes, content_type: str, filename: str = "") -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        if filename:
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.end_headers()
        self.wfile.write(data)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0 or length > 1_000_000:
            raise ValueError("Invalid or empty request body")
        raw = self.rfile.read(length)
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("JSON object expected")
        return data

    def _serve_file(self, rel_path: str) -> None:
        cleaned = rel_path.lstrip("/")
        if (
            cleaned.startswith("data/")
            or cleaned == "data"
            or cleaned.endswith((".php", ".db", ".sqlite", ".sqlite3", ".htaccess"))
            or os.path.basename(cleaned).startswith(".")
        ):
            self.send_error(HTTPStatus.FORBIDDEN, "Access denied")
            return
        safe_path = os.path.normpath(os.path.join(PUBLIC_DIR, cleaned))
        if not safe_path.startswith(PUBLIC_DIR) or not os.path.isfile(safe_path):
            self.send_error(HTTPStatus.NOT_FOUND, "Resource not found")
            return
        mime, _ = mimetypes.guess_type(safe_path)
        if safe_path.endswith(".svg"):
            mime = "image/svg+xml"
        elif safe_path.endswith(".css"):
            mime = "text/css; charset=utf-8"
        elif safe_path.endswith(".js"):
            mime = "application/javascript; charset=utf-8"
        elif safe_path.endswith(".html"):
            mime = "text/html; charset=utf-8"
        with open(safe_path, "rb") as f:
            data = f.read()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", mime or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        if safe_path.endswith((".jpg", ".jpeg", ".png", ".svg", ".webp")):
            self.send_header("Cache-Control", "public, max-age=86400")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        qs = parse_qs(parsed.query)

        # Page routes
        if path in PAGE_ROUTES:
            self._serve_file(PAGE_ROUTES[path])
            return

        # API routes
        if path == "/api/health":
            self._send_json(HTTPStatus.OK, {"status": "ok", "service": "opengate.edu"})
            return

        if path == "/api/stats":
            conn = get_conn()
            try:
                programs_count = conn.execute("SELECT COUNT(*) FROM programs").fetchone()[0]
                cases_count = conn.execute("SELECT COUNT(*) FROM success_cases").fetchone()[0]
                dest_count = conn.execute("SELECT COUNT(*) FROM destinations").fetchone()[0]
                consultations_count = conn.execute("SELECT COUNT(*) FROM consultations").fetchone()[0]
                assessments_count = conn.execute("SELECT COUNT(*) FROM assessments").fetchone()[0]
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "curated_programs": programs_count,
                        "published_cases": cases_count,
                        "live_bookings": consultations_count,
                        "live_assessments": assessments_count,
                        "destinations": dest_count,
                        "visa_checklists": len(VISA_CHECKLISTS),
                    },
                )
            finally:
                conn.close()
            return

        if path == "/api/destinations":
            conn = get_conn()
            try:
                rows = [dict(r) for r in conn.execute("SELECT * FROM destinations").fetchall()]
                self._send_json(HTTPStatus.OK, {"destinations": rows})
            finally:
                conn.close()
            return

        if path == "/api/programs":
            self._handle_get_programs(qs)
            return

        if path.startswith("/api/programs/"):
            prog_id = path[len("/api/programs/") :]
            conn = get_conn()
            try:
                row = conn.execute("SELECT * FROM programs WHERE id = ?", (prog_id,)).fetchone()
                if not row:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Program not found"})
                    return
                item = dict(row)
                item["tags"] = json.loads(item["tags"])
                item["feature_badges"] = json.loads(item["feature_badges"])
                self._send_json(HTTPStatus.OK, {"program": item})
            finally:
                conn.close()
            return

        if path == "/api/cases":
            dest = (qs.get("destination", ["all"])[0] or "all").lower()
            deg = (qs.get("degree", ["all"])[0] or "all").lower()
            q = (qs.get("q", [""])[0] or "").strip().lower()
            conn = get_conn()
            try:
                sql = "SELECT * FROM success_cases WHERE 1=1"
                params: list = []
                if dest != "all":
                    sql += " AND LOWER(destination) = ?"
                    params.append(dest)
                if deg != "all":
                    sql += " AND LOWER(degree_level) = ?"
                    params.append(deg)
                rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
                if q:
                    rows = [
                        r
                        for r in rows
                        if q in r["student_name"].lower()
                        or q in r["university"].lower()
                        or q in r["degree_name"].lower()
                        or q in r["quote"].lower()
                    ]
                self._send_json(HTTPStatus.OK, {"cases": rows})
            finally:
                conn.close()
            return

        if path.startswith("/api/cases/") and path.endswith("/pdf"):
            case_id = path[len("/api/cases/") : -len("/pdf")]
            conn = get_conn()
            try:
                row = conn.execute("SELECT * FROM success_cases WHERE id = ?", (case_id,)).fetchone()
                if not row:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Case study not found"})
                    return
                c = dict(row)
                sections = [
                    (
                        "Candidate Baseline Profile",
                        [
                            f"Candidate: {c['student_name']} | Mentor: {c['mentor']}",
                            f"Academic Background: {c['previous_bg']}",
                            f"Test Credentials: {c['test_metric']}",
                        ],
                    ),
                    (
                        "Admitted Institution & Funding",
                        [
                            f"University: {c['university']} ({c['dest_label']})",
                            f"Degree Program: {c['degree_name']}",
                            f"Funding / Scholarship: {c['scholarship_badge']}",
                            f"Visa Turnaround: {c['visa_turnaround']}",
                        ],
                    ),
                    (
                        "Forensic Strategy Audit",
                        [
                            f"Initial Risk: {c['audit_before']}",
                            f"OpenGate Intervention: {c['audit_pivot']}",
                            f"Verified Outcome: {c['audit_outcome']}",
                        ],
                    ),
                    ("Candidate Testimony", [c["quote"]]),
                ]
                pdf_bytes = build_checklist_pdf(
                    f"Case Audit Dossier: {c['student_name']}",
                    f"Verified Admissions & Visa Placement Record // {c['university']}",
                    sections,
                    c["ref_code"],
                )
                self._send_bytes(
                    HTTPStatus.OK,
                    pdf_bytes,
                    "application/pdf",
                    filename=f"opengate-case-{case_id}.pdf",
                )
            finally:
                conn.close()
            return

        if path.startswith("/api/cases/"):
            case_id = path[len("/api/cases/") :]
            conn = get_conn()
            try:
                row = conn.execute("SELECT * FROM success_cases WHERE id = ?", (case_id,)).fetchone()
                if not row:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Case study not found"})
                    return
                self._send_json(HTTPStatus.OK, {"case": dict(row)})
            finally:
                conn.close()
            return

        if path.startswith("/api/visa-checklists/") and path.endswith("/pdf"):
            country = path[len("/api/visa-checklists/") : -len("/pdf")]
            checklist = get_visa_checklist(country)
            sections = [
                (
                    f"Stage 0{s['step']}: {s['label']} ({s['status']})",
                    [s["detail_desc"], *[f"Required: {d}" for d in s["docs"]]],
                )
                for s in checklist["steps"]
            ]
            pdf_bytes = build_checklist_pdf(
                f"Visa Clearance Protocol: {checklist['country']}",
                f"Processing Window: {checklist['processing_window']} | OpenGate Student Visa Checklist",
                sections,
                checklist["code"],
            )
            self._send_bytes(
                HTTPStatus.OK,
                pdf_bytes,
                "application/pdf",
                filename=f"opengate-visa-checklist-{country.lower()}.pdf",
            )
            return

        if path.startswith("/api/visa-checklists/"):
            country = path[len("/api/visa-checklists/") :]
            self._send_json(HTTPStatus.OK, {"checklist": get_visa_checklist(country)})
            return

        if path.startswith("/api/consultations/") and path.endswith("/ics"):
            code = path[len("/api/consultations/") : -len("/ics")]
            conn = get_conn()
            try:
                row = conn.execute(
                    "SELECT * FROM consultations WHERE confirmation_code = ?", (code,)
                ).fetchone()
                if not row:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Consultation not found"})
                    return
                ics = build_consultation_ics(dict(row))
                self._send_bytes(
                    HTTPStatus.OK,
                    ics.encode("utf-8"),
                    "text/calendar; charset=utf-8",
                    filename=f"opengate-consultation-{code}.ics",
                )
            finally:
                conn.close()
            return

        if path.startswith("/api/consultations/"):
            code = path[len("/api/consultations/") :]
            conn = get_conn()
            try:
                row = conn.execute(
                    "SELECT * FROM consultations WHERE confirmation_code = ?", (code,)
                ).fetchone()
                if not row:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Consultation not found"})
                    return
                self._send_json(HTTPStatus.OK, {"consultation": dict(row)})
            finally:
                conn.close()
            return

        if path == "/api/admin/session":
            cfg = _load_admin_cfg()
            setup_req = not bool(cfg.get("password_hash"))
            authed = not setup_req and _is_admin_authed(self.headers, cfg)
            if not authed:
                self._send_json(HTTPStatus.OK, {"authenticated": False, "setup_required": setup_req})
                return
            self._send_json(
                HTTPStatus.OK,
                {
                    "authenticated": True,
                    "setup_required": False,
                    "notify_email": cfg["notify_email"],
                    "notify_enabled": bool(cfg["notify_enabled"]),
                    "smtp_enabled": bool(cfg["smtp_enabled"]),
                    "smtp_host": cfg["smtp_host"],
                    "smtp_port": int(cfg["smtp_port"]),
                    "smtp_user": cfg["smtp_user"],
                    "has_smtp_pass": bool(cfg["smtp_pass"]),
                    "storage_mode": "sqlite",
                },
            )
            return

        if path == "/api/admin/leads":
            cfg = _load_admin_cfg()
            if not _is_admin_authed(self.headers, cfg):
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required"})
                return
            conn = get_conn()
            try:
                out = {}
                for tbl in ["consultations", "assessments", "applications", "contact_inquiries", "newsletter_subscribers"]:
                    out[tbl] = [dict(r) for r in conn.execute(f"SELECT * FROM {tbl} ORDER BY id DESC LIMIT 500").fetchall()]
                out["mail_log"] = []
                out["storage_mode"] = "sqlite"
                self._send_json(HTTPStatus.OK, out)
            finally:
                conn.close()
            return

        # Static file fallback
        self._serve_file(path)

    def _handle_get_programs(self, qs: dict) -> None:
        q = (qs.get("q", [""])[0] or "").strip().lower()
        countries_raw = qs.get("country", [""])[0] or ""
        countries = [c.strip().lower() for c in countries_raw.split(",") if c.strip()]
        level = (qs.get("level", ["ALL"])[0] or "ALL").strip()
        field = (qs.get("field", [""])[0] or "").strip().lower()
        intake = (qs.get("intake", ["all"])[0] or "all").strip().lower()
        max_cost = int(qs.get("max_cost", ["70000"])[0] or 70000)
        tags_raw = qs.get("tags", [""])[0] or ""
        req_tags = [t.strip().lower() for t in tags_raw.split(",") if t.strip()]
        sort_by = (qs.get("sort", ["rank"])[0] or "rank").strip().lower()

        conn = get_conn()
        try:
            rows = [dict(r) for r in conn.execute("SELECT * FROM programs").fetchall()]
            filtered = []
            for r in rows:
                r["tags"] = json.loads(r["tags"])
                r["feature_badges"] = json.loads(r["feature_badges"])

                if countries and r["country"].lower() not in countries:
                    continue
                if level.upper() != "ALL" and r["degree_level"].lower() != level.lower():
                    continue
                if field and r["field"].lower() != field:
                    continue
                if intake != "all":
                    if intake == "rolling":
                        if r["intake"].lower() != "rolling" and "rolling" not in r["deadline_label"].lower():
                            continue
                    elif r["intake"].lower() != intake:
                        continue
                if max_cost < 70000 and r["tuition_usd"] > max_cost:
                    continue
                if req_tags and not all(t in r["tags"] for t in req_tags):
                    continue
                if q:
                    hay = " ".join(
                        [
                            r["university"],
                            r["department"],
                            r["degree_title"],
                            r["country"],
                            r["city"],
                            r["field"],
                            r["curriculum_summary"],
                            " ".join(r["feature_badges"]),
                        ]
                    ).lower()
                    if q not in hay:
                        continue
                filtered.append(r)

            if sort_by == "cost_asc":
                filtered.sort(key=lambda x: (x["tuition_usd"], x["qs_rank"]))
            elif sort_by == "deadline":
                filtered.sort(key=lambda x: (x["deadline_days"], x["qs_rank"]))
            elif sort_by == "work_years":
                filtered.sort(key=lambda x: (-x["work_years"], x["qs_rank"]))
            else:
                filtered.sort(key=lambda x: (x["qs_rank"], x["tuition_usd"]))

            self._send_json(
                HTTPStatus.OK,
                {"programs": filtered, "total": len(filtered)},
            )
        finally:
            conn.close()

    def do_POST(self) -> None:
        path = urlparse(self.path).path.rstrip("/")
        try:
            data = self._read_json_body()
        except ValueError as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        if path == "/api/assessments":
            self._handle_post_assessment(data)
            return
        if path == "/api/consultations":
            self._handle_post_consultation(data)
            return
        if path == "/api/applications":
            self._handle_post_application(data)
            return
        if path == "/api/contact":
            self._handle_post_contact(data)
            return
        if path == "/api/newsletter":
            self._handle_post_newsletter(data)
            return
        if path == "/api/admin/setup":
            cfg = _load_admin_cfg()
            if cfg.get("password_hash"):
                self._send_json(HTTPStatus.FORBIDDEN, {"error": "Admin passphrase is already configured. Please log in."})
                return
            pw = str(data.get("passphrase", ""))
            if len(pw) < 8:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Passphrase must be at least 8 characters long."})
                return
            notify_email = str(data.get("notify_email", "info@opengateoverseas.it")).strip()
            if not EMAIL_RE.match(notify_email):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Please enter a valid notification email address."})
                return
            cfg["password_hash"] = _hash_passphrase(pw)
            cfg["hmac_secret"] = secrets.token_hex(32)
            cfg["notify_email"] = notify_email
            _save_admin_cfg(cfg)
            tok = _sign_session(cfg)
            self._send_json(
                HTTPStatus.CREATED,
                {"authenticated": True, "setup_required": False, "notify_email": cfg["notify_email"]},
                extra_headers=[("Set-Cookie", f"og_admin_session={tok}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200")],
            )
            return
        if path == "/api/admin/login":
            cfg = _load_admin_cfg()
            if not cfg.get("password_hash"):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Admin setup has not been completed yet."})
                return
            pw = str(data.get("passphrase", ""))
            if not _verify_passphrase(pw, cfg["password_hash"]):
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Invalid passphrase."})
                return
            tok = _sign_session(cfg)
            self._send_json(
                HTTPStatus.OK,
                {"authenticated": True},
                extra_headers=[("Set-Cookie", f"og_admin_session={tok}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200")],
            )
            return
        if path == "/api/admin/logout":
            self._send_json(
                HTTPStatus.OK,
                {"authenticated": False},
                extra_headers=[("Set-Cookie", "og_admin_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0")],
            )
            return
        if path == "/api/admin/settings":
            cfg = _load_admin_cfg()
            if not _is_admin_authed(self.headers, cfg):
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required"})
                return
            notify_email = str(data.get("notify_email", cfg["notify_email"])).strip()
            if not EMAIL_RE.match(notify_email):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Please enter a valid notification email address."})
                return
            cfg["notify_email"] = notify_email
            cfg["notify_enabled"] = bool(data.get("notify_enabled", True))
            cfg["smtp_enabled"] = bool(data.get("smtp_enabled", False))
            cfg["smtp_host"] = str(data.get("smtp_host", cfg["smtp_host"])).strip() or "smtp.ionos.it"
            cfg["smtp_port"] = int(data.get("smtp_port", cfg["smtp_port"]) or 465)
            cfg["smtp_user"] = str(data.get("smtp_user", cfg["smtp_user"])).strip() or "info@opengateoverseas.it"
            if data.get("smtp_pass"):
                cfg["smtp_pass"] = str(data["smtp_pass"])
            extra = []
            if data.get("new_passphrase"):
                if len(str(data["new_passphrase"])) < 8:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "New passphrase must be at least 8 characters."})
                    return
                cfg["password_hash"] = _hash_passphrase(str(data["new_passphrase"]))
                cfg["hmac_secret"] = secrets.token_hex(32)
                tok = _sign_session(cfg)
                extra = [("Set-Cookie", f"og_admin_session={tok}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200")]
            _save_admin_cfg(cfg)
            self._send_json(
                HTTPStatus.OK,
                {"saved": True, "notify_email": cfg["notify_email"], "notify_enabled": cfg["notify_enabled"], "smtp_enabled": cfg["smtp_enabled"], "has_smtp_pass": bool(cfg["smtp_pass"])},
                extra_headers=extra,
            )
            return
        if path == "/api/admin/test-email":
            cfg = _load_admin_cfg()
            if not _is_admin_authed(self.headers, cfg):
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required"})
                return
            self._send_json(HTTPStatus.OK, {"sent": False, "detail": "Local Python dev mode does not send mail; run Test Email live on IONOS."})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})

    def _handle_post_assessment(self, data: dict) -> None:
        full_name = str(data.get("full_name", "")).strip() or "Prospective Scholar"
        email = str(data.get("email", "")).strip()
        gpa_raw = str(data.get("gpa_raw", "")).strip() or "3.5"
        english_score = str(data.get("english_score", "")).strip() or "IELTS 7.0"
        study_level = str(data.get("study_level", "")).strip() or "Masters"
        target_country = str(data.get("target_country", "")).strip() or "Italy"
        test_status = str(data.get("test_status", "")).strip() or "Taken GRE/GMAT"
        source_form = str(data.get("source_form", "")).strip() or "eligibility_index"

        if email and not EMAIL_RE.match(email):
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Please enter a valid email address."})
            return
        if source_form == "quick_appraisal" and (not email or len(full_name) < 2):
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": "Full name and valid email address are required."},
            )
            return

        conn = get_conn()
        try:
            report = evaluate_eligibility(
                conn,
                gpa_raw=gpa_raw,
                english_score=english_score,
                study_level=study_level,
                target_country=target_country,
                test_status=test_status,
            )
            ref = make_code("OPG-AUD")
            conn.execute(
                """INSERT INTO assessments (
                    reference_code, source_form, full_name, email, gpa_raw,
                    english_score, study_level, target_country, test_status,
                    eligibility_score, result_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    ref,
                    source_form,
                    full_name,
                    email or "anonymous@diagnostic.local",
                    gpa_raw,
                    english_score,
                    study_level,
                    target_country,
                    test_status,
                    report["eligibility_score"],
                    json.dumps(report),
                    utc_now(),
                ),
            )
            conn.commit()
            self._send_json(
                HTTPStatus.CREATED,
                {
                    "reference_code": ref,
                    "full_name": full_name,
                    "report": report,
                },
            )
        finally:
            conn.close()

    def _handle_post_consultation(self, data: dict) -> None:
        full_name = str(data.get("full_name", "")).strip()
        email = str(data.get("email", "")).strip()
        phone = str(data.get("phone", "")).strip()
        if len(full_name) < 2 or not EMAIL_RE.match(email) or len(phone) < 6:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": "Please provide your full name, valid email address, and direct phone number."},
            )
            return

        countries = data.get("countries") or ["Italy"]
        if isinstance(countries, list):
            countries_str = ", ".join(str(c).strip() for c in countries if str(c).strip())
        else:
            countries_str = str(countries).strip()

        tests = data.get("test_statuses") or ["None Yet"]
        if isinstance(tests, list):
            tests_str = ", ".join(str(t).strip() for t in tests if str(t).strip())
        else:
            tests_str = str(tests).strip()

        counselor_name = str(data.get("counselor_name", "")).strip() or "First Available Advisor"
        code = make_code("OPG")
        created_at = utc_now()

        conn = get_conn()
        try:
            conn.execute(
                """INSERT INTO consultations (
                    confirmation_code, countries, intake, counseling_mode,
                    education_level, target_degree, gpa_raw, test_statuses,
                    preferred_date, preferred_time, full_name, email,
                    country_dial, phone, city, counselor_name, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    code,
                    countries_str or "Italy",
                    str(data.get("intake", "Fall 2027")).strip(),
                    str(data.get("counseling_mode", "Virtual (Zoom / Google Meet)")).strip(),
                    str(data.get("education_level", "Undergraduate Degree")).strip(),
                    str(data.get("target_degree", "Masters")).strip(),
                    str(data.get("gpa_raw", "Pending")).strip(),
                    tests_str or "None Yet",
                    str(data.get("preferred_date", "TODAY • MAY 15")).strip(),
                    str(data.get("preferred_time", "03:30 PM")).strip(),
                    full_name,
                    email,
                    str(data.get("country_dial", "+1")).strip(),
                    phone,
                    str(data.get("city", "")).strip(),
                    counselor_name,
                    str(data.get("notes", "")).strip(),
                    created_at,
                ),
            )
            conn.commit()
            self._send_json(
                HTTPStatus.CREATED,
                {
                    "confirmation_code": code,
                    "ics_url": f"/api/consultations/{code}/ics",
                    "counselor_name": counselor_name,
                    "preferred_date": str(data.get("preferred_date", "TODAY")).strip(),
                    "preferred_time": str(data.get("preferred_time", "03:30 PM")).strip(),
                    "counseling_mode": str(data.get("counseling_mode", "Virtual (Google Meet)")).strip(),
                    "countries": countries_str or "Italy",
                },
            )
        finally:
            conn.close()

    def _handle_post_application(self, data: dict) -> None:
        full_name = str(data.get("full_name", "")).strip()
        email = str(data.get("email", "")).strip()
        phone = str(data.get("phone", "")).strip()
        program_ids = data.get("program_ids") or []
        program_names = data.get("program_names") or []

        if len(full_name) < 2 or not EMAIL_RE.match(email):
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": "Please enter your full name and valid email address."},
            )
            return

        ref = make_code("OPG-APP")
        conn = get_conn()
        try:
            conn.execute(
                """INSERT INTO applications (
                    application_ref, program_ids, program_names, full_name,
                    email, phone, gpa_raw, intake, statement_note, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    ref,
                    json.dumps(program_ids),
                    json.dumps(program_names),
                    full_name,
                    email,
                    phone,
                    str(data.get("gpa_raw", "")).strip(),
                    str(data.get("intake", "Fall 2027")).strip(),
                    str(data.get("statement_note", "")).strip(),
                    utc_now(),
                ),
            )
            conn.commit()
            self._send_json(
                HTTPStatus.CREATED,
                {
                    "application_ref": ref,
                    "message": f"Application dossier {ref} logged for direct admissions desk review.",
                },
            )
        finally:
            conn.close()

    def _handle_post_contact(self, data: dict) -> None:
        full_name = str(data.get("full_name", "")).strip()
        email = str(data.get("email", "")).strip()
        message = str(data.get("message", "")).strip()
        if len(full_name) < 2 or not EMAIL_RE.match(email) or len(message) < 8:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": "Please enter your name, valid email, and inquiry details (minimum 8 characters)."},
            )
            return

        ticket_ref = make_code("OPG-TKT")
        conn = get_conn()
        try:
            conn.execute(
                """INSERT INTO contact_inquiries (
                    ticket_ref, hub_city, category, full_name, email, phone, message, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    ticket_ref,
                    str(data.get("hub_city", "Palermo")).strip(),
                    str(data.get("category", "Admissions Inquiry")).strip(),
                    full_name,
                    email,
                    str(data.get("phone", "")).strip(),
                    message,
                    utc_now(),
                ),
            )
            conn.commit()
            self._send_json(
                HTTPStatus.CREATED,
                {
                    "ticket_ref": ticket_ref,
                    "hub_city": str(data.get("hub_city", "Palermo")).strip(),
                    "message": f"Dispatch ticket {ticket_ref} assigned to our regional desk.",
                },
            )
        finally:
            conn.close()

    def _handle_post_newsletter(self, data: dict) -> None:
        email = str(data.get("email", "")).strip().lower()
        if not EMAIL_RE.match(email):
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Please provide a valid email address."})
            return

        conn = get_conn()
        try:
            existing = conn.execute(
                "SELECT id FROM newsletter_subscribers WHERE email = ?", (email,)
            ).fetchone()
            if existing:
                self._send_json(
                    HTTPStatus.OK,
                    {"status": "already_subscribed", "message": "This email is already subscribed (info@opengateoverseas.it)."},
                )
                return
            conn.execute(
                "INSERT INTO newsletter_subscribers (email, subscribed_at) VALUES (?, ?)",
                (email, utc_now()),
            )
            conn.commit()
            self._send_json(
                HTTPStatus.CREATED,
                {"status": "subscribed", "message": "Subscription logged for info@opengateoverseas.it."},
            )
        finally:
            conn.close()


def run() -> None:
    init_db()
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8080"))
    ThreadingHTTPServer.allow_reuse_address = True
    ThreadingHTTPServer.request_queue_size = 64
    server = ThreadingHTTPServer((host, port), OpenGateHandler)
    print(f"OpenGate portal serving on http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down OpenGate server...")
        server.server_close()


if __name__ == "__main__":
    run()
