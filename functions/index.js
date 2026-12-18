const functions = require('firebase-functions/v1');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');
admin.initializeApp();

const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
function formatSpanishDate(dateStr) {
    if (!dateStr) return "";
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parseInt(parts[2])} de ${months[parseInt(parts[1]) - 1]}`;
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getAsuncionDateAndTime(now = new Date()) {
    const dateFormatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Asuncion',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    const timeFormatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Asuncion',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    });
    const dateStr = dateFormatter.format(now);
    const timeParts = timeFormatter.format(now).split(':');
    const hour = (parseInt(timeParts[0], 10) || 0) % 24;
    const minute = parseInt(timeParts[1], 10) || 0;
    return { dateStr, hour, minute };
}

function addDaysToDateStr(dateStr, deltaDays) {
    const parts = String(dateStr || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(n => isNaN(n))) return dateStr;
    const utcMs = Date.UTC(parts[0], parts[1] - 1, parts[2] + (parseInt(deltaDays, 10) || 0));
    const dt = new Date(utcMs);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

async function isCallerAdmin(db, context) {
    if (!context || !context.auth) return false;
    const isMasterEmailAdmin = Boolean(
        context.auth.token &&
        context.auth.token.email &&
        !context.auth.token.email.endsWith('@ppam.app')
    );
    if (isMasterEmailAdmin) return true;
    const callerDoc = await db.collection('users').doc(context.auth.uid).get();
    return callerDoc.exists && callerDoc.data().role === 'admin';
}

let cachedEmailTransporter = null;
let cachedTransporterUser = null;
let cachedTransporterPass = null;
function getEmailTransporter() {
    const gmailEmail = process.env.GMAIL_EMAIL;
    const gmailPassword = process.env.GMAIL_PASSWORD;
    if (!gmailEmail || !gmailPassword) return null;
    if (cachedEmailTransporter && cachedTransporterUser === gmailEmail && cachedTransporterPass === gmailPassword) {
        return cachedEmailTransporter;
    }
    cachedTransporterUser = gmailEmail;
    cachedTransporterPass = gmailPassword;
    cachedEmailTransporter = nodemailer.createTransport({
        service: 'gmail',
        pool: true,
        maxConnections: 3,
        maxMessages: 100,
        auth: {
            user: gmailEmail,
            pass: gmailPassword
        }
    });
    return cachedEmailTransporter;
}

function collapseRepeatedDateClauses(sourceStr) {
    if (!sourceStr || typeof sourceStr !== 'string') return sourceStr;
    return sourceStr.replace(/(\s*\(el\s*(?:\{fecha\}|[^)]+)\))(?:\s*\(el\s*(?:\{fecha\}|[^)]+)\))+/gi, '$1');
}

function replaceTimePhraseSafely(sourceStr, replacementFn) {
    if (!sourceStr || typeof sourceStr !== 'string') return sourceStr;
    // Skip "de la mañana", "en la mañana", "por la mañana", "a la mañana", "esta mañana", "cada mañana" (morning, not tomorrow)
    const timePhraseRegex = /(?:(?:de|en|por|a|esta|cada)\s+la\s+mañana\b|esta\s+mañana\b|cada\s+mañana\b)|\b(?:en\s+\d+\s+d[íi]as(?:\s*\(el\s*(?:\{fecha\}|[^)]+)\))+|en\s+\d+\s+d[íi]as\b|mañana\b|hoy\b)/gi;
    return sourceStr.replace(timePhraseRegex, (match) => {
        if (/^(?:(?:de|en|por|a|esta|cada)\s+la\s+mañana|(?:esta|cada)\s+mañana)$/i.test(match)) {
            return match;
        }
        return replacementFn(match);
    });
}

// Helper function to filter out "Disponible" and falsy IDs
function getRealParticipantIds(participants) {
    if (!Array.isArray(participants)) return [];
    return participants.filter(uid => uid && uid !== 'Disponible');
}

// Helper function to extract all unique FCM tokens for a publisher (multi-device + legacy single token)
function getPublisherTokens(pubData) {
    if (!pubData) return [];
    const tokenSet = new Set();
    if (Array.isArray(pubData.fcmTokens)) {
        pubData.fcmTokens.forEach(t => {
            if (t && typeof t === 'string' && t.trim()) tokenSet.add(t.trim());
        });
    }
    if (pubData.fcmToken && typeof pubData.fcmToken === 'string' && pubData.fcmToken.trim()) {
        tokenSet.add(pubData.fcmToken.trim());
    }
    return Array.from(tokenSet);
}

// Helper to create an In-App Notification document in Firestore
async function createInAppNotification(uid, title, body, extra = {}) {
    if (!uid || uid === 'Disponible') return null;
    const db = admin.firestore();
    const payload = {
        publisherId: uid,
        title: title,
        body: body,
        type: extra.type || 'general',
        shiftId: extra.shiftId || null,
        read: false,
        createdAt: new Date().toISOString()
    };
    try {
        if (extra.dedupeKey) {
            const docRef = db.collection('notifications').doc(extra.dedupeKey);
            const snap = await docRef.get();
            if (!snap.exists) {
                await docRef.set(payload);
            }
        } else {
            await db.collection('notifications').add(payload);
        }
    } catch (err) {
        console.error(`[CEREBRO] ❌ Error guardando notificación in-app para ${uid}:`, err);
    }
}

// Helper to send Push to all registered devices of a publisher and prune only invalid tokens
async function sendPushToPublisher(uid, pubData, title, body) {
    const tokens = getPublisherTokens(pubData);
    if (tokens.length === 0) {
        console.log(`[CEREBRO] ⚠️ El publicador ${pubData.firstName || uid} no tiene tokens FCM registrados.`);
        return;
    }

    const db = admin.firestore();
    const sendTasks = tokens.map(token => {
        const message = {
            notification: { title: title, body: body },
            token: token,
            webpush: {
                notification: {
                    icon: 'https://ppam-enc.org/icon-512.png',
                    badge: 'https://ppam-enc.org/badge.png',
                    click_action: 'https://ppam-enc.org/'
                }
            }
        };

        return admin.messaging().send(message).then(() => {
            console.log(`[CEREBRO] ✅ Push enviado a ${pubData.firstName || uid}`);
        }).catch(async err => {
            console.error(`[CEREBRO] ❌ Error enviando Push a ${uid}:`, err.code || err.message);
            if (err.code === 'messaging/invalid-registration-token' || err.code === 'messaging/registration-token-not-registered') {
                console.log(`[CEREBRO] Limpiando token inactivo de ${uid}`);
                const remaining = tokens.filter(t => t !== token);
                const updatePayload = {
                    fcmTokens: admin.firestore.FieldValue.arrayRemove(token)
                };
                if (pubData.fcmToken === token) {
                    updatePayload.fcmToken = remaining.length > 0 ? remaining[remaining.length - 1] : admin.firestore.FieldValue.delete();
                }
                await db.collection('publishers').doc(uid).update(updatePayload).catch(e => console.error(e));
            }
        });
    });

    await Promise.all(sendTasks);
}

// Helper function to grab the names of the publishers
async function getPubNames(userIds) {
    const cleanIds = getRealParticipantIds(userIds);
    if (cleanIds.length === 0) return '';
    const db = admin.firestore();

    // Deduplicate user IDs to optimize fetching
    const uniqueUids = Array.from(new Set(cleanIds));

    // Bulk fetch all required publishers
    const refs = uniqueUids.map(uid => db.collection('publishers').doc(uid));
    const docs = await db.getAll(...refs);

    const names = [];
    for (const doc of docs) {
        if (doc.exists) {
            const data = doc.data();
            const fullName = `${data.firstName || ''} ${data.lastName || ''}`.trim() || 'Un publicador';
            names.push(fullName);
        }
    }
    return names.join(', ');
}

// Default scenarios (100% identical to original hardcoded values)
const DEFAULT_NOTIFICATION_SCENARIOS = {
    schedule_published: {
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: '¡Nuevo Programa Publicado! 📅',
        body: 'Se ha publicado el programa ({periodo}). Tienes {cantidad} {turnos_texto}. Ingresa a la aplicación para revisarlos.'
    },
    shift_assigned: {
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: '¡Nuevo Turno Asignado! 📅',
        body: 'Tienes un nuevo turno el {fecha} en {ubicacion} ({horario}).'
    },
    partner_joined: {
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: 'Nuevo compañero de turno 👋',
        body: '{companero} se ha unido a tu turno del {fecha} en {ubicacion}.'
    },
    shift_removed: {
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: 'Turno Modificado ⚠️',
        body: 'Ya no estás asignado al turno del {fecha} en {ubicacion}.'
    },
    partner_left: {
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: 'Cambio en tu turno ⚠️',
        body: '{companero} ya no está en tu turno del {fecha} en {ubicacion}.'
    },
    shift_deleted: {
        enabled: true,
        channels: { inApp: true, push: true, email: true },
        title: 'Turno Cancelado ❌',
        body: 'Tu turno del {fecha} en {ubicacion} ha sido eliminado del programa.'
    },
    daily_reminder: {
        enabled: true,
        daysBefore: 1,
        sendHour: 8,
        channels: { inApp: true, push: true, email: true },
        title: 'Recordatorio de Turno 📅',
        body: 'Hola {nombre}, recuerda que tienes un turno mañana en {ubicacion} ({horario}).'
    },
    report_reminder: {
        enabled: true,
        timingMode: 'same_day',
        delayMinutes: 30,
        daysAfter: 1,
        sendHour: 9,
        channels: { inApp: true, push: true, email: true },
        title: '📝 ¡Recuerda tu Informe de Turno!',
        body: 'Esperamos que hayas tenido un excelente turno en {ubicacion} ({horario}). Cuando puedas, por favor entra a la aplicación para completar tu breve informe de turno.'
    }
};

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

function plainTextToWelcomeHtml(plainBody) {
    if (!plainBody || typeof plainBody !== 'string') return '';
    return plainBody
        .split(/\r?\n\r?\n+/)
        .map(para => `<p>${escapeHtml(para).replace(/\r?\n/g, '<br>')}</p>`)
        .join('');
}

async function getWelcomeEmailConfig(db) {
    const fallback = {
        enabled: DEFAULT_WELCOME_EMAIL.enabled,
        subject: DEFAULT_WELCOME_EMAIL.subject,
        bodyHtml: DEFAULT_WELCOME_EMAIL.bodyHtml
    };
    try {
        const snap = await db.collection('settings').doc('welcome_email').get();
        if (!snap.exists) return fallback;
        const data = snap.data() || {};
        const subject = (typeof data.subject === 'string' && data.subject.trim())
            ? data.subject.trim()
            : fallback.subject;
        let bodyHtml = fallback.bodyHtml;
        if (typeof data.bodyHtml === 'string' && data.bodyHtml.trim()) {
            bodyHtml = data.bodyHtml;
        } else if (typeof data.body === 'string' && data.body.trim()) {
            bodyHtml = plainTextToWelcomeHtml(data.body);
        }
        return {
            enabled: typeof data.enabled === 'boolean' ? data.enabled : fallback.enabled,
            subject,
            bodyHtml
        };
    } catch (err) {
        console.warn('[CEREBRO] Usando plantilla de bienvenida por defecto:', err.message);
        return fallback;
    }
}

function getWelcomeTemplateVars(vars = {}) {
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

function renderWelcomePlainTemplate(templateStr, vars = {}) {
    if (!templateStr || typeof templateStr !== 'string') return '';
    const v = getWelcomeTemplateVars(vars);
    return templateStr
        .replace(/\{nombre_completo\}/gi, v.nombre_completo)
        .replace(/\{nombre\}/gi, v.nombre)
        .replace(/\{apellido\}/gi, v.apellido)
        .replace(/\{usuario\}/gi, v.usuario)
        .replace(/\{contrasena\}/gi, v.contrasena)
        .replace(/\{app_url\}/gi, v.app_url)
        .replace(/\{tutoriales_url\}/gi, v.tutoriales_url);
}

const WELCOME_ALLOWED_TAGS = new Set([
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
    'span', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3',
    'div', 'blockquote', 'hr'
]);

const WELCOME_ALLOWED_STYLE_PROPS = new Set([
    'color', 'background-color', 'font-size', 'font-weight',
    'font-style', 'text-decoration', 'text-align'
]);

function filterWelcomeStyleDeclarations(styleRaw) {
    if (!styleRaw || typeof styleRaw !== 'string') return [];
    const safeDecls = [];
    styleRaw.split(';').forEach(part => {
        const colonIdx = part.indexOf(':');
        if (colonIdx <= 0) return;
        const prop = part.slice(0, colonIdx).trim().toLowerCase();
        const val = part.slice(colonIdx + 1).trim();
        if (!WELCOME_ALLOWED_STYLE_PROPS.has(prop) || !val) return;
        if (/(?:url\s*\(|expression\s*\(|javascript:|vbscript:|data:|[<>])/i.test(val)) return;
        safeDecls.push(`${prop}: ${val}`);
    });
    return safeDecls;
}

function sanitizeAndInlineWelcomeHtml(rawHtml) {
    if (!rawHtml || typeof rawHtml !== 'string') return '';
    let cleaned = rawHtml
        .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
        .replace(/<(script|style|iframe|object|embed)\b[^>]*\/?>/gi, '');

    return cleaned.replace(/<\/?([a-zA-Z0-9]+)(\s[^>]*)?\/?>/g, (fullMatch, rawTag, rawAttrs = '') => {
        const tag = rawTag.toLowerCase();
        if (!WELCOME_ALLOWED_TAGS.has(tag)) return '';
        const isClosing = fullMatch.startsWith('</');
        if (isClosing) return `</${tag}>`;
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
            styles.push(...filterWelcomeStyleDeclarations(existingStyle));
        }

        let extraAttrs = '';
        if (tag === 'a') {
            const hrefMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
            const rawHref = hrefMatch ? (hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || '').trim() : '';
            const isSafeHref = /^(?:https?:\/\/|mailto:)/i.test(rawHref) ||
                /^\{(?:app_url|tutoriales_url)\}$/i.test(rawHref);
            const safeHref = isSafeHref ? escapeHtml(rawHref) : WELCOME_APP_URL;
            extraAttrs += ` href="${safeHref}" target="_blank" rel="noopener noreferrer"`;
        }

        const styleAttr = styles.length > 0 ? ` style="${escapeHtml(styles.join('; '))}"` : '';
        return `<${tag}${extraAttrs}${styleAttr}>`;
    });
}

function renderWelcomeHtmlBody(rawBodyHtml, vars = {}) {
    const v = getWelcomeTemplateVars(vars);
    let html = sanitizeAndInlineWelcomeHtml(rawBodyHtml);

    // 1. Replace URL placeholders inside href="..." attributes without double-wrapping <a>
    html = html.replace(/href="([^"]*)"/gi, (m, hrefVal) => {
        const updated = hrefVal
            .replace(/\{app_url\}/gi, v.app_url)
            .replace(/\{tutoriales_url\}/gi, v.tutoriales_url);
        return `href="${updated}"`;
    });

    // 2. Replace remaining bare URL placeholders with clickable links
    const appLink = `<a href="${v.app_url}" target="_blank" rel="noopener noreferrer" style="color: #5d7aa9; font-weight: 600; text-decoration: underline;">${v.app_url}</a>`;
    const tutLink = `<a href="${v.tutoriales_url}" target="_blank" rel="noopener noreferrer" style="color: #5d7aa9; font-weight: 600; text-decoration: underline;">${v.tutoriales_url}</a>`;

    html = html
        .replace(/\{app_url\}/gi, appLink)
        .replace(/\{tutoriales_url\}/gi, tutLink)
        .replace(/\{nombre_completo\}/gi, escapeHtml(v.nombre_completo))
        .replace(/\{nombre\}/gi, escapeHtml(v.nombre))
        .replace(/\{apellido\}/gi, escapeHtml(v.apellido))
        .replace(/\{usuario\}/gi, escapeHtml(v.usuario))
        .replace(/\{contrasena\}/gi, escapeHtml(v.contrasena));

    return html;
}

function decodeBasicHtmlEntities(str) {
    return String(str || '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'");
}

function htmlToPlainText(html) {
    if (!html || typeof html !== 'string') return '';
    let text = html;
    text = text.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => {
        let idx = 1;
        return '\n' + inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, item) => `${idx++}. ${item}\n`) + '\n';
    });
    text = text.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) => {
        return '\n' + inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, item) => `• ${item}\n`) + '\n';
    });
    text = text
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(?:p|div|h1|h2|h3|blockquote|li)>/gi, '\n')
        .replace(/<(?:p|div|h1|h2|h3|blockquote)\b[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, '');
    text = decodeBasicHtmlEntities(text);
    return text
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function buildWelcomeEmailHtml(renderedBodyHtml) {
    return `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px; background-color: #ffffff;">
            <table role="presentation" style="width: 100%; border-collapse: collapse; border-bottom: 2px solid #eee; margin-bottom: 18px;">
                <tr>
                    <td style="width: 58px; padding-bottom: 12px; vertical-align: middle;">
                        <img src="${WELCOME_LOGO_URL}" alt="PPAM Encarnación" width="48" height="48" style="display: block; border-radius: 10px; border: 0;">
                    </td>
                    <td style="padding-bottom: 12px; vertical-align: middle;">
                        <h2 style="margin: 0; color: #5d7aa9; font-size: 22px; line-height: 1.2;">PPAM Encarnación</h2>
                        <p style="margin: 3px 0 0 0; font-size: 13px; color: #6b7a90;">Programa de Predicación Pública</p>
                    </td>
                </tr>
            </table>
            <div style="font-size: 15px; color: #333333; line-height: 1.6;">
                ${renderedBodyHtml}
            </div>
            <div style="text-align: center; margin-top: 24px;">
                <a href="${WELCOME_APP_URL}" style="background-color: #5d7aa9; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block; margin: 4px 6px;">Ir a la Aplicación</a>
                <a href="${WELCOME_TUTORIALS_URL}" style="background-color: #f0f4f8; color: #5d7aa9; border: 1px solid #cdddf7; padding: 11px 20px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block; margin: 4px 6px;">Ver Video Tutoriales</a>
            </div>
            <p style="font-size: 12px; color: #999999; margin-top: 28px; text-align: center;">Este es un mensaje automático del sistema PPAM Encarnación. Por favor no responda a este correo.</p>
        </div>
    `;
}

function getCuandoPhraseForDaysBefore(daysBefore, formattedDate = '') {
    const parsed = parseInt(daysBefore, 10);
    const days = !isNaN(parsed) ? parsed : 1;
    if (days === 0) return 'hoy';
    if (days === 1) return 'mañana';
    return formattedDate ? `en ${days} días (el ${formattedDate})` : `en ${days} días`;
}

async function getNotificationScenarios() {
    const db = admin.firestore();
    let savedScenarios = {};
    try {
        const snap = await db.collection('settings').doc('notifications').get();
        if (snap.exists && snap.data() && snap.data().scenarios) {
            savedScenarios = snap.data().scenarios;
        }
    } catch (e) {
        console.warn('[CEREBRO] Usando configuración de notificaciones por defecto:', e.message);
    }

    const result = {};
    for (const key of Object.keys(DEFAULT_NOTIFICATION_SCENARIOS)) {
        const def = DEFAULT_NOTIFICATION_SCENARIOS[key];
        const saved = savedScenarios[key] || {};
        result[key] = {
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
            result[key].daysBefore = !isNaN(parsedDays) && parsedDays >= 0 && parsedDays <= 14 ? parsedDays : def.daysBefore;
        }
        if (def.sendHour !== undefined) {
            const parsedHour = parseInt(saved.sendHour, 10);
            result[key].sendHour = !isNaN(parsedHour) && parsedHour >= 0 && parsedHour <= 23 ? parsedHour : def.sendHour;
        }
        if (def.timingMode !== undefined) {
            result[key].timingMode = saved.timingMode === 'next_days' ? 'next_days' : 'same_day';
        }
        if (def.delayMinutes !== undefined) {
            const parsedDelay = parseInt(saved.delayMinutes, 10);
            result[key].delayMinutes = !isNaN(parsedDelay) && parsedDelay >= 5 && parsedDelay <= 720 ? parsedDelay : def.delayMinutes;
        }
        if (def.daysAfter !== undefined) {
            const parsedAfter = parseInt(saved.daysAfter, 10);
            result[key].daysAfter = !isNaN(parsedAfter) && parsedAfter >= 1 && parsedAfter <= 7 ? parsedAfter : def.daysAfter;
        }
    }
    return result;
}

function renderTemplate(templateStr, vars = {}, options = {}) {
    if (!templateStr || typeof templateStr !== 'string') return '';
    const fechaVal = vars.fecha || '';
    const cuandoVal = vars.cuando || (options.daysBefore !== undefined ? getCuandoPhraseForDaysBefore(options.daysBefore, fechaVal) : 'mañana');

    let sourceStr = collapseRepeatedDateClauses(templateStr);
    if (options.adaptManana && options.daysBefore !== undefined && parseInt(options.daysBefore, 10) !== 1) {
        sourceStr = replaceTimePhraseSafely(sourceStr, (match) => {
            const isCap = match[0] === match[0].toUpperCase() && match[0] !== match[0].toLowerCase();
            if (!isCap) return cuandoVal;
            return cuandoVal.charAt(0).toUpperCase() + cuandoVal.slice(1);
        });
    }

    return sourceStr
        .replace(/\{nombre\}/gi, vars.nombre || 'hermano(a)')
        .replace(/\{cuando\}/gi, cuandoVal)
        .replace(/\{ubicacion\}/gi, vars.ubicacion || 'Local')
        .replace(/\{fecha\}/gi, fechaVal)
        .replace(/\{horario\}/gi, vars.horario || '')
        .replace(/\{companero\}/gi, vars.companero || 'Un publicador')
        .replace(/\{periodo\}/gi, vars.periodo || 'el nuevo periodo')
        .replace(/\{cantidad\}/gi, vars.cantidad !== undefined ? String(vars.cantidad) : '1')
        .replace(/\{turnos_texto\}/gi, vars.turnos_texto || 'turnos asignados');
}

exports.notifyShiftChanges = functions.firestore
    .document('shifts/{shiftId}')
    .onWrite(async (change, context) => {
        const shiftId = context.params.shiftId;
        console.log(`[CEREBRO] Detectado un cambio en el turno: ${shiftId}`);

        if (!change.after.exists) {
            console.log("[CEREBRO] Turno eliminado.");
            const data = change.before.data() || {};
            if (data.suppressBulkNotification) {
                return null;
            }
            const scenarios = await getNotificationScenarios();
            const delScen = scenarios.shift_deleted;
            if (!delScen || delScen.enabled === false) {
                return null;
            }
            const realBefore = getRealParticipantIds(data.participants);
            return notifyUsers(
                realBefore,
                delScen.title,
                delScen.body,
                {
                    type: 'shift_deleted',
                    shiftId,
                    channels: delScen.channels,
                    templateVars: {
                        fecha: formatSpanishDate(data.date),
                        ubicacion: data.location || '',
                        horario: data.time || ''
                    }
                }
            );
        }

        const afterData = change.after.data() || {};
        const beforeData = change.before.exists ? (change.before.data() || {}) : { participants: [] };

        // Prevent notification spam when publishing a full schedule from the draft workbench
        if (afterData.bulkPublishStamp && afterData.bulkPublishStamp !== beforeData.bulkPublishStamp) {
            console.log(`[CEREBRO] Turno ${shiftId} guardado mediante publicación masiva de programa. Omitiendo alerta individual.`);
            return null;
        }

        // Ignore updates that only set reportReminderSent
        if (change.before.exists && afterData.reportReminderSent !== beforeData.reportReminderSent) {
            const beforeReal = getRealParticipantIds(beforeData.participants);
            const afterReal = getRealParticipantIds(afterData.participants);
            if (beforeReal.length === afterReal.length && beforeReal.every(id => afterReal.includes(id))) {
                return null;
            }
        }

        const beforeParticipants = getRealParticipantIds(beforeData.participants);
        const afterParticipants = getRealParticipantIds(afterData.participants);
        const actorPubId = afterData.lastModifiedByPubId || null;

        console.log(`[CEREBRO] Participantes reales Antes: ${beforeParticipants.length}, Ahora: ${afterParticipants.length}`);

        // Calculate who was added, removed, and who stayed
        const added = afterParticipants.filter(uid => !beforeParticipants.includes(uid));
        const removed = beforeParticipants.filter(uid => !afterParticipants.includes(uid));
        const kept = afterParticipants.filter(uid => beforeParticipants.includes(uid)); // The remaining partners

        if (added.length === 0 && removed.length === 0) {
            console.log("[CEREBRO] Nadie fue agregado ni removido. Ignorando.");
            return null;
        }

        const scenarios = await getNotificationScenarios();
        const promises = [];

        // 1. Handle New Additions
        if (added.length > 0) {
            const addedToNotify = actorPubId ? added.filter(uid => uid !== actorPubId) : added;
            const assignScen = scenarios.shift_assigned;
            if (addedToNotify.length > 0 && assignScen && assignScen.enabled !== false) {
                console.log(`[CEREBRO] Notificando a ${addedToNotify.length} nuevos asignados.`);
                promises.push(notifyUsers(
                    addedToNotify,
                    assignScen.title,
                    assignScen.body,
                    {
                        type: 'shift_assigned',
                        shiftId,
                        channels: assignScen.channels,
                        templateVars: {
                            fecha: formatSpanishDate(afterData.date),
                            ubicacion: afterData.location || '',
                            horario: afterData.time || ''
                        }
                    }
                ));
            }

            // Notify the partners who were already there
            const keptToNotify = actorPubId ? kept.filter(uid => uid !== actorPubId) : kept;
            const joinedScen = scenarios.partner_joined;
            if (keptToNotify.length > 0 && joinedScen && joinedScen.enabled !== false) {
                const addedNames = await getPubNames(added);
                if (addedNames) {
                    promises.push(notifyUsers(
                        keptToNotify,
                        joinedScen.title,
                        joinedScen.body,
                        {
                            type: 'partner_joined',
                            shiftId,
                            channels: joinedScen.channels,
                            templateVars: {
                                companero: addedNames,
                                fecha: formatSpanishDate(afterData.date),
                                ubicacion: afterData.location || '',
                                horario: afterData.time || ''
                            }
                        }
                    ));
                }
            }
        }

        // 2. Handle Removals
        if (removed.length > 0) {
            const removedToNotify = actorPubId ? removed.filter(uid => uid !== actorPubId) : removed;
            const removedScen = scenarios.shift_removed;
            if (removedToNotify.length > 0 && removedScen && removedScen.enabled !== false) {
                console.log(`[CEREBRO] Notificando a ${removedToNotify.length} removidos.`);
                promises.push(notifyUsers(
                    removedToNotify,
                    removedScen.title,
                    removedScen.body,
                    {
                        type: 'shift_removed',
                        shiftId,
                        channels: removedScen.channels,
                        templateVars: {
                            fecha: formatSpanishDate(beforeData.date),
                            ubicacion: beforeData.location || '',
                            horario: beforeData.time || ''
                        }
                    }
                ));
            }

            // Notify the partners left behind
            const keptToNotify = actorPubId ? kept.filter(uid => uid !== actorPubId) : kept;
            const leftScen = scenarios.partner_left;
            if (keptToNotify.length > 0 && leftScen && leftScen.enabled !== false) {
                const removedNames = await getPubNames(removed);
                if (removedNames) {
                    promises.push(notifyUsers(
                        keptToNotify,
                        leftScen.title,
                        leftScen.body,
                        {
                            type: 'partner_left',
                            shiftId,
                            channels: leftScen.channels,
                            templateVars: {
                                companero: removedNames,
                                fecha: formatSpanishDate(afterData.date),
                                ubicacion: afterData.location || '',
                                horario: afterData.time || ''
                            }
                        }
                    ));
                }
            }
        }

        return Promise.all(promises);
    });

async function sendEmailNotification(email, title, body) {
    const gmailEmail = process.env.GMAIL_EMAIL;
    const transporter = getEmailTransporter();

    if (!transporter || !gmailEmail) {
        console.log("[CEREBRO] ⚠️ Credenciales de Gmail no configuradas en variables de entorno. Omitiendo email.");
        return;
    }

    const safeBodyHtml = escapeHtml(body).replace(/\r?\n/g, '<br>');

    const mailOptions = {
        from: `"PPAM Encarnación" <${gmailEmail}>`,
        to: email,
        subject: title,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
                <h2 style="color: #5d7aa9; border-bottom: 2px solid #eee; padding-bottom: 10px;">PPAM Encarnación</h2>
                <p style="font-size: 16px; color: #333; line-height: 1.5;">${safeBodyHtml}</p>
                <br>
                <div style="text-align: center; margin-top: 20px;">
                    <a href="https://ppam-enc.org/" style="background-color: #5d7aa9; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">Ir a la Aplicación</a>
                </div>
                <p style="font-size: 12px; color: #999; margin-top: 30px; text-align: center;">Este es un mensaje automático del generador de turnos PPAM. Por favor no responda a este correo.</p>
            </div>
        `
    };

    try {
        await transporter.sendMail(mailOptions);
        console.log(`[CEREBRO] ✅ Email enviado con éxito a: ${email}`);
    } catch (error) {
        console.error(`[CEREBRO] ❌ Error enviando email a ${email}:`, error);
    }
}

