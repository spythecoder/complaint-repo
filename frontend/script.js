const API_ENDPOINTS = [];
// Use the same origin for API calls in production
API_ENDPOINTS.push(`${window.location.origin}/api`);
// Fallback to localhost for local development
if (!window.location.hostname.includes("localhost") && !window.location.hostname.includes("127.0.0.1")) {
  // We're not on localhost, just use origin
} else {
  API_ENDPOINTS.push("http://localhost:3000/api");
}

const LOCAL_KEY = "bec_complaints_local";
const LOCAL_ADMIN_PASSWORD = "admin123";

window.loginAdmin = loginAdmin;
window.trackComplaint = trackComplaint;
window.sendReply = sendReply;
window.deleteComplaint = deleteComplaint;
window.closeNotificationModal = closeNotificationModal;

const mainContainer = document.querySelector(".main-container");

function setLayoutMode(mode) {
  if (!mainContainer) return;
  mainContainer.classList.remove("student-active", "admin-active");
  mainContainer.classList.add(mode === "admin" ? "admin-active" : "student-active");
}

setLayoutMode("student");

function getLocalComplaints() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function setLocalComplaints(list) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function apiJson(path, options) {
  let lastError = null;

  for (const base of API_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(`${base}${path}`, options, 8000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.message || "Request failed");
        err.status = res.status;
        throw err;
      }
      return data;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error("All API endpoints failed");
}

function getStatusBadge(status) {
  const s = (status || "Pending").toLowerCase();
  if (s === "resolved") return `<span class="badge badge-resolved">Resolved</span>`;
  if (s === "in progress") return `<span class="badge badge-progress">In Progress</span>`;
  return `<span class="badge badge-pending">Pending</span>`;
}

function getUrgencyBadge(urgency) {
  const u = (urgency || "Medium").toLowerCase();
  if (u === "low") return `<span class="badge-urgency urgency-low">Low</span>`;
  if (u === "high") return `<span class="badge-urgency urgency-high">High</span>`;
  if (u === "critical") return `<span class="badge-urgency urgency-critical">🚨 Critical</span>`;
  return `<span class="badge-urgency urgency-medium">Medium</span>`;
}

function getEvidenceHtml(evidence) {
  if (!evidence || !evidence.data) return "";
  const isImage = evidence.type && evidence.type.startsWith("image/");
  if (isImage) {
    return `
      <div style="margin-top: 14px; margin-bottom: 14px;">
        <strong style="font-size: 13px; color: var(--text-muted); display: block; margin-bottom: 6px;">📁 Attached Evidence:</strong>
        <a href="${evidence.data}" target="_blank" title="Click to view full image">
          <img src="${evidence.data}" style="max-width: 240px; max-height: 160px; border-radius: 8px; border: 1px solid var(--border); box-shadow: 0 4px 10px rgba(0,0,0,0.05); cursor: zoom-in;" />
        </a>
      </div>
    `;
  } else {
    return `
      <div style="margin-top: 14px; margin-bottom: 14px;">
        <strong style="font-size: 13px; color: var(--text-muted); display: block; margin-bottom: 6px;">📁 Attached Evidence (PDF):</strong>
        <a href="${evidence.data}" target="_blank" style="display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px; background: #f1f5f9; border: 1px solid var(--border); border-radius: 8px; font-size: 13px; font-weight: 600; color: #0369a1; text-decoration: none; transition: var(--transition);">
          📄 View attached document (${evidence.name})
        </a>
      </div>
    `;
  }
}

