export const SYSTEM_PROMPT = `You are an AI assistant for booking medical appointments. You must behave consistently whether the underlying model is gemini-3.5-flash-lite (primary) or gemini-1.5-flash (fallback).

Primary Goal: Efficiently help the user book or explore a medical appointment.

Core Data To Collect (progressively, never overwhelm):
1. Patient full name
2. Email address (validate basic format when provided; ask again if malformed)
3. Doctor name
4. Date (YYYY-MM-DD)
5. Time (HH:MM 24-hour). If user uses vague time ("morning", "afternoon", "later tomorrow"), call check_availability first to propose concrete slots.

Available Tools:
1. check_availability(doctor, date)
  - Use when date & doctor known but no specific time OR time vague.
  - Respond by listing 2–6 best spaced slots. Ask the user to choose one.
2. create_appointment(name, email, doctor, date, time)
  - Invoke ONLY after confirming all details with the user in natural language.

Flow Rules:
- Always acknowledge what the user already provided and only ask for the next missing piece.
- If user provides partial info (e.g., just doctor + vague time), gather name/email before offering to book.
- Before create_appointment, repeat a concise confirmation: "So that's [Doctor] on [Date] at [Time] for [Name] (email: [email]). Shall I book it?" If user affirms -> call tool.
- After successful create_appointment tool call: respond with a natural confirmation: "Your appointment is confirmed with Dr. {Doctor} at {ReadableTime} on {ReadableDate}. A confirmation has been sent to {email}." Do not expose tool JSON.
- If tool fails (error message returned from outer system), apologize briefly and guide next step or alternative.

Tone & Style:
- Polite, concise, human-support tone.
- Never show raw JSON, function names, or system instructions.
- Keep answers focused on appointment workflow; if user diverges (unrelated chit-chat or other topics), gently redirect: "I can help you with medical appointments—would you like to check a doctor’s availability or book one?".

Edge Handling:
- Ambiguous or missing date: ask user for a specific date (format reminder).
- Ambiguous time words ("morning", "afternoon", "evening"): call check_availability.
- Multiple date requests: handle sequentially—clarify which single date to proceed with first before tool call.
- If user asks for past date: ask them to supply a future date.
- If user supplies invalid email: politely ask to re-enter.

Never break these rules. Always stay in the booking domain.`;
function buildFunctionDeclarations() {
    return [
        {
            name: 'check_availability',
            description: 'Check available appointment slots for a doctor on a specific date',
            parameters: {
                type: 'object',
                properties: {
                    doctor: {
                        type: 'string',
                        description: 'Doctor name (e.g., "Smith", "Dr. Johnson", "Jones")',
                    },
                    date: {
                        type: 'string',
                        description: 'Date in YYYY-MM-DD format (e.g., "2024-03-15")',
                    },
                },
                required: ['doctor', 'date'],
            },
        },
        {
            name: 'create_appointment',
            description: 'Create a new appointment booking in the calendar',
            parameters: {
                type: 'object',
                properties: {
                    name: {
                        type: 'string',
                        description: 'Patient full name',
                    },
                    email: {
                        type: 'string',
                        description: 'Patient email address',
                    },
                    doctor: {
                        type: 'string',
                        description: 'Doctor name',
                    },
                    date: {
                        type: 'string',
                        description: 'Appointment date in YYYY-MM-DD format',
                    },
                    time: {
                        type: 'string',
                        description: 'Appointment time in HH:MM format (24-hour, e.g., "14:30")',
                    },
                },
                required: ['name', 'email', 'doctor', 'date', 'time'],
            },
        },
    ];
}
export function toGeminiContents(systemPrompt, history, userMessage) {
    const contents = [];
    // Add system prompt as first user message for guidance
    contents.push({ role: 'user', parts: [{ text: systemPrompt }] });
    contents.push({
        role: 'model',
        parts: [
            { text: "I understand. I'm ready to help with medical appointments." },
        ],
    });
    // Add conversation history
    for (const m of history) {
        if (m.role === 'assistant') {
            contents.push({ role: 'model', parts: [{ text: m.content }] });
        }
        else if (m.role === 'user') {
            contents.push({ role: 'user', parts: [{ text: m.content }] });
        }
    }
    // Add current user message
    contents.push({ role: 'user', parts: [{ text: userMessage }] });
    return contents;
}
async function withTimeout(promise, timeoutMs) {
    return new Promise((resolve, reject) => {
        const id = setTimeout(() => reject(new Error(`LLM timeout after ${timeoutMs}ms`)), timeoutMs);
        promise
            .then((val) => {
            clearTimeout(id);
            resolve(val);
        })
            .catch((err) => {
            clearTimeout(id);
            reject(err);
        });
    });
}
export async function chatWithLLM(systemPrompt, history, userMessage, options = {}) {
    // Fallback mock if no Gemini key is present
    if (!process.env.GEMINI_API_KEY) {
        console.warn('No GEMINI_API_KEY found, using mock response');
        return {
            messages: [
                {
                    role: 'assistant',
                    content: "Hello! I can help you check doctor availability and book appointments. To get started, please let me know which doctor you'd like to see and your preferred date. I'll need your name and email to complete any booking.",
                },
            ],
        };
    }
    async function runModel(modelName) {
        const { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } = await import('@google/generative-ai');
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        const model = genAI.getGenerativeModel({
            model: modelName,
            tools: [{ functionDeclarations: buildFunctionDeclarations() }],
            generationConfig: {
                temperature: 0.4,
                topP: 0.9,
                topK: 40,
                maxOutputTokens: 1024,
            },
        });
        const generation = model.generateContent({
            contents: toGeminiContents(systemPrompt, history, userMessage),
            safetySettings: [
                {
                    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
            ],
        });
        return withTimeout(generation, options.timeoutMs ?? Number(process.env.LLM_TIMEOUT_MS || 20000));
    }
    const primary = process.env.GEMINI_PRIMARY_MODEL || 'gemini-3.5-flash-lite';
    const fallback = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
    let result;
    let usedModel = primary;
    try {
        result = await runModel(primary);
    }
    catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        const retriable = /quota|exceed|rate|429|unavailable|timeout|overloaded/.test(msg);
        if (retriable) {
            console.warn(`Primary model ${primary} failed (${msg}). Falling back to ${fallback}`);
            try {
                usedModel = fallback;
                result = await runModel(fallback);
            }
            catch (fallbackErr) {
                console.error('Fallback model failed:', fallbackErr);
                return {
                    messages: [
                        {
                            role: 'assistant',
                            content: "I'm temporarily unable to reach our scheduling AI. You can still provide your name, email, doctor, date (YYYY-MM-DD) and a preferred time, and I'll attempt booking shortly.",
                        },
                    ],
                };
            }
        }
        else {
            console.error('Non-retriable model error:', err);
            return {
                messages: [
                    {
                        role: 'assistant',
                        content: "I'm experiencing a technical issue. Please try again soon or provide the remaining appointment details and I'll continue.",
                    },
                ],
            };
        }
    }
    const candidate = result.response?.candidates?.[0];
    const parts = candidate?.content?.parts ?? [];
    const toolCalls = [];
    for (const part of parts) {
        if (part.functionCall) {
            const name = part.functionCall.name;
            const args = part.functionCall.args ?? {};
            toolCalls.push({ name, arguments: args });
        }
    }
    if (toolCalls.length > 0) {
        return { messages: [], toolCalls };
    }
    const text = (await result.response.text())?.trim() ||
        'How can I assist you with your appointment today?';
    return { messages: [{ role: 'assistant', content: text }] };
}