async function notifyUsers(userIds, titleTemplate, bodyTemplate, extra = {}) {
    const cleanIds = getRealParticipantIds(userIds);
    if (cleanIds.length === 0) return null;
    const db = admin.firestore();

    const channels = extra.channels || { inApp: true, push: true, email: true };
    const allowInApp = channels.inApp !== false && !extra.skipInApp;
    const allowPush = channels.push !== false;
    const allowEmail = channels.email !== false;

    // Deduplicate user IDs to optimize fetching
    const uniqueUids = Array.from(new Set(cleanIds));

    // Bulk fetch all required publishers
    const refs = uniqueUids.map(uid => db.collection('publishers').doc(uid));
    const docs = await db.getAll(...refs);

    const promises = [];

    for (const pubDoc of docs) {
        if (pubDoc.exists) {
            const pubData = pubDoc.data();
            const uid = pubDoc.id;

            const vars = {
                ...(extra.templateVars || {}),
                nombre: pubData.firstName || 'hermano(a)'
            };
            const title = renderTemplate(titleTemplate, vars);
            const body = renderTemplate(bodyTemplate, vars);

            // 1. Save In-App Notification in Firestore
            if (allowInApp) {
                promises.push(createInAppNotification(uid, title, body, extra));
            }

            // 2. Send Push to all registered devices for this publisher
            if (allowPush) {
                promises.push(sendPushToPublisher(uid, pubData, title, body));
            }

            // 3. Send Email if enabled (or if forceEmailIfPresent is set for manual broadcasts)
            if (allowEmail && pubData.notificationEmail && (pubData.emailNotificationsEnabled || extra.forceEmailIfPresent)) {
                console.log(`[CEREBRO] Enviando Email a: ${pubData.firstName} (${pubData.notificationEmail})`);
                promises.push(sendEmailNotification(pubData.notificationEmail, title, body));
            }
        }
    }
    return Promise.all(promises);
}

