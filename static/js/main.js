/* ══════════════════════════════════════════
   main.js — Upload Page Logic
   ══════════════════════════════════════════ */

let currentAnalysis = null;
let currentImageFilename = null;
let userLocation = null;

// ── Drag & Drop ──────────────────────────────
const uploadZone = document.getElementById('uploadZone');
const imageInput = document.getElementById('imageInput');

uploadZone.addEventListener('click', () => imageInput.click());
uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
uploadZone.addEventListener('drop', (e) => {
  e.preventDefault();
  uploadZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('image/')) handleImageSelect(file);
  else showToast('Please drop an image file', 'error');
});
imageInput.addEventListener('change', (e) => {
  if (e.target.files[0]) handleImageSelect(e.target.files[0]);
});

function handleImageSelect(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    document.getElementById('imagePreview').src = e.target.result;
    document.getElementById('scanImage').src = e.target.result;
    document.getElementById('previewWrap').classList.remove('hidden');
    uploadZone.classList.add('hidden');
    document.getElementById('analyzeBtn').disabled = false;
  };
  reader.readAsDataURL(file);
}

function resetUpload() {
  imageInput.value = '';
  document.getElementById('previewWrap').classList.add('hidden');
  uploadZone.classList.remove('hidden');
  document.getElementById('analyzeBtn').disabled = true;
  currentAnalysis = null;
  currentImageFilename = null;
  document.getElementById('step-result').classList.add('hidden');
  document.getElementById('step-form').classList.add('hidden');
  document.getElementById('step-success').classList.add('hidden');
}

