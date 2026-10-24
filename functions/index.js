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
            const realBefore = getRealParticipantIds(data.participants);
            return notifyUsers(
                realBefore,
                'Turno Cancelado ❌',
                `Tu turno del ${formatSpanishDate(data.date)} en ${data.location} ha sido eliminado del programa.`,
                { type: 'shift_deleted', shiftId }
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

        const promises = [];

        // 1. Handle New Additions
        if (added.length > 0) {
            // Avoid redundant push/email to a user who just claimed the shift themselves, or notify them cleanly
            const addedToNotify = actorPubId ? added.filter(uid => uid !== actorPubId) : added;
            if (addedToNotify.length > 0) {
                console.log(`[CEREBRO] Notificando a ${addedToNotify.length} nuevos asignados.`);
                promises.push(notifyUsers(
                    addedToNotify,
                    '¡Nuevo Turno Asignado! 📅',
                    `Tienes un nuevo turno el ${formatSpanishDate(afterData.date)} en ${afterData.location} (${afterData.time}).`,
                    { type: 'shift_assigned', shiftId }
                ));
            }

            // Notify the partners who were already there
            const keptToNotify = actorPubId ? kept.filter(uid => uid !== actorPubId) : kept;
            if (keptToNotify.length > 0) {
                const addedNames = await getPubNames(added);
                if (addedNames) {
                    promises.push(notifyUsers(
                        keptToNotify,
                        'Nuevo compañero de turno 👋',
                        `${addedNames} se ha unido a tu turno del ${formatSpanishDate(afterData.date)} en ${afterData.location}.`,
                        { type: 'partner_joined', shiftId }
                    ));
                }
            }
        }

        // 2. Handle Removals
        if (removed.length > 0) {
            const removedToNotify = actorPubId ? removed.filter(uid => uid !== actorPubId) : removed;
            if (removedToNotify.length > 0) {
                console.log(`[CEREBRO] Notificando a ${removedToNotify.length} removidos.`);
                promises.push(notifyUsers(
                    removedToNotify,
                    'Turno Modificado ⚠️',
                    `Ya no estás asignado al turno del ${formatSpanishDate(beforeData.date)} en ${beforeData.location}.`,
                    { type: 'shift_removed', shiftId }
                ));
            }

            // Notify the partners left behind
            const keptToNotify = actorPubId ? kept.filter(uid => uid !== actorPubId) : kept;
            if (keptToNotify.length > 0) {
                const removedNames = await getPubNames(removed);
                if (removedNames) {
                    promises.push(notifyUsers(
                        keptToNotify,
                        'Cambio en tu turno ⚠️',
                        `${removedNames} ya no está en tu turno del ${formatSpanishDate(afterData.date)} en ${afterData.location}.`,
                        { type: 'partner_left', shiftId }
                    ));
                }
            }
        }

        if (added.length === 0 && removed.length === 0) {
            console.log("[CEREBRO] Nadie fue agregado ni removido. Ignorando.");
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

async function notifyUsers(userIds, title, body, extra = {}) {
    const cleanIds = getRealParticipantIds(userIds);
    if (cleanIds.length === 0) return null;
    const db = admin.firestore();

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

            // 1. Save In-App Notification in Firestore
            if (!extra.skipInApp) {
                promises.push(createInAppNotification(uid, title, body, extra));
            }

            // 2. Send Push to all registered devices for this publisher
            promises.push(sendPushToPublisher(uid, pubData, title, body));

            // 3. Send Email if enabled
            if (pubData.emailNotificationsEnabled && pubData.notificationEmail) {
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

    const tasks = summaries.map(item => {
        if (!item || !item.publisherId || !item.shiftCount) return Promise.resolve();
        const count = parseInt(item.shiftCount, 10) || 1;
        const title = '¡Nuevo Programa Publicado! 📅';
        const body = `Se ha publicado el programa (${periodLabel}). Tienes ${count} ${count === 1 ? 'turno asignado' : 'turnos asignados'}. Ingresa a la aplicación para revisarlos.`;
        return notifyUsers([item.publisherId], title, body, {
            type: 'schedule_published',
            skipInApp: Boolean(item.inAppCreatedByClient)
        });
    });

    await Promise.all(tasks);
    return { success: true, notified: summaries.length };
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
    schedule: "0 8 * * *",
    timeZone: "America/Asuncion",
    timeoutSeconds: 300 // 5 minutes just in case
}, async (event) => {
    const db = admin.firestore();

    // 1. Calculate Tomorrow's Date in Asuncion Timezone
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Asuncion',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });

    // Add 24 hours to 'now' to get tomorrow
    now.setDate(now.getDate() + 1);
    const tomorrowStr = formatter.format(now); // en-CA format is YYYY-MM-DD naturally

    console.log(`[CEREBRO] Ejecutando recordatorios para el día: ${tomorrowStr}`);

    // 2. Query Shifts for Tomorrow
    const shiftsRef = db.collection('shifts');
    const snapshot = await shiftsRef.where('date', '==', tomorrowStr).get();

    if (snapshot.empty) {
        console.log('[CEREBRO] No hay turnos programados para mañana.');
        return null;
    }

    console.log(`[CEREBRO] Encontrados ${snapshot.size} turnos para mañana.`);

    const emailPromises = [];
    const pushPromises = [];

    // Configure Email Transporter
    const gmailEmail = process.env.GMAIL_EMAIL;
    const gmailPassword = process.env.GMAIL_PASSWORD;
    let transporter = null;
    if (gmailEmail && gmailPassword) {
        transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: gmailEmail,
                pass: gmailPassword
            }
        });
    } else {
        console.log("[CEREBRO] ⚠️ Credenciales de Gmail no configuradas en variables de entorno. Omitiendo recordatorios por email.");
    }

    for (const doc of snapshot.docs) {
        const shiftData = doc.data();
        const participants = getRealParticipantIds(shiftData.participants);

        for (const uid of participants) {
            // Fetch User
            const userDoc = await db.collection('publishers').doc(uid).get();
            if (!userDoc.exists) continue;

            const userData = userDoc.data();
            const locationName = shiftData.location || 'Local';
            const timeSlot = shiftData.time || '--:-- a --:--';

            const title = "Recordatorio de Turno 📅";
            const body = `Hola ${userData.firstName}, recuerda que tienes un turno mañana en ${locationName} (${timeSlot}).`;

            // 0. In-App Notification
            pushPromises.push(
                createInAppNotification(uid, title, body, {
                    type: 'daily_reminder',
                    shiftId: doc.id,
                    dedupeKey: `daily_reminder_${doc.id}_${uid}`
                })
            );

            // 1. Push Notification (all devices)
            pushPromises.push(sendPushToPublisher(uid, userData, title, body));

            // 2. Email Notification
            if (transporter && userData.emailNotificationsEnabled && userData.notificationEmail) {
                const emailHtml = `
                <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #f4f4f4; border-radius: 5px;">
                  <h2 style="color: #333;">📅 Recordatorio de Turno</h2>
                  <p>Hola <strong>${userData.firstName}</strong>,</p>
                  <p>Este es un recordatorio de que tienes un turno programado para mañana.</p>
                  <table style="width: 100%; max-width: 400px; margin-top: 20px; border-collapse: collapse; background-color: #fff; box-shadow: 0 0 10px rgba(0,0,0,0.1);">
                    <tr><td style="padding: 10px; border-bottom: 1px solid #ddd;"><strong>Ubicación:</strong></td><td style="padding: 10px; border-bottom: 1px solid #ddd;">${locationName}</td></tr>
                    <tr><td style="padding: 10px; border-bottom: 1px solid #ddd;"><strong>Horario:</strong></td><td style="padding: 10px; border-bottom: 1px solid #ddd;">${timeSlot}</td></tr>
                    <tr><td style="padding: 10px;"><strong>Fecha:</strong></td><td style="padding: 10px;">Mañana (${tomorrowStr})</td></tr>
                  </table>
                  <p style="margin-top: 20px;">
                    <a href="https://ppam-enc.org/" style="background-color: #5d7aa9; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">Abrir Aplicación</a>
                  </p>
                </div>
                `;

                const mailOptions = {
                    from: `"PPAM Encarnación" <${gmailEmail || 'no-reply@ppam.com'}>`,
                    to: userData.notificationEmail,
                    subject: "Recordatorio de Turno (Mañana)",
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

// Scheduled Cloud Function: 30 minutes after a shift ends, remind participants to fill out the Informe de Turno
exports.sendPostShiftReportReminders = onSchedule({
    schedule: "*/15 * * * *",
    timeZone: "America/Asuncion",
    timeoutSeconds: 300
}, async (event) => {
    const db = admin.firestore();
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
    const nowMinutes = (parseInt(timeParts[0], 10) || 0) * 60 + (parseInt(timeParts[1], 10) || 0);

    console.log(`[CEREBRO] Verificando informes pendientes post-turno para hoy ${todayStr} (Minuto actual: ${nowMinutes})`);

    const snapshot = await db.collection('shifts').where('date', '==', todayStr).get();
    if (snapshot.empty) {
        return null;
    }

    const tasks = [];

    for (const doc of snapshot.docs) {
        const shiftData = doc.data() || {};
        const shiftId = doc.id;

        if (shiftData.reportReminderSent === true) continue;

        const endMinutes = parseShiftEndMinutes(shiftData.time);
        if (endMinutes === null) continue;

        // Check if at least 30 minutes have elapsed since the shift ended (and within the same day)
        const minutesSinceEnd = nowMinutes - endMinutes;
        if (minutesSinceEnd < 30) continue;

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
            const title = '📝 ¡Recuerda tu Informe de Turno!';
            const body = `Esperamos que hayas tenido un excelente turno en ${locationName} (${timeSlot}). Cuando puedas, por favor entra a la aplicación para completar tu breve informe de turno.`;

            console.log(`[CEREBRO] Enviando recordatorio de informe post-turno (${shiftId}) a: ${pendingUids.join(', ')}`);
            for (const uid of pendingUids) {
                tasks.push(notifyUsers([uid], title, body, {
                    type: 'report_reminder',
                    shiftId: shiftId,
                    dedupeKey: `report_reminder_${shiftId}_${uid}`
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
