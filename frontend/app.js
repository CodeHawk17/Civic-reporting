const API_BASE = "https://civic-reporting-i9vf.onrender.com/api";
const CATEGORIES = ["Pothole", "Streetlight", "Garbage", "Water Leakage", "Drainage", "Other"];

let map, tileLayer, markersLayer, targetMarker = null;
let isDarkMap = false;
let allIssues = [];
let selectedIssueId = null;
let activeStatus = "";
let activeCategory = "";
let statusChartInstance = null;
let categoryChartInstance = null;

const OSM_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

function showToast(msg, type = "info") {
  const box = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

function escapeHtml(text) {
  const d = document.createElement("div");
  d.textContent = text ?? "";
  return d.innerHTML;
}

function statusSlug(status) {
  if (status === "Resolved") return "resolved";
  if (status === "In Progress") return "progress";
  return "open";
}

function initMap() {
  map = L.map("map", { zoomControl: false }).setView([19.2183, 72.9781], 13);
  applyMapTheme();
  markersLayer = L.layerGroup().addTo(map);

  map.on("click", (e) => {
    const lat = Number(e.latlng.lat.toFixed(6));
    const lng = Number(e.latlng.lng.toFixed(6));
    placeTargetPin(lat, lng);
    openReportDrawer(lat, lng);
  });
}

function applyMapTheme() {
  if (!tileLayer) {
    tileLayer = L.tileLayer(OSM_TILE_URL, {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);
  }
  document.getElementById("map").classList.toggle("dark-tiles", isDarkMap);
}

function placeTargetPin(lat, lng) {
  const icon = L.divIcon({ className: "", html: '<div class="target-pin"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
  if (targetMarker) targetMarker.setLatLng([lat, lng]);
  else targetMarker = L.marker([lat, lng], { icon, interactive: false }).addTo(map);
}

async function checkHealth() {
  const dot = document.getElementById("apiDot");
  try {
    const res = await fetch(`${API_BASE}/health`);
    if (!res.ok) throw new Error();
    dot.className = "api-dot online";
    dot.title = "API Online";
  } catch {
    dot.className = "api-dot offline";
    dot.title = "API Offline";
  }
}

async function fetchIssues() {
  const params = new URLSearchParams();
  if (activeStatus) params.append("status", activeStatus);
  if (activeCategory) params.append("category", activeCategory);
  const q = params.toString() ? `?${params.toString()}` : "";

  const res = await fetch(`${API_BASE}/issues${q}`);
  if (!res.ok) throw new Error("Failed to fetch issues");
  allIssues = await res.json();
  renderFiltered();
}

function renderFiltered() {
  const q = document.getElementById("searchInput").value.trim().toLowerCase();
  const sort = document.getElementById("sortBy").value;

  let list = allIssues.filter((i) => {
    if (!q) return true;
    return (
      i.title.toLowerCase().includes(q) ||
      i.description.toLowerCase().includes(q) ||
      (i.address || "").toLowerCase().includes(q) ||
      (i.reporter_name || "").toLowerCase().includes(q)
    );
  });

  if (sort === "upvotes") list.sort((a, b) => b.upvotes - a.upvotes);
  else if (sort === "oldest") list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  else list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  document.getElementById("visibleCount").textContent = `${list.length} reports in view`;
  renderFeed(list);
  renderMarkers(list);
}

function renderFeed(issues) {
  const container = document.getElementById("issuesList");
  if (!issues.length) {
    container.innerHTML = `<div style="text-align:center;padding:36px 12px;color:var(--muted);font-size:0.84rem;">No incidents match this view.<br/>Click the map or + to log one.</div>`;
    return;
  }

  container.innerHTML = issues
    .map((issue) => {
      const slug = statusSlug(issue.status);
      const isSelected = issue.id === selectedIssueId ? "selected" : "";
      return `
        <article class="issue-card ${isSelected}" onclick="selectIssue('${issue.id}')">
          <div class="card-top">
            <span class="cat-pill">${escapeHtml(issue.category)}</span>
            <span class="status-dot-badge ${slug}">${escapeHtml(issue.status)}</span>
          </div>
          <div class="card-title">${escapeHtml(issue.title)}</div>
          <div class="card-loc">${escapeHtml(issue.address || `${issue.latitude.toFixed(4)}, ${issue.longitude.toFixed(4)}`)}</div>
          <div class="card-bottom">
            <span>${escapeHtml(issue.reporter_name)}</span>
            <button type="button" class="upvote-chip" onclick="event.stopPropagation(); upvoteIssue('${issue.id}')">
              &#9650; ${issue.upvotes}
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderMarkers(issues) {
  markersLayer.clearLayers();
  issues.forEach((issue) => {
    const icon = L.divIcon({
      className: "",
      html: `<div class="radar-pin ${statusSlug(issue.status)}"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    const m = L.marker([issue.latitude, issue.longitude], { icon }).addTo(markersLayer);
    m.on("click", () => selectIssue(issue.id));
  });
}

function selectIssue(id) {
  const issue = allIssues.find((i) => i.id === id);
  if (!issue) return;
  selectedIssueId = id;
  map.flyTo([issue.latitude, issue.longitude], 15, { duration: 0.65 });
  renderFiltered();
  openInspectorDrawer(issue);
}

function openDrawer(title, html) {
  document.getElementById("drawerTitle").textContent = title;
  document.getElementById("drawerBody").innerHTML = html;
  document.getElementById("rightDrawer").classList.add("open");
}

function closeDrawer() {
  document.getElementById("rightDrawer").classList.remove("open");
  selectedIssueId = null;
  renderFiltered();
}

function openInspectorDrawer(issue) {
  const slug = statusSlug(issue.status);
  const created = new Date(issue.created_at).toLocaleString();

  openDrawer(
    "Incident Inspector",
    `
      <div class="inspector-section">
        <div class="card-top" style="margin-bottom:10px;">
          <span class="cat-pill">${escapeHtml(issue.category)}</span>
          <span class="status-dot-badge ${slug}">${escapeHtml(issue.status)}</span>
        </div>
        <h3 style="font-size:1.1rem;margin-bottom:8px;">${escapeHtml(issue.title)}</h3>
        <p class="inspector-desc">${escapeHtml(issue.description)}</p>
        <div class="meta-kv">
          <div><span>REPORTER</span><strong>${escapeHtml(issue.reporter_name)}</strong></div>
          <div><span>REPORTED</span><strong>${created}</strong></div>
          <div><span>ADDRESS</span><strong>${escapeHtml(issue.address || "Pinned on map")}</strong></div>
          <div><span>COORDINATES</span><strong>${issue.latitude.toFixed(5)}, ${issue.longitude.toFixed(5)}</strong></div>
        </div>
      </div>

      <div class="inspector-section">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:0.82rem;color:var(--muted);">Community Priority</span>
          <button type="button" class="upvote-chip" style="padding:6px 12px;font-size:0.82rem;" onclick="upvoteIssue('${issue.id}')">
            &#9650; Upvote (${issue.upvotes})
          </button>
        </div>
      </div>

      <div class="inspector-section">
        <div class="field">
          <label>Update Status</label>
          <div class="status-stepper" id="statusStepper">
            <button type="button" class="step-btn ${issue.status === "Open" ? "active" : ""}" data-val="Open">Open</button>
            <button type="button" class="step-btn ${issue.status === "In Progress" ? "active" : ""}" data-val="In Progress">In Progress</button>
            <button type="button" class="step-btn ${issue.status === "Resolved" ? "active" : ""}" data-val="Resolved">Resolved</button>
          </div>
        </div>
        <div class="field">
          <label for="inspectorNote">Resolution Note</label>
          <textarea id="inspectorNote" rows="3" placeholder="Add dispatch or resolution details...">${escapeHtml(issue.resolution_note)}</textarea>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn-primary" onclick="saveInspectorUpdate('${issue.id}')">Save Update</button>
          <button type="button" class="btn-danger" onclick="deleteIssue('${issue.id}')">Delete</button>
        </div>
      </div>
    `
  );

  document.querySelectorAll("#statusStepper .step-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#statusStepper .step-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });
}

function openReportDrawer(lat = 19.2183, lng = 72.9781) {
  let selectedCat = "Pothole";
  const catButtons = CATEGORIES.map(
    (c, idx) => `<button type="button" class="cat-option ${idx === 0 ? "active" : ""}" data-cat="${c}">${c}</button>`
  ).join("");

  openDrawer(
    "Report Civic Issue",
    `
      <form id="reportForm">
        <div class="field">
          <label for="rTitle">Title</label>
          <input type="text" id="rTitle" required minlength="3" maxlength="120" placeholder="e.g., Deep pothole near flyover" />
        </div>

        <div class="field">
          <label>Category</label>
          <div class="cat-grid" id="catPicker">${catButtons}</div>
        </div>

        <div class="field">
          <label for="rDesc">Description</label>
          <textarea id="rDesc" rows="3" required minlength="5" maxlength="1000" placeholder="Describe the issue clearly..."></textarea>
        </div>

        <div class="row-2">
          <div class="field">
            <label for="rLat">Latitude</label>
            <input type="number" step="any" id="rLat" value="${lat}" required />
          </div>
          <div class="field">
            <label for="rLng">Longitude</label>
            <input type="number" step="any" id="rLng" value="${lng}" required />
          </div>
        </div>

        <div class="field">
          <label for="rAddress">Address / Landmark</label>
          <input type="text" id="rAddress" maxlength="250" placeholder="Near Station Road" />
        </div>

        <div class="field">
          <label for="rReporter">Reporter Name (optional)</label>
          <input type="text" id="rReporter" maxlength="80" placeholder="Anonymous" />
        </div>

        <button type="submit" class="btn-primary">Submit Report</button>
      </form>
    `
  );

  document.querySelectorAll("#catPicker .cat-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#catPicker .cat-option").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedCat = btn.dataset.cat;
    });
  });

  document.getElementById("reportForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      title: document.getElementById("rTitle").value.trim(),
      category: selectedCat,
      description: document.getElementById("rDesc").value.trim(),
      latitude: parseFloat(document.getElementById("rLat").value),
      longitude: parseFloat(document.getElementById("rLng").value),
      address: document.getElementById("rAddress").value.trim(),
      reporter_name: document.getElementById("rReporter").value.trim() || "Anonymous",
    };

    try {
      const res = await fetch(`${API_BASE}/issues`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to submit report");
      if (targetMarker) {
        map.removeLayer(targetMarker);
        targetMarker = null;
      }
      closeDrawer();
      showToast("Incident reported!", "success");
      await refreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

async function upvoteIssue(id) {
  try {
    const res = await fetch(`${API_BASE}/issues/${id}/upvote`, { method: "POST" });
    if (!res.ok) throw new Error("Upvote failed");
    const updated = await res.json();
    showToast("Upvoted!", "success");
    await refreshAll();
    if (selectedIssueId === id) openInspectorDrawer(updated);
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function saveInspectorUpdate(id) {
  const activeStep = document.querySelector("#statusStepper .step-btn.active");
  const status = activeStep ? activeStep.dataset.val : "Open";
  const resolution_note = document.getElementById("inspectorNote").value.trim();

  try {
    const res = await fetch(`${API_BASE}/issues/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, resolution_note }),
    });
    if (!res.ok) throw new Error("Update failed");
    const updated = await res.json();
    showToast(`Marked as ${status}`, "success");
    await refreshAll();
    openInspectorDrawer(updated);
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function deleteIssue(id) {
  if (!confirm("Delete this incident permanently?")) return;
  try {
    const res = await fetch(`${API_BASE}/issues/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Delete failed");
    closeDrawer();
    showToast("Incident deleted", "info");
    await refreshAll();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function fetchAnalytics() {
  const res = await fetch(`${API_BASE}/analytics`);
  if (!res.ok) return;
  const data = await res.json();

  const total = data.total || 0;
  const open = data.by_status["Open"] ?? 0;
  const prog = data.by_status["In Progress"] ?? 0;
  const solved = data.by_status["Resolved"] ?? 0;
  const rate = total ? Math.round((solved / total) * 100) : 0;

  document.getElementById("hudTotal").textContent = total;
  document.getElementById("hudOpen").textContent = open;
  document.getElementById("hudProgress").textContent = prog;
  document.getElementById("hudResolved").textContent = solved;

  document.getElementById("anTotal").textContent = total;
  document.getElementById("anOpen").textContent = open;
  document.getElementById("anProgress").textContent = prog;
  document.getElementById("anRate").textContent = `${rate}%`;

  renderCharts(data);
}

function renderCharts(data) {
  const sCtx = document.getElementById("statusChart").getContext("2d");
  const cCtx = document.getElementById("categoryChart").getContext("2d");

  if (statusChartInstance) statusChartInstance.destroy();
  if (categoryChartInstance) categoryChartInstance.destroy();

  statusChartInstance = new Chart(sCtx, {
    type: "doughnut",
    data: {
      labels: Object.keys(data.by_status),
      datasets: [{ data: Object.values(data.by_status), backgroundColor: ["#f43f5e", "#f59e0b", "#10b981"], borderColor: "#181f2e", borderWidth: 3 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "68%",
      plugins: { legend: { position: "bottom", labels: { color: "#cbd5e1" } } },
    },
  });

  categoryChartInstance = new Chart(cCtx, {
    type: "bar",
    data: {
      labels: Object.keys(data.by_category),
      datasets: [{ data: Object.values(data.by_category), backgroundColor: "#38bdf8", borderRadius: 6, maxBarThickness: 36 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: "#8a96ab" }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { precision: 0, color: "#8a96ab" }, grid: { color: "rgba(255,255,255,0.06)" } },
      },
      plugins: { legend: { display: false } },
    },
  });
}

async function refreshAll() {
  await checkHealth();
  try {
    await Promise.all([fetchIssues(), fetchAnalytics()]);
  } catch {
    showToast("Cannot reach backend on localhost:8000", "error");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initMap();

  document.getElementById("navFeed").addEventListener("click", (e) => {
    document.body.classList.toggle("feed-collapsed");
    e.currentTarget.classList.toggle("active");
  });

  document.getElementById("navReport").addEventListener("click", () => {
    const center = map.getCenter();
    openReportDrawer(Number(center.lat.toFixed(6)), Number(center.lng.toFixed(6)));
  });

  document.getElementById("navAnalytics").addEventListener("click", () => {
    document.getElementById("analyticsModal").classList.add("open");
    fetchAnalytics();
  });

  document.getElementById("closeAnalyticsBtn").addEventListener("click", () => {
    document.getElementById("analyticsModal").classList.remove("open");
  });

  document.getElementById("closeDrawerBtn").addEventListener("click", closeDrawer);

  document.getElementById("statusTabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".tab");
    if (!btn) return;
    document.querySelectorAll("#statusTabs .tab").forEach((t) => t.classList.remove("active"));
    btn.classList.add("active");
    activeStatus = btn.dataset.status;
    fetchIssues();
  });

  document.getElementById("categoryChips").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    document.querySelectorAll("#categoryChips .chip").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    activeCategory = btn.dataset.cat;
    fetchIssues();
  });

  document.getElementById("searchInput").addEventListener("input", renderFiltered);
  document.getElementById("sortBy").addEventListener("change", renderFiltered);
  document.getElementById("refreshBtn").addEventListener("click", () => {
    refreshAll();
    showToast("Synced", "info");
  });

  document.getElementById("toggleMapTheme").addEventListener("click", () => {
    isDarkMap = !isDarkMap;
    applyMapTheme();
  });

  document.getElementById("fitBoundsBtn").addEventListener("click", () => {
    if (!allIssues.length) return;
    map.fitBounds(L.latLngBounds(allIssues.map((i) => [i.latitude, i.longitude])), { padding: [80, 80], maxZoom: 15 });
  });

  document.getElementById("locateMeBtn").addEventListener("click", () => {
    if (!navigator.geolocation) return showToast("Geolocation unavailable", "error");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        placeTargetPin(lat, lng);
        map.flyTo([lat, lng], 15, { duration: 0.7 });
        showToast("Centered on your location", "success");
      },
      () => showToast("Location permission denied", "error")
    );
  });

  refreshAll();
});