/* ══════════════════════════════════════════
   dashboard.js — Dashboard Logic
   ══════════════════════════════════════════ */

let allComplaints = [];
let currentStatus = 'all';

// ── Init ─────────────────────────────────────
document.addEventListener('DOMContentLoaded', loadDashboard);

async function loadDashboard() {
  await Promise.all([fetchStats(), fetchComplaints()]);
}

// ── Fetch & Render ───────────────────────────
async function fetchStats() {
  try {
    const res = await fetch('/api/stats');
    const data = await res.json();
    animateNum('statTotal', data.total);
    animateNum('statReported', data.reported);
    animateNum('statAssigned', data.assigned);
    animateNum('statProgress', data.in_progress);
    animateNum('statResolved', data.resolved);
  } catch (e) { console.error('Stats error:', e); }
}

async function fetchComplaints() {
  try {
    const res = await fetch('/api/complaints');
    allComplaints = await res.json();
    renderAll();
  } catch (e) {
    console.error('Fetch error:', e);
    showToast('Failed to load complaints', 'error');
  }
}

function renderAll() {
  renderKanban();
}

// ── Kanban ───────────────────────────────────
const STATUSES = ['Reported', 'Assigned', 'In Progress', 'Resolved'];

function renderKanban() {
  const filtered = filterData();
  STATUSES.forEach(status => {
    const col = document.getElementById('kanban-' + status);
    const countEl = document.getElementById('kanban-count-' + status);
    const cards = filtered.filter(c => c.status === status);
    if (countEl) countEl.textContent = cards.length;
    if (col) {
      col.innerHTML = '';
      if (cards.length === 0) {
        col.innerHTML = '<div style="text-align:center;padding:24px;color:var(--text-muted);font-size:0.8rem;">No complaints</div>';
      } else {
        cards.forEach(c => col.appendChild(createKanbanCard(c)));
      }
    }
  });
}

function createKanbanCard(c) {
  const div = document.createElement('div');
  div.className = `kanban-card sev-${c.severity}`;
  div.onclick = () => openModal(c.id);
  div.innerHTML = `
    <div class="kc-id">#${c.id}</div>
    <div class="kc-type">${issueEmoji(c.problem_type)} ${c.problem_type}</div>
    <div class="kc-loc">📍 ${c.address || 'Location unknown'}</div>
    <div class="kc-meta">
      <span class="kc-sev sev-badge-${c.severity}">${c.severity}</span>
      <span class="kc-date">${timeAgo(c.created_at)}</span>
    </div>`;
  return div;
}

// ── Filter ───────────────────────────────────
function filterByStatus(status, btn) {
  currentStatus = status;
  document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  renderKanban();
}

function filterComplaints() { renderKanban(); }

function filterData() {
  const q = (document.getElementById('searchInput')?.value || '').toLowerCase();
  return allComplaints.filter(c => {
    const matchStatus = currentStatus === 'all' || c.status === currentStatus;
    const matchSearch = !q ||
      c.problem_type.toLowerCase().includes(q) ||
      (c.address || '').toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      (c.description || '').toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });
}

// ── Modal ─────────────────────────────────────
async function openModal(id) {
  try {
    const res = await fetch(`/api/complaints/${id}`);
    const c = await res.json();
    renderModal(c);
    document.getElementById('modalBackdrop').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  } catch (e) { showToast('Failed to load complaint', 'error'); }
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.add('hidden');
  document.body.style.overflow = '';
}