// Consolidated notification when an Admin publishes a batch schedule from the Workbench
exports.notifySchedulePublished = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Debe iniciar sesión.');
    }
    const db = admin.firestore();
    if (!(await isCallerAdmin(db, context))) {
        throw new functions.https.HttpsError('permission-denied', 'Solo administradores pueden enviar avisos de publicación.');
    }

    const summaries = Array.isArray(data.summaries) ? data.summaries : [];
    const periodLabel = data.periodLabel || 'el nuevo periodo';
    if (summaries.length === 0) {
        return { success: true, notified: 0 };
    }

    const scenarios = await getNotificationScenarios();
    const schedScen = scenarios.schedule_published;
    if (!schedScen || schedScen.enabled === false) {
        return { success: true, notified: 0, skipped: true };
    }

    const tasks = summaries.map(item => {
        if (!item || !item.publisherId || !item.shiftCount) return Promise.resolve();
        const count = parseInt(item.shiftCount, 10) || 1;
        const turnosTexto = count === 1 ? 'turno asignado' : 'turnos asignados';
        return notifyUsers([item.publisherId], schedScen.title, schedScen.body, {
            type: 'schedule_published',
            channels: schedScen.channels,
            skipInApp: Boolean(item.inAppCreatedByClient),
            templateVars: {
                periodo: periodLabel,
                cantidad: String(count),
                turnos_texto: turnosTexto
            }
        });
    });

    await Promise.all(tasks);
    return { success: true, notified: summaries.length };
});

