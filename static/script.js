function getCurrentUser() {
    return JSON.parse(localStorage.getItem("tf_user") || "null");
}

function setCurrentUser(user) {
    if (user) localStorage.setItem("tf_user", JSON.stringify(user));
    else localStorage.removeItem("tf_user");
}

function initNavbar() {
    const btn = document.getElementById("hamburgerBtn");
    const nav = document.getElementById("navLinks");
    if (btn && nav) {
        btn.onclick = () => nav.classList.toggle("open");
    }

    const user = getCurrentUser();
    const authBtn = document.getElementById("navAuthBtn");
    const dashLink = document.getElementById("navDashboardLink");

    if (dashLink && user) {
        dashLink.textContent = user.role === "Employer" ? "Employer Dashboard" : "My Dashboard";
    }
    if (authBtn && user) {
        authBtn.textContent = `${user.name.split(" ")[0]} (Logout)`;
        authBtn.href = "#";
        authBtn.onclick = (e) => {
            e.preventDefault();
            setCurrentUser(null);
            window.location.href = "index.html";
        };
    }
}

let selectedJob = null;

function openApplyModal(jobId) {
    const user = getCurrentUser();
    if (!user) {
        alert("Pehle login karein.");
        window.location.href = "login.html";
        return;
    }
    const job = getAllJobs().find(j => j.id === jobId);
    if (!job) return;
    selectedJob = job;
    document.getElementById("modalJobTitle").textContent = `Apply for ${job.title}`;
    document.getElementById("modalCompany").textContent = `${job.company} • ${job.location}`;
    document.getElementById("applyName").value = user.name;
    document.getElementById("applyEmail").value = user.email;
    document.getElementById("applyModal").style.display = "flex";
}

function closeApplyModal() {
    const modal = document.getElementById("applyModal");
    if (modal) modal.style.display = "none";
}

function jobCardHTML(job, appliedSet = new Set()) {
    const applied = appliedSet.has(job.id);
    const badge = job.type === "remote" ? "remote" : (job.type === "internship" ? "internship" : "");
    return `
        <div class="job-card">
            <div class="card-top">
                <span class="company-badge">${job.company}</span>
                <span class="job-type ${badge}">${job.typeLabel}</span>
            </div>
            <h3 class="job-title"><a href="job-detail.html?id=${job.id}">${job.title}</a></h3>
            <p class="job-meta">📍 ${job.location} • ${job.level}</p>
            <p class="job-desc">${job.shortDesc}</p>
            <div class="card-footer">
                <span class="salary">${job.salary}</span>
                <div class="card-actions">
                    <a href="job-detail.html?id=${job.id}" class="btn-outline">Details</a>
                    <button class="btn-apply" ${applied ? "disabled" : `onclick="openApplyModal('${job.id}')"`}>
                        ${applied ? "Applied ✓" : "Apply"}
                    </button>
                </div>
            </div>
        </div>
    `;
}

function initHome() {
    const jobs = getAllJobs();
    const grid = document.getElementById("homeJobsGrid");
    if (grid) grid.innerHTML = jobs.slice(0, 3).map(j => jobCardHTML(j)).join("");

    document.querySelectorAll("[data-cat-count]").forEach(el => {
        const cat = el.getAttribute("data-cat-count");
        const count = jobs.filter(j => j.category === cat).length;
        el.textContent = `${count} Job${count === 1 ? "" : "s"}`;
    });

    const countBox = document.getElementById("aboutJobCount");
    if (countBox) countBox.textContent = `${jobs.length}+`;

    const btn = document.getElementById("homeSearchBtn");
    if (btn) {
        btn.onclick = () => {
            const q = document.getElementById("homeSearchTitle")?.value.trim() || "";
            const city = document.getElementById("homeSearchLocation")?.value.trim() || "";
            const params = new URLSearchParams();
            if (q) params.set("q", q);
            if (city) params.set("city", city);
            window.location.href = `jobs.html?${params.toString()}`;
        };
    }
}

async function renderFilteredJobs() {
    const grid = document.getElementById("allJobsGrid");
    if (!grid) return;

    const kwInput = document.getElementById("filterKeyword");
    const catSelect = document.getElementById("filterCategory");
    const citySelect = document.getElementById("filterCity");
    const boxes = document.querySelectorAll(".type-checkbox");

    const types = Array.from(boxes).filter(b => b.checked).map(b => b.value).join(",");
    const jobs = await loadJobs({
        q: kwInput?.value.trim() || "",
        category: catSelect?.value || "",
        city: citySelect?.value || "",
        type: types
    });

    const user = getCurrentUser();
    let appliedSet = new Set();
    if (user) {
        const res = await fetch("/api/applications");
        if (res.ok) {
            const apps = await res.json();
            apps.filter(a => a.userEmail === user.email).forEach(a => appliedSet.add(a.jobId));
        }
    }

    const countEl = document.getElementById("resultsCount");
    if (countEl) countEl.textContent = `Showing ${jobs.length} available jobs`;
    grid.innerHTML = jobs.length ? jobs.map(j => jobCardHTML(j, appliedSet)).join("") : "<p>No matching jobs found.</p>";
}

