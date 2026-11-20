#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');
const { createCanvas } = require('@napi-rs/canvas');

const ROOT = path.resolve(__dirname, '..');
const AUDIO_DIR = path.join(ROOT, 'public', 'tutorials', 'audio');
const VIDEO_DIR = path.join(ROOT, 'public', 'tutorials', 'videos');
fs.mkdirSync(VIDEO_DIR, { recursive: true });

const CANVAS_W = 720;
const CANVAS_H = 1280;
const FPS = 30;
const VOICE = 'Charon';

const SANS = '"Liberation Sans", "DejaVu Sans", sans-serif';
const SERIF = '"Liberation Serif", "DejaVu Serif", serif';

const TUTORIALS = [
  {
    id: 'primeros-pasos',
    number: '01',
    title: 'Primeros Pasos en la App',
    steps: [
      {
        kicker: 'Paso 1 de 4 · Inicio de sesión',
        caption: 'Entrá con el usuario y la contraseña temporal que te pasaron los encargados, y tocá «Ingresar».',
        narration: '¡Hola! Te damos la bienvenida a la app de PPAM Encarnación. Para empezar, entrá con el usuario y la contraseña temporal que te pasaron los encargados, y tocá Ingresar.',
        scene: 'login',
      },
      {
        kicker: 'Paso 2 de 4 · Mis Turnos y Programa',
        caption: 'En «Mis Turnos» ves tus próximas asignaciones. Tocá «Programa» arriba para ver todo el calendario.',
        narration: 'Apenas entrás, en Mis Turnos vas a ver tus próximas asignaciones con fecha, horario, ubicación y tu compañero. Si querés ver el calendario completo, tocá Programa arriba.',
        scene: 'my_shifts_overview',
      },
      {
        kicker: 'Paso 3 de 4 · Mi Horario Semanal',
        caption: 'Pasá a «Mi Horario», marcá tus días y lugares disponibles, y tocá «Guardar Horario».',
        narration: 'Ahora pasá a la pestaña Mi Horario y marcá todos los días y lugares en los que podés participar. Cuando termines, tocá Guardar Horario para que el sistema te tenga en cuenta.',
        scene: 'weekly_schedule',
      },
      {
        kicker: 'Paso 4 de 4 · ¡Todo listo!',
        caption: '¡Listo! Con tu horario guardado, cada mes vas a ver tus turnos asignados acá.',
        narration: '¡Listo, súper fácil! Con tu horario guardado, cada vez que se publique el programa vas a ver tus turnos acá. ¡Gracias por tu apoyo!',
        scene: 'basics_done',
      },
    ],
  },
  {
    id: 'informe-turno',
    number: '02',
    title: 'Informe de Turno y Experiencias',
    steps: [
      {
        kicker: 'Paso 1 de 4 · Al finalizar tu turno',
        caption: 'Al terminar tu turno, entrá a «Mis Turnos» y tocá «Completar Informe de Turno».',
        narration: 'Cuando terminás un turno, entrá a Mis Turnos y vas a ver el aviso de informe pendiente. Tocá el botón Completar Informe de Turno para cargar el resumen.',
        scene: 'report_pending',
      },
      {
        kicker: 'Paso 2 de 4 · Estado e interacciones',
        caption: 'Elegí si se completó, si tu compañero lo cargó o si se canceló, e indicá cuántas interacciones tuvieron.',
        narration: 'Elegí si el turno se completó, si tu compañero ya cargó el informe, o si se canceló. Luego escribí cuántas conversaciones o interacciones tuvieron en el exhibidor.',
        scene: 'report_interactions',
      },
      {
        kicker: 'Paso 3 de 4 · Compartí una experiencia',
        caption: 'Opcionalmente, escribí alguna linda conversación o experiencia positiva del turno.',
        narration: 'Si tuvieron una linda conversación o algo positivo para contar, escribilo en el cuadro de experiencias. Esas historias animan mucho a todos los hermanos.',
        scene: 'report_experience',
      },
      {
        kicker: 'Paso 4 de 4 · Guardar y listo',
        caption: 'Tocá «Guardar Informe». Tu turno quedará marcado en verde como enviado.',
        narration: 'Tocá Guardar Informe y ¡listo! Tu turno queda marcado en verde como enviado. ¡Muchas gracias por colaborar!',
        scene: 'report_saved',
      },
    ],
  },
  {
    id: 'turnos-libres',
    number: '03',
    title: 'Turnos Libres y Cancelaciones',
    steps: [
      {
        kicker: 'Paso 1 de 4 · Pestaña Libres',
        caption: 'Entrá a la pestaña «Libres» para ver horarios con espacios disponibles y tocá «Tomar Turno».',
        narration: '¿Tenés un rato libre y querés sumarte a otro turno? Entrá a la pestaña Libres para ver todos los horarios con espacios disponibles y tocá Tomar Turno.',
        scene: 'open_shifts',
      },
      {
        kicker: 'Paso 2 de 4 · Confirmación al instante',
        caption: 'Confirmá tu lugar y enseguida vas a verlo en «Mis Turnos» con los datos de tu compañero.',
        narration: 'Confirmá tu elección y el espacio queda reservado al instante. Vas a verlo enseguida en Mis Turnos junto con los datos de tu compañero.',
        scene: 'open_shift_confirmed',
      },
      {
        kicker: 'Paso 3 de 4 · Cancelar con anticipación',
        caption: 'Si te surge un imprevisto, tocá «Cancelar Turno» siempre que falten más de 24 horas.',
        narration: 'Si te surge un imprevisto, podés liberar tu lugar tocando Cancelar Turno, siempre que falten más de veinticuatro horas para el inicio.',
        scene: 'cancel_shift',
      },
      {
        kicker: 'Paso 4 de 4 · Menos de 24 horas',
        caption: 'Si faltan menos de 24 horas, escribí al grupo de WhatsApp «Participantes» pidiendo que alguien cubra tu turno.',
        narration: 'Si faltan menos de veinticuatro horas, escribí al grupo de WhatsApp Participantes y pedí que alguien pueda cubrir tu turno. ¡Así ningún punto queda descubierto!',
        scene: 'cancel_rule',
      },
    ],
  },
  {
    id: 'notificaciones-perfil',
    number: '04',
    title: 'Perfil, Notificaciones y Ausencias',
    steps: [
      {
        kicker: 'Paso 1 de 6 · Tu foto de perfil',
        caption: 'En la pestaña «Perfil», tocá «Subir Foto» para que tus compañeros te reconozcan fácilmente.',
        narration: 'Entrá a la pestaña Perfil para personalizar tu cuenta. Tocá Subir Foto así tus compañeros de turno te reconocen enseguida en la app.',
        scene: 'profile_photo',
      },
      {
        kicker: 'Paso 2 de 6 · Notificaciones Push',
        caption: 'Tocá «Activar Notificaciones» para recibir avisos al instante sobre nuevos turnos y cambios.',
        narration: 'Más abajo tocá Activar Notificaciones. Así recibís avisos al instante en tu celular cuando sale un nuevo programa, se libera un turno o tenés recordatorios.',
        scene: 'profile_push',
      },
      {
        kicker: 'Paso 3 de 6 · Avisos por correo',
        caption: 'Agregá tu e-mail y tildá «Recibir correos» para tener un respaldo extra de tus horarios.',
        narration: 'También podés escribir tu correo y tildar la opción de recibir avisos por e-mail para tener un respaldo extra de todos tus horarios.',
        scene: 'profile_email',
      },
      {
        kicker: 'Paso 4 de 6 · Compañero preferido',
        caption: 'Elegí tu «Compañero Preferido». Si tildás «Asignar estrictamente» (pareja estricta), solo te programará cuando ambos coincidan.',
        narration: 'En Preferencias del Generador podés elegir a tu Compañero Preferido para que el sistema intente juntarlos. Y si tildás Asignar estrictamente, o pareja estricta, solo te programará cuando ambos estén disponibles, aunque eso puede reducir la cantidad de turnos.',
        scene: 'profile_partner',
      },
      {
        kicker: 'Paso 5 de 6 · Mis Ausencias',
        caption: 'En «Mis Ausencias», elegí las fechas Desde y Hasta y tocá «Añadir» para no recibir turnos durante viajes o vacaciones.',
        narration: 'Si te vas de viaje o no podés participar en ciertas fechas, entrá a Mis Ausencias, elegí las fechas Desde y Hasta y tocá Añadir. Así el generador automático no te asignará turnos durante esos días.',
        scene: 'profile_absences',
      },
      {
        kicker: 'Paso 6 de 6 · Pausar tu cuenta',
        caption: 'Si necesitás una pausa indefinida, tocá «Pausar mi cuenta» sin perder tus horarios. Cuando volvés, la reactivás.',
        narration: '¿Te vas de viaje o necesitás una pausa? Tocá Pausar mi cuenta y no vas a recibir asignaciones sin perder tus horarios guardados. ¡Cuando volvés, la reactivás con un toque!',
        scene: 'profile_pause',
      },
    ],
  },
];