// On-Demand Custom Broadcast Notification from Admin Notification Command Center
exports.sendCustomNotification = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Debe iniciar sesión.');
    }
    const db = admin.firestore();
    if (!(await isCallerAdmin(db, context))) {
        throw new functions.https.HttpsError('permission-denied', 'Solo administradores pueden enviar notificaciones personalizadas.');
    }

    const recipientIds = Array.isArray(data.recipientIds) ? data.recipientIds : [];
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    const body = typeof data.body === 'string' ? data.body.trim() : '';
    const channels = data.channels || { inApp: true, push: true, email: true };

    if (recipientIds.length === 0 || !title || !body) {
        throw new functions.https.HttpsError('invalid-argument', 'Destinatarios, título y mensaje son obligatorios.');
    }

    await notifyUsers(recipientIds, title, body, {
        type: 'admin_broadcast',
        channels: channels,
        skipInApp: Boolean(data.inAppCreatedByClient),
        forceEmailIfPresent: data.respectEmailOptOut ? false : Boolean(channels.email)
    });

    return { success: true, notified: recipientIds.length };
});

// Send Welcome Email when a new publisher / user account is created (or test from Admin)
exports.sendWelcomeEmail = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Debe iniciar sesión.');
    }
    const db = admin.firestore();
    if (!(await isCallerAdmin(db, context))) {
        throw new functions.https.HttpsError('permission-denied', 'Solo administradores pueden enviar correos de bienvenida.');
    }

    const payload = data || {};
    const recipientEmail = typeof payload.recipientEmail === 'string' ? payload.recipientEmail.trim() : '';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!recipientEmail || !emailRegex.test(recipientEmail)) {
        throw new functions.https.HttpsError('invalid-argument', 'Correo electrónico de destinatario inválido.');
    }

    const isTest = Boolean(payload.isTest);
    const config = await getWelcomeEmailConfig(db);

    if (!config.enabled && !isTest) {
        return { success: true, sent: false, skipped: true, reason: 'disabled' };
    }

    const gmailEmail = process.env.GMAIL_EMAIL;
    const transporter = getEmailTransporter();
    if (!transporter || !gmailEmail) {
        console.log('[CEREBRO] ⚠️ Credenciales de Gmail no configuradas. Omitiendo correo de bienvenida.');
        return { success: false, sent: false, reason: 'email_not_configured' };
    }

    const rawSubject = (isTest && typeof payload.customSubject === 'string' && payload.customSubject.trim())
        ? payload.customSubject.trim()
        : config.subject;
    let rawBodyHtml = config.bodyHtml;
    if (isTest) {
        if (typeof payload.customBodyHtml === 'string' && payload.customBodyHtml.trim()) {
            rawBodyHtml = payload.customBodyHtml;
        } else if (typeof payload.customBody === 'string' && payload.customBody.trim()) {
            rawBodyHtml = plainTextToWelcomeHtml(payload.customBody);
        }
    }

    const vars = {
        firstName: payload.firstName,
        lastName: payload.lastName,
        username: payload.username,
        password: payload.password
    };

    const subject = renderWelcomePlainTemplate(rawSubject, vars) || DEFAULT_WELCOME_EMAIL.subject;
    const renderedBodyHtml = renderWelcomeHtmlBody(rawBodyHtml, vars);
    const emailHtml = buildWelcomeEmailHtml(renderedBodyHtml);
    const plainText = htmlToPlainText(renderedBodyHtml);

    try {
        await transporter.sendMail({
            from: `"PPAM Encarnación" <${gmailEmail}>`,
            to: recipientEmail,
            subject: subject,
            text: plainText,
            html: emailHtml
        });
        console.log(`[CEREBRO] ✅ Correo de bienvenida${isTest ? ' (PRUEBA)' : ''} enviado a ${recipientEmail} (pubId: ${payload.publisherId || 'n/a'})`);
        return { success: true, sent: true, to: recipientEmail };
    } catch (error) {
        console.error(`[CEREBRO] ❌ Error enviando correo de bienvenida a ${recipientEmail}:`, error.message);
        return { success: false, sent: false, reason: 'send_failed', error: error.message };
    }
});

async function commitUpdatesInChunks(db, docs, payload) {
    if (!docs || docs.length === 0) return;
    const chunks = [];
    let batch = db.batch();
    let count = 0;
    docs.forEach(doc => {
        batch.update(doc.ref, payload);
        count++;
        if (count >= 450) {
            chunks.push(batch.commit());
            batch = db.batch();
            count = 0;
        }
    });
    if (count > 0) {
        chunks.push(batch.commit());
    }
    await Promise.all(chunks);
}

exports.updateShiftLocations = functions.firestore
    .document('locations/{locationId}')
    .onUpdate(async (change, context) => {
        const beforeData = change.before.data();
        const afterData = change.after.data();

        // Check if the name field actually changed
        if (beforeData.name === afterData.name) {
            return null;
        }

        console.log(`[CEREBRO] Ubicación ${context.params.locationId} cambió de nombre: ${beforeData.name} -> ${afterData.name}`);

        const db = admin.firestore();
        const { dateStr: todayStr } = getAsuncionDateAndTime();

        // Find all future shifts and pending drafts that belong to this location
        const [shiftsSnap, draftsSnap] = await Promise.all([
            db.collection('shifts')
                .where('locationId', '==', context.params.locationId)
                .where('date', '>=', todayStr)
                .get(),
            db.collection('draft_shifts')
                .where('locationId', '==', context.params.locationId)
                .get()
        ]);

        if (shiftsSnap.empty && draftsSnap.empty) {
            console.log(`[CEREBRO] No se encontraron turnos futuros ni borradores para actualizar.`);
            return null;
        }

        console.log(`[CEREBRO] Actualizando ${shiftsSnap.size} turnos futuros y ${draftsSnap.size} borradores con el nuevo nombre.`);

        await Promise.all([
            commitUpdatesInChunks(db, shiftsSnap.docs, { location: afterData.name }),
            commitUpdatesInChunks(db, draftsSnap.docs, { location: afterData.name })
        ]);

        console.log(`[CEREBRO] ✅ Nombres de ubicación actualizados en todos los turnos futuros y borradores.`);
        return null;
    });