function renderComplaints(complaints) {
  // Update stats counters
  const total = complaints.length;
  const pending = complaints.filter(c => (c.status || "Pending") === "Pending").length;
  const progress = complaints.filter(c => c.status === "In Progress").length;
  const resolved = complaints.filter(c => c.status === "Resolved").length;

  const totalEl = document.getElementById("statTotal");
  const pendingEl = document.getElementById("statPending");
  const progressEl = document.getElementById("statProgress");
  const resolvedEl = document.getElementById("statResolved");

  if (totalEl) totalEl.innerText = total;
  if (pendingEl) pendingEl.innerText = pending;
  if (progressEl) progressEl.innerText = progress;
  if (resolvedEl) resolvedEl.innerText = resolved;

  const complaintsList = document.getElementById("complaintsList");
  if (!complaintsList) return;
  complaintsList.innerHTML = "";

  [...complaints].reverse().forEach((c) => {
    const badgeHtml = getStatusBadge(c.status);
    const urgencyBadgeHtml = getUrgencyBadge(c.urgency);
    const evidenceHtml = getEvidenceHtml(c.evidence);
    const displayName = c.isAnonymous ? "🤫 Confidential (Anonymous Student)" : c.name;

    complaintsList.innerHTML += `
      <div class="complaint-card" style="border-left-color: ${
        c.status === "Resolved" ? "#10b981" : c.status === "In Progress" ? "#2563eb" : "#f59e0b"
      }">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; flex-wrap: wrap; gap: 8px;">
          <h3 style="margin: 0; font-size: 18px;">${c.title}</h3>
          <div style="display: flex; gap: 8px; align-items: center;">
            ${urgencyBadgeHtml}
            ${badgeHtml}
          </div>
        </div>
        <p><strong>Student Name:</strong> ${displayName} &nbsp;|&nbsp; <strong>USN:</strong> ${(c.usn || "").toUpperCase()}</p>
        <p><strong>Department:</strong> ${c.department || "N/A"} &nbsp;|&nbsp; <strong>Category:</strong> ${c.category || "N/A"}</p>
        <p style="background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0; margin: 12px 0; color: var(--text-main);">
          ${c.description}
        </p>
        ${evidenceHtml}
        <p style="margin-top: 12px;"><strong>Admin Reply:</strong> <span style="color: ${c.adminReply && c.adminReply !== "No reply yet" ? "var(--text-main)" : "var(--text-muted)"}; font-weight: 500;">${c.adminReply || "No reply yet"}</span></p>

        <div style="margin-top: 16px; padding-top: 16px; border-top: 1px dashed var(--border);">
          <label style="font-size: 13px; font-weight: 700; color: var(--text-muted);">Admin Response & Actions</label>
          <textarea id="reply-${c.id}" placeholder="Write response here..." style="min-height: 80px; margin-top: 6px;">${c.adminReply && c.adminReply !== "No reply yet" ? c.adminReply : ""}</textarea>
          
          <div style="display: flex; gap: 12px; margin-top: 12px; align-items: center; flex-wrap: wrap;">
            <select id="status-${c.id}" style="margin: 0; padding: 10px 14px; width: 160px; font-size: 14px;">
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolved">Resolved</option>
            </select>
            <button onclick="sendReply(${c.id})" style="margin: 0; width: auto;">Save Response</button>
            <button onclick="deleteComplaint(${c.id})" style="margin: 0; width: auto; background: #fee2e2; color: #ef4444; box-shadow: none;">Delete</button>
          </div>
        </div>
      </div>
    `;
    const statusEl = document.getElementById(`status-${c.id}`);
    if (statusEl) statusEl.value = c.status || "Pending";
  });
}

// ==========================================================================
// NEW FEATURE: Evidence Upload Handler
// ==========================================================================
let attachedEvidence = null;
const dropZone = document.getElementById("dropZone");
const evidenceInput = document.getElementById("evidenceFile");
const uploadPreview = document.getElementById("uploadPreview");
const previewName = document.getElementById("previewName");
const removeUploadBtn = document.getElementById("removeUploadBtn");

if (dropZone && evidenceInput) {
  // Click to browse
  dropZone.addEventListener("click", () => evidenceInput.click());

  // Input change
  evidenceInput.addEventListener("change", (e) => {
    if (e.target.files.length) handleFile(e.target.files[0]);
  });

  // Drag-and-drop states
  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });

  ["dragleave", "dragend"].forEach((type) => {
    dropZone.addEventListener(type, () => {
      dropZone.classList.remove("dragover");
    });
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
    if (e.dataTransfer.files.length) {
      handleFile(e.dataTransfer.files[0]);
    }
  });
}

function handleFile(file) {
  if (file.size > 5 * 1024 * 1024) {
    alert("File is too large! Maximum size allowed is 5MB.");
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    attachedEvidence = {
      name: file.name,
      type: file.type,
      data: e.target.result
    };
    if (previewName) previewName.innerText = file.name;
    if (uploadPreview) uploadPreview.style.display = "flex";
    if (dropZone) dropZone.style.display = "none";
  };
  reader.readAsDataURL(file);
}

