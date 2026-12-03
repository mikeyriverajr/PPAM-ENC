// ============================================================
// PPAM ENCARNACIÓN — STATIC 9:16 SPANISH VIDEO TUTORIAL HUB
// Plays pre-rendered H.264/AAC MP4 files directly (zero runtime API calls)
// ============================================================

(function () {
  'use strict';

  const TUTORIALS = [
    {
      id: 'primeros-pasos',
      number: '01',
      title: 'Primeros Pasos en la App',
      durationEstimate: '~46 seg',
      summary: 'Cómo ingresar con tus credenciales, revisar tus turnos, abrir el programa general y guardar tu horario semanal.',
      videoUrl: 'public/tutorials/videos/ppam-tutorial-primeros-pasos.mp4',
      posterUrl: 'public/tutorials/videos/ppam-tutorial-primeros-pasos-poster.jpg',
      filename: 'ppam-tutorial-primeros-pasos.mp4',
      steps: [
        {
          kicker: 'Paso 1 de 4 · Inicio de sesión',
          caption: 'Entrá con el usuario y la contraseña temporal que te pasaron los encargados, y tocá «Ingresar».',
        },
        {
          kicker: 'Paso 2 de 4 · Mis Turnos y Programa',
          caption: 'En «Mis Turnos» ves tus próximas asignaciones. Tocá «Programa» arriba para ver todo el calendario.',
        },
        {
          kicker: 'Paso 3 de 4 · Mi Horario Semanal',
          caption: 'Pasá a «Mi Horario», marcá tus días y lugares disponibles, y tocá «Guardar Horario».',
        },
        {
          kicker: 'Paso 4 de 4 · ¡Todo listo!',
          caption: '¡Listo! Con tu horario guardado, cada mes vas a ver tus turnos asignados acá.',
        },
      ],
    },
    {
      id: 'informe-turno',
      number: '02',
      title: 'Informe de Turno y Experiencias',
      durationEstimate: '~44 seg',
      summary: 'Cómo enviar tu informe al finalizar un turno, registrar interacciones y compartir experiencias positivas.',
      videoUrl: 'public/tutorials/videos/ppam-tutorial-informe-turno.mp4',
      posterUrl: 'public/tutorials/videos/ppam-tutorial-informe-turno-poster.jpg',
      filename: 'ppam-tutorial-informe-turno.mp4',
      steps: [
        {
          kicker: 'Paso 1 de 4 · Al finalizar tu turno',
          caption: 'Al terminar tu turno, entrá a «Mis Turnos» y tocá «Completar Informe de Turno».',
        },
        {
          kicker: 'Paso 2 de 4 · Estado e interacciones',
          caption: 'Elegí si se completó, si tu compañero lo cargó o si se canceló, e indicá cuántas interacciones tuvieron.',
        },
        {
          kicker: 'Paso 3 de 4 · Compartí una experiencia',
          caption: 'Opcionalmente, escribí alguna linda conversación o experiencia positiva del turno.',
        },
        {
          kicker: 'Paso 4 de 4 · Guardar y listo',
          caption: 'Tocá «Guardar Informe». Tu turno quedará marcado en verde como enviado.',
        },
      ],
    },
    {
      id: 'turnos-libres',
      number: '03',
      title: 'Turnos Libres y Cancelaciones',
      durationEstimate: '~39 seg',
      summary: 'Cómo tomar un espacio libre disponible y cómo cancelar un turno con más de 24 horas de anticipación.',
      videoUrl: 'public/tutorials/videos/ppam-tutorial-turnos-libres.mp4?v=2',
      posterUrl: 'public/tutorials/videos/ppam-tutorial-turnos-libres-poster.jpg?v=2',
      filename: 'ppam-tutorial-turnos-libres.mp4',
      steps: [
        {
          kicker: 'Paso 1 de 4 · Pestaña Libres',
          caption: 'Entrá a la pestaña «Libres» para ver horarios con espacios disponibles y tocá «Tomar Turno».',
        },
        {
          kicker: 'Paso 2 de 4 · Confirmación al instante',
          caption: 'Confirmá tu lugar y enseguida vas a verlo en «Mis Turnos» con los datos de tu compañero.',
        },
        {
          kicker: 'Paso 3 de 4 · Cancelar con anticipación',
          caption: 'Si te surge un imprevisto, tocá «Cancelar Turno» siempre que falten más de 24 horas.',
        },
        {
          kicker: 'Paso 4 de 4 · Menos de 24 horas',
          caption: 'Si faltan menos de 24 horas, escribí al grupo de WhatsApp «Participantes» pidiendo que alguien cubra tu turno.',
        },
      ],
    },
    {
      id: 'notificaciones-perfil',
      number: '04',
      title: 'Perfil, Notificaciones y Ausencias',
      durationEstimate: '~68 seg',
      summary: 'Cómo subir tu foto, activar alertas push y correo, elegir compañero preferido (pareja estricta), cargar ausencias y pausar tu cuenta.',
      videoUrl: 'public/tutorials/videos/ppam-tutorial-notificaciones-perfil.mp4?v=2',
      posterUrl: 'public/tutorials/videos/ppam-tutorial-notificaciones-perfil-poster.jpg?v=2',
      filename: 'ppam-tutorial-notificaciones-perfil.mp4',
      steps: [
        {
          kicker: 'Paso 1 de 6 · Tu foto de perfil',
          caption: 'En la pestaña «Perfil», tocá «Subir Foto» para que tus compañeros te reconozcan fácilmente.',
        },
        {
          kicker: 'Paso 2 de 6 · Notificaciones Push',
          caption: 'Tocá «Activar Notificaciones» para recibir avisos al instante sobre nuevos turnos y cambios.',
        },
        {
          kicker: 'Paso 3 de 6 · Avisos por correo',
          caption: 'Agregá tu e-mail y tildá «Recibir correos» para tener un respaldo extra de tus horarios.',
        },
        {
          kicker: 'Paso 4 de 6 · Compañero preferido',
          caption: 'Elegí tu «Compañero Preferido». Si tildás «Asignar estrictamente» (pareja estricta), solo te programará cuando ambos coincidan.',
        },
        {
          kicker: 'Paso 5 de 6 · Mis Ausencias',
          caption: 'En «Mis Ausencias», elegí las fechas Desde y Hasta y tocá «Añadir» para no recibir turnos durante viajes o vacaciones.',
        },
        {
          kicker: 'Paso 6 de 6 · Pausar tu cuenta',
          caption: 'Si necesitás una pausa indefinida, tocá «Pausar mi cuenta» sin perder tus horarios. Cuando volvés, la reactivás.',
        },
      ],
    },
  ];

  let activeTutorialIdx = 0;
  let activeStepIdx = 0;
  let manifestData = null;
  let pendingSeekSec = null;
  let pendingSeekHandler = null;
  let isSharingTutorial = false;
  let statusClearTimer = null;

  function getVideoEl() {
    return document.getElementById('tut-video-player');
  }

  function setStatusMessage(msg, type) {
    if (statusClearTimer) {
      clearTimeout(statusClearTimer);
      statusClearTimer = null;
    }
    const el = document.getElementById('tut-status-banner');
    if (!el) return;
    if (!msg) {
      el.style.display = 'none';
      el.textContent = '';
      return;
    }
    el.style.display = 'flex';
    el.className = `tut-status-banner ${type || 'info'}`;
    el.textContent = msg;
  }

  function getStepTimings(tut) {
    const entry = manifestData?.tutorials?.[tut.id];
    if (entry && Array.isArray(entry.steps) && entry.steps.length === tut.steps.length) {
      return entry.steps;
    }
    const video = getVideoEl();
    const total = (video && video.duration && !Number.isNaN(video.duration)) ? video.duration : 40;
    const per = total / tut.steps.length;
    return tut.steps.map((_, i) => ({
      stepIndex: i,
      startSec: i * per,
      endSec: (i + 1) * per,
    }));
  }

  function formatDurationLabel(sec) {
    const s = Math.round(Number(sec) || 0);
    if (!s) return '';
    return `${s} seg`;
  }

  function updatePlayButtonUi() {
    const video = getVideoEl();
    const playing = Boolean(video && !video.paused && !video.ended);
    const playIcon = document.getElementById('tut-play-icon');
    const playLabel = document.getElementById('tut-play-label');
    if (playIcon) playIcon.textContent = playing ? 'pause' : 'play_arrow';
    if (playLabel) playLabel.textContent = playing ? 'Pausa' : 'Reproducir';
  }

  function updateActiveStepUi() {
    const tut = TUTORIALS[activeTutorialIdx];
    const stepCaption = document.getElementById('tut-active-step-kicker');
    const dotsWrap = document.getElementById('tut-step-dots');

    if (stepCaption) stepCaption.textContent = tut.steps[activeStepIdx].kicker;

    if (dotsWrap) {
      dotsWrap.innerHTML = tut.steps
        .map((s, idx) => `
          <button type="button" class="tut-dot-btn ${idx === activeStepIdx ? 'active' : ''}" onclick="window.ppamTutorials.goToStep(${idx})" aria-label="Ir al paso ${idx + 1}" title="${s.kicker}"></button>
        `)
        .join('');
    }

    const rows = document.querySelectorAll('#tut-script-steps .tut-script-row');
    rows.forEach((row, idx) => {
      row.classList.toggle('active', idx === activeStepIdx);
    });
  }

  function renderScriptChecklist() {
    const container = document.getElementById('tut-script-steps');
    if (!container) return;
    const tut = TUTORIALS[activeTutorialIdx];
    container.innerHTML = tut.steps
      .map((s, idx) => `
        <button type="button" class="tut-script-row ${idx === activeStepIdx ? 'active' : ''}" onclick="window.ppamTutorials.goToStep(${idx})">
          <span class="tut-script-num">${idx + 1}</span>
          <span class="tut-script-copy">
            <span class="tut-script-kicker">${s.kicker}</span>
            <span class="tut-script-caption">${s.caption}</span>
          </span>
        </button>
      `)
      .join('');
  }

  function renderTutorialList() {
    const listEl = document.getElementById('tut-selector-list');
    if (!listEl) return;
    listEl.innerHTML = TUTORIALS.map((tut, idx) => {
      const isAct = idx === activeTutorialIdx;
      const entry = manifestData?.tutorials?.[tut.id];
      const durText = entry?.durationSec ? formatDurationLabel(entry.durationSec) : tut.durationEstimate;
      const mbText = entry?.sizeBytes ? `${(entry.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : 'MP4 listo';
      return `
        <button type="button" class="tut-list-card ${isAct ? 'active' : ''}" onclick="window.ppamTutorials.selectTutorial(${idx}, true)">
          <div class="tut-list-index">${tut.number}</div>
          <div class="tut-list-info">
            <div class="tut-list-title">${tut.title}</div>
            <div class="tut-list-summary">${tut.summary}</div>
            <div class="tut-list-meta">
              <span>${durText}</span>
              <span aria-hidden="true">·</span>
              <span>Voz en español</span>
              <span aria-hidden="true">·</span>
              <span style="color:#15803d;font-weight:600;">${mbText}</span>
            </div>
          </div>
          <span class="material-symbols-outlined tut-list-arrow">${isAct ? 'play_circle' : 'chevron_right'}</span>
        </button>
      `;
    }).join('');
  }

  function updateDownloadMeta() {
    const tut = TUTORIALS[activeTutorialIdx];
    const dlLink = document.getElementById('tut-btn-download');
    const metaEl = document.getElementById('tut-direct-mp4-meta');
    if (dlLink) {
      dlLink.href = tut.videoUrl;
      dlLink.download = tut.filename;
    }
    const entry = manifestData?.tutorials?.[tut.id];
    if (metaEl) {
      if (entry?.sizeBytes) {
        const mb = (entry.sizeBytes / (1024 * 1024)).toFixed(1);
        metaEl.textContent = `MP4 listo (${mb} MB · 9:16 WhatsApp)`;
      } else {
        metaEl.textContent = '9:16 H.264 · Listo para WhatsApp';
      }
    }
  }

  function clearPendingSeek(video) {
    if (video && pendingSeekHandler) {
      video.removeEventListener('loadedmetadata', pendingSeekHandler);
    }
    pendingSeekHandler = null;
    pendingSeekSec = null;
  }

  function selectTutorial(idx, autoPlay) {
    activeTutorialIdx = Math.max(0, Math.min(TUTORIALS.length - 1, idx));
    activeStepIdx = 0;

    const tut = TUTORIALS[activeTutorialIdx];
    const titleEl = document.getElementById('tut-stage-title');
    if (titleEl) titleEl.textContent = tut.title;

    const video = getVideoEl();
    if (video) {
      clearPendingSeek(video);
      video.pause();
      video.poster = tut.posterUrl;
      video.src = tut.videoUrl;
      video.load();
      if (autoPlay) {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      }
    }

    renderTutorialList();
    renderScriptChecklist();
    updateActiveStepUi();
    updateDownloadMeta();
    updatePlayButtonUi();
    setStatusMessage('', '');
  }

  function togglePlay() {
    const video = getVideoEl();
    if (!video) return;
    if (video.paused || video.ended) {
      if (video.ended) video.currentTime = 0;
      video.play().catch(() => {});
    } else {
      video.pause();
    }
    updatePlayButtonUi();
  }

  function goToStep(idx) {
    const tut = TUTORIALS[activeTutorialIdx];
    const targetIdx = Math.max(0, Math.min(tut.steps.length - 1, idx));
    activeStepIdx = targetIdx;

    const video = getVideoEl();
    const timings = getStepTimings(tut);
    if (video && timings[targetIdx]) {
      const targetSec = timings[targetIdx].startSec + 0.02;
      clearPendingSeek(video);
      if (video.readyState >= 1) {
        video.currentTime = targetSec;
        video.play().catch(() => {});
      } else {
        pendingSeekSec = targetSec;
        pendingSeekHandler = () => {
          const seekTo = pendingSeekSec;
          clearPendingSeek(video);
          if (seekTo !== null) {
            try {
              video.currentTime = seekTo;
            } catch (e) {}
            video.play().catch(() => {});
          }
        };
        video.addEventListener('loadedmetadata', pendingSeekHandler, { once: true });
        if (video.networkState === 0) {
          video.load();
        }
        video.play().catch(() => {});
      }
    }
    updateActiveStepUi();
    updatePlayButtonUi();
  }

  function prevStep() {
    const tut = TUTORIALS[activeTutorialIdx];
    goToStep((activeStepIdx - 1 + tut.steps.length) % tut.steps.length);
  }

  function nextStep() {
    const tut = TUTORIALS[activeTutorialIdx];
    goToStep((activeStepIdx + 1) % tut.steps.length);
  }

  function triggerVideoDownload(tut) {
    const a = document.createElement('a');
    a.href = tut.videoUrl;
    a.download = tut.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setStatusMessage('Video MP4 descargado. Podés adjuntarlo directamente en WhatsApp.', 'success');
    statusClearTimer = setTimeout(() => setStatusMessage('', ''), 4000);
  }

  async function shareCurrentTutorial() {
    if (isSharingTutorial) return;
    isSharingTutorial = true;
    const tut = TUTORIALS[activeTutorialIdx];
    try {
      let supportsFileShare = false;
      try {
        if (typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
          const probeFile = new File([], tut.filename, { type: 'video/mp4' });
          supportsFileShare = navigator.canShare({ files: [probeFile] });
        }
      } catch (_) {
        supportsFileShare = false;
      }

      if (supportsFileShare) {
        setStatusMessage('Preparando video para compartir...', 'info');
        let resp;
        try {
          resp = await fetch(tut.videoUrl);
        } catch (netErr) {
          setStatusMessage('No se pudo cargar el video. Verifica tu conexión e intenta de nuevo.', 'error');
          statusClearTimer = setTimeout(() => setStatusMessage('', ''), 4500);
          return;
        }
        if (!resp || !resp.ok) {
          setStatusMessage('No se pudo cargar el video. Verifica tu conexión e intenta de nuevo.', 'error');
          statusClearTimer = setTimeout(() => setStatusMessage('', ''), 4500);
          return;
        }
        const blob = await resp.blob();
        const file = new File([blob], tut.filename, { type: 'video/mp4' });
        try {
          setStatusMessage('', '');
          await navigator.share({
            title: `Tutorial PPAM: ${tut.title}`,
            text: `Video tutorial de PPAM Encarnación: ${tut.title}`,
            files: [file],
          });
          return;
        } catch (shareErr) {
          if (shareErr && shareErr.name === 'AbortError') {
            setStatusMessage('', '');
            return;
          }
          if (shareErr && (shareErr.name === 'NotAllowedError' || shareErr.name === 'NotSupportedError')) {
            triggerVideoDownload(tut);
            return;
          }
          setStatusMessage('No se pudo compartir el video. Intenta descargarlo directamente.', 'error');
          statusClearTimer = setTimeout(() => setStatusMessage('', ''), 4500);
          return;
        }
      }

      triggerVideoDownload(tut);
    } finally {
      isSharingTutorial = false;
    }
  }

  function bindVideoEvents() {
    const video = getVideoEl();
    if (!video) return;

    video.addEventListener('play', updatePlayButtonUi);
    video.addEventListener('pause', updatePlayButtonUi);
    video.addEventListener('ended', updatePlayButtonUi);
    video.addEventListener('timeupdate', () => {
      if (pendingSeekSec !== null) return;
      const tut = TUTORIALS[activeTutorialIdx];
      const timings = getStepTimings(tut);
      const t = video.currentTime;
      let found = 0;
      for (let i = 0; i < timings.length; i++) {
        if (t >= timings[i].startSec - 0.15) {
          found = i;
        }
      }
      if (found !== activeStepIdx) {
        activeStepIdx = found;
        updateActiveStepUi();
      }
    });
  }

  async function loadManifest() {
    try {
      const res = await fetch('public/tutorials/videos/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return;
      manifestData = await res.json();
      renderTutorialList();
      updateDownloadMeta();
    } catch (e) {}
  }

  function initTutorialHub() {
    const video = getVideoEl();
    if (!video) return;
    bindVideoEvents();

    const params = new URLSearchParams(window.location.search);
    const requestedId = params.get('video');
    if (requestedId) {
      const foundIdx = TUTORIALS.findIndex(t => t.id === requestedId);
      if (foundIdx >= 0) activeTutorialIdx = foundIdx;
    }

    selectTutorial(activeTutorialIdx, false);
    loadManifest();
  }

  window.ppamTutorials = {
    selectTutorial,
    togglePlay,
    goToStep,
    prevStep,
    nextStep,
    shareCurrentTutorial,
    TUTORIALS,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTutorialHub);
  } else {
    initTutorialHub();
  }
})();