function renderModal(c) {
  const body = document.getElementById('modalBody');
  const imgSection = c.image_url
    ? `<img src="${c.image_url}" alt="Complaint image" class="modal-img" />`
    : `<div style="height:80px;background:var(--grad-card);border-radius:var(--radius);display:flex;align-items:center;justify-content:center;font-size:2.5rem;margin-bottom:20px;">${issueEmoji(c.problem_type)}</div>`;

  const historyHtml = (c.history || []).map((h, i) => `
    <div class="timeline-item">
      <div class="tl-dot ${i < (c.history.length - 1) ? 'done' : ''}"></div>
      <div class="tl-content">
        <div class="tl-status">${h.status}</div>
        <div class="tl-note">${h.note || ''}</div>
        <div class="tl-time">${formatDate(h.time)}</div>
      </div>
    </div>`).join('');

  body.innerHTML = `
    ${imgSection}
    <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:6px;">
      <h2 class="modal-title">${issueEmoji(c.problem_type)} ${c.problem_type}</h2>
      <span class="status-badge ${statusClass(c.status)}">● ${c.status}</span>
    </div>
    <div class="modal-id">Complaint ID: #${c.id} • Reported by ${c.reporter_name || 'Anonymous'}</div>

    <div class="modal-details">
      <div class="modal-detail">
        <div class="modal-detail-label">Severity</div>
        <div class="modal-detail-value" style="color:${severityColor(c.severity)}">${c.severity}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Department</div>
        <div class="modal-detail-value">${c.suggested_department || '—'}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Location</div>
        <div class="modal-detail-value" style="font-size:0.78rem">${c.address || '—'}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Est. Resolution</div>
        <div class="modal-detail-value">~${c.estimated_resolution_days || '?'} days</div>
      </div>
    </div>

    <p class="modal-desc">${c.description || ''}</p>

    <div class="timeline">
      <div class="timeline-title">Status History</div>
      ${historyHtml}
    </div>

    <div class="status-update">
      <div class="status-update-title">Update Status</div>
      <div class="status-btns">
        <button class="status-btn sbtn-reported" onclick="updateStatus('${c.id}','Reported')">📌 Reported</button>
        <button class="status-btn sbtn-assigned" onclick="updateStatus('${c.id}','Assigned')">👷 Assigned</button>
        <button class="status-btn sbtn-inprogress" onclick="updateStatus('${c.id}','In Progress')">⚙️ In Progress</button>
        <button class="status-btn sbtn-resolved" onclick="updateStatus('${c.id}','Resolved')">✅ Resolved</button>
      </div>
    </div>`;
}

async function updateStatus(id, status) {
  try {
    const res = await fetch(`/api/complaints/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, note: `Status updated to ${status} by admin` })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast(`Status updated to "${status}"`, 'success');
    closeModal();
    await loadDashboard();
  } catch (e) { showToast('Update failed: ' + e.message, 'error'); }
}

// ── Utilities ────────────────────────────────
function issueEmoji(type) {
  const map = {
    'garbage': '🗑️', 'waste': '🗑️', 'pothole': '🕳️', 'road': '🛣️',
    'streetlight': '💡', 'light': '💡', 'water': '💧', 'leak': '💧',
    'damage': '⚠️', 'other': '⚠️'
  };
  const lower = (type || '').toLowerCase();
  for (const [key, emoji] of Object.entries(map)) {
    if (lower.includes(key)) return emoji;
  }
  return '⚠️';
}

function severityColor(sev) {
  return { Critical: '#ef4444', High: '#f97316', Medium: '#f59e0b', Low: '#10b981' }[sev] || '#94a3b8';
}

function statusClass(status) {
  return {
    'Reported': 'status-reported',
    'Assigned': 'status-assigned',
    'In Progress': 'status-inprogress',
    'Resolved': 'status-resolved'
  }[status] || 'status-reported';
}

function timeAgo(iso) {
  const d = new Date(iso);
  const now = new Date();
  const diff = Math.floor((now - d) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
  return `${Math.floor(diff/86400)}d ago`;
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  } catch { return iso; }
}

function animateNum(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  let current = 0;
  const step = Math.max(1, Math.ceil(target / 30));
  const timer = setInterval(() => {
    current = Math.min(current + step, target);
    el.textContent = current;
    if (current >= target) clearInterval(timer);
  }, 40);
}

function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = (type === 'success' ? '✅ ' : type === 'error' ? '❌ ' : 'ℹ️ ') + msg;
  t.className = `toast ${type}`;
  t.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
}

// Navbar scroll
window.addEventListener('scroll', () => {
  const nb = document.getElementById('navbar');
  if (nb) nb.style.boxShadow = window.scrollY > 10 ? '0 4px 30px rgba(0,0,0,0.3)' : 'none';
});

// Keyboard close modal
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});