exports.sendDailyReminders = onSchedule({
    schedule: "0 * * * *",
    timeZone: "America/Asuncion",
    timeoutSeconds: 300
}, async (event) => {
    const db = admin.firestore();
    const now = new Date();
    const { dateStr: todayStr, hour: currentAsuncionHour } = getAsuncionDateAndTime(now);

    const scenarios = await getNotificationScenarios();
    const dailyScen = scenarios.daily_reminder;
    if (!dailyScen || dailyScen.enabled === false) {
        return null;
    }

    const configuredHour = typeof dailyScen.sendHour === 'number' ? dailyScen.sendHour : 8;
    const daysBefore = typeof dailyScen.daysBefore === 'number' ? dailyScen.daysBefore : 1;
    if (currentAsuncionHour !== configuredHour) {
        return null;
    }

    // 1. Calculate Target Shift Date in Asuncion Timezone (today + daysBefore)
    const targetDateStr = addDaysToDateStr(todayStr, daysBefore);

    console.log(`[CEREBRO] Ejecutando recordatorios para el día: ${targetDateStr} (Días antes: ${daysBefore}, Hora configurada: ${configuredHour}:00)`);

    // 2. Query Shifts for targetDateStr
    const shiftsRef = db.collection('shifts');
    const snapshot = await shiftsRef.where('date', '==', targetDateStr).get();

    if (snapshot.empty) {
        console.log(`[CEREBRO] No hay turnos programados para ${targetDateStr}.`);
        return null;
    }

    console.log(`[CEREBRO] Encontrados ${snapshot.size} turnos para ${targetDateStr}.`);

    const emailPromises = [];
    const pushPromises = [];
    const shiftMarkPromises = [];
    const allowInApp = !dailyScen.channels || dailyScen.channels.inApp !== false;
    const allowPush = !dailyScen.channels || dailyScen.channels.push !== false;
    const allowEmail = !dailyScen.channels || dailyScen.channels.email !== false;

    // Configure shared pooled Email Transporter
    const gmailEmail = process.env.GMAIL_EMAIL;
    const transporter = allowEmail ? getEmailTransporter() : null;
    if (allowEmail && !transporter) {
        console.log("[CEREBRO] ⚠️ Credenciales de Gmail no configuradas en variables de entorno. Omitiendo recordatorios por email.");
    }

    // Batch-fetch all unique publishers across all shifts
    const allUids = new Set();
    snapshot.docs.forEach(doc => {
        getRealParticipantIds(doc.data().participants).forEach(uid => allUids.add(uid));
    });
    const publisherMap = {};
    if (allUids.size > 0) {
        const pubRefs = Array.from(allUids).map(uid => db.collection('publishers').doc(uid));
        const pubDocs = await db.getAll(...pubRefs);
        pubDocs.forEach(d => {
            if (d.exists) publisherMap[d.id] = d.data();
        });
    }

    const formattedTargetDate = formatSpanishDate(targetDateStr);
    const cuandoPhrase = getCuandoPhraseForDaysBefore(daysBefore, formattedTargetDate);
    const renderOpts = { adaptManana: true, daysBefore };

    for (const doc of snapshot.docs) {
        const shiftData = doc.data() || {};
        const participants = getRealParticipantIds(shiftData.participants);
        const sentMap = (shiftData.dailyRemindersSent && typeof shiftData.dailyRemindersSent === 'object')
            ? shiftData.dailyRemindersSent
            : {};
        const newlySentUpdate = {};

        for (const uid of participants) {
            const userData = publisherMap[uid];
            if (!userData) continue;

            const sentKey = `${uid}_${daysBefore}d`;
            const dedupeKey = `daily_reminder_${doc.id}_${uid}_${daysBefore}d`;
            if (sentMap[sentKey]) {
                continue;
            }
            if (allowInApp) {
                const existingNotifSnap = await db.collection('notifications').doc(dedupeKey).get();
                if (existingNotifSnap.exists) {
                    newlySentUpdate[`dailyRemindersSent.${sentKey}`] = true;
                    continue;
                }
            }

            const locationName = shiftData.location || 'Local';
            const timeSlot = shiftData.time || '--:-- a --:--';

            const vars = {
                nombre: userData.firstName || 'hermano(a)',
                cuando: cuandoPhrase,
                ubicacion: locationName,
                horario: timeSlot,
                fecha: formattedTargetDate
            };

            const title = renderTemplate(dailyScen.title, vars, renderOpts);
            const body = renderTemplate(dailyScen.body, vars, renderOpts);

            // 0. In-App Notification
            if (allowInApp) {
                pushPromises.push(
                    createInAppNotification(uid, title, body, {
                        type: 'daily_reminder',
                        shiftId: doc.id,
                        dedupeKey
                    })
                );
            }

            // 1. Push Notification (all devices)
            if (allowPush) {
                pushPromises.push(sendPushToPublisher(uid, userData, title, body));
            }

            // 2. Email Notification
            if (allowEmail && transporter && userData.emailNotificationsEnabled && userData.notificationEmail) {
                const dateTableLabel = daysBefore === 0
                    ? `Hoy (${formattedTargetDate})`
                    : (daysBefore === 1 ? `Mañana (${formattedTargetDate})` : `${formattedTargetDate} (en ${daysBefore} días)`);

                const safeTitle = escapeHtml(title);
                const safeFirstName = escapeHtml(userData.firstName || 'hermano(a)');
                const safeBody = escapeHtml(body).replace(/\r?\n/g, '<br>');
                const safeLocation = escapeHtml(locationName);
                const safeTimeSlot = escapeHtml(timeSlot);
                const safeDateTableLabel = escapeHtml(dateTableLabel);
                const bodyHasGreeting = /^\s*¡?\s*hola\b/i.test(body || '');
                const greetingParagraph = bodyHasGreeting ? '' : `<p>Hola <strong>${safeFirstName}</strong>,</p>`;

                const emailHtml = `
                <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #f4f4f4; border-radius: 5px;">
                  <h2 style="color: #333;">${safeTitle}</h2>
                  ${greetingParagraph}
                  <p>${safeBody}</p>
                  <table style="width: 100%; max-width: 400px; margin-top: 20px; border-collapse: collapse; background-color: #fff; box-shadow: 0 0 10px rgba(0,0,0,0.1);">
                    <tr><td style="padding: 10px; border-bottom: 1px solid #ddd;"><strong>Ubicación:</strong></td><td style="padding: 10px; border-bottom: 1px solid #ddd;">${safeLocation}</td></tr>
                    <tr><td style="padding: 10px; border-bottom: 1px solid #ddd;"><strong>Horario:</strong></td><td style="padding: 10px; border-bottom: 1px solid #ddd;">${safeTimeSlot}</td></tr>
                    <tr><td style="padding: 10px;"><strong>Fecha:</strong></td><td style="padding: 10px;">${safeDateTableLabel}</td></tr>
                  </table>
                  <p style="margin-top: 20px;">
                    <a href="https://ppam-enc.org/" style="background-color: #5d7aa9; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">Abrir Aplicación</a>
                  </p>
                </div>
                `;

                const mailOptions = {
                    from: `"PPAM Encarnación" <${gmailEmail || 'no-reply@ppam.com'}>`,
                    to: userData.notificationEmail,
                    subject: title,
                    html: emailHtml
                };

                emailPromises.push(
                    transporter.sendMail(mailOptions).catch(err => {
                        console.error(`[CEREBRO] ❌ Error enviando Email recordatorio a ${uid}:`, err);
                    })
                );
            }

            newlySentUpdate[`dailyRemindersSent.${sentKey}`] = true;
        }

        if (Object.keys(newlySentUpdate).length > 0) {
            shiftMarkPromises.push(
                doc.ref.update(newlySentUpdate).catch(err => {
                    console.error(`[CEREBRO] ⚠️ No se pudo marcar dailyRemindersSent en turno ${doc.id}:`, err);
                })
            );
        }
    }

    await Promise.all([...pushPromises, ...emailPromises, ...shiftMarkPromises]);
    console.log(`[CEREBRO] ✅ Recordatorios procesados. Tareas Push/InApp: ${pushPromises.length}, Emails: ${emailPromises.length}`);
    return null;
});

// Helper to check if a publisher has submitted a report for a given shiftId
function hasPublisherSubmittedReport(pubData, shiftId) {
    if (!pubData || !shiftId) return false;
    if (pubData.shiftReports && pubData.shiftReports[shiftId]) {
        return true;
    }
    if (Array.isArray(pubData.absences)) {
        return pubData.absences.some(item => item && item._metaType === 'report' && item.shiftId === shiftId && item.report);
    }
    return false;
}

// Helper to extract shift end time in minutes from midnight (e.g. "08:00 - 10:00" -> 600)
function parseShiftEndMinutes(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return null;
    const matches = Array.from(timeStr.matchAll(/(\d{1,2}):(\d{2})/g));
    if (matches.length === 0) return null;
    const lastMatch = matches[matches.length - 1];
    const hours = parseInt(lastMatch[1], 10);
    const mins = parseInt(lastMatch[2], 10);
    if (isNaN(hours) || isNaN(mins)) return null;
    return hours * 60 + mins;
}

// Scheduled Cloud Function: After a shift ends (same_day delayMinutes or next_days fixed hour), remind participants to fill out the Informe de Turno
exports.sendPostShiftReportReminders = onSchedule({
    schedule: "*/15 * * * *",
    timeZone: "America/Asuncion",
    timeoutSeconds: 300
}, async (event) => {
    const db = admin.firestore();
    const scenarios = await getNotificationScenarios();
    const repScen = scenarios.report_reminder;
    if (!repScen || repScen.enabled === false) {
        return null;
    }

    const timingMode = repScen.timingMode === 'next_days' ? 'next_days' : 'same_day';
    const requiredDelayMinutes = typeof repScen.delayMinutes === 'number' ? repScen.delayMinutes : 30;
    const daysAfter = typeof repScen.daysAfter === 'number' && repScen.daysAfter >= 1 ? repScen.daysAfter : 1;
    const configuredHour = typeof repScen.sendHour === 'number' ? repScen.sendHour : 9;

    const now = new Date();
    const { dateStr: todayStr, hour: currentHour, minute: currentMinute } = getAsuncionDateAndTime(now);
    const nowMinutes = currentHour * 60 + currentMinute;
    const yesterdayStr = addDaysToDateStr(todayStr, -1);

    let snapshot;
    let targetShiftDateStr = todayStr;
    if (timingMode === 'next_days') {
        if (currentHour < configuredHour) {
            return null;
        }
        targetShiftDateStr = addDaysToDateStr(todayStr, -daysAfter);
        console.log(`[CEREBRO] Verificando informes pendientes post-turno (Modo: ${daysAfter}d después a las ${configuredHour}:00) para turnos del ${targetShiftDateStr}`);
        snapshot = await db.collection('shifts').where('date', '==', targetShiftDateStr).get();
    } else {
        console.log(`[CEREBRO] Verificando informes pendientes post-turno para hoy ${todayStr} y ayer ${yesterdayStr} (Minuto actual: ${nowMinutes}, Espera requerida: ${requiredDelayMinutes}m)`);
        snapshot = await db.collection('shifts').where('date', 'in', [todayStr, yesterdayStr]).get();
    }

    if (snapshot.empty) {
        return null;
    }

    const tasks = [];

    for (const doc of snapshot.docs) {
        const shiftData = doc.data() || {};
        const shiftId = doc.id;

        if (shiftData.reportReminderSent === true) continue;

        if (timingMode === 'same_day') {
            const endMinutes = parseShiftEndMinutes(shiftData.time);
            if (endMinutes === null) continue;

            // If shift was yesterday and ended near midnight, add 1440 to nowMinutes
            const effectiveNowMinutes = shiftData.date === yesterdayStr ? (nowMinutes + 1440) : nowMinutes;
            const minutesSinceEnd = effectiveNowMinutes - endMinutes;
            if (minutesSinceEnd < requiredDelayMinutes) continue;
        }

        const participants = getRealParticipantIds(shiftData.participants);
        if (participants.length === 0) {
            tasks.push(doc.ref.update({ reportReminderSent: true }));
            continue;
        }

        // Fetch all participants to see if they already filled out the report
        const pubRefs = participants.map(uid => db.collection('publishers').doc(uid));
        const pubDocs = await db.getAll(...pubRefs);

        const pendingUids = [];
        for (const pubDoc of pubDocs) {
            if (!pubDoc.exists) continue;
            const pubData = pubDoc.data();
            if (!hasPublisherSubmittedReport(pubData, shiftId)) {
                pendingUids.push(pubDoc.id);
            }
        }

        if (pendingUids.length > 0) {
            const locationName = shiftData.location || 'tu ubicación';
            const timeSlot = shiftData.time || '';
            const shiftDateStr = shiftData.date || targetShiftDateStr;

            console.log(`[CEREBRO] Enviando recordatorio de informe post-turno (${shiftId}) a: ${pendingUids.join(', ')}`);
            for (const uid of pendingUids) {
                tasks.push(notifyUsers([uid], repScen.title, repScen.body, {
                    type: 'report_reminder',
                    shiftId: shiftId,
                    channels: repScen.channels,
                    dedupeKey: `report_reminder_${shiftId}_${uid}`,
                    templateVars: {
                        ubicacion: locationName,
                        horario: timeSlot,
                        fecha: formatSpanishDate(shiftDateStr)
                    }
                }));
            }
        }

        tasks.push(doc.ref.update({
            reportReminderSent: true,
            reportReminderSentAt: new Date().toISOString()
        }));
    }

    await Promise.all(tasks);
    return null;
});