// ==========================================
// DRAWING HELPERS
// ==========================================
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function easeOutCubic(t) {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}
function easeInOutQuad(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, w, h, r, fill, stroke, lineWidth) {
  roundRect(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth || 1.5;
    ctx.stroke();
  }
}

function wrapLines(ctx, text, maxW, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const test = cur ? `${cur} ${words[i]}` : words[i];
    if (ctx.measureText(test).width <= maxW) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = words[i];
      if (maxLines && lines.length >= maxLines) break;
    }
  }
  if (cur && (!maxLines || lines.length < maxLines)) {
    lines.push(cur);
  }
  return lines;
}

function drawCheckCircle(ctx, cx, cy, r, bgColor) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = bgColor || '#28A745';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2.5, r * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.38, cy + r * 0.02);
  ctx.lineTo(cx - r * 0.08, cy + r * 0.34);
  ctx.lineTo(cx + r * 0.42, cy - r * 0.28);
  ctx.stroke();
  ctx.restore();
}

function drawPointer(ctx, x, y, tapProgress, opacity) {
  if (opacity <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp(opacity, 0, 1);

  if (tapProgress > 0 && tapProgress < 1) {
    const rippleR = 26 + tapProgress * 34;
    ctx.beginPath();
    ctx.arc(x, y, rippleR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(245, 159, 0, ${(1 - tapProgress) * 0.75})`;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  const scale = (tapProgress > 0 && tapProgress < 0.45) ? (1 - tapProgress * 0.45) : 1;
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(245, 159, 0, 0.28)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fillStyle = '#F59F00';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.restore();
}

const PHONE = {
  x: 68,
  y: 168,
  w: 584,
  h: 812,
  r: 36,
  screenX: 84,
  screenY: 184,
  screenW: 552,
  screenH: 780,
  screenR: 26,
};

function drawAppChrome(ctx, activeTabIdx, highlightProgramBtn) {
  const sx = PHONE.screenX;
  const sy = PHONE.screenY;
  const sw = PHONE.screenW;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(sx, sy, sw, 82);

  ctx.fillStyle = '#1E3A5F';
  ctx.font = `bold 24px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.fillText('PPAM | Juan Pérez', sx + 22, sy + 50);

  const progX = sx + sw - 150;
  const progY = sy + 20;
  const progW = 128;
  const progH = 42;
  fillRoundRect(
    ctx,
    progX,
    progY,
    progW,
    progH,
    10,
    highlightProgramBtn ? '#E8F0FA' : '#F8FAFC',
    highlightProgramBtn ? '#1E3A5F' : '#CBD5E1',
    highlightProgramBtn ? 2.5 : 1.5
  );
  ctx.fillStyle = '#1E3A5F';
  ctx.font = `bold 18px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText('Programa', progX + progW / 2, progY + 27);

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(sx, sy + 82, sw, 1.5);

  const tabs = ['Mis Turnos', 'Libres', 'Mi Horario', 'Perfil'];
  const tabY = sy + 84;
  const tabH = 54;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(sx, tabY, sw, tabH);
  const tabW = sw / tabs.length;

  tabs.forEach((label, idx) => {
    const tx = sx + idx * tabW;
    const isAct = idx === activeTabIdx;
    ctx.fillStyle = isAct ? '#1E3A5F' : '#64748B';
    ctx.font = `${isAct ? 'bold' : 'normal'} 17px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, tx + tabW / 2, tabY + 34);
    if (isAct) {
      ctx.fillStyle = '#1E3A5F';
      ctx.fillRect(tx + 10, tabY + tabH - 4, tabW - 20, 4);
    }
  });

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(sx, tabY + tabH, sw, 1.5);
  ctx.textAlign = 'left';

  return tabY + tabH + 16;
}

function drawShiftCard(ctx, x, y, w, opts) {
  const h = opts.height || 210;
  fillRoundRect(ctx, x, y, w, h, 14, '#FFFFFF', opts.borderColor || '#E2E8F0', 1.5);

  ctx.fillStyle = '#1E3A5F';
  ctx.font = `bold 20px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.fillText(opts.date || 'Miércoles 25 de Noviembre', x + 20, y + 36);

  ctx.fillStyle = '#475569';
  ctx.font = `bold 17px ${SANS}`;
  ctx.textAlign = 'right';
  ctx.fillText(opts.time || '08:00 - 10:00', x + w - 20, y + 36);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(x + 20, y + 50, w - 40, 1.5);

  ctx.fillStyle = '#1E293B';
  ctx.font = `bold 19px ${SANS}`;
  ctx.fillText(`Ubicación: ${opts.location || 'Costanera'}`, x + 20, y + 84);

  ctx.fillStyle = '#475569';
  ctx.font = `normal 18px ${SANS}`;
  ctx.fillText(`Compañero: ${opts.partner || 'Carlos Gómez'}`, x + 20, y + 114);

  if (opts.statusText) {
    fillRoundRect(ctx, x + 20, y + 128, w - 40, 42, 8, opts.statusBg || '#ECFDF5', opts.statusBorder || '#A7F3D0', 1.2);
    ctx.fillStyle = opts.statusColor || '#065F46';
    ctx.font = `bold 16px ${SANS}`;
    ctx.fillText(opts.statusText, x + 34, y + 155);
  }

  if (opts.buttonText) {
    const btnY = y + h - 62;
    const pressScale = opts.buttonPressed ? 0.96 : 1;
    ctx.save();
    ctx.translate(x + w / 2, btnY + 23);
    ctx.scale(pressScale, pressScale);
    fillRoundRect(
      ctx,
      -(w - 40) / 2,
      -23,
      w - 40,
      46,
      10,
      opts.buttonBg || '#1E3A5F',
      opts.buttonBorder || null,
      1.5
    );
    ctx.fillStyle = opts.buttonColor || '#FFFFFF';
    ctx.font = `bold 18px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(opts.buttonText, 0, 6);
    ctx.restore();
    ctx.textAlign = 'left';
  }
}

