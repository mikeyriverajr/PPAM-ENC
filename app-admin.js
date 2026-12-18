// app-admin.js - Complete File
// firebaseConfig is loaded from firebase-config.js

if (!Array.isArray(firebase.apps) || firebase.apps.length === 0) {
    firebase.initializeApp(firebaseConfig);
}
var auth = firebase.auth();
var db = firebase.firestore();
var storage = firebase.storage();
var secondaryApp = (Array.isArray(firebase.apps) && firebase.apps.find(a => a.name === "Secondary")) || firebase.initializeApp(firebaseConfig, "Secondary");
var secondaryAuth = secondaryApp.auth();

// ==========================================
// POPUPS & FORMATTERS
// ==========================================
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    let icon = 'check_circle'; let iconColor = '#28a745';
    if (type === 'error') { icon = 'cancel'; iconColor = '#dc3545'; }
    else if (type === 'info') { icon = 'info'; iconColor = '#17a2b8'; }
    toast.innerHTML = `<span class="material-symbols-outlined" style="color: ${iconColor}; font-size: 24px;">${icon}</span> <span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => { toast.style.animation = 'fadeOutToast 0.3s forwards'; setTimeout(() => toast.remove(), 300); }, 3000);
}

function escapeHtmlAdmin(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function showConfirm(message, okText = "Aceptar", okColor = "#dc3545") {
    return new Promise((resolve) => {
        const modal = document.getElementById('custom-confirm');
        const msgEl = document.getElementById('confirm-msg');
        const btnCancel = document.getElementById('btn-confirm-cancel');
        const btnOk = document.getElementById('btn-confirm-ok');
        const btnAlt = document.getElementById('btn-confirm-alt');
        msgEl.innerText = message; btnOk.innerText = okText; btnOk.style.background = okColor;
        if (btnAlt) { btnAlt.style.display = 'none'; btnAlt.onclick = null; }
        modal.style.display = 'flex';
        const cleanup = () => {
            modal.style.display = 'none';
            btnCancel.onclick = null;
            btnOk.onclick = null;
            if (btnAlt) { btnAlt.style.display = 'none'; btnAlt.onclick = null; }
        };
        btnCancel.onclick = () => { cleanup(); resolve(false); };
        btnOk.onclick = () => { cleanup(); resolve(true); };
    });
}

function showConfirmChoice(message, primaryText = "Aceptar", primaryColor = "#d97706", altText = "", altColor = "#28a745") {
    return new Promise((resolve) => {
        const modal = document.getElementById('custom-confirm');
        const msgEl = document.getElementById('confirm-msg');
        const btnCancel = document.getElementById('btn-confirm-cancel');
        const btnOk = document.getElementById('btn-confirm-ok');
        const btnAlt = document.getElementById('btn-confirm-alt');
        msgEl.innerText = message;
        btnOk.innerText = primaryText;
        btnOk.style.background = primaryColor;
        if (btnAlt && altText) {
            btnAlt.innerText = altText;
            btnAlt.style.background = altColor;
            btnAlt.style.display = 'inline-block';
        } else if (btnAlt) {
            btnAlt.style.display = 'none';
        }
        modal.style.display = 'flex';
        const cleanup = () => {
            modal.style.display = 'none';
            btnCancel.onclick = null;
            btnOk.onclick = null;
            if (btnAlt) { btnAlt.style.display = 'none'; btnAlt.onclick = null; }
        };
        btnCancel.onclick = () => { cleanup(); resolve('cancel'); };
        btnOk.onclick = () => { cleanup(); resolve('primary'); };
        if (btnAlt) btnAlt.onclick = () => { cleanup(); resolve('alt'); };
    });
}

const formatDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function formatSpanishDate(dateStr) {
    if (!dateStr) return "";
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr; 
    const y = parseInt(parts[0]); const m = parseInt(parts[1]) - 1; const d = parseInt(parts[2]);
    const dateObj = new Date(y, m, d);
    const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    return `${days[dateObj.getDay()]} ${d} de ${months[dateObj.getMonth()]}`;
}

// ==========================================
// GATEKEEPER & UNIFIED MODE INITIALIZER
// ==========================================
async function initAdminDashboardForUnifiedApp(user, userData, pubData) {
  const headerNameEl = document.getElementById('admin-header-name');
  if (headerNameEl) {
    if (pubData && pubData.firstName) {
      headerNameEl.innerText = `| ${pubData.firstName} ${pubData.lastName || ''}`.trim();
    } else if (user && user.email) {
      headerNameEl.innerText = `| ${user.email}`;
    }
  }
  const btnSwitchToPub = document.getElementById('btn-switch-to-publisher');
  if (btnSwitchToPub) {
    btnSwitchToPub.style.display = (userData && userData.publisherId && pubData) ? 'inline-flex' : 'none';
  }
  await loadPublishers();
  await initDraftListener();
}

if (typeof window === 'undefined' || !window.PPAM_UNIFIED_APP) {
  auth.onAuthStateChanged(async user => {
    if (user) {
      try {
        const userDoc = await db.collection('users').doc(user.uid).get();
        const isDbAdmin = userDoc.exists && userDoc.data().role === 'admin';
        const isOriginalAdmin = user.email && !user.email.endsWith('@ppam.app');

        if (isDbAdmin || isOriginalAdmin) {
          const loginSec = document.getElementById('login-section');
          if (loginSec) loginSec.style.display = 'none';
          document.getElementById('dashboard-section').style.display = 'block';
          const linkedPubId = userDoc.exists ? userDoc.data().publisherId : null;
          if (isDbAdmin && linkedPubId) {
               const pubDoc = await db.collection('publishers').doc(linkedPubId).get();
               if (pubDoc.exists) document.getElementById('admin-header-name').innerText = `| Conectado: ${pubDoc.data().firstName}`;
          } else {
               document.getElementById('admin-header-name').innerText = `| Conectado: ${user.email || ''}`;
          }
          await loadPublishers();
          await initDraftListener();
        } else {
          auth.signOut();
          const errEl = document.getElementById('login-error');
          if (errEl) errEl.innerText = "Acceso Denegado: Esta cuenta no tiene permisos de Administrador.";
        }
      } catch (e) { console.error(e); auth.signOut(); }
    } else {
      if (typeof cleanupAdminStateOnLogout === 'function') cleanupAdminStateOnLogout();
      const loginSec = document.getElementById('login-section');
      if (loginSec) loginSec.style.display = 'block';
      document.getElementById('dashboard-section').style.display = 'none';
    }
  });
}

function cleanupAdminStateOnLogout() {
  if (typeof draftUnsubscribe === 'function' && draftUnsubscribe) {
    draftUnsubscribe();
    draftUnsubscribe = null;
  }
  draftSchedule = [];
  allPublishers = [];
  adminAllShiftsCache = [];
  draftLocMapCache = {};
  allActiveLocationsCache = [];
  currentLinkedUserDocId = null;
  currentAbsences = [];
  currentViewId = null;
  currentEditPhotoUrl = '';
  adminNotifSettingsLoaded = false;
  adminNotificationSettingsCache = null;
  welcomeEmailConfigLoaded = false;
  welcomeEmailConfigCache = null;
  monthlyHighlightsLoaded = false;
  monthlyHighlightsCache = null;
  const previewContainer = document.getElementById('schedule-preview-container');
  if (previewContainer) previewContainer.style.display = 'none';
}
if (typeof window !== 'undefined') {
  window.cleanupAdminStateOnLogout = cleanupAdminStateOnLogout;
}

function toggleAdminPasswordVisibility(inputId, btnEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPass = input.type === 'password';
  input.type = isPass ? 'text' : 'password';
  const icon = btnEl ? btnEl.querySelector('.material-symbols-outlined') : null;
  if (icon) icon.innerText = isPass ? 'visibility_off' : 'visibility';
}

function adminLogin() {
  let input = document.getElementById('admin-user').value.trim();
  const pass = document.getElementById('admin-pass').value;
  const errorDiv = document.getElementById('login-error');
  errorDiv.innerText = "";
  let email = input;
  if (!input.includes('@')) { email = input.toLowerCase().replace(/\s+/g, '') + '@ppam.app'; }
  auth.signInWithEmailAndPassword(email, pass).catch(e => {
    console.error("Firebase Admin Login Error:", e);
    errorDiv.innerText = `Error: Verifica tu usuario o contraseña. (${e.code || e.message})`;
  });
}
function logout() {
  try { sessionStorage.removeItem('ppam_active_view'); } catch (e) {}
  auth.signOut();
}

function switchAdminTab(tabId) {
  document.querySelectorAll('#dashboard-section .tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('#dashboard-section .tab-content').forEach(c => c.classList.remove('active'));
  document.getElementById('tab-btn-' + tabId).classList.add('active');
  document.getElementById('tab-' + tabId).classList.add('active');
  if (tabId === 'locations') loadLocations();
  if (tabId === 'users') loadPublishers();
  if (tabId === 'schedule') {
    loadLocations();
    checkMonthStatus();
  }
  if (tabId === 'availability') {
      loadAvailabilityLocations();
  }
  if (tabId === 'reports') {
      loadShiftReports();
  }
  if (tabId === 'notifications') {
      loadAdminNotificationCommandCenter();
  }
}

// ==========================================
// TAB 1: DIRECTORIO 
// ==========================================
var allPublishers = [];
let currentLinkedUserDocId = null; 
let currentAbsences = [];
let currentViewId = null;
let currentEditPhotoUrl = '';

function getAdminInitials(firstName, lastName) {
  const f = (firstName || '').trim();
  const l = (lastName || '').trim();
  if (!f && !l) return '?';
  return ((f[0] || '') + (l[0] || f[1] || '')).toUpperCase();
}

function sanitizeAdminPhotoUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch (_) {}
  return '';
}

function escapeAdminAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function openAdminPhotoPreviewModal(name, photoUrl, evt) {
  if (evt && typeof evt.stopPropagation === 'function') evt.stopPropagation();
  const safePhotoUrl = sanitizeAdminPhotoUrl(photoUrl);
  if (!safePhotoUrl) return;
  document.getElementById('admin-photo-preview-title').innerText = name || 'Foto de Perfil';
  document.getElementById('admin-photo-preview-img').src = safePhotoUrl;
  document.getElementById('admin-photo-preview-modal').style.display = 'flex';
}

function closeAdminPhotoPreviewModal() {
  const modal = document.getElementById('admin-photo-preview-modal');
  if (modal) modal.style.display = 'none';
}

function openAdminPubPhotoById(pubId, evt) {
  if (evt && typeof evt.stopPropagation === 'function') evt.stopPropagation();
  const pub = allPublishers.find(p => p.id === pubId);
  if (!pub || !pub.photoUrl) return;
  openAdminPhotoPreviewModal(`${pub.firstName || ''} ${pub.lastName || ''}`.trim(), pub.photoUrl);
}

function getAdminAvatarHtml(pub, sizePx = 36) {
  const safePhotoUrl = sanitizeAdminPhotoUrl(pub && pub.photoUrl);
  if (safePhotoUrl) {
    const fullName = escapeAdminAttr(`${pub.firstName || ''} ${pub.lastName || ''}`.trim());
    return `<button type="button" onclick="openAdminPubPhotoById('${escapeAdminAttr(pub.id)}', event)" title="Ver foto de ${fullName} en grande" style="width:${sizePx}px; height:${sizePx}px; border-radius:50%; padding:0; overflow:hidden; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; border:2px solid #dce4ee; background:#eee; cursor:pointer; box-shadow:0 1px 4px rgba(0,0,0,0.1);">
      <img src="${escapeAdminAttr(safePhotoUrl)}" alt="" style="width:100%; height:100%; object-fit:cover; display:block;">
    </button>`;
  }
  const genderIcon = pub && pub.gender === 'M' ? 'woman' : 'man';
  return `<span style="width:${sizePx}px; height:${sizePx}px; border-radius:50%; background:#eef2f7; color:#5d7aa9; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; border:1px solid #dce4ee;">
    <span class="material-symbols-outlined" style="font-size:${Math.round(sizePx * 0.6)}px;">${genderIcon}</span>
  </span>`;
}

function compressAdminAvatarDataUrl(file, size = 300) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = e => {
      const img = new Image();
      img.src = e.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - minSide) / 2);
        const sy = Math.floor((img.height - minSide) / 2);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = err => reject(err);
    };
    reader.onerror = err => reject(err);
  });
}

function renderAdminPubPhotoPreview() {
  const preview = document.getElementById('admin-pub-avatar-preview');
  const status = document.getElementById('admin-pub-avatar-status');
  const removeBtn = document.getElementById('btn-admin-remove-photo');
  if (!preview) return;

  const safeEditPhoto = sanitizeAdminPhotoUrl(currentEditPhotoUrl);
  if (safeEditPhoto) {
    const fullName = `${document.getElementById('pub-firstname')?.value || ''} ${document.getElementById('pub-lastname')?.value || ''}`.trim() || 'Foto de Perfil';
    preview.style.background = '#eee';
    preview.style.cursor = 'pointer';
    preview.title = 'Toca para ver la foto en grande';
    preview.onclick = (e) => openAdminPhotoPreviewModal(fullName, safeEditPhoto, e);
    preview.innerHTML = `<img src="${escapeAdminAttr(safeEditPhoto)}" alt="Foto" style="width:100%; height:100%; object-fit:cover; display:block;">`;
    if (status) status.innerHTML = '<span style="color:#28a745; font-weight:600;">✓ Foto cargada (toca para ampliar)</span>';
    if (removeBtn) removeBtn.style.display = 'inline-flex';
  } else {
    preview.style.background = '#5d7aa9';
    preview.style.cursor = 'default';
    preview.title = '';
    preview.onclick = null;
    preview.innerHTML = `<span class="material-symbols-outlined">person</span>`;
    if (status) status.innerText = 'Opcional • Visible para compañeros de turno';
    if (removeBtn) removeBtn.style.display = 'none';
  }
}

async function handleAdminPubPhotoUpload(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  try {
    currentEditPhotoUrl = await compressAdminAvatarDataUrl(file, 300);
    renderAdminPubPhotoPreview();
    showToast("Foto procesada. Recuerda guardar el publicador.", "info");
  } catch (e) {
    showToast("Error al procesar la foto.", "error");
  } finally {
    event.target.value = '';
  }
}

function removeAdminPubPhoto() {
  currentEditPhotoUrl = '';
  renderAdminPubPhotoPreview();
}

document.addEventListener("DOMContentLoaded", function() {
    const partnerSelect = document.getElementById('pub-partner');
    if(partnerSelect) {
        partnerSelect.addEventListener('change', function() {
            document.getElementById('pub-hardpair-container').style.display = this.value ? 'flex' : 'none';
            if(!this.value) document.getElementById('pub-hardpair').checked = false;
        });
    }
    const emailInput = document.getElementById('pub-email');
    if(emailInput) {
        emailInput.addEventListener('input', function() {
            document.getElementById('pub-email-notif-container').style.display = this.value.trim() ? 'flex' : 'none';
            if(!this.value.trim()) document.getElementById('pub-email-notif').checked = false;
            updatePubWelcomeSendUi();
        });
    }
    const usernameInput = document.getElementById('pub-username');
    if (usernameInput) {
        usernameInput.addEventListener('input', updatePubWelcomeSendUi);
    }
    const passwordInput = document.getElementById('pub-password');
    if (passwordInput) {
        passwordInput.addEventListener('input', updatePubWelcomeSendUi);
    }
    const sendWelcomeCheckbox = document.getElementById('pub-send-welcome');
    if (sendWelcomeCheckbox) {
        sendWelcomeCheckbox.addEventListener('change', function() {
            welcomeSendCheckboxManuallyTouched = true;
        });
    }
});

function isPublisherInactive(pub) {
  return Boolean(pub && (pub.isInactive === true || pub.status === 'Inactivo'));
}

function normalizeAdminPublisherData(rawPub) {
  if (!rawPub) return {};
  const pub = { ...rawPub };
  const rawAbs = Array.isArray(pub.absences) ? pub.absences : [];
  const realAbsences = [];
  const metaAbsences = [];
  const mergedReports = { ...(pub.shiftReports && typeof pub.shiftReports === 'object' ? pub.shiftReports : {}) };
  const mergedCancels = Array.isArray(pub.cancellationHistory) ? [...pub.cancellationHistory] : [];
  let fallbackPhotoUrl = '';
  let fallbackIsInactive = undefined;

  rawAbs.forEach(item => {
    if (item && typeof item === 'object' && item._metaType) {
      metaAbsences.push(item);
      if (item._metaType === 'photo' && typeof item.photoUrl === 'string') {
        fallbackPhotoUrl = item.photoUrl;
      } else if (item._metaType === 'inactive' && typeof item.isInactive === 'boolean') {
        fallbackIsInactive = item.isInactive;
      } else if (item._metaType === 'report' && item.shiftId && item.report) {
        const existing = mergedReports[item.shiftId];
        if (!existing || (item.report.updatedAt || '') >= (existing.updatedAt || '')) {
          mergedReports[item.shiftId] = item.report;
        }
      } else if (item._metaType === 'cancel' && item.cancelEntry) {
        const ce = item.cancelEntry;
        const dup = mergedCancels.some(c => c.shiftId === ce.shiftId && c.cancelledAt === ce.cancelledAt);
        if (!dup) mergedCancels.push(ce);
      }
    } else if (item && item.start && item.end) {
      realAbsences.push(item);
    }
  });

  if (!pub.photoUrl && fallbackPhotoUrl) {
    pub.photoUrl = fallbackPhotoUrl;
  }
  if (typeof fallbackIsInactive === 'boolean') {
    pub.isInactive = fallbackIsInactive;
  } else if (typeof pub.isInactive === 'boolean') {
    pub.isInactive = pub.isInactive;
  } else if (pub.status === 'Inactivo') {
    pub.isInactive = true;
  } else {
    pub.isInactive = false;
  }
  pub.shiftReports = mergedReports;
  pub.cancellationHistory = mergedCancels;
  pub.absences = realAbsences;
  pub._metaAbsences = metaAbsences;
  return pub;
}

let adminAllShiftsCache = [];

function isAdminShiftFinished(shift) {
  const dateStr = shift && (shift.date || shift.dateString || '');
  if (!dateStr) return false;
  const now = new Date();
  const todayStr = formatDate(now);
  if (dateStr < todayStr) return true;
  if (dateStr > todayStr) return false;
  const matches = String(shift.time || '').match(/(\d{1,2}):(\d{2})/g);
  if (!matches || matches.length < 2) return false;
  const endParts = matches[matches.length - 1].split(':');
  const endMins = parseInt(endParts[0], 10) * 60 + parseInt(endParts[1], 10);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  return nowMins >= endMins;
}

function computeTraineeLifecycle(pub, allShifts, publishersById) {
  if (!pub || !pub.id || !Array.isArray(allShifts)) {
    return { stage: 'unscheduled', shift: null, trainerId: '', trainerName: '' };
  }
  const matching = [];
  allShifts.forEach(s => {
    const parts = Array.isArray(s.participants) ? s.participants.filter(id => id && id !== 'Disponible') : [];
    if (!parts.includes(pub.id)) return;
    const trainerId = parts.find(pid => pid !== pub.id && publishersById[pid] && publishersById[pid].isTrainer === true);
    if (!trainerId) return;
    const trainer = publishersById[trainerId];
    const trainerName = `${trainer.firstName || ''} ${trainer.lastName || ''}`.trim() || 'Capacitador';
    matching.push({ shift: s, trainerId, trainerName, finished: isAdminShiftFinished(s) });
  });

  const finishedMatches = matching.filter(m => m.finished).sort((a, b) => (b.shift.date || '').localeCompare(a.shift.date || ''));
  if (finishedMatches.length > 0) {
    const best = finishedMatches[0];
    return { stage: 'completed', shift: best.shift, trainerId: best.trainerId, trainerName: best.trainerName };
  }
  const upcomingMatches = matching.filter(m => !m.finished).sort((a, b) => (a.shift.date || '').localeCompare(b.shift.date || ''));
  if (upcomingMatches.length > 0) {
    const next = upcomingMatches[0];
    return { stage: 'scheduled', shift: next.shift, trainerId: next.trainerId, trainerName: next.trainerName };
  }
  return { stage: 'unscheduled', shift: null, trainerId: '', trainerName: '' };
}

function buildTraineeLifecycleBannerHtml(pub, lifecycle, compact = false) {
  if (!pub || pub.status !== 'Entrenamiento' || isPublisherInactive(pub)) return '';
  const safePubId = escapeHtmlAdmin(pub.id || '').replace(/'/g, "\\'");
  const safeTrainerId = escapeHtmlAdmin(lifecycle.trainerId || '').replace(/'/g, "\\'");
  const safeTrainerNameJs = escapeHtmlAdmin(lifecycle.trainerName || '').replace(/'/g, "\\'");
  const safeDateJs = escapeHtmlAdmin((lifecycle.shift && lifecycle.shift.date) || '').replace(/'/g, "\\'");
  const safeShiftIdJs = escapeHtmlAdmin((lifecycle.shift && lifecycle.shift.id) || '').replace(/'/g, "\\'");
  const safeTrainerName = escapeHtmlAdmin(lifecycle.trainerName || 'Capacitador');
  const shiftDateFmt = lifecycle.shift && lifecycle.shift.date ? formatSpanishDate(lifecycle.shift.date) : '';

  if (lifecycle.stage === 'completed') {
    return `
      <div style="margin-top:${compact ? '6px' : '0'}; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; background:#e6f4ea; border:1px solid #b7e1c1; color:#155724; padding:${compact ? '5px 9px' : '10px 12px'}; border-radius:8px; font-size:${compact ? '0.8em' : '0.88em'};">
        <span>🟢 Orientación completada (${escapeHtmlAdmin(shiftDateFmt)} con <strong>${safeTrainerName}</strong>) — Pendiente de aprobación</span>
        <button type="button" onclick="approveTraineeFromAdmin('${safePubId}', '${safeTrainerId}', '${safeTrainerNameJs}', '${safeDateJs}', '${safeShiftIdJs}', event)" style="background:#28a745; color:#fff; border:none; border-radius:6px; padding:4px 10px; font-size:0.92em; font-weight:700; cursor:pointer; white-space:nowrap;">✅ Aprobar</button>
      </div>
    `;
  }
  if (lifecycle.stage === 'scheduled') {
    return `
      <div style="margin-top:${compact ? '6px' : '0'}; display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap; background:#fff8e1; border:1px solid #ffe082; color:#856404; padding:${compact ? '4px 9px' : '8px 12px'}; border-radius:8px; font-size:${compact ? '0.8em' : '0.88em'};">
        <span>🟡 Orientación programada (${escapeHtmlAdmin(shiftDateFmt)} con <strong>${safeTrainerName}</strong>)</span>
      </div>
    `;
  }
  return `
    <div style="margin-top:${compact ? '6px' : '0'}; display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap; background:#fff5f5; border:1px solid #f5c6cb; color:#9b1c1c; padding:${compact ? '4px 9px' : '8px 12px'}; border-radius:8px; font-size:${compact ? '0.8em' : '0.88em'};">
      <span>🔴 Sin turno de orientación programado</span>
    </div>
  `;
}

async function approveTraineeFromAdmin(pubId, trainerId = '', trainerName = '', trainingDate = '', trainingShiftId = '', evt = null) {
  if (evt && typeof evt.stopPropagation === 'function') evt.stopPropagation();
  const pub = allPublishers.find(p => p.id === pubId);
  if (!pub) return;
  const fullName = `${pub.firstName || ''} ${pub.lastName || ''}`.trim() || 'este publicador';
  const ok = await showConfirm(
    `¿Aprobar a ${fullName} para turnos regulares?\n\nPodrá ser incluido en el generador automático y tomar turnos libres.`,
    "Aprobar Publicador",
    "#28a745"
  );
  if (!ok) return;

  try {
    await db.collection('publishers').doc(pubId).update({
      status: 'Aprobado',
      trainedBy: trainerName || 'Aprobado por Administrador',
      trainedById: trainerId || '',
      trainingDate: trainingDate || formatDate(new Date()),
      trainingShiftId: trainingShiftId || ''
    });
    showToast(`✅ ${fullName} aprobado para turnos regulares.`);
    await loadPublishers();
    const viewModal = document.getElementById('pub-view-modal');
    if (viewModal && viewModal.style.display === 'flex' && currentViewId === pubId) {
      await viewPublisher(pubId);
    }
  } catch (err) {
    console.error("Error approving trainee:", err);
    showToast("Error al aprobar: " + err.message, "error");
  }
}

async function loadPublishers() {
  const listDiv = document.getElementById('publishers-list');
  const partnerSelect = document.getElementById('pub-partner');
  listDiv.innerHTML = '<p style="color:#666; text-align:center;">Cargando directorio...</p>';
  try {
    const [snapshot, shiftsSnapshot] = await Promise.all([
      db.collection('publishers').orderBy('firstName').get(),
      db.collection('shifts').get().catch(() => null)
    ]);
    const nextShifts = [];
    if (shiftsSnapshot) {
      shiftsSnapshot.forEach(sDoc => {
        const sd = sDoc.data() || {};
        sd.id = sDoc.id;
        nextShifts.push(sd);
      });
    }
    adminAllShiftsCache = nextShifts;

    const nextPublishers = [];
    const publishersById = {};
    const seenPubIds = new Set();
    partnerSelect.innerHTML = '<option value="">Ninguno</option>';
    if (snapshot.empty) { allPublishers = []; listDiv.innerHTML = '<p style="color:#666; text-align:center;">No hay publicadores registrados.</p>'; return; }
    snapshot.forEach(doc => {
      if (seenPubIds.has(doc.id)) return;
      seenPubIds.add(doc.id);
      const pub = normalizeAdminPublisherData(doc.data()); pub.id = doc.id;
      nextPublishers.push(pub);
      publishersById[pub.id] = pub;
      partnerSelect.innerHTML += `<option value="${pub.id}">${escapeHtmlAdmin(pub.firstName)} ${escapeHtmlAdmin(pub.lastName || '')}</option>`;
    });

    listDiv.innerHTML = '';
    nextPublishers.forEach(pub => {
      const card = document.createElement('div');
      card.className = 'pub-card';
      const inactive = isPublisherInactive(pub);
      card.dataset.pubStatus = inactive ? 'inactive' : (pub.status === 'Entrenamiento' ? 'trainee' : 'active');
      if (inactive) {
        card.style.opacity = '0.78';
        card.style.background = '#fafbfc';
      }
      card.onclick = () => viewPublisher(pub.id);
      
      const avatarHtml = getAdminAvatarHtml(pub, 38);
      const inactiveBadge = inactive ? `<span class="badge-gray" style="background:#e2e8f0; color:#4a5568;">⏸️ Inactivo</span>` : '';
      const statusBadge = pub.status === 'Entrenamiento' ? `<span class="badge-warning">🎓 Orientación</span>` : '';
      const trainerBadge = pub.isTrainer ? `<span class="badge-gray" style="background:#e8f0fe; color:#1a56db; border:1px solid #bfdbfe;">🎓 Capacitador</span>` : '';
      const hardPairBadge = pub.hardPair ? `<span class="badge-red">Pareja Estricta</span>` : '';
      const cancelCount = getPublisherCancelCount(pub);
      const cancelBadge = cancelCount > 0 ? `<span class="badge-red" title="Turnos cancelados">Cancelaciones: ${cancelCount}</span>` : '';
      const lifecycle = (pub.status === 'Entrenamiento' && !inactive)
        ? computeTraineeLifecycle(pub, adminAllShiftsCache, publishersById)
        : null;
      const lifecycleHtml = lifecycle ? buildTraineeLifecycleBannerHtml(pub, lifecycle, true) : '';

      card.innerHTML = `
        <div style="display:flex; align-items:center; gap:12px; flex:1; min-width:0;">
          ${avatarHtml}
          <div style="min-width:0; flex:1;">
            <h4 class="pub-name" style="margin:0 0 4px 0; display:flex; align-items:center; gap:5px; flex-wrap:wrap;">${escapeHtmlAdmin(pub.firstName)} ${escapeHtmlAdmin(pub.lastName || '')} ${inactiveBadge} ${statusBadge} ${trainerBadge} ${hardPairBadge} ${cancelBadge}</h4>
            <p style="margin:0; font-size:0.85em; color:#666;">Turnos al mes: ${pub.maxShifts || '5'} | Compañero: ${escapeHtmlAdmin(pub.partnerName || 'Ninguno')}</p>
            ${lifecycleHtml}
          </div>
        </div>
        <span class="material-symbols-outlined" style="color:#ccc;">chevron_right</span>
      `;
      listDiv.appendChild(card);
    });
    allPublishers = nextPublishers;
    filterPublishers();
    if (typeof draftSchedule !== 'undefined' && draftSchedule.length > 0) {
      draftSchedule.forEach(shift => {
        if (Array.isArray(shift.participantIds)) {
          shift.assigned = [];
          shift.participantIds.forEach(uid => {
            if (uid && uid !== "Disponible") {
              const pub = allPublishers.find(p => p.id === uid);
              if (pub) shift.assigned.push(pub);
            }
          });
        }
      });
      renderPreviewTable();
    }
    if (typeof syncPublisherCacheFromAdmin === 'function') {
      syncPublisherCacheFromAdmin();
    }
  } catch (error) { listDiv.innerHTML = '<p style="color:#dc3545; text-align:center;">Error al cargar.</p>'; }
}

function getPublisherCancelCount(pub) {
    if (!pub) return 0;
    const historyLen = Array.isArray(pub.cancellationHistory) ? pub.cancellationHistory.length : 0;
    if (typeof pub.cancelledCount === 'number') {
        return Math.max(pub.cancelledCount, historyLen);
    }
    if (historyLen > 0) return historyLen;
    if (pub.lastCancelledShift) return 1;
    return 0;
}

function formatIsoTimestamp(isoString) {
    if (!isoString) return 'Nunca';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return 'Nunca';
    return `${formatSpanishDate(isoString.split('T')[0])} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

async function viewPublisher(id) {
    const pub = allPublishers.find(p => p.id === id);
    if(!pub) return;
    currentViewId = id;
    const inactive = isPublisherInactive(pub);
    
    const trainerTag = pub.isTrainer ? ` <span style="background:#e8f0fe; color:#1a56db; border:1px solid #bfdbfe; padding:2px 8px; border-radius:10px; font-size:0.82em; font-weight:700; margin-left:4px;">🎓 Capacitador</span>` : '';
    document.getElementById('view-pub-name').innerHTML = `${getAdminAvatarHtml(pub, 44)} <span>${escapeHtmlAdmin(pub.firstName)} ${escapeHtmlAdmin(pub.lastName || '')}</span>`;
    if (inactive) {
        document.getElementById('view-pub-status').innerHTML = `<span style="color:#4a5568; font-weight:bold;">⏸️ Inactivo (En pausa)</span>${pub.status === 'Entrenamiento' ? ' • <span style="color:#856404;">🎓 Orientación</span>' : ''}${trainerTag}`;
    } else if (pub.status === 'Entrenamiento') {
        document.getElementById('view-pub-status').innerHTML = `<span style="color:#856404; font-weight:bold;">🎓 En Orientación</span>${trainerTag}`;
    } else {
        document.getElementById('view-pub-status').innerHTML = `✅ Aprobado${trainerTag}`;
    }

    const orientationBox = document.getElementById('view-pub-orientation-box');
    if (orientationBox) {
        if (pub.status === 'Entrenamiento') {
            const pubsMap = {};
            allPublishers.forEach(p => { if (p && p.id) pubsMap[p.id] = p; });
            const lifecycle = computeTraineeLifecycle(pub, adminAllShiftsCache, pubsMap);
            const safePubId = escapeHtmlAdmin(pub.id || '').replace(/'/g, "\\'");
            const safeTrainerId = escapeHtmlAdmin(lifecycle.trainerId || '').replace(/'/g, "\\'");
            const safeTrainerNameJs = escapeHtmlAdmin(lifecycle.trainerName || '').replace(/'/g, "\\'");
            const safeDateJs = escapeHtmlAdmin((lifecycle.shift && lifecycle.shift.date) || '').replace(/'/g, "\\'");
            const safeShiftIdJs = escapeHtmlAdmin((lifecycle.shift && lifecycle.shift.id) || '').replace(/'/g, "\\'");
            const statusBanner = buildTraineeLifecycleBannerHtml(pub, lifecycle, false);
            const approveActionHtml = lifecycle.stage !== 'completed'
                ? `<button type="button" onclick="approveTraineeFromAdmin('${safePubId}', '${safeTrainerId}', '${safeTrainerNameJs}', '${safeDateJs}', '${safeShiftIdJs}', event)" class="btn-action btn-success" style="padding:7px 12px; font-size:0.84em; margin-top:8px;">✅ Aprobar para turnos regulares</button>`
                : '';
            orientationBox.innerHTML = `<div style="display:flex; flex-direction:column; gap:4px;">${statusBanner}${approveActionHtml}</div>`;
            orientationBox.style.display = 'block';
        } else if (pub.trainedBy || pub.trainingDate) {
            const dateTxt = pub.trainingDate ? formatSpanishDate(pub.trainingDate) : 'Fecha registrada';
            const trainerTxt = pub.trainedBy ? ` con <strong>${escapeHtmlAdmin(pub.trainedBy)}</strong>` : '';
            const noteTxt = pub.trainingNote ? `<div style="margin-top:4px; font-style:italic; color:#2d5738;">"${escapeHtmlAdmin(pub.trainingNote)}"</div>` : '';
            orientationBox.innerHTML = `
                <div style="background:#f0f9f2; border:1px solid #c3e6cb; color:#155724; padding:9px 12px; border-radius:8px; font-size:0.88em;">
                    <div>🎓 <strong>Orientación completada:</strong> ${escapeHtmlAdmin(dateTxt)}${trainerTxt}</div>
                    ${noteTxt}
                </div>
            `;
            orientationBox.style.display = 'block';
        } else {
            orientationBox.innerHTML = '';
            orientationBox.style.display = 'none';
        }
    }

    const btnToggleInactive = document.getElementById('btn-view-toggle-inactive');
    if (btnToggleInactive) {
        if (inactive) {
            btnToggleInactive.className = 'btn-action btn-success';
            btnToggleInactive.innerHTML = '<span class="material-symbols-outlined">play_circle</span> Reactivar Cuenta';
        } else {
            btnToggleInactive.className = 'btn-action btn-secondary';
            btnToggleInactive.innerHTML = '<span class="material-symbols-outlined">pause_circle</span> Hacer Inactivo';
        }
    }

    document.getElementById('view-pub-max').innerText = `${pub.maxShifts || 5} turnos`;
    document.getElementById('view-pub-partner').innerText = pub.partnerName ? `${pub.partnerName} ${pub.hardPair ? '(Estricto)' : ''}` : 'Ninguno';
    
    document.getElementById('view-pub-phone').innerText = pub.phone || '-';
    document.getElementById('view-pub-email').innerText = pub.notificationEmail || '-';
    document.getElementById('view-pub-ename').innerText = pub.emergencyName || '-';
    document.getElementById('view-pub-ephone').innerText = pub.emergencyPhone || '-';

    document.getElementById('view-pub-lastlogin').innerText = formatIsoTimestamp(pub.lastLogin);
    document.getElementById('view-pub-lastprofile').innerText = formatIsoTimestamp(pub.lastProfileChange);
    document.getElementById('view-pub-lastcancel').innerText = formatIsoTimestamp(pub.lastCancelledShift);

    document.getElementById('view-pub-shifts-count').innerText = '...';
    document.getElementById('view-pub-cancels-count').innerText = getPublisherCancelCount(pub);
    document.getElementById('view-pub-interactions-count').innerText = '...';
    document.getElementById('view-pub-history-container').innerHTML = '<p style="margin: 0; color: #666; font-size: 0.9em; text-align: center;">Cargando historial de turnos...</p>';
    
    document.getElementById('pub-view-modal').style.display = 'flex';
    await loadPublisherShiftHistory(pub);
}

async function toggleAdminPubInactiveFromView() {
    if (!currentViewId) return;
    const pub = allPublishers.find(p => p.id === currentViewId);
    if (!pub) return;
    const currentlyInactive = isPublisherInactive(pub);
    const nextInactive = !currentlyInactive;

    const confirmMsg = nextInactive
        ? `¿Deseas marcar a ${pub.firstName} ${pub.lastName || ''} como Inactivo(a)? No se le asignarán turnos en el generador automático, pero conservará sus horarios disponibles.`
        : `¿Deseas reactivar la cuenta de ${pub.firstName} ${pub.lastName || ''} para que vuelva a recibir turnos?`;
    const okText = nextInactive ? "Hacer Inactivo" : "Reactivar Cuenta";
    const okColor = nextInactive ? "#6c757d" : "#28a745";

    const ok = await showConfirm(confirmMsg, okText, okColor);
    if (!ok) return;

    try {
        const preservedMetaAbs = Array.isArray(pub._metaAbsences)
            ? pub._metaAbsences.filter(m => m && m._metaType !== 'inactive')
            : [];
        const realAbs = Array.isArray(pub.absences)
            ? pub.absences.filter(item => item && !item._metaType && item.start && item.end)
            : [];
        const newStatus = (!nextInactive && pub.status === 'Inactivo') ? 'Aprobado' : (pub.status || 'Aprobado');

        await db.collection('publishers').doc(pub.id).update({
            isInactive: nextInactive,
            status: newStatus,
            absences: [...realAbs, ...preservedMetaAbs]
        });

        pub.isInactive = nextInactive;
        pub.status = newStatus;
        pub._metaAbsences = preservedMetaAbs;

        showToast(nextInactive ? "Publicador marcado como Inactivo." : "Cuenta de publicador reactivada.");
        await loadPublishers();
        await viewPublisher(pub.id);
    } catch (err) {
        console.error("Error toggling inactive status:", err);
        showToast("Error al actualizar estado: " + err.message, "error");
    }
}

function closePubViewModal() { document.getElementById('pub-view-modal').style.display = 'none'; }

function switchToEditPub() {
    const idToEdit = currentViewId;
    if(!idToEdit) return;
    closePubViewModal();
    editPublisher(idToEdit);
}

async function openNewPublisherModal() {
    clearPublisherForm();
    await buildAdminAvailabilityForm([]);
    document.getElementById('pub-edit-modal').style.display = 'flex';
}

function closePubEditModal() { document.getElementById('pub-edit-modal').style.display = 'none'; }

function getBaseLocationName(name) {
  if (!name) return '';
  return name.trim().replace(/[\s\-_#()]*\d+\)?\s*$/, '').trim() || name.trim();
}

function getReportLocationName(name, fallback = '') {
  const base = getBaseLocationName(name);
  return base || fallback;
}

function getReportLocationKey(name) {
  return getReportLocationName(name, 'Sin ubicación').toLowerCase();
}

let allActiveLocationsCache = [];

function buildEquivalentAvailKeysMap(locationsList) {
  const groupToKeys = {};
  const keyToEquivKeys = {};
  (locationsList || []).forEach(loc => {
    const locId = loc.id;
    const baseName = getBaseLocationName(loc.name).toLowerCase();
    (loc.templates || []).forEach(t => {
      const availKey = `${locId}_${t.day}_${t.startTime}`;
      const groupKey = `${baseName}__${t.day}__${t.startTime}`;
      if (!groupToKeys[groupKey]) groupToKeys[groupKey] = [];
      if (!groupToKeys[groupKey].includes(availKey)) {
        groupToKeys[groupKey].push(availKey);
      }
    });
  });
  Object.values(groupToKeys).forEach(keysArr => {
    keysArr.forEach(k => {
      keyToEquivKeys[k] = keysArr;
    });
  });
  return keyToEquivKeys;
}

function isPubAvailableForSlot(pub, availKey, equivMap = null) {
  const pubAvail = (pub && pub.availability) || [];
  if (pubAvail.includes(availKey)) return true;
  const map = equivMap || buildEquivalentAvailKeysMap(allActiveLocationsCache);
  const equivKeys = map[availKey];
  if (equivKeys && equivKeys.length > 1) {
    return equivKeys.some(k => pubAvail.includes(k));
  }
  return false;
}

async function buildAdminAvailabilityForm(pubAvailability = []) {
  const container = document.getElementById('admin-avail-container');
  try {
    const locSnapshot = await db.collection('locations').where('isActive', '==', true).get();
    const daysOrder = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    const groupedMap = { 'Lunes': {}, 'Martes': {}, 'Miércoles': {}, 'Jueves': {}, 'Viernes': {}, 'Sábado': {}, 'Domingo': {} };
    
    allActiveLocationsCache = [];
    locSnapshot.forEach(doc => {
      const loc = doc.data();
      const locId = doc.id;
      allActiveLocationsCache.push({ ...loc, id: locId });
      const baseName = getBaseLocationName(loc.name);
      (loc.templates || []).forEach(t => {
        if (groupedMap[t.day] !== undefined) {
          const availKey = `${locId}_${t.day}_${t.startTime}`;
          const timeLabel = `${t.startTime}-${t.endTime}`;
          const slotGroupKey = `${baseName.toLowerCase()}__${t.startTime}_${t.endTime}`;
          if (!groupedMap[t.day][slotGroupKey]) {
            groupedMap[t.day][slotGroupKey] = {
              baseName: baseName,
              originalNames: [loc.name],
              time: timeLabel,
              keys: [availKey]
            };
          } else if (!groupedMap[t.day][slotGroupKey].keys.includes(availKey)) {
            groupedMap[t.day][slotGroupKey].keys.push(availKey);
            groupedMap[t.day][slotGroupKey].originalNames.push(loc.name);
          }
        }
      });
    });
    
    container.innerHTML = '';
    let hasShifts = false;
    daysOrder.forEach(day => {
      const slots = Object.values(groupedMap[day]);
      if (slots.length > 0) {
        hasShifts = true;
        slots.sort((a, b) => a.time.localeCompare(b.time) || a.baseName.localeCompare(b.baseName));
        const div = document.createElement('div'); div.className = 'admin-avail-day';
        let html = `<h5>${day}</h5>`;
        slots.forEach(s => {
          const displayName = s.keys.length > 1 ? s.baseName : s.originalNames[0];
          const isChecked = s.keys.some(k => pubAvailability.includes(k)) ? 'checked' : '';
          const combinedVal = s.keys.join(',');
          const domId = `admin-chk-${s.keys[0]}`;
          html += `<div class="admin-avail-check"><input type="checkbox" id="${domId}" class="admin-avail-checkbox" value="${combinedVal}" ${isChecked} style="width:16px; height:16px; accent-color:#5d7aa9; cursor:pointer;"><label for="${domId}" style="cursor:pointer;">${displayName} (${s.time})</label></div>`;
        });
        div.innerHTML = html; container.appendChild(div);
      }
    });
    if (!hasShifts) container.innerHTML = '<p style="text-align:center; color:#666; font-size:0.85em;">No hay ubicaciones activas en el sistema.</p>';
  } catch (error) { container.innerHTML = '<p style="color:red; font-size:0.8em;">Error al cargar disponibilidad.</p>'; }
}

function renderAbsences() {
    const list = document.getElementById('absences-list');
    list.innerHTML = '';
    currentAbsences.forEach((abs, index) => {
        list.innerHTML += `<div style="display:flex; justify-content:space-between; align-items:center; background:#f9f9f9; border:1px solid #ddd; padding:10px; border-radius:6px; font-size:0.9em;">
            <span><strong style="color:#dc3545;">✈️ Ausente:</strong> ${formatSpanishDate(abs.start)} - ${formatSpanishDate(abs.end)}</span>
            <button type="button" onclick="removeAbsence(${index})" class="btn-action btn-danger" style="padding:4px 8px;"><span class="material-symbols-outlined" style="font-size:16px;">close</span></button>
        </div>`;
    });
}
function addAbsence() {
    const s = document.getElementById('abs-start').value; const e = document.getElementById('abs-end').value;
    if(!s || !e) { showToast("Selecciona fecha de inicio y fin.", "error"); return; }
    if(s > e) { showToast("La fecha de fin no puede ser anterior al inicio.", "error"); return; }
    currentAbsences.push({start: s, end: e});
    document.getElementById('abs-start').value = ''; document.getElementById('abs-end').value = '';
    renderAbsences();
}
function removeAbsence(index) { currentAbsences.splice(index, 1); renderAbsences(); }

async function editPublisher(id) {
  const pub = allPublishers.find(p => p.id === id);
  if (!pub) return;
  document.getElementById('pub-form-title').innerText = 'Editar Publicador';
  document.getElementById('pub-id').value = pub.id;
  document.getElementById('pub-firstname').value = pub.firstName || '';
  document.getElementById('pub-lastname').value = pub.lastName || '';
  document.getElementById('pub-gender').value = pub.gender || 'H';
  document.getElementById('pub-status').value = isPublisherInactive(pub) ? 'Inactivo' : (pub.status || 'Aprobado');
  document.getElementById('pub-istrainer').checked = pub.isTrainer || false;
  document.getElementById('pub-ismanager').checked = pub.isShiftManager || false;
  document.getElementById('pub-max').value = pub.maxShifts || '5';
  const partnerSelect = document.getElementById('pub-partner');
  if (partnerSelect) {
    Array.from(partnerSelect.options).forEach(opt => {
      opt.disabled = Boolean(opt.value && opt.value === pub.id);
    });
  }
  const safePartner = (pub.partner && pub.partner !== pub.id) ? pub.partner : '';
  document.getElementById('pub-partner').value = safePartner;
  document.getElementById('pub-hardpair-container').style.display = safePartner ? 'flex' : 'none';
  document.getElementById('pub-hardpair').checked = safePartner ? (pub.hardPair || false) : false;
  
  document.getElementById('pub-phone').value = pub.phone || '';
  document.getElementById('pub-email').value = pub.notificationEmail || '';
  document.getElementById('pub-email-notif-container').style.display = pub.notificationEmail ? 'flex' : 'none';
  document.getElementById('pub-email-notif').checked = pub.emailNotificationsEnabled || false;
  document.getElementById('pub-emerg-name').value = pub.emergencyName || '';
  document.getElementById('pub-emerg-phone').value = pub.emergencyPhone || '';

  await buildAdminAvailabilityForm(pub.availability || []);
  currentAbsences = (pub.absences || []).filter(item => item && !item._metaType && item.start && item.end);
  renderAbsences();
  currentEditPhotoUrl = pub.photoUrl || '';
  renderAdminPubPhotoPreview();

  document.getElementById('btn-delete-pub').style.display = 'inline-flex';
  
  const userQuery = await db.collection('users').where('publisherId', '==', id).get();
  if (!userQuery.empty) {
     const userDoc = userQuery.docs[0];
     currentLinkedUserDocId = userDoc.id;
     const userData = userDoc.data();
     document.getElementById('pub-username').value = userData.username || '';
     document.getElementById('pub-password').value = '';
     document.getElementById('pub-username').disabled = true;
     document.getElementById('pub-password').disabled = false; // Enabled for resetting
     document.getElementById('pub-role').value = userData.role || 'user';
     document.getElementById('pub-password').placeholder = "Nueva contraseña";
     document.getElementById('account-status-msg').innerText = "✅ Este publicador ya tiene cuenta vinculada.";
     document.getElementById('btn-unlink').style.display = 'inline-flex';
     document.getElementById('btn-reset-pw').style.display = 'block';
     const welcomeContainer = document.getElementById('pub-welcome-send-container');
     if (welcomeContainer) welcomeContainer.style.display = 'none';
     const sendWelcomeCb = document.getElementById('pub-send-welcome');
     if (sendWelcomeCb) sendWelcomeCb.checked = false;
     welcomeSendCheckboxManuallyTouched = false;
  } else {
     currentLinkedUserDocId = null;
     document.getElementById('pub-username').value = '';
     document.getElementById('pub-password').value = '';
     document.getElementById('pub-username').disabled = false;
     document.getElementById('pub-password').disabled = false;
     document.getElementById('pub-role').value = 'user';
     document.getElementById('pub-password').placeholder = "Mínimo 6 caracteres";
     document.getElementById('account-status-msg').innerText = "Opcional al crear un usuario nuevo.";
     document.getElementById('btn-unlink').style.display = 'none';
     document.getElementById('btn-reset-pw').style.display = 'none';
     const welcomeContainer = document.getElementById('pub-welcome-send-container');
     if (welcomeContainer) welcomeContainer.style.display = 'block';
     const sendWelcomeCb = document.getElementById('pub-send-welcome');
     if (sendWelcomeCb) sendWelcomeCb.checked = false;
     welcomeSendCheckboxManuallyTouched = false;
     updatePubWelcomeSendUi();
  }
  
  document.getElementById('pub-edit-modal').style.display = 'flex';
}

async function savePublisher() {
  const id = document.getElementById('pub-id').value;
  const firstName = document.getElementById('pub-firstname').value.trim();
  const lastName = document.getElementById('pub-lastname').value.trim();
  const gender = document.getElementById('pub-gender').value;
  let partnerId = document.getElementById('pub-partner').value;
  let hardPair = document.getElementById('pub-hardpair').checked;
  if (id && partnerId === id) {
    partnerId = '';
    hardPair = false;
  }
  const rawStatusSelect = document.getElementById('pub-status').value;
  const isTrainer = document.getElementById('pub-istrainer').checked;
  const isShiftManager = document.getElementById('pub-ismanager').checked;
  const maxShifts = parseInt(document.getElementById('pub-max').value) || 5;
  const phone = document.getElementById('pub-phone').value.trim();
  const notificationEmail = document.getElementById('pub-email').value.trim();
  const emergencyName = document.getElementById('pub-emerg-name').value.trim();
  const emergencyPhone = document.getElementById('pub-emerg-phone').value.trim();
  const emailNotificationsEnabled = document.getElementById('pub-email-notif').checked;
  const availSet = new Set();
  document.querySelectorAll('.admin-avail-checkbox:checked').forEach(cb => {
    cb.value.split(',').forEach(k => { if (k.trim()) availSet.add(k.trim()); });
  });
  const availability = Array.from(availSet);

  const phoneRegex = /^\+\d+$/;
  if (phone && !phoneRegex.test(phone.replace(/\s/g, ''))) { showToast("El teléfono debe incluir el código de país (ej. +595)", "error"); return; }
  if (emergencyPhone && !phoneRegex.test(emergencyPhone.replace(/\s/g, ''))) { showToast("El tel. de emergencia debe incluir el código de país (ej. +595)", "error"); return; }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (notificationEmail && !emailRegex.test(notificationEmail)) { showToast("El correo electrónico ingresado no es válido.", "error"); return; }

  const username = document.getElementById('pub-username').value.trim();
  const password = document.getElementById('pub-password').value;
  const role = document.getElementById('pub-role').value;
  const usernameIsDisabled = document.getElementById('pub-username').disabled;
  const welcomeContainer = document.getElementById('pub-welcome-send-container');
  const welcomeBoxVisible = Boolean(welcomeContainer && welcomeContainer.style.display !== 'none');
  const shouldSendWelcome = Boolean(document.getElementById('pub-send-welcome')?.checked) && welcomeBoxVisible;
  
  if (!firstName || !lastName) { showToast('El nombre y apellido son obligatorios.', 'error'); return; }

  const email = username ? username.toLowerCase().replace(/\s+/g, '') + '@ppam.app' : '';
  if ((email && password && !usernameIsDisabled) && password.length < 6) {
    showToast('Contraseña requiere 6+ caracteres.', 'error');
    return;
  }
  let partnerName = "";
  if (partnerId) { const pObj = allPublishers.find(p => p.id === partnerId); if (pObj) partnerName = `${pObj.firstName} ${pObj.lastName}`; }

  const existingPub = id ? allPublishers.find(p => p.id === id) : null;
  const preservedMetaAbs = existingPub && Array.isArray(existingPub._metaAbsences)
    ? existingPub._metaAbsences.filter(m => m && m._metaType !== 'photo' && m._metaType !== 'inactive')
    : [];
  const absencesToSave = [...currentAbsences, ...preservedMetaAbs];

  const isInactive = rawStatusSelect === 'Inactivo';
  const status = isInactive
    ? ((existingPub && existingPub.status && existingPub.status !== 'Inactivo') ? existingPub.status : 'Aprobado')
    : rawStatusSelect;
  
  const pubData = { firstName, lastName, gender, status, isInactive, isTrainer, isShiftManager, partner: partnerId, partnerName, hardPair, maxShifts, phone, notificationEmail, emailNotificationsEnabled, emergencyName, emergencyPhone, availability, absences: absencesToSave, photoUrl: currentEditPhotoUrl || '' };

  let savedPubId = id;
  let credentialsCreated = false;

  try {
    if (id) {
      await db.collection('publishers').doc(id).update(pubData);
      if (email && password && !usernameIsDisabled) {
        const userCred = await secondaryAuth.createUserWithEmailAndPassword(email, password);
        await db.collection('users').doc(userCred.user.uid).set({ publisherId: id, role: role, username: username, requirePasswordChange: false });
        await secondaryAuth.signOut();
        credentialsCreated = true;
      } else if (currentLinkedUserDocId) {
        await db.collection('users').doc(currentLinkedUserDocId).update({ role: role });
      }
      if (!shouldSendWelcome) showToast('Publicador actualizado exitosamente.');
    } else {
      const newPubRef = await db.collection('publishers').add(pubData);
      savedPubId = newPubRef.id;
      // Record created ID immediately so if Auth creation fails, a retry updates instead of duplicating
      document.getElementById('pub-id').value = newPubRef.id;
      document.getElementById('btn-delete-pub').style.display = 'inline-flex';
      if (email && password) {
        const userCred = await secondaryAuth.createUserWithEmailAndPassword(email, password);
        await db.collection('users').doc(userCred.user.uid).set({ publisherId: newPubRef.id, role: role, username: username, requirePasswordChange: false });
        await secondaryAuth.signOut();
        credentialsCreated = true;
      }
      if (!shouldSendWelcome) showToast('Publicador creado exitosamente.');
    }
    closePubEditModal();
    setTimeout(() => { loadPublishers(); }, 500);

    if (shouldSendWelcome) {
      const welcomeCfg = await ensureWelcomeEmailSettingsLoaded();
      if (welcomeCfg.enabled === false) {
        showToast(id ? 'Publicador actualizado exitosamente.' : 'Publicador creado exitosamente.');
        return;
      }
      const welcomeUsername = credentialsCreated ? username : '';
      const welcomePassword = credentialsCreated ? password : '';

      if (notificationEmail) {
        if (typeof firebase.functions === 'function') {
          try {
            const sendWelcomeEmailFn = firebase.functions().httpsCallable('sendWelcomeEmail');
            const res = await sendWelcomeEmailFn({
              publisherId: savedPubId,
              recipientEmail: notificationEmail,
              firstName,
              lastName,
              username: welcomeUsername,
              password: welcomePassword
            });
            if (res && res.data && res.data.sent) {
              showToast(`Publicador guardado y correo de bienvenida enviado a ${notificationEmail}.`);
            } else {
              showToast('Publicador guardado, pero no se pudo enviar el correo. Puedes enviarlo por WhatsApp.', 'info');
              openWelcomeWhatsAppModal({
                firstName,
                lastName,
                phone,
                username: welcomeUsername,
                password: welcomePassword,
                reason: 'email_failed',
                bodyHtml: welcomeCfg.bodyHtml
              });
            }
          } catch (fnErr) {
            console.warn('Welcome email callable failed:', fnErr);
            showToast('Publicador guardado, pero falló el envío del correo. Puedes enviarlo por WhatsApp.', 'info');
            openWelcomeWhatsAppModal({
              firstName,
              lastName,
              phone,
              username: welcomeUsername,
              password: welcomePassword,
              reason: 'email_failed',
              bodyHtml: welcomeCfg.bodyHtml
            });
          }
        } else {
          showToast('Publicador guardado. Servicio de correo no disponible; usa WhatsApp.', 'info');
          openWelcomeWhatsAppModal({
            firstName,
            lastName,
            phone,
            username: welcomeUsername,
            password: welcomePassword,
            reason: 'email_failed',
            bodyHtml: welcomeCfg.bodyHtml
          });
        }
      } else {
        showToast('Publicador guardado. Sin correo: puedes enviar la bienvenida por WhatsApp.', 'info');
        openWelcomeWhatsAppModal({
          firstName,
          lastName,
          phone,
          username: welcomeUsername,
          password: welcomePassword,
          reason: 'no_email',
          bodyHtml: welcomeCfg.bodyHtml
        });
      }
    }
  } catch (error) { showToast('Error: ' + error.message, 'error'); }
}

async function unlinkAccount() {
  if (!currentLinkedUserDocId) return;
  const isConfirmed = await showConfirm("¿Estás seguro de desvincular esta cuenta? Esto borrará su acceso actual.", "Sí, Desvincular");
  if (!isConfirmed) return;
  try {
      const oldUid = currentLinkedUserDocId;
      let authDeleted = false;
      try {
        if (typeof firebase.functions === 'function') {
          const deleteUserAccount = firebase.functions().httpsCallable('deleteUserAccount');
          await deleteUserAccount({ uid: oldUid });
          authDeleted = true;
        }
      } catch (authErr) {
        console.warn("Could not delete old Auth account while unlinking:", authErr);
      }
      await db.collection('users').doc(oldUid).delete();
      showToast("Cuenta desvinculada. Asigna nuevos datos y haz clic en Guardar.", "info");
      currentLinkedUserDocId = null;
      document.getElementById('pub-username').disabled = false;
      document.getElementById('pub-password').disabled = false;
      if (!authDeleted) {
        document.getElementById('pub-username').value = document.getElementById('pub-username').value + '2';
      }
      document.getElementById('pub-password').placeholder = "Ingresa contraseña temporal";
      document.getElementById('account-status-msg').innerText = "⚠️ Cuenta desvinculada. Crea los nuevos datos de acceso.";
      document.getElementById('btn-unlink').style.display = 'none';
      const resetBtn = document.getElementById('btn-reset-pw');
      if (resetBtn) resetBtn.style.display = 'none';
  } catch(e) { showToast("Error al desvincular.", "error"); }
}

async function deletePublisher() {
  const id = document.getElementById('pub-id').value;
  if (!id) return;
  const isConfirmed = await showConfirm("¿Estás seguro de eliminar este publicador de la congregación?", "Eliminar Publicador");
  if (!isConfirmed) return;
  try {
    // Find the linked user document to get the UID for Auth deletion
    const userQuery = await db.collection('users').where('publisherId', '==', id).get();
    let authUid = null;
    let userDocId = null;
    
    if (!userQuery.empty) {
        userDocId = userQuery.docs[0].id;
        authUid = userDocId; // The user doc ID is always the Auth UID
    }

    // 1. If an Auth account exists, delete it via Cloud Function first
    if (authUid) {
        const deleteUserAccount = firebase.functions().httpsCallable('deleteUserAccount');
        await deleteUserAccount({ uid: authUid });
    }

    // 2. Delete the user document
    if (userDocId) {
        await db.collection('users').doc(userDocId).delete();
    }

    // 3. Delete the publisher document
    await db.collection('publishers').doc(id).delete();
    
    showToast("Publicador y cuenta de acceso eliminados.");
    closePubEditModal();
    loadPublishers();
  } catch (error) { 
      showToast("Error al eliminar: " + error.message, "error"); 
      console.error(error);
  }
}

function clearPublisherForm() {
  document.getElementById('pub-form-title').innerText = 'Nuevo Publicador';
  document.getElementById('pub-id').value = '';
  document.getElementById('pub-firstname').value = '';
  document.getElementById('pub-lastname').value = '';
  document.getElementById('pub-gender').value = 'H';
  document.getElementById('pub-status').value = 'Aprobado';
  document.getElementById('pub-istrainer').checked = false;
  document.getElementById('pub-ismanager').checked = false;
  document.getElementById('pub-max').value = '5';
  const partnerSelect = document.getElementById('pub-partner');
  if (partnerSelect) {
    Array.from(partnerSelect.options).forEach(opt => { opt.disabled = false; });
  }
  document.getElementById('pub-partner').value = '';
  document.getElementById('pub-hardpair-container').style.display = 'none';
  document.getElementById('pub-hardpair').checked = false;
  document.getElementById('pub-phone').value = '';
  document.getElementById('pub-email').value = '';
  document.getElementById('pub-email-notif-container').style.display = 'none';
  document.getElementById('pub-email-notif').checked = false;
  document.getElementById('pub-emerg-name').value = '';
  document.getElementById('pub-emerg-phone').value = '';
  document.getElementById('pub-username').value = '';
  document.getElementById('pub-password').value = '';
  document.getElementById('pub-username').disabled = false;
  document.getElementById('pub-password').disabled = false;
  document.getElementById('pub-role').value = 'user';
  document.getElementById('pub-role').disabled = false;
  document.getElementById('pub-password').placeholder = "Mínimo 6 caracteres";
  document.getElementById('btn-delete-pub').style.display = 'none';
  document.getElementById('btn-unlink').style.display = 'none';
  const resetBtn = document.getElementById('btn-reset-pw');
  if (resetBtn) resetBtn.style.display = 'none';
  currentLinkedUserDocId = null;
  currentAbsences = [];
  renderAbsences();
  currentEditPhotoUrl = '';
  renderAdminPubPhotoPreview();
  document.getElementById('account-status-msg').innerText = "Opcional al crear un usuario nuevo.";
  const welcomeContainer = document.getElementById('pub-welcome-send-container');
  if (welcomeContainer) welcomeContainer.style.display = 'block';
  const sendWelcomeCb = document.getElementById('pub-send-welcome');
  if (sendWelcomeCb) sendWelcomeCb.checked = false;
  welcomeSendCheckboxManuallyTouched = false;
  updatePubWelcomeSendUi();
}

function filterPublishers() {
  const input = (document.getElementById('pub-search')?.value || '').toLowerCase();
  const statusFilter = document.getElementById('pub-status-filter')?.value || 'all';
  const cards = document.querySelectorAll('#publishers-list .pub-card');
  cards.forEach(c => {
    const nameEl = c.querySelector('.pub-name');
    const matchesName = !nameEl || nameEl.innerText.toLowerCase().includes(input);
    const pubStatus = c.dataset.pubStatus || 'active';
    const matchesStatus = statusFilter === 'all' || pubStatus === statusFilter;
    c.style.display = (matchesName && matchesStatus) ? 'flex' : 'none';
  });
}

// ==========================================
// TAB 2: LOCATIONS (QUICK BUILDER FIX)
// ==========================================

async function loadLocations() {
  const listDiv = document.getElementById('locations-list');
  listDiv.innerHTML = '<p style="color:#666; text-align:center;">Cargando ubicaciones...</p>';
  try {
    const snapshot = await db.collection('locations').get();
    if (snapshot.empty) { listDiv.innerHTML = '<p style="color:#666; text-align:center;">No hay ubicaciones registradas.</p>'; return; }
    listDiv.innerHTML = '';
    const generatorLocsDiv = document.getElementById('generator-locations');
    if (generatorLocsDiv) generatorLocsDiv.innerHTML = '';
    allActiveLocationsCache = [];
    
    snapshot.forEach(doc => {
      const loc = doc.data();
      if (loc.isActive !== false) {
        allActiveLocationsCache.push({ ...loc, id: doc.id });
      }
      const card = document.createElement('div');
      card.className = 'pub-card';
      const shiftsSummary = (loc.templates || []).map(t => `${t.day} ${t.startTime}-${t.endTime}`).join(', ');
      const statusBadge = loc.isActive !== false ? '<span class="badge-green">Activa</span>' : '<span class="badge-gray">Inactiva</span>';
      card.innerHTML = `
        <div><h4 style="margin:0 0 5px 0; display:flex; align-items:center; gap:5px;"><span class="material-symbols-outlined" style="color:#dc3545;">location_on</span> ${loc.name} <span style="font-size:0.8em; color:#666; font-weight:normal;">(Cap: ${loc.capacity})</span> ${statusBadge}</h4>
        <p style="margin:0; font-size:0.85em; color:#666; margin-left: 30px;">Turnos: ${shiftsSummary || 'Ninguno'}</p></div>
        <button onclick='editLocation("${doc.id}")' class="btn-action btn-primary">Editar</button>
      `;
      listDiv.appendChild(card);
      
      // Populate Generator Checkboxes for active locations
      if (loc.isActive !== false && generatorLocsDiv) {
          const cbDiv = document.createElement('div');
          cbDiv.style.cssText = "display:flex; align-items:center; gap:5px;";
          cbDiv.innerHTML = `
            <input type="checkbox" id="gen-loc-${doc.id}" value="${doc.id}" checked>
            <label for="gen-loc-${doc.id}" style="font-weight:bold; cursor:pointer;">${loc.name}</label>
          `;
          generatorLocsDiv.appendChild(cbDiv);
      }
    });
    
    if(generatorLocsDiv && generatorLocsDiv.innerHTML === '') {
        generatorLocsDiv.innerHTML = '<p style="color:#dc3545; font-size:0.9em; margin:0;">No hay ubicaciones activas disponibles.</p>';
    }
  } catch (error) { listDiv.innerHTML = '<p style="color:#dc3545; text-align:center;">Error al cargar ubicaciones.</p>'; }
}

function openLocationModal() {
  if(!quillEditor) initQuill();
  document.getElementById('location-modal').style.display = 'flex';
  document.getElementById('loc-id').value = ''; document.getElementById('loc-name').value = ''; 
  document.getElementById('loc-capacity').value = '2'; document.getElementById('loc-status').value = 'true';
  document.getElementById('loc-maps-url').value = '';
  document.getElementById('loc-req-manager').checked = false;
  document.getElementById('loc-modal-title').innerText = 'Nueva Ubicación';
  document.getElementById('btn-delete-loc').style.display = 'none';
  document.getElementById('shifts-container').innerHTML = '';
  if (quillEditor) quillEditor.root.innerHTML = '';
}
function closeLocationModal() { document.getElementById('location-modal').style.display = 'none'; }

function executeQuickBuild() {
    const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    const startStr = document.getElementById('qb-start').value;
    const endStr = document.getElementById('qb-end').value;
    const durHours = parseFloat(document.getElementById('qb-duration').value);
    
    if(!startStr || !endStr || !Number.isFinite(durHours) || durHours <= 0) {
        showToast("Ingresa un horario y una duración válida mayor a 0.", "error");
        return;
    }
    
    const selectedDays = days.filter(d => document.getElementById('qb-' + d).checked);
    if(selectedDays.length === 0) { showToast("Selecciona al menos un día.", "error"); return; }
    
    const [startH, startM] = startStr.split(':').map(Number);
    const [endH, endM] = endStr.split(':').map(Number);
    let startMinTotal = startH * 60 + startM;
    const endMinTotal = endH * 60 + endM;
    const durMins = Math.floor(durHours * 60);

    if (durMins < 1 || isNaN(startMinTotal) || isNaN(endMinTotal) || startMinTotal >= endMinTotal) {
        showToast("Verifica que la hora de inicio sea menor a la hora de fin y la duración sea al menos 1 minuto.", "error");
        return;
    }
    
    let generatedCount = 0;
    selectedDays.forEach(day => {
        let currentMins = startMinTotal;
        while(currentMins + durMins <= endMinTotal) {
            const sh = String(Math.floor(currentMins / 60)).padStart(2, '0');
            const sm = String(currentMins % 60).padStart(2, '0');
            const eh = String(Math.floor((currentMins + durMins) / 60)).padStart(2, '0');
            const em = String((currentMins + durMins) % 60).padStart(2, '0');
            addShiftRow(day, `${sh}:${sm}`, `${eh}:${em}`);
            currentMins += durMins;
            generatedCount++;
        }
    });
    showToast(`Se agregaron ${generatedCount} turnos a la lista.`);
}

function addShiftRow(day = 'Lunes', start = '08:00', end = '10:00') {
  const container = document.getElementById('shifts-container');
  const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const row = document.createElement('div'); row.style.cssText = "display:flex; gap:10px; margin-bottom:10px; align-items:center;";
  row.className = 'shift-row';
  let options = days.map(d => `<option value="${d}" ${d === day ? 'selected' : ''}>${d}</option>`).join('');
  row.innerHTML = `<select class="shift-day form-group" style="margin:0; flex:2; padding:10px;">${options}</select><input type="time" class="shift-start form-group" value="${start}" style="margin:0; flex:1; padding:10px;"><input type="time" class="shift-end form-group" value="${end}" style="margin:0; flex:1; padding:10px;"><button type="button" onclick="this.parentElement.remove()" class="btn-action btn-danger" style="margin:0; padding:10px;"><span class="material-symbols-outlined" style="font-size:18px;">delete</span></button>`;
  container.appendChild(row);
}

async function saveLocation() {
  const id = document.getElementById('loc-id').value;
  const name = document.getElementById('loc-name').value.trim();
  const capacity = parseInt(document.getElementById('loc-capacity').value) || 2;
  const isActive = document.getElementById('loc-status').value === 'true';
  const requiresManager = document.getElementById('loc-req-manager').checked;
  const mapsUrl = document.getElementById('loc-maps-url').value.trim();
  const infoHtml = quillEditor ? quillEditor.root.innerHTML.trim() : "";
  
  if (!name) { showToast("El nombre es obligatorio", "error"); return; }
  
  const templates = [];
  document.querySelectorAll('.shift-row').forEach(row => { templates.push({ day: row.querySelector('.shift-day').value, startTime: row.querySelector('.shift-start').value, endTime: row.querySelector('.shift-end').value }); });
  
  const locationData = { name, capacity, isActive, requiresManager, mapsUrl, infoHtml, templates };
  try {
    let savedLocId = id;
    if (id) {
      await db.collection('locations').doc(id).update(locationData);
    } else {
      const addedRef = await db.collection('locations').add(locationData);
      savedLocId = addedRef.id;
    }
    if (savedLocId) {
      const info = { id: savedLocId, requiresManager };
      draftLocMapCache[savedLocId] = info;
      draftLocMapCache[name] = info;
    }
    showToast("Ubicación guardada.");
    closeLocationModal(); loadLocations();
  } catch (error) { showToast('Error: ' + error.message, "error"); }
}

async function editLocation(id) {
  openLocationModal();
  document.getElementById('loc-modal-title').innerText = 'Editar Ubicación';
  document.getElementById('loc-id').value = id;
  document.getElementById('btn-delete-loc').style.display = 'inline-flex';
  try {
    const doc = await db.collection('locations').doc(id).get();
    const loc = doc.data();
    document.getElementById('loc-name').value = loc.name; 
    document.getElementById('loc-capacity').value = loc.capacity;
    document.getElementById('loc-status').value = loc.isActive !== false ? 'true' : 'false';
    document.getElementById('loc-maps-url').value = loc.mapsUrl || '';
    if (quillEditor && loc.infoHtml) {
        quillEditor.clipboard.dangerouslyPasteHTML(loc.infoHtml);
    }
    document.getElementById('loc-req-manager').checked = loc.requiresManager || false;
    if (loc.templates && loc.templates.length > 0) loc.templates.forEach(t => addShiftRow(t.day, t.startTime, t.endTime));
  } catch (error) { showToast('Error al cargar ubicación.', "error"); }
}

async function deleteLocation() {
  const id = document.getElementById('loc-id').value;
  const isConfirmed = await showConfirm("¿Estás seguro de eliminar esta ubicación y sus turnos de plantilla?", "Eliminar Ubicación");
  if (!isConfirmed) return;
  await db.collection('locations').doc(id).delete();
  showToast("Ubicación eliminada.");
  closeLocationModal(); loadLocations();
}

// ==========================================
// TAB 3: GENERATOR (ABSENCE/TRAINEE LOGIC)
// ==========================================
var draftSchedule = [];

async function checkMonthStatus() {
    const startInput = document.getElementById('gen-start-date');
    const endInput = document.getElementById('gen-end-date');
    if (startInput && endInput && !startInput.value && !endInput.value) {
        setGeneratorDatePreset('next_month', true);
    }
    await loadAdminDayManagers();
    await loadPublishedMonthsList();
}

function setGeneratorDatePreset(preset, silent = false) {
    const startInput = document.getElementById('gen-start-date');
    const endInput = document.getElementById('gen-end-date');
    if (!startInput || !endInput) return;

    const now = new Date();
    let startObj, endObj, label;

    if (preset === 'current_month') {
        startObj = new Date(now.getFullYear(), now.getMonth(), 1);
        endObj = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        label = 'Mes actual seleccionado';
    } else if (preset === 'next_15_days') {
        startObj = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        endObj = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 15);
        label = 'Próximos 15 días seleccionados';
    } else {
        // Default: next_month
        startObj = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        endObj = new Date(now.getFullYear(), now.getMonth() + 2, 0);
        label = 'Próximo mes seleccionado';
    }

    startInput.value = formatDate(startObj);
    endInput.value = formatDate(endObj);
    if (!silent) {
        showToast(`${label}: ${formatSpanishDate(startInput.value)} al ${formatSpanishDate(endInput.value)}`, 'info');
    }
}

function toggleAllGeneratorLocations() {
    const checkboxes = Array.from(document.querySelectorAll('#generator-locations input[type="checkbox"]'));
    if (checkboxes.length === 0) return;
    const allChecked = checkboxes.every(cb => cb.checked);
    checkboxes.forEach(cb => { cb.checked = !allChecked; });
}
window.setGeneratorDatePreset = setGeneratorDatePreset;
window.toggleAllGeneratorLocations = toggleAllGeneratorLocations;

async function loadPublishedMonthsList() {
    const select = document.getElementById('gen-month');
    if (!select) return;

    select.innerHTML = '<option value="">Cargando meses publicados...</option>';
    select.disabled = true;

    try {
        // Query to find distinct months that have shifts. Since we can't do distinct in Firestore easily, 
        // we'll fetch all shifts or group them if there's a tracker. Alternatively, we just query limits.
        // For efficiency, we will assume a reasonable window or fetch active shifts.
        const shiftsSnap = await db.collection('shifts').orderBy('date', 'desc').get();
        const monthsSet = new Set();
        
        shiftsSnap.forEach(doc => {
            const dateStr = doc.data().date; // YYYY-MM-DD
            if (dateStr) {
                monthsSet.add(dateStr.substring(0, 7)); // YYYY-MM
            }
        });

        const monthsArray = Array.from(monthsSet).sort().reverse();
        
        select.innerHTML = '';
        if (monthsArray.length === 0) {
            select.innerHTML = '<option value="">Ningún mes publicado</option>';
        } else {
            const monthNames = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
            monthsArray.forEach(m => {
                const [yyyy, mm] = m.split('-');
                const name = `${monthNames[parseInt(mm)-1]} ${yyyy}`;
                select.innerHTML += `<option value="${m}">${name}</option>`;
            });
        }
    } catch (e) {
        select.innerHTML = '<option value="">Error cargando meses</option>';
        console.error(e);
    } finally {
        select.disabled = false;
    }
}

async function loadAdminDayManagers() {
    const container = document.getElementById('day-managers-container');
    container.innerHTML = '<p style="color:#666; font-size:0.85em;">Cargando encargados del día...</p>';
    try {
        const settingsDoc = await db.collection('settings').doc('dayManagers').get();
        const settings = settingsDoc.exists ? settingsDoc.data() : {};
        
        let pubOptions = `<option value="">Ninguno</option>`;
        const sortedPubs = [...allPublishers].sort((a,b) => (a.firstName || '').localeCompare(b.firstName || ''));
        sortedPubs.forEach(p => pubOptions += `<option value="${p.id}">${p.firstName} ${p.lastName}</option>`);

        const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
        container.innerHTML = '';
        
        days.forEach(day => {
            const currentId = settings[day] || '';
            const div = document.createElement('div');
            div.style.cssText = 'flex: 1; min-width: 120px; background: white; padding: 10px; border: 1px solid #eaeaea; border-radius: 8px;';
            div.innerHTML = `
                <label style="display:block; font-size:0.85em; color:#5d7aa9; font-weight:bold; margin-bottom:5px;">${day}</label>
                <select id="day-manager-${day}" style="width:100%; padding:8px; border:1px solid #ccc; border-radius:4px; font-size:0.9em;">
                    ${pubOptions}
                </select>
            `;
            container.appendChild(div);
            document.getElementById(`day-manager-${day}`).value = currentId;
        });
    } catch(e) { container.innerHTML = '<p style="color:red;">Error al cargar encargados del día.</p>'; }
}

async function saveDayManagers() {
    const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    const data = {};
    days.forEach(day => {
        data[day] = document.getElementById(`day-manager-${day}`).value;
    });
    
    try {
        await db.collection('settings').doc('dayManagers').set(data, {merge: true});
        showToast('Encargados del día guardados exitosamente.');
    } catch(e) {
        showToast('Error al guardar encargados.', 'error');
    }
}

async function generateDraft() {
  const btn = document.getElementById('btn-gen-draft');
  btn.innerHTML = `<span class="material-symbols-outlined">hourglass_empty</span> Calculando...`; btn.disabled = true;

  try {
    const startDateStr = document.getElementById('gen-start-date').value;
    const endDateStr = document.getElementById('gen-end-date').value;
    
    if (!startDateStr || !endDateStr) {
        showToast("Selecciona la fecha de inicio y fin.", "error");
        btn.innerHTML = `<span class="material-symbols-outlined">magic_button</span> Añadir al Borrador`; btn.disabled = false;
        return;
    }
    
    const startDate = new Date(startDateStr + 'T00:00:00');
    const endDate = new Date(endDateStr + 'T00:00:00');
    
    if (startDate > endDate) {
        showToast("La fecha de inicio no puede ser mayor a la de fin.", "error");
        btn.innerHTML = `<span class="material-symbols-outlined">magic_button</span> Añadir al Borrador`; btn.disabled = false;
        return;
    }

    // Get selected locations
    const selectedLocIds = [];
    document.querySelectorAll('#generator-locations input[type="checkbox"]:checked').forEach(cb => {
        selectedLocIds.push(cb.value);
    });
    
    if (selectedLocIds.length === 0) {
        showToast("Selecciona al menos una ubicación.", "error");
        btn.innerHTML = `<span class="material-symbols-outlined">magic_button</span> Añadir al Borrador`; btn.disabled = false;
        return;
    }

    const locsSnap = await db.collection('locations').where('isActive', '==', true).get();
    const locations = [];
    const allActiveLocs = [];
    locsSnap.forEach(d => { 
        let l = d.data(); l.id = d.id;
        allActiveLocs.push(l);
        if(selectedLocIds.includes(d.id)) {
            locations.push(l); 
        }
    });
    allActiveLocationsCache = allActiveLocs;
    const equivAvailMap = buildEquivalentAvailKeysMap(allActiveLocs);

    const allowSoloFallback = document.getElementById('gen-allow-solo') ? document.getElementById('gen-allow-solo').checked : true;

    function isAbsent(pub, dateString) {
        if (!pub || !pub.absences) return false;
        return pub.absences.some(abs => dateString >= abs.start && dateString <= abs.end);
    }

    function isPreferredPartner(pubA, pubB) {
        if (!pubA || !pubB) return false;
        return pubA.partner === pubB.id || pubB.partner === pubA.id;
    }

    // Seed trackers from existing draftSchedule + already-published shifts so batch generation respects monthly limits & existing assignments
    let assignedCounts = {};
    let assignedDates = {};
    let pairCounts = {};
    const existingShiftKeys = new Set();

    function getMonthKey(dateString) {
        return String(dateString || '').substring(0, 7);
    }
    function getMonthlyCount(pubId, dateString) {
        return assignedCounts[`${pubId}_${getMonthKey(dateString)}`] || 0;
    }
    function incrementMonthlyCount(pubId, dateString) {
        const key = `${pubId}_${getMonthKey(dateString)}`;
        assignedCounts[key] = (assignedCounts[key] || 0) + 1;
    }
    function getPairKey(idA, idB) {
        return idA < idB ? `${idA}_${idB}` : `${idB}_${idA}`;
    }
    function getPairCount(idA, idB) {
        return pairCounts[getPairKey(idA, idB)] || 0;
    }
    function recordPair(idA, idB) {
        if (!idA || !idB || idA === "Disponible" || idB === "Disponible") return;
        const key = getPairKey(idA, idB);
        pairCounts[key] = (pairCounts[key] || 0) + 1;
    }
    function assignPublisherToTask(task, pub) {
        task.assigned.push(pub);
        incrementMonthlyCount(pub.id, task.dateString);
        if (!assignedDates[pub.id]) assignedDates[pub.id] = new Set();
        assignedDates[pub.id].add(task.dateString);
        // If this completes a pair on the shift, record the pair history
        if (task.assigned.length % 2 === 0) {
            const prevPub = task.assigned[task.assigned.length - 2];
            if (prevPub && prevPub.id && prevPub.id !== "Disponible") {
                recordPair(prevPub.id, pub.id);
            }
        }
    }

    const draftDocIds = new Set();
    if (Array.isArray(draftSchedule)) {
        draftSchedule.forEach(s => {
            if (s.docId) draftDocIds.add(s.docId);
            existingShiftKeys.add(`${s.dateString}_${s.locationId}_${s.time}`);
            const validPubs = (s.assigned || []).filter(p => p && p.id && p.id !== "Disponible");
            validPubs.forEach(p => {
                incrementMonthlyCount(p.id, s.dateString);
                if (!assignedDates[p.id]) assignedDates[p.id] = new Set();
                assignedDates[p.id].add(s.dateString);
            });
            for (let i = 0; i + 1 < validPubs.length; i += 2) {
                recordPair(validPubs[i].id, validPubs[i + 1].id);
            }
        });
    }

    // Seed from published shifts covering the same month(s) and adjacent boundary days
    const prevBoundary = new Date(startDate); prevBoundary.setDate(prevBoundary.getDate() - 1);
    const nextBoundary = new Date(endDate); nextBoundary.setDate(nextBoundary.getDate() + 1);
    const minQueryDate = [`${startDateStr.substring(0, 7)}-01`, formatDate(prevBoundary)].sort()[0];
    const maxQueryDate = [`${endDateStr.substring(0, 7)}-31`, formatDate(nextBoundary)].sort().reverse()[0];
    const publishedSnap = await db.collection('shifts')
        .where('date', '>=', minQueryDate)
        .where('date', '<=', maxQueryDate)
        .get();
    publishedSnap.forEach(doc => {
        if (draftDocIds.has(doc.id)) return; // Already represented in draftSchedule
        const s = doc.data();
        if (!s || !s.date) return;
        existingShiftKeys.add(`${s.date}_${s.locationId}_${s.time}`);
        const validPubIds = (s.participants || []).filter(uid => uid && uid !== "Disponible");
        validPubIds.forEach(uid => {
            incrementMonthlyCount(uid, s.date);
            if (!assignedDates[uid]) assignedDates[uid] = new Set();
            assignedDates[uid].add(s.date);
        });
        for (let i = 0; i + 1 < validPubIds.length; i += 2) {
            recordPair(validPubIds[i], validPubIds[i + 1]);
        }
    });

    const daysMap = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    let shiftTasks = [];
    
    // Iterate through dates
    let currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      let dayName = daysMap[currentDate.getDay()];
      let dateString = formatDate(currentDate);

      locations.forEach(loc => {
        (loc.templates || []).forEach(t => {
          if (t.day === dayName) {
            const timeStr = `${t.startTime}-${t.endTime}`;
            const shiftUniqueKey = `${dateString}_${loc.id}_${timeStr}`;
            if (!existingShiftKeys.has(shiftUniqueKey)) {
              shiftTasks.push({
                docId: null, dateObj: new Date(currentDate), dateString: dateString, 
                location: loc.name, 
                locationId: loc.id, 
                requiresManager: loc.requiresManager || false,
                time: timeStr,
                capacity: loc.capacity, 
                availKey: `${loc.id}_${t.day}_${t.startTime}`, 
                pool: [], assigned: []
              });
            }
          }
        });
      });
      // Move to next day
      currentDate.setDate(currentDate.getDate() + 1);
    }

    if (shiftTasks.length === 0) {
        showToast("Todos los turnos de este rango y ubicación ya existen en el borrador.", "info");
        return;
    }

    // Populate each shift task's pool ONLY with publishers who are approved, active, and actually available on that specific date (including sibling locations)
    allPublishers.forEach(pub => {
      if (pub.status === 'Entrenamiento' || isPublisherInactive(pub)) return;
      shiftTasks.forEach(task => {
        if (!isPubAvailableForSlot(pub, task.availKey, equivAvailMap)) return;
        if (isAbsent(pub, task.dateString)) return;
        // If publisher has a strict hardPair, verify their partner is also approved, active, available for this slot, and not absent on this date
        if (pub.hardPair && pub.partner) {
          const strictPartner = allPublishers.find(p => p.id === pub.partner);
          if (!strictPartner || strictPartner.status === 'Entrenamiento' || isPublisherInactive(strictPartner)) return;
          if (!isPubAvailableForSlot(strictPartner, task.availKey, equivAvailMap)) return;
          if (isAbsent(strictPartner, task.dateString)) return;
        }
        task.pool.push(pub);
      });
    });

    // Sort shifts by effective scarcity (fewest actually eligible publishers first)
    shiftTasks.sort((a, b) => (a.pool.length - b.pool.length) || (a.dateObj - b.dateObj));

    // Pre-calculate effective monthly availability and random tie-breaker
    let totalAvailability = {};
    let randomTieBreakers = {};
    allPublishers.forEach(pub => {
        totalAvailability[pub.id] = shiftTasks.filter(task => task.pool.some(p => p.id === pub.id)).length;
        randomTieBreakers[pub.id] = Math.random();
    });

    function canAssign(pubId, dateObj, dateString) {
      let pub = allPublishers.find(p => p.id === pubId);
      if (!pub) return false;
      if (pub.status === 'Entrenamiento' || isPublisherInactive(pub)) return false;
      if (isAbsent(pub, dateString)) return false;
      
      let limit = pub.maxShifts ? parseInt(pub.maxShifts) : 5;
      if (getMonthlyCount(pubId, dateString) >= limit) return false; 
      if (assignedDates[pubId] && assignedDates[pubId].has(dateString)) return false; 
      let prevDate = new Date(dateObj); prevDate.setDate(prevDate.getDate() - 1);
      let nextDate = new Date(dateObj); nextDate.setDate(nextDate.getDate() + 1);
      if (assignedDates[pubId] && (assignedDates[pubId].has(formatDate(prevDate)) || assignedDates[pubId].has(formatDate(nextDate)))) return false;
      return true;
    }

    function canAssignAsSoftPartner(candidate, partnerPub, task) {
      if (!candidate || candidate.id === partnerPub.id) return false;
      if (task.assigned.some(a => a.id === candidate.id)) return false;
      if (!canAssign(candidate.id, task.dateObj, task.dateString)) return false;
      // If candidate has hardPair, they can only be paired with their strict partner
      if (candidate.hardPair && candidate.partner && candidate.partner !== partnerPub.id) return false;
      return true;
    }

    // Sorting utility to balance shifts, space them out, and rotate partners when partnerForId is provided
    function sortCandidatesByPriority(candidates, dateObj, partnerForId = null) {
        return candidates.sort((a, b) => {
            // 0. If pairing with a specific person (random same-gender), prefer someone they haven't worked with repeatedly
            if (partnerForId) {
                const pairA = getPairCount(partnerForId, a.id);
                const pairB = getPairCount(partnerForId, b.id);
                if (pairA !== pairB) {
                    return pairA - pairB;
                }
            }

            // 1. Lowest current shift count in that month
            const targetDateStr = formatDate(dateObj);
            const countA = getMonthlyCount(a.id, targetDateStr);
            const countB = getMonthlyCount(b.id, targetDateStr);
            if (countA !== countB) {
                return countA - countB;
            }

            // 2. Lowest overall availability (prioritize people with fewer available slots)
            const availA = totalAvailability[a.id] || 0;
            const availB = totalAvailability[b.id] || 0;
            if (availA !== availB) {
                return availA - availB;
            }

            // 3. Maximum distance between shifts
            function getMinDistanceToShift(pubId, targetTime) {
                const dates = assignedDates[pubId];
                if (!dates || dates.size === 0) return Infinity; // No shifts yet, max distance

                let minDistance = Infinity;
                dates.forEach(dateStr => {
                    const shiftTime = new Date(dateStr + "T00:00:00").getTime();
                    const distance = Math.abs(shiftTime - targetTime);
                    if (distance < minDistance) {
                        minDistance = distance;
                    }
                });
                return minDistance;
            }

            const targetTime = dateObj.getTime();
            const distA = getMinDistanceToShift(a.id, targetTime);
            const distB = getMinDistanceToShift(b.id, targetTime);

            if (distA !== distB) {
                // Higher distance is better (we want to space them out)
                return distB - distA;
            }

            // 4. Random tie-breaker (to avoid alphabetical bias)
            const tieA = randomTieBreakers[a.id] !== undefined ? randomTieBreakers[a.id] : Math.random();
            const tieB = randomTieBreakers[b.id] !== undefined ? randomTieBreakers[b.id] : Math.random();
            return tieA - tieB;
        });
    }

    function findBestPartnerFor(person, task) {
        // 1. Strict Hard Pair
        if (person.hardPair && person.partner && person.partner !== person.id) {
            return task.pool.find(p =>
                p.id !== person.id &&
                p.id === person.partner &&
                !task.assigned.some(a => a.id === p.id) &&
                canAssign(p.id, task.dateObj, task.dateString)
            ) || null;
        }
        // 2. Two-Way Preferred Partner (Soft Pair, bypasses gender rule)
        const preferredMatches = task.pool.filter(p =>
            isPreferredPartner(person, p) &&
            canAssignAsSoftPartner(p, person, task)
        );
        if (preferredMatches.length > 0) {
            sortCandidatesByPriority(preferredMatches, task.dateObj);
            return preferredMatches[0];
        }
        // 3. Same-Gender Solo Partner (with Partner Variety)
        const sameGenderMatches = task.pool.filter(p =>
            p.id !== person.id &&
            p.gender === person.gender &&
            !p.hardPair &&
            !task.assigned.some(a => a.id === p.id) &&
            canAssign(p.id, task.dateObj, task.dateString)
        );
        if (sameGenderMatches.length > 0) {
            sortCandidatesByPriority(sameGenderMatches, task.dateObj, person.id);
            return sameGenderMatches[0];
        }
        return null;
    }

    // 1. First Pass: Assign Required Local Managers
    shiftTasks.forEach(task => {
        if (task.requiresManager && task.assigned.length < task.capacity) {
            const eligibleManagers = task.pool.filter(p => {
                if (!p.isShiftManager || !canAssign(p.id, task.dateObj, task.dateString)) return false;
                // Respect strict Hard Pair for managers
                if (p.hardPair && p.partner) {
                    if (task.capacity - task.assigned.length < 2) return false;
                    const strictPartner = task.pool.find(sp => sp.id === p.partner && canAssign(sp.id, task.dateObj, task.dateString));
                    if (!strictPartner) return false;
                }
                // If solo fallback is disabled, require that the manager has at least one valid partner when capacity >= 2
                if (!allowSoloFallback && (task.capacity - task.assigned.length >= 2)) {
                    if (!findBestPartnerFor(p, task)) return false;
                }
                return true;
            });

            // Prefer managers who have a valid partner available so we avoid incomplete pairs whenever possible
            eligibleManagers.sort((a, b) => {
                const hasPartnerA = findBestPartnerFor(a, task) ? 1 : 0;
                const hasPartnerB = findBestPartnerFor(b, task) ? 1 : 0;
                if (hasPartnerA !== hasPartnerB) return hasPartnerB - hasPartnerA;
                return sortCandidatesByPriority([a, b], task.dateObj)[0].id === a.id ? -1 : 1;
            });

            const manager = eligibleManagers.length > 0 ? eligibleManagers[0] : null;
            
            if (manager) {
                const partner = (task.capacity - task.assigned.length >= 2) ? findBestPartnerFor(manager, task) : null;
                assignPublisherToTask(task, manager);
                if (task.assigned.length < task.capacity) {
                    if (partner) {
                        assignPublisherToTask(task, partner);
                    } else {
                        task.assigned.push({ id: "Disponible" });
                    }
                }
            }
        }
    });

    // 2. Second Pass: Fill remaining spots in pairs (2-by-2)
    shiftTasks.forEach(task => {
        while (task.assigned.length < task.capacity) {
            // If length is odd, complete the pair with the last assigned person
            if (task.assigned.length % 2 !== 0) {
                const lastAssigned = task.assigned[task.assigned.length - 1];
                
                if (lastAssigned.id === "Disponible" || !lastAssigned.gender) {
                    task.assigned.push({ id: "Disponible" });
                    continue;
                }

                const partnerMatch = findBestPartnerFor(lastAssigned, task);
                if (partnerMatch) {
                    assignPublisherToTask(task, partnerMatch);
                } else {
                    task.assigned.push({ id: "Disponible" });
                }
            } 
            // If length is even, we are starting a NEW pair (or filling a single remaining odd-capacity spot)
            else {
                let nextPerson = null;
                let partnerMatch = null;
                const spotsLeft = task.capacity - task.assigned.length;

                if (spotsLeft >= 2) {
                    // Priority 1: Find ANY person who has a valid available partner (Hard Pair, 2-way Soft Pair, or Same Gender)
                    const eligiblePairStarters = task.pool.filter(p => {
                        if (task.assigned.some(a => a.id === p.id) || !canAssign(p.id, task.dateObj, task.dateString)) return false;
                        return findBestPartnerFor(p, task) !== null;
                    });

                    if (eligiblePairStarters.length > 0) {
                        sortCandidatesByPriority(eligiblePairStarters, task.dateObj);
                        nextPerson = eligiblePairStarters[0];
                        partnerMatch = findBestPartnerFor(nextPerson, task);
                    }
                }

                // If no complete pair is possible (or only 1 spot remains), optionally fallback to 1 solo non-hardPair publisher
                if (!nextPerson && allowSoloFallback) {
                    const eligibleNextPersons = task.pool.filter(p => 
                        !task.assigned.some(a => a.id === p.id) && 
                        canAssign(p.id, task.dateObj, task.dateString) &&
                        !p.hardPair // Never assign a hardPair publisher solo
                    );
                    sortCandidatesByPriority(eligibleNextPersons, task.dateObj);
                    nextPerson = eligibleNextPersons.length > 0 ? eligibleNextPersons[0] : null;
                }

                if (!nextPerson) {
                    // Pool is exhausted (or solo fallback is disabled), pad the rest of the shift with 'Disponible'
                    while (task.assigned.length < task.capacity) {
                        task.assigned.push({ id: "Disponible" });
                    }
                    break;
                }

                assignPublisherToTask(task, nextPerson);

                if (task.assigned.length < task.capacity) {
                    if (partnerMatch) {
                        assignPublisherToTask(task, partnerMatch);
                    } else {
                        task.assigned.push({ id: "Disponible" });
                    }
                }
            }
        }
    });

    const finalShifts = shiftTasks.sort((a,b) => a.dateObj - b.dateObj); 
    
    // Save to Firestore draft_shifts collection using a chunked Batch
    const draftRef = db.collection('draft_shifts');
    const chunks = [];
    let currentBatch = db.batch();
    let currentCount = 0;
    
    finalShifts.forEach(shift => {
        const docRef = draftRef.doc(); // Auto ID
        const participantIds = [];
        shift.assigned.forEach(p => participantIds.push(p.id));
        while(participantIds.length < shift.capacity) { participantIds.push("Disponible"); }
        
        currentBatch.set(docRef, {
            date: shift.dateString,
            location: shift.location,
            locationId: shift.locationId,
            time: shift.time,
            capacity: shift.capacity,
            participants: participantIds
        });

        currentCount++;
        if (currentCount >= 490) {
            chunks.push(currentBatch.commit());
            currentBatch = db.batch();
            currentCount = 0;
        }
    });
    
    if (currentCount > 0) {
        chunks.push(currentBatch.commit());
    }

    await Promise.all(chunks);
    showToast("Turnos añadidos al borrador exitosamente.");

  } catch (error) { showToast("Error al generar: " + error.message, "error"); } 
  finally { btn.innerHTML = `<span class="material-symbols-outlined">magic_button</span> Añadir al Borrador`; btn.disabled = false; }
}

async function loadPublishedMonth() {
  const monthVal = document.getElementById('gen-month').value; 
  if (!monthVal) return;
  const startDate = `${monthVal}-01`;
  const endDate = `${monthVal}-31`;

  try {
    const isConfirmed = await showConfirm(`¿Estás seguro de cargar todo el mes de ${monthVal} al borrador?`, "Cargar a Borrador", "#0d6efd");
    if (!isConfirmed) return;

    showToast("Cargando turnos al borrador...", "info");

    const shiftsSnap = await db.collection('shifts').where('date', '>=', startDate).where('date', '<=', endDate).get();
    if (shiftsSnap.empty) { showToast("No hay turnos publicados para este mes.", "info"); return; }
    
    // Process them into draft in chunks
    const chunks = [];
    let currentBatch = db.batch();
    let currentCount = 0;

    shiftsSnap.forEach(doc => {
        const s = doc.data();
        const draftRef = db.collection('draft_shifts').doc(doc.id); // preserve ID
        currentBatch.set(draftRef, s);
        
        currentCount++;
        if (currentCount >= 490) {
            chunks.push(currentBatch.commit());
            currentBatch = db.batch();
            currentCount = 0;
        }
    });
    
    if (currentCount > 0) {
        chunks.push(currentBatch.commit());
    }
    
    await Promise.all(chunks);
    showToast("Mes cargado al borrador exitosamente.");
  } catch(e) { showToast("Error cargando: " + e.message, "error"); }
}

async function deletePublishedMonth() {
  const monthVal = document.getElementById('gen-month').value;
  if (!monthVal) {
    showToast("Selecciona un mes publicado primero.", "error");
    return;
  }
  const isConfirmed = await showConfirm(`⚠️ PELIGRO: Estás a punto de ELIMINAR todo el mes de ${monthVal}.\n\nEsta acción no se puede deshacer y todos perderán sus asignaciones. ¿Eliminar mes en vivo?`, "Eliminar Todo el Mes", "#dc3545");
  if (!isConfirmed) return;

  try {
      const shiftsSnap = await db.collection('shifts').where('date', '>=', `${monthVal}-01`).where('date', '<=', `${monthVal}-31`).get();
      if (shiftsSnap.empty) { showToast("No hay turnos para eliminar en este mes.", "info"); return; }

      // Pass 1: Mark suppressBulkNotification on all matched shifts so notifyShiftChanges won't spam publishers
      const suppressChunks = [];
      let suppressBatch = db.batch();
      let suppressCount = 0;
      shiftsSnap.forEach(doc => {
          suppressBatch.update(doc.ref, { suppressBulkNotification: true });
          suppressCount++;
          if (suppressCount >= 450) {
              suppressChunks.push(suppressBatch.commit());
              suppressBatch = db.batch();
              suppressCount = 0;
          }
      });
      if (suppressCount > 0) suppressChunks.push(suppressBatch.commit());
      await Promise.all(suppressChunks);

      // Pass 2: Delete all matched shifts in chunks
      const chunks = [];
      let currentBatch = db.batch();
      let currentCount = 0;

      shiftsSnap.forEach(doc => {
          currentBatch.delete(doc.ref);
          currentCount++;

          if (currentCount >= 490) {
              chunks.push(currentBatch.commit());
              currentBatch = db.batch();
              currentCount = 0;
          }
      });

      if (currentCount > 0) {
          chunks.push(currentBatch.commit());
      }

      await Promise.all(chunks);
      showToast("Mes eliminado del calendario en vivo con éxito.");
      await loadPublishedMonthsList();
      await checkMonthStatus();
      if (typeof refreshPublisherLiveShiftsFromAdmin === 'function') {
          refreshPublisherLiveShiftsFromAdmin();
      }
  } catch(e) { showToast("Error al eliminar: " + e.message, "error"); }
}

function renderPreviewTable() {
  document.getElementById('schedule-preview-container').style.display = 'block';
  const tbody = document.getElementById('preview-body');
  document.getElementById('preview-head').innerHTML = `<tr><th>Fecha</th><th>Lugar / Hora</th><th>Asignados</th><th>Acción</th></tr>`;
  tbody.innerHTML = '';
  
  draftSchedule.forEach((shift, index) => {
    let namesHtml = '';
    let hasManager = false;
    let hasTrainee = false;
    let hasTrainer = false;
    
    shift.assigned.forEach(p => {
        const warn = p.status === 'Entrenamiento' ? `<span style="background:#fff3cd; color:#856404; border:1px solid #ffeeba; font-size:0.75em; padding:1px 5px; border-radius:8px; font-weight:600; margin-left:3px;" title="En Orientación">🎓 Orientación</span>` : '';
        const trainerIcon = p.isTrainer ? `<span style="background:#e8f0fe; color:#1a56db; border:1px solid #bfdbfe; font-size:0.75em; padding:1px 5px; border-radius:8px; font-weight:600; margin-left:3px;" title="Capacitador">🎓 Capacitador</span>` : '';
        const mgrBadge = p.isShiftManager ? `<span class="material-symbols-outlined" style="font-size:14px; color:#dc3545; vertical-align:-2px; margin-left:2px;" title="Encargado Físico">local_police</span>` : '';
        namesHtml += `${escapeHtmlAdmin(p.firstName)} ${escapeHtmlAdmin(p.lastName || '')}${warn}${trainerIcon}${mgrBadge}, `;
        if (p.isShiftManager) hasManager = true;
        if (p.status === 'Entrenamiento') hasTrainee = true;
        if (p.isTrainer) hasTrainer = true;
    });
    namesHtml = namesHtml.slice(0, -2); 
    
    let warningHtml = '';
    if (shift.requiresManager && !hasManager && shift.assigned.length > 0) {
        warningHtml += `<div style="background:#fff3cd; color:#856404; font-size:0.8em; padding:4px 8px; border-radius:4px; margin-top:5px; border:1px solid #ffeeba; display:inline-block; margin-right:5px;"><span class="material-symbols-outlined" style="font-size:12px; vertical-align:-2px;">error</span> Falta Encargado</div>`;
    }
    if (hasTrainee && !hasTrainer) {
        warningHtml += `<div style="background:#fff5f5; color:#9b1c1c; font-size:0.8em; padding:4px 8px; border-radius:4px; margin-top:5px; border:1px solid #f5c6cb; display:inline-block; margin-right:5px;">⚠️ Falta Capacitador para orientación</div>`;
    } else if (hasTrainee && hasTrainer) {
        warningHtml += `<div style="background:#e8f0fe; color:#1a56db; font-size:0.8em; padding:3px 8px; border-radius:4px; margin-top:5px; border:1px solid #bfdbfe; display:inline-block;">🎓 Turno de Orientación</div>`;
    }

    const row = document.createElement('tr');
    const isFull = shift.assigned.length >= shift.capacity;
    const statusColor = isFull ? '#28a745' : '#dc3545';
    
    row.innerHTML = `
      <td style="text-transform: capitalize; font-weight: 500; min-width: 140px;">${formatSpanishDate(shift.dateString)}</td>
      <td><strong>${shift.location}</strong><br><span style="color:#666; font-size:0.9em;">${shift.time}</span></td>
      <td style="color:${statusColor};">
        ${namesHtml || 'Nadie disponible'} <br>
        <span style="font-size:0.85em; opacity: 0.8;">(${shift.assigned.length}/${shift.capacity})</span>
        ${warningHtml}
      </td>
      <td>
        <div style="display:flex; gap: 5px;">
          <button onclick="openShiftEditModal(${index})" class="btn-action btn-primary" style="padding: 6px 12px; font-size: 0.9em;"><span class="material-symbols-outlined" style="font-size:16px;">edit</span> Editar</button>
          <button onclick="deleteDraftShift('${shift.docId}')" class="btn-action btn-danger" style="padding: 6px 12px; font-size: 0.9em;" title="Eliminar este turno"><span class="material-symbols-outlined" style="font-size:16px;">delete</span></button>
        </div>
      </td>
    `;
    tbody.appendChild(row);
  });
}

function recalculateTrackers() {
  let counts = {}; let dates = {};
  draftSchedule.forEach(shift => {
    shift.assigned.forEach(pub => { counts[pub.id] = (counts[pub.id] || 0) + 1; if(!dates[pub.id]) dates[pub.id] = new Set(); dates[pub.id].add(shift.dateString); });
  }); return { counts, dates };
}

function openShiftEditModal(shiftIndex) {
  const shift = draftSchedule[shiftIndex];
  document.getElementById('shift-edit-modal').style.display = 'flex';
  document.getElementById('shift-modal-title').innerText = `${formatSpanishDate(shift.dateString)} | ${shift.time}`;
  document.getElementById('shift-modal-count').innerText = `${shift.assigned.length}/${shift.capacity}`;
  
  const hasTrainee = shift.assigned.some(p => p.status === 'Entrenamiento');
  const hasTrainer = shift.assigned.some(p => p.isTrainer === true);
  const assignedContainer = document.getElementById('shift-modal-assigned');
  assignedContainer.innerHTML = '';
  if (hasTrainee && !hasTrainer) {
    assignedContainer.innerHTML += `<div style="background:#fff3cd; color:#856404; border:1px solid #ffeeba; padding:8px 12px; border-radius:8px; font-size:0.86em; font-weight:600; margin-bottom:6px;">⚠️ Este turno tiene un publicador en orientación pero aún no tiene un Capacitador asignado.</div>`;
  }
  shift.assigned.forEach(pub => {
    const warn = pub.status === 'Entrenamiento' ? `<span class="badge-warning">🎓 Orientación</span>` : '';
    const trainerBadge = pub.isTrainer ? `<span class="badge-gray" style="background:#e8f0fe; color:#1a56db; border:1px solid #bfdbfe;">🎓 Capacitador</span>` : '';
    assignedContainer.innerHTML += `<div style="display:flex; justify-content:space-between; align-items:center; background:#f9f9f9; padding:12px; border-radius:8px; border:1px solid #eee;"><span>${escapeHtmlAdmin(pub.firstName)} ${escapeHtmlAdmin(pub.lastName || '')} ${warn} ${trainerBadge}</span><button type="button" onclick="manualRemove(${shiftIndex}, '${pub.id}')" class="btn-action btn-danger" style="padding:6px 12px;">Quitar</button></div>`;
  });
  
  const select = document.getElementById('shift-add-select');
  let optionsHtml = `<option value="">Seleccionar publicador...</option>`;
  let availableHtml = `<optgroup label="✅ Disponibles (Aprobados)">`; 
  let traineeHtml = `<optgroup label="🎓 En Orientación (Asignar Manualmente)">`; 
  let unavailableHtml = `<optgroup label="❌ No Disponibles / Ausentes">`;
  
  const shiftDateObj = new Date(shift.dateString + 'T00:00:00');
  const dayName = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][shiftDateObj.getDay()];
  const availKey = `${shift.locationId}_${dayName}_${(shift.time || '').split('-')[0].trim()}`;
  const trackers = recalculateTrackers();
  const seenIds = new Set();

  const sortedPubs = [...allPublishers]
    .filter(p => {
      if (!p || !p.id || seenIds.has(p.id)) return false;
      seenIds.add(p.id);
      return true;
    })
    .sort((a,b) => {
      if (hasTrainee && !hasTrainer && Boolean(a.isTrainer) !== Boolean(b.isTrainer)) {
        return a.isTrainer ? -1 : 1;
      }
      return (a.firstName || '').localeCompare(b.firstName || '');
    });

  sortedPubs.forEach(pub => {
    if(shift.assigned.find(p => p.id === pub.id)) return;
    
    let isAway = false;
    if(pub.absences) { isAway = pub.absences.some(abs => shift.dateString >= abs.start && shift.dateString <= abs.end); }

    const isAvailableInProfile = isPubAvailableForSlot(pub, availKey);
    const count = trackers.counts[pub.id] || 0;
    const max = pub.maxShifts || 5;
    const countLabel = `(${count}/${max}t)`;
    const fullName = `${pub.firstName || ''} ${pub.lastName || ''}`.trim();
    const trainerTag = pub.isTrainer ? ' • 🎓 Capacitador' : '';

    if (isPublisherInactive(pub)) {
        unavailableHtml += `<option value="${pub.id}">⏸️ ${escapeHtmlAdmin(fullName)} ${countLabel}${trainerTag} (Inactivo)</option>`;
    } else if (isAway) {
        unavailableHtml += `<option value="${pub.id}">✈️ ${escapeHtmlAdmin(fullName)} ${countLabel}${trainerTag} (Vacaciones)</option>`;
    } else if (pub.status === 'Entrenamiento') {
        traineeHtml += `<option value="${pub.id}">🎓 ${escapeHtmlAdmin(fullName)} ${countLabel}</option>`;
    } else if(isAvailableInProfile) { 
        availableHtml += `<option value="${pub.id}">✅ ${escapeHtmlAdmin(fullName)} ${countLabel}${trainerTag}</option>`; 
    } else { 
        unavailableHtml += `<option value="${pub.id}">❌ ${escapeHtmlAdmin(fullName)} ${countLabel}${trainerTag}</option>`;
    }
  });
  select.innerHTML = optionsHtml + availableHtml + `</optgroup>` + traineeHtml + `</optgroup>` + unavailableHtml + `</optgroup>`;
  document.getElementById('shift-add-btn').onclick = () => manualAdd(shiftIndex);
}

function closeShiftEditModal() { document.getElementById('shift-edit-modal').style.display = 'none'; }

async function manualAdd(shiftIndex) {
  const pubId = document.getElementById('shift-add-select').value;
  if(!pubId) return;
  let shift = draftSchedule[shiftIndex]; let pub = allPublishers.find(p => p.id === pubId);
  if (!pub) return;
  
  if(shift.assigned.length >= shift.capacity) { 
      const force = await showConfirm("⚠️ El turno ya alcanzó su capacidad máxima. ¿Forzar adición?", "Forzar");
      if(!force) return; 
  }
  
  let trackers = recalculateTrackers(); let warnings = [];
  const existingTrainer = shift.assigned.find(p => p.isTrainer === true);
  
  if (isPublisherInactive(pub)) warnings.push("⏸️ Está marcado como INACTIVO (En pausa de asignaciones).");
  if (pub.status === 'Entrenamiento' && !existingTrainer) {
      warnings.push("⚠️ Está en Orientación y este turno aún no tiene un Capacitador asignado.");
  }
  if (pub.absences && pub.absences.some(abs => shift.dateString >= abs.start && shift.dateString <= abs.end)) warnings.push("✈️ Está marcado como AUSENTE (Vacaciones) en esta fecha.");

  let limit = pub.maxShifts ? parseInt(pub.maxShifts) : 5;
  if ((trackers.counts[pub.id] || 0) >= limit) warnings.push(`Ya tiene límite de ${limit} turnos.`);
  if (trackers.dates[pub.id] && trackers.dates[pub.id].has(shift.dateString)) warnings.push("Ya asignado hoy.");
  
  let shiftDate = new Date(shift.dateObj); let prevDate = new Date(shiftDate); prevDate.setDate(prevDate.getDate() - 1); let nextDate = new Date(shiftDate); nextDate.setDate(nextDate.getDate() + 1);
  if (trackers.dates[pub.id] && (trackers.dates[pub.id].has(formatDate(prevDate)) || trackers.dates[pub.id].has(formatDate(nextDate)))) { warnings.push("Trabajará día consecutivo."); }

  const partnerMissing = Boolean(pub.hardPair && pub.partner && !shift.assigned.some(p => p.id === pub.partner));
  const partnerPub = partnerMissing ? allPublishers.find(p => p.id === pub.partner) : null;
  if (partnerPub) {
      warnings.push(`💑 Tiene Pareja Estricta con ${partnerPub.firstName} ${partnerPub.lastName || ''}, quien aún no está en este turno.`);
  }
  
  if (warnings.length > 0 && partnerPub) {
      const capNote = (shift.assigned.length + 2 > shift.capacity)
          ? `\n(Nota: agregar a ambos superará la capacidad de ${shift.capacity} lugares)`
          : '';
      const choice = await showConfirmChoice(
          `⚠️ ADVERTENCIA:\n` + warnings.map(w => "• " + w).join("\n") + capNote + `\n\n¿Qué deseas hacer?`,
          `Solo agregar a ${pub.firstName}`,
          "#d97706",
          `💑 Agregar a ambos (+ ${partnerPub.firstName})`,
          "#28a745"
      );
      if (choice === 'cancel') return;
      shift.assigned.push(pub);
      if (choice === 'alt') {
          shift.assigned.push(partnerPub);
      }
      updateDraftShiftDb(shift);
      return;
  }

  if(warnings.length > 0) { 
      const forceWarn = await showConfirm(`⚠️ ADVERTENCIA:\n` + warnings.map(w=>"- "+w).join("\n") + "\n\n¿Asignar de todos modos?", "Asignar");
      if(!forceWarn) return; 
  }
  
  shift.assigned.push(pub);
  if (pub.status === 'Entrenamiento' && existingTrainer) {
      showToast(`🎓 Orientación asignada junto a ${existingTrainer.firstName}.`, "info");
  }
  updateDraftShiftDb(shift);
}

async function manualRemove(shiftIndex, pubId) {
  let shift = draftSchedule[shiftIndex];
  if (!shift || !Array.isArray(shift.assigned)) return;
  let pub = shift.assigned.find(p => p.id === pubId);
  if (!pub) return;
  
  if(pub.hardPair && pub.partner && shift.assigned.find(p => p.id === pub.partner)) { 
      const confirm1 = await showConfirm(`⚠️ Estás separando a una pareja estricta. ¿Continuar?`, "Separar");
      if(!confirm1) return; 
  }
  
  let partnerOf = shift.assigned.find(p => p.hardPair && p.partner === pubId);
  if(partnerOf) { 
      const confirm2 = await showConfirm(`⚠️ Estás quitando al compañero de ${partnerOf.firstName} (Pareja Estricta). ¿Continuar?`, "Quitar");
      if(!confirm2) return; 
  }
  
  shift.assigned = shift.assigned.filter(p => p.id !== pubId);
  updateDraftShiftDb(shift);
}

// --- DRAFT DB HELPERS ---
async function updateDraftShiftDb(shiftObj) {
    if(!shiftObj.docId) return;
    const participantIds = [];
    shiftObj.assigned.forEach(p => participantIds.push(p.id));
    while(participantIds.length < shiftObj.capacity) { participantIds.push("Disponible"); }
    
    try {
        await db.collection('draft_shifts').doc(shiftObj.docId).update({ participants: participantIds });
        showToast("Turno actualizado en borrador.", "info");
        // We do NOT need to call renderPreviewTable() or openShiftEditModal() because the onSnapshot listener will do it automatically when it detects the DB change!
        // We will just close the modal for a cleaner UX, or re-open it. Since it auto-updates, let's close it so the user sees the table refresh.
        closeShiftEditModal();
    } catch(e) {
        showToast("Error actualizando turno.", "error");
    }
}

async function deleteDraftShift(docId) {
    if(!docId) return;
    const confirmDelete = await showConfirm("¿Estás seguro de eliminar este turno de la mesa de trabajo? (Se eliminará del calendario oficial al guardar)", "Descartar Turno");
    if(!confirmDelete) return;
    
    try {
        // Instead of hard deleting, we mark it so it can be deleted from the live DB upon publishing
        await db.collection('draft_shifts').doc(docId).update({ markedForDeletion: true });
        showToast("Turno marcado para eliminar.");
    } catch(e) {
        showToast("Error eliminando turno.", "error");
    }
}

async function publishSchedule() {
  const isConfirmed = await showConfirm('¿Estás seguro de guardar los cambios en el Calendario Oficial? Esto aplicará todas las creaciones, ediciones y eliminaciones, y enviará 1 solo aviso consolidado a cada publicador con sus turnos.', 'Publicar en Calendario Oficial', '#28a745');
  if (!isConfirmed) return;
  
  const btn = document.getElementById('btn-publish-bottom'); 
  btn.innerHTML = `<span class="material-symbols-outlined">sync</span> Publicando...`; btn.disabled = true;
  
  try {
    // 1. Fetch current draft from DB to ensure we publish exactly what is saved
    const draftSnap = await db.collection('draft_shifts').get();
    if (draftSnap.empty) {
        btn.innerHTML = `<span class="material-symbols-outlined">cloud_upload</span> Publicar en Calendario Oficial`; btn.disabled = false;
        return;
    }
    
    // 2. Pre-mark live shifts that will be deleted with suppressBulkNotification to prevent individual cancel alerts
    const toDeleteIds = [];
    draftSnap.forEach(doc => {
        if (doc.data()?.markedForDeletion) toDeleteIds.push(doc.id);
    });
    if (toDeleteIds.length > 0) {
        const liveExistenceSnaps = await Promise.all(toDeleteIds.map(id => db.collection('shifts').doc(id).get()));
        const existingToDeleteRefs = liveExistenceSnaps.filter(s => s.exists).map(s => s.ref);
        if (existingToDeleteRefs.length > 0) {
            const supChunks = [];
            let supBatch = db.batch();
            let supCount = 0;
            existingToDeleteRefs.forEach(ref => {
                supBatch.update(ref, { suppressBulkNotification: true });
                supCount++;
                if (supCount >= 450) {
                    supChunks.push(supBatch.commit());
                    supBatch = db.batch();
                    supCount = 0;
                }
            });
            if (supCount > 0) supChunks.push(supBatch.commit());
            await Promise.all(supChunks);
        }
    }

    // 3. Queue all draft shifts to be added/updated/deleted in live 'shifts', grouped into chunks
    const chunks = [];
    let currentBatch = db.batch();
    let currentCount = 0;
    const bulkPublishStamp = new Date().toISOString();
    const publisherShiftCounts = {};
    let minDateStr = '';
    let maxDateStr = '';

    draftSnap.forEach(doc => {
        const liveDocRef = db.collection('shifts').doc(doc.id); // Preserve original ID to avoid duplicating published shifts
        const data = doc.data();
        
        if (data.markedForDeletion) {
            // If the user discarded this shift from the workspace, delete it from the LIVE calendar too
            currentBatch.delete(liveDocRef);
        } else {
            // Strip draft-only flags and merge onto live doc so concurrent reportReminderSent etc. are preserved
            const { markedForDeletion, ...cleanDraftData } = data;
            const payloadToPublish = {
                ...cleanDraftData,
                bulkPublishStamp: bulkPublishStamp
            };
            currentBatch.set(liveDocRef, payloadToPublish, { merge: true });

            if (data.date) {
                if (!minDateStr || data.date < minDateStr) minDateStr = data.date;
                if (!maxDateStr || data.date > maxDateStr) maxDateStr = data.date;
            }
            (data.participants || []).forEach(uid => {
                if (uid && uid !== 'Disponible') {
                    publisherShiftCounts[uid] = (publisherShiftCounts[uid] || 0) + 1;
                }
            });
        }
        
        // Either way, delete it from the DRAFT workspace
        currentBatch.delete(doc.ref);
        
        currentCount += 2; // Two operations: 1 live (set/delete), 1 draft delete

        // Firestore batch limit is 500 operations
        if (currentCount >= 490) {
            chunks.push(currentBatch.commit());
            currentBatch = db.batch();
            currentCount = 0;
        }
    });
    
    // Commit the remaining operations
    if (currentCount > 0) {
        chunks.push(currentBatch.commit());
    }
    
    // 4. Wait for all batch commits to complete
    await Promise.all(chunks);

    // 5. Create 1 consolidated In-App Notification per assigned publisher & trigger single Push/Email summary
    const assignedPubIds = Object.keys(publisherShiftCounts);
    if (assignedPubIds.length > 0) {
        await ensureAdminNotificationSettingsLoaded();
        const schedScenario = getEffectiveAdminNotificationScenario('schedule_published');
        if (schedScenario.enabled !== false) {
            const periodLabel = (minDateStr && maxDateStr)
                ? `${formatSpanishDate(minDateStr)} al ${formatSpanishDate(maxDateStr)}`
                : 'el nuevo periodo';
            const summaries = [];
            let notifBatch = db.batch();
            let notifOps = 0;
            const notifBatchPromises = [];
            const inAppEnabled = !schedScenario.channels || schedScenario.channels.inApp !== false;
            const pushEnabled = !schedScenario.channels || schedScenario.channels.push !== false;
            const emailEnabled = !schedScenario.channels || schedScenario.channels.email !== false;

            assignedPubIds.forEach(pubId => {
                const count = publisherShiftCounts[pubId];
                const pubObj = allPublishers.find(p => p.id === pubId);
                const firstName = (pubObj && pubObj.firstName) || 'hermano(a)';
                const turnosTexto = count === 1 ? 'turno asignado' : 'turnos asignados';
                const vars = {
                    nombre: firstName,
                    periodo: periodLabel,
                    cantidad: String(count),
                    turnos_texto: turnosTexto
                };
                const title = formatNotificationTemplateString(schedScenario.title, vars);
                const body = formatNotificationTemplateString(schedScenario.body, vars);

                if (inAppEnabled) {
                    const notifRef = db.collection('notifications').doc();
                    notifBatch.set(notifRef, {
                        publisherId: pubId,
                        title: title,
                        body: body,
                        type: 'schedule_published',
                        shiftId: null,
                        read: false,
                        createdAt: bulkPublishStamp
                    });
                    notifOps++;
                    if (notifOps >= 450) {
                        notifBatchPromises.push(notifBatch.commit());
                        notifBatch = db.batch();
                        notifOps = 0;
                    }
                }
                summaries.push({
                    publisherId: pubId,
                    shiftCount: count,
                    inAppCreatedByClient: inAppEnabled
                });
            });

            if (notifOps > 0) {
                notifBatchPromises.push(notifBatch.commit());
            }
            if (notifBatchPromises.length > 0) {
                await Promise.all(notifBatchPromises).catch(e => console.warn("Could not save consolidated in-app notifications:", e));
            }

            // Invoke Cloud Function for consolidated Push + Email
            if (pushEnabled || emailEnabled) {
                try {
                    if (typeof firebase.functions === 'function') {
                        const notifySchedulePublished = firebase.functions().httpsCallable('notifySchedulePublished');
                        await notifySchedulePublished({ summaries, periodLabel }).catch(err => {
                            console.warn("Consolidated push/email callable skipped or not yet deployed:", err);
                        });
                    }
                } catch (fnErr) {
                    console.warn("Consolidated push/email callable error:", fnErr);
                }
            }
        }
    }

    showToast(`¡Programa publicado con éxito! (${assignedPubIds.length} publicadores notificados sin spam)`); 
    document.getElementById('schedule-preview-container').style.display = 'none';
    // The real-time listener will automatically empty the draft array and hide the UI
    checkMonthStatus();
    if (typeof refreshPublisherLiveShiftsFromAdmin === 'function') {
        refreshPublisherLiveShiftsFromAdmin();
    }
  } catch (error) { 
      showToast("Error publicando: " + error.message, "error"); 
  } finally { 
      btn.innerHTML = `<span class="material-symbols-outlined">cloud_upload</span> Publicar en Calendario Oficial`; btn.disabled = false; 
  }
}

async function clearDraft() {
    const isConfirmed = await showConfirm('¿Estás seguro de limpiar y eliminar todo el borrador?', 'Limpiar Borrador', '#dc3545');
    if (!isConfirmed) return;
    
    try {
        const draftSnap = await db.collection('draft_shifts').get();
        if (draftSnap.empty) {
            showToast('No hay borrador para limpiar.', 'info');
            return;
        }
        
        const chunks = [];
        let currentBatch = db.batch();
        let currentCount = 0;

        draftSnap.forEach(doc => {
            currentBatch.delete(doc.ref);
            currentCount++;

            if (currentCount >= 490) {
                chunks.push(currentBatch.commit());
                currentBatch = db.batch();
                currentCount = 0;
            }
        });

        if (currentCount > 0) {
            chunks.push(currentBatch.commit());
        }

        await Promise.all(chunks);
        showToast('Borrador eliminado.');
    } catch(e) {
        showToast("Error limpiando borrador.", "error");
    }
}
window.clearDraft = clearDraft;

// ==========================================
// MANUAL SHIFT INJECTION (LIVE OR DRAFT)
// ==========================================
let manualShiftTargetMode = 'live'; // 'live' | 'draft'

async function openManualShiftModal(mode = 'live') {
    manualShiftTargetMode = mode === 'draft' ? 'draft' : 'live';
    const locSelect = document.getElementById('manual-shift-location');
    locSelect.innerHTML = '<option value="">Cargando ubicaciones...</option>';
    
    const dateInput = document.getElementById('manual-shift-date');
    if (dateInput && !dateInput.value) {
        const genStart = document.getElementById('gen-start-date')?.value;
        dateInput.value = (manualShiftTargetMode === 'draft' && genStart) ? genStart : formatDate(new Date());
    }
    
    document.getElementById('manual-shift-modal').style.display = 'flex';

    try {
        const locSnap = await db.collection('locations').where('isActive', '==', true).get();
        locSelect.innerHTML = '<option value="">Selecciona una ubicación...</option>';
        locSnap.forEach(doc => {
            const locData = doc.data() || {};
            const reqMgr = locData.requiresManager ? 'true' : 'false';
            locSelect.innerHTML += `<option value="${doc.id}" data-requires-manager="${reqMgr}">${escapeAdminAttr(locData.name || '')}</option>`;
        });
    } catch (e) {
        locSelect.innerHTML = '<option value="">Error al cargar ubicaciones</option>';
    }
}

function closeManualShiftModal() {
    document.getElementById('manual-shift-modal').style.display = 'none';
}

async function saveManualShift() {
    const dateVal = document.getElementById('manual-shift-date').value;
    const locSelect = document.getElementById('manual-shift-location');
    const locId = locSelect.value;
    const selectedOpt = locSelect.options[locSelect.selectedIndex];
    const locName = selectedOpt ? selectedOpt.text : '';
    const requiresManager = selectedOpt && selectedOpt.dataset ? selectedOpt.dataset.requiresManager === 'true' : false;
    const startVal = document.getElementById('manual-shift-start').value;
    const endVal = document.getElementById('manual-shift-end').value;
    const rawCapacity = parseInt(document.getElementById('manual-shift-capacity').value, 10);

    if (!dateVal || !locId || !startVal || !endVal) {
        showToast("Por favor, completa todos los campos del turno.", "error");
        return;
    }
    if (!Number.isInteger(rawCapacity) || rawCapacity < 1 || rawCapacity > 10) {
        showToast("La capacidad debe ser un número entre 1 y 10.", "error");
        return;
    }
    if (startVal >= endVal) {
        showToast("La hora de inicio debe ser anterior a la hora de fin.", "error");
        return;
    }

    const capacity = rawCapacity;
    const paddedParticipants = Array(capacity).fill("Disponible");
    const shiftPayload = {
        date: dateVal,
        location: locName,
        locationId: locId,
        requiresManager: requiresManager,
        time: `${startVal}-${endVal}`,
        capacity: capacity,
        participants: paddedParticipants
    };

    try {
        if (manualShiftTargetMode === 'draft') {
            await db.collection('draft_shifts').add(shiftPayload);
            showToast("¡Turno manual añadido al borrador!");
            closeManualShiftModal();
        } else {
            const newDocRef = await db.collection('shifts').add(shiftPayload);
            showToast("¡Turno especial creado en el calendario en vivo!");
            closeManualShiftModal();
            checkMonthStatus();
            if (typeof refreshPublisherLiveShiftsFromAdmin === 'function') {
                refreshPublisherLiveShiftsFromAdmin();
            }
            if (typeof openQuickLiveShiftEditModal === 'function') {
                setTimeout(() => openQuickLiveShiftEditModal(newDocRef.id), 250);
            }
        }
    } catch (error) {
        showToast("Error al añadir el turno: " + error.message, "error");
    }
}
window.openManualShiftModal = openManualShiftModal;
window.closeManualShiftModal = closeManualShiftModal;
window.saveManualShift = saveManualShift;

// Initialize Quill Editor
let quillEditor = null;
function initQuill() {
    if (!quillEditor) {
        quillEditor = new Quill('#loc-editor-container', {
            theme: 'snow',
            modules: {
                toolbar: {
                    container: [
                        ['bold', 'italic', 'underline'],
                        [{ 'list': 'ordered'}, { 'list': 'bullet' }],
                        ['link', 'image'],
                        ['clean']
                    ],
                    handlers: {
                        image: imageHandler
                    }
                }
            },
            placeholder: 'Escribe instrucciones, FAQ, o adjunta imágenes...'
        });
    }
}
document.addEventListener('DOMContentLoaded', () => {
   // Wait for DOM to load before init
   setTimeout(initQuill, 500); 
});

window.initQuill = initQuill;

// --- IMAGE HANDLING & COMPRESSION ---
function imageHandler() {
    const savedRange = quillEditor ? quillEditor.getSelection() : null;
    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'image/*');
    input.click();

    input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;

        showToast("Comprimiendo imagen...", "info");
        try {
            // 1. Compress Image (Canvas)
            const compressedBlob = await compressImage(file, 800); // max width 800px

            // 2. Upload to Firebase Storage
            showToast("Subiendo imagen...", "info");
            const storageRef = storage.ref();
            const fileName = `locations/${Date.now()}_${file.name}`;
            const imageRef = storageRef.child(fileName);
            
            await imageRef.put(compressedBlob);
            const downloadUrl = await imageRef.getDownloadURL();

            // 3. Insert into Quill Editor (recover selection if focus was lost during picker/upload)
            const range = quillEditor.getSelection(true) || savedRange;
            const insertIndex = range && typeof range.index === 'number' ? range.index : quillEditor.getLength();
            quillEditor.insertEmbed(insertIndex, 'image', downloadUrl);
            showToast("Imagen subida con éxito.");
        } catch (error) {
            console.error("Error al procesar la imagen:", error);
            showToast("Error al subir la imagen.", "error");
        }
    };
}

function compressImage(file, maxWidth) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = event => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                if (width > maxWidth) {
                    height = Math.round((height *= maxWidth / width));
                    width = maxWidth;
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                
                // Compress to JPEG with 0.7 quality
                canvas.toBlob((blob) => {
                    resolve(blob);
                }, 'image/jpeg', 0.7);
            };
            img.onerror = error => reject(error);
        };
        reader.onerror = error => reject(error);
    });
}

// --- DRAFT REAL-TIME LISTENER ---
let draftUnsubscribe = null;
let draftLocMapCache = {};

async function initDraftListener() {
    if (draftUnsubscribe) draftUnsubscribe();
    
    // Ensure publishers are loaded before resolving draft shift participant IDs
    if (!allPublishers || allPublishers.length === 0) {
        await loadPublishers();
    }

    // Fetch locations to know which ones require a manager and populate active locations cache
    const locsSnap = await db.collection('locations').get();
    const locMap = {};
    const activeLocs = [];
    locsSnap.forEach(d => {
        const lData = d.data();
        const info = { id: d.id, requiresManager: lData.requiresManager || false };
        locMap[lData.name] = info;
        locMap[d.id] = info;
        if (lData.isActive !== false) {
            activeLocs.push({ ...lData, id: d.id });
        }
    });
    draftLocMapCache = locMap;
    allActiveLocationsCache = activeLocs;
    
    draftUnsubscribe = db.collection('draft_shifts').orderBy('date', 'asc').onSnapshot(snapshot => {
        draftSchedule = [];
        snapshot.forEach(doc => {
            const data = doc.data();
            if (data.markedForDeletion) return; // Hide deleted shifts from UI workspace
            
            data.id = doc.id; // Keep the document ID
            
            // Map the "participants" UID array back into the "assigned" object array expected by the UI
            const assignedPubs = [];
            (data.participants || []).forEach(uid => {
                if (uid && uid !== "Disponible") {
                    const pub = allPublishers.find(p => p.id === uid);
                    if (pub) assignedPubs.push(pub);
                }
            });
            
            const locRequiresManager = (data.locationId && draftLocMapCache[data.locationId]?.requiresManager) || draftLocMapCache[data.location]?.requiresManager || false;
            
            draftSchedule.push({
                docId: doc.id,
                dateObj: new Date(data.date + 'T00:00:00'),
                dateString: data.date,
                location: data.location,
                locationId: data.locationId,
                time: data.time,
                capacity: data.capacity,
                participantIds: data.participants || [],
                assigned: assignedPubs,
                requiresManager: locRequiresManager
            });
        });
        
        // Show container if there is AT LEAST ONE document in the snapshot (even if markedForDeletion)
        // so the user can still click 'Guardar y Publicar' to execute the deletions.
        if(!snapshot.empty) {
            document.getElementById('schedule-preview-container').style.display = 'block';
            renderPreviewTable();
        } else {
            document.getElementById('schedule-preview-container').style.display = 'none';
        }
    }, error => {
        console.error("Error fetching draft: ", error);
    });
}

async function adminResetPassword() {
  const newPassword = document.getElementById('pub-password').value;
  if (!newPassword || newPassword.length < 6) {
      showToast("La contraseña debe tener al menos 6 caracteres.", "error");
      return;
  }
  
  if (!currentLinkedUserDocId) {
      showToast("No hay una cuenta vinculada para restablecer.", "error");
      return;
  }
  
  const isConfirmed = await showConfirm(`¿Estás seguro de forzar el cambio de contraseña para este usuario?`, "Restablecer Contraseña");
  if (!isConfirmed) return;
  
  const btn = document.getElementById('btn-reset-pw');
  btn.innerText = "Cambiando..."; btn.disabled = true;
  
  try {
      const resetUserPassword = firebase.functions().httpsCallable('resetUserPassword');
      await resetUserPassword({ uid: currentLinkedUserDocId, newPassword: newPassword });
      showToast("Contraseña actualizada exitosamente.");
      document.getElementById('pub-password').value = '';
  } catch (error) {
      showToast("Error al restablecer: " + error.message, "error");
      console.error(error);
  } finally {
      btn.innerText = "Restablecer"; btn.disabled = false;
  }
}

// --- DRAFT STATISTICS ---
function openDraftStatsModal() {
  if (!draftSchedule || draftSchedule.length === 0) {
      showToast("No hay turnos en el borrador para analizar.", "error");
      return;
  }

  let totalShifts = draftSchedule.length;
  let emptySpots = 0;
  let pubCounts = {};

  // Find all availability keys present in the current draft schedule
  const draftAvailKeys = new Set();
  const daysMap = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  draftSchedule.forEach(shift => {
      const shiftDateObj = new Date(shift.dateString + 'T00:00:00');
      const dayName = daysMap[shiftDateObj.getDay()];
      const startTime = shift.time.split('-')[0].trim();
      draftAvailKeys.add(`${shift.locationId}_${dayName}_${startTime}`);
  });

  // Initialize counts for active publishers who are actually available for the drafted shifts (including sibling locations)
  const equivMap = buildEquivalentAvailKeysMap(allActiveLocationsCache);
  allPublishers.forEach(pub => {
      if (pub.status !== 'Entrenamiento' && !isPublisherInactive(pub)) { // Exclude trainees and inactive publishers from stats
          const isAvailableForDraft = Array.from(draftAvailKeys).some(availKey => isPubAvailableForSlot(pub, availKey, equivMap));
          if (isAvailableForDraft) {
              pubCounts[pub.id] = 0;
          }
      }
  });

  // Count assignments and empty spots
  draftSchedule.forEach(shift => {
      const assignedCount = shift.assigned.filter(p => p.id && p.id !== "Disponible").length;
      emptySpots += Math.max(0, shift.capacity - assignedCount);

      shift.assigned.forEach(p => {
          if (p.id && p.id !== "Disponible" && pubCounts[p.id] !== undefined) {
              pubCounts[p.id]++;
          }
      });
  });

  // Calculate Distribution
  const distribution = { 0: [], 1: [], 2: [], 3: [], 4: [], '5+': [] };

  Object.keys(pubCounts).forEach(pubId => {
      const count = pubCounts[pubId];
      const pub = allPublishers.find(p => p.id === pubId);
      if (!pub) return;

      if (count === 0) distribution[0].push(pub);
      else if (count === 1) distribution[1].push(pub);
      else if (count === 2) distribution[2].push(pub);
      else if (count === 3) distribution[3].push(pub);
      else if (count === 4) distribution[4].push(pub);
      else distribution['5+'].push(pub);
  });

  // Populate Header
  document.getElementById('stat-total-shifts').innerText = totalShifts;
  document.getElementById('stat-empty-spots').innerText = emptySpots;

  // Build Distribution Bars
  const distContainer = document.getElementById('stat-distribution-bars');
  distContainer.innerHTML = '';

  const maxGroupSize = Math.max(...Object.values(distribution).map(arr => arr.length)) || 1; // Prevent division by zero

  ['0', '1', '2', '3', '4', '5+'].forEach(key => {
      const count = distribution[key].length;
      const pct = (count / maxGroupSize) * 100;
      const barColor = key === '0' || key === '1' ? '#dc3545' : '#5d7aa9';

      distContainer.innerHTML += `
        <div style="display:flex; align-items:center; margin-bottom:8px;">
            <span style="width:70px; font-weight:600; color:#555;">${key} turnos:</span>
            <div style="flex:1; background:#ddd; height:12px; border-radius:6px; overflow:hidden; margin:0 10px;">
                <div style="width:${pct}%; background:${barColor}; height:100%; transition: width 0.5s;"></div>
            </div>
            <span style="width:30px; text-align:right; color:#333; font-weight:bold;">${count}</span>
        </div>
      `;
  });

  // Build "Needs Attention" List
  const attentionList = document.getElementById('stat-attention-list');
  attentionList.innerHTML = '';

  const needyPubs = [...distribution[0], ...distribution[1]].sort((a,b) => (a.firstName || '').localeCompare(b.firstName || ''));
  if (needyPubs.length === 0) {
      attentionList.innerHTML = '<li style="list-style:none; color:#28a745; font-weight:bold;">✅ ¡Excelente! Todos los publicadores aprobados tienen al menos 2 turnos.</li>';
  } else {
      needyPubs.forEach(pub => {
          const shiftCount = pubCounts[pub.id];
          const badge = shiftCount === 0 ? `<span style="background:#dc3545; color:white; padding:2px 6px; border-radius:4px; font-size:0.8em; margin-left:5px;">0 Turnos</span>` : `<span style="background:#f59f00; color:white; padding:2px 6px; border-radius:4px; font-size:0.8em; margin-left:5px;">1 Turno</span>`;
          attentionList.innerHTML += `<li style="margin-bottom:5px;"><strong>${pub.firstName} ${pub.lastName || ''}</strong> ${badge}</li>`;
      });
  }

  document.getElementById('stats-modal').style.display = 'flex';
}

function closeDraftStatsModal() {
    document.getElementById('stats-modal').style.display = 'none';
}

// ==========================================
// TAB 4: DISPONIBILIDAD
// ==========================================
let availLocationsCache = [];

async function loadAvailabilityLocations() {
    const locSelect = document.getElementById('avail-loc-select');
    locSelect.innerHTML = '<option value="">Cargando ubicaciones...</option>';

    try {
        const snap = await db.collection('locations').where('isActive', '==', true).get();
        availLocationsCache = [];
        snap.forEach(doc => {
            const data = doc.data();
            data.id = doc.id;
            availLocationsCache.push(data);
        });

        locSelect.innerHTML = '<option value="">Selecciona una ubicación</option>';
        availLocationsCache.forEach(loc => {
            locSelect.innerHTML += `<option value="${loc.id}">${loc.name}</option>`;
        });

        document.getElementById('avail-shift-select').innerHTML = '<option value="">Selecciona una ubicación primero</option>';
        document.getElementById('avail-results').style.display = 'none';
    } catch (e) {
        locSelect.innerHTML = '<option value="">Error al cargar ubicaciones</option>';
        console.error(e);
    }
}

function loadAvailabilityShifts() {
    const locId = document.getElementById('avail-loc-select').value;
    const shiftSelect = document.getElementById('avail-shift-select');

    if (!locId) {
        shiftSelect.innerHTML = '<option value="">Selecciona una ubicación primero</option>';
        document.getElementById('avail-results').style.display = 'none';
        return;
    }

    const loc = availLocationsCache.find(l => l.id === locId);
    if (!loc || !loc.templates || loc.templates.length === 0) {
        shiftSelect.innerHTML = '<option value="">No hay turnos para esta ubicación</option>';
        document.getElementById('avail-results').style.display = 'none';
        return;
    }

    shiftSelect.innerHTML = '<option value="">Selecciona un turno</option>';

    // Sort templates by day and then time for better UX
    const daysOrder = { 'Lunes': 1, 'Martes': 2, 'Miércoles': 3, 'Jueves': 4, 'Viernes': 5, 'Sábado': 6, 'Domingo': 7 };
    const sortedTemplates = [...loc.templates].sort((a, b) => {
        if (daysOrder[a.day] !== daysOrder[b.day]) {
            return daysOrder[a.day] - daysOrder[b.day];
        }
        return a.startTime.localeCompare(b.startTime);
    });

    sortedTemplates.forEach(t => {
        const availKey = `${locId}_${t.day}_${t.startTime}`;
        shiftSelect.innerHTML += `<option value="${availKey}">${t.day} | ${t.startTime} - ${t.endTime}</option>`;
    });

    document.getElementById('avail-results').style.display = 'none';
}

function checkAvailability() {
    const availKey = document.getElementById('avail-shift-select').value;
    if (!availKey) {
        document.getElementById('avail-results').style.display = 'none';
        return;
    }

    const equivMap = buildEquivalentAvailKeysMap(availLocationsCache);
    const availablePubs = allPublishers.filter(pub =>
        pub.status !== 'Entrenamiento' &&
        !isPublisherInactive(pub) &&
        isPubAvailableForSlot(pub, availKey, equivMap)
    );

    availablePubs.sort((a, b) => (a.firstName || '').localeCompare(b.firstName || ''));

    document.getElementById('avail-count').innerText = availablePubs.length;

    const listDiv = document.getElementById('avail-list');
    listDiv.innerHTML = '';

    if (availablePubs.length === 0) {
        listDiv.innerHTML = '<p style="color: #666; font-style: italic;">No hay publicadores disponibles para este turno.</p>';
    } else {
        availablePubs.forEach(pub => {
            listDiv.innerHTML += `
                <div style="background: #f9f9f9; padding: 12px; border: 1px solid #eee; border-radius: 6px; display: flex; align-items: center; gap: 10px;">
                    <span class="material-symbols-outlined" style="color:#5d7aa9;">${pub.gender === 'M' ? 'woman' : 'man'}</span>
                    <strong style="color: #333;">${pub.firstName} ${pub.lastName || ''}</strong>
                </div>
            `;
        });
    }

    document.getElementById('avail-results').style.display = 'block';
}

// ==========================================
// PUBLISHER SHIFT & CANCELLATION HISTORY + TAB 5: INFORMES
// ==========================================
let adminShiftsCache = [];

function isAdminShiftFinished(shift) {
    if (!shift || !shift.date) return false;
    const parts = (shift.time || '').split('-');
    const endTime = (parts[1] || parts[0] || '23:59').trim();
    const shiftEndDate = new Date(`${shift.date}T${endTime}:00`);
    if (isNaN(shiftEndDate.getTime())) {
        const todayStr = formatDate(new Date());
        return shift.date < todayStr;
    }
    return shiftEndDate <= new Date();
}

function getPublisherNameById(id) {
    const p = allPublishers.find(x => x.id === id);
    return p ? `${p.firstName || ''} ${p.lastName || ''}`.trim() : 'Desconocido';
}

function getReportForPublisherShift(pub, shift) {
    if (!pub || !shift) return null;
    if (pub.shiftReports && pub.shiftReports[shift.id]) {
        return pub.shiftReports[shift.id];
    }
    if (shift.reports && shift.reports[pub.id]) {
        return shift.reports[pub.id];
    }
    return null;
}

async function loadPublisherShiftHistory(pub) {
    const historyContainer = document.getElementById('view-pub-history-container');
    try {
        const shiftsSnap = await db.collection('shifts').orderBy('date', 'desc').get();
        adminShiftsCache = [];
        shiftsSnap.forEach(doc => {
            const d = doc.data();
            d.id = doc.id;
            adminShiftsCache.push(d);
        });

        const assignedShifts = adminShiftsCache.filter(s => Array.isArray(s.participants) && s.participants.includes(pub.id));
        let totalInteractions = 0;

        assignedShifts.forEach(s => {
            const rep = getReportForPublisherShift(pub, s);
            if (rep && (!rep.reportStatus || rep.reportStatus === 'completed') && typeof rep.interactions === 'number') {
                totalInteractions += rep.interactions;
            }
        });

        // Build unified cancellation entries (preserving legacy lastCancelledShift if present)
        const cancelEntries = [];
        const seenCancelKeys = new Set();

        if (Array.isArray(pub.cancellationHistory)) {
            pub.cancellationHistory.forEach(item => {
                const key = `${item.shiftId || 'legacy'}__${item.cancelledAt || item.date || ''}`;
                if (!seenCancelKeys.has(key)) {
                    seenCancelKeys.add(key);
                    cancelEntries.push(item);
                }
            });
        }

        // Also check shifts with cancelledParticipants in case any were logged there
        adminShiftsCache.forEach(s => {
            if (Array.isArray(s.cancelledParticipants)) {
                s.cancelledParticipants.forEach(cp => {
                    if (cp.publisherId === pub.id) {
                        const key = `${s.id}__${cp.cancelledAt || s.date || ''}`;
                        if (!seenCancelKeys.has(key)) {
                            seenCancelKeys.add(key);
                            cancelEntries.push({
                                shiftId: s.id,
                                date: s.date,
                                time: s.time,
                                location: s.location,
                                cancelledAt: cp.cancelledAt
                            });
                        }
                    }
                });
            }
        });

        // If legacy lastCancelledShift exists and isn't already represented in cancelEntries, include it
        if (pub.lastCancelledShift) {
            const alreadyIncluded = cancelEntries.some(c => c.cancelledAt === pub.lastCancelledShift);
            if (!alreadyIncluded) {
                cancelEntries.push({
                    shiftId: 'legacy',
                    date: pub.lastCancelledShift.split('T')[0],
                    time: '',
                    location: 'Cancelación registrada anteriormente',
                    cancelledAt: pub.lastCancelledShift,
                    isLegacy: true
                });
            }
        }

        const totalCancelCount = Math.max(getPublisherCancelCount(pub), cancelEntries.length);

        document.getElementById('view-pub-shifts-count').innerText = assignedShifts.length;
        document.getElementById('view-pub-cancels-count').innerText = totalCancelCount;
        document.getElementById('view-pub-interactions-count').innerText = totalInteractions;

        const timelineItems = [];

        assignedShifts.forEach(s => {
            const finished = isAdminShiftFinished(s);
            const others = (s.participants || []).filter(uid => uid && uid !== 'Disponible' && uid !== pub.id).map(uid => getPublisherNameById(uid));
            const partnerStr = others.length > 0 ? others.join(', ') : 'Solo/a';
            const myReport = getReportForPublisherShift(pub, s);
            timelineItems.push({
                type: 'shift',
                sortDate: s.date || '',
                shift: s,
                finished: finished,
                partnerStr: partnerStr,
                report: myReport
            });
        });

        cancelEntries.forEach(c => {
            const sortDate = c.date || (c.cancelledAt ? c.cancelledAt.split('T')[0] : '');
            timelineItems.push({
                type: 'cancel',
                sortDate: sortDate,
                cancel: c
            });
        });

        timelineItems.sort((a, b) => (b.sortDate || '').localeCompare(a.sortDate || ''));

        if (timelineItems.length === 0) {
            historyContainer.innerHTML = '<p style="margin: 0; color: #666; font-size: 0.9em; text-align: center; font-style: italic;">No hay turnos ni cancelaciones registradas para este publicador.</p>';
            return;
        }

        historyContainer.innerHTML = '';
        timelineItems.forEach(item => {
            const row = document.createElement('div');
            if (item.type === 'cancel') {
                const c = item.cancel;
                const cancelDetails = c.isLegacy
                    ? `<div style="font-size: 0.85em; color: #721c24;">Fecha/hora de cancelación: <strong>${formatIsoTimestamp(c.cancelledAt)}</strong></div>`
                    : `<div style="font-size: 0.88em; color: #444;"><strong>${c.location || 'Ubicación'}</strong> • ${formatSpanishDate(c.date)} ${c.time ? `(${c.time})` : ''}</div>
                       <div style="font-size: 0.8em; color: #721c24; margin-top: 2px;">Cancelado el ${formatIsoTimestamp(c.cancelledAt)}</div>`;
                row.style.cssText = 'background: #fff5f5; border: 1px solid #f5c6cb; border-left: 4px solid #dc3545; border-radius: 6px; padding: 10px 12px;';
                row.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                        <strong style="color: #dc3545; font-size: 0.9em; display: flex; align-items: center; gap: 4px;">
                            <span class="material-symbols-outlined" style="font-size: 16px;">cancel</span> Turno Cancelado
                        </strong>
                        <span class="badge-red" style="margin: 0;">Cancelación</span>
                    </div>
                    ${cancelDetails}
                `;
            } else {
                const s = item.shift;
                const repStatus = (item.report && item.report.reportStatus) || 'completed';
                const badgeHtml = item.report && repStatus === 'cancelled'
                    ? `<span class="badge-red" style="margin: 0;">Cancelado (Informe)</span>`
                    : (item.finished
                        ? `<span class="badge-green" style="margin: 0;">Completado</span>`
                        : `<span class="badge-blue" style="margin: 0;">Próximo</span>`);
                let reportHtml = '';
                if (item.report) {
                    const repSummary = repStatus === 'cancelled'
                        ? `<span style="color:#dc3545; font-weight:600;">❌ Turno reportado como cancelado</span>`
                        : (repStatus === 'partner'
                            ? `<span style="color:#2c5282; font-weight:600;">🤝 Informe enviado por su compañero(a)</span>`
                            : `<strong>📋 Informe:</strong> ${item.report.interactions ?? 0} interacciones`);
                    reportHtml = `
                        <div style="margin-top: 6px; padding-top: 6px; border-top: 1px dashed #dce4ee; font-size: 0.85em; color: #155724; display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; flex-wrap: wrap;">
                            <div>
                                ${repSummary}
                                ${item.report.comments ? `<div style="font-style: italic; color: #333; margin-top: 3px;">"${item.report.comments}"</div>` : ''}
                            </div>
                            <div style="display: flex; gap: 6px;">
                                <button type="button" onclick="openAdminEditReportModal('${s.id}', '${pub.id}')" class="btn-action" style="background: #eef2f7; color: #2c5282; padding: 3px 8px; font-size: 0.82em;" title="Editar informe">
                                    <span class="material-symbols-outlined" style="font-size: 14px;">edit</span>
                                </button>
                                <button type="button" onclick="deleteAdminShiftReport('${s.id}', '${pub.id}')" class="btn-action" style="background: #fff5f5; color: #dc3545; border: 1px solid #f5c6cb; padding: 3px 8px; font-size: 0.82em;" title="Eliminar informe">
                                    <span class="material-symbols-outlined" style="font-size: 14px;">delete</span>
                                </button>
                            </div>
                        </div>
                    `;
                }
                row.style.cssText = 'background: white; border: 1px solid #e4e9f0; border-left: 4px solid ' + (item.finished ? '#28a745' : '#5d7aa9') + '; border-radius: 6px; padding: 10px 12px;';
                row.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                        <strong style="color: #2c5282; font-size: 0.92em;">${formatSpanishDate(s.date)} • ${s.time}</strong>
                        ${badgeHtml}
                    </div>
                    <div style="font-size: 0.86em; color: #444; margin-top: 4px;">
                        <strong>📍 ${s.location}</strong> &nbsp;|&nbsp; 👥 Con: ${item.partnerStr}
                    </div>
                    ${reportHtml}
                `;
            }
            historyContainer.appendChild(row);
        });
    } catch (e) {
        console.error("Error loading publisher shift history:", e);
        historyContainer.innerHTML = '<p style="margin: 0; color: #dc3545; font-size: 0.9em; text-align: center;">Error al cargar el historial.</p>';
    }
}

let monthlyHighlightsCache = { months: {} };
let currentReportsSubView = 'list';

async function loadShiftReports() {
    const container = document.getElementById('reports-list-container');
    if (!container) return;
    container.innerHTML = '<p style="color: #666; text-align: center;">Cargando informes de turno...</p>';

    try {
        const [pubSnap, shiftsSnap, locsSnap, hlDoc] = await Promise.all([
            db.collection('publishers').orderBy('firstName').get(),
            db.collection('shifts').orderBy('date', 'desc').get(),
            db.collection('locations').get(),
            db.collection('settings').doc('monthly_highlights').get().catch(() => null)
        ]);

        if (hlDoc && hlDoc.exists) {
            const hlData = hlDoc.data() || {};
            monthlyHighlightsCache = {
                months: (hlData.months && typeof hlData.months === 'object') ? hlData.months : {},
                updatedAt: hlData.updatedAt || null
            };
        } else {
            monthlyHighlightsCache = { months: {}, updatedAt: null };
        }

        allPublishers = [];
        pubSnap.forEach(doc => {
            const p = normalizeAdminPublisherData(doc.data());
            p.id = doc.id;
            allPublishers.push(p);
        });

        adminShiftsCache = [];
        const monthsSet = new Set();
        const locationsByKey = {};

        const registerReportLocation = (rawName) => {
            const baseName = getReportLocationName(rawName);
            if (!baseName) return;
            const key = baseName.toLowerCase();
            if (!locationsByKey[key]) {
                locationsByKey[key] = baseName;
            }
        };

        locsSnap.forEach(doc => {
            const l = doc.data();
            if (l && l.name) registerReportLocation(l.name);
        });

        shiftsSnap.forEach(doc => {
            const d = doc.data();
            d.id = doc.id;
            adminShiftsCache.push(d);
            if (d.date && d.date.length >= 7) {
                monthsSet.add(d.date.substring(0, 7));
            }
            if (d.location) {
                registerReportLocation(d.location);
            }
        });

        const monthSelect = document.getElementById('rep-month-filter');
        const currentSelectedMonth = monthSelect ? monthSelect.value : '';
        const sortedMonths = Array.from(monthsSet).sort().reverse();
        if (monthSelect) {
            monthSelect.innerHTML = '<option value="">Todos los meses</option>';
            sortedMonths.forEach(ym => {
                const sel = ym === currentSelectedMonth ? 'selected' : '';
                monthSelect.innerHTML += `<option value="${ym}" ${sel}>${formatMonthYearSpanish(ym)}</option>`;
            });
        }

        // Populate both Admin Operational Report & Participant Newsletter month selectors
        const hlMonthsSet = new Set(sortedMonths);
        Object.keys(monthlyHighlightsCache.months || {}).forEach(ym => {
            if (/^\d{4}-\d{2}$/.test(ym)) hlMonthsSet.add(ym);
        });
        if (hlMonthsSet.size === 0) {
            const now = new Date();
            hlMonthsSet.add(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
        }
        const sortedHlMonths = Array.from(hlMonthsSet).sort().reverse();
        const hlSelect = document.getElementById('hl-month-select');
        const hlAdminSelect = document.getElementById('hl-admin-month-select');

        const prevHlVal = (hlSelect && hlSelect.value) || (hlAdminSelect && hlAdminSelect.value) || '';
        let defaultHlMonth = sortedHlMonths[0];
        if (prevHlVal && hlMonthsSet.has(prevHlVal)) {
            defaultHlMonth = prevHlVal;
        } else if (currentSelectedMonth && hlMonthsSet.has(currentSelectedMonth)) {
            defaultHlMonth = currentSelectedMonth;
        } else {
            const mergedIdx = buildMergedShiftReportsIndex();
            const latestWithReport = sortedHlMonths.find(ym =>
                adminShiftsCache.some(s => s.date && s.date.startsWith(ym) && Object.keys(mergedIdx[s.id] || {}).length > 0)
            );
            if (latestWithReport) defaultHlMonth = latestWithReport;
        }

        if (hlSelect) {
            hlSelect.innerHTML = '';
            sortedHlMonths.forEach(ym => {
                const opt = document.createElement('option');
                opt.value = ym;
                const rec = monthlyHighlightsCache.months && monthlyHighlightsCache.months[ym];
                opt.textContent = formatMonthYearSpanish(ym) + (rec && rec.published ? ' (Publicado)' : '');
                if (ym === defaultHlMonth) opt.selected = true;
                hlSelect.appendChild(opt);
            });
        }
        if (hlAdminSelect) {
            hlAdminSelect.innerHTML = '';
            sortedHlMonths.forEach(ym => {
                const opt = document.createElement('option');
                opt.value = ym;
                opt.textContent = formatMonthYearSpanish(ym);
                if (ym === defaultHlMonth) opt.selected = true;
                hlAdminSelect.appendChild(opt);
            });
        }

        const locSelect = document.getElementById('rep-location-filter');
        const currentSelectedLoc = locSelect ? locSelect.value : '';
        const currentSelectedLocKey = currentSelectedLoc ? getReportLocationName(currentSelectedLoc).toLowerCase() : '';
        if (locSelect) {
            locSelect.innerHTML = '<option value="">Todas las ubicaciones</option>';
            Object.values(locationsByKey).sort((a, b) => a.localeCompare(b)).forEach(locName => {
                const sel = currentSelectedLocKey && locName.toLowerCase() === currentSelectedLocKey ? 'selected' : '';
                locSelect.innerHTML += `<option value="${locName.replace(/"/g, '&quot;')}" ${sel}>${locName}</option>`;
            });
        }

        renderShiftReports();
        if (currentReportsSubView === 'admin_report') {
            renderAdminMonthlyReport();
        } else if (currentReportsSubView === 'newsletter') {
            renderMonthlyHighlightsStudio();
        }
    } catch (e) {
        console.error("Error loading shift reports:", e);
        container.innerHTML = '<p style="color: #dc3545; text-align: center;">Error al cargar los informes.</p>';
    }
}

function renderShiftReports() {
    const container = document.getElementById('reports-list-container');
    if (!container) return;

    const monthFilter = (document.getElementById('rep-month-filter')?.value || '').trim();
    const locationFilter = (document.getElementById('rep-location-filter')?.value || '').trim();
    const statusFilter = document.getElementById('rep-status-filter')?.value || 'all';
    const searchQuery = (document.getElementById('rep-search-input')?.value || '').toLowerCase().trim();

    const submittedEntries = [];
    const pendingShifts = [];

    // Index all publisher shiftReports by shiftId -> { [pubId]: report }
    const pubReportsByShiftId = {};
    allPublishers.forEach(pub => {
        if (pub.shiftReports && typeof pub.shiftReports === 'object') {
            Object.keys(pub.shiftReports).forEach(sId => {
                if (!pubReportsByShiftId[sId]) pubReportsByShiftId[sId] = {};
                pubReportsByShiftId[sId][pub.id] = pub.shiftReports[sId];
            });
        }
    });

    const locationFilterKey = locationFilter ? getReportLocationName(locationFilter).toLowerCase() : '';

    adminShiftsCache.forEach(shift => {
        if (monthFilter && (!shift.date || !shift.date.startsWith(monthFilter))) {
            return;
        }
        const shiftBaseLoc = getReportLocationName(shift.location, 'Sin ubicación');
        if (locationFilterKey && shiftBaseLoc.toLowerCase() !== locationFilterKey) {
            return;
        }

        const combinedReportsMap = {
            ...(shift.reports || {}),
            ...(pubReportsByShiftId[shift.id] || {})
        };
        const reportKeys = Object.keys(combinedReportsMap);
        const realParticipants = (shift.participants || []).filter(id => id && id !== 'Disponible');

        if (reportKeys.length > 0) {
            reportKeys.forEach(pubId => {
                const rep = combinedReportsMap[pubId];
                if (!rep) return;
                const pubName = rep.publisherName || getPublisherNameById(pubId);
                const partners = realParticipants.filter(id => id !== pubId).map(id => getPublisherNameById(id));
                const partnerText = partners.length > 0 ? partners.join(', ') : (rep.partnerText || 'Solo/a');
                const repStatus = rep.reportStatus || 'completed';
                submittedEntries.push({
                    shift: shift,
                    publisherId: pubId,
                    publisherName: pubName,
                    partnerText: partnerText,
                    reportStatus: repStatus,
                    interactions: repStatus === 'completed' ? (Number(rep.interactions) || 0) : 0,
                    comments: (rep.comments || '').trim(),
                    updatedAt: rep.updatedAt || ''
                });
            });
        } else if (isAdminShiftFinished(shift) && realParticipants.length > 0) {
            const participantNames = realParticipants.map(id => getPublisherNameById(id)).join(', ');
            pendingShifts.push({
                shift: shift,
                participantNames: participantNames
            });
        }
    });

    // Update KPIs based on submitted reports matching month, location & search query
    const filteredSubmittedForKpi = submittedEntries.filter(entry => {
        if (!searchQuery) return true;
        const baseLoc = getReportLocationName(entry.shift.location, 'Ubicación');
        const haystack = `${entry.publisherName} ${entry.partnerText} ${baseLoc} ${entry.shift.location} ${entry.shift.date} ${formatSpanishDate(entry.shift.date)} ${entry.comments}`.toLowerCase();
        return haystack.includes(searchQuery);
    });

    const totalReports = filteredSubmittedForKpi.length;
    const totalInteractions = filteredSubmittedForKpi.reduce((sum, e) => sum + e.interactions, 0);
    const totalWithComments = filteredSubmittedForKpi.filter(e => e.comments.length > 0).length;

    document.getElementById('rep-kpi-total').innerText = totalReports;
    document.getElementById('rep-kpi-interactions').innerText = totalInteractions;
    document.getElementById('rep-kpi-comments').innerText = totalWithComments;

    container.innerHTML = '';

    if (statusFilter === 'pending') {
        const filteredPending = pendingShifts.filter(item => {
            if (!searchQuery) return true;
            const baseLoc = getReportLocationName(item.shift.location, 'Ubicación');
            const haystack = `${item.participantNames} ${baseLoc} ${item.shift.location} ${item.shift.date} ${formatSpanishDate(item.shift.date)}`.toLowerCase();
            return haystack.includes(searchQuery);
        });

        if (filteredPending.length === 0) {
            container.innerHTML = '<div style="text-align: center; padding: 30px; background: #f9f9f9; border-radius: 10px; border: 1px dashed #ccc; color: #666;">No hay turnos finalizados pendientes de informe con este filtro.</div>';
            return;
        }

        filteredPending.forEach(item => {
            const s = item.shift;
            const displayLoc = getReportLocationName(s.location, 'Ubicación');
            const card = document.createElement('div');
            card.style.cssText = 'background: white; border: 1px solid #eaeaea; border-left: 5px solid #f59f00; border-radius: 10px; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;';
            card.innerHTML = `
                <div>
                    <div style="font-weight: 600; color: #333; font-size: 1.05em;">${formatSpanishDate(s.date)} • ${s.time}</div>
                    <div style="color: #555; font-size: 0.92em; margin-top: 4px;">📍 <strong>${displayLoc}</strong> &nbsp;|&nbsp; 👥 Asignados: ${item.participantNames}</div>
                </div>
                <span class="badge-warning" style="padding: 6px 12px; font-size: 0.85em;">Sin Informe Aún</span>
            `;
            container.appendChild(card);
        });
        return;
    }

    const displayList = filteredSubmittedForKpi.filter(entry => {
        if (statusFilter === 'comments') return entry.comments.length > 0;
        if (statusFilter === 'starred') {
            const mKey = (entry.shift.date || '').substring(0, 7);
            return entry.comments.length > 0 && isReportStarred(entry.shift.id, entry.publisherId, mKey);
        }
        return true;
    });

    if (displayList.length === 0) {
        const emptyMsg = statusFilter === 'starred'
            ? 'Aún no hay experiencias destacadas con estos filtros. Usa el botón "Destacar" en cualquier informe con comentario.'
            : 'No se encontraron informes de turno para los filtros seleccionados.';
        container.innerHTML = `<div style="text-align: center; padding: 30px; background: #f9f9f9; border-radius: 10px; border: 1px dashed #ccc; color: #666;">${emptyMsg}</div>`;
        return;
    }

    displayList.forEach(entry => {
        const s = entry.shift;
        const entryMonthKey = (s.date || '').substring(0, 7);
        const hasComment = entry.comments.length > 0;
        const starred = hasComment && isReportStarred(s.id, entry.publisherId, entryMonthKey);

        const card = document.createElement('div');
        const borderLeftColor = entry.reportStatus === 'cancelled' ? '#dc3545' : (entry.reportStatus === 'partner' ? '#5d7aa9' : '#28a745');
        card.style.cssText = `background: white; border: 1px solid #eaeaea; border-left: 5px solid ${borderLeftColor}; border-radius: 10px; padding: 18px 20px; box-shadow: 0 2px 6px rgba(0,0,0,0.02);`;
        const commentBlock = hasComment
            ? `<div style="margin-top: 12px; background: ${starred ? '#fffbeb' : '#f8faff'}; border: 1px solid ${starred ? '#fde68a' : '#e2eaf5'}; border-radius: 8px; padding: 12px 15px; color: #2d3748; font-size: 0.95em; line-height: 1.5;">
                 <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px;">
                   <strong style="color: ${starred ? '#b45309' : '#5d7aa9'}; font-size: 0.82em; text-transform: uppercase;">${starred ? 'Experiencia Destacada para Resumen Mensual' : 'Experiencia / Comentario'}</strong>
                   <button type="button" class="btn-star-report ${starred ? 'starred' : ''}" onclick="toggleStarShiftReport('${s.id}', '${entry.publisherId}', '${entryMonthKey}')" title="${starred ? 'Quitar de experiencias destacadas del mes' : 'Destacar esta experiencia para el Resumen Mensual'}">
                     <span class="material-symbols-outlined" style="font-size: 16px; font-variation-settings: 'FILL' ${starred ? 1 : 0};">star</span>
                     ${starred ? 'Destacada' : 'Destacar'}
                   </button>
                 </div>
                 ${escapeHtmlForHighlights(entry.comments)}
               </div>`
            : `<div style="margin-top: 8px; font-size: 0.85em; color: #999; font-style: italic;">Sin comentarios adicionales.</div>`;

        const statusBadgeHtml = entry.reportStatus === 'cancelled'
            ? `<span class="badge-red" style="font-size: 0.9em; padding: 6px 12px; margin: 0;">❌ Turno Cancelado</span>`
            : (entry.reportStatus === 'partner'
                ? `<span class="badge-blue" style="font-size: 0.9em; padding: 6px 12px; margin: 0;">🤝 Reportado por compañero(a)</span>`
                : `<span class="badge-green" style="font-size: 0.9em; padding: 6px 12px; margin: 0;">🤝 ${entry.interactions} ${entry.interactions === 1 ? 'Interacción' : 'Interacciones'}</span>`);

        card.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; border-bottom: 1px solid #f0f0f0; padding-bottom: 10px;">
                <div>
                    <h4 style="margin: 0; color: #2c5282; font-size: 1.05em; display: flex; align-items: center; gap: 6px;">
                        <span class="material-symbols-outlined" style="font-size: 19px; color: #5d7aa9;">event</span>
                        ${formatSpanishDate(s.date)} <span style="color: #666; font-weight: normal; font-size: 0.9em;">(${s.time})</span>
                    </h4>
                    <div style="margin-top: 5px; font-size: 0.92em; color: #444;">
                        📍 <strong>${getReportLocationName(s.location, 'Ubicación')}</strong> &nbsp;•&nbsp; 👤 Reportado por: <strong>${entry.publisherName}</strong> (Con: ${entry.partnerText})
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    ${statusBadgeHtml}
                    <button type="button" onclick="openAdminEditReportModal('${s.id}', '${entry.publisherId}')" class="btn-action" style="background: #eef2f7; color: #2c5282; border: 1px solid #cdd8e6; padding: 6px 11px; font-size: 0.85em;" title="Editar este informe">
                        <span class="material-symbols-outlined" style="font-size: 16px;">edit</span> Editar
                    </button>
                    <button type="button" onclick="deleteAdminShiftReport('${s.id}', '${entry.publisherId}')" class="btn-action" style="background: #fff5f5; color: #dc3545; border: 1px solid #f5c6cb; padding: 6px 11px; font-size: 0.85em;" title="Eliminar este informe">
                        <span class="material-symbols-outlined" style="font-size: 16px;">delete</span> Eliminar
                    </button>
                </div>
            </div>
            ${commentBlock}
        `;
        container.appendChild(card);
    });
}

function handleAdminRepStatusChange() {
    const status = document.getElementById('admin-rep-status')?.value || 'completed';
    const interactionsGroup = document.getElementById('admin-rep-interactions-group');
    if (interactionsGroup) {
        interactionsGroup.style.display = status === 'completed' ? 'block' : 'none';
    }
}

function openAdminEditReportModal(shiftId, pubId) {
    const shift = adminShiftsCache.find(s => s.id === shiftId);
    const pub = allPublishers.find(p => p.id === pubId);
    if (!shift) {
        showToast("No se encontró el turno del informe.", "error");
        return;
    }

    const rep = (pub && getReportForPublisherShift(pub, shift)) || (shift.reports && shift.reports[pubId]) || {};
    const pubName = rep.publisherName || getPublisherNameById(pubId);
    const realParticipants = (shift.participants || []).filter(id => id && id !== 'Disponible' && id !== pubId);
    const partnerText = realParticipants.length > 0 ? realParticipants.map(id => getPublisherNameById(id)).join(', ') : (rep.partnerText || 'Solo/a');

    document.getElementById('admin-rep-shift-id').value = shiftId;
    document.getElementById('admin-rep-pub-id').value = pubId;
    document.getElementById('admin-rep-summary').innerHTML = `
        <div><strong>👤 Publicador:</strong> ${pubName} (Con: ${partnerText})</div>
        <div><strong>📍 Ubicación:</strong> ${getReportLocationName(shift.location, 'Ubicación')}</div>
        <div><strong>📅 Turno:</strong> ${formatSpanishDate(shift.date)} (${shift.time})</div>
    `;

    const repStatus = rep.reportStatus || 'completed';
    document.getElementById('admin-rep-status').value = repStatus;
    document.getElementById('admin-rep-interactions').value = rep.interactions !== undefined ? rep.interactions : 0;
    document.getElementById('admin-rep-comments').value = rep.comments || '';
    handleAdminRepStatusChange();

    document.getElementById('admin-edit-report-modal').style.display = 'flex';
}

function closeAdminEditReportModal() {
    const modal = document.getElementById('admin-edit-report-modal');
    if (modal) modal.style.display = 'none';
}

async function saveAdminEditedReport() {
    const shiftId = document.getElementById('admin-rep-shift-id').value;
    const pubId = document.getElementById('admin-rep-pub-id').value;
    if (!shiftId || !pubId) return;

    const shift = adminShiftsCache.find(s => s.id === shiftId);
    const pub = allPublishers.find(p => p.id === pubId);
    const repStatus = document.getElementById('admin-rep-status').value || 'completed';
    const interactionsRaw = document.getElementById('admin-rep-interactions').value;
    const interactions = repStatus === 'completed' ? Math.max(0, parseInt(interactionsRaw, 10) || 0) : 0;
    const comments = document.getElementById('admin-rep-comments').value.trim();

    const btn = document.getElementById('btn-admin-save-rep');
    if (btn) btn.disabled = true;

    try {
        const realParticipants = ((shift && shift.participants) || []).filter(id => id && id !== 'Disponible' && id !== pubId);
        const partnerText = realParticipants.length > 0 ? realParticipants.map(id => getPublisherNameById(id)).join(', ') : 'Solo/a';
        const pubName = getPublisherNameById(pubId);

        const updatedReport = {
            shiftId: shiftId,
            date: shift ? shift.date : '',
            time: shift ? shift.time : '',
            location: shift ? shift.location : '',
            partnerText: partnerText,
            publisherId: pubId,
            publisherName: pubName,
            reportStatus: repStatus,
            interactions: interactions,
            comments: comments,
            updatedAt: new Date().toISOString()
        };

        if (pub) {
            const cleanedMeta = Array.isArray(pub._metaAbsences)
                ? pub._metaAbsences.filter(m => !(m && m._metaType === 'report' && m.shiftId === shiftId))
                : [];
            const realAbs = Array.isArray(pub.absences)
                ? pub.absences.filter(item => item && !item._metaType && item.start && item.end)
                : [];
            await db.collection('publishers').doc(pubId).update({
                [`shiftReports.${shiftId}`]: updatedReport,
                absences: [...realAbs, ...cleanedMeta]
            });
            if (!pub.shiftReports) pub.shiftReports = {};
            pub.shiftReports[shiftId] = updatedReport;
            pub._metaAbsences = cleanedMeta;
        }

        if (shift && shift.reports && shift.reports[pubId]) {
            await db.collection('shifts').doc(shiftId).update({
                [`reports.${pubId}`]: updatedReport
            });
            shift.reports[pubId] = updatedReport;
        }

        closeAdminEditReportModal();
        showToast("Informe de turno actualizado con éxito.");
        renderShiftReports();
        if (currentReportsSubView === 'admin_report') {
            renderAdminMonthlyReport();
        } else if (currentReportsSubView === 'newsletter') {
            renderMonthlyHighlightsStudio();
        }
        if (currentViewId === pubId && document.getElementById('pub-view-modal')?.style.display === 'flex' && pub) {
            await loadPublisherShiftHistory(pub);
        }
    } catch (e) {
        console.error("Error updating report:", e);
        showToast("Error al actualizar el informe: " + e.message, "error");
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function deleteAdminShiftReport(shiftId, pubId) {
    if (!shiftId || !pubId) return;
    const pubName = getPublisherNameById(pubId);
    const confirmed = await showConfirm(`¿Estás seguro de eliminar el informe de turno enviado por ${pubName}?`, "Eliminar Informe", "#dc3545");
    if (!confirmed) return;

    try {
        const pub = allPublishers.find(p => p.id === pubId);
        const shift = adminShiftsCache.find(s => s.id === shiftId);

        if (pub) {
            const cleanedMeta = Array.isArray(pub._metaAbsences)
                ? pub._metaAbsences.filter(m => !(m && m._metaType === 'report' && m.shiftId === shiftId))
                : [];
            const realAbs = Array.isArray(pub.absences)
                ? pub.absences.filter(item => item && !item._metaType && item.start && item.end)
                : [];
            await db.collection('publishers').doc(pubId).update({
                [`shiftReports.${shiftId}`]: firebase.firestore.FieldValue.delete(),
                absences: [...realAbs, ...cleanedMeta]
            });
            if (pub.shiftReports) {
                delete pub.shiftReports[shiftId];
            }
            pub._metaAbsences = cleanedMeta;
        }

        if (shift && shift.reports && shift.reports[pubId]) {
            await db.collection('shifts').doc(shiftId).update({
                [`reports.${pubId}`]: firebase.firestore.FieldValue.delete()
            });
            delete shift.reports[pubId];
        }

        showToast("Informe eliminado exitosamente.");
        renderShiftReports();
        if (currentReportsSubView === 'admin_report') {
            renderAdminMonthlyReport();
        } else if (currentReportsSubView === 'newsletter') {
            renderMonthlyHighlightsStudio();
        }
        if (currentViewId === pubId && document.getElementById('pub-view-modal')?.style.display === 'flex' && pub) {
            await loadPublisherShiftHistory(pub);
        }
    } catch (e) {
        console.error("Error deleting shift report:", e);
        showToast("Error al eliminar el informe: " + e.message, "error");
    }
}

// ==========================================
// ADMIN INTERNAL REPORT & PARTICIPANT NEWSLETTER STUDIO
// ==========================================
const HL_MONTH_NAMES_ES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];
const HL_MONTH_SHORT_ES = [
    "Ene", "Feb", "Mar", "Abr", "May", "Jun",
    "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"
];

let editingNewsletterExperienceKey = null;

function escapeHtmlForHighlights(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatMonthYearSpanish(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '';
    const [y, m] = ym.split('-');
    const idx = parseInt(m, 10) - 1;
    return `${HL_MONTH_NAMES_ES[idx] || m} ${y}`;
}

function formatShortMonthSpanish(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '';
    const [y, m] = ym.split('-');
    const idx = parseInt(m, 10) - 1;
    return `${HL_MONTH_SHORT_ES[idx] || m} '${y.slice(-2)}`;
}

function getPreviousMonthKey(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return '';
    const [yStr, mStr] = ym.split('-');
    let y = parseInt(yStr, 10);
    let m = parseInt(mStr, 10) - 1;
    if (m < 1) {
        m = 12;
        y -= 1;
    }
    return `${y}-${String(m).padStart(2, '0')}`;
}

function getLastNMonthKeys(endYm, count = 6) {
    const keys = [];
    let cursor = endYm;
    for (let i = 0; i < count; i++) {
        if (!cursor) break;
        keys.unshift(cursor);
        cursor = getPreviousMonthKey(cursor);
    }
    return keys;
}

function getStarKey(shiftId, pubId) {
    return `${shiftId}__${pubId}`;
}

function getDefaultNewsletterHeadline(monthKey) {
    return `Boletín de ${formatMonthYearSpanish(monthKey)}`;
}

function getDefaultNewsletterSubtitle() {
    return 'Agradecemos el entusiasmo y el apoyo constante de cada hermano en la predicación pública.';
}

function getDefaultNewsletterFields(monthKey, data) {
    const monthLabel = (data && data.monthLabel) || formatMonthYearSpanish(monthKey);
    const cur = (data && data.current) || {};
    const deltas = (data && data.deltas) || {};
    const interactions = Number(cur.totalInteractions) || 0;
    const completedShifts = Number(cur.completedShifts) || 0;
    const activePubs = Number(cur.activePublishersCount) || 0;
    const expCount = Number(cur.experiencesCount) || 0;

    const positiveGrowthNote = (deltas.interactions && deltas.interactions.direction === 'up')
        ? deltas.interactions.text.replace(' vs. mes anterior', ' vs. mes ant.')
        : 'Conversaciones en el mes';

    return {
        mastheadLeft: 'PPAM Encarnación',
        mastheadRight: `Boletín Mensual · ${monthLabel}`,
        editionKicker: `Edición de ${monthLabel}`,
        showMetricsBand: true,
        metric1Value: String(interactions),
        metric1Label: 'Interacciones',
        metric1Sub: positiveGrowthNote,
        metric2Value: String(completedShifts),
        metric2Label: 'Turnos Realizados',
        metric2Sub: 'Presencia constante en los puntos',
        metric3Value: String(activePubs),
        metric3Label: 'Publicadores Participantes',
        metric3Sub: `${expCount} ${expCount === 1 ? 'experiencia compartida' : 'experiencias compartidas'}`,
        noteSectionTitle: 'Nota del Mes',
        featuredSectionTitle: 'Experiencias del Mes',
        moreStoriesSectionTitle: 'Más Experiencias',
        showTrendChart: true,
        trendSectionTitle: 'Nuestro Ritmo en los Últimos 6 Meses',
        trendSectionSubtitle: 'Interacciones por mes',
        footerLeft: 'PPAM Encarnación · Predicación Pública',
        footerRight: 'Gracias por su valioso apoyo este mes'
    };
}

function getHighlightsMonthRecord(monthKey) {
    if (!monthlyHighlightsCache || typeof monthlyHighlightsCache !== 'object') {
        monthlyHighlightsCache = { months: {} };
    }
    if (!monthlyHighlightsCache.months || typeof monthlyHighlightsCache.months !== 'object') {
        monthlyHighlightsCache.months = {};
    }
    const existing = monthlyHighlightsCache.months[monthKey] || {};
    const rawEdits = (existing.editedExperiences && typeof existing.editedExperiences === 'object')
        ? existing.editedExperiences
        : {};
    const clonedEdits = {};
    Object.keys(rawEdits).forEach(k => {
        if (rawEdits[k] && typeof rawEdits[k] === 'object') {
            clonedEdits[k] = {
                title: typeof rawEdits[k].title === 'string' ? rawEdits[k].title : '',
                text: typeof rawEdits[k].text === 'string' ? rawEdits[k].text : '',
                authorOverride: typeof rawEdits[k].authorOverride === 'string' ? rawEdits[k].authorOverride : '',
                locationOverride: typeof rawEdits[k].locationOverride === 'string' ? rawEdits[k].locationOverride : '',
                dateOverride: typeof rawEdits[k].dateOverride === 'string' ? rawEdits[k].dateOverride : ''
            };
        }
    });

    const rawCustomExp = (existing.customExperiences && typeof existing.customExperiences === 'object')
        ? existing.customExperiences
        : {};
    const clonedCustomExp = {};
    Object.keys(rawCustomExp).forEach(k => {
        if (rawCustomExp[k] && typeof rawCustomExp[k] === 'object') {
            clonedCustomExp[k] = {
                title: typeof rawCustomExp[k].title === 'string' ? rawCustomExp[k].title : '',
                comments: typeof rawCustomExp[k].comments === 'string' ? rawCustomExp[k].comments : '',
                location: typeof rawCustomExp[k].location === 'string' ? rawCustomExp[k].location : '',
                dateLabel: typeof rawCustomExp[k].dateLabel === 'string' ? rawCustomExp[k].dateLabel : '',
                publisherName: typeof rawCustomExp[k].publisherName === 'string' ? rawCustomExp[k].publisherName : ''
            };
        }
    });

    const rawCustomFields = (existing.customFields && typeof existing.customFields === 'object')
        ? { ...existing.customFields }
        : {};

    return {
        starredKeys: Array.isArray(existing.starredKeys) ? existing.starredKeys.slice() : [],
        featuredKeys: Array.isArray(existing.featuredKeys) ? existing.featuredKeys.slice() : null,
        editedExperiences: clonedEdits,
        customExperiences: clonedCustomExp,
        customFields: rawCustomFields,
        newsletterHeadline: typeof existing.newsletterHeadline === 'string' ? existing.newsletterHeadline : '',
        newsletterSubtitle: typeof existing.newsletterSubtitle === 'string' ? existing.newsletterSubtitle : '',
        adminNote: typeof existing.adminNote === 'string' ? existing.adminNote : '',
        anonymousQuotes: Boolean(existing.anonymousQuotes),
        published: Boolean(existing.published),
        publishedAt: existing.publishedAt || null,
        snapshot: existing.snapshot || null
    };
}

function getEffectiveFeaturedKeys(rec) {
    if (!rec) return [];
    if (Array.isArray(rec.featuredKeys)) {
        return rec.featuredKeys.filter(k => rec.starredKeys.includes(k));
    }
    return rec.starredKeys.length > 0 ? [rec.starredKeys[0]] : [];
}

function isReportStarred(shiftId, pubId, monthKey) {
    if (!monthKey || !monthlyHighlightsCache || !monthlyHighlightsCache.months) return false;
    const rec = monthlyHighlightsCache.months[monthKey];
    if (!rec || !Array.isArray(rec.starredKeys)) return false;
    return rec.starredKeys.includes(getStarKey(shiftId, pubId));
}

function buildMergedShiftReportsIndex() {
    const pubReportsByShiftId = {};
    allPublishers.forEach(pub => {
        if (pub.shiftReports && typeof pub.shiftReports === 'object') {
            Object.keys(pub.shiftReports).forEach(sId => {
                if (!pubReportsByShiftId[sId]) pubReportsByShiftId[sId] = {};
                pubReportsByShiftId[sId][pub.id] = pub.shiftReports[sId];
            });
        }
    });

    const mergedByShiftId = {};
    adminShiftsCache.forEach(shift => {
        mergedByShiftId[shift.id] = {
            ...(shift.reports || {}),
            ...(pubReportsByShiftId[shift.id] || {})
        };
    });
    return mergedByShiftId;
}

function computeSingleMonthMetrics(monthKey, mergedByShiftId) {
    let totalInteractions = 0;
    let completedShifts = 0;
    let cancelledShifts = 0;
    let finishedShiftsWithParticipants = 0;
    let reportedFinishedShifts = 0;
    let totalSubmittedReports = 0;
    let experiencesCount = 0;
    const activePublisherIds = new Set();
    const commentEntries = [];
    const pendingShiftItems = [];
    const locationMap = {};

    const ensureLoc = (locName) => {
        const displayName = getReportLocationName(locName, 'Sin ubicación');
        const key = displayName.toLowerCase();
        if (!locationMap[key]) {
            locationMap[key] = {
                location: displayName,
                completedShifts: 0,
                cancelledShifts: 0,
                pendingShifts: 0,
                interactions: 0,
                commentsCount: 0
            };
        }
        return locationMap[key];
    };

    adminShiftsCache.forEach(shift => {
        if (!shift.date || !shift.date.startsWith(monthKey)) return;

        const baseLocation = getReportLocationName(shift.location, 'Ubicación');
        const locBucket = ensureLoc(shift.location);
        const realParticipants = (shift.participants || []).filter(id => id && id !== 'Disponible');
        const reportsMap = mergedByShiftId[shift.id] || {};
        const reportKeys = Object.keys(reportsMap);
        const shiftFinished = isAdminShiftFinished(shift);

        if (shiftFinished && realParticipants.length > 0) {
            finishedShiftsWithParticipants += 1;
            realParticipants.forEach(pid => activePublisherIds.add(pid));
            if (reportKeys.length > 0) {
                reportedFinishedShifts += 1;
            } else {
                locBucket.pendingShifts += 1;
                pendingShiftItems.push({
                    shiftId: shift.id,
                    date: shift.date,
                    dateLabel: formatSpanishDate(shift.date),
                    time: shift.time || '',
                    location: baseLocation,
                    participantsText: realParticipants.map(id => getPublisherNameById(id)).join(', ')
                });
            }
        }

        let shiftHasCompleted = false;
        let shiftHasCancelled = false;

        reportKeys.forEach(pubId => {
            const rep = reportsMap[pubId];
            if (!rep) return;
            totalSubmittedReports += 1;
            activePublisherIds.add(pubId);
            const repStatus = rep.reportStatus || 'completed';
            const interactions = repStatus === 'completed' ? (Number(rep.interactions) || 0) : 0;
            const comments = (rep.comments || '').trim();

            if (repStatus === 'completed') {
                shiftHasCompleted = true;
                totalInteractions += interactions;
                locBucket.interactions += interactions;
            } else if (repStatus === 'partner') {
                shiftHasCompleted = true;
            } else if (repStatus === 'cancelled') {
                shiftHasCancelled = true;
            }

            if (comments.length > 0) {
                experiencesCount += 1;
                locBucket.commentsCount += 1;
                const pubName = rep.publisherName || getPublisherNameById(pubId);
                commentEntries.push({
                    starKey: getStarKey(shift.id, pubId),
                    shiftId: shift.id,
                    publisherId: pubId,
                    publisherName: pubName,
                    date: shift.date,
                    dateLabel: formatSpanishDate(shift.date),
                    time: shift.time || '',
                    location: baseLocation,
                    interactions: interactions,
                    comments: comments,
                    reportStatus: repStatus
                });
            }
        });

        if (shiftHasCompleted) {
            completedShifts += 1;
            locBucket.completedShifts += 1;
        } else if (shiftHasCancelled) {
            cancelledShifts += 1;
            locBucket.cancelledShifts += 1;
        }
    });

    const reportCompletionRate = finishedShiftsWithParticipants > 0
        ? Math.min(100, Math.round((reportedFinishedShifts / finishedShiftsWithParticipants) * 100))
        : (totalSubmittedReports > 0 ? 100 : 0);

    const locationBreakdown = Object.values(locationMap)
        .filter(item => item.completedShifts > 0 || item.cancelledShifts > 0 || item.pendingShifts > 0 || item.interactions > 0)
        .map(item => ({
            ...item,
            avgInteractions: item.completedShifts > 0 ? (item.interactions / item.completedShifts) : 0
        }))
        .sort((a, b) => b.interactions - a.interactions || b.completedShifts - a.completedShifts || a.location.localeCompare(b.location));

    commentEntries.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.interactions - a.interactions);
    pendingShiftItems.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    return {
        monthKey,
        totalInteractions,
        completedShifts,
        cancelledShifts,
        pendingShiftsCount: pendingShiftItems.length,
        pendingShiftItems,
        finishedShiftsWithParticipants,
        reportedFinishedShifts,
        totalSubmittedReports,
        reportCompletionRate,
        experiencesCount,
        activePublishersCount: activePublisherIds.size,
        avgInteractionsPerShift: completedShifts > 0 ? (totalInteractions / completedShifts) : 0,
        locationBreakdown,
        commentEntries
    };
}

function buildDeltaDescriptor(currentVal, prevVal, isPercentagePoints = false) {
    const diff = currentVal - prevVal;
    if (isPercentagePoints) {
        if (diff > 0) return { direction: 'up', cls: 'hl-delta-up', text: `▲ +${diff} pts vs. mes anterior` };
        if (diff < 0) return { direction: 'down', cls: 'hl-delta-down', text: `▼ ${diff} pts vs. mes anterior` };
        return { direction: 'flat', cls: 'hl-delta-flat', text: 'Sin cambio vs. mes anterior' };
    }
    if (prevVal === 0 && currentVal === 0) {
        return { direction: 'flat', cls: 'hl-delta-flat', text: 'Sin datos en mes anterior' };
    }
    if (prevVal === 0 && currentVal > 0) {
        return { direction: 'up', cls: 'hl-delta-up', text: `▲ +${currentVal} vs. mes anterior` };
    }
    const pct = Math.round((diff / prevVal) * 100);
    if (diff > 0) return { direction: 'up', cls: 'hl-delta-up', text: `▲ +${pct}% (+${diff}) vs. mes anterior` };
    if (diff < 0) return { direction: 'down', cls: 'hl-delta-down', text: `▼ ${pct}% (${diff}) vs. mes anterior` };
    return { direction: 'flat', cls: 'hl-delta-flat', text: 'Sin cambio vs. mes anterior' };
}

function computeMonthlyHighlightsData(monthKey) {
    const mergedByShiftId = buildMergedShiftReportsIndex();
    const current = computeSingleMonthMetrics(monthKey, mergedByShiftId);
    const prevMonthKey = getPreviousMonthKey(monthKey);
    const previous = computeSingleMonthMetrics(prevMonthKey, mergedByShiftId);

    const trendKeys = getLastNMonthKeys(monthKey, 6);
    const trend6m = trendKeys.map(ym => {
        const m = ym === monthKey ? current : (ym === prevMonthKey ? previous : computeSingleMonthMetrics(ym, mergedByShiftId));
        return {
            ym,
            shortLabel: formatShortMonthSpanish(ym),
            label: formatMonthYearSpanish(ym),
            interactions: m.totalInteractions,
            completedShifts: m.completedShifts
        };
    });

    const deltas = {
        interactions: buildDeltaDescriptor(current.totalInteractions, previous.totalInteractions, false),
        completedShifts: buildDeltaDescriptor(current.completedShifts, previous.completedShifts, false),
        reportCompletionRate: buildDeltaDescriptor(current.reportCompletionRate, previous.reportCompletionRate, true),
        experiencesCount: buildDeltaDescriptor(current.experiencesCount, previous.experiencesCount, false)
    };

    return {
        monthKey,
        monthLabel: formatMonthYearSpanish(monthKey),
        prevMonthKey,
        prevMonthLabel: formatMonthYearSpanish(prevMonthKey),
        current,
        previous,
        deltas,
        trend6m
    };
}

function buildHighlightsTrendSvg(trend6m, activeMonthKey, options = {}) {
    const interactive = Boolean(options.interactive);
    const editorial = Boolean(options.editorial);
    const svgWidth = 640;
    const svgHeight = editorial ? 178 : 205;
    const padLeft = 24;
    const padRight = 24;
    const padTop = 28;
    const padBottom = editorial ? 38 : 46;
    const chartH = svgHeight - padTop - padBottom;
    const chartW = svgWidth - padLeft - padRight;

    const maxVal = Math.max(10, ...trend6m.map(item => Number(item.interactions) || 0));
    const gridColor = editorial ? '#E5DFD5' : '#e2e8f0';
    const activeFill = editorial ? '#1E3A5F' : '#2c5282';
    const inactiveFill = editorial ? '#C7BBA8' : '#8aa3c7';
    const zeroFill = editorial ? '#EAE4DA' : '#e2e8f0';
    const activeText = editorial ? '#1C1917' : '#1e293b';
    const mutedText = editorial ? '#78716C' : '#64748b';

    let gridSvg = '';
    [0, 0.5, 1].forEach(step => {
        const y = Math.round(padTop + chartH * (1 - step));
        gridSvg += `<line x1="${padLeft}" y1="${y}" x2="${svgWidth - padRight}" y2="${y}" stroke="${gridColor}" stroke-width="1" />`;
    });

    const slotW = chartW / Math.max(1, trend6m.length);
    const barW = Math.min(52, Math.max(26, Math.floor(slotW * 0.46)));

    let barsSvg = '';
    trend6m.forEach((item, idx) => {
        const val = Number(item.interactions) || 0;
        const shifts = Number(item.completedShifts) || 0;
        const isActive = item.ym === activeMonthKey;
        const barH = val > 0 ? Math.max(6, Math.round((val / maxVal) * chartH)) : 2;
        const cx = padLeft + slotW * idx + slotW / 2;
        const x = Math.round(cx - barW / 2);
        const y = Math.round(padTop + chartH - barH);
        const fill = isActive ? activeFill : (val > 0 ? inactiveFill : zeroFill);
        const clickAttr = interactive ? `class="hl-chart-bar-group" onclick="handleHighlightsMonthChange('${item.ym}')"` : '';

        barsSvg += `
            <g ${clickAttr}>
                <title>${escapeHtmlForHighlights(item.label)}: ${val} interacciones · ${shifts} turnos completados</title>
                <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="4" fill="${fill}" />
                <text x="${cx}" y="${Math.max(14, y - 8)}" text-anchor="middle" fill="${isActive ? activeText : mutedText}" font-size="12.5" font-weight="${isActive ? '700' : '600'}" style="font-variant-numeric: tabular-nums;">${val}</text>
                <text x="${cx}" y="${padTop + chartH + 19}" text-anchor="middle" fill="${isActive ? activeText : mutedText}" font-size="11.5" font-weight="${isActive ? '700' : '500'}">${escapeHtmlForHighlights(item.shortLabel)}</text>
                ${editorial ? '' : `<text x="${cx}" y="${padTop + chartH + 35}" text-anchor="middle" fill="#94a3b8" font-size="10.5" style="font-variant-numeric: tabular-nums;">${shifts} ${shifts === 1 ? 'turno' : 'turnos'}</text>`}
            </g>
        `;
    });

    return `
        <svg viewBox="0 0 ${svgWidth} ${svgHeight}" width="100%" height="auto" role="img" aria-label="Tendencia de interacciones de los últimos 6 meses" style="display: block; max-height: ${editorial ? '195px' : '230px'};">
            ${gridSvg}
            ${barsSvg}
        </svg>
    `;
}

function getSelectedHighlightsMonth() {
    if (currentReportsSubView === 'admin_report') {
        return document.getElementById('hl-admin-month-select')?.value || document.getElementById('hl-month-select')?.value || '';
    }
    return document.getElementById('hl-month-select')?.value || document.getElementById('hl-admin-month-select')?.value || '';
}

function syncMonthSelectorsTo(ym) {
    if (!ym) return;
    ['hl-month-select', 'hl-admin-month-select'].forEach(selId => {
        const el = document.getElementById(selId);
        if (!el) return;
        if (!Array.from(el.options).some(o => o.value === ym)) {
            const opt = document.createElement('option');
            opt.value = ym;
            const rec = monthlyHighlightsCache.months && monthlyHighlightsCache.months[ym];
            opt.textContent = formatMonthYearSpanish(ym) + (selId === 'hl-month-select' && rec && rec.published ? ' (Publicado)' : '');
            el.appendChild(opt);
        }
        el.value = ym;
    });
}

function switchReportsSubView(view) {
    if (view === 'highlights') view = 'newsletter';
    currentReportsSubView = (view === 'admin_report' || view === 'newsletter') ? view : 'list';

    const listBtn = document.getElementById('btn-rep-view-list');
    const adminBtn = document.getElementById('btn-rep-view-admin');
    const nlBtn = document.getElementById('btn-rep-view-newsletter');
    const listView = document.getElementById('reports-subview-list');
    const adminView = document.getElementById('reports-subview-admin');
    const nlView = document.getElementById('reports-subview-newsletter');

    if (listBtn) listBtn.classList.toggle('active', currentReportsSubView === 'list');
    if (adminBtn) adminBtn.classList.toggle('active', currentReportsSubView === 'admin_report');
    if (nlBtn) nlBtn.classList.toggle('active', currentReportsSubView === 'newsletter');

    if (listView) listView.style.display = currentReportsSubView === 'list' ? 'block' : 'none';
    if (adminView) adminView.style.display = currentReportsSubView === 'admin_report' ? 'block' : 'none';
    if (nlView) nlView.style.display = currentReportsSubView === 'newsletter' ? 'block' : 'none';

    const repMonthVal = (document.getElementById('rep-month-filter')?.value || '').trim();
    if (repMonthVal && currentReportsSubView !== 'list') {
        syncMonthSelectorsTo(repMonthVal);
    }

    if (currentReportsSubView === 'admin_report') {
        renderAdminMonthlyReport();
    } else if (currentReportsSubView === 'newsletter') {
        renderMonthlyHighlightsStudio();
    } else {
        renderShiftReports();
    }
}

function handleAdminReportsMonthChange(ym) {
    renderShiftReports();
    if (ym) syncMonthSelectorsTo(ym);
}

function handleHighlightsMonthChange(ym) {
    editingNewsletterExperienceKey = null;
    syncMonthSelectorsTo(ym);
    if (currentReportsSubView === 'admin_report') {
        renderAdminMonthlyReport();
    } else if (currentReportsSubView === 'newsletter') {
        renderMonthlyHighlightsStudio();
    }
}

function jumpToStarCommentsForMonth(monthKey) {
    const repMonth = document.getElementById('rep-month-filter');
    const repStatus = document.getElementById('rep-status-filter');
    if (repMonth && monthKey && Array.from(repMonth.options).some(o => o.value === monthKey)) {
        repMonth.value = monthKey;
    }
    if (repStatus) {
        repStatus.value = 'comments';
    }
    switchReportsSubView('list');
}

// ==========================================
// SUBVIEW 2: INTERNAL ADMIN OPERATIONAL REPORT (ADMINS ONLY)
// ==========================================
function renderAdminMonthlyReport() {
    const container = document.getElementById('hl-admin-report-content');
    const monthKey = getSelectedHighlightsMonth();
    ensureMonthlyAdminReportConfigLoaded().then(() => updateMonthlyAdminReportBadge());
    if (!container) return;

    if (!monthKey) {
        container.innerHTML = '<div class="hl-section" style="text-align:center; color:#64748b;">Aún no hay turnos registrados para generar el informe operativo.</div>';
        return;
    }

    const data = computeMonthlyHighlightsData(monthKey);
    const cur = data.current;
    const trendSvg = buildHighlightsTrendSvg(data.trend6m, monthKey, { interactive: true, editorial: false });

    const locRowsHtml = cur.locationBreakdown.length > 0
        ? cur.locationBreakdown.map(loc => `
            <tr>
                <td style="font-weight: 600;">${escapeHtmlForHighlights(loc.location)}</td>
                <td class="num">${loc.completedShifts}</td>
                <td class="num" style="color: ${loc.cancelledShifts > 0 ? '#b91c1c' : '#64748b'};">${loc.cancelledShifts}</td>
                <td class="num" style="color: ${loc.pendingShifts > 0 ? '#b45309' : '#64748b'}; font-weight: ${loc.pendingShifts > 0 ? '600' : '400'};">${loc.pendingShifts}</td>
                <td class="num" style="font-weight: 700; color: #1e293b;">${loc.interactions}</td>
                <td class="num">${loc.avgInteractions.toFixed(1)}</td>
                <td class="num">${loc.commentsCount}</td>
            </tr>
        `).join('')
        : `<tr><td colspan="7" style="text-align: center; color: #64748b; padding: 18px;">Sin actividad registrada en ${escapeHtmlForHighlights(data.monthLabel)}.</td></tr>`;

    const pendingHtml = cur.pendingShiftItems.length > 0
        ? `
            <div style="display: flex; flex-direction: column; gap: 8px; max-height: 260px; overflow-y: auto;">
                ${cur.pendingShiftItems.map(item => `
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 0.88em;">
                        <div>
                            <strong style="color: #1e293b;">${escapeHtmlForHighlights(item.dateLabel)}</strong> · <span style="color: #475569; font-variant-numeric: tabular-nums;">${escapeHtmlForHighlights(item.time)}</span> · <strong style="color: #2c5282;">${escapeHtmlForHighlights(item.location)}</strong>
                        </div>
                        <div style="color: #64748b; font-size: 0.92em;">Asignados: ${escapeHtmlForHighlights(item.participantsText)}</div>
                    </div>
                `).join('')}
            </div>
        `
        : `<p style="margin: 0; font-size: 0.88em; color: #15803d; font-weight: 500;">Todos los turnos finalizados de ${escapeHtmlForHighlights(data.monthLabel)} cuentan con informe.</p>`;

    container.innerHTML = `
        <div class="hl-kpi-grid">
            <div class="hl-kpi-card">
                <div class="hl-kpi-label">Interacciones Totales</div>
                <div class="hl-kpi-value">${cur.totalInteractions}</div>
                <div class="hl-kpi-delta ${data.deltas.interactions.cls}">${escapeHtmlForHighlights(data.deltas.interactions.text)}</div>
            </div>
            <div class="hl-kpi-card">
                <div class="hl-kpi-label">Turnos Completados</div>
                <div class="hl-kpi-value">${cur.completedShifts}</div>
                <div class="hl-kpi-delta ${data.deltas.completedShifts.cls}">${escapeHtmlForHighlights(data.deltas.completedShifts.text)}</div>
            </div>
            <div class="hl-kpi-card">
                <div class="hl-kpi-label">Tasa de Informes</div>
                <div class="hl-kpi-value">${cur.reportCompletionRate}%</div>
                <div class="hl-kpi-delta ${data.deltas.reportCompletionRate.cls}">${escapeHtmlForHighlights(data.deltas.reportCompletionRate.text)}</div>
            </div>
            <div class="hl-kpi-card">
                <div class="hl-kpi-label">Sin Informe / Cancelados</div>
                <div class="hl-kpi-value">${cur.pendingShiftsCount} <span style="font-size: 0.55em; color: #64748b; font-weight: 600;">/ ${cur.cancelledShifts}</span></div>
                <div class="hl-kpi-delta hl-delta-flat">Prom. ${cur.avgInteractionsPerShift.toFixed(1)} interacc. por turno</div>
            </div>
        </div>

        <div style="font-size: 0.84em; color: #64748b; margin: -6px 0 18px 2px; font-variant-numeric: tabular-nums;">
            Operación interna de ${escapeHtmlForHighlights(data.monthLabel)}: <strong style="color: #334155;">${cur.activePublishersCount}</strong> publicadores activos &nbsp;·&nbsp; <strong style="color: #334155;">${cur.reportedFinishedShifts} de ${cur.finishedShiftsWithParticipants}</strong> turnos finalizados informados &nbsp;·&nbsp; <strong style="color: #334155;">${cur.experiencesCount}</strong> comentarios recibidos
        </div>

        <div class="hl-section">
            <div class="hl-section-head">
                <div>
                    <h4 class="hl-section-title">Tendencia Operativa de 6 Meses (Interacciones)</h4>
                    <div style="font-size: 0.8em; color: #64748b; margin-top: 2px;">Haz clic en cualquier barra para inspeccionar ese mes.</div>
                </div>
                <span style="font-size: 0.8em; color: #64748b; font-variant-numeric: tabular-nums;">Comparado con ${escapeHtmlForHighlights(data.prevMonthLabel)}</span>
            </div>
            ${trendSvg}
        </div>

        <div class="hl-section">
            <div class="hl-section-head">
                <div>
                    <h4 class="hl-section-title">Desglose por Ubicación</h4>
                    <div style="font-size: 0.8em; color: #64748b; margin-top: 2px;">Rendimiento y cobertura de turnos por punto de predicación en ${escapeHtmlForHighlights(data.monthLabel)}.</div>
                </div>
            </div>
            <div class="admin-ops-table-wrap">
                <table class="admin-ops-table">
                    <thead>
                        <tr>
                            <th>Ubicación</th>
                            <th class="num">Completados</th>
                            <th class="num">Cancelados</th>
                            <th class="num">Sin Informe</th>
                            <th class="num">Interacciones</th>
                            <th class="num">Prom. / Turno</th>
                            <th class="num">Comentarios</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${locRowsHtml}
                    </tbody>
                </table>
            </div>
        </div>

        <div class="hl-section">
            <div class="hl-section-head">
                <div>
                    <h4 class="hl-section-title">Seguimiento: Turnos Finalizados sin Informe (${cur.pendingShiftsCount})</h4>
                    <div style="font-size: 0.8em; color: #64748b; margin-top: 2px;">Turnos con publicadores asignados cuya fecha ya pasó y aún no registran informe.</div>
                </div>
                <button type="button" onclick="switchReportsSubView('newsletter')" class="btn-action" style="background: #FBF9F5; color: #1E3A5F; border: 1px solid #D8CFC2; padding: 6px 12px; font-size: 0.82em;">
                    <span class="material-symbols-outlined" style="font-size: 16px;">newspaper</span> Ir al Boletín Participantes
                </button>
            </div>
            ${pendingHtml}
        </div>
    `;
}

function printAdminReportPdf() {
    const monthKey = getSelectedHighlightsMonth();
    if (!monthKey) return;
    const sheet = document.getElementById('highlights-print-sheet');
    if (!sheet) return;

    const data = computeMonthlyHighlightsData(monthKey);
    const cur = data.current;
    const trendSvg = buildHighlightsTrendSvg(data.trend6m, monthKey, { interactive: false, editorial: false });

    const locRows = cur.locationBreakdown.map(loc => `
        <tr>
            <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-weight: 600;">${escapeHtmlForHighlights(loc.location)}</td>
            <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: right;">${loc.completedShifts}</td>
            <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: right;">${loc.cancelledShifts}</td>
            <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: right;">${loc.pendingShifts}</td>
            <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: 700;">${loc.interactions}</td>
            <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: right;">${loc.avgInteractions.toFixed(1)}</td>
        </tr>
    `).join('');

    sheet.innerHTML = `
        <div style="font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif; color: #1e293b; max-width: 780px; margin: 0 auto;">
            <div style="border-bottom: 2px solid #2c5282; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end;">
                <div>
                    <div style="font-size: 11px; font-weight: 700; color: #5d7aa9; letter-spacing: 0.6px; text-transform: uppercase;">PPAM Encarnación · Informe Operativo Interno (Solo Administradores)</div>
                    <h1 style="margin: 4px 0 0 0; font-size: 24px; color: #1e293b;">${escapeHtmlForHighlights(data.monthLabel)}</h1>
                </div>
                <div style="text-align: right; font-size: 11.5px; color: #64748b; font-variant-numeric: tabular-nums;">
                    ${cur.activePublishersCount} publicadores activos<br>
                    Comparado con ${escapeHtmlForHighlights(data.prevMonthLabel)}
                </div>
            </div>

            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px;">
                <div style="border: 1px solid #dce4ee; border-radius: 8px; padding: 10px 12px;">
                    <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Interacciones</div>
                    <div style="font-size: 22px; font-weight: 700; margin: 3px 0; font-variant-numeric: tabular-nums;">${cur.totalInteractions}</div>
                    <div style="font-size: 10.5px; color: #475569;">${escapeHtmlForHighlights(data.deltas.interactions.text)}</div>
                </div>
                <div style="border: 1px solid #dce4ee; border-radius: 8px; padding: 10px 12px;">
                    <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Turnos Completados</div>
                    <div style="font-size: 22px; font-weight: 700; margin: 3px 0; font-variant-numeric: tabular-nums;">${cur.completedShifts}</div>
                    <div style="font-size: 10.5px; color: #475569;">${escapeHtmlForHighlights(data.deltas.completedShifts.text)}</div>
                </div>
                <div style="border: 1px solid #dce4ee; border-radius: 8px; padding: 10px 12px;">
                    <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Tasa de Informes</div>
                    <div style="font-size: 22px; font-weight: 700; margin: 3px 0; font-variant-numeric: tabular-nums;">${cur.reportCompletionRate}%</div>
                    <div style="font-size: 10.5px; color: #475569;">${cur.reportedFinishedShifts} / ${cur.finishedShiftsWithParticipants} turnos</div>
                </div>
                <div style="border: 1px solid #dce4ee; border-radius: 8px; padding: 10px 12px;">
                    <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">Sin Informe / Cancel.</div>
                    <div style="font-size: 22px; font-weight: 700; margin: 3px 0; font-variant-numeric: tabular-nums;">${cur.pendingShiftsCount} / ${cur.cancelledShifts}</div>
                    <div style="font-size: 10.5px; color: #475569;">Prom. ${cur.avgInteractionsPerShift.toFixed(1)} int./turno</div>
                </div>
            </div>

            <div style="border: 1px solid #dce4ee; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px;">
                <div style="font-size: 12px; font-weight: 700; color: #1e293b; margin-bottom: 6px;">Tendencia de 6 Meses (Interacciones)</div>
                ${trendSvg}
            </div>

            <div style="margin-bottom: 16px;">
                <div style="font-size: 12.5px; font-weight: 700; color: #1e293b; margin-bottom: 8px;">Desglose por Ubicación</div>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #dce4ee; font-variant-numeric: tabular-nums;">
                    <thead>
                        <tr style="background: #f8fafc;">
                            <th style="padding: 8px 10px; text-align: left; border-bottom: 1px solid #cbd5e1;">Ubicación</th>
                            <th style="padding: 8px 10px; text-align: right; border-bottom: 1px solid #cbd5e1;">Complet.</th>
                            <th style="padding: 8px 10px; text-align: right; border-bottom: 1px solid #cbd5e1;">Cancel.</th>
                            <th style="padding: 8px 10px; text-align: right; border-bottom: 1px solid #cbd5e1;">Sin Inf.</th>
                            <th style="padding: 8px 10px; text-align: right; border-bottom: 1px solid #cbd5e1;">Interacc.</th>
                            <th style="padding: 8px 10px; text-align: right; border-bottom: 1px solid #cbd5e1;">Prom.</th>
                        </tr>
                    </thead>
                    <tbody>${locRows || '<tr><td colspan="6" style="padding: 12px; text-align: center; color: #64748b;">Sin datos</td></tr>'}</tbody>
                </table>
            </div>
        </div>
    `;

    triggerPrintHighlightsSheet();
}

// ==========================================
// SUBVIEW 3: PARTICIPANT EDITORIAL NEWSLETTER STUDIO
// ==========================================
async function persistMonthlyHighlightsDoc() {
    const nowIso = new Date().toISOString();
    monthlyHighlightsCache.updatedAt = nowIso;
    await db.collection('settings').doc('monthly_highlights').set({
        months: monthlyHighlightsCache.months || {},
        updatedAt: nowIso
    }, { merge: true });

    if (typeof window.refreshPublisherMonthlyHighlights === 'function') {
        window.refreshPublisherMonthlyHighlights(monthlyHighlightsCache);
    }
}

function syncCurrentStudioInputsToCache(monthKey) {
    const selectedMonth = monthKey || getSelectedHighlightsMonth();
    if (!selectedMonth || !monthlyHighlightsCache) return;
    const studioEl = document.getElementById('hl-studio-content');
    if (!studioEl || !document.getElementById('nl-headline-input')) return;

    const data = computeMonthlyHighlightsData(selectedMonth);
    const rec = getHighlightsMonthRecord(selectedMonth);
    const headlineEl = document.getElementById('nl-headline-input');
    const subtitleEl = document.getElementById('nl-subtitle-input');
    const noteEl = document.getElementById('hl-admin-note');
    const anonEl = document.getElementById('hl-anon-toggle');

    if (headlineEl) rec.newsletterHeadline = headlineEl.value.trim();
    if (subtitleEl) rec.newsletterSubtitle = subtitleEl.value.trim();
    if (noteEl) rec.adminNote = noteEl.value.trim();
    if (anonEl) rec.anonymousQuotes = Boolean(anonEl.checked);

    const { overridesToSave } = resolveNewsletterCustomFields(selectedMonth, data, rec, true);
    rec.customFields = overridesToSave;
    monthlyHighlightsCache.months[selectedMonth] = rec;
}

async function toggleStarShiftReport(shiftId, pubId, monthKey) {
    if (!shiftId || !pubId || !monthKey) return;
    syncCurrentStudioInputsToCache(monthKey);
    const key = getStarKey(shiftId, pubId);
    const rec = getHighlightsMonthRecord(monthKey);
    const featured = getEffectiveFeaturedKeys(rec);
    const idx = rec.starredKeys.indexOf(key);
    let added = false;

    if (idx >= 0) {
        rec.starredKeys.splice(idx, 1);
        rec.featuredKeys = featured.filter(k => k !== key);
        if (editingNewsletterExperienceKey === key) editingNewsletterExperienceKey = null;
    } else {
        rec.starredKeys.push(key);
        if (featured.length === 0) {
            rec.featuredKeys = [key];
        } else {
            rec.featuredKeys = featured;
        }
        added = true;
    }

    monthlyHighlightsCache.months[monthKey] = rec;
    renderShiftReports();
    if (currentReportsSubView === 'newsletter') {
        renderMonthlyHighlightsStudio();
    }

    try {
        await persistMonthlyHighlightsDoc();
        showToast(added ? 'Experiencia añadida al Boletín Mensual.' : 'Experiencia quitada del Boletín.');
    } catch (e) {
        console.error("Error saving starred experience:", e);
        showToast("Error al guardar experiencia en el boletín: " + e.message, "error");
    }
}

async function removeNewsletterExperience(monthKey, starKey) {
    if (!monthKey || !starKey) return;
    syncCurrentStudioInputsToCache(monthKey);
    const rec = getHighlightsMonthRecord(monthKey);
    const featured = getEffectiveFeaturedKeys(rec);
    rec.starredKeys = rec.starredKeys.filter(k => k !== starKey);
    rec.featuredKeys = featured.filter(k => k !== starKey);
    if (rec.customExperiences && rec.customExperiences[starKey]) {
        delete rec.customExperiences[starKey];
    }
    if (editingNewsletterExperienceKey === starKey) editingNewsletterExperienceKey = null;

    monthlyHighlightsCache.months[monthKey] = rec;
    renderShiftReports();
    if (currentReportsSubView === 'newsletter') {
        renderMonthlyHighlightsStudio();
    }

    try {
        await persistMonthlyHighlightsDoc();
        showToast('Experiencia quitada del Boletín.');
    } catch (e) {
        console.error("Error removing experience:", e);
        showToast("Error al quitar experiencia: " + e.message, "error");
    }
}

async function addCustomNewsletterExperience(monthKey) {
    if (!monthKey) return;
    syncCurrentStudioInputsToCache(monthKey);
    const rec = getHighlightsMonthRecord(monthKey);
    const featured = getEffectiveFeaturedKeys(rec);
    const customKey = `custom_${Date.now()}`;
    rec.customExperiences[customKey] = {
        title: '',
        comments: 'Escribe aquí la experiencia que deseas compartir en el boletín...',
        location: 'Encarnación',
        dateLabel: formatMonthYearSpanish(monthKey),
        publisherName: ''
    };
    rec.starredKeys.push(customKey);
    rec.featuredKeys = featured.length === 0 ? [customKey] : featured;
    monthlyHighlightsCache.months[monthKey] = rec;
    editingNewsletterExperienceKey = customKey;
    renderMonthlyHighlightsStudio();

    try {
        await persistMonthlyHighlightsDoc();
    } catch (e) {
        console.error("Error adding custom experience:", e);
        showToast("Error al añadir experiencia manual: " + e.message, "error");
    }
}

async function toggleFeaturedNewsletterExperience(monthKey, starKey) {
    if (!monthKey || !starKey) return;
    syncCurrentStudioInputsToCache(monthKey);
    const rec = getHighlightsMonthRecord(monthKey);
    const featured = getEffectiveFeaturedKeys(rec);
    const idx = featured.indexOf(starKey);
    let nowFeatured = false;
    if (idx >= 0) {
        featured.splice(idx, 1);
    } else {
        featured.push(starKey);
        nowFeatured = true;
    }
    rec.featuredKeys = featured;
    monthlyHighlightsCache.months[monthKey] = rec;
    renderMonthlyHighlightsStudio();

    try {
        await persistMonthlyHighlightsDoc();
        showToast(nowFeatured ? 'Experiencia marcada como destacada en el diseño del boletín.' : 'Experiencia cambiada a tarjeta estándar en el boletín.');
    } catch (e) {
        console.error("Error toggling featured experience:", e);
        showToast("Error al actualizar estilo de experiencia: " + e.message, "error");
    }
}

function toggleEditNewsletterExperience(starKey) {
    syncCurrentStudioInputsToCache();
    editingNewsletterExperienceKey = (editingNewsletterExperienceKey === starKey) ? null : starKey;
    renderMonthlyHighlightsStudio();
}

async function saveEditedNewsletterExperience(monthKey, starKey) {
    if (!monthKey || !starKey) return;
    syncCurrentStudioInputsToCache(monthKey);
    const titleEl = document.getElementById(`nl-edit-title-${starKey}`);
    const textEl = document.getElementById(`nl-edit-text-${starKey}`);
    const locationEl = document.getElementById(`nl-edit-location-${starKey}`);
    const dateEl = document.getElementById(`nl-edit-date-${starKey}`);
    const authorEl = document.getElementById(`nl-edit-author-${starKey}`);

    const editedText = textEl ? textEl.value.trim() : '';
    if (!editedText) {
        showToast("El texto de la experiencia no puede quedar vacío.", "error");
        return;
    }

    const editedTitle = titleEl ? titleEl.value.trim() : '';
    const editedLocation = locationEl ? locationEl.value.trim() : '';
    const editedDate = dateEl ? dateEl.value.trim() : '';
    const editedAuthor = authorEl ? authorEl.value.trim() : '';

    const rec = getHighlightsMonthRecord(monthKey);
    if (rec.customExperiences && rec.customExperiences[starKey]) {
        rec.customExperiences[starKey] = {
            title: editedTitle,
            comments: editedText,
            location: editedLocation,
            dateLabel: editedDate,
            publisherName: editedAuthor
        };
    }

    rec.editedExperiences[starKey] = {
        title: editedTitle,
        text: editedText,
        locationOverride: editedLocation,
        dateOverride: editedDate,
        authorOverride: editedAuthor
    };
    monthlyHighlightsCache.months[monthKey] = rec;
    editingNewsletterExperienceKey = null;
    renderMonthlyHighlightsStudio();

    try {
        await persistMonthlyHighlightsDoc();
        showToast("Experiencia guardada para el boletín (el informe original no se modifica).");
    } catch (e) {
        console.error("Error saving edited experience:", e);
        showToast("Error al guardar la edición: " + e.message, "error");
    }
}

async function resetEditedNewsletterExperience(monthKey, starKey) {
    if (!monthKey || !starKey) return;
    syncCurrentStudioInputsToCache(monthKey);
    const rec = getHighlightsMonthRecord(monthKey);
    if (rec.editedExperiences && rec.editedExperiences[starKey]) {
        delete rec.editedExperiences[starKey];
    }
    monthlyHighlightsCache.months[monthKey] = rec;
    editingNewsletterExperienceKey = null;
    renderMonthlyHighlightsStudio();

    try {
        await persistMonthlyHighlightsDoc();
        showToast("Se restauró el texto original del informe.");
    } catch (e) {
        console.error("Error resetting experience edit:", e);
        showToast("Error al restaurar texto original: " + e.message, "error");
    }
}

async function moveStarredExperience(monthKey, starKey, direction) {
    if (!monthKey || !starKey) return;
    syncCurrentStudioInputsToCache(monthKey);
    const rec = getHighlightsMonthRecord(monthKey);
    const idx = rec.starredKeys.indexOf(starKey);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= rec.starredKeys.length) return;

    const swapped = rec.starredKeys[targetIdx];
    rec.starredKeys[targetIdx] = rec.starredKeys[idx];
    rec.starredKeys[idx] = swapped;
    monthlyHighlightsCache.months[monthKey] = rec;
    renderMonthlyHighlightsStudio();

    try {
        await persistMonthlyHighlightsDoc();
    } catch (e) {
        console.error("Error reordering experience:", e);
        showToast("Error al reordenar experiencias: " + e.message, "error");
    }
}

const NL_CUSTOM_TEXT_FIELD_IDS = [
    ['mastheadLeft', 'nl-masthead-left'],
    ['mastheadRight', 'nl-masthead-right'],
    ['editionKicker', 'nl-edition-kicker'],
    ['metric1Value', 'nl-metric1-val'],
    ['metric1Label', 'nl-metric1-label'],
    ['metric1Sub', 'nl-metric1-sub'],
    ['metric2Value', 'nl-metric2-val'],
    ['metric2Label', 'nl-metric2-label'],
    ['metric2Sub', 'nl-metric2-sub'],
    ['metric3Value', 'nl-metric3-val'],
    ['metric3Label', 'nl-metric3-label'],
    ['metric3Sub', 'nl-metric3-sub'],
    ['noteSectionTitle', 'nl-note-title-input'],
    ['featuredSectionTitle', 'nl-featured-title-input'],
    ['moreStoriesSectionTitle', 'nl-more-stories-title-input'],
    ['trendSectionTitle', 'nl-trend-title-input'],
    ['trendSectionSubtitle', 'nl-trend-subtitle-input'],
    ['footerLeft', 'nl-footer-left'],
    ['footerRight', 'nl-footer-right']
];

function resolveNewsletterCustomFields(monthKey, data, rec, readFromDom = true) {
    const defaults = getDefaultNewsletterFields(monthKey, data);
    const saved = (rec && rec.customFields && typeof rec.customFields === 'object') ? rec.customFields : {};
    const resolved = {};
    const overridesToSave = { ...saved };

    NL_CUSTOM_TEXT_FIELD_IDS.forEach(([fieldKey, domId]) => {
        const el = readFromDom ? document.getElementById(domId) : null;
        if (el) {
            const val = el.value.trim();
            const domDefault = el.getAttribute('data-default') ?? defaults[fieldKey];
            resolved[fieldKey] = val;
            if (val === domDefault) {
                delete overridesToSave[fieldKey];
            } else {
                overridesToSave[fieldKey] = val;
            }
        } else if (typeof saved[fieldKey] === 'string') {
            resolved[fieldKey] = saved[fieldKey];
        } else {
            resolved[fieldKey] = defaults[fieldKey];
        }
    });

    const showMetricsEl = readFromDom ? document.getElementById('nl-show-metrics-toggle') : null;
    resolved.showMetricsBand = showMetricsEl
        ? Boolean(showMetricsEl.checked)
        : (typeof saved.showMetricsBand === 'boolean' ? saved.showMetricsBand : defaults.showMetricsBand);
    overridesToSave.showMetricsBand = resolved.showMetricsBand;

    const showTrendEl = readFromDom ? document.getElementById('nl-show-trend-toggle') : null;
    resolved.showTrendChart = showTrendEl
        ? Boolean(showTrendEl.checked)
        : (typeof saved.showTrendChart === 'boolean' ? saved.showTrendChart : defaults.showTrendChart);
    overridesToSave.showTrendChart = resolved.showTrendChart;

    return { resolved, overridesToSave, defaults };
}

async function resetNewsletterCustomFields(monthKey) {
    const selectedMonth = monthKey || getSelectedHighlightsMonth();
    if (!selectedMonth) return;

    const confirmed = await showConfirm(
        '¿Deseas restaurar los encabezados, cifras, títulos de secciones y pie de página a los valores automáticos de este mes? (Tus experiencias y nota editorial se mantendrán).',
        'Restaurar Valores Automáticos',
        '#1E3A5F'
    );
    if (!confirmed) return;

    const rec = getHighlightsMonthRecord(selectedMonth);
    rec.customFields = {};
    rec.newsletterHeadline = '';
    rec.newsletterSubtitle = '';
    monthlyHighlightsCache.months[selectedMonth] = rec;
    renderMonthlyHighlightsStudio();

    try {
        await persistMonthlyHighlightsDoc();
        showToast('Textos y cifras restaurados a valores automáticos.');
    } catch (e) {
        console.error("Error resetting custom fields:", e);
        showToast("Error al restaurar: " + e.message, "error");
    }
}

async function saveMonthlyHighlightsDraft(monthKey, silent = false) {
    const selectedMonth = monthKey || getSelectedHighlightsMonth();
    if (!selectedMonth) return;

    const data = computeMonthlyHighlightsData(selectedMonth);
    const headlineEl = document.getElementById('nl-headline-input');
    const subtitleEl = document.getElementById('nl-subtitle-input');
    const noteEl = document.getElementById('hl-admin-note');
    const anonEl = document.getElementById('hl-anon-toggle');
    const rec = getHighlightsMonthRecord(selectedMonth);

    if (headlineEl) rec.newsletterHeadline = headlineEl.value.trim();
    if (subtitleEl) rec.newsletterSubtitle = subtitleEl.value.trim();
    if (noteEl) rec.adminNote = noteEl.value.trim();
    if (anonEl) rec.anonymousQuotes = Boolean(anonEl.checked);

    const { overridesToSave } = resolveNewsletterCustomFields(selectedMonth, data, rec, true);
    rec.customFields = overridesToSave;
    monthlyHighlightsCache.months[selectedMonth] = rec;

    try {
        await persistMonthlyHighlightsDoc();
        if (!silent) showToast("Borrador del Boletín Mensual guardado.");
    } catch (e) {
        console.error("Error saving newsletter draft:", e);
        showToast("Error al guardar borrador: " + e.message, "error");
    }
}

async function handleHighlightsAnonToggleChange() {
    const selectedMonth = getSelectedHighlightsMonth();
    if (!selectedMonth) return;
    await saveMonthlyHighlightsDraft(selectedMonth, true);
    renderMonthlyHighlightsStudio();
}

function updateLiveNewsletterPreview() {
    const monthKey = getSelectedHighlightsMonth();
    const previewEl = document.getElementById('nl-live-preview-container');
    if (!monthKey || !previewEl) return;
    const snap = buildHighlightsSnapshotForMonth(monthKey, true);
    previewEl.innerHTML = buildParticipantNewsletterHtml(snap);
}

function getOrderedStarredEntriesForMonth(monthKey, commentEntries, rec) {
    const byKey = {};
    commentEntries.forEach(c => { byKey[c.starKey] = c; });
    const customMap = (rec && rec.customExperiences && typeof rec.customExperiences === 'object') ? rec.customExperiences : {};
    Object.keys(customMap).forEach(k => {
        const ce = customMap[k];
        byKey[k] = {
            starKey: k,
            isCustom: true,
            shiftId: '',
            publisherId: '',
            publisherName: ce.publisherName || '',
            date: '',
            dateLabel: ce.dateLabel || formatMonthYearSpanish(monthKey),
            time: '',
            location: ce.location || '',
            interactions: 0,
            comments: ce.comments || ''
        };
    });

    const ordered = [];
    rec.starredKeys.forEach(k => {
        if (byKey[k]) ordered.push(byKey[k]);
    });
    return ordered;
}

function resolveNewsletterExperience(entry, rec, featuredKeysSet) {
    const edit = (rec.editedExperiences && rec.editedExperiences[entry.starKey]) || null;
    const displayText = (edit && edit.text && edit.text.trim()) ? edit.text.trim() : entry.comments;
    const displayTitle = (edit && edit.title && edit.title.trim()) ? edit.title.trim() : (entry.isCustom && rec.customExperiences[entry.starKey]?.title ? rec.customExperiences[entry.starKey].title : '');
    const defaultLocation = entry.isCustom
        ? (entry.location || '')
        : getReportLocationName(entry.location, '');
    const displayLocation = (edit && typeof edit.locationOverride === 'string' && edit.locationOverride.trim() !== '')
        ? edit.locationOverride.trim()
        : defaultLocation;
    const displayDateLabel = (edit && typeof edit.dateOverride === 'string' && edit.dateOverride.trim() !== '')
        ? edit.dateOverride.trim()
        : (entry.dateLabel || '');

    const manualAuthor = (edit && typeof edit.authorOverride === 'string') ? edit.authorOverride.trim() : '';
    let authorLabel = '';
    if (manualAuthor) {
        authorLabel = manualAuthor;
    } else if (entry.isCustom) {
        const customAuthor = (entry.publisherName || '').trim();
        authorLabel = (rec.anonymousQuotes && customAuthor.toLowerCase() === 'publicador ppam') ? '' : customAuthor;
    } else {
        authorLabel = rec.anonymousQuotes ? '' : (entry.publisherName || '').trim();
    }

    const isEdited = !entry.isCustom && Boolean(edit && (
        edit.title ||
        (edit.text && edit.text !== entry.comments) ||
        edit.authorOverride ||
        (edit.locationOverride && edit.locationOverride !== defaultLocation) ||
        (edit.dateOverride && edit.dateOverride !== entry.dateLabel)
    ));
    const isFeatured = featuredKeysSet ? featuredKeysSet.has(entry.starKey) : false;

    return {
        starKey: entry.starKey,
        isCustom: Boolean(entry.isCustom),
        title: displayTitle,
        comments: displayText,
        originalComments: entry.comments,
        location: displayLocation,
        originalLocation: defaultLocation,
        date: entry.date,
        dateLabel: displayDateLabel,
        originalDateLabel: entry.dateLabel || '',
        time: entry.time,
        authorLabel,
        authorOverride: (edit && edit.authorOverride) || '',
        locationOverride: (edit && edit.locationOverride) || '',
        dateOverride: (edit && edit.dateOverride) || '',
        isEdited,
        isFeatured
    };
}

function buildHighlightsSnapshotForMonth(monthKey, readFromDom = true) {
    const data = computeMonthlyHighlightsData(monthKey);
    const rec = getHighlightsMonthRecord(monthKey);
    const headlineEl = readFromDom ? document.getElementById('nl-headline-input') : null;
    const subtitleEl = readFromDom ? document.getElementById('nl-subtitle-input') : null;
    const noteEl = readFromDom ? document.getElementById('hl-admin-note') : null;
    const anonEl = readFromDom ? document.getElementById('hl-anon-toggle') : null;

    const newsletterHeadline = headlineEl
        ? headlineEl.value.trim()
        : (rec.newsletterHeadline || getDefaultNewsletterHeadline(monthKey));
    const newsletterSubtitle = subtitleEl
        ? subtitleEl.value.trim()
        : (rec.newsletterSubtitle || getDefaultNewsletterSubtitle());
    const adminNote = noteEl ? noteEl.value.trim() : rec.adminNote;
    const anonymousQuotes = anonEl ? Boolean(anonEl.checked) : rec.anonymousQuotes;
    const effectiveRec = { ...rec, anonymousQuotes };

    const { resolved: fields } = resolveNewsletterCustomFields(monthKey, data, effectiveRec, readFromDom);
    const featuredKeysSet = new Set(getEffectiveFeaturedKeys(effectiveRec));

    const orderedStarred = getOrderedStarredEntriesForMonth(monthKey, data.current.commentEntries, effectiveRec);
    const featuredExperiences = orderedStarred.map(entry => {
        const resolved = resolveNewsletterExperience(entry, effectiveRec, featuredKeysSet);
        return {
            starKey: resolved.starKey,
            title: resolved.title,
            comments: resolved.comments,
            location: resolved.location,
            date: resolved.date,
            dateLabel: resolved.dateLabel,
            time: resolved.time,
            authorLabel: resolved.authorLabel,
            isFeatured: resolved.isFeatured
        };
    });

    const metrics = [
        { value: fields.metric1Value, label: fields.metric1Label, sub: fields.metric1Sub },
        { value: fields.metric2Value, label: fields.metric2Label, sub: fields.metric2Sub },
        { value: fields.metric3Value, label: fields.metric3Label, sub: fields.metric3Sub }
    ];

    return {
        monthKey,
        monthLabel: data.monthLabel,
        prevMonthLabel: data.prevMonthLabel,
        mastheadLeft: fields.mastheadLeft,
        mastheadRight: fields.mastheadRight,
        editionKicker: fields.editionKicker,
        newsletterHeadline,
        newsletterSubtitle,
        showMetricsBand: fields.showMetricsBand,
        metrics,
        noteSectionTitle: fields.noteSectionTitle,
        adminNote,
        anonymousQuotes,
        featuredSectionTitle: fields.featuredSectionTitle,
        moreStoriesSectionTitle: fields.moreStoriesSectionTitle,
        showTrendChart: fields.showTrendChart,
        trendSectionTitle: fields.trendSectionTitle,
        trendSectionSubtitle: fields.trendSectionSubtitle,
        footerLeft: fields.footerLeft,
        footerRight: fields.footerRight,
        kpis: {
            totalInteractions: data.current.totalInteractions,
            completedShifts: data.current.completedShifts,
            reportCompletionRate: data.current.reportCompletionRate,
            experiencesCount: data.current.experiencesCount,
            activePublishersCount: data.current.activePublishersCount
        },
        deltas: data.deltas,
        trend6m: data.trend6m,
        featuredExperiences
    };
}

function formatExperienceMetaLine(exp) {
    const parts = [exp.location, exp.dateLabel, exp.authorLabel].filter(p => p && String(p).trim() !== '');
    return parts.map(p => escapeHtmlForHighlights(p)).join(' &nbsp;·&nbsp; ');
}

function buildParticipantNewsletterHtml(snap) {
    const kpis = snap.kpis || {};
    const deltas = snap.deltas || {};
    const expList = Array.isArray(snap.featuredExperiences) ? snap.featuredExperiences : [];

    const mastheadLeft = snap.mastheadLeft !== undefined ? snap.mastheadLeft : 'PPAM Encarnación';
    const mastheadRight = snap.mastheadRight !== undefined ? snap.mastheadRight : `Boletín Mensual · ${snap.monthLabel || ''}`;
    const editionKicker = snap.editionKicker !== undefined ? snap.editionKicker : `Edición de ${snap.monthLabel || ''}`;
    const headline = snap.newsletterHeadline !== undefined ? snap.newsletterHeadline : `Boletín de ${snap.monthLabel || ''}`;
    const subtitle = snap.newsletterSubtitle !== undefined ? snap.newsletterSubtitle : getDefaultNewsletterSubtitle();
    const noteSectionTitle = snap.noteSectionTitle !== undefined ? snap.noteSectionTitle : 'Nota del Mes';
    const featuredSectionTitle = snap.featuredSectionTitle !== undefined ? snap.featuredSectionTitle : 'Experiencias del Mes';
    const moreStoriesSectionTitle = snap.moreStoriesSectionTitle !== undefined ? snap.moreStoriesSectionTitle : 'Más Experiencias';
    const trendSectionTitle = snap.trendSectionTitle !== undefined ? snap.trendSectionTitle : 'Nuestro Ritmo en los Últimos 6 Meses';
    const trendSectionSubtitle = snap.trendSectionSubtitle !== undefined ? snap.trendSectionSubtitle : 'Interacciones por mes';
    const footerLeft = snap.footerLeft !== undefined ? snap.footerLeft : 'PPAM Encarnación · Predicación Pública';
    const footerRight = snap.footerRight !== undefined ? snap.footerRight : 'Gracias por su valioso apoyo este mes';

    const positiveGrowthNote = (deltas.interactions && deltas.interactions.direction === 'up')
        ? deltas.interactions.text.replace(' vs. mes anterior', ' vs. mes ant.')
        : 'Conversaciones en el mes';

    const metrics = Array.isArray(snap.metrics) && snap.metrics.length === 3
        ? snap.metrics
        : [
            { value: String(Number(kpis.totalInteractions) || 0), label: 'Interacciones', sub: positiveGrowthNote },
            { value: String(Number(kpis.completedShifts) || 0), label: 'Turnos Realizados', sub: 'Presencia constante en los puntos' },
            { value: String(Number(kpis.activePublishersCount) || 0), label: 'Publicadores Participantes', sub: `${Number(kpis.experiencesCount) || 0} experiencias compartidas` }
        ];

    const metricsBandHtml = (snap.showMetricsBand !== false)
        ? `
            <section class="nl-metrics-band" aria-label="Resumen en cifras">
                ${metrics.map(m => `
                    <div class="nl-metric-cell">
                        <div class="nl-metric-num">${escapeHtmlForHighlights(m.value ?? '')}</div>
                        ${m.label ? `<div class="nl-metric-label">${escapeHtmlForHighlights(m.label)}</div>` : ''}
                        ${m.sub ? `<div class="nl-metric-sub">${escapeHtmlForHighlights(m.sub)}</div>` : ''}
                    </div>
                `).join('')}
            </section>
        `
        : '';

    const letterHtml = snap.adminNote
        ? `
            <div class="nl-letter">
                ${noteSectionTitle ? `<div class="nl-section-kicker">${escapeHtmlForHighlights(noteSectionTitle)}</div>` : ''}
                <p class="nl-letter-body">${escapeHtmlForHighlights(snap.adminNote)}</p>
            </div>
        `
        : '';

    let storiesHtml = '';
    if (expList.length > 0) {
        const hasExplicitFlags = expList.some(e => typeof e.isFeatured === 'boolean');
        const prominentList = hasExplicitFlags
            ? expList.filter(e => e.isFeatured)
            : [expList[0]];
        const standardList = hasExplicitFlags
            ? expList.filter(e => !e.isFeatured)
            : expList.slice(1);

        const prominentHtml = prominentList.length > 0
            ? `
                <div class="nl-featured-group">
                    ${featuredSectionTitle ? `<div class="nl-section-kicker" style="text-align: center; margin-bottom: 14px;">${escapeHtmlForHighlights(featuredSectionTitle)}</div>` : ''}
                    ${prominentList.map(exp => {
                        const metaLine = formatExperienceMetaLine(exp);
                        return `
                            <div class="nl-lead-story">
                                ${exp.title ? `<h4 class="nl-lead-title">${escapeHtmlForHighlights(exp.title)}</h4>` : ''}
                                <p class="nl-lead-quote">“${escapeHtmlForHighlights(exp.comments)}”</p>
                                ${metaLine ? `<div class="nl-story-meta">${metaLine}</div>` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            `
            : '';

        const gridHeading = prominentList.length > 0 ? moreStoriesSectionTitle : featuredSectionTitle;
        const secondaryHtml = standardList.length > 0
            ? `
                <div style="margin-bottom: 10px;">
                    ${gridHeading ? `<div class="nl-section-kicker" style="margin-bottom: 14px;">${escapeHtmlForHighlights(gridHeading)}</div>` : ''}
                    <div class="nl-story-grid">
                        ${standardList.map(exp => {
                            const metaLine = formatExperienceMetaLine(exp);
                            return `
                                <article class="nl-story-card">
                                    <div>
                                        ${exp.title ? `<h5 class="nl-story-title">${escapeHtmlForHighlights(exp.title)}</h5>` : ''}
                                        <p class="nl-story-prose">“${escapeHtmlForHighlights(exp.comments)}”</p>
                                    </div>
                                    ${metaLine ? `<div class="nl-story-meta">${metaLine}</div>` : ''}
                                </article>
                            `;
                        }).join('')}
                    </div>
                </div>
            `
            : '';

        storiesHtml = prominentHtml + secondaryHtml;
    } else {
        storiesHtml = `
            <div style="text-align: center; padding: 20px 16px; color: #78716C; font-size: 0.92em; font-style: italic; margin-bottom: 24px;">
                Aún no se han incluido experiencias en esta edición del boletín.
            </div>
        `;
    }

    const trendSvg = (snap.showTrendChart !== false && Array.isArray(snap.trend6m) && snap.trend6m.length > 0)
        ? `
            <div class="nl-trend-box">
                ${(trendSectionTitle || trendSectionSubtitle) ? `
                    <div style="display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
                        ${trendSectionTitle ? `<div class="nl-section-kicker" style="margin: 0;">${escapeHtmlForHighlights(trendSectionTitle)}</div>` : '<span></span>'}
                        ${trendSectionSubtitle ? `<span style="font-size: 0.78em; color: #78716C;">${escapeHtmlForHighlights(trendSectionSubtitle)}</span>` : ''}
                    </div>
                ` : ''}
                ${buildHighlightsTrendSvg(snap.trend6m, snap.monthKey, { interactive: false, editorial: true })}
            </div>
        `
        : '';

    const mastheadHtml = (mastheadLeft || mastheadRight)
        ? `
            <header class="nl-masthead">
                <span>${escapeHtmlForHighlights(mastheadLeft)}</span>
                <span>${escapeHtmlForHighlights(mastheadRight)}</span>
            </header>
        `
        : '';

    const footerHtml = (footerLeft || footerRight)
        ? `
            <footer class="nl-colophon">
                <span>${escapeHtmlForHighlights(footerLeft)}</span>
                <span>${escapeHtmlForHighlights(footerRight)}</span>
            </footer>
        `
        : '';

    return `
        <article class="nl-sheet">
            ${mastheadHtml}

            <div class="nl-hero">
                ${editionKicker ? `<div class="nl-kicker">${escapeHtmlForHighlights(editionKicker)}</div>` : ''}
                ${headline ? `<h2 class="nl-headline">${escapeHtmlForHighlights(headline)}</h2>` : ''}
                ${subtitle ? `<p class="nl-deck">${escapeHtmlForHighlights(subtitle)}</p>` : ''}
            </div>

            ${metricsBandHtml}
            ${letterHtml}
            ${storiesHtml}
            ${trendSvg}
            ${footerHtml}
        </article>
    `;
}

function renderMonthlyHighlightsStudio() {
    const container = document.getElementById('hl-studio-content');
    const monthKey = getSelectedHighlightsMonth();
    if (!container) return;

    if (!monthKey) {
        container.innerHTML = '<div class="hl-section" style="text-align:center; color:#64748b;">Aún no hay turnos registrados para crear un boletín mensual.</div>';
        return;
    }

    const data = computeMonthlyHighlightsData(monthKey);
    const rec = getHighlightsMonthRecord(monthKey);
    const featuredKeysSet = new Set(getEffectiveFeaturedKeys(rec));
    const { resolved: fields, defaults } = resolveNewsletterCustomFields(monthKey, data, rec, false);

    // Preserve details open state across re-renders
    const prevDetailsOpen = Boolean(document.getElementById('nl-customize-details')?.open);

    // Update top toolbar status & buttons
    const statusTextEl = document.getElementById('hl-publish-status-text');
    const publishBtn = document.getElementById('btn-hl-publish');
    const unpublishBtn = document.getElementById('btn-hl-unpublish');
    if (statusTextEl) {
        if (rec.published) {
            const pubDateStr = rec.publishedAt ? new Date(rec.publishedAt).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
            statusTextEl.style.color = '#15803d';
            statusTextEl.style.fontWeight = '600';
            statusTextEl.textContent = pubDateStr ? `Publicado para participantes · ${pubDateStr}` : 'Publicado para participantes';
        } else {
            statusTextEl.style.color = '#78716C';
            statusTextEl.style.fontWeight = '500';
            statusTextEl.textContent = 'Borrador interno (aún no publicado)';
        }
    }
    if (publishBtn) {
        publishBtn.innerHTML = `<span class="material-symbols-outlined" style="font-size: 17px;">publish</span> ${rec.published ? 'Actualizar Boletín' : 'Publicar Boletín'}`;
    }
    if (unpublishBtn) {
        unpublishBtn.style.display = rec.published ? 'inline-flex' : 'none';
    }

    const orderedStarred = getOrderedStarredEntriesForMonth(monthKey, data.current.commentEntries, rec);
    const unstarredEntries = data.current.commentEntries.filter(c => !rec.starredKeys.includes(c.starKey));
    const featuredCount = orderedStarred.filter(e => featuredKeysSet.has(e.starKey)).length;

    const featuredEditorHtml = orderedStarred.length > 0
        ? orderedStarred.map((entry, idx) => {
            const resolved = resolveNewsletterExperience(entry, rec, featuredKeysSet);
            const isEditing = editingNewsletterExperienceKey === entry.starKey;
            const statusHint = resolved.isFeatured
                ? `Destacado en el boletín (#${idx + 1})`
                : `Tarjeta estándar (#${idx + 1})`;

            if (isEditing) {
                return `
                    <div class="hl-exp-item" style="background: #ffffff; border-color: #1E3A5F;">
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                            <strong style="font-size: 0.84em; color: #1E3A5F;">Editando experiencia #${idx + 1} para el boletín</strong>
                            <span style="font-size: 0.78em; color: #64748b;">${resolved.isCustom ? 'Experiencia manual del boletín.' : 'Solo cambia en el boletín; el informe original del publicador permanece intacto.'}</span>
                        </div>
                        <div style="margin-top: 4px;">
                            <label for="nl-edit-title-${entry.starKey}" style="display: block; font-size: 0.78em; font-weight: 600; color: #475569; margin-bottom: 4px;">Título breve (opcional)</label>
                            <input type="text" id="nl-edit-title-${entry.starKey}" value="${escapeHtmlForHighlights(resolved.title)}" placeholder="Ej. Una conversación muy especial en la Costanera" class="nl-mini-input">
                        </div>
                        <div>
                            <label for="nl-edit-text-${entry.starKey}" style="display: block; font-size: 0.78em; font-weight: 600; color: #475569; margin-bottom: 4px;">Texto de la experiencia</label>
                            <textarea id="nl-edit-text-${entry.starKey}" rows="4" style="width: 100%; padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 6px; box-sizing: border-box; font-size: 0.92em; font-family: inherit; line-height: 1.5; resize: vertical;">${escapeHtmlForHighlights(resolved.comments)}</textarea>
                        </div>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px;">
                            <div>
                                <label for="nl-edit-location-${entry.starKey}" style="display: block; font-size: 0.78em; font-weight: 600; color: #475569; margin-bottom: 4px;">Ubicación</label>
                                <input type="text" id="nl-edit-location-${entry.starKey}" value="${escapeHtmlForHighlights(resolved.location)}" placeholder="${escapeHtmlForHighlights(resolved.originalLocation)}" class="nl-mini-input">
                            </div>
                            <div>
                                <label for="nl-edit-date-${entry.starKey}" style="display: block; font-size: 0.78em; font-weight: 600; color: #475569; margin-bottom: 4px;">Fecha mostrada</label>
                                <input type="text" id="nl-edit-date-${entry.starKey}" value="${escapeHtmlForHighlights(resolved.dateLabel)}" placeholder="${escapeHtmlForHighlights(resolved.originalDateLabel)}" class="nl-mini-input">
                            </div>
                            <div>
                                <label for="nl-edit-author-${entry.starKey}" style="display: block; font-size: 0.78em; font-weight: 600; color: #475569; margin-bottom: 4px;">Firma / Publicador</label>
                                <input type="text" id="nl-edit-author-${entry.starKey}" value="${escapeHtmlForHighlights(resolved.authorOverride || (resolved.isCustom ? resolved.authorLabel : ''))}" placeholder="${escapeHtmlForHighlights(rec.anonymousQuotes ? 'Opcional: firma manual (vacío = anónimo)' : (entry.publisherName || 'Firma opcional'))}" class="nl-mini-input">
                            </div>
                        </div>
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 4px;">
                            ${resolved.isCustom
                                ? '<span></span>'
                                : `<button type="button" onclick="resetEditedNewsletterExperience('${monthKey}', '${entry.starKey}')" class="btn-action" style="background: #f8fafc; color: #475569; border: 1px solid #cbd5e1; padding: 6px 11px; font-size: 0.8em;">Restaurar original</button>`
                            }
                            <div style="display: flex; gap: 8px;">
                                <button type="button" onclick="toggleEditNewsletterExperience(null)" class="btn-action" style="background: #ffffff; color: #475569; border: 1px solid #cbd5e1; padding: 6px 12px; font-size: 0.82em;">
                                    Cancelar
                                </button>
                                <button type="button" onclick="saveEditedNewsletterExperience('${monthKey}', '${entry.starKey}')" class="btn-action btn-primary" style="background: #1E3A5F; padding: 6px 14px; font-size: 0.82em;">
                                    Guardar cambios
                                </button>
                            </div>
                        </div>
                    </div>
                `;
            }

            const metaLine = [resolved.location, resolved.dateLabel, resolved.authorLabel].filter(Boolean).join(' · ');

            return `
                <div class="hl-exp-item" style="${resolved.isFeatured ? 'border-color: #9fb3cc; background: #fbfcfe;' : ''}">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap;">
                        <div style="flex: 1; min-width: 220px;">
                            <div style="font-size: 0.76em; font-weight: 700; color: ${resolved.isFeatured ? '#1E3A5F' : '#64748b'}; margin-bottom: 4px;">
                                ${statusHint}${resolved.isCustom ? ' · Manual' : (resolved.isEdited ? ' · Editada para el boletín' : '')}
                            </div>
                            ${resolved.title ? `<div style="font-weight: 700; color: #1e293b; font-size: 0.96em; margin-bottom: 4px;">${escapeHtmlForHighlights(resolved.title)}</div>` : ''}
                            <p class="hl-exp-quote">“${escapeHtmlForHighlights(resolved.comments)}”</p>
                        </div>
                        <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap; flex-shrink: 0;">
                            ${idx > 0 ? `<button type="button" onclick="moveStarredExperience('${monthKey}', '${entry.starKey}', -1)" class="btn-star-report" style="padding: 5px 7px;" title="Subir orden"><span class="material-symbols-outlined" style="font-size: 15px;">arrow_upward</span></button>` : ''}
                            ${idx < orderedStarred.length - 1 ? `<button type="button" onclick="moveStarredExperience('${monthKey}', '${entry.starKey}', 1)" class="btn-star-report" style="padding: 5px 7px;" title="Bajar orden"><span class="material-symbols-outlined" style="font-size: 15px;">arrow_downward</span></button>` : ''}
                            <button type="button" onclick="toggleFeaturedNewsletterExperience('${monthKey}', '${entry.starKey}')" class="btn-featured-toggle ${resolved.isFeatured ? 'active' : ''}" title="Mostrar con formato amplio y centrado en el boletín (puedes marcar varias; la palabra 'Destacado' no aparece en el documento)">
                                <span class="material-symbols-outlined" style="font-size: 15px;${resolved.isFeatured ? " font-variation-settings: 'FILL' 1;" : ''}">auto_awesome</span> ${resolved.isFeatured ? 'Destacado' : 'Destacar'}
                            </button>
                            <button type="button" onclick="toggleEditNewsletterExperience('${entry.starKey}')" class="btn-star-report" title="Editar texto, título, ubicación, fecha o firma">
                                <span class="material-symbols-outlined" style="font-size: 15px;">edit</span> Editar
                            </button>
                            <button type="button" onclick="removeNewsletterExperience('${monthKey}', '${entry.starKey}')" class="btn-star-report starred" title="Quitar del boletín">
                                <span class="material-symbols-outlined" style="font-size: 15px;">close</span> Quitar
                            </button>
                        </div>
                    </div>
                    ${metaLine ? `<div class="hl-exp-meta">${escapeHtmlForHighlights(metaLine)}</div>` : ''}
                </div>
            `;
        }).join('')
        : `
            <div style="padding: 18px; text-align: center; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; color: #64748b; font-size: 0.9em;">
                Aún no hay experiencias seleccionadas para el boletín de <strong>${escapeHtmlForHighlights(data.monthLabel)}</strong>. Agrega comentarios desde la lista de abajo, añade una experiencia manual o márcalas desde <em>Lista de Informes</em>.
            </div>
        `;

    const quickPickHtml = unstarredEntries.length > 0
        ? `
            <div style="margin-top: 16px; padding-top: 14px; border-top: 1px solid #f1f5f9;">
                <div style="font-size: 0.82em; font-weight: 600; color: #475569; margin-bottom: 10px;">
                    Comentarios disponibles en ${escapeHtmlForHighlights(data.monthLabel)} (${unstarredEntries.length})
                </div>
                <div style="display: flex; flex-direction: column; gap: 8px; max-height: 230px; overflow-y: auto; padding-right: 4px;">
                    ${unstarredEntries.map(entry => `
                        <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;">
                            <div style="min-width: 0; flex: 1;">
                                <div style="font-size: 0.89em; color: #334155; line-height: 1.45;">${escapeHtmlForHighlights(entry.comments)}</div>
                                <div style="margin-top: 4px; font-size: 0.77em; color: #64748b; font-variant-numeric: tabular-nums;">
                                    ${escapeHtmlForHighlights(entry.location)} · ${escapeHtmlForHighlights(entry.dateLabel)} · ${escapeHtmlForHighlights(entry.publisherName)}
                                </div>
                            </div>
                            <button type="button" onclick="toggleStarShiftReport('${entry.shiftId}', '${entry.publisherId}', '${monthKey}')" class="btn-star-report" style="flex-shrink: 0;">
                                <span class="material-symbols-outlined" style="font-size: 15px;">add</span> Incluir
                            </button>
                        </div>
                    `).join('')}
                </div>
            </div>
        `
        : '';

    const initialHeadline = rec.newsletterHeadline || getDefaultNewsletterHeadline(monthKey);
    const initialSubtitle = rec.newsletterSubtitle || getDefaultNewsletterSubtitle();
    const previewSnap = buildHighlightsSnapshotForMonth(monthKey, false);

    container.innerHTML = `
        <!-- Editorial Composer -->
        <div class="hl-section">
            <div class="hl-section-head" style="margin-bottom: 14px;">
                <div>
                    <h4 class="hl-section-title">1. Contenido y Diseño del Boletín</h4>
                    <div style="font-size: 0.8em; color: #64748b; margin-top: 2px;">Todo lo que aparece en el boletín se puede editar y se refleja en vivo en la vista previa.</div>
                </div>
                <button type="button" onclick="saveMonthlyHighlightsDraft('${monthKey}')" class="btn-action" style="background: #ffffff; color: #1e293b; border: 1px solid #cbd5e1; padding: 6px 12px; font-size: 0.82em;">
                    <span class="material-symbols-outlined" style="font-size: 16px;">save</span> Guardar Borrador
                </button>
            </div>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 12px; margin-bottom: 12px;">
                <div>
                    <label for="nl-headline-input" style="display: block; font-size: 0.81em; font-weight: 600; color: #475569; margin-bottom: 5px;">Titular del Boletín</label>
                    <input type="text" id="nl-headline-input" value="${escapeHtmlForHighlights(initialHeadline)}" oninput="updateLiveNewsletterPreview()" style="width: 100%; padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box; font-size: 0.92em; color: #1e293b;">
                </div>
                <div>
                    <label for="nl-subtitle-input" style="display: block; font-size: 0.81em; font-weight: 600; color: #475569; margin-bottom: 5px;">Subtítulo / Bajada</label>
                    <input type="text" id="nl-subtitle-input" value="${escapeHtmlForHighlights(initialSubtitle)}" oninput="updateLiveNewsletterPreview()" style="width: 100%; padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box; font-size: 0.92em; color: #1e293b;">
                </div>
            </div>

            <div style="margin-bottom: 12px;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 5px;">
                    <label for="hl-admin-note" style="font-size: 0.81em; font-weight: 600; color: #475569; margin: 0;">Carta / Nota Editorial del Mes (Opcional)</label>
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <label for="nl-note-title-input" style="font-size: 0.76em; color: #64748b; margin: 0;">Encabezado:</label>
                        <input type="text" id="nl-note-title-input" value="${escapeHtmlForHighlights(fields.noteSectionTitle)}" data-default="${escapeHtmlForHighlights(defaults.noteSectionTitle)}" oninput="updateLiveNewsletterPreview()" style="padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.8em; color: #1e293b; width: 150px;">
                    </div>
                </div>
                <textarea id="hl-admin-note" rows="3" oninput="updateLiveNewsletterPreview()" placeholder="Estimados hermanos, queremos agradecerles de corazón por su constante entusiasmo durante este mes..." style="width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box; font-size: 0.92em; font-family: inherit; color: #1e293b; resize: vertical;">${escapeHtmlForHighlights(rec.adminNote)}</textarea>
            </div>

            <label style="display: flex; align-items: center; gap: 9px; font-size: 0.86em; color: #334155; font-weight: 500; cursor: pointer;">
                <input type="checkbox" id="hl-anon-toggle" ${rec.anonymousQuotes ? 'checked' : ''} onchange="handleHighlightsAnonToggleChange()" style="width: 17px; height: 17px; accent-color: #1E3A5F; margin: 0;">
                <span>Publicar experiencias de forma anónima (ocultar el nombre del publicador; las firmas manuales se conservan)</span>
            </label>

            <details id="nl-customize-details" class="nl-customize-details" ${prevDetailsOpen ? 'open' : ''}>
                <summary>
                    <span style="display: inline-flex; align-items: center; gap: 7px;">
                        <span class="material-symbols-outlined" style="font-size: 18px;">tune</span>
                        Editar todos los textos, cifras, gráfico y pie de página del boletín
                    </span>
                    <span style="font-size: 0.85em; font-weight: 500; color: #64748b;">Expandir / Ocultar</span>
                </summary>
                <div class="nl-customize-body">
                    <!-- Masthead & Edition -->
                    <div>
                        <div class="nl-customize-group-title">Cabecera Superior y Etiqueta de Edición</div>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px;">
                            <div>
                                <label for="nl-masthead-left" style="display: block; font-size: 0.76em; font-weight: 600; color: #475569; margin-bottom: 3px;">Cabecera izquierda</label>
                                <input type="text" id="nl-masthead-left" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.mastheadLeft)}" data-default="${escapeHtmlForHighlights(defaults.mastheadLeft)}" oninput="updateLiveNewsletterPreview()">
                            </div>
                            <div>
                                <label for="nl-masthead-right" style="display: block; font-size: 0.76em; font-weight: 600; color: #475569; margin-bottom: 3px;">Cabecera derecha</label>
                                <input type="text" id="nl-masthead-right" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.mastheadRight)}" data-default="${escapeHtmlForHighlights(defaults.mastheadRight)}" oninput="updateLiveNewsletterPreview()">
                            </div>
                            <div>
                                <label for="nl-edition-kicker" style="display: block; font-size: 0.76em; font-weight: 600; color: #475569; margin-bottom: 3px;">Etiqueta sobre el titular</label>
                                <input type="text" id="nl-edition-kicker" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.editionKicker)}" data-default="${escapeHtmlForHighlights(defaults.editionKicker)}" oninput="updateLiveNewsletterPreview()">
                            </div>
                        </div>
                    </div>

                    <!-- 3-Column Metrics Band -->
                    <div style="padding-top: 10px; border-top: 1px solid #e2e8f0;">
                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;">
                            <div class="nl-customize-group-title" style="margin: 0;">Banda de Cifras (3 columnas)</div>
                            <label style="display: inline-flex; align-items: center; gap: 6px; font-size: 0.8em; font-weight: 600; color: #334155; cursor: pointer;">
                                <input type="checkbox" id="nl-show-metrics-toggle" ${fields.showMetricsBand ? 'checked' : ''} onchange="updateLiveNewsletterPreview()" style="width: 15px; height: 15px; accent-color: #1E3A5F; margin: 0;">
                                Mostrar banda de cifras
                            </label>
                        </div>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr)); gap: 10px;">
                            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 6px;">
                                <div style="font-size: 0.74em; font-weight: 700; color: #64748b;">Columna 1</div>
                                <input type="text" id="nl-metric1-val" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.metric1Value)}" data-default="${escapeHtmlForHighlights(defaults.metric1Value)}" placeholder="Número" oninput="updateLiveNewsletterPreview()" style="font-weight: 700;">
                                <input type="text" id="nl-metric1-label" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.metric1Label)}" data-default="${escapeHtmlForHighlights(defaults.metric1Label)}" placeholder="Etiqueta" oninput="updateLiveNewsletterPreview()">
                                <input type="text" id="nl-metric1-sub" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.metric1Sub)}" data-default="${escapeHtmlForHighlights(defaults.metric1Sub)}" placeholder="Subtexto (opcional)" oninput="updateLiveNewsletterPreview()">
                            </div>
                            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 6px;">
                                <div style="font-size: 0.74em; font-weight: 700; color: #64748b;">Columna 2</div>
                                <input type="text" id="nl-metric2-val" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.metric2Value)}" data-default="${escapeHtmlForHighlights(defaults.metric2Value)}" placeholder="Número" oninput="updateLiveNewsletterPreview()" style="font-weight: 700;">
                                <input type="text" id="nl-metric2-label" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.metric2Label)}" data-default="${escapeHtmlForHighlights(defaults.metric2Label)}" placeholder="Etiqueta" oninput="updateLiveNewsletterPreview()">
                                <input type="text" id="nl-metric2-sub" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.metric2Sub)}" data-default="${escapeHtmlForHighlights(defaults.metric2Sub)}" placeholder="Subtexto (opcional)" oninput="updateLiveNewsletterPreview()">
                            </div>
                            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 6px;">
                                <div style="font-size: 0.74em; font-weight: 700; color: #64748b;">Columna 3</div>
                                <input type="text" id="nl-metric3-val" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.metric3Value)}" data-default="${escapeHtmlForHighlights(defaults.metric3Value)}" placeholder="Número" oninput="updateLiveNewsletterPreview()" style="font-weight: 700;">
                                <input type="text" id="nl-metric3-label" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.metric3Label)}" data-default="${escapeHtmlForHighlights(defaults.metric3Label)}" placeholder="Etiqueta" oninput="updateLiveNewsletterPreview()">
                                <input type="text" id="nl-metric3-sub" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.metric3Sub)}" data-default="${escapeHtmlForHighlights(defaults.metric3Sub)}" placeholder="Subtexto (opcional)" oninput="updateLiveNewsletterPreview()">
                            </div>
                        </div>
                    </div>

                    <!-- Experience Section Headings -->
                    <div style="padding-top: 10px; border-top: 1px solid #e2e8f0;">
                        <div class="nl-customize-group-title">Títulos de Secciones de Experiencias (dejar vacío para ocultar el título)</div>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px;">
                            <div>
                                <label for="nl-featured-title-input" style="display: block; font-size: 0.76em; font-weight: 600; color: #475569; margin-bottom: 3px;">Bloque principal de experiencias</label>
                                <input type="text" id="nl-featured-title-input" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.featuredSectionTitle)}" data-default="${escapeHtmlForHighlights(defaults.featuredSectionTitle)}" oninput="updateLiveNewsletterPreview()">
                            </div>
                            <div>
                                <label for="nl-more-stories-title-input" style="display: block; font-size: 0.76em; font-weight: 600; color: #475569; margin-bottom: 3px;">Bloque adicional de tarjetas</label>
                                <input type="text" id="nl-more-stories-title-input" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.moreStoriesSectionTitle)}" data-default="${escapeHtmlForHighlights(defaults.moreStoriesSectionTitle)}" oninput="updateLiveNewsletterPreview()">
                            </div>
                        </div>
                    </div>

                    <!-- 6-Month Chart -->
                    <div style="padding-top: 10px; border-top: 1px solid #e2e8f0;">
                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;">
                            <div class="nl-customize-group-title" style="margin: 0;">Gráfico de Ritmo (6 Meses)</div>
                            <label style="display: inline-flex; align-items: center; gap: 6px; font-size: 0.8em; font-weight: 600; color: #334155; cursor: pointer;">
                                <input type="checkbox" id="nl-show-trend-toggle" ${fields.showTrendChart ? 'checked' : ''} onchange="updateLiveNewsletterPreview()" style="width: 15px; height: 15px; accent-color: #1E3A5F; margin: 0;">
                                Mostrar gráfico en el boletín
                            </label>
                        </div>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px;">
                            <div>
                                <label for="nl-trend-title-input" style="display: block; font-size: 0.76em; font-weight: 600; color: #475569; margin-bottom: 3px;">Título del gráfico</label>
                                <input type="text" id="nl-trend-title-input" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.trendSectionTitle)}" data-default="${escapeHtmlForHighlights(defaults.trendSectionTitle)}" oninput="updateLiveNewsletterPreview()">
                            </div>
                            <div>
                                <label for="nl-trend-subtitle-input" style="display: block; font-size: 0.76em; font-weight: 600; color: #475569; margin-bottom: 3px;">Subtítulo derecho del gráfico</label>
                                <input type="text" id="nl-trend-subtitle-input" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.trendSectionSubtitle)}" data-default="${escapeHtmlForHighlights(defaults.trendSectionSubtitle)}" oninput="updateLiveNewsletterPreview()">
                            </div>
                        </div>
                    </div>

                    <!-- Footer / Colophon -->
                    <div style="padding-top: 10px; border-top: 1px solid #e2e8f0;">
                        <div class="nl-customize-group-title">Pie de Página</div>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px;">
                            <div>
                                <label for="nl-footer-left" style="display: block; font-size: 0.76em; font-weight: 600; color: #475569; margin-bottom: 3px;">Pie izquierdo</label>
                                <input type="text" id="nl-footer-left" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.footerLeft)}" data-default="${escapeHtmlForHighlights(defaults.footerLeft)}" oninput="updateLiveNewsletterPreview()">
                            </div>
                            <div>
                                <label for="nl-footer-right" style="display: block; font-size: 0.76em; font-weight: 600; color: #475569; margin-bottom: 3px;">Pie derecho</label>
                                <input type="text" id="nl-footer-right" class="nl-mini-input" value="${escapeHtmlForHighlights(fields.footerRight)}" data-default="${escapeHtmlForHighlights(defaults.footerRight)}" oninput="updateLiveNewsletterPreview()">
                            </div>
                        </div>
                    </div>

                    <div style="display: flex; justify-content: flex-end; padding-top: 4px;">
                        <button type="button" onclick="resetNewsletterCustomFields('${monthKey}')" class="btn-action" style="background: #ffffff; color: #475569; border: 1px solid #cbd5e1; padding: 6px 12px; font-size: 0.8em;">
                            <span class="material-symbols-outlined" style="font-size: 15px;">restart_alt</span> Restaurar valores automáticos
                        </button>
                    </div>
                </div>
            </details>
        </div>

        <!-- Experience Curation & Editing -->
        <div class="hl-section">
            <div class="hl-section-head">
                <div>
                    <h4 class="hl-section-title">2. Curación y Edición de Experiencias</h4>
                    <div style="font-size: 0.8em; color: #64748b; margin-top: 2px; font-variant-numeric: tabular-nums;">
                        ${orderedStarred.length} ${orderedStarred.length === 1 ? 'incluida' : 'incluidas'} (${featuredCount} en formato amplio) · Puedes marcar varias como <strong>Destacado</strong> sin que aparezca esa palabra en el documento. Editar aquí no altera el informe original.
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <button type="button" onclick="addCustomNewsletterExperience('${monthKey}')" class="btn-action" style="background: #ffffff; color: #1E3A5F; border: 1px solid #cbd5e1; padding: 6px 12px; font-size: 0.82em;">
                        <span class="material-symbols-outlined" style="font-size: 16px;">add</span> Añadir experiencia manual
                    </button>
                    <button type="button" onclick="jumpToStarCommentsForMonth('${monthKey}')" class="btn-action" style="background: #ffffff; color: #334155; border: 1px solid #cbd5e1; padding: 6px 12px; font-size: 0.82em;">
                        <span class="material-symbols-outlined" style="font-size: 16px;">view_list</span> Ver Lista Completa
                    </button>
                </div>
            </div>
            ${featuredEditorHtml}
            ${quickPickHtml}
        </div>

        <!-- Live Editorial Newsletter Preview -->
        <div style="margin-top: 24px;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; padding: 0 2px;">
                <div>
                    <h4 style="margin: 0; font-size: 1.04em; font-weight: 700; color: #1e293b;">3. Vista Previa del Boletín para Participantes</h4>
                    <div style="font-size: 0.8em; color: #64748b; margin-top: 2px;">Así verán el boletín los publicadores cuando hagas clic en “Publicar Boletín”.</div>
                </div>
            </div>
            <div id="nl-live-preview-container">
                ${buildParticipantNewsletterHtml(previewSnap)}
            </div>
        </div>
    `;
}

async function publishMonthlyHighlights() {
    const monthKey = getSelectedHighlightsMonth();
    if (!monthKey) return;

    const btn = document.getElementById('btn-hl-publish');
    if (btn) btn.disabled = true;

    try {
        const data = computeMonthlyHighlightsData(monthKey);
        const rec = getHighlightsMonthRecord(monthKey);
        const { overridesToSave } = resolveNewsletterCustomFields(monthKey, data, rec, true);
        const snapshot = buildHighlightsSnapshotForMonth(monthKey, true);

        rec.newsletterHeadline = snapshot.newsletterHeadline;
        rec.newsletterSubtitle = snapshot.newsletterSubtitle;
        rec.adminNote = snapshot.adminNote;
        rec.anonymousQuotes = snapshot.anonymousQuotes;
        rec.customFields = overridesToSave;
        rec.featuredKeys = getEffectiveFeaturedKeys(rec);
        rec.published = true;
        rec.publishedAt = new Date().toISOString();
        rec.snapshot = snapshot;

        monthlyHighlightsCache.months[monthKey] = rec;
        await persistMonthlyHighlightsDoc();

        const hlSelect = document.getElementById('hl-month-select');
        if (hlSelect) {
            const opt = Array.from(hlSelect.options).find(o => o.value === monthKey);
            if (opt) opt.textContent = `${formatMonthYearSpanish(monthKey)} (Publicado)`;
        }

        renderMonthlyHighlightsStudio();
        showToast(`¡Boletín de ${snapshot.monthLabel} publicado para los publicadores!`);
    } catch (e) {
        console.error("Error publishing newsletter:", e);
        showToast("Error al publicar el boletín: " + e.message, "error");
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function unpublishMonthlyHighlights() {
    const monthKey = getSelectedHighlightsMonth();
    if (!monthKey) return;

    const confirmed = await showConfirm(
        `¿Deseas ocultar el Boletín Mensual de ${formatMonthYearSpanish(monthKey)} de la vista de los publicadores? Tus ediciones y experiencias seguirán guardadas como borrador.`,
        "Ocultar Boletín Publicado",
        "#b91c1c"
    );
    if (!confirmed) return;

    try {
        const rec = getHighlightsMonthRecord(monthKey);
        rec.published = false;
        monthlyHighlightsCache.months[monthKey] = rec;
        await persistMonthlyHighlightsDoc();

        const hlSelect = document.getElementById('hl-month-select');
        if (hlSelect) {
            const opt = Array.from(hlSelect.options).find(o => o.value === monthKey);
            if (opt) opt.textContent = formatMonthYearSpanish(monthKey);
        }

        renderMonthlyHighlightsStudio();
        showToast("Boletín ocultado de la vista de publicadores.");
    } catch (e) {
        console.error("Error unpublishing newsletter:", e);
        showToast("Error al ocultar el boletín: " + e.message, "error");
    }
}

function wrapCanvasTextLines(ctx, text, maxWidth, maxLines) {
    const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const lines = [];
    let currentLine = '';

    for (let i = 0; i < words.length; i++) {
        const testLine = currentLine ? `${currentLine} ${words[i]}` : words[i];
        if (ctx.measureText(testLine).width <= maxWidth) {
            currentLine = testLine;
        } else {
            if (currentLine) lines.push(currentLine);
            currentLine = words[i];
            if (lines.length >= maxLines) break;
        }
    }
    if (currentLine && lines.length < maxLines) {
        lines.push(currentLine);
    }
    if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
        let last = lines[maxLines - 1];
        while (last.length > 4 && ctx.measureText(`${last}…`).width > maxWidth) {
            last = last.slice(0, -1).trim();
        }
        lines[maxLines - 1] = `${last}…`;
    }
    return lines;
}

function drawRoundedRectCanvas(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function downloadMonthlyHighlightsPng() {
    const monthKey = getSelectedHighlightsMonth();
    if (!monthKey) return;

    const snap = buildHighlightsSnapshotForMonth(monthKey, true);
    const W = 1080;
    const padX = 72;
    const contentW = W - padX * 2;
    const fontSerif = "Georgia, 'Times New Roman', serif";
    const fontSans = "'Plus Jakarta Sans', 'Segoe UI', Helvetica, Arial, sans-serif";

    const mastheadLeft = snap.mastheadLeft !== undefined ? snap.mastheadLeft : 'PPAM Encarnación';
    const mastheadRight = snap.mastheadRight !== undefined ? snap.mastheadRight : `Boletín Mensual · ${snap.monthLabel || ''}`;
    const editionKicker = snap.editionKicker !== undefined ? snap.editionKicker : `Edición de ${snap.monthLabel || ''}`;
    const noteSectionTitle = snap.noteSectionTitle !== undefined ? snap.noteSectionTitle : 'Nota del Mes';
    const featuredSectionTitle = snap.featuredSectionTitle !== undefined ? snap.featuredSectionTitle : 'Experiencias del Mes';
    const moreStoriesSectionTitle = snap.moreStoriesSectionTitle !== undefined ? snap.moreStoriesSectionTitle : 'Más Experiencias';
    const footerLeft = snap.footerLeft !== undefined ? snap.footerLeft : 'PPAM Encarnación · Predicación Pública';
    const footerRight = snap.footerRight !== undefined ? snap.footerRight : 'Gracias por su valioso apoyo este mes';

    const quotes = Array.isArray(snap.featuredExperiences) ? snap.featuredExperiences : [];
    const hasExplicitFlags = quotes.some(e => typeof e.isFeatured === 'boolean');
    const prominentList = hasExplicitFlags ? quotes.filter(e => e.isFeatured) : (quotes.length > 0 ? [quotes[0]] : []);
    const standardList = hasExplicitFlags ? quotes.filter(e => !e.isFeatured) : quotes.slice(1);

    // Measure required height dynamically so multiple featured stories never clip
    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    if (!mctx) return;

    let estY = 128;
    if (editionKicker) estY += 34;
    if (snap.newsletterHeadline) {
        mctx.font = `600 48px ${fontSerif}`;
        estY += wrapCanvasTextLines(mctx, snap.newsletterHeadline, contentW - 40, 2).length * 56 + 10;
    }
    if (snap.newsletterSubtitle) {
        mctx.font = `400 22px ${fontSans}`;
        estY += wrapCanvasTextLines(mctx, snap.newsletterSubtitle, contentW - 80, 2).length * 32 + 16;
    }
    if (snap.showMetricsBand !== false) estY += 168;
    if (snap.adminNote) {
        mctx.font = `400 22px ${fontSans}`;
        estY += (noteSectionTitle ? 32 : 0) + wrapCanvasTextLines(mctx, snap.adminNote, contentW, 5).length * 32 + 44;
    }
    if (prominentList.length > 0) {
        if (featuredSectionTitle) estY += 34;
        prominentList.forEach(exp => {
            if (exp.title) estY += 36;
            mctx.font = `italic 26px ${fontSerif}`;
            estY += wrapCanvasTextLines(mctx, `“${exp.comments}”`, contentW - 60, 5).length * 37 + 64;
        });
    }
    if (standardList.length > 0) {
        const gridHeading = prominentList.length > 0 ? moreStoriesSectionTitle : featuredSectionTitle;
        if (gridHeading) estY += 34;
        standardList.forEach(exp => {
            mctx.font = `400 20px ${fontSans}`;
            const lines = wrapCanvasTextLines(mctx, `“${exp.comments}”`, contentW - 48, 4);
            estY += (exp.title ? 82 : 52) + lines.length * 29 + 18;
        });
    }
    estY += 96; // footer + breathing room

    const H = Math.max(1350, Math.min(2800, estY));
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Warm archival paper canvas
    ctx.fillStyle = '#FBF9F5';
    ctx.fillRect(0, 0, W, H);

    // Editorial Masthead (double rule)
    let cursorY = 54;
    if (mastheadLeft || mastheadRight) {
        ctx.fillStyle = '#1E3A5F';
        ctx.fillRect(padX, cursorY, contentW, 4);

        ctx.fillStyle = '#57534E';
        ctx.font = `600 18px ${fontSans}`;
        ctx.textAlign = 'left';
        if (mastheadLeft) ctx.fillText(mastheadLeft.toUpperCase(), padX, cursorY + 32);
        ctx.textAlign = 'right';
        if (mastheadRight) ctx.fillText(mastheadRight.toUpperCase(), W - padX, cursorY + 32);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#D8CFC2';
        ctx.fillRect(padX, cursorY + 46, contentW, 1.5);
        cursorY += 86;
    }

    // Centered Serif Headline & Deck
    ctx.textAlign = 'center';
    if (editionKicker) {
        ctx.fillStyle = '#1E3A5F';
        ctx.font = `700 18px ${fontSans}`;
        ctx.fillText(editionKicker.toUpperCase(), W / 2, cursorY);
        cursorY += 46;
    } else {
        cursorY += 14;
    }

    if (snap.newsletterHeadline) {
        ctx.fillStyle = '#1C1917';
        ctx.font = `600 48px ${fontSerif}`;
        const headLines = wrapCanvasTextLines(ctx, snap.newsletterHeadline, contentW - 40, 2);
        headLines.forEach(line => {
            ctx.fillText(line, W / 2, cursorY);
            cursorY += 56;
        });
    }

    if (snap.newsletterSubtitle) {
        ctx.fillStyle = '#57534E';
        ctx.font = `400 22px ${fontSans}`;
        const deckLines = wrapCanvasTextLines(ctx, snap.newsletterSubtitle, contentW - 80, 2);
        deckLines.forEach(line => {
            ctx.fillText(line, W / 2, cursorY + 2);
            cursorY += 32;
        });
    }

    cursorY += 20;

    // 3-Column Editorial Metrics Band
    if (snap.showMetricsBand !== false) {
        const bandH = 132;
        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.fillRect(padX, cursorY, contentW, bandH);
        ctx.fillStyle = '#D8CFC2';
        ctx.fillRect(padX, cursorY, contentW, 1.5);
        ctx.fillRect(padX, cursorY + bandH, contentW, 1.5);

        const colW = contentW / 3;
        const metrics = Array.isArray(snap.metrics) && snap.metrics.length === 3
            ? snap.metrics
            : [
                { value: String(snap.kpis.totalInteractions), label: 'Interacciones', sub: '' },
                { value: String(snap.kpis.completedShifts), label: 'Turnos Realizados', sub: '' },
                { value: String(snap.kpis.activePublishersCount), label: 'Publicadores Participantes', sub: '' }
            ];

        metrics.forEach((m, i) => {
            const cx = padX + colW * i + colW / 2;
            if (i > 0) {
                ctx.fillStyle = '#E5DFD5';
                ctx.fillRect(padX + colW * i, cursorY + 22, 1.5, bandH - 44);
            }
            ctx.fillStyle = '#1E3A5F';
            ctx.font = `600 48px ${fontSerif}`;
            ctx.fillText(String(m.value ?? ''), cx, cursorY + 64);
            ctx.fillStyle = '#44403C';
            ctx.font = `600 17px ${fontSans}`;
            ctx.fillText(String(m.label || ''), cx, cursorY + 95);
            if (m.sub) {
                ctx.fillStyle = '#78716C';
                ctx.font = `400 14px ${fontSans}`;
                const subShort = wrapCanvasTextLines(ctx, m.sub, colW - 24, 1)[0] || '';
                ctx.fillText(subShort, cx, cursorY + 118);
            }
        });

        cursorY += bandH + 34;
    }

    ctx.textAlign = 'left';

    // Optional Editorial Letter
    if (snap.adminNote) {
        if (noteSectionTitle) {
            ctx.fillStyle = '#1E3A5F';
            ctx.font = `700 16px ${fontSans}`;
            ctx.fillText(noteSectionTitle.toUpperCase(), padX, cursorY);
            cursorY += 28;
        }

        ctx.fillStyle = '#292524';
        ctx.font = `400 22px ${fontSans}`;
        const noteLines = wrapCanvasTextLines(ctx, snap.adminNote, contentW, 5);
        noteLines.forEach(line => {
            ctx.fillText(line, padX, cursorY);
            cursorY += 32;
        });

        ctx.fillStyle = '#E5DFD5';
        ctx.fillRect(padX, cursorY + 8, contentW, 1.5);
        cursorY += 34;
    }

    // Prominent Experiences (no "DESTACADA" word ever printed)
    const footerReserve = 78;
    if (prominentList.length > 0) {
        ctx.textAlign = 'center';
        if (featuredSectionTitle) {
            ctx.fillStyle = '#1E3A5F';
            ctx.font = `700 16px ${fontSans}`;
            ctx.fillText(featuredSectionTitle.toUpperCase(), W / 2, cursorY);
            cursorY += 32;
        }

        prominentList.forEach((exp, idx) => {
            if (cursorY > H - footerReserve - 110) return;
            if (idx > 0) {
                ctx.fillStyle = '#E5DFD5';
                ctx.fillRect(padX + 120, cursorY - 12, contentW - 240, 1.5);
                cursorY += 22;
            }
            if (exp.title) {
                ctx.fillStyle = '#1C1917';
                ctx.font = `600 27px ${fontSerif}`;
                ctx.fillText(exp.title, W / 2, cursorY);
                cursorY += 35;
            }

            ctx.fillStyle = '#292524';
            ctx.font = `italic 26px ${fontSerif}`;
            const leadLines = wrapCanvasTextLines(ctx, `“${exp.comments}”`, contentW - 60, 5);
            leadLines.forEach(line => {
                ctx.fillText(line, W / 2, cursorY);
                cursorY += 37;
            });

            const metaStr = [exp.location, exp.dateLabel, exp.authorLabel].filter(Boolean).join('  ·  ');
            if (metaStr) {
                ctx.fillStyle = '#78716C';
                ctx.font = `500 18px ${fontSans}`;
                ctx.fillText(metaStr, W / 2, cursorY + 4);
                cursorY += 34;
            } else {
                cursorY += 12;
            }
        });

        ctx.fillStyle = '#D8CFC2';
        ctx.fillRect(padX, cursorY, contentW, 1.5);
        cursorY += 30;
        ctx.textAlign = 'left';
    }

    // Standard Experience Cards
    if (standardList.length > 0) {
        const gridHeading = prominentList.length > 0 ? moreStoriesSectionTitle : featuredSectionTitle;
        if (gridHeading && cursorY < H - footerReserve - 140) {
            ctx.fillStyle = '#1E3A5F';
            ctx.font = `700 16px ${fontSans}`;
            ctx.fillText(gridHeading.toUpperCase(), padX, cursorY);
            cursorY += 22;
        }

        standardList.forEach(exp => {
            if (cursorY > H - footerReserve - 120) return;
            ctx.font = `400 20px ${fontSans}`;
            const lines = wrapCanvasTextLines(ctx, `“${exp.comments}”`, contentW - 48, 4);
            const hasTitle = Boolean(exp.title);
            const metaStr = [exp.location, exp.dateLabel, exp.authorLabel].filter(Boolean).join('  ·  ');
            const boxH = (hasTitle ? 74 : 44) + lines.length * 29 + (metaStr ? 14 : 0);
            if (cursorY + boxH > H - footerReserve) return;

            drawRoundedRectCanvas(ctx, padX, cursorY, contentW, boxH, 10);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
            ctx.strokeStyle = '#E5DFD5';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            let textY = cursorY + 32;
            if (hasTitle) {
                ctx.fillStyle = '#1C1917';
                ctx.font = `600 22px ${fontSerif}`;
                ctx.fillText(exp.title, padX + 24, textY);
                textY += 30;
            }
            ctx.fillStyle = '#3F3B37';
            ctx.font = `400 20px ${fontSans}`;
            lines.forEach(line => {
                ctx.fillText(line, padX + 24, textY);
                textY += 29;
            });
            if (metaStr) {
                ctx.fillStyle = '#78716C';
                ctx.font = `500 17px ${fontSans}`;
                ctx.fillText(metaStr, padX + 24, cursorY + boxH - 16);
            }

            cursorY += boxH + 16;
        });
    }

    // Colophon Footer
    if (footerLeft || footerRight) {
        ctx.fillStyle = '#D8CFC2';
        ctx.fillRect(padX, H - 58, contentW, 1.5);
        ctx.fillStyle = '#78716C';
        ctx.font = `500 17px ${fontSans}`;
        ctx.textAlign = 'left';
        if (footerLeft) ctx.fillText(footerLeft, padX, H - 26);
        ctx.textAlign = 'right';
        if (footerRight) ctx.fillText(footerRight, W - padX, H - 26);
    }

    const link = document.createElement('a');
    link.download = `boletin-ppam-${monthKey}.png`;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Imagen del boletín descargada: boletin-ppam-${monthKey}.png`);
}

function triggerPrintHighlightsSheet() {
    const cleanup = () => {
        document.body.classList.remove('printing-monthly-highlights');
        window.removeEventListener('afterprint', cleanup);
    };

    document.body.classList.add('printing-monthly-highlights');
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
        window.print();
        setTimeout(cleanup, 15000);
    }, 60);
}

function printMonthlyHighlightsPdf() {
    const monthKey = getSelectedHighlightsMonth();
    if (!monthKey) return;

    const sheet = document.getElementById('highlights-print-sheet');
    if (!sheet) return;

    const snap = buildHighlightsSnapshotForMonth(monthKey);
    sheet.innerHTML = buildParticipantNewsletterHtml(snap);
    triggerPrintHighlightsSheet();
}

// ==========================================
// TAB 6: CENTRO DE CONTROL DE NOTIFICACIONES
// ==========================================
const NOTIFICATION_SCENARIO_ORDER = [
    'schedule_published',
    'shift_assigned',
    'partner_joined',
    'shift_removed',
    'partner_left',
    'shift_deleted',
    'daily_reminder',
    'report_reminder'
];

const DEFAULT_NOTIFICATION_SCENARIOS = {
    schedule_published: {
        key: 'schedule_published',
        name: '1. Programa Publicado (Resumen Semanal / Mensual)',
        whenLabel: 'Al publicar el borrador desde el Generador (1 solo aviso consolidado por publicador)',
        icon: 'calendar_month',
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: '¡Nuevo Programa Publicado! 📅',
        body: 'Se ha publicado el programa ({periodo}). Tienes {cantidad} {turnos_texto}. Ingresa a la aplicación para revisarlos.',
        variables: ['{nombre}', '{periodo}', '{cantidad}', '{turnos_texto}']
    },
    shift_assigned: {
        key: 'shift_assigned',
        name: '2. Nuevo Turno Asignado',
        whenLabel: 'Cuando un administrador agrega manualmente a un publicador a un turno en el calendario en vivo',
        icon: 'event_available',
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: '¡Nuevo Turno Asignado! 📅',
        body: 'Tienes un nuevo turno el {fecha} en {ubicacion} ({horario}).',
        variables: ['{nombre}', '{fecha}', '{ubicacion}', '{horario}']
    },
    partner_joined: {
        key: 'partner_joined',
        name: '3. Nuevo Compañero de Turno',
        whenLabel: 'Cuando otro publicador toma un espacio libre o es asignado al mismo turno en el que ya estabas',
        icon: 'group_add',
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: 'Nuevo compañero de turno 👋',
        body: '{companero} se ha unido a tu turno del {fecha} en {ubicacion}.',
        variables: ['{nombre}', '{companero}', '{fecha}', '{ubicacion}', '{horario}']
    },
    shift_removed: {
        key: 'shift_removed',
        name: '4. Removido de un Turno',
        whenLabel: 'Cuando un administrador quita a un publicador de un turno en el calendario en vivo',
        icon: 'person_remove',
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: 'Turno Modificado ⚠️',
        body: 'Ya no estás asignado al turno del {fecha} en {ubicacion}.',
        variables: ['{nombre}', '{fecha}', '{ubicacion}', '{horario}']
    },
    partner_left: {
        key: 'partner_left',
        name: '5. Compañero Salió / Canceló su Turno',
        whenLabel: 'Cuando el compañero asignado a tu turno cancela su participación o es removido',
        icon: 'group_remove',
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: 'Cambio en tu turno ⚠️',
        body: '{companero} ya no está en tu turno del {fecha} en {ubicacion}.',
        variables: ['{nombre}', '{companero}', '{fecha}', '{ubicacion}', '{horario}']
    },
    shift_deleted: {
        key: 'shift_deleted',
        name: '6. Turno Eliminado del Calendario',
        whenLabel: 'Cuando un administrador elimina por completo el turno del calendario en vivo',
        icon: 'event_busy',
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: 'Turno Cancelado ❌',
        body: 'Tu turno del {fecha} en {ubicacion} ha sido eliminado del programa.',
        variables: ['{nombre}', '{fecha}', '{ubicacion}', '{horario}']
    },
    daily_reminder: {
        key: 'daily_reminder',
        name: '7. Recordatorio Previo al Turno',
        whenLabel: 'Se envía automáticamente antes del turno según el día y la hora configurados',
        icon: 'alarm',
        enabled: true,
        daysBefore: 1,
        sendHour: 8,
        channels: { inApp: true, push: true, email: true },
        title: 'Recordatorio de Turno 📅',
        body: 'Hola {nombre}, recuerda que tienes un turno mañana en {ubicacion} ({horario}).',
        variables: ['{nombre}', '{cuando}', '{fecha}', '{ubicacion}', '{horario}']
    },
    report_reminder: {
        key: 'report_reminder',
        name: '8. Recordatorio de Informe de Turno (Post-Turno)',
        whenLabel: 'Se envía después de finalizar el turno (el mismo día o en días posteriores) si el informe sigue pendiente',
        icon: 'assignment_late',
        enabled: true,
        timingMode: 'same_day',
        delayMinutes: 30,
        daysAfter: 1,
        sendHour: 9,
        channels: { inApp: true, push: true, email: true },
        title: '📝 ¡Recuerda tu Informe de Turno!',
        body: 'Esperamos que hayas tenido un excelente turno en {ubicacion} ({horario}). Cuando puedas, por favor entra a la aplicación para completar tu breve informe de turno.',
        variables: ['{nombre}', '{fecha}', '{ubicacion}', '{horario}']
    }
};

let adminNotificationSettingsCache = null;
let adminNotifSettingsLoaded = false;
let adminNotifLastSavedMeta = { existsInDb: false, updatedAt: null };
let lastFocusedScenarioField = {}; // { [scenarioKey]: 'title' | 'body' }

// State for Module 1: Manual On-Demand Notification
let manualNotifAudienceMode = 'active';
let manualNotifSelectedPubIds = new Set();
let manualNotifTodayParticipantIds = new Set();
let manualNotifTodayLoadedDate = '';

function getCuandoPhraseForDaysBefore(daysBefore, sampleDateStr = '15 de Noviembre') {
    const parsed = parseInt(daysBefore, 10);
    const days = !isNaN(parsed) ? parsed : 1;
    if (days === 0) return 'hoy';
    if (days === 1) return 'mañana';
    return `en ${days} días (el ${sampleDateStr})`;
}

function getTemplatePhraseForDaysBefore(daysBefore) {
    const parsed = parseInt(daysBefore, 10);
    const days = !isNaN(parsed) ? parsed : 1;
    if (days === 0) return 'hoy';
    if (days === 1) return 'mañana';
    return `en ${days} días (el {fecha})`;
}

// Automatically adapts the editable template text in Notification 7 when daysBefore changes
function adaptDailyReminderBodyTemplate(rawBody, daysBefore) {
    if (!rawBody || typeof rawBody !== 'string') return rawBody;
    const targetPhrase = getTemplatePhraseForDaysBefore(daysBefore);

    // Match standalone time phrases ("mañana", "hoy", "en X días (el {fecha})", "en X días"), ignoring morning phrases like "de la mañana"
    const timePhraseRegex = /(?:(?:de|en|por|a|esta|cada)\s+la\s+mañana\b|esta\s+mañana\b|cada\s+mañana\b)|\b(?:en\s+\d+\s+d[íi]as(?:\s*\(el\s*(?:\{fecha\}|[^)]+)\))+|en\s+\d+\s+d[íi]as\b|mañana\b|hoy\b)/gi;
    const replaced = rawBody.replace(timePhraseRegex, match => {
        if (/^(?:(?:de|en|por|a|esta|cada)\s+la\s+mañana|(?:esta|cada)\s+mañana)$/i.test(match)) {
            return match;
        }
        const isCap = match[0] === match[0].toUpperCase() && match[0] !== match[0].toLowerCase();
        if (!isCap) return targetPhrase;
        return targetPhrase.charAt(0).toUpperCase() + targetPhrase.slice(1);
    });
    return replaced.replace(/(\s*\(el\s*(?:\{fecha\}|[^)]+)\))(?:\s*\(el\s*(?:\{fecha\}|[^)]+)\))+/gi, '$1');
}

function cloneDefaultScenario(key) {
    const def = DEFAULT_NOTIFICATION_SCENARIOS[key];
    if (!def) return null;
    return {
        enabled: def.enabled,
        channels: { ...def.channels },
        title: def.title,
        body: def.body,
        ...(def.daysBefore !== undefined ? { daysBefore: def.daysBefore } : {}),
        ...(def.sendHour !== undefined ? { sendHour: def.sendHour } : {}),
        ...(def.timingMode !== undefined ? { timingMode: def.timingMode } : {}),
        ...(def.delayMinutes !== undefined ? { delayMinutes: def.delayMinutes } : {}),
        ...(def.daysAfter !== undefined ? { daysAfter: def.daysAfter } : {})
    };
}

function mergeWithDefaultScenarios(savedScenarios) {
    const merged = {};
    NOTIFICATION_SCENARIO_ORDER.forEach(key => {
        const def = cloneDefaultScenario(key);
        const saved = (savedScenarios && savedScenarios[key]) || {};
        merged[key] = {
            enabled: typeof saved.enabled === 'boolean' ? saved.enabled : def.enabled,
            channels: {
                inApp: saved.channels && typeof saved.channels.inApp === 'boolean' ? saved.channels.inApp : def.channels.inApp,
                push: saved.channels && typeof saved.channels.push === 'boolean' ? saved.channels.push : def.channels.push,
                email: saved.channels && typeof saved.channels.email === 'boolean' ? saved.channels.email : def.channels.email
            },
            title: typeof saved.title === 'string' && saved.title.trim() ? saved.title : def.title,
            body: typeof saved.body === 'string' && saved.body.trim() ? saved.body : def.body
        };
        if (def.daysBefore !== undefined) {
            const parsedDays = parseInt(saved.daysBefore, 10);
            merged[key].daysBefore = !isNaN(parsedDays) && parsedDays >= 0 && parsedDays <= 14 ? parsedDays : def.daysBefore;
            // Ensure body text reflects the configured daysBefore using safe time-phrase matching
            if (key === 'daily_reminder' && merged[key].daysBefore !== 1) {
                merged[key].body = adaptDailyReminderBodyTemplate(merged[key].body, merged[key].daysBefore);
            }
        }
        if (def.sendHour !== undefined) {
            const parsedHour = parseInt(saved.sendHour, 10);
            merged[key].sendHour = !isNaN(parsedHour) && parsedHour >= 0 && parsedHour <= 23 ? parsedHour : def.sendHour;
        }
        if (def.timingMode !== undefined) {
            merged[key].timingMode = saved.timingMode === 'next_days' ? 'next_days' : 'same_day';
        }
        if (def.delayMinutes !== undefined) {
            const parsedDelay = parseInt(saved.delayMinutes, 10);
            merged[key].delayMinutes = !isNaN(parsedDelay) && parsedDelay >= 5 && parsedDelay <= 720 ? parsedDelay : def.delayMinutes;
        }
        if (def.daysAfter !== undefined) {
            const parsedAfter = parseInt(saved.daysAfter, 10);
            merged[key].daysAfter = !isNaN(parsedAfter) && parsedAfter >= 1 && parsedAfter <= 7 ? parsedAfter : def.daysAfter;
        }
    });
    return merged;
}

function formatNotificationTemplateString(template, vars = {}, options = {}) {
    if (!template || typeof template !== 'string') return '';
    const fechaVal = vars.fecha || '15 de Noviembre';
    const cuandoVal = vars.cuando || (options.daysBefore !== undefined ? getCuandoPhraseForDaysBefore(options.daysBefore, fechaVal) : 'mañana');

    // If adapting for daily_reminder, first adapt the template phrase if needed
    let sourceTemplate = template;
    if (options.adaptManana && options.daysBefore !== undefined && parseInt(options.daysBefore, 10) !== 1) {
        sourceTemplate = adaptDailyReminderBodyTemplate(sourceTemplate, options.daysBefore);
    }

    let formatted = sourceTemplate
        .replace(/\{nombre\}/gi, vars.nombre || 'Juan')
        .replace(/\{cuando\}/gi, cuandoVal)
        .replace(/\{ubicacion\}/gi, vars.ubicacion || 'Costanera')
        .replace(/\{fecha\}/gi, fechaVal)
        .replace(/\{horario\}/gi, vars.horario || '08:00 - 10:00')
        .replace(/\{companero\}/gi, vars.companero || 'Pedro Gómez')
        .replace(/\{periodo\}/gi, vars.periodo || '1 al 30 de Noviembre')
        .replace(/\{cantidad\}/gi, vars.cantidad !== undefined ? String(vars.cantidad) : '3')
        .replace(/\{turnos_texto\}/gi, vars.turnos_texto || 'turnos asignados');

    return formatted;
}

async function ensureAdminNotificationSettingsLoaded(forceReload = false) {
    if (adminNotifSettingsLoaded && adminNotificationSettingsCache && !forceReload) {
        return adminNotificationSettingsCache;
    }
    try {
        const docSnap = await db.collection('settings').doc('notifications').get();
        const savedData = docSnap.exists ? (docSnap.data() || {}) : {};
        adminNotifLastSavedMeta = {
            existsInDb: docSnap.exists,
            updatedAt: savedData.updatedAt || null,
            rawDailyReminder: savedData.scenarios && savedData.scenarios.daily_reminder ? savedData.scenarios.daily_reminder : null
        };
        adminNotificationSettingsCache = mergeWithDefaultScenarios(savedData.scenarios || {});
        adminNotifSettingsLoaded = true;
    } catch (err) {
        console.warn("Using default notification scenarios (could not read settings/notifications):", err);
        adminNotificationSettingsCache = mergeWithDefaultScenarios({});
        adminNotifSettingsLoaded = true;
    }
    return adminNotificationSettingsCache;
}

async function verifyNotificationSettingsInDatabase(showToastNotice = false) {
    const statusBox = document.getElementById('admin-notif-db-status-box');
    if (statusBox) {
        statusBox.innerHTML = `<span style="color:#5d7aa9; font-weight:600;">🔄 Consultando Firestore en vivo (<code>settings/notifications</code>)...</span>`;
    }
    try {
        let docSnap;
        try {
            docSnap = await db.collection('settings').doc('notifications').get({ source: 'server' });
        } catch (_) {
            docSnap = await db.collection('settings').doc('notifications').get();
        }

        if (!docSnap.exists) {
            adminNotifLastSavedMeta = { existsInDb: false, updatedAt: null, rawDailyReminder: null };
            if (statusBox) {
                statusBox.innerHTML = `
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                        <div>
                            <strong style="color:#2c5282;">ℹ️ Base de Datos (Firestore):</strong> Aún no se ha guardado un documento personalizado en <code>settings/notifications</code>. Están activos los valores originales por defecto.
                        </div>
                        <span style="font-size:0.8em; color:#666;">Presiona "Guardar Configuración" para registrar cambios en la BD.</span>
                    </div>
                `;
            }
            if (showToastNotice) showToast("Aún no hay cambios guardados en settings/notifications.", "info");
            return;
        }

        const data = docSnap.data() || {};
        const scenarios = data.scenarios || {};
        const daily = scenarios.daily_reminder || {};
        const report = scenarios.report_reminder || {};
        const updatedDateStr = data.updatedAt ? new Date(data.updatedAt).toLocaleString('es-PY') : 'Fecha desconocida';

        const savedDaysBefore = typeof daily.daysBefore === 'number' ? daily.daysBefore : 1;
        const savedHour = typeof daily.sendHour === 'number' ? daily.sendHour : 8;
        const savedBody = daily.body || DEFAULT_NOTIFICATION_SCENARIOS.daily_reminder.body;
        const daysLabel = savedDaysBefore === 0 ? 'El mismo día (Hoy)' : (savedDaysBefore === 1 ? '1 día antes (Mañana)' : `${savedDaysBefore} días antes`);

        // If the DB had daysBefore !== 1 or repeated "(el ...)" clauses, auto-heal safely (preserving "de la mañana")
        const hasRepeatedDateClause = /(\s*\(el\s*(?:\{fecha\}|[^)]+)\))(?:\s*\(el\s*(?:\{fecha\}|[^)]+)\))+/i.test(savedBody);
        if (savedDaysBefore !== 1 || hasRepeatedDateClause) {
            const healedBody = adaptDailyReminderBodyTemplate(savedBody, savedDaysBefore);
            if (healedBody !== savedBody) {
                await db.collection('settings').doc('notifications').set({
                    scenarios: {
                        ...scenarios,
                        daily_reminder: {
                            ...daily,
                            body: healedBody
                        }
                    },
                    updatedAt: new Date().toISOString()
                }, { merge: true });
                daily.body = healedBody;
                if (adminNotificationSettingsCache && adminNotificationSettingsCache.daily_reminder) {
                    adminNotificationSettingsCache.daily_reminder.body = healedBody;
                }
                const bodyInput = document.getElementById('scen-body-daily_reminder');
                if (bodyInput) {
                    bodyInput.value = healedBody;
                    updateScenarioLivePreview('daily_reminder');
                }
            }
        }

        const repModeLabel = report.timingMode === 'next_days'
            ? `${report.daysAfter || 1} día(s) después a las ${String(report.sendHour || 9).padStart(2, '0')}:00 hs`
            : `El mismo día, ${report.delayMinutes || 30} min después`;

        if (statusBox) {
            statusBox.innerHTML = `
                <div style="display:flex; flex-direction:column; gap:6px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                        <strong style="color:#155724; display:flex; align-items:center; gap:5px;">
                            <span class="material-symbols-outlined" style="font-size:18px; color:#28a745;">verified</span>
                            Confirmado en Base de Datos Firestore (<code>settings/notifications</code>)
                        </strong>
                        <span style="font-size:0.8em; color:#555; font-variant-numeric:tabular-nums;">Último guardado: <strong>${updatedDateStr}</strong></span>
                    </div>
                    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap:8px; margin-top:4px; background:#fff; border:1px solid #e2e8f0; border-radius:6px; padding:8px 12px; font-size:0.92em;">
                        <div>
                            <strong style="color:#2c5282;">Notificación 7 en BD:</strong> ${daily.enabled === false ? '⏸️ Pausada' : '✅ Activa'} • <strong>${daysLabel}</strong> a las <strong>${String(savedHour).padStart(2, '0')}:00 hs</strong>
                            <div style="font-size:0.85em; color:#555; margin-top:2px;">Texto en BD: <em>"${daily.body || savedBody}"</em></div>
                        </div>
                        <div>
                            <strong style="color:#2c5282;">Notificación 8 en BD:</strong> ${report.enabled === false ? '⏸️ Pausada' : '✅ Activa'} • <strong>${repModeLabel}</strong>
                        </div>
                    </div>
                </div>
            `;
        }
        if (showToastNotice) {
            showToast(`Verificado en BD: Notificación 7 está configurada a "${daysLabel}" (${String(savedHour).padStart(2, '0')}:00 hs).`);
        }
    } catch (err) {
        console.error("Error verifying settings/notifications in DB:", err);
        if (statusBox) {
            statusBox.innerHTML = `<span style="color:#dc3545;">⚠️ No se pudo verificar en la base de datos: ${err.message}</span>`;
        }
    }
}

function getEffectiveAdminNotificationScenario(key) {
    if (!adminNotificationSettingsCache) {
        adminNotificationSettingsCache = mergeWithDefaultScenarios({});
    }
    return adminNotificationSettingsCache[key] || cloneDefaultScenario(key);
}

async function loadTodayShiftParticipantIds() {
    const todayStr = formatDate(new Date());
    if (manualNotifTodayLoadedDate === todayStr && manualNotifTodayParticipantIds.size > 0) {
        return manualNotifTodayParticipantIds;
    }
    manualNotifTodayParticipantIds = new Set();
    try {
        const snap = await db.collection('shifts').where('date', '==', todayStr).get();
        snap.forEach(doc => {
            const data = doc.data() || {};
            (data.participants || []).forEach(uid => {
                if (uid && uid !== 'Disponible') {
                    manualNotifTodayParticipantIds.add(uid);
                }
            });
        });
        manualNotifTodayLoadedDate = todayStr;
    } catch (e) {
        console.warn("Could not load today's shifts for audience filter:", e);
    }
    return manualNotifTodayParticipantIds;
}

async function loadAdminNotificationCommandCenter() {
    if (!allPublishers || allPublishers.length === 0) {
        await loadPublishers();
    }
    await ensureAdminNotificationSettingsLoaded(true);
    await ensureWelcomeEmailSettingsLoaded(true);
    await ensureMonthlyAdminReportConfigLoaded(true);
    await loadAdminUsersForMonthlyReport(true);
    await loadTodayShiftParticipantIds();

    await setManualNotifAudience(manualNotifAudienceMode || 'active');
    updateManualNotifPreview();
    renderWelcomeEmailEditor();
    renderMonthlyAdminReportConfigUI('notif');
    updateMonthlyAdminReportBadge();
    renderAdminNotificationScenarios();
    await verifyNotificationSettingsInDatabase(false);
}

async function setManualNotifAudience(mode) {
    manualNotifAudienceMode = mode;

    // Update active state on filter buttons
    const btnsContainer = document.getElementById('manual-notif-audience-btns');
    if (btnsContainer) {
        btnsContainer.querySelectorAll('button[data-audience]').forEach(btn => {
            const isSelected = btn.getAttribute('data-audience') === mode;
            btn.style.background = isSelected ? '#5d7aa9' : '#fff';
            btn.style.color = isSelected ? '#fff' : '#444';
            btn.style.borderColor = isSelected ? '#5d7aa9' : '#d0d7de';
        });
    }

    if (mode === 'today_shifts') {
        await loadTodayShiftParticipantIds();
    }

    if (mode !== 'custom') {
        manualNotifSelectedPubIds.clear();
        allPublishers.forEach(pub => {
            const isInactive = isPublisherInactive(pub);
            const isTrainee = pub.status === 'Entrenamiento';
            if (mode === 'all') {
                manualNotifSelectedPubIds.add(pub.id);
            } else if (mode === 'active' && !isInactive && !isTrainee) {
                manualNotifSelectedPubIds.add(pub.id);
            } else if (mode === 'trainee' && isTrainee && !isInactive) {
                manualNotifSelectedPubIds.add(pub.id);
            } else if (mode === 'inactive' && isInactive) {
                manualNotifSelectedPubIds.add(pub.id);
            } else if (mode === 'today_shifts' && manualNotifTodayParticipantIds.has(pub.id)) {
                manualNotifSelectedPubIds.add(pub.id);
            }
        });
    } else {
        // Open individual selection drawer automatically when clicking "Selección Individual"
        const drawer = document.getElementById('manual-notif-recipient-drawer');
        const btnToggle = document.getElementById('btn-toggle-recipient-drawer');
        if (drawer && drawer.style.display === 'none') {
            drawer.style.display = 'block';
            if (btnToggle) btnToggle.innerText = 'Ocultar lista individual ▴';
        }
    }

    updateManualNotifSelectedCounter();
    renderManualNotifRecipientsList();
}

function toggleManualNotifRecipientDrawer() {
    const drawer = document.getElementById('manual-notif-recipient-drawer');
    const btnToggle = document.getElementById('btn-toggle-recipient-drawer');
    if (!drawer) return;
    const isHidden = drawer.style.display === 'none';
    drawer.style.display = isHidden ? 'block' : 'none';
    if (btnToggle) {
        btnToggle.innerText = isHidden ? 'Ocultar lista individual ▴' : 'Ver / Editar lista individual ▾';
    }
    if (isHidden) {
        renderManualNotifRecipientsList();
    }
}

function updateManualNotifSelectedCounter() {
    const el = document.getElementById('manual-notif-selected-count');
    if (el) {
        el.innerText = String(manualNotifSelectedPubIds.size);
    }
}

function renderManualNotifRecipientsList() {
    const container = document.getElementById('manual-notif-recipients-list');
    if (!container) return;
    const searchInput = document.getElementById('manual-notif-pub-search');
    const query = (searchInput ? searchInput.value : '').trim().toLowerCase();

    const sortedPubs = [...allPublishers].sort((a, b) =>
        `${a.firstName || ''} ${a.lastName || ''}`.localeCompare(`${b.firstName || ''} ${b.lastName || ''}`)
    );

    const filtered = sortedPubs.filter(pub => {
        if (!query) return true;
        const fullName = `${pub.firstName || ''} ${pub.lastName || ''}`.toLowerCase();
        return fullName.includes(query);
    });

    if (filtered.length === 0) {
        container.innerHTML = '<p style="color:#666; font-size:0.86em; margin:4px 0;">No se encontraron publicadores con ese nombre.</p>';
        return;
    }

    container.innerHTML = filtered.map(pub => {
        const checked = manualNotifSelectedPubIds.has(pub.id) ? 'checked' : '';
        const fullName = `${pub.firstName || ''} ${pub.lastName || ''}`.trim();
        const hasPush = (Array.isArray(pub.fcmTokens) && pub.fcmTokens.length > 0) || Boolean(pub.fcmToken);
        const hasEmail = Boolean(pub.notificationEmail);
        const isInactive = isPublisherInactive(pub);
        const statusDot = isInactive ? '⏸️' : (pub.status === 'Entrenamiento' ? '⚠️' : '✅');
        const channelMeta = `${hasPush ? '📱' : ''}${hasEmail ? '✉️' : ''}`;

        return `
            <label style="display:flex; align-items:center; justify-content:space-between; gap:6px; background:#fff; border:1px solid #e2e8f0; padding:7px 10px; border-radius:6px; cursor:pointer; font-size:0.84em; color:#333; margin:0;">
                <span style="display:flex; align-items:center; gap:7px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                    <input type="checkbox" ${checked} onchange="toggleSingleManualNotifRecipient('${pub.id}', this.checked)" style="width:15px; height:15px; accent-color:#5d7aa9; margin:0; flex-shrink:0;">
                    <span title="${fullName}">${statusDot} ${fullName}</span>
                </span>
                <span style="font-size:0.85em; color:#718096; flex-shrink:0;" title="Canales registrados: ${hasPush ? 'Push activo ' : ''}${hasEmail ? 'Email registrado' : ''}">${channelMeta}</span>
            </label>
        `;
    }).join('');
}

function toggleSingleManualNotifRecipient(pubId, isChecked) {
    if (isChecked) {
        manualNotifSelectedPubIds.add(pubId);
    } else {
        manualNotifSelectedPubIds.delete(pubId);
    }
    manualNotifAudienceMode = 'custom';
    const btnsContainer = document.getElementById('manual-notif-audience-btns');
    if (btnsContainer) {
        btnsContainer.querySelectorAll('button[data-audience]').forEach(btn => {
            const isSelected = btn.getAttribute('data-audience') === 'custom';
            btn.style.background = isSelected ? '#5d7aa9' : '#fff';
            btn.style.color = isSelected ? '#fff' : '#444';
            btn.style.borderColor = isSelected ? '#5d7aa9' : '#d0d7de';
        });
    }
    updateManualNotifSelectedCounter();
}

function selectAllVisibleManualNotifRecipients(shouldSelect) {
    const searchInput = document.getElementById('manual-notif-pub-search');
    const query = (searchInput ? searchInput.value : '').trim().toLowerCase();

    allPublishers.forEach(pub => {
        const fullName = `${pub.firstName || ''} ${pub.lastName || ''}`.toLowerCase();
        if (!query || fullName.includes(query)) {
            if (shouldSelect) manualNotifSelectedPubIds.add(pub.id);
            else manualNotifSelectedPubIds.delete(pub.id);
        }
    });

    updateManualNotifSelectedCounter();
    renderManualNotifRecipientsList();
}

function insertVariableIntoManualNotif(varToken) {
    const textarea = document.getElementById('manual-notif-body');
    if (!textarea) return;
    const start = textarea.selectionStart || 0;
    const end = textarea.selectionEnd || 0;
    const current = textarea.value || '';
    textarea.value = current.slice(0, start) + varToken + current.slice(end);
    textarea.focus();
    const newPos = start + varToken.length;
    textarea.setSelectionRange(newPos, newPos);
    updateManualNotifPreview();
}

function updateManualNotifPreview() {
    const titleInput = document.getElementById('manual-notif-title');
    const bodyInput = document.getElementById('manual-notif-body');
    const prevTitle = document.getElementById('manual-notif-preview-title');
    const prevBody = document.getElementById('manual-notif-preview-body');

    const rawTitle = (titleInput && titleInput.value.trim()) || 'Aviso Importante sobre Turnos 📢';
    const rawBody = (bodyInput && bodyInput.value.trim()) || 'Hola {nombre}, escribe aquí el aviso que deseas enviar...';

    if (prevTitle) prevTitle.innerText = formatNotificationTemplateString(rawTitle, { nombre: 'Juan' });
    if (prevBody) prevBody.innerText = formatNotificationTemplateString(rawBody, { nombre: 'Juan' });
}

async function sendManualAdminNotification() {
    const recipientIds = Array.from(manualNotifSelectedPubIds);
    if (recipientIds.length === 0) {
        showToast("Selecciona al menos un destinatario para enviar el aviso.", "error");
        return;
    }

    const useInApp = Boolean(document.getElementById('manual-chan-inapp')?.checked);
    const usePush = Boolean(document.getElementById('manual-chan-push')?.checked);
    const useEmail = Boolean(document.getElementById('manual-chan-email')?.checked);

    if (!useInApp && !usePush && !useEmail) {
        showToast("Marca al menos un canal de envío (Campanita, Push o Correo).", "error");
        return;
    }

    const rawTitle = (document.getElementById('manual-notif-title')?.value || '').trim();
    const rawBody = (document.getElementById('manual-notif-body')?.value || '').trim();

    if (!rawTitle || !rawBody) {
        showToast("Escribe un título y un mensaje para la notificación.", "error");
        return;
    }

    const channelLabels = [];
    if (useInApp) channelLabels.push('Campanita');
    if (usePush) channelLabels.push('Push');
    if (useEmail) channelLabels.push('Correo');

    const confirmed = await showConfirm(
        `¿Enviar este aviso a ${recipientIds.length} ${recipientIds.length === 1 ? 'publicador' : 'publicadores'} por ${channelLabels.join(' + ')}?`,
        "Enviar Ahora",
        "#28a745"
    );
    if (!confirmed) return;

    const btn = document.getElementById('btn-send-manual-notif');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<span class="material-symbols-outlined">hourglass_top</span> Enviando aviso...`;
    }

    let inAppDelivered = false;
    try {
        const nowIso = new Date().toISOString();

        // 1. If In-App channel is selected, save directly to Firestore in batches so it appears immediately
        if (useInApp) {
            let batch = db.batch();
            let ops = 0;
            const commits = [];

            recipientIds.forEach(pubId => {
                const pub = allPublishers.find(p => p.id === pubId);
                const firstName = (pub && pub.firstName) || 'hermano(a)';
                const title = formatNotificationTemplateString(rawTitle, { nombre: firstName });
                const body = formatNotificationTemplateString(rawBody, { nombre: firstName });
                const docRef = db.collection('notifications').doc();
                batch.set(docRef, {
                    publisherId: pubId,
                    title: title,
                    body: body,
                    type: 'admin_broadcast',
                    shiftId: null,
                    read: false,
                    createdAt: nowIso
                });
                ops++;
                if (ops >= 450) {
                    commits.push(batch.commit());
                    batch = db.batch();
                    ops = 0;
                }
            });

            if (ops > 0) {
                commits.push(batch.commit());
            }
            await Promise.all(commits);
            inAppDelivered = true;
        }

        // 2. If Push or Email is selected, call Cloud Function sendCustomNotification
        if (usePush || useEmail) {
            if (typeof firebase.functions === 'function') {
                const sendCustomNotification = firebase.functions().httpsCallable('sendCustomNotification');
                await sendCustomNotification({
                    recipientIds: recipientIds,
                    title: rawTitle,
                    body: rawBody,
                    channels: {
                        inApp: false, // Already created above if useInApp === true
                        push: usePush,
                        email: useEmail
                    },
                    inAppCreatedByClient: useInApp
                });
            }
        }

        showToast(`¡Notificación enviada con éxito a ${recipientIds.length} ${recipientIds.length === 1 ? 'publicador' : 'publicadores'}!`);
        document.getElementById('manual-notif-title').value = '';
        document.getElementById('manual-notif-body').value = '';
        updateManualNotifPreview();
    } catch (err) {
        console.error("Error sending manual notification:", err);
        if (inAppDelivered) {
            showToast("Aviso entregado en la Campanita. Para Push/Correo verifica que las funciones estén desplegadas.", "info");
        } else {
            showToast("Error al enviar notificación: " + (err.message || err), "error");
        }
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = `<span class="material-symbols-outlined" style="font-size: 19px;">send</span> Enviar Notificación Ahora`;
        }
    }
}

function renderAdminNotificationScenarios() {
    const container = document.getElementById('admin-notif-scenarios-container');
    if (!container) return;

    const currentSettings = adminNotificationSettingsCache || mergeWithDefaultScenarios({});

    container.innerHTML = NOTIFICATION_SCENARIO_ORDER.map(key => {
        const meta = DEFAULT_NOTIFICATION_SCENARIOS[key];
        const cfg = currentSettings[key] || cloneDefaultScenario(key);
        const isEnabled = cfg.enabled !== false;

        const statusBadge = isEnabled
            ? `<span style="background:#e6f4ea; color:#155724; border:1px solid #c3e6cb; padding:4px 10px; border-radius:6px; font-size:0.8em; font-weight:700;">Activo</span>`
            : `<span style="background:#f0f0f0; color:#666; border:1px solid #d0d7de; padding:4px 10px; border-radius:6px; font-size:0.8em; font-weight:700;">Pausado</span>`;

        // Two-factor Timing Controls for daily_reminder (#7) and report_reminder (#8)
        let timingControlHtml = '';
        if (key === 'daily_reminder') {
            const currentDaysBefore = typeof cfg.daysBefore === 'number' ? cfg.daysBefore : 1;
            const currentHour = typeof cfg.sendHour === 'number' ? cfg.sendHour : 8;

            const daysBeforeOptions = [
                { val: 0, label: 'El mismo día del turno (Hoy)' },
                { val: 1, label: '1 día antes — Mañana (Original)' },
                { val: 2, label: '2 días antes del turno' },
                { val: 3, label: '3 días antes del turno' },
                { val: 5, label: '5 días antes del turno' },
                { val: 7, label: '7 días antes (1 semana antes)' }
            ].map(opt => `<option value="${opt.val}" ${opt.val === currentDaysBefore ? 'selected' : ''}>${opt.label}</option>`).join('');

            let hourOptions = '';
            for (let h = 6; h <= 21; h++) {
                const label = `${String(h).padStart(2, '0')}:00 hs`;
                hourOptions += `<option value="${h}" ${h === currentHour ? 'selected' : ''}>${label}${h === 8 ? ' (Original)' : ''}</option>`;
            }
            timingControlHtml = `
                <div style="background:#f4f7fb; border:1px solid #dce4ee; border-radius:8px; padding:12px 14px; margin-bottom:12px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                        <div style="font-size:0.85em; color:#2c5282; font-weight:700; display:flex; align-items:center; gap:6px;">
                            <span class="material-symbols-outlined" style="font-size:18px; color:#5d7aa9;">calendar_clock</span>
                            Programación del Recordatorio (Día + Hora):
                        </div>
                        <button type="button" id="btn-run-daily-reminder-now" onclick="runDailyReminderNowFromAdmin()" style="background:#2c5282; color:#fff; border:none; padding:6px 12px; border-radius:6px; font-size:0.78em; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:5px;" title="Busca los turnos programados para la fecha objetivo (Hoy + Días antes) y envía el recordatorio ahora mismo">
                            <span class="material-symbols-outlined" style="font-size:15px;">bolt</span> Ejecutar Recordatorio Ahora (Turnos Reales)
                        </button>
                    </div>
                    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:10px; align-items:center;">
                        <div>
                            <label for="scen-days-before-${key}" style="font-size:0.78em; color:#4a5568; font-weight:600; display:block; margin-bottom:4px;">1. ¿Cuántos días antes del turno?</label>
                            <select id="scen-days-before-${key}" onchange="handleDailyReminderDaysChange()" style="width:100%; padding:8px 10px; border:1px solid #cbd5e0; border-radius:6px; font-size:0.88em; font-weight:600; background:#fff;">
                                ${daysBeforeOptions}
                            </select>
                        </div>
                        <div>
                            <label for="scen-hour-${key}" style="font-size:0.78em; color:#4a5568; font-weight:600; display:block; margin-bottom:4px;">2. ¿A qué hora enviarlo automáticamente?</label>
                            <select id="scen-hour-${key}" onchange="markAdminNotifDirty()" style="width:100%; padding:8px 10px; border:1px solid #cbd5e0; border-radius:6px; font-size:0.88em; font-weight:600; background:#fff; font-variant-numeric:tabular-nums;">
                                ${hourOptions}
                            </select>
                        </div>
                    </div>
                    <div style="margin-top:8px; font-size:0.78em; color:#4a5568;">
                        💡 Al cambiar los días antes, el <strong>Texto del Mensaje</strong> y la <strong>Vista Previa</strong> se actualizan automáticamente (<em>hoy</em>, <em>mañana</em> o <em>en X días (el {fecha})</em>). Recuerda presionar <strong>Guardar Configuración</strong>.
                    </div>
                </div>
            `;
        } else if (key === 'report_reminder') {
            const currentMode = cfg.timingMode === 'next_days' ? 'next_days' : 'same_day';
            const currentDelay = typeof cfg.delayMinutes === 'number' ? cfg.delayMinutes : 30;
            const currentDaysAfter = typeof cfg.daysAfter === 'number' ? cfg.daysAfter : 1;
            const currentHour = typeof cfg.sendHour === 'number' ? cfg.sendHour : 9;

            const delayOptions = [
                { val: 15, label: '15 minutos después' },
                { val: 30, label: '30 minutos después (Original)' },
                { val: 45, label: '45 minutos después' },
                { val: 60, label: '1 hora después (60 min)' },
                { val: 90, label: '1 hora y media después (90 min)' },
                { val: 120, label: '2 horas después (120 min)' },
                { val: 180, label: '3 horas después (180 min)' }
            ].map(opt => `<option value="${opt.val}" ${opt.val === currentDelay ? 'selected' : ''}>${opt.label}</option>`).join('');

            const daysAfterOptions = [
                { val: 1, label: 'Al día siguiente (1 día después)' },
                { val: 2, label: '2 días después del turno' },
                { val: 3, label: '3 días después del turno' }
            ].map(opt => `<option value="${opt.val}" ${opt.val === currentDaysAfter ? 'selected' : ''}>${opt.label}</option>`).join('');

            let hourOptions = '';
            for (let h = 6; h <= 21; h++) {
                const label = `${String(h).padStart(2, '0')}:00 hs`;
                hourOptions += `<option value="${h}" ${h === currentHour ? 'selected' : ''}>${label}${h === 9 ? ' (Recomendado)' : ''}</option>`;
            }

            timingControlHtml = `
                <div style="background:#f4f7fb; border:1px solid #dce4ee; border-radius:8px; padding:12px 14px; margin-bottom:12px;">
                    <div style="font-size:0.85em; color:#2c5282; font-weight:700; margin-bottom:8px; display:flex; align-items:center; gap:6px;">
                        <span class="material-symbols-outlined" style="font-size:18px; color:#5d7aa9;">timer</span>
                        Programación del Recordatorio Post-Turno:
                    </div>
                    <div style="margin-bottom:10px;">
                        <label for="scen-timing-mode-${key}" style="font-size:0.78em; color:#4a5568; font-weight:600; display:block; margin-bottom:4px;">Modalidad de envío:</label>
                        <select id="scen-timing-mode-${key}" onchange="handleReportReminderModeChange()" style="width:100%; padding:8px 10px; border:1px solid #cbd5e0; border-radius:6px; font-size:0.88em; font-weight:600; background:#fff;">
                            <option value="same_day" ${currentMode === 'same_day' ? 'selected' : ''}>El mismo día, minutos/horas después de terminar el turno (Original)</option>
                            <option value="next_days" ${currentMode === 'next_days' ? 'selected' : ''}>En días posteriores a una hora fija (ej: al día siguiente a las 09:00 hs)</option>
                        </select>
                    </div>

                    <div id="scen-rep-sameday-box" style="display:${currentMode === 'same_day' ? 'block' : 'none'};">
                        <label for="scen-delay-${key}" style="font-size:0.78em; color:#4a5568; font-weight:600; display:block; margin-bottom:4px;">Tiempo de espera tras finalizar el turno:</label>
                        <select id="scen-delay-${key}" onchange="markAdminNotifDirty()" style="width:100%; padding:8px 10px; border:1px solid #cbd5e0; border-radius:6px; font-size:0.88em; font-weight:600; background:#fff; font-variant-numeric:tabular-nums;">
                            ${delayOptions}
                        </select>
                    </div>

                    <div id="scen-rep-nextdays-box" style="display:${currentMode === 'next_days' ? 'grid' : 'none'}; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap:10px;">
                        <div>
                            <label for="scen-days-after-${key}" style="font-size:0.78em; color:#4a5568; font-weight:600; display:block; margin-bottom:4px;">1. ¿Cuántos días después del turno?</label>
                            <select id="scen-days-after-${key}" onchange="markAdminNotifDirty()" style="width:100%; padding:8px 10px; border:1px solid #cbd5e0; border-radius:6px; font-size:0.88em; font-weight:600; background:#fff;">
                                ${daysAfterOptions}
                            </select>
                        </div>
                        <div>
                            <label for="scen-rep-hour-${key}" style="font-size:0.78em; color:#4a5568; font-weight:600; display:block; margin-bottom:4px;">2. ¿A qué hora enviarlo?</label>
                            <select id="scen-rep-hour-${key}" onchange="markAdminNotifDirty()" style="width:100%; padding:8px 10px; border:1px solid #cbd5e0; border-radius:6px; font-size:0.88em; font-weight:600; background:#fff; font-variant-numeric:tabular-nums;">
                                ${hourOptions}
                            </select>
                        </div>
                    </div>
                </div>
            `;
        }

        const varButtonsHtml = (meta.variables || []).map(v => `
            <button type="button" onclick="insertVariableIntoScenario('${key}', '${v}')" style="background:#eef4ff; color:#2c5282; border:1px solid #cdddf7; padding:3px 8px; border-radius:5px; font-size:0.76em; font-weight:600; cursor:pointer;">
                + ${v}
            </button>
        `).join('');

        const effectiveBodyForDisplay = key === 'daily_reminder'
            ? adaptDailyReminderBodyTemplate(cfg.body, typeof cfg.daysBefore === 'number' ? cfg.daysBefore : 1)
            : cfg.body;

        const formatOpts = key === 'daily_reminder'
            ? { adaptManana: true, daysBefore: typeof cfg.daysBefore === 'number' ? cfg.daysBefore : 1 }
            : {};
        const previewTitle = formatNotificationTemplateString(cfg.title, {}, formatOpts);
        const previewBody = formatNotificationTemplateString(effectiveBodyForDisplay, {}, formatOpts);

        return `
            <div id="scen-card-${key}" style="background:${isEnabled ? '#fff' : '#fafafa'}; border:1px solid ${isEnabled ? '#dce4ee' : '#e2e8f0'}; border-radius:10px; padding:18px; transition:opacity 0.2s;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; border-bottom:1px solid #f0f0f0; padding-bottom:12px; margin-bottom:14px;">
                    <div style="flex:1; min-width:240px;">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <span class="material-symbols-outlined" style="color:#5d7aa9; font-size:22px;">${meta.icon}</span>
                            <h4 style="margin:0; color:#2c5282; font-size:1.05em;">${meta.name}</h4>
                            ${statusBadge}
                        </div>
                        <p style="margin:5px 0 0 0; color:#555; font-size:0.86em;">
                            <strong>Cuándo se recibe:</strong> ${meta.whenLabel}
                        </p>
                    </div>
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                        <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-weight:600; font-size:0.86em; color:#333; background:#f8fafd; border:1px solid #cbd5e0; padding:6px 11px; border-radius:6px; margin:0;">
                            <input type="checkbox" id="scen-enabled-${key}" ${isEnabled ? 'checked' : ''} onchange="handleScenarioEnabledToggle('${key}', this.checked)" style="width:16px; height:16px; accent-color:#28a745; margin:0;">
                            <span>Habilitado</span>
                        </label>
                        <button type="button" onclick="sendTestScenarioToAdmin('${key}')" style="background:#eef4ff; color:#2c5282; border:1px solid #cdddf7; padding:6px 10px; border-radius:6px; font-size:0.8em; font-weight:600; cursor:pointer;" title="Envía una notificación de prueba de este escenario a tu propio usuario ahora mismo">
                            🧪 Probar conmigo
                        </button>
                        <button type="button" onclick="resetSingleNotificationScenario('${key}')" style="background:#fff; color:#666; border:1px solid #ccc; padding:6px 10px; border-radius:6px; font-size:0.8em; font-weight:600; cursor:pointer;" title="Restaurar este escenario a su texto y horario original">
                            Restaurar original
                        </button>
                    </div>
                </div>

                ${timingControlHtml}

                <!-- Channels per scenario -->
                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
                    <span style="font-size:0.84em; font-weight:600; color:#444;">Canales activos:</span>
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:0.84em; color:#333; background:#f8fafd; border:1px solid #e2e8f0; padding:5px 10px; border-radius:6px; cursor:pointer; margin:0;">
                        <input type="checkbox" id="scen-chan-inapp-${key}" ${cfg.channels.inApp !== false ? 'checked' : ''} onchange="markAdminNotifDirty()" style="accent-color:#5d7aa9; margin:0;">
                        <span>🔔 Campanita</span>
                    </label>
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:0.84em; color:#333; background:#f8fafd; border:1px solid #e2e8f0; padding:5px 10px; border-radius:6px; cursor:pointer; margin:0;">
                        <input type="checkbox" id="scen-chan-push-${key}" ${cfg.channels.push !== false ? 'checked' : ''} onchange="markAdminNotifDirty()" style="accent-color:#28a745; margin:0;">
                        <span>📱 Push Celular</span>
                    </label>
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:0.84em; color:#333; background:#f8fafd; border:1px solid #e2e8f0; padding:5px 10px; border-radius:6px; cursor:pointer; margin:0;">
                        <input type="checkbox" id="scen-chan-email-${key}" ${cfg.channels.email !== false ? 'checked' : ''} onchange="markAdminNotifDirty()" style="accent-color:#d97706; margin:0;">
                        <span>✉️ Correo</span>
                    </label>
                </div>

                <!-- Editable Title, Body & Live Preview -->
                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap:14px; align-items:start;">
                    <div>
                        <div class="form-group" style="margin-bottom:10px;">
                            <label for="scen-title-${key}" style="font-size:0.83em; margin-bottom:4px;">Título de la Notificación</label>
                            <input type="text" id="scen-title-${key}" value="${cfg.title.replace(/"/g, '&quot;')}" onfocus="lastFocusedScenarioField['${key}']='title'" oninput="updateScenarioLivePreview('${key}'); markAdminNotifDirty();" style="padding:9px 11px; font-size:0.92em;">
                        </div>
                        <div class="form-group" style="margin-bottom:6px;">
                            <label for="scen-body-${key}" style="font-size:0.83em; margin-bottom:4px;">Texto del Mensaje</label>
                            <textarea id="scen-body-${key}" rows="2" onfocus="lastFocusedScenarioField['${key}']='body'" oninput="updateScenarioLivePreview('${key}'); markAdminNotifDirty();" style="width:100%; padding:9px 11px; border:1px solid #ddd; border-radius:6px; box-sizing:border-box; font-size:0.92em; font-family:inherit; resize:vertical;">${effectiveBodyForDisplay.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</textarea>
                        </div>
                        <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                            <span style="font-size:0.75em; color:#666;">Variables disponibles:</span>
                            ${varButtonsHtml}
                        </div>
                    </div>

                    <div style="background:#f8fafd; border:1px solid #e2e8f0; border-radius:8px; padding:12px;">
                        <div style="font-size:0.74em; font-weight:700; color:#5d7aa9; text-transform:uppercase; letter-spacing:0.4px; margin-bottom:6px;">
                            Vista Previa con Datos de Ejemplo
                        </div>
                        <div id="scen-preview-title-${key}" style="font-weight:700; color:#2d3748; font-size:0.9em;">${previewTitle}</div>
                        <div id="scen-preview-body-${key}" style="color:#4a5568; font-size:0.84em; margin-top:4px; line-height:1.4;">${previewBody}</div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function handleDailyReminderDaysChange() {
    const daysBeforeEl = document.getElementById('scen-days-before-daily_reminder');
    const bodyEl = document.getElementById('scen-body-daily_reminder');
    if (!daysBeforeEl) return;

    const parsedDays = parseInt(daysBeforeEl.value, 10);
    const days = !isNaN(parsedDays) ? parsedDays : 1;

    if (bodyEl && bodyEl.value) {
        bodyEl.value = adaptDailyReminderBodyTemplate(bodyEl.value, days);
    }
    updateScenarioLivePreview('daily_reminder');
    markAdminNotifDirty();
}

function handleReportReminderModeChange() {
    const modeSelect = document.getElementById('scen-timing-mode-report_reminder');
    const sameDayBox = document.getElementById('scen-rep-sameday-box');
    const nextDaysBox = document.getElementById('scen-rep-nextdays-box');
    if (!modeSelect) return;
    const isNextDays = modeSelect.value === 'next_days';
    if (sameDayBox) sameDayBox.style.display = isNextDays ? 'none' : 'block';
    if (nextDaysBox) nextDaysBox.style.display = isNextDays ? 'grid' : 'none';
    markAdminNotifDirty();
}

function collectCurrentScenarioFormState() {
    const collected = {};
    NOTIFICATION_SCENARIO_ORDER.forEach(key => {
        const def = cloneDefaultScenario(key);
        const enabledEl = document.getElementById(`scen-enabled-${key}`);
        const inAppEl = document.getElementById(`scen-chan-inapp-${key}`);
        const pushEl = document.getElementById(`scen-chan-push-${key}`);
        const emailEl = document.getElementById(`scen-chan-email-${key}`);
        const titleEl = document.getElementById(`scen-title-${key}`);
        const bodyEl = document.getElementById(`scen-body-${key}`);

        collected[key] = {
            enabled: enabledEl ? Boolean(enabledEl.checked) : def.enabled,
            channels: {
                inApp: inAppEl ? Boolean(inAppEl.checked) : def.channels.inApp,
                push: pushEl ? Boolean(pushEl.checked) : def.channels.push,
                email: emailEl ? Boolean(emailEl.checked) : def.channels.email
            },
            title: (titleEl && titleEl.value.trim()) ? titleEl.value.trim() : def.title,
            body: (bodyEl && bodyEl.value.trim()) ? bodyEl.value.trim() : def.body
        };

        if (key === 'daily_reminder') {
            const daysBeforeEl = document.getElementById(`scen-days-before-${key}`);
            const parsedDays = daysBeforeEl ? parseInt(daysBeforeEl.value, 10) : def.daysBefore;
            collected[key].daysBefore = !isNaN(parsedDays) ? parsedDays : def.daysBefore;
            collected[key].body = adaptDailyReminderBodyTemplate(collected[key].body, collected[key].daysBefore);
            if (bodyEl && bodyEl.value !== collected[key].body) {
                bodyEl.value = collected[key].body;
            }

            const hourEl = document.getElementById(`scen-hour-${key}`);
            const parsedHour = hourEl ? parseInt(hourEl.value, 10) : def.sendHour;
            collected[key].sendHour = !isNaN(parsedHour) ? parsedHour : def.sendHour;
        }
        if (key === 'report_reminder') {
            const modeEl = document.getElementById(`scen-timing-mode-${key}`);
            collected[key].timingMode = modeEl && modeEl.value === 'next_days' ? 'next_days' : 'same_day';

            const delayEl = document.getElementById(`scen-delay-${key}`);
            const parsedDelay = delayEl ? parseInt(delayEl.value, 10) : def.delayMinutes;
            collected[key].delayMinutes = !isNaN(parsedDelay) ? parsedDelay : def.delayMinutes;

            const daysAfterEl = document.getElementById(`scen-days-after-${key}`);
            const parsedAfter = daysAfterEl ? parseInt(daysAfterEl.value, 10) : def.daysAfter;
            collected[key].daysAfter = !isNaN(parsedAfter) ? parsedAfter : def.daysAfter;

            const repHourEl = document.getElementById(`scen-rep-hour-${key}`);
            const parsedRepHour = repHourEl ? parseInt(repHourEl.value, 10) : def.sendHour;
            collected[key].sendHour = !isNaN(parsedRepHour) ? parsedRepHour : def.sendHour;
        }
    });
    return collected;
}

function handleScenarioEnabledToggle(key, isChecked) {
    adminNotificationSettingsCache = collectCurrentScenarioFormState();
    if (adminNotificationSettingsCache[key]) {
        adminNotificationSettingsCache[key].enabled = isChecked;
    }
    renderAdminNotificationScenarios();
    markAdminNotifDirty();
}

function updateScenarioLivePreview(key) {
    const titleEl = document.getElementById(`scen-title-${key}`);
    const bodyEl = document.getElementById(`scen-body-${key}`);
    const prevTitleEl = document.getElementById(`scen-preview-title-${key}`);
    const prevBodyEl = document.getElementById(`scen-preview-body-${key}`);
    const def = DEFAULT_NOTIFICATION_SCENARIOS[key];

    const rawTitle = (titleEl && titleEl.value) || (def ? def.title : '');
    const rawBody = (bodyEl && bodyEl.value) || (def ? def.body : '');

    let formatOpts = {};
    if (key === 'daily_reminder') {
        const daysBeforeEl = document.getElementById(`scen-days-before-${key}`);
        const parsedDays = daysBeforeEl ? parseInt(daysBeforeEl.value, 10) : 1;
        formatOpts = {
            adaptManana: true,
            daysBefore: !isNaN(parsedDays) ? parsedDays : 1
        };
    }

    if (prevTitleEl) prevTitleEl.innerText = formatNotificationTemplateString(rawTitle, {}, formatOpts);
    if (prevBodyEl) prevBodyEl.innerText = formatNotificationTemplateString(rawBody, {}, formatOpts);
}

// Sends a real test notification of a scenario to the currently logged-in Admin publisher
async function sendTestScenarioToAdmin(key) {
    const currentState = collectCurrentScenarioFormState();
    const cfg = currentState[key];
    if (!cfg) return;

    // Find target publisher for the logged-in admin (or let them know who receives it)
    let targetPub = null;
    if (typeof currentUserPublisherId !== 'undefined' && currentUserPublisherId) {
        targetPub = allPublishers.find(p => p.id === currentUserPublisherId);
    }
    if (!targetPub && auth.currentUser && auth.currentUser.email) {
        const emailLower = auth.currentUser.email.toLowerCase();
        targetPub = allPublishers.find(p => (p.notificationEmail || '').toLowerCase() === emailLower);
    }
    if (!targetPub && allPublishers.length > 0) {
        targetPub = allPublishers[0];
    }

    if (!targetPub) {
        showToast("No se encontró un perfil de publicador para enviar la prueba.", "error");
        return;
    }

    const daysBefore = key === 'daily_reminder' ? (typeof cfg.daysBefore === 'number' ? cfg.daysBefore : 1) : 1;
    const sampleDate = new Date();
    sampleDate.setDate(sampleDate.getDate() + daysBefore);
    const sampleDateStr = formatSpanishDate(formatDate(sampleDate));

    const formatOpts = key === 'daily_reminder' ? { adaptManana: true, daysBefore } : {};
    const vars = {
        nombre: targetPub.firstName || 'Juan',
        cuando: getCuandoPhraseForDaysBefore(daysBefore, sampleDateStr),
        fecha: sampleDateStr,
        ubicacion: 'Costanera',
        horario: '08:00 - 10:00',
        companero: 'Pedro Gómez',
        periodo: '1 al 30 de Noviembre',
        cantidad: '3',
        turnos_texto: 'turnos asignados'
    };

    const renderedTitle = formatNotificationTemplateString(cfg.title, vars, formatOpts);
    const renderedBody = formatNotificationTemplateString(cfg.body, vars, formatOpts);

    const confirmed = await showConfirm(
        `¿Enviar una prueba de "${DEFAULT_NOTIFICATION_SCENARIOS[key]?.name || key}" a ${targetPub.firstName} ${targetPub.lastName}?\n\nMensaje: "${renderedBody}"`,
        "Enviar Prueba Ahora",
        "#5d7aa9"
    );
    if (!confirmed) return;

    try {
        if (cfg.channels.inApp !== false) {
            await db.collection('notifications').add({
                publisherId: targetPub.id,
                title: renderedTitle,
                body: renderedBody,
                type: key,
                shiftId: null,
                read: false,
                createdAt: new Date().toISOString()
            });
        }

        if ((cfg.channels.push !== false || cfg.channels.email !== false) && typeof firebase.functions === 'function') {
            try {
                const sendCustomNotification = firebase.functions().httpsCallable('sendCustomNotification');
                await sendCustomNotification({
                    recipientIds: [targetPub.id],
                    title: renderedTitle,
                    body: renderedBody,
                    channels: {
                        inApp: false,
                        push: cfg.channels.push !== false,
                        email: cfg.channels.email !== false
                    },
                    inAppCreatedByClient: cfg.channels.inApp !== false
                });
            } catch (fnErr) {
                console.warn("Cloud function push/email test warning:", fnErr);
            }
        }

        showToast(`¡Prueba enviada a ${targetPub.firstName}! Revisa la Campanita 🔔 en la barra superior.`);
    } catch (err) {
        console.error("Error sending test scenario:", err);
        showToast("Error al enviar prueba: " + err.message, "error");
    }
}

// Immediately evaluates and sends Notification 7 for real shifts scheduled on (Today + daysBefore)
async function runDailyReminderNowFromAdmin() {
    const currentState = collectCurrentScenarioFormState();
    const cfg = currentState.daily_reminder;
    if (!cfg) return;

    const daysBefore = typeof cfg.daysBefore === 'number' ? cfg.daysBefore : 1;
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + daysBefore);
    const targetDateStr = formatDate(targetDate);
    const formattedTargetDate = formatSpanishDate(targetDateStr);
    const cuandoPhrase = getCuandoPhraseForDaysBefore(daysBefore, formattedTargetDate);

    const btn = document.getElementById('btn-run-daily-reminder-now');
    if (btn) {
        btn.disabled = true;
        btn.innerText = 'Buscando turnos...';
    }

    try {
        const snap = await db.collection('shifts').where('date', '==', targetDateStr).get();
        if (snap.empty) {
            showToast(`No hay turnos programados en el calendario para el ${formattedTargetDate} (${daysBefore === 0 ? 'hoy' : (daysBefore === 1 ? 'mañana' : `en ${daysBefore} días`)}).`, "info");
            return;
        }

        const shiftEntries = [];
        snap.forEach(doc => {
            const d = doc.data() || {};
            const realPubs = (d.participants || []).filter(uid => uid && uid !== 'Disponible');
            if (realPubs.length > 0) {
                shiftEntries.push({ id: doc.id, ...d, realPubs });
            }
        });

        if (shiftEntries.length === 0) {
            showToast(`Hay ${snap.size} turno(s) el ${formattedTargetDate}, pero ninguno tiene publicadores asignados aún.`, "info");
            return;
        }

        const totalRecipients = shiftEntries.reduce((acc, s) => acc + s.realPubs.length, 0);
        const confirmed = await showConfirm(
            `Se encontraron ${shiftEntries.length} turno(s) para el ${formattedTargetDate} (${cuandoPhrase}) con ${totalRecipients} asignaciones.\n\n¿Enviar el recordatorio ahora mismo a estos publicadores?`,
            "Enviar Recordatorios Ahora",
            "#28a745"
        );
        if (!confirmed) return;

        // Save current settings first so DB is in sync
        await saveAdminNotificationSettings();

        const formatOpts = { adaptManana: true, daysBefore };
        const nowIso = new Date().toISOString();
        let sentCount = 0;
        let skippedCount = 0;

        for (const shift of shiftEntries) {
            const sentMap = (shift.dailyRemindersSent && typeof shift.dailyRemindersSent === 'object') ? shift.dailyRemindersSent : {};
            for (const pubId of shift.realPubs) {
                const sentKey = `${pubId}_${daysBefore}d`;
                const dedupeId = `daily_reminder_${shift.id}_${pubId}_${daysBefore}d`;

                if (sentMap[sentKey]) {
                    skippedCount++;
                    continue;
                }

                const existingNotif = await db.collection('notifications').doc(dedupeId).get();
                if (existingNotif.exists) {
                    skippedCount++;
                    continue;
                }

                const pub = allPublishers.find(p => p.id === pubId);
                const firstName = (pub && pub.firstName) || 'hermano(a)';
                const vars = {
                    nombre: firstName,
                    cuando: cuandoPhrase,
                    ubicacion: shift.location || 'Local',
                    horario: shift.time || '',
                    fecha: formattedTargetDate
                };
                const title = formatNotificationTemplateString(cfg.title, vars, formatOpts);
                const body = formatNotificationTemplateString(cfg.body, vars, formatOpts);

                if (cfg.channels.inApp !== false) {
                    await db.collection('notifications').doc(dedupeId).set({
                        publisherId: pubId,
                        title: title,
                        body: body,
                        type: 'daily_reminder',
                        shiftId: shift.id,
                        read: false,
                        createdAt: nowIso
                    });
                }

                if ((cfg.channels.push !== false || cfg.channels.email !== false) && typeof firebase.functions === 'function') {
                    try {
                        const sendCustomNotification = firebase.functions().httpsCallable('sendCustomNotification');
                        await sendCustomNotification({
                            recipientIds: [pubId],
                            title: title,
                            body: body,
                            channels: {
                                inApp: false,
                                push: cfg.channels.push !== false,
                                email: cfg.channels.email !== false
                            },
                            inAppCreatedByClient: true,
                            respectEmailOptOut: true
                        });
                    } catch (fnErr) {
                        console.warn("Cloud function push/email reminder warning:", fnErr);
                    }
                }
                await db.collection('shifts').doc(shift.id).update({ [`dailyRemindersSent.${sentKey}`]: true }).catch(() => {});
                sentCount++;
            }
        }

        if (sentCount === 0 && skippedCount > 0) {
            showToast(`Todos los recordatorios (${skippedCount}) para el ${formattedTargetDate} ya habían sido enviados previamente.`, "info");
        } else if (skippedCount > 0) {
            showToast(`¡Recordatorios enviados (${sentCount} nuevos, ${skippedCount} ya entregados previamente) para el ${formattedTargetDate}!`);
        } else {
            showToast(`¡Recordatorios enviados con éxito (${sentCount} avisos para el ${formattedTargetDate})!`);
        }
    } catch (err) {
        console.error("Error running daily reminder manually:", err);
        showToast("Error al ejecutar recordatorios: " + err.message, "error");
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:15px;">bolt</span> Ejecutar Recordatorio Ahora (Turnos Reales)`;
        }
    }
}

function insertVariableIntoScenario(key, varToken) {
    const targetField = lastFocusedScenarioField[key] === 'title' ? 'title' : 'body';
    const inputEl = document.getElementById(`scen-${targetField}-${key}`);
    if (!inputEl) return;

    const start = inputEl.selectionStart !== undefined ? inputEl.selectionStart : inputEl.value.length;
    const end = inputEl.selectionEnd !== undefined ? inputEl.selectionEnd : inputEl.value.length;
    const val = inputEl.value || '';
    inputEl.value = val.slice(0, start) + varToken + val.slice(end);
    inputEl.focus();
    const nextPos = start + varToken.length;
    if (typeof inputEl.setSelectionRange === 'function') {
        inputEl.setSelectionRange(nextPos, nextPos);
    }
    updateScenarioLivePreview(key);
    markAdminNotifDirty();
}

function markAdminNotifDirty() {
    const statusEl = document.getElementById('admin-notif-save-status');
    if (statusEl) {
        statusEl.style.color = '#d97706';
        statusEl.style.fontWeight = '600';
        statusEl.innerText = '⚠️ Tienes cambios pendientes por guardar. Presiona "Guardar Configuración".';
    }
}

function resetSingleNotificationScenario(key) {
    adminNotificationSettingsCache = collectCurrentScenarioFormState();
    adminNotificationSettingsCache[key] = cloneDefaultScenario(key);
    renderAdminNotificationScenarios();
    markAdminNotifDirty();
    showToast("Escenario restaurado a sus valores originales. Recuerda presionar Guardar.", "info");
}

async function resetAllNotificationScenariosToDefault() {
    const confirmed = await showConfirm(
        "¿Restaurar los 8 escenarios a sus textos, horarios y canales originales?",
        "Restaurar Originales",
        "#5d7aa9"
    );
    if (!confirmed) return;

    adminNotificationSettingsCache = mergeWithDefaultScenarios({});
    renderAdminNotificationScenarios();
    await saveAdminNotificationSettings();
}

async function saveAdminNotificationSettings() {
    const scenariosPayload = collectCurrentScenarioFormState();
    adminNotificationSettingsCache = scenariosPayload;

    const btnTop = document.getElementById('btn-save-notif-settings-top');
    const btnBottom = document.getElementById('btn-save-notif-settings-bottom');
    if (btnTop) btnTop.disabled = true;
    if (btnBottom) btnBottom.disabled = true;

    try {
        await db.collection('settings').doc('notifications').set({
            scenarios: scenariosPayload,
            updatedAt: new Date().toISOString()
        }, { merge: true });

        // Also update client cache if app.js is loaded in the same window
        if (typeof window.refreshClientNotificationSettings === 'function') {
            window.refreshClientNotificationSettings(scenariosPayload);
        }

        const statusEl = document.getElementById('admin-notif-save-status');
        if (statusEl) {
            statusEl.style.color = '#28a745';
            statusEl.style.fontWeight = '600';
            statusEl.innerText = '✓ Configuración guardada en la base de datos.';
        }
        await verifyNotificationSettingsInDatabase(false);
        showToast("¡Configuración de notificaciones guardada con éxito!");
    } catch (err) {
        console.error("Error saving notification settings:", err);
        showToast("Error al guardar configuración: " + err.message, "error");
    } finally {
        if (btnTop) btnTop.disabled = false;
        if (btnBottom) btnBottom.disabled = false;
    }
}

// ==========================================
// BIENVENIDA A NUEVOS USUARIOS (EMAIL + WHATSAPP)
// ==========================================
const WELCOME_APP_URL = 'https://ppam-enc.org/';
const WELCOME_TUTORIALS_URL = 'https://ppam-enc.org/empezar.html';
const WELCOME_LOGO_URL = 'https://ppam-enc.org/icon.png';

const DEFAULT_WELCOME_EMAIL = {
    enabled: true,
    subject: '¡Bienvenido(a) a PPAM Encarnación! 🌟 Tus datos de acceso',
    bodyHtml: [
        '<p>¡Hola <strong>{nombre}</strong>!</p>',
        '<p>¡Te damos una cálida bienvenida al <strong>Programa de Predicación Pública en Áreas Metropolitanas (PPAM) de Encarnación</strong>! Nos alegra muchísimo contar con tu participación en este privilegio de servicio.</p>',
        '<p>Ya hemos creado tu cuenta en la aplicación de turnos. Aquí tienes tus datos para ingresar:</p>',
        '<ul>',
        '<li><strong>Aplicación:</strong> {app_url}</li>',
        '<li><strong>Usuario:</strong> {usuario}</li>',
        '<li><strong>Contraseña temporal:</strong> {contrasena}</li>',
        '</ul>',
        '<p><strong style="color: #5d7aa9;">Primeros pasos recomendados:</strong></p>',
        '<ol>',
        '<li>Ingresa a la aplicación con tu usuario y contraseña.</li>',
        '<li>Ve a la pestaña <strong>«Mi Horario»</strong> y marca los días, horarios y puntos donde tienes disponibilidad.</li>',
        '<li>En la pestaña <strong>«Perfil»</strong>, puedes subir tu foto, cambiar tu contraseña si lo deseas y activar las notificaciones para recibir recordatorios de tus turnos.</li>',
        '<li>Si tienes dudas, preparamos videos cortos paso a paso aquí: {tutoriales_url}</li>',
        '</ol>',
        '<p>Si necesitas ayuda con tu cuenta o tus horarios, no dudes en escribirnos.</p>',
        '<p>¡Que Jehová bendiga tu servicio!<br><strong>Equipo de Coordinación — PPAM Encarnación</strong></p>'
    ].join('')
};

let welcomeEmailConfigCache = null;
let welcomeEmailConfigLoaded = false;
let welcomeEmailDbMeta = { existsInDb: false, updatedAt: null };
let welcomeEmailQuill = null;
let welcomeEmailQuillRange = null;
let welcomeEmailPreviewMode = 'email';
let welcomeEmailLastFocus = 'body';
let welcomeQuillSuppressDirty = false;
let welcomeSendCheckboxManuallyTouched = false;

function plainTextToWelcomeHtmlClient(plainBody) {
    if (!plainBody || typeof plainBody !== 'string') return '';
    return plainBody
        .split(/\r?\n\r?\n+/)
        .map(para => `<p>${escapeAdminAttr(para).replace(/\r?\n/g, '<br>')}</p>`)
        .join('');
}

function updatePubWelcomeSendUi() {
    const container = document.getElementById('pub-welcome-send-container');
    const checkbox = document.getElementById('pub-send-welcome');
    const hint = document.getElementById('pub-welcome-send-hint');
    if (!container || !checkbox || container.style.display === 'none') return;

    const usernameEl = document.getElementById('pub-username');
    const passwordEl = document.getElementById('pub-password');
    const emailEl = document.getElementById('pub-email');

    const usernameVal = usernameEl ? usernameEl.value.trim() : '';
    const passwordVal = passwordEl ? passwordEl.value : '';
    const emailVal = emailEl ? emailEl.value.trim() : '';
    const hasNewCredentials = Boolean(usernameEl && !usernameEl.disabled && usernameVal.length > 0 && passwordVal.length >= 6);

    if (!welcomeSendCheckboxManuallyTouched) {
        checkbox.checked = hasNewCredentials;
    }

    if (hint) {
        if (emailVal) {
            hint.innerHTML = `Al guardar se enviará automáticamente un correo de bienvenida a <strong>${escapeAdminAttr(emailVal)}</strong>.`;
        } else {
            hint.innerText = 'Sin correo registrado: al guardar se abrirá la opción para enviarlo por WhatsApp.';
        }
    }
}

function getWelcomeTemplateVarsClient(vars = {}) {
    const firstName = (vars.firstName || vars.nombre || '').toString().trim() || 'hermano(a)';
    const lastName = (vars.lastName || vars.apellido || '').toString().trim();
    const fullName = `${firstName} ${lastName}`.trim() || firstName;
    const username = (vars.username || vars.usuario || '').toString().trim() || '(pendiente de asignar)';
    const password = (vars.password || vars.contrasena || '').toString().trim() || '(pendiente de asignar)';
    return {
        nombre: firstName,
        apellido: lastName,
        nombre_completo: fullName,
        usuario: username,
        contrasena: password,
        app_url: WELCOME_APP_URL,
        tutoriales_url: WELCOME_TUTORIALS_URL
    };
}

function renderWelcomePlainTemplateClient(templateStr, vars = {}) {
    if (!templateStr || typeof templateStr !== 'string') return '';
    const v = getWelcomeTemplateVarsClient(vars);
    return templateStr
        .replace(/\{nombre_completo\}/gi, v.nombre_completo)
        .replace(/\{nombre\}/gi, v.nombre)
        .replace(/\{apellido\}/gi, v.apellido)
        .replace(/\{usuario\}/gi, v.usuario)
        .replace(/\{contrasena\}/gi, v.contrasena)
        .replace(/\{app_url\}/gi, v.app_url)
        .replace(/\{tutoriales_url\}/gi, v.tutoriales_url);
}

const WELCOME_ALLOWED_TAGS_CLIENT = new Set([
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
    'span', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3',
    'div', 'blockquote', 'hr'
]);

const WELCOME_ALLOWED_STYLE_PROPS_CLIENT = new Set([
    'color', 'background-color', 'font-size', 'font-weight',
    'font-style', 'text-decoration', 'text-align'
]);

function filterWelcomeStyleDeclarationsClient(styleRaw) {
    if (!styleRaw || typeof styleRaw !== 'string') return [];
    const safeDecls = [];
    styleRaw.split(';').forEach(part => {
        const colonIdx = part.indexOf(':');
        if (colonIdx <= 0) return;
        const prop = part.slice(0, colonIdx).trim().toLowerCase();
        const val = part.slice(colonIdx + 1).trim();
        if (!WELCOME_ALLOWED_STYLE_PROPS_CLIENT.has(prop) || !val) return;
        if (/(?:url\s*\(|expression\s*\(|javascript:|vbscript:|data:|[<>])/i.test(val)) return;
        safeDecls.push(`${prop}: ${val}`);
    });
    return safeDecls;
}

function sanitizeAndInlineWelcomeHtmlClient(rawHtml) {
    if (!rawHtml || typeof rawHtml !== 'string') return '';
    const cleaned = rawHtml
        .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
        .replace(/<(script|style|iframe|object|embed)\b[^>]*\/?>/gi, '');

    return cleaned.replace(/<\/?([a-zA-Z0-9]+)(\s[^>]*)?\/?>/g, (fullMatch, rawTag, rawAttrs = '') => {
        const tag = rawTag.toLowerCase();
        if (!WELCOME_ALLOWED_TAGS_CLIENT.has(tag)) return '';
        if (fullMatch.startsWith('</')) return `</${tag}>`;
        if (tag === 'br' || tag === 'hr') return `<${tag}>`;

        const styles = [];
        if (tag === 'p') styles.push('margin: 0 0 12px 0');
        else if (tag === 'ul' || tag === 'ol') styles.push('padding-left: 22px', 'margin: 0 0 12px 0');
        else if (tag === 'li') styles.push('margin-bottom: 5px');
        else if (tag === 'a') styles.push('color: #5d7aa9', 'font-weight: 600', 'text-decoration: underline');

        const classMatch = rawAttrs.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        const classVal = classMatch ? (classMatch[1] || classMatch[2] || classMatch[3] || '') : '';
        classVal.split(/\s+/).forEach(cls => {
            if (cls === 'ql-size-small') styles.push('font-size: 13px');
            else if (cls === 'ql-size-large') styles.push('font-size: 20px');
            else if (cls === 'ql-size-huge') styles.push('font-size: 26px');
            else if (cls === 'ql-align-center') styles.push('text-align: center');
            else if (cls === 'ql-align-right') styles.push('text-align: right');
            else if (cls === 'ql-align-justify') styles.push('text-align: justify');
        });

        const styleMatch = rawAttrs.match(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
        if (styleMatch) {
            const existingStyle = styleMatch[1] || styleMatch[2] || '';
            styles.push(...filterWelcomeStyleDeclarationsClient(existingStyle));
        }

        let extraAttrs = '';
        if (tag === 'a') {
            const hrefMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
            const rawHref = hrefMatch ? (hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || '').trim() : '';
            const isSafeHref = /^(?:https?:\/\/|mailto:)/i.test(rawHref) ||
                /^\{(?:app_url|tutoriales_url)\}$/i.test(rawHref);
            const safeHref = isSafeHref ? escapeAdminAttr(rawHref) : WELCOME_APP_URL;
            extraAttrs += ` href="${safeHref}" target="_blank" rel="noopener noreferrer"`;
        }

        const styleAttr = styles.length > 0 ? ` style="${escapeAdminAttr(styles.join('; '))}"` : '';
        return `<${tag}${extraAttrs}${styleAttr}>`;
    });
}

function renderWelcomeHtmlBodyClient(rawBodyHtml, vars = {}) {
    const v = getWelcomeTemplateVarsClient(vars);
    let html = sanitizeAndInlineWelcomeHtmlClient(rawBodyHtml);

    html = html.replace(/href="([^"]*)"/gi, (m, hrefVal) => {
        const updated = hrefVal
            .replace(/\{app_url\}/gi, v.app_url)
            .replace(/\{tutoriales_url\}/gi, v.tutoriales_url);
        return `href="${updated}"`;
    });

    const appLink = `<a href="${v.app_url}" target="_blank" rel="noopener noreferrer" style="color: #5d7aa9; font-weight: 600; text-decoration: underline;">${v.app_url}</a>`;
    const tutLink = `<a href="${v.tutoriales_url}" target="_blank" rel="noopener noreferrer" style="color: #5d7aa9; font-weight: 600; text-decoration: underline;">${v.tutoriales_url}</a>`;

    return html
        .replace(/\{app_url\}/gi, appLink)
        .replace(/\{tutoriales_url\}/gi, tutLink)
        .replace(/\{nombre_completo\}/gi, escapeAdminAttr(v.nombre_completo))
        .replace(/\{nombre\}/gi, escapeAdminAttr(v.nombre))
        .replace(/\{apellido\}/gi, escapeAdminAttr(v.apellido))
        .replace(/\{usuario\}/gi, escapeAdminAttr(v.usuario))
        .replace(/\{contrasena\}/gi, escapeAdminAttr(v.contrasena));
}

function decodeWelcomeEntitiesClient(str) {
    return String(str || '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'");
}

function htmlToWhatsAppText(rawHtml, vars = null) {
    if (!rawHtml || typeof rawHtml !== 'string') return '';
    let text = rawHtml
        .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
        .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _t, inner) => {
            const trimmed = inner.trim();
            if (!trimmed) return inner;
            const leading = inner.match(/^\s*/)[0];
            const trailing = inner.match(/\s*$/)[0];
            return `${leading}*${trimmed}*${trailing}`;
        })
        .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _t, inner) => {
            const trimmed = inner.trim();
            if (!trimmed) return inner;
            const leading = inner.match(/^\s*/)[0];
            const trailing = inner.match(/\s*$/)[0];
            return `${leading}_${trimmed}_${trailing}`;
        })
        .replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => {
            let idx = 1;
            return '\n' + inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, item) => `${idx++}. ${item.trim()}\n`) + '\n';
        })
        .replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) => {
            return '\n' + inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, item) => `• ${item.trim()}\n`) + '\n';
        })
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(?:p|div|h1|h2|h3|blockquote|li)>/gi, '\n')
        .replace(/<(?:p|div|h1|h2|h3|blockquote)\b[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, '');

    text = decodeWelcomeEntitiesClient(text)
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

    if (vars) {
        text = renderWelcomePlainTemplateClient(text, vars);
    }
    return text;
}

function formatAdminWhatsAppPhone(rawPhone) {
    let cleanPhone = String(rawPhone || '').replace(/\D/g, '');
    if (cleanPhone.startsWith('09')) cleanPhone = '595' + cleanPhone.substring(1);
    else if (cleanPhone.startsWith('9') && cleanPhone.length === 9) cleanPhone = '595' + cleanPhone;
    return cleanPhone;
}

function initWelcomeEmailQuill() {
    if (welcomeEmailQuill) return welcomeEmailQuill;
    const editorEl = document.getElementById('welcome-email-editor');
    if (!editorEl || typeof Quill !== 'function') return null;

    welcomeEmailQuill = new Quill('#welcome-email-editor', {
        theme: 'snow',
        modules: {
            toolbar: [
                [{ 'size': ['small', false, 'large', 'huge'] }],
                ['bold', 'italic', 'underline'],
                [{ 'color': [] }],
                [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                [{ 'align': [] }],
                ['link', 'clean']
            ]
        },
        placeholder: 'Escribe aquí el mensaje de bienvenida para nuevos usuarios...'
    });

    welcomeEmailQuill.on('text-change', () => {
        if (welcomeQuillSuppressDirty) return;
        updateWelcomeEmailPreview();
        markWelcomeEmailDirty();
    });

    welcomeEmailQuill.on('selection-change', (range) => {
        if (range) {
            welcomeEmailLastFocus = 'body';
            welcomeEmailQuillRange = range;
        }
    });

    return welcomeEmailQuill;
}

function getCurrentWelcomeEditorState() {
    const enabledEl = document.getElementById('welcome-email-enabled');
    const subjectEl = document.getElementById('welcome-email-subject');
    const enabled = enabledEl ? Boolean(enabledEl.checked) : true;
    const subject = (subjectEl && subjectEl.value.trim()) ? subjectEl.value.trim() : DEFAULT_WELCOME_EMAIL.subject;
    let bodyHtml = DEFAULT_WELCOME_EMAIL.bodyHtml;
    if (welcomeEmailQuill) {
        const html = welcomeEmailQuill.root.innerHTML || '';
        const text = (welcomeEmailQuill.getText() || '').trim();
        if (text.length > 0 && html !== '<p><br></p>') {
            bodyHtml = html;
        }
    } else if (welcomeEmailConfigCache && welcomeEmailConfigCache.bodyHtml) {
        bodyHtml = welcomeEmailConfigCache.bodyHtml;
    }
    return { enabled, subject, bodyHtml };
}

function updateWelcomeEmailDbStatusBanner() {
    const statusBox = document.getElementById('welcome-email-db-status');
    if (!statusBox) return;
    if (welcomeEmailDbMeta.existsInDb) {
        const updatedDateStr = welcomeEmailDbMeta.updatedAt
            ? new Date(welcomeEmailDbMeta.updatedAt).toLocaleString('es-PY')
            : 'Fecha desconocida';
        statusBox.innerHTML = `<strong style="color:#155724;">✅ Plantilla personalizada guardada</strong> en Firestore (<code>settings/welcome_email</code>) • Última edición: <strong>${escapeAdminAttr(updatedDateStr)}</strong>`;
    } else {
        statusBox.innerHTML = `<strong style="color:#2c5282;">ℹ️ Plantilla original activa:</strong> Puedes editar el texto, tamaño, colores o negrita y presionar <strong>Guardar Plantilla</strong>.`;
    }
}

async function ensureWelcomeEmailSettingsLoaded(forceReload = false) {
    if (welcomeEmailConfigLoaded && welcomeEmailConfigCache && !forceReload) {
        return welcomeEmailConfigCache;
    }
    const fallback = { ...DEFAULT_WELCOME_EMAIL };
    try {
        const snap = await db.collection('settings').doc('welcome_email').get();
        if (snap.exists) {
            const data = snap.data() || {};
            const subject = (typeof data.subject === 'string' && data.subject.trim()) ? data.subject.trim() : fallback.subject;
            let bodyHtml = fallback.bodyHtml;
            if (typeof data.bodyHtml === 'string' && data.bodyHtml.trim()) {
                bodyHtml = data.bodyHtml;
            } else if (typeof data.body === 'string' && data.body.trim()) {
                bodyHtml = plainTextToWelcomeHtmlClient(data.body);
            }
            welcomeEmailConfigCache = {
                enabled: typeof data.enabled === 'boolean' ? data.enabled : fallback.enabled,
                subject,
                bodyHtml
            };
            welcomeEmailDbMeta = { existsInDb: true, updatedAt: data.updatedAt || null };
        } else {
            welcomeEmailConfigCache = fallback;
            welcomeEmailDbMeta = { existsInDb: false, updatedAt: null };
        }
        welcomeEmailConfigLoaded = true;
    } catch (err) {
        console.warn('Could not read settings/welcome_email:', err);
        welcomeEmailConfigCache = fallback;
        welcomeEmailDbMeta = { existsInDb: false, updatedAt: null };
        welcomeEmailConfigLoaded = true;
    }
    updateWelcomeEmailDbStatusBanner();
    return welcomeEmailConfigCache;
}

function renderWelcomeEmailEditor() {
    const cfg = welcomeEmailConfigCache || { ...DEFAULT_WELCOME_EMAIL };
    const enabledEl = document.getElementById('welcome-email-enabled');
    const subjectEl = document.getElementById('welcome-email-subject');
    if (enabledEl) enabledEl.checked = cfg.enabled !== false;
    if (subjectEl) subjectEl.value = cfg.subject || DEFAULT_WELCOME_EMAIL.subject;

    const quill = initWelcomeEmailQuill();
    if (quill) {
        welcomeQuillSuppressDirty = true;
        quill.setText('');
        quill.clipboard.dangerouslyPasteHTML(cfg.bodyHtml || DEFAULT_WELCOME_EMAIL.bodyHtml);
        welcomeQuillSuppressDirty = false;
    }

    updateWelcomeEmailDbStatusBanner();
    updateWelcomeEmailPreview();
}

function updateWelcomeEmailPreview() {
    const state = getCurrentWelcomeEditorState();
    const sampleVars = {
        firstName: 'Juan',
        lastName: 'Pérez',
        username: 'juanperez',
        password: 'ppam2026'
    };

    const renderedSubject = renderWelcomePlainTemplateClient(state.subject, sampleVars);
    const renderedBodyHtml = renderWelcomeHtmlBodyClient(state.bodyHtml, sampleVars);

    const emailBox = document.getElementById('welcome-preview-email-box');
    if (emailBox) {
        emailBox.innerHTML = `
            <div style="font-size:0.82em; color:#4a5568; margin-bottom:8px; background:#fff; border:1px solid #e2e8f0; border-radius:6px; padding:7px 10px;">
                <strong>Asunto:</strong> ${escapeAdminAttr(renderedSubject)}
            </div>
            <div style="font-family: Arial, sans-serif; padding: 16px; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff;">
                <div style="display:flex; align-items:center; gap:10px; border-bottom: 2px solid #eee; padding-bottom: 10px; margin-bottom: 14px;">
                    <img src="icon.png" alt="PPAM Encarnación" width="40" height="40" style="border-radius:8px; display:block; flex-shrink:0;">
                    <div>
                        <div style="color:#5d7aa9; font-weight:700; font-size:1.08em; line-height:1.2;">PPAM Encarnación</div>
                        <div style="color:#6b7a90; font-size:0.76em;">Programa de Predicación Pública</div>
                    </div>
                </div>
                <div style="font-size:0.88em; color:#333; line-height:1.55;">
                    ${renderedBodyHtml}
                </div>
                <div style="text-align:center; margin-top:16px; display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">
                    <span style="background:#5d7aa9; color:#fff; padding:8px 16px; border-radius:5px; font-weight:700; font-size:0.8em;">Ir a la Aplicación</span>
                    <span style="background:#f0f4f8; color:#5d7aa9; border:1px solid #cdddf7; padding:7px 14px; border-radius:5px; font-weight:700; font-size:0.8em;">Ver Video Tutoriales</span>
                </div>
                <div style="font-size:0.72em; color:#999; margin-top:18px; text-align:center;">
                    Este es un mensaje automático del sistema PPAM Encarnación. Por favor no responda a este correo.
                </div>
            </div>
        `;
    }

    const waBox = document.getElementById('welcome-preview-wa-box');
    if (waBox) {
        waBox.innerText = htmlToWhatsAppText(state.bodyHtml, sampleVars);
    }
}

function setWelcomePreviewMode(mode) {
    welcomeEmailPreviewMode = mode === 'whatsapp' ? 'whatsapp' : 'email';
    const emailBox = document.getElementById('welcome-preview-email-box');
    const waBox = document.getElementById('welcome-preview-wa-box');
    const btnEmail = document.getElementById('btn-welcome-prev-email');
    const btnWa = document.getElementById('btn-welcome-prev-wa');

    if (emailBox) emailBox.style.display = welcomeEmailPreviewMode === 'email' ? 'block' : 'none';
    if (waBox) waBox.style.display = welcomeEmailPreviewMode === 'whatsapp' ? 'block' : 'none';

    if (btnEmail) {
        const active = welcomeEmailPreviewMode === 'email';
        btnEmail.style.background = active ? '#5d7aa9' : '#fff';
        btnEmail.style.color = active ? '#fff' : '#4a5568';
        btnEmail.style.borderColor = active ? '#5d7aa9' : '#cbd5e0';
    }
    if (btnWa) {
        const active = welcomeEmailPreviewMode === 'whatsapp';
        btnWa.style.background = active ? '#25D366' : '#fff';
        btnWa.style.color = active ? '#fff' : '#4a5568';
        btnWa.style.borderColor = active ? '#25D366' : '#cbd5e0';
    }
}

function insertWelcomeEmailVariable(token) {
    if (welcomeEmailLastFocus === 'subject') {
        const subjectEl = document.getElementById('welcome-email-subject');
        if (subjectEl) {
            const start = subjectEl.selectionStart !== undefined ? subjectEl.selectionStart : subjectEl.value.length;
            const end = subjectEl.selectionEnd !== undefined ? subjectEl.selectionEnd : subjectEl.value.length;
            subjectEl.value = subjectEl.value.slice(0, start) + token + subjectEl.value.slice(end);
            subjectEl.focus();
            if (typeof subjectEl.setSelectionRange === 'function') {
                const pos = start + token.length;
                subjectEl.setSelectionRange(pos, pos);
            }
            updateWelcomeEmailPreview();
            markWelcomeEmailDirty();
            return;
        }
    }

    const quill = initWelcomeEmailQuill();
    if (!quill) return;
    const range = quill.getSelection(true) || welcomeEmailQuillRange;
    const index = (range && typeof range.index === 'number') ? range.index : Math.max(0, quill.getLength() - 1);
    quill.insertText(index, token, 'user');
    quill.setSelection(index + token.length, 0, 'user');
    updateWelcomeEmailPreview();
    markWelcomeEmailDirty();
}

function handleWelcomeEmailEnabledToggle() {
    markWelcomeEmailDirty();
}

function markWelcomeEmailDirty() {
    const statusEl = document.getElementById('welcome-email-save-status');
    if (statusEl) {
        statusEl.style.color = '#d97706';
        statusEl.style.fontWeight = '600';
        statusEl.innerText = '⚠️ Cambios pendientes en la plantilla de bienvenida. Presiona "Guardar Plantilla".';
    }
}

async function saveWelcomeEmailSettings() {
    const state = getCurrentWelcomeEditorState();
    const btn = document.getElementById('btn-save-welcome-email');
    if (btn) btn.disabled = true;

    const nowIso = new Date().toISOString();
    try {
        await db.collection('settings').doc('welcome_email').set({
            enabled: state.enabled,
            subject: state.subject,
            bodyHtml: state.bodyHtml,
            updatedAt: nowIso
        }, { merge: true });

        welcomeEmailConfigCache = { ...state };
        welcomeEmailConfigLoaded = true;
        welcomeEmailDbMeta = { existsInDb: true, updatedAt: nowIso };
        updateWelcomeEmailDbStatusBanner();

        const statusEl = document.getElementById('welcome-email-save-status');
        if (statusEl) {
            statusEl.style.color = '#28a745';
            statusEl.style.fontWeight = '600';
            statusEl.innerText = '✓ Plantilla de bienvenida guardada en Firestore.';
        }
        showToast('¡Plantilla de bienvenida guardada con éxito!');
    } catch (err) {
        console.error('Error saving welcome_email settings:', err);
        showToast('Error al guardar plantilla de bienvenida: ' + err.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function resetWelcomeEmailTemplate() {
    const confirmed = await showConfirm(
        '¿Restaurar el asunto y contenido del mensaje de bienvenida a sus valores originales?',
        'Restaurar Plantilla',
        '#5d7aa9'
    );
    if (!confirmed) return;

    welcomeEmailConfigCache = { ...DEFAULT_WELCOME_EMAIL };
    renderWelcomeEmailEditor();
    markWelcomeEmailDirty();
    showToast('Plantilla restaurada al texto original. Presiona "Guardar Plantilla" para confirmar.', 'info');
}

async function sendTestWelcomeEmailToAdmin() {
    let targetEmail = '';
    let targetFirst = 'Administrador';
    let targetLast = '';

    if (typeof currentUserPublisherId !== 'undefined' && currentUserPublisherId) {
        const pub = allPublishers.find(p => p.id === currentUserPublisherId);
        if (pub) {
            targetFirst = pub.firstName || targetFirst;
            targetLast = pub.lastName || '';
            if (pub.notificationEmail) targetEmail = pub.notificationEmail.trim();
        }
    }
    if (!targetEmail && auth.currentUser && auth.currentUser.email && !auth.currentUser.email.endsWith('@ppam.app')) {
        targetEmail = auth.currentUser.email.trim();
    }
    if (!targetEmail) {
        showToast('Tu usuario administrador no tiene un correo electrónico personal configurado en su perfil de publicador.', 'error');
        return;
    }

    const state = getCurrentWelcomeEditorState();
    const confirmed = await showConfirm(
        `¿Enviar un correo de bienvenida de prueba a ${targetEmail} usando el diseño actual del editor?`,
        'Enviar Prueba',
        '#5d7aa9'
    );
    if (!confirmed) return;

    if (typeof firebase.functions !== 'function') {
        showToast('Cloud Functions no está disponible en este entorno.', 'error');
        return;
    }

    try {
        const sendWelcomeEmailFn = firebase.functions().httpsCallable('sendWelcomeEmail');
        const res = await sendWelcomeEmailFn({
            isTest: true,
            recipientEmail: targetEmail,
            firstName: targetFirst,
            lastName: targetLast,
            username: 'ejemplo.usuario',
            password: 'ppam-prueba',
            customSubject: state.subject,
            customBodyHtml: state.bodyHtml
        });
        if (res && res.data && res.data.sent) {
            showToast(`¡Correo de prueba enviado a ${targetEmail}! Revisa tu bandeja de entrada.`);
        } else {
            const reason = res && res.data && res.data.reason ? res.data.reason : 'error';
            showToast(`No se pudo enviar el correo (${reason}). Verifica las credenciales de Gmail en Cloud Functions.`, 'error');
        }
    } catch (err) {
        console.error('Error sending test welcome email:', err);
        showToast('Error al enviar prueba (verifica que sendWelcomeEmail esté desplegada): ' + err.message, 'error');
    }
}

function openWelcomeWhatsAppModal({ firstName, lastName, phone, username, password, reason, bodyHtml }) {
    const modal = document.getElementById('welcome-whatsapp-modal');
    const reasonEl = document.getElementById('welcome-wa-reason');
    const phoneEl = document.getElementById('welcome-wa-phone');
    const msgEl = document.getElementById('welcome-wa-message');
    if (!modal || !msgEl) return;

    const fullName = `${firstName || ''} ${lastName || ''}`.trim() || 'el nuevo publicador';
    if (reasonEl) {
        if (reason === 'email_failed') {
            reasonEl.style.background = '#fff8e6';
            reasonEl.style.borderColor = '#fbd38d';
            reasonEl.style.color = '#975a16';
            reasonEl.innerHTML = `⚠️ No se pudo enviar el correo a <strong>${escapeAdminAttr(fullName)}</strong>. Puedes enviarle el mensaje de bienvenida directamente por WhatsApp.`;
        } else {
            reasonEl.style.background = '#f0fdf4';
            reasonEl.style.borderColor = '#bbf7d0';
            reasonEl.style.color = '#166534';
            reasonEl.innerHTML = `💬 <strong>${escapeAdminAttr(fullName)}</strong> no tiene correo registrado. Envía sus datos de bienvenida por WhatsApp:`;
        }
    }

    if (phoneEl) phoneEl.value = phone || '';
    const templateHtml = bodyHtml || (welcomeEmailConfigCache && welcomeEmailConfigCache.bodyHtml) || DEFAULT_WELCOME_EMAIL.bodyHtml;
    msgEl.value = htmlToWhatsAppText(templateHtml, {
        firstName,
        lastName,
        username,
        password
    });

    modal.style.display = 'flex';
}

function closeWelcomeWhatsAppModal() {
    const modal = document.getElementById('welcome-whatsapp-modal');
    if (modal) modal.style.display = 'none';
}

function sendWelcomeViaWhatsApp() {
    const phoneEl = document.getElementById('welcome-wa-phone');
    const msgEl = document.getElementById('welcome-wa-message');
    const message = msgEl ? msgEl.value.trim() : '';
    if (!message) {
        showToast('El mensaje está vacío.', 'error');
        return;
    }

    const cleanPhone = formatAdminWhatsAppPhone(phoneEl ? phoneEl.value : '');
    const encodedMsg = encodeURIComponent(message);
    const waUrl = cleanPhone
        ? `https://wa.me/${cleanPhone}?text=${encodedMsg}`
        : `https://wa.me/?text=${encodedMsg}`;

    window.open(waUrl, '_blank', 'noopener,noreferrer');
}

async function copyWelcomeWhatsAppMessage() {
    const msgEl = document.getElementById('welcome-wa-message');
    const message = msgEl ? msgEl.value : '';
    if (!message) return;

    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(message);
        } else {
            msgEl.select();
            document.execCommand('copy');
        }
        showToast('Mensaje de bienvenida copiado al portapapeles.');
    } catch (err) {
        msgEl.select();
        showToast('No se pudo copiar automáticamente. Usa Ctrl+C.', 'info');
    }
}

window.loadAdminNotificationCommandCenter = loadAdminNotificationCommandCenter;
window.ensureWelcomeEmailSettingsLoaded = ensureWelcomeEmailSettingsLoaded;
window.renderWelcomeEmailEditor = renderWelcomeEmailEditor;
window.updateWelcomeEmailPreview = updateWelcomeEmailPreview;
window.setWelcomePreviewMode = setWelcomePreviewMode;
window.insertWelcomeEmailVariable = insertWelcomeEmailVariable;
window.handleWelcomeEmailEnabledToggle = handleWelcomeEmailEnabledToggle;
window.markWelcomeEmailDirty = markWelcomeEmailDirty;
window.saveWelcomeEmailSettings = saveWelcomeEmailSettings;
window.resetWelcomeEmailTemplate = resetWelcomeEmailTemplate;
window.sendTestWelcomeEmailToAdmin = sendTestWelcomeEmailToAdmin;
window.openWelcomeWhatsAppModal = openWelcomeWhatsAppModal;
window.closeWelcomeWhatsAppModal = closeWelcomeWhatsAppModal;
window.sendWelcomeViaWhatsApp = sendWelcomeViaWhatsApp;
window.copyWelcomeWhatsAppMessage = copyWelcomeWhatsAppMessage;
window.updatePubWelcomeSendUi = updatePubWelcomeSendUi;
window.verifyNotificationSettingsInDatabase = verifyNotificationSettingsInDatabase;
window.setManualNotifAudience = setManualNotifAudience;
window.toggleManualNotifRecipientDrawer = toggleManualNotifRecipientDrawer;
window.toggleSingleManualNotifRecipient = toggleSingleManualNotifRecipient;
window.selectAllVisibleManualNotifRecipients = selectAllVisibleManualNotifRecipients;
window.renderManualNotifRecipientsList = renderManualNotifRecipientsList;
window.insertVariableIntoManualNotif = insertVariableIntoManualNotif;
window.updateManualNotifPreview = updateManualNotifPreview;
window.sendManualAdminNotification = sendManualAdminNotification;
window.handleScenarioEnabledToggle = handleScenarioEnabledToggle;
window.handleDailyReminderDaysChange = handleDailyReminderDaysChange;
window.handleReportReminderModeChange = handleReportReminderModeChange;
window.sendTestScenarioToAdmin = sendTestScenarioToAdmin;
window.runDailyReminderNowFromAdmin = runDailyReminderNowFromAdmin;
window.updateScenarioLivePreview = updateScenarioLivePreview;
window.insertVariableIntoScenario = insertVariableIntoScenario;
window.markAdminNotifDirty = markAdminNotifDirty;
window.resetSingleNotificationScenario = resetSingleNotificationScenario;
window.resetAllNotificationScenariosToDefault = resetAllNotificationScenariosToDefault;
window.saveAdminNotificationSettings = saveAdminNotificationSettings;
window.switchReportsSubView = switchReportsSubView;
window.handleAdminReportsMonthChange = handleAdminReportsMonthChange;
window.handleHighlightsMonthChange = handleHighlightsMonthChange;
window.jumpToStarCommentsForMonth = jumpToStarCommentsForMonth;
window.toggleStarShiftReport = toggleStarShiftReport;
window.removeNewsletterExperience = removeNewsletterExperience;
window.addCustomNewsletterExperience = addCustomNewsletterExperience;
window.toggleFeaturedNewsletterExperience = toggleFeaturedNewsletterExperience;
window.toggleEditNewsletterExperience = toggleEditNewsletterExperience;
window.saveEditedNewsletterExperience = saveEditedNewsletterExperience;
window.resetEditedNewsletterExperience = resetEditedNewsletterExperience;
window.resetNewsletterCustomFields = resetNewsletterCustomFields;
window.moveStarredExperience = moveStarredExperience;
window.saveMonthlyHighlightsDraft = saveMonthlyHighlightsDraft;
window.handleHighlightsAnonToggleChange = handleHighlightsAnonToggleChange;
window.updateLiveNewsletterPreview = updateLiveNewsletterPreview;
window.publishMonthlyHighlights = publishMonthlyHighlights;
window.unpublishMonthlyHighlights = unpublishMonthlyHighlights;
window.downloadMonthlyHighlightsPng = downloadMonthlyHighlightsPng;
window.printMonthlyHighlightsPdf = printMonthlyHighlightsPdf;
window.printAdminReportPdf = printAdminReportPdf;

// ==========================================
// MONTHLY ADMIN OPERATIONAL REPORT EMAIL CONFIG
// ==========================================
const DEFAULT_MONTHLY_ADMIN_REPORT_CONFIG = {
    enabled: false,
    dayOfMonth: 1,
    sendHour: 8,
    recipientPubIds: [],
    customEmails: [],
    lastSentMonth: null,
    lastSentAt: null,
    lastSentRecipients: [],
    updatedAt: null
};

let monthlyAdminReportConfigCache = null;
let monthlyAdminReportConfigLoaded = false;
let monthlyAdminReportDbExists = false;
let monthlyAdminReportAdminsCache = [];
let monthlyAdminReportAdminsLoaded = false;

function isValidMonthlyReportEmail(email) {
    return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function normalizeMonthlyAdminReportConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const parsedDay = parseInt(src.dayOfMonth, 10);
    const dayOfMonth = !isNaN(parsedDay) ? Math.min(28, Math.max(1, parsedDay)) : DEFAULT_MONTHLY_ADMIN_REPORT_CONFIG.dayOfMonth;
    const parsedHour = parseInt(src.sendHour, 10);
    const sendHour = !isNaN(parsedHour) ? Math.min(23, Math.max(0, parsedHour)) : DEFAULT_MONTHLY_ADMIN_REPORT_CONFIG.sendHour;

    const recipientPubIds = Array.isArray(src.recipientPubIds)
        ? Array.from(new Set(src.recipientPubIds.filter(id => typeof id === 'string' && id.trim()).map(id => id.trim())))
        : [];
    const customEmails = Array.isArray(src.customEmails)
        ? Array.from(new Set(src.customEmails.filter(em => isValidMonthlyReportEmail(em)).map(em => em.trim())))
        : [];

    return {
        enabled: src.enabled === true,
        dayOfMonth,
        sendHour,
        recipientPubIds,
        customEmails,
        lastSentMonth: typeof src.lastSentMonth === 'string' ? src.lastSentMonth : null,
        lastSentAt: typeof src.lastSentAt === 'string' ? src.lastSentAt : null,
        lastSentRecipients: Array.isArray(src.lastSentRecipients) ? src.lastSentRecipients : [],
        updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : null
    };
}

async function ensureMonthlyAdminReportConfigLoaded(forceReload = false) {
    if (monthlyAdminReportConfigLoaded && monthlyAdminReportConfigCache && !forceReload) {
        return monthlyAdminReportConfigCache;
    }
    try {
        const snap = await db.collection('settings').doc('monthly_admin_report').get();
        if (snap.exists) {
            monthlyAdminReportDbExists = true;
            monthlyAdminReportConfigCache = normalizeMonthlyAdminReportConfig(snap.data());
        } else {
            monthlyAdminReportDbExists = false;
            monthlyAdminReportConfigCache = normalizeMonthlyAdminReportConfig(DEFAULT_MONTHLY_ADMIN_REPORT_CONFIG);
        }
        monthlyAdminReportConfigLoaded = true;
    } catch (err) {
        console.warn('Could not read settings/monthly_admin_report:', err);
        if (!monthlyAdminReportConfigCache) {
            monthlyAdminReportConfigCache = normalizeMonthlyAdminReportConfig(DEFAULT_MONTHLY_ADMIN_REPORT_CONFIG);
        }
    }
    return monthlyAdminReportConfigCache;
}

async function loadAdminUsersForMonthlyReport(forceReload = false) {
    if (monthlyAdminReportAdminsLoaded && !forceReload) {
        return monthlyAdminReportAdminsCache;
    }
    if (!allPublishers || allPublishers.length === 0) {
        await loadPublishers();
    }
    try {
        const snap = await db.collection('users').where('role', '==', 'admin').get();
        const byPubId = new Map();
        snap.forEach(doc => {
            const u = doc.data() || {};
            const pubId = typeof u.publisherId === 'string' ? u.publisherId.trim() : '';
            if (!pubId || byPubId.has(pubId)) return;
            const pub = allPublishers.find(p => p.id === pubId);
            const name = pub
                ? `${pub.firstName || ''} ${pub.lastName || ''}`.trim() || (u.username || 'Administrador')
                : (u.username || 'Administrador');
            const email = pub && typeof pub.notificationEmail === 'string' ? pub.notificationEmail.trim() : '';
            byPubId.set(pubId, {
                uid: doc.id,
                publisherId: pubId,
                name,
                email: isValidMonthlyReportEmail(email) ? email : ''
            });
        });
        monthlyAdminReportAdminsCache = Array.from(byPubId.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
        monthlyAdminReportAdminsLoaded = true;
    } catch (err) {
        console.warn('Could not load admin users for monthly report:', err);
        monthlyAdminReportAdminsCache = [];
    }
    return monthlyAdminReportAdminsCache;
}

function updateMonthlyAdminReportBadge() {
    const badge = document.getElementById('hl-admin-monthly-email-badge');
    if (!badge) return;
    const cfg = monthlyAdminReportConfigCache || DEFAULT_MONTHLY_ADMIN_REPORT_CONFIG;
    if (cfg.enabled) {
        badge.textContent = `Activo · Día ${cfg.dayOfMonth}`;
        badge.style.background = '#dcfce7';
        badge.style.color = '#166534';
    } else {
        badge.textContent = 'Desactivado';
        badge.style.background = '#e2e8f0';
        badge.style.color = '#475569';
    }
}

function getPreviousMonthKeyFromCurrentAsuncion() {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Asuncion',
        year: 'numeric',
        month: '2-digit'
    });
    const parts = fmt.formatToParts(now);
    const y = parts.find(p => p.type === 'year')?.value || String(now.getFullYear());
    const m = parts.find(p => p.type === 'month')?.value || String(now.getMonth() + 1).padStart(2, '0');
    return getPreviousMonthKey(`${y}-${m}`);
}

function parseMonthlyReportCustomEmails(rawStr) {
    const tokens = String(rawStr || '')
        .split(/[\n,;]+/)
        .map(s => s.trim())
        .filter(Boolean);
    const valid = [];
    const invalid = [];
    const seen = new Set();
    tokens.forEach(tok => {
        if (!isValidMonthlyReportEmail(tok)) {
            invalid.push(tok);
        } else {
            const lower = tok.toLowerCase();
            if (!seen.has(lower)) {
                seen.add(lower);
                valid.push(tok);
            }
        }
    });
    return { valid, invalid };
}

function renderMonthlyAdminReportConfigUI(scope = 'notif') {
    const containerId = scope === 'modal' ? 'monthly-report-config-modal-body' : 'monthly-report-config-notif-body';
    const container = document.getElementById(containerId);
    if (!container) return;

    const cfg = monthlyAdminReportConfigCache || normalizeMonthlyAdminReportConfig(DEFAULT_MONTHLY_ADMIN_REPORT_CONFIG);
    const selectedSet = new Set(cfg.recipientPubIds || []);
    const admins = monthlyAdminReportAdminsCache || [];

    const dayOptions = Array.from({ length: 28 }, (_, i) => {
        const d = i + 1;
        return `<option value="${d}" ${cfg.dayOfMonth === d ? 'selected' : ''}>Día ${d}</option>`;
    }).join('');

    const hourOptions = Array.from({ length: 24 }, (_, h) => {
        const label = `${String(h).padStart(2, '0')}:00`;
        return `<option value="${h}" ${cfg.sendHour === h ? 'selected' : ''}>${label} (Asunción)</option>`;
    }).join('');

    const adminsHtml = admins.length > 0
        ? admins.map(adm => {
            const hasEmail = Boolean(adm.email);
            const checked = hasEmail && selectedSet.has(adm.publisherId);
            return `
                <label style="display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid ${checked ? '#93c5fd' : '#e2e8f0'}; background: ${hasEmail ? (checked ? '#eff6ff' : '#ffffff') : '#f8fafc'}; border-radius: 7px; cursor: ${hasEmail ? 'pointer' : 'not-allowed'}; opacity: ${hasEmail ? '1' : '0.72'}; margin: 0;">
                    <input type="checkbox" class="mar-${scope}-admin-cb" value="${escapeAdminAttr(adm.publisherId)}" ${checked ? 'checked' : ''} ${hasEmail ? '' : 'disabled'} onchange="updateMonthlyAdminReportSummary('${scope}')" style="width: 16px; height: 16px; accent-color: #2c5282; margin: 0;">
                    <div style="min-width: 0; flex: 1;">
                        <div style="font-weight: 600; font-size: 0.88em; color: #1e293b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtmlForHighlights(adm.name)}</div>
                        <div style="font-size: 0.78em; color: ${hasEmail ? '#475569' : '#b45309'}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${hasEmail ? escapeHtmlForHighlights(adm.email) : 'Sin correo configurado en su perfil'}</div>
                    </div>
                </label>
            `;
        }).join('')
        : `<p style="margin: 0; font-size: 0.85em; color: #64748b;">No se encontraron usuarios administradores con perfil vinculado en <code>users</code>. Puedes ingresar correos manualmente abajo.</p>`;

    const lastSentText = cfg.lastSentMonth
        ? `Último envío automático: <strong>${escapeHtmlForHighlights(formatMonthYearSpanish(cfg.lastSentMonth))}</strong>` +
          (cfg.lastSentAt ? ` (${escapeHtmlForHighlights(new Date(cfg.lastSentAt).toLocaleString('es-PY'))})` : '')
        : 'Aún no se ha realizado ningún envío automático mensual.';

    const dbStatusText = monthlyAdminReportDbExists
        ? `<strong style="color:#155724;">✅ Configuración guardada</strong> en Firestore (<code>settings/monthly_admin_report</code>)`
        : `<strong style="color:#2c5282;">ℹ️ Configuración por defecto</strong> (desactivado hasta guardar)`;

    const testMonthLabel = scope === 'modal' && getSelectedHighlightsMonth()
        ? formatMonthYearSpanish(getSelectedHighlightsMonth())
        : formatMonthYearSpanish(getPreviousMonthKeyFromCurrentAsuncion());

    container.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 15px;">
            <div style="background: #f8fafd; border: 1px solid #dce4ee; border-left: 4px solid #5d7aa9; border-radius: 8px; padding: 10px 14px; font-size: 0.84em; color: #334155; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
                <div>${dbStatusText}</div>
                <div style="color: #64748b;">${lastSentText}</div>
            </div>

            <label style="display: flex; align-items: center; gap: 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 11px 14px; cursor: pointer; margin: 0;">
                <input type="checkbox" id="mar-${scope}-enabled" ${cfg.enabled ? 'checked' : ''} onchange="updateMonthlyAdminReportSummary('${scope}')" style="width: 18px; height: 18px; accent-color: #28a745; margin: 0;">
                <div>
                    <div style="font-weight: 700; color: #1e293b; font-size: 0.94em;">Activar envío mensual automático por correo electrónico</div>
                    <div style="font-size: 0.82em; color: #64748b;">Envía el Informe Mensual (Admin) completo (KPIs, tendencia de 6 meses, desglose por ubicación y turnos sin informe).</div>
                </div>
            </label>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px;">
                <div class="form-group" style="margin: 0;">
                    <label for="mar-${scope}-day" style="color: #2c5282; font-size: 0.88em; margin-bottom: 5px;">Día del mes para enviar</label>
                    <select id="mar-${scope}-day" onchange="updateMonthlyAdminReportSummary('${scope}')" style="width: 100%; padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.9em; background: #fff;">
                        ${dayOptions}
                    </select>
                </div>
                <div class="form-group" style="margin: 0;">
                    <label for="mar-${scope}-hour" style="color: #2c5282; font-size: 0.88em; margin-bottom: 5px;">Hora de envío</label>
                    <select id="mar-${scope}-hour" onchange="updateMonthlyAdminReportSummary('${scope}')" style="width: 100%; padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.9em; background: #fff;">
                        ${hourOptions}
                    </select>
                </div>
            </div>
            <div style="font-size: 0.8em; color: #64748b; margin-top: -8px;">
                Cada mes en esa fecha y hora se enviará automáticamente el informe del <strong>mes calendario anterior</strong> (ej. el día 1 de mayo se envía abril).
            </div>

            <div>
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 8px;">
                    <label style="margin: 0; color: #2c5282; font-size: 0.9em; font-weight: 700;">Administradores destinatarios</label>
                    <span id="mar-${scope}-recipient-count" style="font-size: 0.8em; font-weight: 700; color: #2c5282; background: #eef4ff; border: 1px solid #cdddf7; padding: 2px 9px; border-radius: 999px;">0 correos</span>
                </div>
                <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 8px; max-height: 210px; overflow-y: auto; padding: 2px;">
                    ${adminsHtml}
                </div>
            </div>

            <div class="form-group" style="margin: 0;">
                <label for="mar-${scope}-custom-emails" style="color: #2c5282; font-size: 0.88em; margin-bottom: 5px;">Correos adicionales (opcional, separados por coma)</label>
                <input type="text" id="mar-${scope}-custom-emails" value="${escapeAdminAttr((cfg.customEmails || []).join(', '))}" oninput="updateMonthlyAdminReportSummary('${scope}')" placeholder="ej. coordinador@gmail.com, otro@gmail.com" style="width: 100%; padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.9em; box-sizing: border-box;">
                <div style="font-size: 0.78em; color: #64748b; margin-top: 4px;">Útil para cuentas maestras o administradores sin perfil de publicador vinculado.</div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding-top: 10px; border-top: 1px solid #e2e8f0;">
                <button type="button" id="btn-mar-${scope}-test" onclick="sendTestMonthlyAdminReportEmail('${scope}')" style="background: #eef4ff; color: #2c5282; border: 1px solid #cdddf7; padding: 9px 14px; border-radius: 6px; font-size: 0.85em; font-weight: 600; cursor: pointer;">
                    🧪 Probar correo conmigo (${escapeHtmlForHighlights(testMonthLabel)})
                </button>
                <button type="button" id="btn-mar-${scope}-save" onclick="saveMonthlyAdminReportConfig('${scope}')" class="btn-action btn-primary" style="padding: 9px 18px; font-size: 0.88em;">
                    <span class="material-symbols-outlined" style="font-size: 17px;">save</span> Guardar Configuración
                </button>
            </div>
        </div>
    `;

    updateMonthlyAdminReportSummary(scope);
}

function updateMonthlyAdminReportSummary(scope = 'notif') {
    const countEl = document.getElementById(`mar-${scope}-recipient-count`);
    if (!countEl) return;

    const emails = new Set();
    document.querySelectorAll(`.mar-${scope}-admin-cb:checked`).forEach(cb => {
        const adm = monthlyAdminReportAdminsCache.find(a => a.publisherId === cb.value);
        if (adm && isValidMonthlyReportEmail(adm.email)) {
            emails.add(adm.email.toLowerCase());
        }
    });
    const customInput = document.getElementById(`mar-${scope}-custom-emails`);
    if (customInput) {
        const parsed = parseMonthlyReportCustomEmails(customInput.value);
        parsed.valid.forEach(em => emails.add(em.toLowerCase()));
    }

    const n = emails.size;
    countEl.textContent = `${n} ${n === 1 ? 'correo' : 'correos'}`;
}

async function openMonthlyAdminReportConfigModal() {
    const modal = document.getElementById('monthly-report-config-modal');
    if (!modal) return;
    modal.style.display = 'flex';

    const bodyEl = document.getElementById('monthly-report-config-modal-body');
    if (bodyEl) {
        bodyEl.innerHTML = '<p style="color: #666; text-align: center;">Cargando configuración...</p>';
    }

    await Promise.all([
        ensureMonthlyAdminReportConfigLoaded(true),
        loadAdminUsersForMonthlyReport(false)
    ]);
    renderMonthlyAdminReportConfigUI('modal');
    updateMonthlyAdminReportBadge();
}

function closeMonthlyAdminReportConfigModal() {
    const modal = document.getElementById('monthly-report-config-modal');
    if (modal) modal.style.display = 'none';
}

async function saveMonthlyAdminReportConfig(scope = 'notif') {
    const enabledEl = document.getElementById(`mar-${scope}-enabled`);
    const dayEl = document.getElementById(`mar-${scope}-day`);
    const hourEl = document.getElementById(`mar-${scope}-hour`);
    const customEl = document.getElementById(`mar-${scope}-custom-emails`);

    const enabled = Boolean(enabledEl && enabledEl.checked);
    const dayOfMonth = Math.min(28, Math.max(1, parseInt(dayEl ? dayEl.value : '1', 10) || 1));
    const sendHour = Math.min(23, Math.max(0, parseInt(hourEl ? hourEl.value : '8', 10) || 0));

    const recipientPubIds = [];
    const selectedAdminEmails = new Set();
    document.querySelectorAll(`.mar-${scope}-admin-cb:checked`).forEach(cb => {
        if (cb.value) {
            recipientPubIds.push(cb.value);
            const adm = monthlyAdminReportAdminsCache.find(a => a.publisherId === cb.value);
            if (adm && isValidMonthlyReportEmail(adm.email)) {
                selectedAdminEmails.add(adm.email.toLowerCase());
            }
        }
    });

    const parsedCustom = parseMonthlyReportCustomEmails(customEl ? customEl.value : '');
    if (parsedCustom.invalid.length > 0) {
        showToast(`Correo(s) inválido(s): ${parsedCustom.invalid.join(', ')}`, 'error');
        return;
    }

    const totalUniqueEmails = new Set([...selectedAdminEmails, ...parsedCustom.valid.map(e => e.toLowerCase())]);
    if (enabled && totalUniqueEmails.size === 0) {
        showToast('Selecciona al menos un administrador con correo o ingresa un correo adicional para activar el envío automático.', 'error');
        return;
    }

    const btn = document.getElementById(`btn-mar-${scope}-save`);
    if (btn) btn.disabled = true;

    const nowIso = new Date().toISOString();
    const updatedBy = (auth && auth.currentUser && (auth.currentUser.email || auth.currentUser.uid)) || 'admin';
    try {
        await db.collection('settings').doc('monthly_admin_report').set({
            enabled,
            dayOfMonth,
            sendHour,
            recipientPubIds,
            customEmails: parsedCustom.valid,
            updatedAt: nowIso,
            updatedBy
        }, { merge: true });

        const prevMeta = monthlyAdminReportConfigCache || {};
        monthlyAdminReportDbExists = true;
        monthlyAdminReportConfigLoaded = true;
        monthlyAdminReportConfigCache = normalizeMonthlyAdminReportConfig({
            ...prevMeta,
            enabled,
            dayOfMonth,
            sendHour,
            recipientPubIds,
            customEmails: parsedCustom.valid,
            updatedAt: nowIso
        });

        updateMonthlyAdminReportBadge();
        if (document.getElementById('monthly-report-config-notif-body')) {
            renderMonthlyAdminReportConfigUI('notif');
        }
        if (document.getElementById('monthly-report-config-modal-body')) {
            renderMonthlyAdminReportConfigUI('modal');
        }
        showToast('Configuración de Informe Mensual (Admin) guardada.');
    } catch (err) {
        console.error('Error saving settings/monthly_admin_report:', err);
        showToast('Error al guardar configuración: ' + err.message, 'error');
    } finally {
        const freshBtn = document.getElementById(`btn-mar-${scope}-save`);
        if (freshBtn) freshBtn.disabled = false;
    }
}

async function sendTestMonthlyAdminReportEmail(scope = 'notif') {
    let targetEmail = '';
    if (auth && auth.currentUser && auth.currentUser.email && !auth.currentUser.email.endsWith('@ppam.app')) {
        targetEmail = auth.currentUser.email.trim();
    }
    if (!targetEmail && typeof currentUserPublisherId !== 'undefined' && currentUserPublisherId) {
        const pub = allPublishers.find(p => p.id === currentUserPublisherId);
        if (pub && isValidMonthlyReportEmail(pub.notificationEmail)) {
            targetEmail = pub.notificationEmail.trim();
        }
    }
    if (!targetEmail) {
        const entered = window.prompt('Ingresa el correo electrónico donde deseas recibir la prueba del Informe Mensual (Admin):', '');
        if (!entered) return;
        if (!isValidMonthlyReportEmail(entered)) {
            showToast('Por favor ingresa un correo electrónico válido.', 'error');
            return;
        }
        targetEmail = entered.trim();
    }

    const monthKey = (scope === 'modal' && getSelectedHighlightsMonth())
        ? getSelectedHighlightsMonth()
        : getPreviousMonthKeyFromCurrentAsuncion();
    const monthLabel = formatMonthYearSpanish(monthKey);

    const confirmed = await showConfirm(
        `¿Enviar un correo de prueba del Informe Mensual (Admin) de "${monthLabel}" a ${targetEmail}?`,
        'Enviar Correo de Prueba',
        '#5d7aa9'
    );
    if (!confirmed) return;

    if (typeof firebase.functions !== 'function') {
        showToast('Cloud Functions no está disponible en este entorno.', 'error');
        return;
    }

    const btn = document.getElementById(`btn-mar-${scope}-test`);
    const origText = btn ? btn.textContent : '';
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Enviando prueba...';
    }

    try {
        const fn = firebase.functions().httpsCallable('sendTestMonthlyAdminReport');
        const res = await fn({ monthKey, targetEmail });
        if (res && res.data && res.data.success) {
            showToast(`¡Correo de prueba de ${monthLabel} enviado a ${targetEmail}!`);
        } else {
            showToast('No se pudo completar el envío de prueba.', 'error');
        }
    } catch (err) {
        console.error('Error sending test monthly admin report:', err);
        showToast('Error al enviar correo de prueba: ' + (err.message || err), 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = origText;
        }
    }
}

window.openMonthlyAdminReportConfigModal = openMonthlyAdminReportConfigModal;
window.closeMonthlyAdminReportConfigModal = closeMonthlyAdminReportConfigModal;
window.saveMonthlyAdminReportConfig = saveMonthlyAdminReportConfig;
window.sendTestMonthlyAdminReportEmail = sendTestMonthlyAdminReportEmail;
window.updateMonthlyAdminReportSummary = updateMonthlyAdminReportSummary;

// For Node.js testing
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        formatSpanishDate
    };
}

