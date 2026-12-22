"""SQLite persistence, rich domain seed data, and admissions eligibility engine for OpenGate."""

from datetime import datetime
import json
import os
import re
import sqlite3
import uuid

DB_PATH = os.environ.get(
    "OPENGATE_DB_PATH",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "opengate.db"),
)


def get_conn() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_conn()
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS destinations (
            code TEXT PRIMARY KEY,
            short_code TEXT NOT NULL,
            name TEXT NOT NULL,
            badge TEXT NOT NULL,
            badge_tone TEXT NOT NULL,
            avg_tuition TEXT NOT NULL,
            living_cost_yr TEXT NOT NULL,
            post_study_visa TEXT NOT NULL,
            key_intakes TEXT NOT NULL,
            visa_speed TEXT NOT NULL,
            partner_count TEXT NOT NULL,
            key_requirement_label TEXT NOT NULL,
            key_requirement_value TEXT NOT NULL,
            embassy_hub TEXT NOT NULL,
            overview TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS programs (
            id TEXT PRIMARY KEY,
            university TEXT NOT NULL,
            department TEXT NOT NULL,
            degree_title TEXT NOT NULL,
            country TEXT NOT NULL,
            city TEXT NOT NULL,
            degree_level TEXT NOT NULL,
            field TEXT NOT NULL,
            intake TEXT NOT NULL,
            intake_label TEXT NOT NULL,
            tuition_display TEXT NOT NULL,
            tuition_usd INTEGER NOT NULL,
            living_cost_usd INTEGER NOT NULL,
            qs_rank INTEGER NOT NULL,
            rank_badge TEXT NOT NULL,
            highlight_badge TEXT NOT NULL,
            highlight_tone TEXT NOT NULL,
            work_right TEXT NOT NULL,
            work_years REAL NOT NULL,
            test_policy TEXT NOT NULL,
            deadline_label TEXT NOT NULL,
            deadline_days INTEGER NOT NULL,
            min_gpa REAL NOT NULL,
            min_ielts REAL NOT NULL,
            tags TEXT NOT NULL,
            feature_badges TEXT NOT NULL,
            image_path TEXT NOT NULL,
            curriculum_summary TEXT NOT NULL,
            scholarship_note TEXT NOT NULL,
            acceptance_tier TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS success_cases (
            id TEXT PRIMARY KEY,
            student_name TEXT NOT NULL,
            previous_bg TEXT NOT NULL,
            test_metric TEXT NOT NULL,
            university TEXT NOT NULL,
            univ_abbr TEXT NOT NULL,
            degree_name TEXT NOT NULL,
            destination TEXT NOT NULL,
            dest_label TEXT NOT NULL,
            degree_level TEXT NOT NULL,
            scholarship_badge TEXT NOT NULL,
            quote TEXT NOT NULL,
            ref_code TEXT NOT NULL,
            mentor TEXT NOT NULL,
            image_path TEXT NOT NULL,
            audit_before TEXT NOT NULL,
            audit_pivot TEXT NOT NULL,
            audit_outcome TEXT NOT NULL,
            visa_turnaround TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS assessments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reference_code TEXT UNIQUE NOT NULL,
            source_form TEXT NOT NULL,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL,
            gpa_raw TEXT NOT NULL,
            english_score TEXT NOT NULL,
            study_level TEXT NOT NULL,
            target_country TEXT NOT NULL,
            test_status TEXT NOT NULL,
            eligibility_score INTEGER NOT NULL,
            result_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS consultations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            confirmation_code TEXT UNIQUE NOT NULL,
            countries TEXT NOT NULL,
            intake TEXT NOT NULL,
            counseling_mode TEXT NOT NULL,
            education_level TEXT NOT NULL,
            target_degree TEXT NOT NULL,
            gpa_raw TEXT NOT NULL,
            test_statuses TEXT NOT NULL,
            preferred_date TEXT NOT NULL,
            preferred_time TEXT NOT NULL,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL,
            country_dial TEXT NOT NULL,
            phone TEXT NOT NULL,
            city TEXT NOT NULL,
            counselor_name TEXT NOT NULL,
            notes TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            application_ref TEXT UNIQUE NOT NULL,
            program_ids TEXT NOT NULL,
            program_names TEXT NOT NULL,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL,
            phone TEXT NOT NULL,
            gpa_raw TEXT NOT NULL,
            intake TEXT NOT NULL,
            statement_note TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS contact_inquiries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_ref TEXT UNIQUE NOT NULL,
            hub_city TEXT NOT NULL,
            category TEXT NOT NULL,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL,
            phone TEXT NOT NULL,
            message TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS newsletter_subscribers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            subscribed_at TEXT NOT NULL
        );
        """
    )
    conn.commit()
    seed_if_empty(conn)
    conn.close()


def seed_if_empty(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()

    if cur.execute("SELECT COUNT(*) FROM destinations").fetchone()[0] == 0:
        destinations = [
            (
                "Italy", "IT", "Italy", "Core Focus", "secondary",
                "€156 – €3,943 (Public ISEE)", "€10,180 / yr (Visa Min)",
                "12 Months Job Search", "Sept (Fall) / Feb", "4–6 Weeks (Type D)",
                "45+ Public & Tech Unis", "Scholarship Track", "DSU Need-Based Aid",
                "Palermo • Via Filippo Corazza, 121, 90127",
                "Globally ranked public universities (PoliMi, Bologna, Sapienza) with income-based ISEE tuition (up to ~€3,943/yr + regional tax), DSU regional grants (waiver + stipend), and €10,179.85/yr visa financial proof."
            ),
            (
                "Germany", "DE", "Germany", "Core Focus", "secondary",
                "€0 – €3,000 (TUM higher)", "€11,904 / yr (Sperrkonto)",
                "18 Months Job Search", "Oct (Winter) / Apr (Summer)", "Expedited APS Desk",
                "55+ TU9 / UAS Unis", "APS Processing", "Expedited Desk",
                "Palermo • Via Filippo Corazza, 121, 90127",
                "Most public states charge €0 tuition (semester fee only); Baden-Württemberg charges €3,000/yr and TUM charges non-EU tuition (€4k–€6k/sem Master's). Blocked account minimum is €11,904/yr (€992/mo)."
            ),
            (
                "Austria", "AT", "Austria", "Core Focus", "secondary",
                "€1,453 / yr + ÖH Fee", "€8,671 (<24) – €15,701 (24+)",
                "12 Months Job Search", "Oct (Winter) / Mar (Summer)", "4–8 Weeks (Permit)",
                "22+ Public & Applied Unis", "Non-EU Fee", "€752.92 / Semester",
                "Palermo • Via Filippo Corazza, 121, 90127",
                "Standard public university non-EU fee is €726.72/sem + €26.20 ÖH (€752.92/sem). Residence permit proof of funds: €722.58/mo under 24, €1,308.39/mo age 24+ (plus rent above €386.43/mo)."
            ),
            (
                "Canada", "CA", "Canada", "Featured", "tertiary-fixed",
                "CAD $24,700 (PG) – $42,100 (UG)", "CAD $23,448 / yr (IRCC Min)",
                "Up to 3 Yrs (PGWP)", "Sept / Jan / May", "Regular Stream (IRCC)",
                "95+ DLI Partners", "IRCC Proof of Funds", "CAD $23,448 + Tuition",
                "Palermo • Via Filippo Corazza, 121, 90127",
                "Statistics Canada 2026/27 avg tuition: CAD $24,693 grad, $42,062 undergrad. Note: IRCC closed SDS; all permits use the regular stream with CAD $23,448/yr living funds (Quebec: CAD $24,617) plus Year 1 tuition."
            ),
            (
                "Netherlands", "NL", "Netherlands", "EU Focus", "tertiary-fixed",
                "€9,000 – €20,500", "€13,569 / yr (IND Norm)",
                "1 Year Orientation Visa", "Sept / Feb", "~2–4 Weeks (MVV)",
                "25+ Research & UAS Unis", "IND Living Norm", "€1,130.77 / Month",
                "Amsterdam / Berlin Liaison",
                "English-taught innovation hub anchored by TU Delft, UvA, and Eindhoven. Official IND student living-cost norm is €1,130.77/mo (€13,569.24/yr) separate from full Year 1 tuition."
            ),
            (
                "France", "FR", "France", "EU Focus", "tertiary-fixed",
                "€2,770–€3,950 (Pub) / €15k+", "€10,530 / yr (€877.50/mo)",
                "1–2 Years (APS / RECE)", "Sept / Jan", "~3–4 Weeks (Campus France)",
                "35+ Grandes Écoles & Unis", "Visa Living Min", "€877.50 / Month",
                "Paris / Milan Liaison",
                "Regulated non-EU public rates (€2,770–€2,902 UG, €3,770–€3,950 PG; plus ~€105 CVEC). From Aug 2026, VLS-TS living proof increased to €877.50/mo (€10,530/yr) — subsidized housing (CAF) available."
            ),
            (
                "Ireland", "IE", "Ireland", "EU Tech Hub", "primary-fixed",
                "€12,000 – €26,000", "€10,000 / yr (ISD Min)",
                "1–2 Years (Stamp 1G)", "Sept / Jan", "~4–8 Weeks",
                "30+ Irish Partners", "Upfront Tuition", "Min €6,000 Paid",
                "London / Dublin Liaison",
                "European HQ for Google, Meta, Stripe, and Pfizer. ISD requires €10,000/yr living funds (6-mo bank history) plus at least €6,000 upfront tuition. Stamp 1G grants 1 yr (Level 8) or 2 yrs (Level 9+)."
            ),
            (
                "UK", "GB", "United Kingdom", "Extended", "surface-container-high",
                "£15,000 – £38,000+", "£10,827 – £14,130 (9 Mo)",
                "18 Months (3 Yrs PhD)", "Sept / Jan", "~15 Working Days",
                "140+ Partner Unis", "IHS Healthcare", "£776 / Year",
                "Palermo • Via Filippo Corazza, 121, 90127",
                "1-year intensive Master's degrees. GOV.UK maintenance (Nov 2026): £1,570/mo London (£14,130 max) or £1,203/mo outside (£10,827 max) held 28 days. Graduate Route is 18 months (3 yrs PhD) for applications from Jan 2027."
            ),
            (
                "USA", "US", "United States", "Extended", "primary-fixed",
                "$33,500 – $55,000+", "$16,000 – $25,000",
                "Up to 3 Yrs (STEM OPT)", "Fall (Aug) / Spring (Jan)", "3–7 Business Days (F-1)",
                "260+ Partner Unis", "SEVIS + MRV Fees", "$350 + $185",
                "Palermo • Via Filippo Corazza, 121, 90127",
                "IIE Open Doors avg 4-year non-resident tuition ranges ~$33.5k–$45k+ (private research higher). F-1 requires $350 I-901 SEVIS + $185 MRV fee and up to 36 months STEM OPT."
            ),
            (
                "Australia", "AU", "Australia", "Extended", "surface-container-high",
                "AUD $35,000 – $50,000", "AUD $29,710 / yr (DHA Min)",
                "2–3 Years (Subclass 485)", "Feb / July / Nov", "14–30 Calendar Days",
                "43 Top Universities", "Subclass 500 Fee", "AUD $2,500 Base",
                "Palermo • Via Filippo Corazza, 121, 90127",
                "Study Australia avg: AUD $35k–$45k UG, $40k–$50k PG. DHA requires AUD $29,710/yr living proof + travel + Year 1 tuition. Post-Higher Education 485 grants 2 yrs (UG/PG CW) or 3 yrs (Research/PhD)."
            ),
            (
                "Singapore", "SG", "Singapore", "Extended", "primary-fixed",
                "S$33,400 – S$45,600 (No TG)", "S$14,000 – S$18,000",
                "Employment Pass / LTVP", "Aug / Jan", "~14 Working Days (STP)",
                "12 Autonomous Partners", "With MOE Grant", "S$18k–$28k (3-Yr Bond)",
                "Palermo • Via Filippo Corazza, 121, 90127",
                "NUS/NTU standard non-subsidized international tuition is S$33,400–S$45,600/yr; optional MOE Tuition Grant lowers it to ~S$18,050–S$27,750/yr with a 3-year Singapore work bond."
            ),
        ]
        cur.executemany(
            """INSERT INTO destinations VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            destinations,
        )

    if cur.execute("SELECT COUNT(*) FROM programs").fetchone()[0] == 0:
        from programs_seed import get_programs_seed
        programs = get_programs_seed()
        cur.executemany(
            """INSERT INTO programs VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )""",
            programs,
        )

    if cur.execute("SELECT COUNT(*) FROM success_cases").fetchone()[0] == 0:
        cases = [
            (
                "arjun-nair-polimi",
                "Arjun Nair", "Kochi • B.Tech CS, 8.2 CGPA", "IELTS 7.0 • No GRE",
                "Politecnico di Milano", "PM", "M.Sc. Computer Science & Engineering",
                "italy", "Italy · M.Sc.", "masters",
                "DSU Fee Waiver + €7,200/yr",
                "Honestly, I had no idea where to start with apostilles, CIMEA, or Universitaly. Whenever I called VFS or read forums online, everyone gave different answers. The OpenGate team sat with me over calls, sorted out my family income papers for DSU, and helped me get my visa without a single extra query.",
                "POLIMI-DEIB-2025-1042", "Khushi Sehrawat",
                "/assets/images/asset_09_a05e06ef.jpg",
                "B.Tech graduate from Kochi confused by Universitaly pre-enrollment, CIMEA vs DOV, and ISEE Parificato income conversion for DSU.",
                "Step-by-step document checklist, apostille & translation coordination, SOP feedback, and early PoliMi application submission.",
                "Admitted to PoliMi M.Sc. CS with DSU fee waiver and €7,200/yr stipend. Type D visa came through in 19 working days.",
                "19 Working Days"
            ),
            (
                "meera-desai-unibo",
                "Meera Desai", "Pune • B.Sc. Math & Stats, 79%", "IELTS 7.5",
                "University of Bologna", "UB", "M.Sc. Artificial Intelligence",
                "italy", "Italy · M.Sc.", "masters",
                "Unibo Action 2 (€11,000/yr)",
                "Every other consultancy I visited in Pune only pushed expensive UK colleges. OpenGate actually listened to my budget and suggested Bologna and Padua instead. Their feedback on my motivation letter really helped, and I still cannot believe I got the Action 2 grant.",
                "UNIBO-DISI-2025-0318", "Divyanshi Singh",
                "/assets/images/student-meera.jpg",
                "Tight family budget that made UK/US tuition impossible despite strong math and statistics marks.",
                "Shortlisted public Italian AI programs, reviewed motivation letter over 3 rounds, and guided Action 2 + ER.GO scholarship deadlines.",
                "Admitted to University of Bologna M.Sc. AI with the €11,000/yr Action 2 grant and tuition waiver.",
                "21 Calendar Days"
            ),
            (
                "karthik-reddy-tum",
                "Karthik Reddy", "Hyderabad • B.Tech ECE, 8.4 CGPA", "IELTS 7.0 • APS Done",
                "TU Munich (TUM)", "TUM", "M.Sc. Informatics",
                "germany", "Germany · M.Sc.", "masters",
                "TUM Admit + HiWi Assistantship",
                "Getting my APS certificate and matching my ECE credits with German CS requirements stressed me out for months. Suryansh and the team went through each semester syllabus with me, helped me plan my blocked account properly, and prepped me for the embassy appointment.",
                "TUM-CIT-2025-0551", "Suryansh Kannaujiya",
                "/assets/images/student-karthik.jpg",
                "B.Tech ECE student from Hyderabad struggling with APS verification timelines and theoretical CS credit mapping for TUM.",
                "Organized subject-by-subject credit sheet, reviewed SOP and CV in German format, and guided Expatrio blocked account setup.",
                "Received TUM M.Sc. Informatics admit (and later a part-time HiWi role); National D visa stamped smoothly.",
                "16 Working Days"
            ),
            (
                "nikhil-sharma-tuwien",
                "Nikhil Sharma", "Jaipur • B.Tech CS, 7.9 CGPA", "IELTS 7.0 • No GRE",
                "TU Wien", "TUW", "M.Sc. Logic & Computation",
                "austria", "Austria · M.Sc.", "masters",
                "Public Fee €752.92 / Sem",
                "I did not even know Austria had English-taught CS Master's programs for around €750 a semester until my first call with OpenGate. There was no APS backlog like Germany, Vienna is amazing to live in, and they walked me through the whole MA 35 residence permit file.",
                "TUWIEN-INF-2025-0412", "Ashu Tripathi",
                "/assets/images/student-nikhil.jpg",
                "Wanted affordable European public universities without waiting endlessly for German APS queues.",
                "Applied to TU Wien and University of Vienna, handled legalization/apostille order, OeAD housing booking, and residence permit checklist.",
                "Admitted to TU Wien M.Sc. in English at €752.92/semester (incl. ÖH fee); Austrian student residence permit approved.",
                "5 Weeks"
            ),
            (
                "priya-nambiar-toronto",
                "Priya Nambiar", "Mumbai • 4 Yrs Product Analyst", "GMAT 710 • IELTS 8.0",
                "Rotman (Univ. of Toronto)", "UofT", "Full-Time MBA",
                "canada", "Canada · MBA", "mba",
                "CAD $35,000 Entrance Award",
                "After getting waitlisted once on my own, I realised my essays sounded way too generic. Working with OpenGate made me write honestly about the projects that actually went wrong at my startup and what I learned. The practice video interviews took away all my nerves.",
                "UOFT-ROTMAN-2025-0294", "Siddhartha Singh",
                "/assets/images/asset_07_d7d3c5e5.jpg",
                "Waitlisted in Round 1 due to vague career goals and rushed video interview answers.",
                "Rewrote leadership essays around real Mumbai fintech experience, practiced timed Kira interviews, and organized IRCC financial proofs.",
                "Admitted to Rotman Full-Time MBA with CAD $35,000 award and Canadian study permit approved.",
                "4 Weeks"
            ),
            (
                "aditi-kulkarni-tudelft",
                "Aditi Kulkarni", "Bengaluru • B.E. Electronics, 8.5 CGPA", "IELTS 7.5 • No GRE",
                "TU Delft", "TUD", "M.Sc. Computer Science",
                "europe", "Netherlands · M.Sc.", "masters",
                "Merit Scholarship Shortlist",
                "I was torn between Germany, Italy, and the Netherlands. OpenGate did not push any one country — they simply put living costs, tuition, and job options side by side so my parents and I could decide calmly. That honest advice saved us a lot of confusion.",
                "TUDELFT-EEMCS-2025-0884", "Khushi Sehrawat",
                "/assets/images/student-aditi.jpg",
                "Good hardware internships in Bengaluru but unsure how to frame them for a software-heavy TU Delft application.",
                "Reframed embedded systems projects clearly in motivation letter and prepared Studielink + IND MVV financial documents.",
                "Admitted to TU Delft M.Sc. Computer Science with smooth MVV residence approval.",
                "18 Calendar Days"
            ),
            (
                "isha-verma-oxford",
                "Isha Verma", "Chandigarh • B.A. Econ (DU), 84%", "IELTS 8.0",
                "University of Oxford", "OX", "M.Sc. Economics / Policy",
                "uk", "UK · M.Sc.", "masters",
                "£18,500 Collegiate Bursary",
                "Coming from a regular Delhi University college, I honestly thought Oxford was out of reach. OpenGate encouraged me to apply anyway, helped me trim my rambling writing sample down to what mattered, and ran honest practice interviews with me until I felt ready.",
                "OXF-SOCSCI-2025-0391", "Divyanshi Singh",
                "/assets/images/student-isha.jpg",
                "Strong academics at DU but hesitant to apply to top UK universities and unsure about UKVI 28-day bank rules.",
                "Edited statement of purpose and writing sample, checked UKVI maintenance fund statement dates, and practiced mock interviews.",
                "Admitted to Oxford with £18,500 bursary; UK Student visa approved in 12 working days.",
                "12 Working Days"
            ),
            (
                "aarav-patel-stanford",
                "Aarav Patel", "Ahmedabad • B.Tech Mech, 8.3 CGPA", "GRE 324 • TOEFL 109",
                "Stanford University", "SU", "M.S. Mechanical Engineering",
                "usa", "USA · M.S.", "masters",
                "$42,000 Fellowship Support",
                "My GPA wasn't a 9.5 like people think you need for Stanford, so I almost didn't apply. Talking through my final-year robotics project and actually explaining what didn't work made my SOP feel real. The F-1 mock interview prep at the end helped me stay calm at the window.",
                "STANFORD-ME-2025-0814", "Siddhartha Singh",
                "/assets/images/asset_09_a05e06ef.jpg",
                "8.3 CGPA mechanical student from Ahmedabad with a strong college lab project but a dry, resume-like SOP.",
                "Rebuilt SOP around hands-on prototyping results, emailed relevant faculty labs, and ran 4 F-1 mock visa interviews.",
                "Admitted to Stanford M.S. Mechanical Engineering with fellowship funding; F-1 approved at Mumbai consulate.",
                "4 Business Days"
            ),
            (
                "kabir-malhotra-melbourne",
                "Kabir Malhotra", "Delhi NCR • B.Sc. Biotech, 81%", "IELTS 7.5",
                "University of Melbourne", "UoM", "Master of Biotechnology",
                "australia", "Australia · M.Sc.", "masters",
                "AUD $20,000 Fee Remission",
                "My family has business income from two different sources, so everyone warned me Australia's Genuine Student check would be tough. OpenGate reviewed every single ITR and bank paper patiently before we lodged, and I got my grant without any back-and-forth.",
                "UNIMELB-GS-2025-9201", "Ashu Tripathi",
                "/assets/images/student-nikhil.jpg",
                "Complex family business finances requiring clear explanation for Australia's Genuine Student (GS) screening.",
                "Organized tax returns, sponsor letters, and a straightforward Genuine Student statement aligned to career goals in India.",
                "Offer with AUD $20,000 scholarship and Subclass 500 visa granted directly.",
                "17 Calendar Days"
            ),
            (
                "devika-krishnan-cmu",
                "Devika Krishnan", "Chennai • M.Tech CS, 8.9 CGPA", "TOEFL 112 • 2 Papers",
                "Carnegie Mellon (CMU)", "CMU", "Ph.D. Language Technologies",
                "usa", "USA · Ph.D.", "phd",
                "Full Tuition + Stipend",
                "Writing to professors abroad felt intimidating because I didn't want to sound like a copy-paste email. OpenGate helped me narrow down 10 labs whose papers actually matched my M.Tech thesis, and two professors replied within a week.",
                "CMU-LTI-2025-0641", "Suryansh Kannaujiya",
                "/assets/images/student-aditi.jpg",
                "Strong NLP papers from Chennai but unfocused Ph.D. research proposal and generic professor outreach emails.",
                "Matched faculty research topics carefully, shortened cold emails, and polished the research statement across 3 drafts.",
                "Direct Ph.D. admit at CMU with full tuition waiver and annual stipend.",
                "5 Business Days"
            ),
            (
                "rohan-mehta-mit",
                "Rohan Mehta", "Surat • B.Tech Robotics, 9.1 CGPA", "GRE 330 • TOEFL 115",
                "MIT", "MIT", "S.M. Electrical Eng & CS",
                "usa", "USA · M.S.", "masters",
                "Research Assistantship",
                "After facing rejections in my first cycle, I almost took a full-time job instead of reapplying. The advisors were blunt about what was missing in my earlier SOP and GitHub write-ups. Reworking those properly made all the difference the second time around.",
                "MIT-EECS-2025-0849", "Siddhartha Singh",
                "/assets/images/student-karthik.jpg",
                "Rejected in a previous US cycle despite a 9.1 CGPA due to weak project storytelling and rushed applications.",
                "Reviewed previous application flaws, structured robotics project evidence clearly, and practiced F-1 interview answers.",
                "Admitted to MIT EECS with Research Assistantship funding; F-1 visa issued quickly.",
                "3 Business Days"
            ),
            (
                "ananya-roy-imperial",
                "Ananya Roy", "Kolkata • B.E. CS, 8.8 CGPA", "IELTS 8.0",
                "Imperial College London", "ICL", "MSc Advanced Computing",
                "uk", "UK · M.Sc.", "masters",
                "£12,000 Dean's Award",
                "My first SOP draft was over 1,400 words and talked mostly about college fests. Cutting it down to my actual systems projects felt uncomfortable at first, but Imperial got back with an unconditional offer in about a month.",
                "ICL-DOC-2025-0118", "Khushi Sehrawat",
                "/assets/images/student-meera.jpg",
                "High CGPA from Kolkata but unfocused essay packed with unrelated extracurriculars.",
                "Tightened SOP to 850 words focused on coursework, backend projects, and clear post-graduation goals.",
                "Unconditional Imperial offer plus £12,000 Dean's Merit Scholarship and UK Student visa.",
                "13 Working Days"
            ),
            (
                "rahul-verma-columbia",
                "Rahul Verma", "Lucknow • B.Tech IT, 8.4 CGPA", "GRE 327 • TOEFL 111",
                "Columbia University", "CU", "M.S. Data Science",
                "usa", "USA · M.S.", "masters",
                "Teaching Assistantship",
                "I used to think mentioning every single club title would impress US universities. OpenGate honestly told me to drop half my resume and explain my open-source project properly instead. That simple change made my whole application feel way stronger.",
                "COLUMBIA-DSI-2025-0701", "Ashu Tripathi",
                "/assets/images/student-rahul.jpg",
                "Over-crowded resume burying serious open-source engineering work behind minor college club roles.",
                "Simplified resume to highlight technical depth and measurable benchmarks, plus F-1 financial prep.",
                "Columbia M.S. Data Science admit with Teaching Assistantship support.",
                "6 Business Days"
            ),
        ]
        cur.executemany(
            """INSERT INTO success_cases VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            cases,
        )

    conn.commit()


VISA_CHECKLISTS = {
    "it": {
        "country": "Italy (National Type D / Universitaly & DSU)",
        "code": "IT-NATD-2025",
        "processing_window": "3–6 Weeks (VFS / Embassy Type D Filing)",
        "steps": [
            {
                "step": 1,
                "label": "Admission & Pre-Enroll",
                "summary": "University offer & mandatory Universitaly portal filing.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 01: Offer Validation & Universitaly Pre-Enrollment",
                "detail_desc": "OpenGate validates your Italian university admission letter (PoliMi, UniBo, Sapienza, PoliTo, etc.) and submits your mandatory pre-enrollment summary on the official Universitaly MUR portal.",
                "docs": [
                    "Official Italian University Admission / Pre-Acceptance Letter",
                    "Submitted Universitaly Pre-Enrollment Summary PDF (forwarded to embassy)",
                    "English proficiency proof (IELTS / TOEFL / MOI where accepted)",
                ],
            },
            {
                "step": 2,
                "label": "DOV / CIMEA",
                "summary": "Apostille, legal translation & CIMEA / Declaration of Value.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 02: CIMEA Statement of Comparability or DOV",
                "detail_desc": "End-to-end coordination of Ministry apostille, sworn Italian translations, and expedited CIMEA digital comparability certificates (or embassy Dichiarazione di Valore).",
                "docs": [
                    "Degree certificate & full transcripts with Hague Apostille",
                    "Sworn Italian translations by embassy-empanelled translator",
                    "CIMEA Statement of Comparability & Verification (or DOV)",
                ],
            },
            {
                "step": 3,
                "label": "DSU & Funds",
                "summary": "DSU scholarship ISEE dossier & financial solvency proof.",
                "status": "IN PROTOCOL AUDIT",
                "detail_title": "Step 03: DSU Regional Scholarship & Financial Proof",
                "detail_desc": "Preparing ISEE Parificato family income documents for regional scholarships (DSU Lombardy, ER.GO, LazioDiSCo, EDISU) alongside €10,179.85/yr liquid fund proof (return flight extra) and accommodation booking.",
                "docs": [
                    "Apostilled & translated family income & property certificates (ISEE Parificato)",
                    "Bank statement (3–6 mo history) showing €10,179.85+ annual maintenance",
                    "DSU / Regional scholarship award letter (note: consulates often still require €10,180 if finalized post-visa)",
                ],
            },
            {
                "step": 4,
                "label": "VFS & Embassy",
                "summary": "Type D study visa form, insurance & biometrics.",
                "status": "SCHEDULED",
                "detail_title": "Step 04: Type D Visa Lodgement, Insurance & Housing",
                "detail_desc": "Assembling the complete Italian Consulate / VFS Type D checklist, including Schengen travel-medical policy (€30,000+ cover), confirmed housing contract, and flight reservation.",
                "docs": [
                    "Completed National Type D Visa Form + 35x45mm biometric photos",
                    "Confirmed student accommodation booking (minimum 1 month / lease)",
                    "Schengen-compliant health insurance (€30,000 minimum coverage)",
                ],
            },
            {
                "step": 5,
                "label": "Visa & Permesso",
                "summary": "Entry visa stamp & 8-day Permesso di Soggiorno kit.",
                "status": "FINAL STAGE",
                "detail_title": "Step 05: Entry Visa & Post-Arrival Permesso di Soggiorno",
                "detail_desc": "Final passport stamp clearance and post-arrival settlement pack: Codice Fiscale tax code, Poste Italiane yellow kit filing within 8 working days, and Italian bank setup.",
                "docs": [
                    "Italian Type D Study Visa vignette stamped in passport",
                    "Codice Fiscale issuance & university final enrollment confirmation",
                    "Poste Italiane Permesso di Soggiorno kit submitted within 8 days",
                ],
            },
        ],
    },
    "at": {
        "country": "Austria (Residence Permit – Student / Type D)",
        "code": "AT-STUD-2025",
        "processing_window": "4–8 Weeks (MA 35 / Austrian Mission)",
        "steps": [
            {
                "step": 1,
                "label": "Admission",
                "summary": "Official Austrian university admission letter (Zulassungsbescheid).",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 01: University Admission & Legalization",
                "detail_desc": "Validating your admission from TU Wien, University of Vienna, WU Vienna, or applied universities and preparing Hague apostille or full diplomatic legalization for transcripts.",
                "docs": [
                    "Official Admission Letter (Zulassungsbescheid)",
                    "Legalized / apostilled degree certificate and transcripts",
                    "Proof of English (IELTS/TOEFL) or German proficiency",
                ],
            },
            {
                "step": 2,
                "label": "Accommodation",
                "summary": "Confirmed student housing lease or OeAD residence contract.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 02: Housing Contract (Rechtsanspruch auf Unterkunft)",
                "detail_desc": "Securing an accepted Austrian student dormitory or rental agreement covering your initial semester — required before submitting your residence permit file.",
                "docs": [
                    "Signed OeAD or student residence contract / lease agreement",
                    "Rent breakdown showing monthly housing expenses",
                    "Valid passport (12+ months remaining validity)",
                ],
            },
            {
                "step": 3,
                "label": "Funds & Cover",
                "summary": "Proof of funds (€722.58/mo <24, €1,308.39/mo 24+) & health cover.",
                "status": "IN PROTOCOL AUDIT",
                "detail_title": "Step 03: Financial Means & Health Insurance",
                "detail_desc": "Verifying 12 months accessible funds (€722.58/mo under 24 ≈ €8,671/yr; €1,308.39/mo age 24+ ≈ €15,701/yr; plus rent above €386.43/mo) and Austrian-compliant health insurance (ÖGK ~€79/mo or private).",
                "docs": [
                    "Bank statement meeting 12-month threshold (plus excess rent above €386.43/mo)",
                    "Comprehensive travel + Austrian student health insurance confirmation",
                    "Source of funds documentation / parent sponsorship affidavit if applicable",
                ],
            },
            {
                "step": 4,
                "label": "Embassy Filing",
                "summary": "In-person Residence Permit – Student submission & biometrics.",
                "status": "SCHEDULED",
                "detail_title": "Step 04: Austrian Embassy / Consulate Filing",
                "detail_desc": "Submitting your Residence Permit – Student application (forwarded to MA 35 in Vienna or local authority) along with police clearance certificate.",
                "docs": [
                    "Completed Residence Permit – Student application form + 35x45mm photo",
                    "Apostilled Police Clearance Certificate (issued within 3 months)",
                    "Birth certificate (apostilled & translated into German)",
                ],
            },
            {
                "step": 5,
                "label": "Visa D & Card",
                "summary": "Type D entry visa & collection of your Austrian residence card.",
                "status": "FINAL STAGE",
                "detail_title": "Step 05: Entry Visa D, Meldezettel & Permit Card",
                "detail_desc": "Once approved, collect your 4-month Type D entry visa, register your address (Meldezettel) within 3 days of arrival, and pick up your Residence Permit card.",
                "docs": [
                    "Type D entry visa stamped in passport",
                    "Meldezettel residence registration within 3 days of arrival",
                    "Final university enrollment (€752.92/sem incl. ÖH) & student union card",
                ],
            },
        ],
    },
    "eu": {
        "country": "Other Europe (France / Netherlands Schengen Study)",
        "code": "EU-SCH-2025",
        "processing_window": "2–5 Weeks (Campus France / IND MVV)",
        "steps": [
            {
                "step": 1,
                "label": "EU Admit",
                "summary": "University acceptance & Campus France / Studielink confirmation.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 01: Institutional Offer & National Portal",
                "detail_desc": "Clearing admission registration via Studielink (Netherlands) or Campus France Études en France (France) with ECTS prerequisite mapping.",
                "docs": [
                    "Official Admission Letter from accredited European university",
                    "Campus France NOC / Studielink finalized enrollment confirmation",
                    "Academic transcripts, degree certificate & English/local language score",
                ],
            },
            {
                "step": 2,
                "label": "Tuition & Aid",
                "summary": "Deposit settlement & Eiffel / Orange Tulip / merit check.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 02: Scholarship Check & Housing Confirmation",
                "detail_desc": "Coordinating scholarship nominations (Eiffel, Justus & Louise, Erasmus Mundus) and locking university-approved student accommodation.",
                "docs": [
                    "Tuition fee invoice / deposit confirmation (or scholarship waiver)",
                    "Student residence attestation or 3-month housing lease",
                    "European CV (Europass format) & tailored statement of purpose",
                ],
            },
            {
                "step": 3,
                "label": "Financial Proof",
                "summary": "Living cost proof (FR €877.50/mo • NL €1,130.77/mo).",
                "status": "IN PROTOCOL AUDIT",
                "detail_title": "Step 03: Financial Solvency & Maintenance Verification",
                "detail_desc": "Validating liquid reserves (Netherlands IND norm: €1,130.77/mo = €13,569.24/yr; France from Aug 2026: €877.50/mo = €10,530/yr) prior to embassy filing.",
                "docs": [
                    "Bank solvency letter / IND university living-cost transfer receipt",
                    "Sponsor financial undertaking + 3–6 months bank statements",
                    "Scholarship award letter (if offsetting monthly living requirement)",
                ],
            },
            {
                "step": 4,
                "label": "VFS / IND Filing",
                "summary": "Long-stay VLS-TS / MVV biometrics & travel insurance.",
                "status": "SCHEDULED",
                "detail_title": "Step 04: Biometrics, Health Cover & Visa Appointment",
                "detail_desc": "Preparing Schengen long-stay visa dossier (France VLS-TS / Netherlands MVV) and booking VFS Global or embassy biometric slots.",
                "docs": [
                    "Signed long-stay national visa application & passport (12+ mo validity)",
                    "Medical / Schengen repatriation insurance certificate",
                    "VFS / Embassy appointment confirmation & fee receipt",
                ],
            },
            {
                "step": 5,
                "label": "Residence Card",
                "summary": "Entry stamp, city hall registration & CAF / DigiD.",
                "status": "FINAL STAGE",
                "detail_title": "Step 05: Post-Arrival Validation & Work Rights",
                "detail_desc": "Activating your French VLS-TS online (ANEF) and CAF rent subsidy, or Dutch BSN registration, DigiD, and 1-year Orientation Year roadmap.",
                "docs": [
                    "Long-stay visa vignette + entry stamp",
                    "Municipality registration (BSN / Mairie / OFII validation)",
                    "European student bank account & part-time work permit confirmation",
                ],
            },
        ],
    },
    "us": {
        "country": "United States (F-1 Student Visa)",
        "code": "US-F1-2025",
        "processing_window": "3–7 Business Days post-interview",
        "steps": [
            {
                "step": 1,
                "label": "Offer Letter",
                "summary": "Unconditional university admit letter validation.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 01: Unconditional Offer Verification",
                "detail_desc": "OpenGate inspects institutional SEVP certification, prerequisite conditionals, and English waiver criteria (IELTS/TOEFL/DET exemptions).",
                "docs": [
                    "Official Unconditional Admission Letter (SEVP-certified institution)",
                    "Academic transcripts & provisional/final degree certificates",
                    "Standardized score reports (TOEFL/IELTS/GRE/GMAT where applicable)",
                ],
            },
            {
                "step": 2,
                "label": "I-20 / SEVIS",
                "summary": "Official institutional sponsorship certificate generation.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 02: Form I-20 & I-901 SEVIS Fee Protocol",
                "detail_desc": "Direct liaison with university ISSS to verify program dates, funding breakdown, and pay the mandatory $350 I-901 SEVIS fee.",
                "docs": [
                    "Signed Form I-20 (pages 1–3) matching passport spelling exactly",
                    "I-901 SEVIS Fee Payment Receipt ($350 USD)",
                    "DS-160 Confirmation Page with matching SEVIS ID & barcode",
                ],
            },
            {
                "step": 3,
                "label": "Proof of Funds",
                "summary": "Liquid assets audit, loan sanction, or assistantship letter.",
                "status": "IN PROTOCOL AUDIT",
                "detail_title": "Step 03: Financial Solvency & Sponsor Audit",
                "detail_desc": "OpenGate validates liquid bank balance certificates, education loan sanction letters, RA/TA assistantship contracts, and 3-year sponsor ITRs.",
                "docs": [
                    "Liquid bank balance certificates covering Year 1 I-20 total cost",
                    "Official Education Loan Sanction Letter (if financed)",
                    "Sponsor Affidavit of Support + last 3 years tax returns / CA valuation",
                ],
            },
            {
                "step": 4,
                "label": "Biometrics & OFC",
                "summary": "VAC fingerprint slot booking & DS-160 dossier indexing.",
                "status": "SCHEDULED",
                "detail_title": "Step 04: OFC Biometrics & Consular Slot Staging",
                "detail_desc": "Appointment scheduling optimization across embassy posts, photograph specification check (2x2 in white background), and tabbed folder indexing.",
                "docs": [
                    "Valid Passport (6+ months validity beyond intended stay)",
                    "CGI / USTravelDocs Appointment Confirmation Letter",
                    "2x2 inch matte consular photograph (taken within 6 months)",
                ],
            },
            {
                "step": 5,
                "label": "Visa Approval",
                "summary": "Final consular interview stamping and passport return.",
                "status": "FINAL STAGE",
                "detail_title": "Step 05: Consular Mock Drills & F-1 Interview",
                "detail_desc": "Ex-consular officer 90-second pressure simulation covering academic intent, sponsor income, and Section 214(b) home-ties defense.",
                "docs": [
                    "5-stage mock interview debrief scorecard (OpenGate cleared)",
                    "Resume/CV & Research Abstract (essential for STEM / TAL clearances)",
                    "Passport pickup / courier tracking activation",
                ],
            },
        ],
    },
    "uk": {
        "country": "United Kingdom (Student Route / Tier-4)",
        "code": "UK-SR-2025",
        "processing_window": "~15 Working Days (5-Day Priority available)",
        "steps": [
            {
                "step": 1,
                "label": "Offer Letter",
                "summary": "Unconditional offer & ATAS clearance (if STEM).",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 01: Unconditional Offer & ATAS Verification",
                "detail_desc": "Confirming all academic conditions are met and filing FCDO ATAS clearance early for sensitive engineering/computing CAH3 codes.",
                "docs": [
                    "Unconditional Offer Letter from UKVI Student Sponsor university",
                    "ATAS Certificate (required for specified MSc/PhD STEM codes)",
                    "IELTS UKVI / Academic or Medium of Instruction waiver record",
                ],
            },
            {
                "step": 2,
                "label": "CAS Issuance",
                "summary": "Confirmation of Acceptance for Studies (CAS) shield.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 02: CAS Draft Audit & Tuition Deposit",
                "detail_desc": "Reviewing draft CAS fields (passport number, tuition paid, English assessment) so zero clerical errors trigger UKVI delays.",
                "docs": [
                    "Official CAS Statement PDF (valid for 6 months)",
                    "Tuition deposit receipt reflected on CAS",
                    "Previous UK visa history disclosure (if applicable)",
                ],
            },
            {
                "step": 3,
                "label": "28-Day Funds",
                "summary": "28-consecutive-day UKVI bank balance or loan letter.",
                "status": "IN PROTOCOL AUDIT",
                "detail_title": "Step 03: UKVI 28-Day Maintenance Audit",
                "detail_desc": "Ensuring unencumbered funds (remaining Year 1 tuition + £1,570/mo London or £1,203/mo outside London for up to 9 months, per GOV.UK Nov 2026 update) remain untouched for 28 consecutive days.",
                "docs": [
                    "28-day consecutive bank statement dated within 31 days of application",
                    "OR Education Loan sanction letter from UKVI-approved financial institution",
                    "Parent consent letter + birth certificate (if using parent account)",
                ],
            },
            {
                "step": 4,
                "label": "IHS & VFS",
                "summary": "Immigration Health Surcharge & TB certificate.",
                "status": "SCHEDULED",
                "detail_title": "Step 04: IHS Payment, TB Test & VFS Biometrics",
                "detail_desc": "Paying £776/year Immigration Health Surcharge, securing UKVI-approved clinic TB clearance, and uploading digital dossier to VFS Global.",
                "docs": [
                    "Immigration Health Surcharge (IHS) payment reference",
                    "Approved Clinic Tuberculosis (TB) Test Certificate",
                    "VFS Global Biometrics Appointment Confirmation",
                ],
            },
            {
                "step": 5,
                "label": "eVisa Approval",
                "summary": "UKVI decision vignette & eVisa share code setup.",
                "status": "FINAL STAGE",
                "detail_title": "Step 05: Credibility Interview Prep & eVisa Activation",
                "detail_desc": "Preparing for UKVI credibility interview triggers and setting up UKVI digital eVisa + Graduate Route (18 months UG/PG, 3 yrs PhD for applications on/after Jan 1, 2027).",
                "docs": [
                    "UKVI Credibility Interview prep sheet",
                    "90-day entry clearance vignette / UKVI account link",
                    "University BRP/eVisa enrollment verification",
                ],
            },
        ],
    },
    "de": {
        "country": "Germany (National D / Sperrkonto)",
        "code": "DE-NATD-2025",
        "processing_window": "4–8 Weeks (Expedited with APS)",
        "steps": [
            {
                "step": 1,
                "label": "Zulassung",
                "summary": "Official German university admission & Uni-Assist VPD.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 01: Zulassungsbescheid & ECTS Verification",
                "detail_desc": "Validating official German admission letter (Zulassungsbescheid) and Uni-Assist VPD curricular equivalence.",
                "docs": [
                    "Official Admission Letter (Zulassungsbescheid)",
                    "Uni-Assist VPD (Preliminary Review Documentation) where required",
                    "APS Academic Evaluation Certificate (for India/China/Vietnam applicants)",
                ],
            },
            {
                "step": 2,
                "label": "APS & Docs",
                "summary": "APS certificate & certified degree legalization.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 02: APS Verification & Language Proof",
                "detail_desc": "Fast-tracking APS verification and verifying IELTS/TOEFL or TestDaF/Goethe certificate validity.",
                "docs": [
                    "Original APS Certificate",
                    "Certified translations (German/English) of secondary & bachelor transcripts",
                    "IELTS/TOEFL or TestDaF language certificate",
                ],
            },
            {
                "step": 3,
                "label": "Sperrkonto",
                "summary": "€11,904 German Blocked Account + statutory health.",
                "status": "IN PROTOCOL AUDIT",
                "detail_title": "Step 03: Sperrkonto (€11,904) & TK/AOK Health Package",
                "detail_desc": "Direct digital setup with Expatrio or Fintiba for €11,904 (€992/mo) blocked deposit plus German statutory health insurance (TK/Barmer).",
                "docs": [
                    "Blocked Account Confirmation (€11,904 deposited & verified)",
                    "Incoming Travel Health Insurance + Statutory Student Health Insurance (TK/AOK)",
                    "Scholarship Award Letter (if exempting blocked account requirement)",
                ],
            },
            {
                "step": 4,
                "label": "VFS / Embassy",
                "summary": "VIDEX form & German mission biometrics.",
                "status": "SCHEDULED",
                "detail_title": "Step 04: VIDEX National D Application & Biometrics",
                "detail_desc": "Completing the German VIDEX long-stay form, drafting a tailored German Motivationsschreiben, and organizing two identical dossier sets.",
                "docs": [
                    "Completed & signed VIDEX National Visa application form",
                    "Tailored German-format Motivation Letter & tabular CV",
                    "2x biometric passport photos (35x45mm light background)",
                ],
            },
            {
                "step": 5,
                "label": "Visa & Anmeldung",
                "summary": "National D stamp & Munich/Berlin city registration.",
                "status": "FINAL STAGE",
                "detail_title": "Step 05: Entry Stamp & Post-Arrival Anmeldung",
                "detail_desc": "Passport collection, city hall residence registration (Anmeldung), blocked account monthly payout activation, and Ausländerbehörde permit.",
                "docs": [
                    "National D Entry Visa (valid 6–12 months)",
                    "Wohnungsgeberbestätigung (landlord confirmation for Anmeldung)",
                    "German IBAN activation for monthly €992 release",
                ],
            },
        ],
    },
    "ca": {
        "country": "Canada (Study Permit — Regular Stream)",
        "code": "CA-SP-2025",
        "processing_window": "Standard IRCC Stream (SDS Closed)",
        "steps": [
            {
                "step": 1,
                "label": "DLI LOA & PAL",
                "summary": "DLI Letter of Acceptance + Provincial Attestation (PAL).",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 01: DLI Letter of Acceptance & PAL Verification",
                "detail_desc": "Validating Designated Learning Institution (DLI) number and securing Provincial Attestation Letter (PAL) where required.",
                "docs": [
                    "Official DLI Letter of Acceptance (LOA)",
                    "Provincial Attestation Letter (PAL) — or exempt graduate proof",
                    "Upfront Year 1 tuition payment receipt",
                ],
            },
            {
                "step": 2,
                "label": "Proof of Funds",
                "summary": "CAD $23,448/yr living funds (Quebec: $24,617) + tuition.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 02: IRCC Living Cost Proof (CAD $23,448) & GIC Option",
                "detail_desc": "IRCC closed the SDS expedited stream; all permits use the regular stream. GICs remain accepted as strong financial proof alongside CAD $23,448/yr (effective Sept 1, 2026) plus Year 1 tuition & travel.",
                "docs": [
                    "GIC Certificate (optional, CAD $23,448+) or liquid bank statements",
                    "Official university receipt confirming Year 1 tuition paid",
                    "Supplemental family net-worth & liquid reserve summary",
                ],
            },
            {
                "step": 3,
                "label": "Medical & SOP",
                "summary": "IRCC eMedical upfront exam & Study Plan SOP.",
                "status": "IN PROTOCOL AUDIT",
                "detail_title": "Step 03: IRCC Panel Physician Exam & Study Plan",
                "detail_desc": "Completing upfront eMedical with an IRCC panel physician and crafting a forensic Study Plan addressing career progression and ties.",
                "docs": [
                    "Upfront eMedical Information Sheet (IME tracking)",
                    "2-page IRCC Study Plan / Statement of Purpose",
                    "IELTS Academic (6.5+ overall) or CELPIP/PTE score report",
                ],
            },
            {
                "step": 4,
                "label": "IRCC Portal",
                "summary": "IMM 1294 filing & VAC Biometrics.",
                "status": "SCHEDULED",
                "detail_title": "Step 04: IMM 1294 Filing & Biometric Instruction Letter",
                "detail_desc": "Submitting IMM 1294, IMM 5645 Family Info, and completing VFS biometrics within 72 hours of BIL issuance.",
                "docs": [
                    "IMM 1294 Application for Study Permit Made Outside Canada",
                    "IMM 5645 Family Information Form",
                    "Biometric Instruction Letter (BIL) & VFS stamp",
                ],
            },
            {
                "step": 5,
                "label": "POE & PGWP",
                "summary": "Original Passport Request (OPR) & Port of Entry letter.",
                "status": "FINAL STAGE",
                "detail_title": "Step 05: Passport Stamping & Border Study Permit",
                "detail_desc": "Two-way courier passport stamping, Port of Entry (POE) Introduction Letter verification, and SIN/PGWP roadmap.",
                "docs": [
                    "Original Passport Request (OPR) & S-1 Visa Counterfoil",
                    "IRCC Port of Entry (POE) Letter of Introduction",
                    "Co-op Work Permit eligibility check (if applicable)",
                ],
            },
        ],
    },
    "au": {
        "country": "Australia (Subclass 500 Student Visa)",
        "code": "AU-500-2025",
        "processing_window": "14–25 Calendar Days",
        "steps": [
            {
                "step": 1,
                "label": "Offer & OSHC",
                "summary": "Unconditional offer & Overseas Student Health Cover.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 01: Full Offer & OSHC Policy Issuance",
                "detail_desc": "Clearing all academic/English conditions and arranging Bupa/Allianz OSHC for the full duration of the visa.",
                "docs": [
                    "Unconditional University Offer Letter",
                    "OSHC (Overseas Student Health Cover) Certificate",
                    "Academic transcripts & IELTS/PTE Academic report",
                ],
            },
            {
                "step": 2,
                "label": "CoE Issuance",
                "summary": "Confirmation of Enrolment (CoE) via PRISMS.",
                "status": "STATUS: CLEARED",
                "detail_title": "Step 02: Genuine Student (GS) & CoE Generation",
                "detail_desc": "Passing university Genuine Student screening to unlock the official PRISMS Confirmation of Enrolment (CoE).",
                "docs": [
                    "Official Confirmation of Enrolment (CoE) with CRICOS code",
                    "Genuine Student (GS) 4-question narrative dossier",
                    "Tuition deposit wire confirmation",
                ],
            },
            {
                "step": 3,
                "label": "AUD 29,710",
                "summary": "DHA financial capacity & sponsor income verification.",
                "status": "IN PROTOCOL AUDIT",
                "detail_title": "Step 03: Subclass 500 Financial Capacity Audit",
                "detail_desc": "Verifying AUD $29,710 living cost + Year 1 tuition + travel (or annual family income threshold) under Department of Home Affairs rules.",
                "docs": [
                    "Liquid savings / fixed deposits / approved bank loan sanction",
                    "Official annual personal income tax assessments of sponsors",
                    "Scholarship / Fee Remission award letter",
                ],
            },
            {
                "step": 4,
                "label": "ImmiAccount",
                "summary": "HAP ID Health Exam & ImmiAccount lodgement.",
                "status": "SCHEDULED",
                "detail_title": "Step 04: ImmiAccount Lodgement & HAP Medicals",
                "detail_desc": "Generating HAP ID upfront, completing panel physician medicals, and uploading indexed PDF bundles to ImmiAccount.",
                "docs": [
                    "HAP ID Medical Clearance Confirmation",
                    "ImmiAccount Subclass 500 Lodgement Receipt (AUD $2,500 base fee)",
                    "Biometrics collection confirmation (where applicable)",
                ],
            },
            {
                "step": 5,
                "label": "Grant Notice",
                "summary": "Subclass 500 Electronic Visa Grant & 485 pathway.",
                "status": "FINAL STAGE",
                "detail_title": "Step 05: Electronic Visa Grant & Subclass 485 Plan",
                "detail_desc": "Receiving electronic Visa Grant Notice via VEVO and mapping post-study Subclass 485 Post-Higher Education Work rights (2 yrs UG/PG coursework; 3 yrs Research/PhD).",
                "docs": [
                    "DHA Subclass 500 Visa Grant Notice PDF",
                    "VEVO verification check",
                    "Pre-departure Sydney/Melbourne accommodation & TFN briefing",
                ],
            },
        ],
    },
}


def get_visa_checklist(country_key: str) -> dict:
    key = (country_key or "it").lower().strip()
    return VISA_CHECKLISTS.get(key, VISA_CHECKLISTS["it"])


def parse_gpa_to_4_scale(gpa_raw: str) -> float:
    """Parse GPA or percentage text like '3.7', '3.7/4.0', '82%', '8.6/10' onto a 4.0 scale."""
    txt = (gpa_raw or "").strip().lower()
    nums = re.findall(r"\d+(?:\.\d+)?", txt)
    if not nums:
        return 3.3
    val = float(nums[0])
    if "%" in txt or val > 10.5:
        pct = min(max(val, 40.0), 100.0)
        return round(2.0 + ((pct - 50.0) / 50.0) * 2.0, 2)
    if "/10" in txt or val > 4.3:
        cgpa10 = min(max(val, 4.0), 10.0)
        return round((cgpa10 / 10.0) * 4.0, 2)
    return round(min(max(val, 1.5), 4.0), 2)


def parse_english_to_ielts(eng_raw: str) -> float:
    txt = (eng_raw or "").strip().lower()
    nums = re.findall(r"\d+(?:\.\d+)?", txt)
    if not nums:
        return 7.0
    val = float(nums[0])
    if val > 10.0:  # TOEFL or PTE
        if val <= 120:  # TOEFL iBT
            if val >= 110:
                return 8.0
            if val >= 100:
                return 7.5
            if val >= 90:
                return 7.0
            return 6.5
        return 7.0
    return round(min(max(val, 5.0), 9.0), 1)


def _normalize_country_filter(target_country: str) -> str:
    txt = (target_country or "").lower()
    for code, keywords in [
        ("Italy", ["italy", "ita", "polimi", "bologna", "sapienza", "polito", "dsu", "universitaly", "milan", "rome", "turin"]),
        ("Germany", ["germany", "ger", "public", "tu9", "tum", "aachen", "berlin", "munich", "aps", "sperrkonto"]),
        ("Austria", ["austria", "aut", "vienna", "wien", "tu wien", "wu vienna", "graz", "innsbruck", "salzburg"]),
        ("Netherlands", ["netherlands", "dutch", "delft", "amsterdam", "eindhoven", "holland"]),
        ("France", ["france", "paris", "sorbonne", "hec", "campus france", "lyon"]),
        ("Ireland", ["ireland", "ire", "dublin", "trinity", "ucd"]),
        ("UK", ["uk", "united kingdom", "britain", "russell", "london", "oxford", "cambridge"]),
        ("USA", ["usa", "united states", "us", "america", "tier-1", "mit", "harvard"]),
        ("Canada", ["canada", "u15", "can", "toronto", "vancouver"]),
        ("Australia", ["australia", "aus", "group of eight", "go8", "melbourne", "sydney"]),
        ("Singapore", ["singapore", "sg", "nus", "ntu"]),
    ]:
        if any(k in txt for k in keywords):
            return code
    return "ALL"


def _normalize_level_filter(study_level: str) -> str:
    txt = (study_level or "").lower()
    if "phd" in txt or "doctor" in txt:
        return "PhD"
    if "mba" in txt:
        return "MBA"
    if "bachelor" in txt or "ug" in txt:
        return "Bachelors"
    if "master" in txt or "pg" in txt or "msc" in txt or "ms" in txt:
        return "Masters"
    return "ALL"


def evaluate_eligibility(
    conn: sqlite3.Connection,
    *,
    gpa_raw: str,
    english_score: str,
    study_level: str,
    target_country: str,
    test_status: str = "Taken GRE/GMAT",
) -> dict:
    gpa4 = parse_gpa_to_4_scale(gpa_raw)
    ielts = parse_english_to_ielts(english_score)
    country_code = _normalize_country_filter(target_country)
    level_code = _normalize_level_filter(study_level)

    query = "SELECT * FROM programs WHERE 1=1"
    params: list = []
    if country_code != "ALL":
        query += " AND country = ?"
        params.append(country_code)
    if level_code != "ALL":
        query += " AND degree_level = ?"
        params.append(level_code)

    rows = [dict(r) for r in conn.execute(query, params).fetchall()]
    if not rows and country_code != "ALL":
        rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM programs WHERE country = ?",
                (country_code,),
            ).fetchall()
        ]
    if not rows:
        rows = [dict(r) for r in conn.execute("SELECT * FROM programs").fetchall()]

    # Compute deterministic match probability calibrated against institution selectivity
    scored = []
    bonus = 4 if "taken" in (test_status or "").lower() else 0
    for r in rows:
        gpa_delta = (gpa4 - r["min_gpa"]) * 24
        eng_delta = (ielts - r["min_ielts"]) * 6
        selectivity_penalty = 12 if r["qs_rank"] <= 10 else (6 if r["qs_rank"] <= 30 else 0)
        base = 78 + gpa_delta + eng_delta + bonus - selectivity_penalty
        prob = int(max(38, min(96, round(base))))
        tier = "Safety" if prob >= 84 else ("Target" if prob >= 70 else "Ambitious")
        scored.append(
            {
                "id": r["id"],
                "university": r["university"],
                "degree_title": r["degree_title"],
                "country": r["country"],
                "tuition_display": r["tuition_display"],
                "rank_badge": r["rank_badge"],
                "match_probability": prob,
                "tier": tier,
            }
        )

    scored.sort(key=lambda x: (-x["match_probability"], x["university"]))
    overall_score = int(
        max(
            58,
            min(
                98,
                round(68 + (gpa4 - 3.0) * 20 + (ielts - 6.5) * 6 + bonus),
            ),
        )
    )
    if country_code in ("Italy", "Germany", "Austria", "Netherlands", "France", "Ireland"):
        scholarship_band = (
            "DSU / DAAD / OeAD / Eiffel Tuition Waiver + Stipend Eligible"
            if gpa4 >= 3.0
            else "Public University Rates (€0–€3.9k/yr) & Regional Aid Eligible"
        )
    else:
        scholarship_band = (
            "$20,000 – $45,000+ Merit & RA/TA Eligible"
            if gpa4 >= 3.65
            else ("$10,000 – $25,000 Departmental Bursary Eligible" if gpa4 >= 3.25 else "Tuition-Waiver / Public Track Recommended")
        )
    visa_readiness = (
        "HIGH CLEARANCE (97%+)"
        if ielts >= 6.5 and gpa4 >= 3.0
        else "BRIDGING ADVISABLE (Pre-Visa Solvency Audit)"
    )

    return {
        "normalized_gpa_4": gpa4,
        "normalized_ielts": ielts,
        "resolved_country": country_code,
        "resolved_level": level_code,
        "eligibility_score": overall_score,
        "scholarship_band": scholarship_band,
        "visa_readiness": visa_readiness,
        "matched_programs": scored[:5],
        "advisory_note": (
            f"Profile calibrated at {gpa4}/4.0 GPA equivalence and {ielts} IELTS band. "
            f"Recommended shortlist balances {sum(1 for s in scored[:5] if s['tier']=='Ambitious')} Ambitious, "
            f"{sum(1 for s in scored[:5] if s['tier']=='Target')} Target, and "
            f"{sum(1 for s in scored[:5] if s['tier']=='Safety')} Safety tier matches."
        ),
    }


def make_code(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:6].upper()}"


def utc_now() -> str:
    return datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
