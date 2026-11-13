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

    let sourceStr = templateStr;
    if (options.adaptManana && options.daysBefore !== undefined && parseInt(options.daysBefore, 10) !== 1) {
        const timePhraseRegex = /(?:en\s+\d+\s+días\s*\(el\s*\{fecha\}\)|en\s+\d+\s+días\s*\(el\s*[^)]+\)|en\s+\d+\s+días|mañana|hoy)/i;
        sourceStr = sourceStr.replace(timePhraseRegex, match => {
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
    const gmailPassword = process.env.GMAIL_PASSWORD;

    if (!gmailEmail || !gmailPassword) {
        console.log("[CEREBRO] ⚠️ Credenciales de Gmail no configuradas en variables de entorno. Omitiendo email.");
        return;
    }

    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: gmailEmail,
            pass: gmailPassword
        }
    });

    const mailOptions = {
        from: `"PPAM Encarnación" <${gmailEmail}>`,
        to: email,
        subject: title,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
                <h2 style="color: #5d7aa9; border-bottom: 2px solid #eee; padding-bottom: 10px;">PPAM Encarnación</h2>
                <p style="font-size: 16px; color: #333; line-height: 1.5;">${body}</p>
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
    const callerDoc = await db.collection('users').doc(context.auth.uid).get();
    const isMasterEmailAdmin = context.auth.token && context.auth.token.email && !context.auth.token.email.endsWith('@ppam.app');
    if ((!callerDoc.exists || callerDoc.data().role !== 'admin') && !isMasterEmailAdmin) {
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
    const callerDoc = await db.collection('users').doc(context.auth.uid).get();
    const isMasterEmailAdmin = context.auth.token && context.auth.token.email && !context.auth.token.email.endsWith('@ppam.app');
    if ((!callerDoc.exists || callerDoc.data().role !== 'admin') && !isMasterEmailAdmin) {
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
        forceEmailIfPresent: Boolean(channels.email)
    });

    return { success: true, notified: recipientIds.length };
});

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

        // Get today's date in YYYY-MM-DD
        const today = new Date();
        const y = today.getFullYear();
        const m = String(today.getMonth() + 1).padStart(2, '0');
        const d = String(today.getDate()).padStart(2, '0');
        const todayStr = `${y}-${m}-${d}`;

        // Find all future shifts that belong to this location
        const shiftsRef = db.collection('shifts');
        const snapshot = await shiftsRef
            .where('locationId', '==', context.params.locationId)
            .where('date', '>=', todayStr)
            .get();

        if (snapshot.empty) {
            console.log(`[CEREBRO] No se encontraron turnos futuros para actualizar.`);
            return null;
        }

        console.log(`[CEREBRO] Actualizando ${snapshot.size} turnos con el nuevo nombre.`);

        const batch = db.batch();
        snapshot.forEach(doc => {
            batch.update(doc.ref, { location: afterData.name });
        });

        await batch.commit();
        console.log(`[CEREBRO] ✅ Nombres de ubicación actualizados en todos los turnos futuros.`);
        return null;
    });

