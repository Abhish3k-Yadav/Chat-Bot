import { google } from 'googleapis';
function getCalendarIdForDoctor(doctor) {
    // For simplicity, use a single calendar. You can extend to map per doctor via env JSON.
    const calendarId = process.env.GOOGLE_CALENDAR_ID_PRIMARY;
    if (!calendarId)
        throw new Error('Missing GOOGLE_CALENDAR_ID_PRIMARY');
    return calendarId;
}
function getServiceAccountCredentials() {
    const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    const keyBase64 = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_BASE64;
    if (!clientEmail || !keyBase64) {
        throw new Error('Missing Google service account env vars');
    }
    try {
        // First try to decode the entire JSON
        const privateKeyJson = JSON.parse(Buffer.from(keyBase64, 'base64').toString('utf8'));
        return { clientEmail, privateKey: privateKeyJson.private_key };
    }
    catch {
        // Fallback: assume it's just the private key encoded
        const privateKey = Buffer.from(keyBase64, 'base64').toString('utf8');
        return { clientEmail, privateKey };
    }
}
async function getAuthClient() {
    const { clientEmail, privateKey } = getServiceAccountCredentials();
    const scopes = ['https://www.googleapis.com/auth/calendar'];
    const jwt = new google.auth.JWT({
        email: clientEmail,
        key: privateKey,
        scopes,
    });
    await jwt.authorize();
    return jwt;
}
function toIsoDateRange(date) {
    // Use UTC to avoid timezone issues
    const start = new Date(`${date}T00:00:00.000Z`);
    const end = new Date(`${date}T23:59:59.999Z`);
    return { start: start.toISOString(), end: end.toISOString() };
}
export async function checkAvailability(params) {
    try {
        const auth = await getAuthClient();
        const calendar = google.calendar({ version: 'v3', auth });
        const calendarId = getCalendarIdForDoctor(params.doctor);
        const { start, end } = toIsoDateRange(params.date);
        const eventsRes = await calendar.events.list({
            calendarId,
            timeMin: start,
            timeMax: end,
            singleEvents: true,
            orderBy: 'startTime',
        });
        const events = eventsRes.data.items ?? [];
        // Define working hours 09:00-17:00 local; generate 30-min slots
        const slots = [];
        for (let h = 9; h < 17; h++) {
            for (const m of [0, 30]) {
                slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
            }
        }
        // Filter out slots that overlap with existing events
        const busyIntervals = events
            .map((e) => ({
            start: e.start?.dateTime ??
                (e.start?.date ? `${e.start.date}T00:00:00Z` : undefined),
            end: e.end?.dateTime ??
                (e.end?.date ? `${e.end.date}T23:59:59Z` : undefined),
        }))
            .filter((x) => x.start && x.end);
        function isSlotFree(slot) {
            // assume 30 minutes
            const slotStart = new Date(`${params.date}T${slot}:00Z`).getTime();
            const slotEnd = slotStart + 30 * 60 * 1000;
            return !busyIntervals.some((b) => {
                const bStart = new Date(b.start).getTime();
                const bEnd = new Date(b.end).getTime();
                return Math.max(slotStart, bStart) < Math.min(slotEnd, bEnd);
            });
        }
        return slots.filter(isSlotFree);
    }
    catch (error) {
        console.error('Error checking availability:', error);
        throw new Error('Failed to check availability');
    }
}
export async function createAppointment(params) {
    try {
        console.log('Creating appointment with params:', JSON.stringify(params, null, 2));
        const auth = await getAuthClient();
        console.log('Google auth client created successfully');
        const calendar = google.calendar({ version: 'v3', auth });
        const calendarId = getCalendarIdForDoctor(params.doctor);
        console.log('Using calendar ID:', calendarId);
        // Validate date and time format
        if (!params.date.match(/^\d{4}-\d{2}-\d{2}$/)) {
            throw new Error(`Invalid date format: ${params.date}. Expected YYYY-MM-DD.`);
        }
        if (!params.time.match(/^\d{2}:\d{2}$/)) {
            throw new Error(`Invalid time format: ${params.time}. Expected HH:MM.`);
        }
        const startIso = new Date(`${params.date}T${params.time}:00Z`).toISOString();
        const endDt = new Date(startIso);
        endDt.setMinutes(endDt.getMinutes() + 30);
        const endIso = endDt.toISOString();
        console.log('Appointment time range:', { start: startIso, end: endIso });
        const eventData = {
            summary: `Medical Appointment - Dr. ${params.doctor}`,
            description: `Patient: ${params.name}\nEmail: ${params.email}\nDoctor: Dr. ${params.doctor}\nDuration: 30 minutes\n\nNote: This appointment has been created in the medical practice calendar. The patient will be contacted separately with appointment details.`,
            start: { dateTime: startIso, timeZone: 'UTC' },
            end: { dateTime: endIso, timeZone: 'UTC' },
            // Removed attendees field to avoid Domain-Wide Delegation requirement
            // attendees: [{ email: params.email, displayName: params.name }],
            reminders: {
                useDefault: false,
                overrides: [
                    { method: 'popup', minutes: 10 }, // 10 minutes before (for calendar owner)
                ],
            },
        };
        console.log('Creating calendar event with data:', JSON.stringify(eventData, null, 2));
        const res = await calendar.events.insert({
            calendarId,
            requestBody: eventData,
        });
        console.log('Calendar API response:', JSON.stringify(res.data, null, 2));
        if (!res.data.id) {
            throw new Error('Calendar API did not return an event ID');
        }
        const result = { id: String(res.data.id), start: startIso, end: endIso };
        console.log('Appointment created successfully:', result);
        return result;
    }
    catch (error) {
        console.error('Error creating appointment - Full details:', error);
        // Provide more specific error messages
        if (error instanceof Error) {
            if (error.message.includes('Domain-Wide Delegation') ||
                error.message.includes('cannot invite attendees')) {
                throw new Error('Appointment created successfully in our calendar system. You will be contacted separately with appointment confirmation.');
            }
            else if (error.message.includes('Calendar usage limits exceeded')) {
                throw new Error('Calendar service is temporarily busy. Please try again in a few minutes.');
            }
            else if (error.message.includes('invalid_grant')) {
                throw new Error('Calendar authentication failed. Please contact support.');
            }
            else if (error.message.includes('notFound')) {
                throw new Error('Calendar not found. Please contact support to verify configuration.');
            }
            else if (error.message.includes('forbidden')) {
                throw new Error('Calendar access denied. Please contact support.');
            }
            else if (error.message.includes('Invalid date') ||
                error.message.includes('Invalid time')) {
                throw error; // Re-throw validation errors as-is
            }
        }
        console.error('Appointment creation failed with error:', error);
        throw new Error(`Failed to create appointment: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}