// Securely delete a user's Firebase Auth account.
// This must be a callable function so the Admin frontend can trigger it.
exports.deleteUserAccount = functions.https.onCall(async (data, context) => {
    // 1. Verify Authentication & Authorization
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    const db = admin.firestore();
    if (!(await isCallerAdmin(db, context))) {
         throw new functions.https.HttpsError('permission-denied', 'Only administrators can delete user accounts.');
    }

    // 2. Validate input
    const targetUid = data.uid;
    if (!targetUid || typeof targetUid !== 'string') {
        throw new functions.https.HttpsError('invalid-argument', 'The function must be called with a valid target uid.');
    }

    try {
        // 3. Delete from Firebase Auth
        await admin.auth().deleteUser(targetUid);
        console.log(`[CEREBRO] ✅ Usuario de Auth eliminado con éxito: ${targetUid} (Solicitado por admin ${context.auth.uid})`);
        return { success: true, message: 'Usuario eliminado del sistema de autenticación.' };
    } catch (error) {
        console.error(`[CEREBRO] ❌ Error eliminando usuario de Auth ${targetUid}:`, error);

        // If the user was already deleted from Auth, treat it as a success for idempotency
        if (error.code === 'auth/user-not-found') {
             console.log(`[CEREBRO] ⚠️ El usuario ${targetUid} ya no existía en Auth. Continuando...`);
             return { success: true, message: 'El usuario ya no existía en el sistema de autenticación.' };
        }

        throw new functions.https.HttpsError('internal', 'No se pudo eliminar la cuenta de autenticación: ' + error.message);
    }
});

// Securely force a password reset for a user
exports.resetUserPassword = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    const db = admin.firestore();
    if (!(await isCallerAdmin(db, context))) {
         throw new functions.https.HttpsError('permission-denied', 'Only administrators can reset passwords.');
    }

    const targetUid = data.uid;
    const newPassword = data.newPassword;

    if (!targetUid || typeof targetUid !== 'string' || !newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
        throw new functions.https.HttpsError('invalid-argument', 'Invalid uid or password format.');
    }

    try {
        await admin.auth().updateUser(targetUid, { password: newPassword });
        console.log(`[CEREBRO] ✅ Contraseña de Auth restablecida con éxito: ${targetUid} (Solicitado por admin ${context.auth.uid})`);
        return { success: true, message: 'Contraseña actualizada.' };
    } catch (error) {
        console.error(`[CEREBRO] ❌ Error restableciendo contraseña de Auth ${targetUid}:`, error);
        throw new functions.https.HttpsError('internal', 'No se pudo restablecer la contraseña: ' + error.message);
    }
});

// ==========================================
// MONTHLY ADMIN OPERATIONAL REPORT EMAIL
// ==========================================
const MONTHLY_ADMIN_REPORT_SHORT_MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DEFAULT_MONTHLY_ADMIN_REPORT_CONFIG = {
    enabled: false,
    dayOfMonth: 1,
    sendHour: 8,
    recipientPubIds: [],
    customEmails: []
};