exports.sendDailyReminders = onSchedule({
    schedule: "0 * * * *",
    timeZone: "America/Asuncion",
    timeoutSeconds: 300
}, async (event) => {
    const db = admin.firestore();
    const now = new Date();

    // Check current hour in America/Asuncion
    const hourFormatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Asuncion',
        hour: '2-digit',
        hour12: false
    });
    const currentAsuncionHour = parseInt(hourFormatter.format(now), 10);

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
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Asuncion',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });

    const targetDate = new Date(now.getTime());
    targetDate.setDate(targetDate.getDate() + daysBefore);
    const targetDateStr = formatter.format(targetDate);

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
    const allowInApp = !dailyScen.channels || dailyScen.channels.inApp !== false;
    const allowPush = !dailyScen.channels || dailyScen.channels.push !== false;
    const allowEmail = !dailyScen.channels || dailyScen.channels.email !== false;

    // Configure Email Transporter
    const gmailEmail = process.env.GMAIL_EMAIL;
    const gmailPassword = process.env.GMAIL_PASSWORD;
    let transporter = null;
    if (allowEmail && gmailEmail && gmailPassword) {
        transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: gmailEmail,
                pass: gmailPassword
            }
        });
    } else if (allowEmail) {
        console.log("[CEREBRO] ⚠️ Credenciales de Gmail no configuradas en variables de entorno. Omitiendo recordatorios por email.");
    }

    const formattedTargetDate = formatSpanishDate(targetDateStr);
    const cuandoPhrase = getCuandoPhraseForDaysBefore(daysBefore, formattedTargetDate);
    const renderOpts = { adaptManana: true, daysBefore };

    for (const doc of snapshot.docs) {
        const shiftData = doc.data();
        const participants = getRealParticipantIds(shiftData.participants);

        for (const uid of participants) {
            const userDoc = await db.collection('publishers').doc(uid).get();
            if (!userDoc.exists) continue;

            const userData = userDoc.data();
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
                        dedupeKey: `daily_reminder_${doc.id}_${uid}_${daysBefore}d`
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

                const emailHtml = `
                <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #f4f4f4; border-radius: 5px;">
                  <h2 style="color: #333;">${title}</h2>
                  <p>Hola <strong>${userData.firstName}</strong>,</p>
                  <p>${body}</p>
                  <table style="width: 100%; max-width: 400px; margin-top: 20px; border-collapse: collapse; background-color: #fff; box-shadow: 0 0 10px rgba(0,0,0,0.1);">
                    <tr><td style="padding: 10px; border-bottom: 1px solid #ddd;"><strong>Ubicación:</strong></td><td style="padding: 10px; border-bottom: 1px solid #ddd;">${locationName}</td></tr>
                    <tr><td style="padding: 10px; border-bottom: 1px solid #ddd;"><strong>Horario:</strong></td><td style="padding: 10px; border-bottom: 1px solid #ddd;">${timeSlot}</td></tr>
                    <tr><td style="padding: 10px;"><strong>Fecha:</strong></td><td style="padding: 10px;">${dateTableLabel}</td></tr>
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
        }
    }

    await Promise.all([...pushPromises, ...emailPromises]);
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

    // Get current date (YYYY-MM-DD) and time (HH:MM) in America/Asuncion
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
        hour12: false
    });

    const todayStr = dateFormatter.format(now);
    const timeParts = timeFormatter.format(now).split(':');
    const currentHour = parseInt(timeParts[0], 10) || 0;
    const nowMinutes = currentHour * 60 + (parseInt(timeParts[1], 10) || 0);

    let targetShiftDateStr = todayStr;
    if (timingMode === 'next_days') {
        if (currentHour < configuredHour) {
            return null;
        }
        const targetShiftDate = new Date(now.getTime());
        targetShiftDate.setDate(targetShiftDate.getDate() - daysAfter);
        targetShiftDateStr = dateFormatter.format(targetShiftDate);
        console.log(`[CEREBRO] Verificando informes pendientes post-turno (Modo: ${daysAfter}d después a las ${configuredHour}:00) para turnos del ${targetShiftDateStr}`);
    } else {
        console.log(`[CEREBRO] Verificando informes pendientes post-turno para hoy ${todayStr} (Minuto actual: ${nowMinutes}, Espera requerida: ${requiredDelayMinutes}m)`);
    }

    const snapshot = await db.collection('shifts').where('date', '==', targetShiftDateStr).get();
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

            // Check if at least requiredDelayMinutes (default 30) have elapsed since the shift ended
            const minutesSinceEnd = nowMinutes - endMinutes;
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
                        fecha: formatSpanishDate(targetShiftDateStr)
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

    // We must verify the caller is an admin.
    const db = admin.firestore();
    const callerRef = db.collection('users').doc(context.auth.uid);
    const callerDoc = await callerRef.get();

    if (!callerDoc.exists || callerDoc.data().role !== 'admin') {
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
    const callerRef = db.collection('users').doc(context.auth.uid);
    const callerDoc = await callerRef.get();

    if (!callerDoc.exists || callerDoc.data().role !== 'admin') {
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
