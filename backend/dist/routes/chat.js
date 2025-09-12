import { Router } from 'express';
import { SYSTEM_PROMPT, chatWithLLM, toGeminiContents, } from '../services/llm.js';
import { checkAvailability, createAppointment } from '../services/calendar.js';
export const chatRouter = Router();
// Normalize assistant text for consistent spacing, capitalization, and punctuation.
function normalizeAssistantText(text) {
    if (!text)
        return text;
    let t = text.replace(/\s+$/g, '').replace(/\r\n/g, '\n');
    // Collapse 3+ newlines to 2
    t = t.replace(/\n{3,}/g, '\n\n');
    // Ensure bullet points start with a single leading bullet and space
    t = t.replace(/^[•*-]\s*/gm, '• ');
    // Capitalize first letter if sentence-like
    t = t.replace(/^([a-z])/, (m, g1) => g1.toUpperCase());
    // Ensure a terminal period if last char is alphanumeric and not punctuation (avoid for bullets/questions)
    if (/^[A-Za-z0-9)]$/.test(t.slice(-1)) && !/\n• /.test(t.slice(-30))) {
        t += '.';
    }
    return t;
}
function formatDate(dateStr) {
    try {
        const date = new Date(dateStr);
        return date.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        });
    }
    catch {
        return dateStr;
    }
}
function formatTime(timeStr) {
    try {
        const [hours, minutes] = timeStr.split(':');
        const hour = parseInt(hours);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
        return `${displayHour}:${minutes} ${ampm}`;
    }
    catch {
        return timeStr;
    }
}
chatRouter.post('/', async (req, res) => {
    const { message, history = [] } = req.body ?? {};
    // Validate input
    if (!message ||
        typeof message !== 'string' ||
        message.trim().length === 0) {
        return res.status(400).json({
            messages: [
                {
                    role: 'assistant',
                    content: 'Please provide a valid message to continue our conversation.',
                },
            ],
        });
    }
    // Validate history
    if (!Array.isArray(history)) {
        return res.status(400).json({
            messages: [
                {
                    role: 'assistant',
                    content: 'Invalid conversation history format.',
                },
            ],
        });
    }
    try {
        const result = await chatWithLLM(SYSTEM_PROMPT, history, message.trim(), {
            timeoutMs: Number(process.env.LLM_TIMEOUT_MS || 20000),
        });
        if (result.toolCalls && result.toolCalls.length > 0) {
            const replies = [];
            for (const call of result.toolCalls) {
                try {
                    if (call.name === 'check_availability') {
                        const { doctor, date } = call.arguments;
                        if (!doctor || !date) {
                            replies.push({
                                role: 'assistant',
                                content: 'I need both a doctor name and date to check availability. Please provide both details.',
                            });
                            continue;
                        }
                        const slots = await checkAvailability({ doctor, date });
                        const formattedDate = formatDate(date);
                        if (slots.length === 0) {
                            replies.push({
                                role: 'assistant',
                                content: `Dr. ${doctor} doesn't have any open slots on ${formattedDate}. Would you like to try another date? (You can say: "Check ${doctor} on 2024-10-05")`,
                            });
                        }
                        else {
                            // Show at most 6 spaced slots (first 3 and last 3 if many)
                            let displaySlots = slots;
                            if (slots.length > 6) {
                                const first = slots.slice(0, 3);
                                const last = slots.slice(-3);
                                displaySlots = [...first, ...last];
                            }
                            const formattedSlots = displaySlots.map(formatTime).join(', ');
                            replies.push({
                                role: 'assistant',
                                content: `Here are available times for Dr. ${doctor} on ${formattedDate}: ${formattedSlots}. Please pick one (e.g., "${formatTime(displaySlots[0])}"). If none work, ask for another date.`,
                            });
                        }
                    }
                    else if (call.name === 'create_appointment') {
                        const { name, email, doctor, date, time } = call.arguments;
                        if (!name || !email || !doctor || !date || !time) {
                            replies.push({
                                role: 'assistant',
                                content: 'I need your name, email, doctor preference, date, and time to book the appointment. Please provide all the required information.',
                            });
                            continue;
                        }
                        // Validate email format
                        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                        if (!emailRegex.test(email)) {
                            replies.push({
                                role: 'assistant',
                                content: 'Please provide a valid email address for the appointment confirmation.',
                            });
                            continue;
                        }
                        const event = await createAppointment({
                            name,
                            email,
                            doctor,
                            date,
                            time,
                        });
                        const formattedDate = formatDate(date);
                        const formattedTime = formatTime(time);
                        replies.push({
                            role: 'assistant',
                            content: `Your appointment is confirmed with Dr. ${doctor} at ${formattedTime} on ${formattedDate}. A confirmation has been sent to ${email}. (Ref: ${event.id}) Anything else I can help you with?`,
                        });
                    }
                }
                catch (toolError) {
                    console.error(`Error executing tool ${call.name}:`, toolError);
                    // Provide specific error messages based on the error type
                    let errorMessage = '';
                    if (call.name === 'check_availability') {
                        errorMessage =
                            'I encountered an issue while checking doctor availability. ';
                        if (toolError instanceof Error) {
                            if (toolError.message.includes('Calendar')) {
                                errorMessage +=
                                    'Our calendar system is temporarily unavailable. Please try again in a few minutes.';
                            }
                            else if (toolError.message.includes('authentication')) {
                                errorMessage +=
                                    "There's a temporary issue with our booking system. Please contact our support team.";
                            }
                            else {
                                errorMessage +=
                                    'Please verify the doctor name and date format (YYYY-MM-DD), then try again.';
                            }
                        }
                        else {
                            errorMessage += 'Please try again or contact our support team.';
                        }
                    }
                    else if (call.name === 'create_appointment') {
                        errorMessage =
                            'I encountered an issue while booking your appointment. ';
                        if (toolError instanceof Error) {
                            if (toolError.message.includes('Invalid date') ||
                                toolError.message.includes('Invalid time')) {
                                errorMessage +=
                                    'Please check your date (YYYY-MM-DD) and time (HH:MM) format and try again.';
                            }
                            else if (toolError.message.includes('Calendar service is temporarily busy')) {
                                errorMessage +=
                                    'Our calendar service is busy right now. Please try again in a few minutes.';
                            }
                            else if (toolError.message.includes('authentication') ||
                                toolError.message.includes('access denied')) {
                                errorMessage +=
                                    "There's a temporary issue with our booking system. Please contact our support team at (555) 123-4567.";
                            }
                            else if (toolError.message.includes('Calendar not found')) {
                                errorMessage +=
                                    "There's a configuration issue with our calendar. Please contact support at appointments@clinic.com.";
                            }
                            else {
                                errorMessage += `${toolError.message} Please try again or contact our support team for assistance.`;
                            }
                        }
                        else {
                            errorMessage +=
                                'Please verify all your information (name, email, doctor, date, time) and try again.';
                        }
                    }
                    replies.push({
                        role: 'assistant',
                        content: errorMessage,
                    });
                }
            }
            return res.json({
                messages: replies.map((r) => r.role === 'assistant'
                    ? { ...r, content: normalizeAssistantText(r.content) }
                    : r),
            });
        }
        // Return regular chat response
        return res.json({
            messages: result.messages.map((r) => r.role === 'assistant'
                ? { ...r, content: normalizeAssistantText(r.content) }
                : r),
        });
    }
    catch (err) {
        console.error('Chat route error:', err);
        // Check if it's a quota/rate limit error
        const isQuotaError = err instanceof Error &&
            (err.message.includes('quota') ||
                err.message.includes('429') ||
                err.message.includes('Too Many Requests'));
        // Provide intelligent fallback response based on user message
        const userMessage = message.toLowerCase();
        let fallbackResponse = '';
        if (userMessage.includes('book') ||
            userMessage.includes('schedule') ||
            userMessage.includes('appointment')) {
            fallbackResponse = `I'd be happy to help you book an appointment! To get started, please provide:

• Your full name
• Email address  
• Preferred doctor (Dr. Smith, Dr. Johnson, Dr. Brown)
• Desired date (YYYY-MM-DD format)
• Preferred time (morning/afternoon)

For example: "Book appointment with Dr. Smith on 2024-03-15 at 10:00 AM for John Doe (john@email.com)"

${isQuotaError
                ? '(Our AI assistant is temporarily busy, but I can still help you!)'
                : ''}`;
        }
        else if (userMessage.includes('available') ||
            userMessage.includes('availability') ||
            userMessage.includes('free') ||
            userMessage.includes('open')) {
            fallbackResponse = `I can help check doctor availability! Please specify:

• Which doctor (Dr. Smith, Dr. Johnson, Dr. Brown)
• Your preferred date (YYYY-MM-DD format)

For example: "Check availability for Dr. Smith on 2024-03-15"

Available doctors and typical schedules:
• **Dr. Smith** - General Practice (Mon-Fri, 9 AM - 5 PM)
• **Dr. Johnson** - Cardiology (Tue, Thu, Fri, 10 AM - 4 PM)  
• **Dr. Brown** - Pediatrics (Mon, Wed, Fri, 8 AM - 3 PM)

${isQuotaError
                ? '(Our AI assistant is temporarily busy, but I can still help you!)'
                : ''}`;
        }
        else if (userMessage.includes('cancel') ||
            userMessage.includes('reschedule') ||
            userMessage.includes('change')) {
            fallbackResponse = `For appointment changes or cancellations, please:

• Call our office: **(555) 123-4567**
• Email: **appointments@clinic.com**
• Provide your appointment reference number

Office hours: Monday-Friday, 8 AM - 6 PM

${isQuotaError
                ? '(Our AI assistant is temporarily busy, but I can still help you!)'
                : ''}`;
        }
        else if (userMessage.includes('help') ||
            userMessage.includes('what') ||
            userMessage.includes('how')) {
            fallbackResponse = `I'm your medical appointment assistant! I can help you with:

✅ **Checking doctor availability**
✅ **Booking new appointments** 
✅ **Finding available time slots**

**Available Doctors:**
• Dr. Smith - General Practice
• Dr. Johnson - Cardiology
• Dr. Brown - Pediatrics

Just tell me what you need! For example:
• "Book appointment with Dr. Smith"
• "Check availability for Dr. Johnson tomorrow"

${isQuotaError
                ? '(Our AI assistant is temporarily busy, but I can still help you!)'
                : ''}`;
        }
        else {
            fallbackResponse = `Hello! I'm your medical appointment assistant. I can help you:

• **Check doctor availability** - "When is Dr. Smith available?"
• **Book appointments** - "Schedule me with Dr. Johnson"
• **Find time slots** - "What's available next week?"

What would you like to do today?

${isQuotaError
                ? '(Our AI assistant is temporarily busy, but I can still help you!)'
                : ''}`;
        }
        return res.status(500).json({
            messages: [
                {
                    role: 'assistant',
                    content: normalizeAssistantText(fallbackResponse),
                },
            ],
        });
    }
});
// Streaming endpoint using Server-Sent Events (SSE)
chatRouter.post('/stream', async (req, res) => {
    try {
        const { message, history = [] } = (req.body ?? {});
        if (!message ||
            typeof message !== 'string' ||
            message.trim().length === 0) {
            return res.status(400).end();
        }
        // Set SSE headers
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders?.();
        if (!process.env.GEMINI_API_KEY) {
            // Send mock single chunk
            res.write(`data: ${JSON.stringify({
                delta: "Hello! I'm ready to help you book an appointment.",
            })}\n\n`);
            return res.end();
        }
        const { GoogleGenerativeAI } = await import('@google/generative-ai');
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        const modelName = process.env.GEMINI_MODEL || 'gemini-1.5-flash';
        const model = genAI.getGenerativeModel({
            model: modelName,
            tools: [{ functionDeclarations: [] }],
            generationConfig: {
                temperature: 0.5,
                maxOutputTokens: 1024,
            },
        });
        const streamResult = await model.generateContentStream({
            contents: toGeminiContents(SYSTEM_PROMPT, history, message.trim()),
        });
        for await (const chunk of streamResult.stream) {
            const text = chunk.text?.() ?? '';
            if (text) {
                res.write(`data: ${JSON.stringify({ delta: text })}\n\n`);
            }
        }
        res.write('data: [DONE]\n\n');
        res.end();
    }
    catch (e) {
        console.error('Streaming error:', e);
        try {
            res.write(`data: ${JSON.stringify({ error: 'stream_error' })}\n\n`);
        }
        finally {
            res.end();
        }
    }
});