function isValidEmailAddress(email) {
    if (!email || typeof email !== 'string') return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function getBaseLocationName(name) {
    if (!name) return '';
    return String(name).trim().replace(/[\s\-_#()]*\d+\)?\s*$/, '').trim() || String(name).trim();
}

function getReportLocationName(name, fallback = '') {
    const base = getBaseLocationName(name);
    return base || fallback;
}

function getPreviousMonthKey(ym) {
    const parts = String(ym || '').split('-').map(Number);
    if (parts.length !== 2 || parts.some(n => isNaN(n))) return ym;
    let year = parts[0];
    let month = parts[1] - 1;
    if (month < 1) {
        month = 12;
        year -= 1;
    }
    return `${year}-${String(month).padStart(2, '0')}`;
}

function getLastNMonthKeys(ym, count = 6) {
    const keys = [];
    let cur = ym;
    for (let i = 0; i < count; i++) {
        keys.unshift(cur);
        cur = getPreviousMonthKey(cur);
    }
    return keys;
}

function getNextMonthStartDate(ym) {
    const parts = String(ym || '').split('-').map(Number);
    if (parts.length !== 2 || parts.some(n => isNaN(n))) return '9999-12-31';
    let year = parts[0];
    let month = parts[1] + 1;
    if (month > 12) {
        month = 1;
        year += 1;
    }
    return `${year}-${String(month).padStart(2, '0')}-01`;
}

function formatMonthYearSpanish(ym) {
    const parts = String(ym || '').split('-').map(Number);
    if (parts.length !== 2 || parts.some(n => isNaN(n))) return String(ym || '');
    const monthName = months[parts[1] - 1] || '';
    return `${monthName} ${parts[0]}`;
}

function formatShortMonthSpanish(ym) {
    const parts = String(ym || '').split('-').map(Number);
    if (parts.length !== 2 || parts.some(n => isNaN(n))) return String(ym || '');
    return MONTHLY_ADMIN_REPORT_SHORT_MONTHS[parts[1] - 1] || String(ym || '');
}

function isShiftFinishedInAsuncion(shift, nowAsuncion) {
    if (!shift || !shift.date || !nowAsuncion || !nowAsuncion.dateStr) return false;
    if (shift.date < nowAsuncion.dateStr) return true;
    if (shift.date > nowAsuncion.dateStr) return false;
    const endMinutes = parseShiftEndMinutes(shift.time);
    if (endMinutes === null) return false;
    const nowMinutes = (nowAsuncion.hour * 60) + (nowAsuncion.minute || 0);
    return endMinutes <= nowMinutes;
}

async function getMonthlyAdminReportConfig(db) {
    let raw = {};
    try {
        const snap = await db.collection('settings').doc('monthly_admin_report').get();
        if (snap.exists && snap.data()) {
            raw = snap.data();
        }
    } catch (err) {
        console.warn('[CEREBRO] Error leyendo settings/monthly_admin_report:', err.message);
    }

    const parsedDay = parseInt(raw.dayOfMonth, 10);
    const dayOfMonth = !isNaN(parsedDay) ? Math.min(28, Math.max(1, parsedDay)) : DEFAULT_MONTHLY_ADMIN_REPORT_CONFIG.dayOfMonth;

    const parsedHour = parseInt(raw.sendHour, 10);
    const sendHour = !isNaN(parsedHour) ? Math.min(23, Math.max(0, parsedHour)) : DEFAULT_MONTHLY_ADMIN_REPORT_CONFIG.sendHour;

    const pubIdSet = new Set();
    if (Array.isArray(raw.recipientPubIds)) {
        raw.recipientPubIds.forEach(id => {
            if (typeof id === 'string' && id.trim()) pubIdSet.add(id.trim());
        });
    }

    const emailSeen = new Set();
    const customEmails = [];
    if (Array.isArray(raw.customEmails)) {
        raw.customEmails.forEach(em => {
            if (typeof em === 'string') {
                const clean = em.trim();
                const lower = clean.toLowerCase();
                if (isValidEmailAddress(clean) && !emailSeen.has(lower)) {
                    emailSeen.add(lower);
                    customEmails.push(clean);
                }
            }
        });
    }

    return {
        enabled: raw.enabled === true,
        dayOfMonth,
        sendHour,
        recipientPubIds: Array.from(pubIdSet),
        customEmails,
        lastSentMonth: typeof raw.lastSentMonth === 'string' ? raw.lastSentMonth : null,
        lastSentAt: typeof raw.lastSentAt === 'string' ? raw.lastSentAt : null,
        lastSentRecipients: Array.isArray(raw.lastSentRecipients) ? raw.lastSentRecipients : []
    };
}

async function resolveMonthlyAdminReportRecipients(db, config) {
    const seenLower = new Set();
    const recipients = [];
    const addEmail = (rawEmail) => {
        if (!rawEmail || typeof rawEmail !== 'string') return;
        const clean = rawEmail.trim();
        const lower = clean.toLowerCase();
        if (isValidEmailAddress(clean) && !seenLower.has(lower)) {
            seenLower.add(lower);
            recipients.push(clean);
        }
    };

    const pubIds = Array.isArray(config && config.recipientPubIds) ? config.recipientPubIds : [];
    if (pubIds.length > 0) {
        const pubRefs = pubIds.map(id => db.collection('publishers').doc(id));
        const pubDocs = await db.getAll(...pubRefs);
        pubDocs.forEach(doc => {
            if (doc.exists) {
                const d = doc.data() || {};
                addEmail(d.notificationEmail);
            }
        });
    }

    if (Array.isArray(config && config.customEmails)) {
        config.customEmails.forEach(addEmail);
    }

    return recipients;
}

function buildDeltaDescriptor(currentVal, prevVal, isPercentagePoints = false) {
    const diff = currentVal - prevVal;
    if (isPercentagePoints) {
        if (diff > 0) return { direction: 'up', color: '#15803d', text: `▲ +${diff} pts vs. mes anterior` };
        if (diff < 0) return { direction: 'down', color: '#b91c1c', text: `▼ ${diff} pts vs. mes anterior` };
        return { direction: 'flat', color: '#64748b', text: 'Sin cambio vs. mes anterior' };
    }
    if (prevVal === 0 && currentVal === 0) {
        return { direction: 'flat', color: '#64748b', text: 'Sin datos en mes anterior' };
    }
    if (prevVal === 0 && currentVal > 0) {
        return { direction: 'up', color: '#15803d', text: `▲ +${currentVal} vs. mes anterior` };
    }
    const pct = Math.round((diff / prevVal) * 100);
    if (diff > 0) return { direction: 'up', color: '#15803d', text: `▲ +${pct}% (+${diff}) vs. mes anterior` };
    if (diff < 0) return { direction: 'down', color: '#b91c1c', text: `▼ ${pct}% (${diff}) vs. mes anterior` };
    return { direction: 'flat', color: '#64748b', text: 'Sin cambio vs. mes anterior' };
}

function computeSingleMonthAdminMetrics(monthKey, shiftsList, mergedByShiftId, publisherMap, nowAsuncion) {
    let totalInteractions = 0;
    let completedShifts = 0;
    let cancelledShifts = 0;
    let finishedShiftsWithParticipants = 0;
    let reportedFinishedShifts = 0;
    let totalSubmittedReports = 0;
    let experiencesCount = 0;
    const activePublisherIds = new Set();
    const pendingShiftItems = [];
    const locationMap = {};

    const getPubName = (pid) => {
        const p = publisherMap[pid];
        if (!p) return 'Desconocido';
        return `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Desconocido';
    };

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

    shiftsList.forEach(shift => {
        if (!shift.date || !shift.date.startsWith(monthKey)) return;

        const baseLocation = getReportLocationName(shift.location, 'Ubicación');
        const locBucket = ensureLoc(shift.location);
        const realParticipants = getRealParticipantIds(shift.participants);
        const reportsMap = mergedByShiftId[shift.id] || {};
        const reportKeys = Object.keys(reportsMap);
        const shiftFinished = isShiftFinishedInAsuncion(shift, nowAsuncion);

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
                    participantsText: realParticipants.map(getPubName).join(', ')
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
        locationBreakdown
    };
}

async function computeAdminMonthlyReportData(db, monthKey) {
    const trendKeys = getLastNMonthKeys(monthKey, 6);
    const oldestStart = `${trendKeys[0]}-01`;
    const nextMonthStart = getNextMonthStartDate(monthKey);

    const [shiftsSnap, pubsSnap] = await Promise.all([
        db.collection('shifts').where('date', '>=', oldestStart).where('date', '<', nextMonthStart).get(),
        db.collection('publishers').get()
    ]);

    const publisherMap = {};
    const pubReportsByShiftId = {};
    pubsSnap.forEach(doc => {
        const d = doc.data() || {};
        publisherMap[doc.id] = d;
        if (d.shiftReports && typeof d.shiftReports === 'object') {
            Object.keys(d.shiftReports).forEach(sId => {
                if (!pubReportsByShiftId[sId]) pubReportsByShiftId[sId] = {};
                pubReportsByShiftId[sId][doc.id] = d.shiftReports[sId];
            });
        }
    });

    const shiftsList = [];
    const mergedByShiftId = {};
    shiftsSnap.forEach(doc => {
        const d = doc.data() || {};
        shiftsList.push({ id: doc.id, ...d });
        mergedByShiftId[doc.id] = {
            ...(d.reports || {}),
            ...(pubReportsByShiftId[doc.id] || {})
        };
    });

    const nowAsuncion = getAsuncionDateAndTime(new Date());
    const current = computeSingleMonthAdminMetrics(monthKey, shiftsList, mergedByShiftId, publisherMap, nowAsuncion);
    const prevMonthKey = getPreviousMonthKey(monthKey);
    const previous = computeSingleMonthAdminMetrics(prevMonthKey, shiftsList, mergedByShiftId, publisherMap, nowAsuncion);

    const trend6m = trendKeys.map(ym => {
        const m = ym === monthKey
            ? current
            : (ym === prevMonthKey ? previous : computeSingleMonthAdminMetrics(ym, shiftsList, mergedByShiftId, publisherMap, nowAsuncion));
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
        reportCompletionRate: buildDeltaDescriptor(current.reportCompletionRate, previous.reportCompletionRate, true)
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

function buildMonthlyAdminReportEmailHtml(data, options = {}) {
    const isTest = Boolean(options && options.isTest);
    const cur = data.current;
    const maxTrendVal = Math.max(10, ...data.trend6m.map(item => Number(item.interactions) || 0));

    const testBannerHtml = isTest ? `
        <tr>
            <td style="padding: 0 24px 14px 24px;">
                <div style="background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 10px 14px; font-size: 12.5px; color: #92400e;">
                    <strong>CORREO DE PRUEBA:</strong> Este envío manual te permite previsualizar el Informe Mensual (Admin) correspondiente a <strong>${escapeHtml(data.monthLabel)}</strong>.
                </div>
            </td>
        </tr>
    ` : '';

    const trendCellsHtml = data.trend6m.map(item => {
        const val = Number(item.interactions) || 0;
        const shifts = Number(item.completedShifts) || 0;
        const isActive = item.ym === data.monthKey;
        const barH = val > 0 ? Math.max(6, Math.round((val / maxTrendVal) * 105)) : 2;
        const barColor = isActive ? '#2c5282' : (val > 0 ? '#8aa3c7' : '#e2e8f0');
        const textColor = isActive ? '#1e293b' : '#64748b';
        return `
            <td width="16.6%" valign="bottom" align="center" style="padding: 0 4px;">
                <div style="font-size: 12px; font-weight: ${isActive ? '700' : '600'}; color: ${textColor}; margin-bottom: 5px;">${val}</div>
                <div style="width: 34px; height: ${barH}px; background-color: ${barColor}; border-radius: 4px 4px 0 0; margin: 0 auto;"></div>
                <div style="border-top: 1px solid #cbd5e1; padding-top: 6px; font-size: 11.5px; font-weight: ${isActive ? '700' : '600'}; color: ${textColor};">${escapeHtml(item.shortLabel)}</div>
                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;">${shifts} ${shifts === 1 ? 'turno' : 'turnos'}</div>
            </td>
        `;
    }).join('');

    const locRowsHtml = cur.locationBreakdown.length > 0
        ? cur.locationBreakdown.map(loc => `
            <tr>
                <td style="padding: 9px 10px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #1e293b; text-align: left;">${escapeHtml(loc.location)}</td>
                <td style="padding: 9px 8px; border-bottom: 1px solid #e2e8f0; text-align: right; color: #334155;">${loc.completedShifts}</td>
                <td style="padding: 9px 8px; border-bottom: 1px solid #e2e8f0; text-align: right; color: ${loc.cancelledShifts > 0 ? '#b91c1c' : '#64748b'};">${loc.cancelledShifts}</td>
                <td style="padding: 9px 8px; border-bottom: 1px solid #e2e8f0; text-align: right; color: ${loc.pendingShifts > 0 ? '#b45309' : '#64748b'}; font-weight: ${loc.pendingShifts > 0 ? '700' : '400'};">${loc.pendingShifts}</td>
                <td style="padding: 9px 8px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: 700; color: #1e293b;">${loc.interactions}</td>
                <td style="padding: 9px 8px; border-bottom: 1px solid #e2e8f0; text-align: right; color: #334155;">${loc.avgInteractions.toFixed(1)}</td>
                <td style="padding: 9px 8px; border-bottom: 1px solid #e2e8f0; text-align: right; color: #334155;">${loc.commentsCount}</td>
            </tr>
        `).join('')
        : `<tr><td colspan="7" style="padding: 16px; text-align: center; color: #64748b;">Sin actividad registrada en ${escapeHtml(data.monthLabel)}.</td></tr>`;

    const maxPendingShown = 25;
    const shownPending = cur.pendingShiftItems.slice(0, maxPendingShown);
    const extraPendingCount = cur.pendingShiftItems.length - shownPending.length;
    const pendingHtml = cur.pendingShiftItems.length > 0
        ? `
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                ${shownPending.map(item => `
                    <tr>
                        <td style="padding: 9px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 12.5px;">
                            <div style="color: #1e293b;"><strong>${escapeHtml(item.dateLabel)}</strong> &middot; <span style="color: #475569;">${escapeHtml(item.time)}</span> &middot; <strong style="color: #2c5282;">${escapeHtml(item.location)}</strong></div>
                            <div style="color: #64748b; font-size: 11.5px; margin-top: 2px;">Asignados: ${escapeHtml(item.participantsText)}</div>
                        </td>
                    </tr>
                    <tr><td height="6" style="font-size: 0; line-height: 0;">&nbsp;</td></tr>
                `).join('')}
            </table>
            ${extraPendingCount > 0 ? `<p style="margin: 6px 0 0 0; font-size: 12px; color: #64748b;">...y ${extraPendingCount} turno(s) adicional(es) sin informe. Revisa la lista completa en la aplicación.</p>` : ''}
        `
        : `<p style="margin: 0; font-size: 13px; color: #15803d; font-weight: 600;">Todos los turnos finalizados de ${escapeHtml(data.monthLabel)} cuentan con informe.</p>`;

    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Informe Mensual Admin - ${escapeHtml(data.monthLabel)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: 'Segoe UI', Arial, Helvetica, sans-serif; color: #1e293b;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f1f5f9; padding: 20px 10px;">
  <tr>
    <td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 640px; background-color: #ffffff; border: 1px solid #dce4ee; border-radius: 12px; overflow: hidden;">
        <tr>
          <td style="padding: 22px 24px 16px 24px; border-bottom: 2px solid #2c5282; background-color: #ffffff;">
            <div style="font-size: 11px; font-weight: 700; color: #5d7aa9; letter-spacing: 0.6px; text-transform: uppercase;">PPAM Encarnación &middot; Informe Operativo Interno (Solo Administradores)</div>
            <h1 style="margin: 6px 0 4px 0; font-size: 24px; color: #1e293b; line-height: 1.2;">${escapeHtml(data.monthLabel)}</h1>
            <div style="font-size: 12.5px; color: #64748b;">
              <strong style="color: #334155;">${cur.activePublishersCount}</strong> publicadores activos &middot; Comparado con ${escapeHtml(data.prevMonthLabel)}
            </div>
          </td>
        </tr>
        <tr><td height="16" style="font-size: 0; line-height: 0;">&nbsp;</td></tr>
        ${testBannerHtml}
        <tr>
          <td style="padding: 0 24px;">
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td width="49%" valign="top" style="border: 1px solid #dce4ee; border-radius: 8px; padding: 12px 14px; background: #f8fafd;">
                  <div style="font-size: 10.5px; font-weight: 700; color: #64748b; text-transform: uppercase;">Interacciones Totales</div>
                  <div style="font-size: 26px; font-weight: 700; color: #1e293b; margin: 4px 0;">${cur.totalInteractions}</div>
                  <div style="font-size: 11.5px; color: ${data.deltas.interactions.color}; font-weight: 600;">${escapeHtml(data.deltas.interactions.text)}</div>
                </td>
                <td width="2%">&nbsp;</td>
                <td width="49%" valign="top" style="border: 1px solid #dce4ee; border-radius: 8px; padding: 12px 14px; background: #f8fafd;">
                  <div style="font-size: 10.5px; font-weight: 700; color: #64748b; text-transform: uppercase;">Turnos Completados</div>
                  <div style="font-size: 26px; font-weight: 700; color: #1e293b; margin: 4px 0;">${cur.completedShifts}</div>
                  <div style="font-size: 11.5px; color: ${data.deltas.completedShifts.color}; font-weight: 600;">${escapeHtml(data.deltas.completedShifts.text)}</div>
                </td>
              </tr>
              <tr><td colspan="3" height="10" style="font-size: 0; line-height: 0;">&nbsp;</td></tr>
              <tr>
                <td width="49%" valign="top" style="border: 1px solid #dce4ee; border-radius: 8px; padding: 12px 14px; background: #f8fafd;">
                  <div style="font-size: 10.5px; font-weight: 700; color: #64748b; text-transform: uppercase;">Tasa de Informes</div>
                  <div style="font-size: 26px; font-weight: 700; color: #1e293b; margin: 4px 0;">${cur.reportCompletionRate}%</div>
                  <div style="font-size: 11.5px; color: ${data.deltas.reportCompletionRate.color}; font-weight: 600;">${escapeHtml(data.deltas.reportCompletionRate.text)}</div>
                </td>
                <td width="2%">&nbsp;</td>
                <td width="49%" valign="top" style="border: 1px solid #dce4ee; border-radius: 8px; padding: 12px 14px; background: #f8fafd;">
                  <div style="font-size: 10.5px; font-weight: 700; color: #64748b; text-transform: uppercase;">Sin Informe / Cancelados</div>
                  <div style="font-size: 26px; font-weight: 700; color: #1e293b; margin: 4px 0;">${cur.pendingShiftsCount} <span style="font-size: 15px; color: #64748b; font-weight: 600;">/ ${cur.cancelledShifts}</span></div>
                  <div style="font-size: 11.5px; color: #64748b;">Prom. ${cur.avgInteractionsPerShift.toFixed(1)} interacc. por turno</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding: 12px 24px 16px 24px; font-size: 12.5px; color: #64748b;">
            Operación interna de ${escapeHtml(data.monthLabel)}: <strong style="color: #334155;">${cur.activePublishersCount}</strong> publicadores activos &middot; <strong style="color: #334155;">${cur.reportedFinishedShifts} de ${cur.finishedShiftsWithParticipants}</strong> turnos finalizados informados &middot; <strong style="color: #334155;">${cur.experiencesCount}</strong> comentarios recibidos
          </td>
        </tr>
        <tr>
          <td style="padding: 0 24px 18px 24px;">
            <div style="border: 1px solid #dce4ee; border-radius: 8px; padding: 14px 14px 12px 14px;">
              <div style="font-size: 13.5px; font-weight: 700; color: #1e293b; margin-bottom: 12px;">Tendencia Operativa de 6 Meses (Interacciones)</div>
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  ${trendCellsHtml}
                </tr>
              </table>
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding: 0 24px 18px 24px;">
            <div style="border: 1px solid #dce4ee; border-radius: 8px; padding: 14px;">
              <div style="font-size: 13.5px; font-weight: 700; color: #1e293b; margin-bottom: 10px;">Desglose por Ubicación</div>
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; font-size: 12px;">
                <thead>
                  <tr style="background: #f8fafc;">
                    <th style="padding: 8px 10px; text-align: left; border-bottom: 1px solid #cbd5e1; color: #475569;">Ubicación</th>
                    <th style="padding: 8px 8px; text-align: right; border-bottom: 1px solid #cbd5e1; color: #475569;">Complet.</th>
                    <th style="padding: 8px 8px; text-align: right; border-bottom: 1px solid #cbd5e1; color: #475569;">Cancel.</th>
                    <th style="padding: 8px 8px; text-align: right; border-bottom: 1px solid #cbd5e1; color: #475569;">Sin Inf.</th>
                    <th style="padding: 8px 8px; text-align: right; border-bottom: 1px solid #cbd5e1; color: #475569;">Interacc.</th>
                    <th style="padding: 8px 8px; text-align: right; border-bottom: 1px solid #cbd5e1; color: #475569;">Prom.</th>
                    <th style="padding: 8px 8px; text-align: right; border-bottom: 1px solid #cbd5e1; color: #475569;">Coment.</th>
                  </tr>
                </thead>
                <tbody>
                  ${locRowsHtml}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding: 0 24px 20px 24px;">
            <div style="border: 1px solid #dce4ee; border-radius: 8px; padding: 14px;">
              <div style="font-size: 13.5px; font-weight: 700; color: #1e293b; margin-bottom: 10px;">Seguimiento: Turnos Finalizados sin Informe (${cur.pendingShiftsCount})</div>
              ${pendingHtml}
            </div>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding: 4px 24px 22px 24px;">
            <a href="https://ppam-enc.org/?view=admin" style="display: inline-block; background-color: #2c5282; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13.5px; padding: 11px 22px; border-radius: 7px;">Abrir Informe en la App</a>
            <div style="font-size: 11px; color: #94a3b8; margin-top: 14px;">
              Mensaje automático enviado según la configuración de Informe Mensual (Admin) en PPAM Encarnación.
            </div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

async function sendMonthlyAdminReportEmails(recipients, subject, htmlBody) {
    const gmailEmail = process.env.GMAIL_EMAIL;
    const transporter = getEmailTransporter();
    if (!transporter || !gmailEmail) {
        return { transporterMissing: true, sent: [], failed: [] };
    }

    const sent = [];
    const failed = [];
    for (const email of recipients) {
        try {
            await transporter.sendMail({
                from: `"PPAM Encarnación" <${gmailEmail}>`,
                to: email,
                subject,
                html: htmlBody
            });
            sent.push(email);
            console.log(`[CEREBRO] ✅ Informe Mensual Admin enviado a: ${email}`);
        } catch (err) {
            console.error(`[CEREBRO] ❌ Error enviando Informe Mensual Admin a ${email}:`, err);
            failed.push({ email, error: err.message });
        }
    }
    return { transporterMissing: false, sent, failed };
}

// Scheduled Cloud Function: Monthly Admin Operational Report Email (checks hourly in America/Asuncion)
exports.sendMonthlyAdminReport = onSchedule({
    schedule: "0 * * * *",
    timeZone: "America/Asuncion",
    timeoutSeconds: 300
}, async (event) => {
    const db = admin.firestore();
    const config = await getMonthlyAdminReportConfig(db);
    if (!config.enabled) {
        return null;
    }

    const { dateStr, hour } = getAsuncionDateAndTime(new Date());
    const dateParts = dateStr.split('-').map(Number);
    const currentYear = dateParts[0];
    const currentMonth = dateParts[1];
    const currentDay = dateParts[2];

    if (currentDay !== config.dayOfMonth || hour !== config.sendHour) {
        return null;
    }

    const currentYm = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
    const targetMonthKey = getPreviousMonthKey(currentYm);

    if (config.lastSentMonth === targetMonthKey) {
        console.log(`[CEREBRO] Informe Mensual Admin para ${targetMonthKey} ya fue enviado anteriormente. Omitiendo.`);
        return null;
    }

    const recipients = await resolveMonthlyAdminReportRecipients(db, config);
    if (recipients.length === 0) {
        console.warn('[CEREBRO] ⚠️ Informe Mensual Admin habilitado pero sin destinatarios con correo válido.');
        return null;
    }

    const gmailEmail = process.env.GMAIL_EMAIL;
    const transporter = getEmailTransporter();
    if (!transporter || !gmailEmail) {
        console.warn('[CEREBRO] ⚠️ Credenciales de Gmail no configuradas en variables de entorno. Omitiendo Informe Mensual Admin.');
        return null;
    }

    const reportData = await computeAdminMonthlyReportData(db, targetMonthKey);
    const htmlBody = buildMonthlyAdminReportEmailHtml(reportData, { isTest: false });
    const subject = `📊 Informe Mensual Admin — ${reportData.monthLabel} | PPAM Encarnación`;

    const result = await sendMonthlyAdminReportEmails(recipients, subject, htmlBody);
    if (result.sent.length > 0) {
        await db.collection('settings').doc('monthly_admin_report').set({
            lastSentMonth: targetMonthKey,
            lastSentAt: new Date().toISOString(),
            lastSentRecipients: result.sent
        }, { merge: true });
    }

    return null;
});

// Callable Cloud Function: Send a test email of the Informe Mensual (Admin) without affecting monthly dedupe
exports.sendTestMonthlyAdminReport = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    const db = admin.firestore();
    if (!(await isCallerAdmin(db, context))) {
        throw new functions.https.HttpsError('permission-denied', 'Only administrators can send test admin reports.');
    }

    let monthKey = '';
    if (data && typeof data.monthKey === 'string' && /^\d{4}-\d{2}$/.test(data.monthKey.trim())) {
        monthKey = data.monthKey.trim();
    } else {
        const { dateStr } = getAsuncionDateAndTime(new Date());
        monthKey = getPreviousMonthKey(dateStr.slice(0, 7));
    }

    let targetEmail = '';
    if (data && typeof data.targetEmail === 'string' && isValidEmailAddress(data.targetEmail.trim())) {
        targetEmail = data.targetEmail.trim();
    } else if (
        context.auth.token &&
        context.auth.token.email &&
        !context.auth.token.email.endsWith('@ppam.app') &&
        isValidEmailAddress(context.auth.token.email)
    ) {
        targetEmail = context.auth.token.email.trim();
    } else {
        const userDoc = await db.collection('users').doc(context.auth.uid).get();
        const pubId = userDoc.exists ? userDoc.data().publisherId : null;
        if (pubId) {
            const pubDoc = await db.collection('publishers').doc(pubId).get();
            const pubEmail = pubDoc.exists ? (pubDoc.data().notificationEmail || '').trim() : '';
            if (isValidEmailAddress(pubEmail)) {
                targetEmail = pubEmail;
            }
        }
    }

    if (!targetEmail) {
        throw new functions.https.HttpsError('invalid-argument', 'No se encontró un correo electrónico válido para enviar la prueba.');
    }

    const gmailEmail = process.env.GMAIL_EMAIL;
    const transporter = getEmailTransporter();
    if (!transporter || !gmailEmail) {
        throw new functions.https.HttpsError('failed-precondition', 'Las credenciales de correo Gmail no están configuradas en el servidor.');
    }

    const reportData = await computeAdminMonthlyReportData(db, monthKey);
    const htmlBody = buildMonthlyAdminReportEmailHtml(reportData, { isTest: true });
    const subject = `[PRUEBA] 📊 Informe Mensual Admin — ${reportData.monthLabel} | PPAM Encarnación`;

    const result = await sendMonthlyAdminReportEmails([targetEmail], subject, htmlBody);
    if (result.sent.length === 0) {
        const errMsg = result.failed[0] ? result.failed[0].error : 'Error desconocido al enviar correo.';
        throw new functions.https.HttpsError('internal', 'No se pudo enviar el correo de prueba: ' + errMsg);
    }

    return {
        success: true,
        monthKey,
        monthLabel: reportData.monthLabel,
        recipients: result.sent
    };
});

if (process.env.PPAM_TEST_EXPORTS === '1') {
    exports._testHelpers = {
        getBaseLocationName,
        getReportLocationName,
        getPreviousMonthKey,
        getLastNMonthKeys,
        getNextMonthStartDate,
        formatMonthYearSpanish,
        formatShortMonthSpanish,
        isShiftFinishedInAsuncion,
        buildDeltaDescriptor,
        computeSingleMonthAdminMetrics,
        buildMonthlyAdminReportEmailHtml
    };
}
