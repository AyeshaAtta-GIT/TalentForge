import csv
import os
from datetime import datetime
from flask import Flask, jsonify, request, send_from_directory

app = Flask(__name__, static_folder=".", static_url_path="")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")

JOBS_CSV = os.path.join(DATA_DIR, "job.csv")
USERS_CSV = os.path.join(DATA_DIR, "users.csv")
APPS_CSV = os.path.join(DATA_DIR, "applications.csv")
MSGS_CSV = os.path.join(DATA_DIR, "messages.csv")


def ensure_csv_files():
    try:
        os.makedirs(DATA_DIR, exist_ok=True)

        if not os.path.exists(USERS_CSV):
            with open(USERS_CSV, "w", newline="", encoding="utf-8") as f:
                csv.writer(f).writerow(["name", "email", "password", "role"])

        if not os.path.exists(APPS_CSV):
            with open(APPS_CSV, "w", newline="", encoding="utf-8") as f:
                csv.writer(f).writerow([
                    "jobId", "jobTitle", "company", "userName", "userEmail",
                    "resumeName", "portfolio", "status", "date"
                ])

        if not os.path.exists(MSGS_CSV):
            with open(MSGS_CSV, "w", newline="", encoding="utf-8") as f:
                csv.writer(f).writerow(["name", "email", "subject", "message", "date"])
    except OSError:
        # Read-only filesystem (e.g. Vercel) par startup crash se bachne ke liye
        pass


ensure_csv_files()


@app.route("/")
def home():
    return send_from_directory(BASE_DIR, "index.html")


@app.route("/<path:file_name>")
def files(file_name):
    safe_path = os.path.abspath(os.path.join(BASE_DIR, file_name))
    if safe_path.startswith(BASE_DIR + os.sep) and os.path.isfile(safe_path):
        return send_from_directory(BASE_DIR, file_name)
    return jsonify({"error": "Not found"}), 404