async function initJobsPage() {
    const grid = document.getElementById("allJobsGrid");
    if (!grid) return;

    const params = new URLSearchParams(window.location.search);
    const kwInput = document.getElementById("filterKeyword");
    const catSelect = document.getElementById("filterCategory");
    const citySelect = document.getElementById("filterCity");
    const boxes = document.querySelectorAll(".type-checkbox");
    const resetBtn = document.getElementById("resetFiltersBtn");

    if (!grid.dataset.ready) {
        grid.dataset.ready = "1";
        if (kwInput && params.get("q")) kwInput.value = params.get("q");
        if (catSelect && params.get("category")) catSelect.value = params.get("category");
        if (citySelect && params.get("city")) citySelect.value = params.get("city").toLowerCase();

        kwInput?.addEventListener("input", renderFilteredJobs);
        catSelect?.addEventListener("change", renderFilteredJobs);
        citySelect?.addEventListener("change", renderFilteredJobs);
        boxes.forEach(b => b.addEventListener("change", renderFilteredJobs));
        resetBtn?.addEventListener("click", () => {
            if (kwInput) kwInput.value = "";
            if (catSelect) catSelect.value = "";
            if (citySelect) citySelect.value = "";
            boxes.forEach(b => b.checked = false);
            renderFilteredJobs();
        });
    }

    await renderFilteredJobs();
}

async function initJobDetail() {
    const box = document.getElementById("jobDetailContainer");
    if (!box) return;

    const id = new URLSearchParams(window.location.search).get("id");
    const job = getAllJobs().find(j => j.id === id);
    if (!job) {
        box.innerHTML = `<p>Job not found. <a href="jobs.html">Back to Jobs</a></p>`;
        return;
    }

    const reqs = (job.requirements || []).map(r => `<li>${r}</li>`).join("");
    box.innerHTML = `
        <div class="detail-header">
            <div>
                <span class="company-badge">${job.company}</span>
                <h1 style="font-size: 1.9rem; margin-top: 10px;">${job.title}</h1>
                <p class="job-meta">📍 ${job.location} • ${job.level} • ${job.typeLabel}</p>
                <p class="salary" style="color: var(--primary-color);">${job.salary}</p>
            </div>
            <button class="btn-apply" style="padding: 11px 24px;" onclick="openApplyModal('${job.id}')">Apply Now</button>
        </div>
        <div class="detail-section"><h3>Overview</h3><p>${job.fullDesc || job.shortDesc}</p></div>
        <div class="detail-section"><h3>Requirements</h3><ul class="detail-list">${reqs}</ul></div>
    `;
}