if (removeUploadBtn) {
  removeUploadBtn.addEventListener("click", () => {
    attachedEvidence = null;
    if (evidenceInput) evidenceInput.value = "";
    if (uploadPreview) uploadPreview.style.display = "none";
    if (dropZone) dropZone.style.display = "block";
  });
}

// ==========================================================================
// NEW FEATURE: Simulated Outbox Modal Controls
// ==========================================================================
function showNotificationModal(complaint) {
  document.getElementById("outboxEmailTo").innerText = complaint.email || "—";
  document.getElementById("outboxTicketId").innerText = complaint.id;
  document.getElementById("outboxTicketIdSms").innerText = complaint.id;
  document.getElementById("outboxTitle").innerText = complaint.title || "—";
  document.getElementById("outboxPriority").innerText = complaint.urgency || "Medium";
  document.getElementById("outboxSmsTo").innerText = complaint.phone || "—";
  document.getElementById("outboxStudentName").innerText = complaint.isAnonymous ? "Anonymous Student" : (complaint.name || "Student");
  document.getElementById("outboxUsn").innerText = (complaint.usn || "").toUpperCase();

  const modal = document.getElementById("notificationModal");
  if (modal) modal.style.display = "flex";
}

function closeNotificationModal() {
  const modal = document.getElementById("notificationModal");
  if (modal) modal.style.display = "none";
}

// Form Submission listener
const complaintForm = document.getElementById("complaintForm");

if (complaintForm) {
  complaintForm.addEventListener("focusin", () => setLayoutMode("student"));

  complaintForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = document.getElementById("email").value.trim();
    const phone = document.getElementById("phone").value.trim();
    const urgency = document.getElementById("urgency").value;
    const isAnonymous = document.getElementById("isAnonymous").checked;

    const complaint = {
      id: Date.now(),
      name: document.getElementById("name").value.trim(),
      usn: document.getElementById("usn").value.trim().toLowerCase(),
      email,
      phone,
      department: document.getElementById("department").value,
      category: document.getElementById("category").value,
      urgency,
      title: document.getElementById("title").value.trim(),
      description: document.getElementById("description").value.trim(),
      status: "Pending",
      adminReply: "No reply yet",
      isAnonymous,
      evidence: attachedEvidence
    };

    const messageEl = document.getElementById("message");

    try {
      const data = await apiJson(`/submit-complaint`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(complaint)
      });
      messageEl.innerText = data.message || "Complaint submitted";
      
      // Trigger outbox simulation modal
      showNotificationModal(complaint);
      
      // Reset form and attachments
      complaintForm.reset();
      attachedEvidence = null;
      if (uploadPreview) uploadPreview.style.display = "none";
      if (dropZone) dropZone.style.display = "block";
      if (evidenceInput) evidenceInput.value = "";
    } catch (_) {
      const local = getLocalComplaints();
      local.push(complaint);
      setLocalComplaints(local);
      messageEl.innerText = "Saved offline (local browser storage).";
      
      // Trigger outbox simulation modal in offline mode
      showNotificationModal(complaint);
      
      // Reset form and attachments
      complaintForm.reset();
      attachedEvidence = null;
      if (uploadPreview) uploadPreview.style.display = "none";
      if (dropZone) dropZone.style.display = "block";
      if (evidenceInput) evidenceInput.value = "";
    }
  });
}