function renderSceneContent(ctx, scene, p) {
  const sx = PHONE.screenX;
  const sy = PHONE.screenY;
  const sw = PHONE.screenW;
  const sh = PHONE.screenH;
  const pad = 22;
  const cw = sw - pad * 2;

  ctx.fillStyle = '#F4F6F8';
  ctx.fillRect(sx, sy, sw, sh);

  if (scene === 'login') {
    fillRoundRect(ctx, sx + 28, sy + 72, sw - 56, 560, 20, '#FFFFFF', '#E2E8F0', 1.5);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1E3A5F';
    ctx.font = `bold 20px ${SANS}`;
    ctx.fillText('PPAM ENCARNACIÓN', sx + sw / 2, sy + 132);

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 32px ${SERIF}`;
    ctx.fillText('Bienvenido', sx + sw / 2, sy + 182);

    ctx.fillStyle = '#64748B';
    ctx.font = `normal 18px ${SANS}`;
    ctx.fillText('Ingresá para ver tu programa de PPAM', sx + sw / 2, sy + 216);

    ctx.textAlign = 'left';
    const fieldX = sx + 56;
    const fieldW = sw - 112;

    const userFull = 'juanperez';
    const userChars = Math.floor(clamp((p - 0.08) / 0.28, 0, 1) * userFull.length);
    const userActive = p >= 0.06 && p < 0.42;
    ctx.fillStyle = '#475569';
    ctx.font = `bold 16px ${SANS}`;
    ctx.fillText('Usuario', fieldX, sy + 266);
    fillRoundRect(ctx, fieldX, sy + 278, fieldW, 56, 10, '#FFFFFF', userActive ? '#1E3A5F' : '#CBD5E1', userActive ? 2.5 : 1.5);
    ctx.fillStyle = '#0F172A';
    ctx.font = `normal 20px ${SANS}`;
    ctx.fillText(userFull.slice(0, userChars) + (userActive && Math.floor(p * 16) % 2 === 0 ? '|' : ''), fieldX + 16, sy + 313);

    const passChars = Math.floor(clamp((p - 0.42) / 0.24, 0, 1) * 8);
    const passActive = p >= 0.40 && p < 0.72;
    ctx.fillStyle = '#475569';
    ctx.font = `bold 16px ${SANS}`;
    ctx.fillText('Contraseña', fieldX, sy + 368);
    fillRoundRect(ctx, fieldX, sy + 380, fieldW, 56, 10, '#FFFFFF', passActive ? '#1E3A5F' : '#CBD5E1', passActive ? 2.5 : 1.5);
    ctx.fillStyle = '#0F172A';
    for (let i = 0; i < passChars; i++) {
      ctx.beginPath();
      ctx.arc(fieldX + 24 + i * 16, sy + 408, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const tapped = p > 0.78 && p < 0.90;
    ctx.save();
    ctx.translate(sx + sw / 2, sy + 498);
    ctx.scale(tapped ? 0.96 : 1, tapped ? 0.96 : 1);
    fillRoundRect(ctx, -fieldW / 2, -29, fieldW, 58, 12, p > 0.85 ? '#28A745' : '#1E3A5F');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 21px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(p > 0.85 ? 'Ingresando...' : 'Ingresar', 0, 8);
    ctx.restore();
    ctx.textAlign = 'left';

    if (p > 0.65) {
      const moveT = easeOutCubic((p - 0.65) / 0.14);
      const px = sx + sw * 0.72 - moveT * (sw * 0.22);
      const py = sy + 580 - moveT * 82;
      const tapP = p > 0.79 ? clamp((p - 0.79) / 0.18, 0, 1) : 0;
      drawPointer(ctx, px, py, tapP, clamp((p - 0.65) / 0.08, 0, 1));
    }
    return;
  }

  if (scene === 'my_shifts_overview') {
    const highlightProg = p > 0.56;
    const bodyY = drawAppChrome(ctx, 0, highlightProg);

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText('Mis Turnos', sx + pad, bodyY + 24);
    ctx.fillStyle = '#64748B';
    ctx.font = `normal 17px ${SANS}`;
    ctx.fillText('Tus próximas asignaciones confirmadas', sx + pad, bodyY + 50);

    drawShiftCard(ctx, sx + pad, bodyY + 72, cw, {
      date: 'Miércoles 25 de Nov',
      time: '08:00 - 10:00',
      location: 'Costanera',
      partner: 'Carlos Gómez',
      statusText: 'Confirmado · Recordatorio activo',
      height: 192,
    });

    drawShiftCard(ctx, sx + pad, bodyY + 282, cw, {
      date: 'Sábado 28 de Nov',
      time: '16:00 - 18:00',
      location: 'Plaza de Armas',
      partner: 'María Silva',
      statusText: 'Confirmado',
      height: 192,
    });

    if (p > 0.45) {
      const moveT = easeInOutQuad((p - 0.45) / 0.22);
      const px = sx + sw * 0.45 + moveT * (sw * 0.37);
      const py = bodyY + 220 - moveT * 316;
      const tapP = p > 0.68 ? clamp((p - 0.68) / 0.2, 0, 1) : 0;
      drawPointer(ctx, px, py, tapP, clamp((p - 0.45) / 0.1, 0, 1));
    }
    return;
  }

  if (scene === 'weekly_schedule') {
    const bodyY = drawAppChrome(ctx, 2, false);

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText('Mi Horario Semanal', sx + pad, bodyY + 24);
    ctx.fillStyle = '#64748B';
    ctx.font = `normal 17px ${SANS}`;
    ctx.fillText('Marcá los horarios en los que podés servir', sx + pad, bodyY + 50);

    const slots = [
      { day: 'Miércoles · 08:00 - 10:00', loc: 'Costanera', checked: p > 0.20 },
      { day: 'Jueves · 16:00 - 18:00', loc: 'Costanera', checked: p > 0.42 },
      { day: 'Sábado · 09:00 - 11:00', loc: 'Plaza de Armas', checked: p > 0.58 },
      { day: 'Domingo · 16:00 - 18:00', loc: 'Costanera', checked: false },
    ];

    slots.forEach((slot, i) => {
      const ry = bodyY + 72 + i * 94;
      fillRoundRect(ctx, sx + pad, ry, cw, 80, 12, slot.checked ? '#F0F6FC' : '#FFFFFF', slot.checked ? '#1E3A5F' : '#E2E8F0', slot.checked ? 2 : 1.5);

      const bx = sx + pad + 20;
      const by = ry + 24;
      fillRoundRect(ctx, bx, by, 32, 32, 8, slot.checked ? '#1E3A5F' : '#FFFFFF', slot.checked ? '#1E3A5F' : '#94A3B8', 2);
      if (slot.checked) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx + 7, by + 16);
        ctx.lineTo(bx + 13, by + 23);
        ctx.lineTo(bx + 25, by + 10);
        ctx.stroke();
      }

      ctx.fillStyle = '#0F172A';
      ctx.font = `bold 19px ${SANS}`;
      ctx.fillText(slot.day, bx + 48, ry + 36);
      ctx.fillStyle = '#64748B';
      ctx.font = `normal 16px ${SANS}`;
      ctx.fillText(slot.loc, bx + 48, ry + 61);
    });

    const saveY = bodyY + 468;
    const savePressed = p > 0.80 && p < 0.90;
    ctx.save();
    ctx.translate(sx + sw / 2, saveY + 28);
    ctx.scale(savePressed ? 0.96 : 1, savePressed ? 0.96 : 1);
    fillRoundRect(ctx, -cw / 2, -28, cw, 56, 12, p > 0.85 ? '#28A745' : '#1E3A5F');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 20px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(p > 0.85 ? 'Horario Guardado' : 'Guardar Horario', 0, 7);
    ctx.restore();
    ctx.textAlign = 'left';

    if (p > 0.12) {
      let px = sx + pad + 36;
      let py = bodyY + 112;
      let tapP = 0;
      if (p < 0.34) {
        tapP = p > 0.18 ? clamp((p - 0.18) / 0.14, 0, 1) : 0;
      } else if (p < 0.66) {
        const t = easeInOutQuad((p - 0.34) / 0.1);
        py = bodyY + 112 + t * 94;
        tapP = p > 0.42 ? clamp((p - 0.42) / 0.14, 0, 1) : 0;
      } else {
        const t = easeInOutQuad((p - 0.66) / 0.14);
        px = (sx + pad + 36) + t * (cw * 0.44);
        py = (bodyY + 206) + t * (saveY + 28 - (bodyY + 206));
        tapP = p > 0.80 ? clamp((p - 0.80) / 0.16, 0, 1) : 0;
      }
      drawPointer(ctx, px, py, tapP, 1);
    }
    return;
  }

  if (scene === 'basics_done') {
    const bodyY = drawAppChrome(ctx, 0, false);
    const scaleIn = easeOutCubic(clamp(p / 0.35, 0, 1));
    ctx.save();
    ctx.translate(sx + sw / 2, bodyY + 250);
    ctx.scale(0.92 + 0.08 * scaleIn, 0.92 + 0.08 * scaleIn);
    fillRoundRect(ctx, -230, -170, 460, 340, 22, '#FFFFFF', '#D1FAE5', 2);
    drawCheckCircle(ctx, 0, -82, 42, '#28A745');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 28px ${SERIF}`;
    ctx.fillText('¡Ya estás listo!', 0, -2);
    ctx.fillStyle = '#475569';
    ctx.font = `normal 19px ${SANS}`;
    const lines = wrapLines(ctx, 'Tu horario semanal ya está guardado. Cada mes verás tus turnos confirmados en Mis Turnos.', 390, 3);
    lines.forEach((line, idx) => ctx.fillText(line, 0, 42 + idx * 30));
    ctx.fillStyle = '#1E3A5F';
    ctx.font = `bold 17px ${SANS}`;
    ctx.fillText('PPAM Encarnación', 0, 144);
    ctx.restore();
    ctx.textAlign = 'left';
    return;
  }

  if (scene === 'report_pending') {
    const bodyY = drawAppChrome(ctx, 0, false);

    fillRoundRect(ctx, sx + pad, bodyY + 6, cw, 92, 12, '#FFFBEB', '#FDE68A', 1.5);
    ctx.fillStyle = '#92400E';
    ctx.font = `bold 19px ${SANS}`;
    ctx.fillText('Tienes 1 informe de turno pendiente', sx + pad + 18, bodyY + 38);
    ctx.fillStyle = '#78350F';
    ctx.font = `normal 16px ${SANS}`;
    ctx.fillText('Compartí cuántas interacciones tuvieron hoy.', sx + pad + 18, bodyY + 68);

    ctx.fillStyle = '#475569';
    ctx.font = `bold 18px ${SANS}`;
    ctx.fillText('Turnos Recién Finalizados', sx + pad, bodyY + 134);

    const tapped = p > 0.65 && p < 0.80;
    drawShiftCard(ctx, sx + pad, bodyY + 150, cw, {
      date: 'Miércoles 25 de Nov',
      time: '08:00 - 10:00',
      location: 'Costanera',
      partner: 'Carlos Gómez',
      buttonText: 'Completar Informe de Turno',
      buttonBg: '#1E3A5F',
      buttonPressed: tapped,
      borderColor: '#F59F00',
      height: 222,
    });

    if (p > 0.35) {
      const moveT = easeOutCubic((p - 0.35) / 0.26);
      const px = sx + sw * 0.75 - moveT * (sw * 0.25);
      const py = bodyY + 460 - moveT * 124;
      const tapP = p > 0.64 ? clamp((p - 0.64) / 0.22, 0, 1) : 0;
      drawPointer(ctx, px, py, tapP, clamp((p - 0.35) / 0.1, 0, 1));
    }
    return;
  }

  if (scene === 'report_interactions' || scene === 'report_experience') {
    drawAppChrome(ctx, 0, false);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
    ctx.fillRect(sx, sy, sw, sh);

    const mx = sx + 24;
    const my = sy + 96;
    const mw = sw - 48;
    const mh = 610;
    fillRoundRect(ctx, mx, my, mw, mh, 18, '#FFFFFF', '#E2E8F0', 1.5);

    ctx.fillStyle = '#1E3A5F';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText('Informe de Turno', mx + 24, my + 46);

    fillRoundRect(ctx, mx + 24, my + 66, mw - 48, 66, 10, '#F8FAFC', '#E2E8F0', 1.2);
    ctx.fillStyle = '#334155';
    ctx.font = `bold 16px ${SANS}`;
    ctx.fillText('Miércoles 25 Nov (08:00 - 10:00) · Costanera', mx + 38, my + 104);

    ctx.fillStyle = '#475569';
    ctx.font = `bold 16px ${SANS}`;
    ctx.fillText('Estado del turno', mx + 24, my + 162);

    const opts = ['Completado', 'Compañero', 'Cancelado'];
    const bw = (mw - 48 - 16) / 3;
    opts.forEach((lbl, idx) => {
      const bx = mx + 24 + idx * (bw + 8);
      const active = idx === 0;
      fillRoundRect(ctx, bx, my + 174, bw, 46, 10, active ? '#ECFDF5' : '#FFFFFF', active ? '#28A745' : '#CBD5E1', active ? 2 : 1.5);
      ctx.fillStyle = active ? '#155724' : '#475569';
      ctx.font = `${active ? 'bold' : 'normal'} 15px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText(lbl, bx + bw / 2, my + 203);
    });
    ctx.textAlign = 'left';

    ctx.fillStyle = '#475569';
    ctx.font = `bold 16px ${SANS}`;
    ctx.fillText('¿Cuántas interacciones tuvieron?', mx + 24, my + 256);

    const interFocus = scene === 'report_interactions' && p > 0.32;
    const interVal = scene === 'report_experience' ? '5' : (p > 0.62 ? '5' : '0');
    fillRoundRect(ctx, mx + 24, my + 268, mw - 48, 54, 10, '#FFFFFF', interFocus ? '#1E3A5F' : '#CBD5E1', interFocus ? 2.5 : 1.5);
    ctx.fillStyle = interVal === '5' ? '#1E3A5F' : '#64748B';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText(interVal, mx + 40, my + 303);

    ctx.fillStyle = '#475569';
    ctx.font = `bold 16px ${SANS}`;
    ctx.fillText('Experiencias o comentarios (Opcional)', mx + 24, my + 356);

    const expFocus = scene === 'report_experience';
    fillRoundRect(ctx, mx + 24, my + 368, mw - 48, 128, 10, '#FFFFFF', expFocus ? '#1E3A5F' : '#CBD5E1', expFocus ? 2.5 : 1.5);

    if (scene === 'report_experience') {
      const sample = 'Una señora se acercó con mucha curiosidad y pidió un curso bíblico.';
      const chars = Math.floor(clamp((p - 0.1) / 0.72, 0, 1) * sample.length);
      const shown = sample.slice(0, chars) + (p < 0.85 && Math.floor(p * 16) % 2 === 0 ? '|' : '');
      ctx.fillStyle = '#0F172A';
      ctx.font = `normal 19px ${SANS}`;
      const lines = wrapLines(ctx, shown, mw - 80, 4);
      lines.forEach((l, i) => ctx.fillText(l, mx + 40, my + 400 + i * 28));
    } else {
      ctx.fillStyle = '#94A3B8';
      ctx.font = `normal 17px ${SANS}`;
      ctx.fillText('Compartí alguna buena experiencia...', mx + 40, my + 404);
    }

    fillRoundRect(ctx, mx + 24, my + 522, mw - 48, 56, 12, '#28A745');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 20px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('Guardar Informe', mx + mw / 2, my + 557);
    ctx.textAlign = 'left';

    if (scene === 'report_interactions' && p > 0.25) {
      const moveT = easeOutCubic((p - 0.25) / 0.22);
      const px = mx + mw * 0.72 - moveT * (mw * 0.35);
      const py = my + 350 - moveT * 55;
      const tapP = p > 0.56 ? clamp((p - 0.56) / 0.2, 0, 1) : 0;
      drawPointer(ctx, px, py, tapP, clamp((p - 0.25) / 0.1, 0, 1));
    }
    return;
  }

  if (scene === 'report_saved') {
    const bodyY = drawAppChrome(ctx, 0, false);
    const modalGone = p > 0.36;

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 22px ${SANS}`;
    ctx.fillText('Mis Turnos', sx + pad, bodyY + 24);

    drawShiftCard(ctx, sx + pad, bodyY + 46, cw, {
      date: 'Miércoles 25 de Nov',
      time: '08:00 - 10:00',
      location: 'Costanera',
      partner: 'Carlos Gómez',
      statusText: 'Informe enviado · 5 interacciones',
      statusBg: '#ECFDF5',
      statusBorder: '#86EFAC',
      statusColor: '#166534',
      borderColor: '#28A745',
      buttonText: 'Ver / Editar Informe',
      buttonBg: '#EEF2F7',
      buttonColor: '#1E3A5F',
      height: 256,
    });

    if (modalGone) {
      const toastIn = easeOutCubic(clamp((p - 0.38) / 0.18, 0, 1));
      ctx.save();
      ctx.globalAlpha = toastIn;
      fillRoundRect(ctx, sx + 40, bodyY + 340, sw - 80, 62, 14, '#166534');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold 18px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText('¡Informe de turno guardado! Muchas gracias.', sx + sw / 2, bodyY + 377);
      ctx.restore();
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.50)';
      ctx.fillRect(sx, sy, sw, sh);
      const mx = sx + 24;
      const my = sy + 200;
      const mw = sw - 48;
      fillRoundRect(ctx, mx, my, mw, 260, 18, '#FFFFFF');
      ctx.fillStyle = '#1E3A5F';
      ctx.font = `bold 22px ${SANS}`;
      ctx.fillText('Informe listo para enviar', mx + 24, my + 56);
      ctx.fillStyle = '#475569';
      ctx.font = `normal 18px ${SANS}`;
      ctx.fillText('5 interacciones · 1 experiencia escrita', mx + 24, my + 98);
      const pressed = p > 0.22;
      ctx.save();
      ctx.translate(mx + mw / 2, my + 188);
      ctx.scale(pressed ? 0.96 : 1, pressed ? 0.96 : 1);
      fillRoundRect(ctx, -(mw - 48) / 2, -28, mw - 48, 56, 12, '#28A745');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold 20px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText('Guardar Informe', 0, 7);
      ctx.restore();
      ctx.textAlign = 'left';
      drawPointer(ctx, mx + mw / 2, my + 188, clamp((p - 0.16) / 0.18, 0, 1), 1);
    }
    return;
  }

  if (scene === 'open_shifts') {
    const bodyY = drawAppChrome(ctx, 1, false);

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText('Turnos Libres', sx + pad, bodyY + 24);
    ctx.fillStyle = '#64748B';
    ctx.font = `normal 17px ${SANS}`;
    ctx.fillText('Espacios vacíos o cancelados que podés tomar', sx + pad, bodyY + 50);

    const tapped = p > 0.62 && p < 0.78;
    drawShiftCard(ctx, sx + pad, bodyY + 72, cw, {
      date: 'Jueves 26 de Nov',
      time: '16:00 - 18:00',
      location: 'Costanera',
      partner: 'Ana López (1 espacio libre)',
      buttonText: 'Tomar Turno',
      buttonBg: '#28A745',
      buttonPressed: tapped,
      height: 222,
    });

    drawShiftCard(ctx, sx + pad, bodyY + 314, cw, {
      date: 'Domingo 29 de Nov',
      time: '09:00 - 11:00',
      location: 'Plaza de Armas',
      partner: '2 espacios libres',
      buttonText: 'Tomar Turno',
      buttonBg: '#28A745',
      height: 222,
    });

    if (p > 0.34) {
      const moveT = easeOutCubic((p - 0.34) / 0.25);
      const px = sx + sw * 0.72 - moveT * (sw * 0.22);
      const py = bodyY + 370 - moveT * 116;
      const tapP = p > 0.62 ? clamp((p - 0.62) / 0.2, 0, 1) : 0;
      drawPointer(ctx, px, py, tapP, clamp((p - 0.34) / 0.1, 0, 1));
    }
    return;
  }

  if (scene === 'open_shift_confirmed') {
    const bodyY = drawAppChrome(ctx, 0, false);

    fillRoundRect(ctx, sx + pad, bodyY + 6, cw, 62, 12, '#ECFDF5', '#86EFAC', 1.5);
    drawCheckCircle(ctx, sx + pad + 32, bodyY + 37, 13, '#16A34A');
    ctx.fillStyle = '#166534';
    ctx.font = `bold 18px ${SANS}`;
    ctx.fillText('¡Turno tomado con éxito!', sx + pad + 56, bodyY + 43);

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 22px ${SANS}`;
    ctx.fillText('Mis Turnos', sx + pad, bodyY + 106);

    const slide = easeOutCubic(clamp(p / 0.32, 0, 1));
    ctx.save();
    ctx.globalAlpha = slide;
    ctx.translate(0, (1 - slide) * 24);
    drawShiftCard(ctx, sx + pad, bodyY + 124, cw, {
      date: 'Jueves 26 de Nov',
      time: '16:00 - 18:00',
      location: 'Costanera',
      partner: 'Ana López',
      statusText: 'Nuevo turno confirmado',
      statusBg: '#EEF4FF',
      statusBorder: '#BFDBFE',
      statusColor: '#1E3A5F',
      borderColor: '#1E3A5F',
      height: 198,
    });
    ctx.restore();
    return;
  }

  if (scene === 'cancel_shift') {
    const bodyY = drawAppChrome(ctx, 0, false);

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 22px ${SANS}`;
    ctx.fillText('Mis Turnos', sx + pad, bodyY + 24);

    const tapped = p > 0.56 && p < 0.72;
    drawShiftCard(ctx, sx + pad, bodyY + 46, cw, {
      date: 'Sábado 28 de Nov',
      time: '16:00 - 18:00',
      location: 'Plaza de Armas',
      partner: 'María Silva',
      buttonText: 'Cancelar Turno',
      buttonBg: '#FFF5F5',
      buttonBorder: '#FECACA',
      buttonColor: '#B91C1C',
      buttonPressed: tapped,
      height: 218,
    });

    if (p > 0.68) {
      const pop = easeOutCubic((p - 0.68) / 0.16);
      ctx.fillStyle = `rgba(15, 23, 42, ${0.48 * pop})`;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.save();
      ctx.translate(sx + sw / 2, sy + sh / 2);
      ctx.scale(0.92 + 0.08 * pop, 0.92 + 0.08 * pop);
      fillRoundRect(ctx, -220, -110, 440, 220, 16, '#FFFFFF');
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0F172A';
      ctx.font = `bold 22px ${SANS}`;
      ctx.fillText('¿Cancelar este turno?', 0, -48);
      ctx.fillStyle = '#475569';
      ctx.font = `normal 17px ${SANS}`;
      ctx.fillText('Tu lugar volverá a quedar en Libres.', 0, -14);
      fillRoundRect(ctx, -180, 28, 168, 48, 10, '#F1F5F9');
      ctx.fillStyle = '#475569';
      ctx.font = `bold 17px ${SANS}`;
      ctx.fillText('Volver', -96, 58);
      fillRoundRect(ctx, 12, 28, 168, 48, 10, '#DC3545');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('Sí, cancelar', 96, 58);
      ctx.restore();
      ctx.textAlign = 'left';
    } else if (p > 0.25) {
      const moveT = easeOutCubic((p - 0.25) / 0.25);
      const px = sx + sw * 0.72 - moveT * (sw * 0.22);
      const py = bodyY + 340 - moveT * 116;
      const tapP = p > 0.54 ? clamp((p - 0.54) / 0.14, 0, 1) : 0;
      drawPointer(ctx, px, py, tapP, clamp((p - 0.25) / 0.1, 0, 1));
    }
    return;
  }

  if (scene === 'cancel_rule') {
    const bodyY = drawAppChrome(ctx, 0, false);
    const scaleIn = easeOutCubic(clamp(p / 0.30, 0, 1));
    ctx.save();
    ctx.translate(sx + sw / 2, bodyY + 265);
    ctx.scale(0.94 + 0.06 * scaleIn, 0.94 + 0.06 * scaleIn);
    fillRoundRect(ctx, -238, -225, 476, 450, 22, '#FFFFFF', '#FDE68A', 2);

    // Clock badge
    ctx.beginPath();
    ctx.arc(0, -154, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#FEF3C7';
    ctx.fill();
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, -154, 18, 0, Math.PI * 2);
    ctx.moveTo(0, -165);
    ctx.lineTo(0, -154);
    ctx.lineTo(9, -148);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#92400E';
    ctx.font = `bold 24px ${SERIF}`;
    ctx.fillText('Menos de 24 horas', 0, -86);

    ctx.fillStyle = '#334155';
    ctx.font = `normal 18px ${SANS}`;
    const lines = wrapLines(
      ctx,
      'Si faltan menos de 24 horas, escribí al grupo de WhatsApp y pedí que alguien cubra tu turno:',
      410,
      3
    );
    lines.forEach((l, i) => ctx.fillText(l, 0, -48 + i * 26));

    // WhatsApp group message card
    const msgPop = easeOutCubic(clamp((p - 0.25) / 0.22, 0, 1));
    ctx.save();
    ctx.globalAlpha = msgPop;
    ctx.translate(0, (1 - msgPop) * 16);
    fillRoundRect(ctx, -206, 36, 412, 134, 14, '#ECFDF5', '#86EFAC', 1.8);

    // Green WhatsApp header strip
    fillRoundRect(ctx, -206, 36, 412, 42, 14, '#15803D');
    ctx.fillRect(-206, 62, 412, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 17px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillText('WhatsApp · Grupo «Participantes»', -188, 63);

    // Chat bubble inside
    fillRoundRect(ctx, -188, 90, 376, 66, 10, '#FFFFFF', '#D1FAE5', 1.2);
    ctx.fillStyle = '#0F172A';
    ctx.font = `normal 16px ${SANS}`;
    ctx.fillText('«¡Hola hermanos! ¿Alguien podría cubrir', -174, 116);
    ctx.fillText('mi turno de mañana 08:00 en Costanera?»', -174, 140);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#1E3A5F';
    ctx.font = `bold 17px ${SANS}`;
    ctx.fillText('¡Así ningún punto queda descubierto!', 0, 202);
    ctx.restore();
    ctx.textAlign = 'left';
    return;
  }

  if (scene === 'profile_photo') {
    const bodyY = drawAppChrome(ctx, 3, false);
    const uploaded = p > 0.64;

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText('Mi Foto de Perfil', sx + pad, bodyY + 24);
    ctx.fillStyle = '#64748B';
    ctx.font = `normal 16px ${SANS}`;
    ctx.fillText('Para que tus compañeros te reconozcan en Mis Turnos', sx + pad, bodyY + 50);

    fillRoundRect(ctx, sx + pad, bodyY + 72, cw, 240, 16, '#FFFFFF', '#E2E8F0', 1.5);

    const acx = sx + sw / 2;
    const acy = bodyY + 148;
    ctx.save();
    ctx.beginPath();
    ctx.arc(acx, acy, 50, 0, Math.PI * 2);
    ctx.fillStyle = uploaded ? '#1E3A5F' : '#CBD5E1';
    ctx.fill();
    if (uploaded) {
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.arc(acx, acy - 12, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(acx, acy + 38, 32, Math.PI, 0);
      ctx.fill();
      drawCheckCircle(ctx, acx + 36, acy + 34, 15, '#28A745');
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold 32px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText('JP', acx, acy + 11);
    }
    ctx.restore();

    const btnY = bodyY + 234;
    const pressed = p > 0.50 && p < 0.62;
    ctx.save();
    ctx.translate(acx, btnY + 24);
    ctx.scale(pressed ? 0.96 : 1, pressed ? 0.96 : 1);
    fillRoundRect(ctx, -165, -24, 330, 48, 10, uploaded ? '#ECFDF5' : '#1E3A5F', uploaded ? '#86EFAC' : null, 1.5);
    ctx.fillStyle = uploaded ? '#166534' : '#FFFFFF';
    ctx.font = `bold 18px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(uploaded ? 'Foto actualizada' : 'Subir / Cambiar Foto', 0, 6);
    ctx.restore();
    ctx.textAlign = 'left';

    if (p > 0.25 && p < 0.72) {
      const moveT = easeOutCubic((p - 0.25) / 0.22);
      const px = sx + sw * 0.75 - moveT * (sw * 0.25);
      const py = btnY + 120 - moveT * 96;
      const tapP = p > 0.50 ? clamp((p - 0.50) / 0.16, 0, 1) : 0;
      drawPointer(ctx, px, py, tapP, 1);
    }
    return;
  }

  if (scene === 'profile_push') {
    const bodyY = drawAppChrome(ctx, 3, false);
    const enabled = p > 0.62;

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText('Notificaciones Push', sx + pad, bodyY + 24);
    ctx.fillStyle = '#64748B';
    ctx.font = `normal 16px ${SANS}`;
    ctx.fillText('Recibí alertas al instante en tu celular', sx + pad, bodyY + 50);

    fillRoundRect(ctx, sx + pad, bodyY + 76, cw, 198, 16, '#FFFFFF', enabled ? '#86EFAC' : '#E2E8F0', 1.8);

    ctx.fillStyle = enabled ? '#166534' : '#475569';
    ctx.font = `bold 20px ${SANS}`;
    ctx.fillText(enabled ? 'Estado: Activadas' : 'Estado: Desactivadas', sx + pad + 22, bodyY + 124);
    ctx.fillStyle = '#64748B';
    ctx.font = `normal 16px ${SANS}`;
    ctx.fillText(
      enabled ? 'Ya vas a recibir avisos de programas y recordatorios.' : 'Tocá el botón para habilitar los avisos.',
      sx + pad + 22,
      bodyY + 154
    );

    const btnY = bodyY + 190;
    const pressed = p > 0.50 && p < 0.62;
    ctx.save();
    ctx.translate(sx + sw / 2, btnY + 26);
    ctx.scale(pressed ? 0.96 : 1, pressed ? 0.96 : 1);
    fillRoundRect(ctx, -(cw - 44) / 2, -26, cw - 44, 52, 12, enabled ? '#ECFDF5' : '#28A745', enabled ? '#86EFAC' : null, 1.5);
    ctx.fillStyle = enabled ? '#166534' : '#FFFFFF';
    ctx.font = `bold 19px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(enabled ? 'Notificaciones Activadas' : 'Activar Notificaciones', 0, 7);
    ctx.restore();
    ctx.textAlign = 'left';

    if (enabled) {
      const pop = easeOutCubic((p - 0.62) / 0.2);
      ctx.save();
      ctx.globalAlpha = pop;
      ctx.translate(0, (1 - pop) * 18);
      fillRoundRect(ctx, sx + pad, bodyY + 306, cw, 108, 14, '#0F172A');
      ctx.fillStyle = '#93C5FD';
      ctx.font = `bold 14px ${SANS}`;
      ctx.fillText('PPAM ENCARNACIÓN · AHORA', sx + pad + 20, bodyY + 336);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold 18px ${SANS}`;
      ctx.fillText('¡Nuevo Programa Publicado!', sx + pad + 20, bodyY + 364);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = `normal 16px ${SANS}`;
      ctx.fillText('Tenés 3 turnos asignados este mes.', sx + pad + 20, bodyY + 392);
      ctx.restore();
    } else if (p > 0.24) {
      const moveT = easeOutCubic((p - 0.24) / 0.22);
      const px = sx + sw * 0.72 - moveT * (sw * 0.22);
      const py = btnY + 115 - moveT * 89;
      const tapP = p > 0.48 ? clamp((p - 0.48) / 0.15, 0, 1) : 0;
      drawPointer(ctx, px, py, tapP, 1);
    }
    return;
  }

  if (scene === 'profile_email') {
    const bodyY = drawAppChrome(ctx, 3, false);

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText('Mis Datos de Contacto', sx + pad, bodyY + 24);

    fillRoundRect(ctx, sx + pad, bodyY + 54, cw, 336, 16, '#FFFFFF', '#E2E8F0', 1.5);

    const fx = sx + pad + 22;
    const fw = cw - 44;

    ctx.fillStyle = '#475569';
    ctx.font = `bold 16px ${SANS}`;
    ctx.fillText('Correo Electrónico (Opcional)', fx, bodyY + 94);

    const emailFull = 'juan.perez@gmail.com';
    const chars = Math.floor(clamp((p - 0.08) / 0.36, 0, 1) * emailFull.length);
    const typing = p >= 0.06 && p < 0.48;
    fillRoundRect(ctx, fx, bodyY + 106, fw, 52, 10, '#FFFFFF', typing ? '#1E3A5F' : '#CBD5E1', typing ? 2.5 : 1.5);
    ctx.fillStyle = '#0F172A';
    ctx.font = `normal 19px ${SANS}`;
    ctx.fillText(emailFull.slice(0, chars) + (typing && Math.floor(p * 16) % 2 === 0 ? '|' : ''), fx + 14, bodyY + 139);

    const checked = p > 0.58;
    fillRoundRect(ctx, fx, bodyY + 180, fw, 82, 10, checked ? '#F0F6FC' : '#F8FAFC', checked ? '#1E3A5F' : '#E2E8F0', 1.5);
    fillRoundRect(ctx, fx + 16, bodyY + 205, 30, 30, 7, checked ? '#1E3A5F' : '#FFFFFF', checked ? '#1E3A5F' : '#94A3B8', 2);
    if (checked) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx + 22, bodyY + 220);
      ctx.lineTo(fx + 28, bodyY + 226);
      ctx.lineTo(fx + 39, bodyY + 213);
      ctx.stroke();
    }
    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 17px ${SANS}`;
    ctx.fillText('Recibir correos', fx + 60, bodyY + 214);
    ctx.fillStyle = '#64748B';
    ctx.font = `normal 15px ${SANS}`;
    ctx.fillText('Avisos de turnos en tu correo electrónico', fx + 60, bodyY + 240);

    const saved = p > 0.84;
    fillRoundRect(ctx, fx, bodyY + 288, fw, 52, 12, saved ? '#28A745' : '#1E3A5F');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 19px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(saved ? 'Cambios Guardados' : 'Guardar Cambios', fx + fw / 2, bodyY + 321);
    ctx.textAlign = 'left';

    if (p > 0.48 && p < 0.92) {
      if (p < 0.70) {
        drawPointer(ctx, fx + 31, bodyY + 220, p > 0.56 ? clamp((p - 0.56) / 0.12, 0, 1) : 0, 1);
      } else {
        const t = easeInOutQuad((p - 0.70) / 0.12);
        drawPointer(ctx, (fx + 31) + t * (fw * 0.45), (bodyY + 220) + t * 94, p > 0.82 ? clamp((p - 0.82) / 0.12, 0, 1) : 0, 1);
      }
    }
    return;
  }

  if (scene === 'profile_partner') {
    const bodyY = drawAppChrome(ctx, 3, false);

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText('Preferencias del Generador', sx + pad, bodyY + 24);
    ctx.fillStyle = '#64748B';
    ctx.font = `normal 16px ${SANS}`;
    ctx.fillText('Elegí con quién preferís compartir tus turnos', sx + pad, bodyY + 50);

    fillRoundRect(ctx, sx + pad, bodyY + 72, cw, 412, 16, '#FFFFFF', '#E2E8F0', 1.5);

    const fx = sx + pad + 22;
    const fw = cw - 44;

    // Compañero Preferido dropdown
    ctx.fillStyle = '#475569';
    ctx.font = `bold 16px ${SANS}`;
    ctx.fillText('Compañero Preferido', fx, bodyY + 112);

    const pickedPartner = p > 0.28;
    fillRoundRect(ctx, fx, bodyY + 124, fw, 54, 10, '#FFFFFF', pickedPartner ? '#1E3A5F' : '#CBD5E1', pickedPartner ? 2.2 : 1.5);
    ctx.fillStyle = pickedPartner ? '#0F172A' : '#64748B';
    ctx.font = `${pickedPartner ? 'bold' : 'normal'} 19px ${SANS}`;
    ctx.fillText(pickedPartner ? 'Carlos Gómez' : 'Ninguno', fx + 16, bodyY + 158);
    // Dropdown chevron
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(fx + fw - 30, bodyY + 147);
    ctx.lineTo(fx + fw - 22, bodyY + 156);
    ctx.lineTo(fx + fw - 14, bodyY + 147);
    ctx.stroke();

    // Asignar estrictamente (Pareja estricta) checkbox card
    if (pickedPartner) {
      const reveal = easeOutCubic(clamp((p - 0.28) / 0.16, 0, 1));
      const strictChecked = p > 0.62;
      ctx.save();
      ctx.globalAlpha = reveal;
      fillRoundRect(
        ctx,
        fx,
        bodyY + 200,
        fw,
        142,
        12,
        strictChecked ? '#F0F6FC' : '#F8FAFC',
        strictChecked ? '#1E3A5F' : '#E2E8F0',
        strictChecked ? 2 : 1.5
      );
      fillRoundRect(ctx, fx + 16, bodyY + 224, 30, 30, 7, strictChecked ? '#1E3A5F' : '#FFFFFF', strictChecked ? '#1E3A5F' : '#94A3B8', 2);
      if (strictChecked) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(fx + 22, bodyY + 239);
        ctx.lineTo(fx + 28, bodyY + 245);
        ctx.lineTo(fx + 39, bodyY + 232);
        ctx.stroke();
      }
      ctx.fillStyle = '#0F172A';
      ctx.font = `bold 17px ${SANS}`;
      ctx.fillText('Asignar estrictamente (Pareja estricta)', fx + 58, bodyY + 238);
      ctx.fillStyle = '#475569';
      ctx.font = `normal 15px ${SANS}`;
      wrapLines(
        ctx,
        'Solo programarme si mi compañero también está disponible.',
        fw - 72,
        2
      ).forEach((l, i) => ctx.fillText(l, fx + 58, bodyY + 266 + i * 22));
      ctx.fillStyle = '#B45309';
      ctx.font = `bold 14px ${SANS}`;
      ctx.fillText('Nota: Esto puede reducir tus turnos asignados.', fx + 58, bodyY + 324);
      ctx.restore();
    }

    // Save button
    const saved = p > 0.86;
    fillRoundRect(ctx, fx, bodyY + 372, fw, 52, 12, saved ? '#28A745' : '#1E3A5F');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 19px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(saved ? 'Cambios Guardados' : 'Guardar Cambios', fx + fw / 2, bodyY + 405);
    ctx.textAlign = 'left';

    if (p > 0.14 && p < 0.94) {
      if (p < 0.44) {
        drawPointer(ctx, fx + fw * 0.45, bodyY + 151, p > 0.24 ? clamp((p - 0.24) / 0.14, 0, 1) : 0, 1);
      } else if (p < 0.74) {
        const t = easeInOutQuad((p - 0.44) / 0.14);
        drawPointer(ctx, (fx + fw * 0.45) * (1 - t) + (fx + 31) * t, (bodyY + 151) * (1 - t) + (bodyY + 239) * t, p > 0.59 ? clamp((p - 0.59) / 0.13, 0, 1) : 0, 1);
      } else {
        const t = easeInOutQuad((p - 0.74) / 0.10);
        drawPointer(ctx, (fx + 31) + t * (fw * 0.44), (bodyY + 239) + t * 158, p > 0.84 ? clamp((p - 0.84) / 0.10, 0, 1) : 0, 1);
      }
    }
    return;
  }

  if (scene === 'profile_absences') {
    const bodyY = drawAppChrome(ctx, 3, false);

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText('Mis Ausencias (Vacaciones)', sx + pad, bodyY + 24);
    ctx.fillStyle = '#64748B';
    ctx.font = `normal 16px ${SANS}`;
    ctx.fillText('El generador no te asignará turnos en estas fechas', sx + pad, bodyY + 50);

    fillRoundRect(ctx, sx + pad, bodyY + 72, cw, 412, 16, '#FFFFFF', '#E2E8F0', 1.5);

    const fx = sx + pad + 22;
    const fw = cw - 44;
    const halfW = (fw - 14) / 2;

    const filledFrom = p > 0.18;
    const filledTo = p > 0.34;
    const added = p > 0.58;

    // Desde date input
    ctx.fillStyle = '#475569';
    ctx.font = `bold 15px ${SANS}`;
    ctx.fillText('Desde', fx, bodyY + 108);
    fillRoundRect(ctx, fx, bodyY + 118, halfW, 50, 10, '#FFFFFF', filledFrom && !filledTo ? '#1E3A5F' : '#CBD5E1', 1.8);
    ctx.fillStyle = filledFrom ? '#0F172A' : '#94A3B8';
    ctx.font = `bold 17px ${SANS}`;
    ctx.fillText(filledFrom ? '15/12/2026' : 'dd/mm/aaaa', fx + 14, bodyY + 150);

    // Hasta date input
    ctx.fillStyle = '#475569';
    ctx.font = `bold 15px ${SANS}`;
    ctx.fillText('Hasta', fx + halfW + 14, bodyY + 108);
    fillRoundRect(ctx, fx + halfW + 14, bodyY + 118, halfW, 50, 10, '#FFFFFF', filledTo && !added ? '#1E3A5F' : '#CBD5E1', 1.8);
    ctx.fillStyle = filledTo ? '#0F172A' : '#94A3B8';
    ctx.font = `bold 17px ${SANS}`;
    ctx.fillText(filledTo ? '22/12/2026' : 'dd/mm/aaaa', fx + halfW + 28, bodyY + 150);

    // + Añadir button
    const addPressed = p > 0.52 && p < 0.60;
    ctx.save();
    ctx.translate(fx + fw / 2, bodyY + 212);
    ctx.scale(addPressed ? 0.96 : 1, addPressed ? 0.96 : 1);
    fillRoundRect(ctx, -fw / 2, -24, fw, 48, 10, '#0284C7');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 18px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('+ Añadir Ausencia', 0, 6);
    ctx.restore();
    ctx.textAlign = 'left';

    // Added absence row
    if (added) {
      const pop = easeOutCubic(clamp((p - 0.58) / 0.16, 0, 1));
      ctx.save();
      ctx.globalAlpha = pop;
      ctx.translate(0, (1 - pop) * 14);
      fillRoundRect(ctx, fx, bodyY + 260, fw, 82, 12, '#FFFBEB', '#FDE68A', 1.8);
      ctx.fillStyle = '#92400E';
      ctx.font = `bold 18px ${SANS}`;
      ctx.fillText('15 Dic  →  22 Dic 2026', fx + 18, bodyY + 294);
      ctx.fillStyle = '#78350F';
      ctx.font = `normal 15px ${SANS}`;
      ctx.fillText('Sin asignaciones automáticas en este período', fx + 18, bodyY + 322);
      ctx.restore();
    }

    // Save button
    const saved = p > 0.86;
    fillRoundRect(ctx, fx, bodyY + 372, fw, 52, 12, saved ? '#28A745' : '#1E3A5F');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 19px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(saved ? 'Ausencia Guardada' : 'Guardar Cambios', fx + fw / 2, bodyY + 405);
    ctx.textAlign = 'left';

    if (p > 0.40 && p < 0.94) {
      if (p < 0.72) {
        const t = easeOutCubic((p - 0.40) / 0.12);
        drawPointer(ctx, fx + fw * 0.72 - t * (fw * 0.22), bodyY + 280 - t * 68, p > 0.52 ? clamp((p - 0.52) / 0.14, 0, 1) : 0, 1);
      } else {
        const t = easeInOutQuad((p - 0.72) / 0.12);
        drawPointer(ctx, fx + fw * 0.5, bodyY + 212 + t * 186, p > 0.84 ? clamp((p - 0.84) / 0.10, 0, 1) : 0, 1);
      }
    }
    return;
  }

  if (scene === 'profile_pause') {
    const bodyY = drawAppChrome(ctx, 3, false);
    const paused = p > 0.55;

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 24px ${SANS}`;
    ctx.fillText('Estado de mi Cuenta', sx + pad, bodyY + 24);
    ctx.fillStyle = '#64748B';
    ctx.font = `normal 16px ${SANS}`;
    ctx.fillText('Pausá asignaciones sin perder tus horarios', sx + pad, bodyY + 50);

    fillRoundRect(
      ctx,
      sx + pad,
      bodyY + 76,
      cw,
      228,
      16,
      paused ? '#F8FAFC' : '#F0FDF4',
      paused ? '#CBD5E1' : '#BBF7D0',
      1.8
    );

    ctx.fillStyle = paused ? '#334155' : '#166534';
    ctx.font = `bold 22px ${SANS}`;
    ctx.fillText(paused ? 'Cuenta en Pausa (Inactiva)' : 'Cuenta Activa', sx + pad + 22, bodyY + 124);

    ctx.fillStyle = '#475569';
    ctx.font = `normal 17px ${SANS}`;
    const desc = paused
      ? 'No recibirás nuevos turnos mientras estás de viaje. Tus horarios siguen guardados.'
      : 'Estás incluido normalmente en la programación mensual de turnos.';
    wrapLines(ctx, desc, cw - 44, 3).forEach((l, i) => ctx.fillText(l, sx + pad + 22, bodyY + 158 + i * 26));

    const btnY = bodyY + 228;
    const pressed = p > 0.44 && p < 0.54;
    ctx.save();
    ctx.translate(sx + sw / 2, btnY + 24);
    ctx.scale(pressed ? 0.96 : 1, pressed ? 0.96 : 1);
    fillRoundRect(ctx, -(cw - 44) / 2, -24, cw - 44, 48, 10, paused ? '#28A745' : '#DC3545');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 18px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(paused ? 'Reactivar mi cuenta' : 'Pausar mi cuenta', 0, 6);
    ctx.restore();
    ctx.textAlign = 'left';

    if (p > 0.22 && p < 0.66) {
      const moveT = easeOutCubic((p - 0.22) / 0.2);
      const px = sx + sw * 0.72 - moveT * (sw * 0.22);
      const py = btnY + 100 - moveT * 76;
      const tapP = p > 0.44 ? clamp((p - 0.44) / 0.14, 0, 1) : 0;
      drawPointer(ctx, px, py, tapP, 1);
    }
    return;
  }
}

function drawFrame(ctx, tut, stepIdx, stepProgress) {
  const step = tut.steps[stepIdx];
  const totalSteps = tut.steps.length;
  const overallProgress = (stepIdx + clamp(stepProgress, 0, 1)) / totalSteps;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  bgGrad.addColorStop(0, '#0F172A');
  bgGrad.addColorStop(0.55, '#1E293B');
  bgGrad.addColorStop(1, '#0F172A');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#93C5FD';
  ctx.font = `bold 20px ${SANS}`;
  ctx.fillText(`PPAM ENCARNACIÓN  ·  ${step.kicker.toUpperCase()}`, CANVAS_W / 2, 62);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold 34px ${SERIF}`;
  ctx.fillText(tut.title, CANVAS_W / 2, 114);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  fillRoundRect(ctx, PHONE.x, PHONE.y, PHONE.w, PHONE.h, PHONE.r, '#0B1120', '#334155', 3);
  ctx.restore();

  ctx.save();
  roundRect(ctx, PHONE.screenX, PHONE.screenY, PHONE.screenW, PHONE.screenH, PHONE.screenR);
  ctx.clip();
  renderSceneContent(ctx, step.scene, clamp(stepProgress, 0, 1));
  ctx.restore();

  roundRect(ctx, PHONE.screenX, PHONE.screenY, PHONE.screenW, PHONE.screenH, PHONE.screenR);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  fillRoundRect(ctx, 36, 1004, CANVAS_W - 72, 212, 20, 'rgba(15, 23, 42, 0.92)', 'rgba(148, 163, 184, 0.25)', 1.5);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `bold 26px ${SANS}`;
  const captionLines = wrapLines(ctx, step.caption, CANVAS_W - 124, 4);
  const totalTextH = captionLines.length * 38;
  const startTextY = 1004 + (212 - totalTextH) / 2 + 28;
  captionLines.forEach((line, idx) => {
    ctx.fillText(line, CANVAS_W / 2, startTextY + idx * 38);
  });

  const trackX = 56;
  const trackY = 1242;
  const trackW = CANVAS_W - 112;
  fillRoundRect(ctx, trackX, trackY, trackW, 8, 4, 'rgba(148, 163, 184, 0.28)');
  fillRoundRect(ctx, trackX, trackY, Math.max(12, trackW * overallProgress), 8, 4, '#60A5FA');
  ctx.textAlign = 'left';
}

// CLI flags: --only=turnos-libres,notificaciones-perfil --audio-dir=/tmp/ppam-bake-audio
const args = process.argv.slice(2);
const onlyArg = args.find(a => a.startsWith('--only='));
const audioDirArg = args.find(a => a.startsWith('--audio-dir='));
const ONLY_IDS = onlyArg ? new Set(onlyArg.split('=')[1].split(',').filter(Boolean)) : null;
const CUSTOM_AUDIO_DIR = audioDirArg ? audioDirArg.split('=')[1] : null;

function getStepAudioPath(tutorialId, stepIndex, narration) {
  if (CUSTOM_AUDIO_DIR) {
    const simplePath = path.join(CUSTOM_AUDIO_DIR, `${tutorialId}-step-${stepIndex}.wav`);
    if (fs.existsSync(simplePath)) return simplePath;
  }
  const hash = crypto.createHash('sha256').update(`${VOICE}:${narration}`).digest('hex').slice(0, 10);
  const exact = path.join(AUDIO_DIR, `${tutorialId}-step-${stepIndex}-${VOICE.toLowerCase()}-${hash}.wav`);
  if (!fs.existsSync(exact)) {
    throw new Error(`Missing cached WAV file: ${exact}`);
  }
  return exact;
}

function probeDurationSec(filePath) {
  const out = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]).toString().trim();
  return parseFloat(out) || 6;
}

function renderTutorialVideo(tut) {
  return new Promise((resolve, reject) => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `ppam-bake-${tut.id}-`));
    try {
      const leadSec = 0.25;
      const tailSec = 0.65;
      const stepTimings = [];
      const paddedAudioPaths = [];

      let cursorSec = 0;
      for (let i = 0; i < tut.steps.length; i++) {
        const rawWav = getStepAudioPath(tut.id, i, tut.steps[i].narration);
        const rawDur = probeDurationSec(rawWav);
        const stepDur = Number((leadSec + rawDur + tailSec).toFixed(3));
        const paddedWav = path.join(workDir, `step-${i}.wav`);

        // Add subtle lead-in & breathing pause after each step's narration
        execFileSync('ffmpeg', [
          '-y', '-v', 'error',
          '-i', rawWav,
          '-af', `adelay=${Math.round(leadSec * 1000)}:all=1,apad=pad_dur=${tailSec}`,
          '-t', String(stepDur),
          '-ar', '44100',
          '-ac', '2',
          '-c:a', 'pcm_s16le',
          paddedWav,
        ]);

        paddedAudioPaths.push(paddedWav);
        stepTimings.push({
          stepIndex: i,
          startSec: Number(cursorSec.toFixed(2)),
          endSec: Number((cursorSec + stepDur).toFixed(2)),
          durationSec: stepDur,
        });
        cursorSec += stepDur;
      }

      // Concatenate padded step audio tracks seamlessly
      const concatTxt = path.join(workDir, 'audio_concat.txt');
      fs.writeFileSync(concatTxt, paddedAudioPaths.map(p => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
      const fullAudioPath = path.join(workDir, 'full_audio.wav');
      execFileSync('ffmpeg', [
        '-y', '-v', 'error',
        '-f', 'concat', '-safe', '0',
        '-i', concatTxt,
        '-c', 'copy',
        fullAudioPath,
      ]);

      const totalSec = cursorSec;
      const totalFrames = Math.ceil(totalSec * FPS);
      const outMp4 = path.join(VIDEO_DIR, `ppam-tutorial-${tut.id}.mp4`);
      const outPoster = path.join(VIDEO_DIR, `ppam-tutorial-${tut.id}-poster.jpg`);

      // Save crisp poster image from step 0 (t=0.65)
      const canvas = createCanvas(CANVAS_W, CANVAS_H);
      const ctx = canvas.getContext('2d');
      drawFrame(ctx, tut, 0, 0.65);
      fs.writeFileSync(outPoster, canvas.toBuffer('image/jpeg', 86));

      // Spawn ffmpeg reading raw RGBA frames from stdin + fullAudioPath
      const ff = spawn('ffmpeg', [
        '-y', '-v', 'error',
        '-f', 'rawvideo',
        '-pix_fmt', 'rgba',
        '-s', `${CANVAS_W}x${CANVAS_H}`,
        '-r', String(FPS),
        '-i', 'pipe:0',
        '-i', fullAudioPath,
        '-c:v', 'libx264',
        '-profile:v', 'high',
        '-level', '4.0',
        '-preset', 'medium',
        '-crf', '23',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-ar', '44100',
        '-ac', '2',
        '-movflags', '+faststart',
        '-shortest',
        outMp4,
      ], { stdio: ['pipe', 'inherit', 'pipe'] });

      let stderr = '';
      ff.stderr.on('data', d => { stderr += d.toString(); });
      ff.on('error', err => {
        fs.rmSync(workDir, { recursive: true, force: true });
        reject(err);
      });
      ff.on('close', code => {
        fs.rmSync(workDir, { recursive: true, force: true });
        if (code !== 0) {
          return reject(new Error(`ffmpeg exited ${code}: ${stderr}`));
        }
        const sizeBytes = fs.statSync(outMp4).size;
        resolve({
          id: tut.id,
          videoUrl: `public/tutorials/videos/ppam-tutorial-${tut.id}.mp4`,
          posterUrl: `public/tutorials/videos/ppam-tutorial-${tut.id}-poster.jpg`,
          durationSec: Number(totalSec.toFixed(2)),
          sizeBytes,
          steps: stepTimings,
        });
      });

      let frame = 0;
      function writeNext() {
        while (frame < totalFrames) {
          const tSec = frame / FPS;
          let stepIdx = stepTimings.length - 1;
          let stepP = 1;
          for (let i = 0; i < stepTimings.length; i++) {
            const st = stepTimings[i];
            if (tSec < st.endSec || i === stepTimings.length - 1) {
              stepIdx = i;
              stepP = clamp((tSec - st.startSec) / st.durationSec, 0, 1);
              break;
            }
          }
          drawFrame(ctx, tut, stepIdx, stepP);
          const rawBuf = Buffer.from(ctx.getImageData(0, 0, CANVAS_W, CANVAS_H).data.buffer);
          frame++;
          if (!ff.stdin.write(rawBuf)) {
            ff.stdin.once('drain', writeNext);
            return;
          }
        }
        ff.stdin.end();
      }
      writeNext();
    } catch (err) {
      fs.rmSync(workDir, { recursive: true, force: true });
      reject(err);
    }
  });
}

(async () => {
  const manifestPath = path.join(VIDEO_DIR, 'manifest.json');
  let manifest = { generatedAt: new Date().toISOString(), voice: VOICE, tutorials: {} };
  if (ONLY_IDS && fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (e) {}
  }
  manifest.generatedAt = new Date().toISOString();
  manifest.voice = VOICE;

  for (const tut of TUTORIALS) {
    if (ONLY_IDS && !ONLY_IDS.has(tut.id)) continue;
    process.stdout.write(`Rendering ${tut.id}... `);
    const info = await renderTutorialVideo(tut);
    manifest.tutorials[tut.id] = info;
    console.log(`DONE (${info.durationSec}s, ${(info.sizeBytes / (1024 * 1024)).toFixed(2)} MB)`);
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log('RENDER COMPLETE!');
})();
