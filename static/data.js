let ALL_JOBS = [];

async function loadJobs(filters = {}) {
    const query = new URLSearchParams(filters).toString();
    const url = query ? `/api/jobs?${query}` : "/api/jobs";
    const res = await fetch(url);
    const data = await res.json();
    if (!query) ALL_JOBS = data;
    return data;
}

function getAllJobs() {
    return ALL_JOBS;
}