# 1) Jobs read aur search karna (data/job.csv se)
@app.route("/api/jobs", methods=["GET"])
def get_jobs():
    q = request.args.get("q", "").strip().lower()
    category = request.args.get("category", "").strip()
    city = request.args.get("city", "").strip().lower()
    job_type = request.args.get("type", "").strip().lower()
    selected_types = [t for t in job_type.split(",") if t]

    jobs = []
    if os.path.exists(JOBS_CSV):
        with open(JOBS_CSV, "r", newline="", encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                reqs = [r.strip() for r in (row.get("requirements") or "").split("|") if r.strip()]
                row["requirements"] = reqs

                match_q = (
                    (not q)
                    or (q in row.get("title", "").lower())
                    or (q in row.get("company", "").lower())
                    or (q in row.get("shortDesc", "").lower())
                )
                match_cat = (not category) or (row.get("category", "") == category)
                match_city = (not city) or (city in row.get("location", "").lower())
                match_type = (not selected_types) or (row.get("type", "").lower() in selected_types)

                if match_q and match_cat and match_city and match_type:
                    jobs.append(row)

    return jsonify(jobs)


# 2) Nayi job add karna (data/job.csv mein)
@app.route("/api/jobs", methods=["POST"])
def add_job():
    d = request.get_json(silent=True) or {}
    job_type = d.get("type", "full-time")
    type_label = "Remote" if job_type == "remote" else ("Internship" if job_type == "internship" else "Full-Time")
    reqs = "|".join([x.strip() for x in d.get("requirements", "").split(",") if x.strip()])

    new_job = {
        "id": "job-" + str(int(datetime.now().timestamp())),
        "title": d.get("title", "").strip(),
        "company": d.get("company", "").strip(),
        "employerEmail": d.get("employerEmail", "").strip().lower(),
        "category": d.get("category", "Web Development").strip(),
        "location": d.get("location", "").strip(),
        "level": "Entry / Mid",
        "type": job_type,
        "typeLabel": type_label,
        "salary": d.get("salary", "").strip(),
        "postedDate": datetime.now().strftime("%b %d, %Y"),
        "shortDesc": d.get("shortDesc", "").strip(),
        "fullDesc": d.get("fullDesc", d.get("shortDesc", "")).strip(),
        "requirements": reqs or "Basic technical skills"
    }

    try:
        with open(JOBS_CSV, "a", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=list(new_job.keys()))
            if f.tell() == 0:
                writer.writeheader()
            writer.writerow(new_job)
    except OSError:
        return jsonify({
            "error": "Vercel read-only filesystem par nayi job CSV mein permanent save nahi ho sakti."
        }), 503

    new_job["requirements"] = new_job["requirements"].split("|")
    return jsonify(new_job), 201


# 3) User Register (data/users.csv mein save)
@app.route("/api/register", methods=["POST"])
def register():
    d = request.get_json(silent=True) or {}
    name = d.get("name", "").strip()
    email = d.get("email", "").strip().lower()
    password = d.get("password", "").strip()
    role = d.get("role", "Job Seeker").strip()

    if os.path.exists(USERS_CSV):
        with open(USERS_CSV, "r", newline="", encoding="utf-8-sig") as f:
            for u in csv.DictReader(f):
                if (u.get("email") or "").lower() == email:
                    return jsonify({"error": "Email pehle se registered hai"}), 400

    try:
        with open(USERS_CSV, "a", newline="", encoding="utf-8") as f:
            csv.writer(f).writerow([name, email, password, role])
    except OSError:
        return jsonify({
            "error": "Vercel read-only filesystem par naya user CSV mein save nahi ho sakta."
        }), 503

    return jsonify({"name": name, "email": email, "role": role}), 201


# 4) User Login
@app.route("/api/login", methods=["POST"])
def login():
    d = request.get_json(silent=True) or {}
    email = d.get("email", "").strip().lower()
    password = d.get("password", "").strip()

    if os.path.exists(USERS_CSV):
        with open(USERS_CSV, "r", newline="", encoding="utf-8-sig") as f:
            for u in csv.DictReader(f):
                if (u.get("email") or "").lower() == email and u.get("password") == password:
                    return jsonify({"name": u.get("name"), "email": u.get("email"), "role": u.get("role")})

    return jsonify({"error": "Email ya password ghalat hai"}), 401


# 5) Job Apply (data/applications.csv mein save)
@app.route("/api/applications", methods=["GET", "POST"])
def applications():
    if request.method == "GET":
        if not os.path.exists(APPS_CSV):
            return jsonify([])
        with open(APPS_CSV, "r", newline="", encoding="utf-8-sig") as f:
            return jsonify(list(csv.DictReader(f)))

    d = request.get_json(silent=True) or {}
    row = [
        d.get("jobId", ""),
        d.get("jobTitle", ""),
        d.get("company", ""),
        d.get("userName", ""),
        d.get("userEmail", "").lower(),
        d.get("resumeName", "No file uploaded"),
        d.get("portfolio", ""),
        "Under Review",
        datetime.now().strftime("%Y-%m-%d")
    ]
    try:
        with open(APPS_CSV, "a", newline="", encoding="utf-8") as f:
            csv.writer(f).writerow(row)
    except OSError:
        return jsonify({
            "error": "Vercel read-only filesystem par application CSV mein save nahi ho sakti."
        }), 503

    return jsonify({"saved": True}), 201


# 6) Contact Message (data/messages.csv mein save)
@app.route("/api/messages", methods=["POST"])
def messages():
    d = request.get_json(silent=True) or {}
    try:
        with open(MSGS_CSV, "a", newline="", encoding="utf-8") as f:
            csv.writer(f).writerow([
                d.get("name", ""),
                d.get("email", ""),
                d.get("subject", ""),
                d.get("message", ""),
                datetime.now().strftime("%Y-%m-%d %H:%M")
            ])
    except OSError:
        return jsonify({
            "error": "Vercel read-only filesystem par message CSV mein save nahi ho sakti."
        }), 503

    return jsonify({"saved": True}), 201


if __name__ == "__main__":
    app.run(debug=True, port=5000)