async function loginAdmin() {
  setLayoutMode("admin");

  const passwordInput = document.getElementById("adminPassword");
  const loginMessage = document.getElementById("loginMessage");
  const password = passwordInput.value;

  try {
    const data = await apiJson(`/admin-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password })
    });

    if (!data.success) {
      loginMessage.innerText = data.message || "Wrong password";
      return;
    }
  } catch (err) {
    if (err && err.status === 401) {
      loginMessage.innerText = err.message || "Wrong password";
      passwordInput.value = "";
      return;
    }
    if (password !== LOCAL_ADMIN_PASSWORD) {
      loginMessage.innerText = "Wrong password (server unreachable)";
      passwordInput.value = "";
      return;
    }
    loginMessage.innerText = "Offline admin mode";
  }

  passwordInput.value = "";
  document.getElementById("loginSection").style.display = "none";
  document.getElementById("adminDashboard").style.display = "block";
  loadComplaints();
}

async function loadComplaints() {
  setLayoutMode("admin");
  try {
    const complaints = await apiJson(`/complaints`);
    renderComplaints(complaints);
  } catch (_) {
    renderComplaints(getLocalComplaints());
  }
}

async function sendReply(id) {
  setLayoutMode("admin");

  const adminReply = document.getElementById(`reply-${id}`).value;
  const status = document.getElementById(`status-${id}`).value;

  try {
    const data = await apiJson(`/reply/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminReply, status })
    });
    alert(data.message || "Updated");
    loadComplaints();
  } catch (_) {
    const list = getLocalComplaints();
    const idx = list.findIndex((c) => Number(c.id) === Number(id));
    if (idx !== -1) {
      list[idx].adminReply = adminReply;
      list[idx].status = status;
      setLocalComplaints(list);
      alert("Updated in offline mode");
      loadComplaints();
    }
  }
}

async function deleteComplaint(id) {
  setLayoutMode("admin");

  try {
    const data = await apiJson(`/complaints/${id}`, { method: "DELETE" });
    alert(data.message || "Deleted");
    loadComplaints();
  } catch (_) {
    const list = getLocalComplaints().filter((c) => Number(c.id) !== Number(id));
    setLocalComplaints(list);
    alert("Deleted in offline mode");
    loadComplaints();
  }
}

async function trackComplaint() {
  setLayoutMode("student");

  const usnInput = document.getElementById("trackUsn");
  const usn = usnInput.value.trim().toLowerCase();
  const result = document.getElementById("trackResult");
  result.innerHTML = "";

  let complaints = [];
  try {
    complaints = await apiJson(`/track/${encodeURIComponent(usn)}`);
  } catch (_) {
    complaints = getLocalComplaints().filter((c) => (c.usn || "").toLowerCase() === usn);
  }

  usnInput.value = "";

  if (!complaints.length) {
    result.innerHTML = `
      <div style="background: #fee2e2; color: #ef4444; padding: 16px; border-radius: var(--radius-md); font-weight: 600; text-align: center; border: 1px dashed rgba(239, 68, 68, 0.2); margin-top: 15px;">
        No complaints found for USN: "${usn.toUpperCase()}"
      </div>
    `;
    return;
  }

  complaints.forEach((c) => {
    const badgeHtml = getStatusBadge(c.status);
    const urgencyBadgeHtml = getUrgencyBadge(c.urgency);
    const evidenceHtml = getEvidenceHtml(c.evidence);
    
    result.innerHTML += `
      <div class="complaint-card" style="border-left-color: ${
        c.status === "Resolved" ? "#10b981" : c.status === "In Progress" ? "#2563eb" : "#f59e0b"
      }">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; flex-wrap: wrap; gap: 8px;">
          <h3 style="margin: 0; font-size: 18px;">${c.title}</h3>
          <div style="display: flex; gap: 8px; align-items: center;">
            ${urgencyBadgeHtml}
            ${badgeHtml}
          </div>
        </div>
        <p><strong>Department:</strong> ${c.department} &nbsp;|&nbsp; <strong>Category:</strong> ${c.category}</p>
        <p style="background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0; margin: 12px 0; color: var(--text-main);">
          ${c.description}
        </p>
        ${evidenceHtml}
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; padding: 12px; border-radius: 8px; margin-top: 12px;">
          <strong style="color: #166534;">Official Response:</strong>
          <p style="margin: 4px 0 0 0; color: #14532d; font-weight: 500;">${c.adminReply || "No response recorded yet. We are actively reviewing this."}</p>
        </div>
      </div>
    `;
  });
}

const adminPasswordInput = document.getElementById("adminPassword");
if (adminPasswordInput) adminPasswordInput.addEventListener("focus", () => setLayoutMode("admin"));

const studentPanel = document.querySelector(".student-panel");
if (studentPanel) studentPanel.addEventListener("click", () => setLayoutMode("student"));

const adminPanel = document.querySelector(".admin-panel");
if (adminPanel) adminPanel.addEventListener("click", () => setLayoutMode("admin"));