// ── GPS Location ──────────────────────────────
function getLocation() {
  const btn = document.getElementById('gpsBtn');
  const text = document.getElementById('locationText');
  btn.disabled = true;
  btn.textContent = '⏳ Detecting...';
  text.textContent = 'Detecting your location...';

  if (!navigator.geolocation) {
    text.textContent = 'Geolocation not supported';
    btn.disabled = false; btn.textContent = 'Get GPS';
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      userLocation = { lat, lng };
      document.getElementById('latInput').value = lat;
      document.getElementById('lngInput').value = lng;
      text.textContent = `📍 ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      document.getElementById('formAddress').value = `Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`;
      btn.textContent = '✓ Located';
      btn.style.color = '#10b981';
      showToast('Location detected successfully!', 'success');

      // Try to get address via reverse geocoding (no API key needed)
      fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
        .then(r => r.json())
        .then(data => {
          if (data.display_name) {
            const addr = data.display_name;
            text.textContent = `📍 ${addr.substring(0, 60)}...`;
            document.getElementById('formAddress').value = addr;
          }
        }).catch(() => {});
    },
    (err) => {
      text.textContent = 'Could not detect location. Enter manually below.';
      btn.disabled = false; btn.textContent = 'Retry GPS';
      showToast('Location access denied. Enter address manually.', 'error');
    }
  );
}

// ── Analyze Image ──────────────────────────────
async function analyzeImage() {
  const file = imageInput.files[0];
  if (!file) { showToast('Please select an image first', 'error'); return; }

  showLoading('Sending image to AI for analysis...');

  const formData = new FormData();
  formData.append('image', file);

  try {
    const res = await fetch('/api/analyze', { method: 'POST', body: formData });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Analysis failed');

    currentAnalysis = data;
    currentImageFilename = data.image_filename;

    hideLoading();
    showResults(data);
  } catch (err) {
    hideLoading();
    showToast('Analysis failed: ' + err.message, 'error');
  }
}

function showResults(data) {
  // Show result card
  const resultCard = document.getElementById('step-result');
  resultCard.classList.remove('hidden');

  // Scan animation
  const scanLine = document.getElementById('scanLine');
  const scanOverlay = document.getElementById('scanOverlay');
  const badge = document.getElementById('detectionBadge');

  scanLine.classList.remove('hidden');
  setTimeout(() => {
    scanLine.classList.add('hidden');
    scanOverlay.classList.remove('hidden');
    setTimeout(() => {
      scanOverlay.classList.add('hidden');
      badge.textContent = '✓ ' + data.problem_type;
      badge.classList.remove('hidden');
    }, 300);
  }, 1500);

  // Fill result values
  document.getElementById('resProblem').textContent = data.problem_type;
  document.getElementById('resSeverity').textContent = data.severity;
  document.getElementById('resSeverity').style.color = severityColor(data.severity);
  document.getElementById('resDept').textContent = data.suggested_department;
  document.getElementById('resETA').textContent = `~${data.estimated_resolution_days} days`;
  document.getElementById('resDesc').textContent = data.description;
  document.getElementById('confValue').textContent = data.confidence;

  // Animate confidence bar
  setTimeout(() => {
    document.getElementById('confidenceFill').style.width = data.confidence + '%';
  }, 200);

  // Pre-fill form
  fillForm(data);

  // Show form
  setTimeout(() => {
    document.getElementById('step-form').classList.remove('hidden');
    document.getElementById('step-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 600);
}

function fillForm(data) {
  const select = document.getElementById('formProblem');
  // Try to match problem type
  const opts = Array.from(select.options);
  const match = opts.find(o => o.value.toLowerCase().includes(data.problem_type.toLowerCase().split(' ')[0]) ||
                                data.problem_type.toLowerCase().includes(o.value.toLowerCase().split(' ')[0]));
  if (match) select.value = match.value;

  const sevEl = document.getElementById('formSeverity');
  sevEl.value = data.severity;

  document.getElementById('formDept').value = data.suggested_department || '';
  document.getElementById('formDesc').value = data.description || '';

  // Update preview
  updatePreview();
}

// ── Live Preview Updates ──────────────────────
['formProblem','formSeverity','formAddress','formDesc'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', updatePreview);
  if (el) el.addEventListener('change', updatePreview);
});
function updatePreview() {
  document.getElementById('prevProblem').textContent = document.getElementById('formProblem').value || '—';
  document.getElementById('prevSeverity').textContent = document.getElementById('formSeverity').value || '—';
  document.getElementById('prevLocation').textContent = document.getElementById('formAddress').value || 'Not provided';
}

// ── Submit Complaint ──────────────────────────
async function submitComplaint(e) {
  e.preventDefault();
  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="btn-icon">⏳</span><span>Submitting...</span>';

  const payload = {
    problem_type: document.getElementById('formProblem').value,
    severity: document.getElementById('formSeverity').value,
    description: document.getElementById('formDesc').value,
    address: document.getElementById('formAddress').value,
    location: userLocation || {},
    suggested_department: document.getElementById('formDept').value,
    reporter_name: document.getElementById('formName').value || 'Anonymous',
    reporter_phone: document.getElementById('formPhone').value,
    image_url: currentAnalysis?.image_url || '',
    image_filename: currentAnalysis?.image_filename || '',
    estimated_resolution_days: currentAnalysis?.estimated_resolution_days || 7,
    confidence: currentAnalysis?.confidence || 0,
  };

  try {
    const res = await fetch('/api/complaints', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Submission failed');

    document.getElementById('complaintIdDisplay').textContent = data.complaint_id;
    document.getElementById('step-upload').classList.add('hidden');
    document.getElementById('step-result').classList.add('hidden');
    document.getElementById('step-form').classList.add('hidden');
    document.getElementById('step-success').classList.remove('hidden');
    document.getElementById('step-success').scrollIntoView({ behavior: 'smooth' });
    showToast('Complaint submitted successfully!', 'success');
  } catch (err) {
    showToast('Submission error: ' + err.message, 'error');
    btn.disabled = false;
    btn.innerHTML = '<span class="btn-icon">📨</span><span>Submit Complaint</span>';
  }
}

function resetAll() {
  document.getElementById('step-upload').classList.remove('hidden');
  document.getElementById('step-success').classList.add('hidden');
  resetUpload();
  document.getElementById('complaintForm').reset();
  userLocation = null;
  document.getElementById('locationText').textContent = 'Click to detect your location';
  document.getElementById('gpsBtn').textContent = 'Get GPS';
  document.getElementById('gpsBtn').style.color = '';
  document.getElementById('gpsBtn').disabled = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── Helpers ───────────────────────────────────
function severityColor(sev) {
  return { Critical: '#ef4444', High: '#f97316', Medium: '#f59e0b', Low: '#10b981' }[sev] || '#94a3b8';
}

function showLoading(text = 'Processing...') {
  document.getElementById('loadingText').textContent = text;
  document.getElementById('loadingOverlay').classList.remove('hidden');
}
function hideLoading() {
  document.getElementById('loadingOverlay').classList.add('hidden');
}

function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  t.textContent = (type === 'success' ? '✅ ' : type === 'error' ? '❌ ' : 'ℹ️ ') + msg;
  t.className = `toast ${type}`;
  t.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
}

// Navbar scroll effect
window.addEventListener('scroll', () => {
  const nb = document.getElementById('navbar');
  if (nb) nb.style.boxShadow = window.scrollY > 10 ? '0 4px 30px rgba(0,0,0,0.3)' : 'none';
});