async function initDashboard() {
    const box = document.getElementById("dashboardContent");
    if (!box) return;

    const user = getCurrentUser();
    if (!user) {
        box.innerHTML = `<div class="dash-card" style="text-align:center;"><h3>Please Login First</h3><a href="login.html" class="btn-apply">Login</a></div>`;
        return;
    }

    document.getElementById("dashHeading").textContent = `Welcome, ${user.name}`;
    document.getElementById("dashSubheading").textContent = `Role: ${user.role} (${user.email})`;

    const appsRes = await fetch("/api/applications");
    const apps = appsRes.ok ? await appsRes.json() : [];

    if (user.role === "Employer") {
        const myJobs = getAllJobs().filter(j => j.employerEmail === user.email);
        const myIds = myJobs.map(j => j.id);
        const received = apps.filter(a => myIds.includes(a.jobId));

        box.innerHTML = `
            <div class="dash-card">
                <h3>Post a New Job</h3>
                <form id="postJobForm">
                    <div class="form-group"><label>Job Title</label><input type="text" id="postTitle" required></div>
                    <div class="form-group"><label>Company</label><input type="text" id="postCompany" value="${user.name}" required></div>
                    <div class="form-group"><label>Category</label>
                        <select id="postCategory">
                            <option>Web Development</option>
                            <option>Cybersecurity</option>
                            <option>Cloud & DevOps</option>
                            <option>UI/UX Design</option>
                        </select>
                    </div>
                    <div class="form-group"><label>City</label><input type="text" id="postLocation" required></div>
                    <div class="form-group"><label>Type</label>
                        <select id="postType">
                            <option value="full-time">Full-Time</option>
                            <option value="remote">Remote</option>
                            <option value="internship">Internship</option>
                        </select>
                    </div>
                    <div class="form-group"><label>Salary</label><input type="text" id="postSalary" required></div>
                    <div class="form-group"><label>Description</label><textarea id="postDesc" rows="2" required></textarea></div>
                    <div class="form-group"><label>Requirements (comma separated)</label><input type="text" id="postReqs" required></div>
                    <button type="submit" class="btn-apply">Publish Job</button>
                </form>
            </div>
            <div class="dash-card">
                <h3>Received Applications (${received.length})</h3>
                <p>${received.map(a => `${a.userName} (${a.userEmail}) — ${a.jobTitle}`).join("<br>") || "No applications yet."}</p>
            </div>
        `;

        document.getElementById("postJobForm").onsubmit = async (e) => {
            e.preventDefault();
            const res = await fetch("/api/jobs", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    title: document.getElementById("postTitle").value,
                    company: document.getElementById("postCompany").value,
                    employerEmail: user.email,
                    category: document.getElementById("postCategory").value,
                    location: document.getElementById("postLocation").value,
                    type: document.getElementById("postType").value,
                    salary: document.getElementById("postSalary").value,
                    shortDesc: document.getElementById("postDesc").value,
                    requirements: document.getElementById("postReqs").value
                })
            });
            const data = await res.json();
            if (!res.ok) return alert(data.error || "Job save nahi ho saki.");
            alert("Job saved to job.csv!");
            await loadJobs();
            initDashboard();
        };
    } else {
        const myApps = apps.filter(a => a.userEmail === user.email);
        box.innerHTML = `
            <div class="dash-card">
                <h3>My Applications (${myApps.length})</h3>
                <table class="dash-table">
                    <thead><tr><th>Role</th><th>Company</th><th>Resume</th><th>Date</th><th>Status</th></tr></thead>
                    <tbody>${myApps.map(a => `<tr><td>${a.jobTitle}</td><td>${a.company}</td><td>${a.resumeName}</td><td>${a.date}</td><td>${a.status}</td></tr>`).join("") || "<tr><td colspan='5'>No applications yet.</td></tr>"}</tbody>
                </table>
            </div>
        `;
    }
}

function switchAuthTab(tab) {
    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");
    const forgotForm = document.getElementById("forgotForm");

    if (loginForm) loginForm.style.display = tab === "login" ? "block" : "none";
    if (registerForm) registerForm.style.display = tab === "register" ? "block" : "none";
    if (forgotForm) forgotForm.style.display = tab === "forgot" ? "block" : "none";

    document.getElementById("loginTabBtn")?.classList.toggle("active", tab === "login");
    document.getElementById("registerTabBtn")?.classList.toggle("active", tab === "register");
}

document.getElementById("registerForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: document.getElementById("regName").value,
            email: document.getElementById("regEmail").value,
            password: document.getElementById("regPassword").value,
            role: document.querySelector("input[name='role']:checked")?.value || "Job Seeker"
        })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error);
    setCurrentUser(data);
    window.location.href = "dashboard.html";
});

document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: document.getElementById("loginEmail").value,
            password: document.getElementById("loginPassword").value
        })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error);
    setCurrentUser(data);
    window.location.href = "dashboard.html";
});

document.getElementById("quickApplyForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const file = document.getElementById("applyResumeFile")?.files[0];
    const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            jobId: selectedJob.id,
            jobTitle: selectedJob.title,
            company: selectedJob.company,
            userName: document.getElementById("applyName").value,
            userEmail: document.getElementById("applyEmail").value,
            resumeName: file ? file.name : "No file uploaded",
            portfolio: document.getElementById("applyPortfolio").value
        })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || "Application save nahi ho saki.");
    alert("Application saved!");
    closeApplyModal();
});

document.getElementById("contactForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const inputs = e.target.querySelectorAll("input, textarea");
    const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: inputs[0].value,
            email: inputs[1].value,
            subject: inputs[2].value,
            message: inputs[3].value
        })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || "Message save nahi ho saka.");
    alert("Message saved!");
    e.target.reset();
});

document.addEventListener("DOMContentLoaded", async () => {
    await loadJobs();
    initNavbar();
    initHome();
    await initJobsPage();
    await initJobDetail();
    await initDashboard();
});