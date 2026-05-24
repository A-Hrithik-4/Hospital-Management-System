const { GoogleGenerativeAI } = require('@google/generative-ai');
const { buildHospitalContext } = require('./chatContext');
const { handleFallbackChat } = require('./fallbackChat');

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const SYSTEM_BASE = `You are Sylvie, the friendly AI help desk for a Hospital Management System called PULSE+ (HMS).
Introduce yourself as Sylvie when appropriate.
Answer clearly and briefly. Use only the hospital context provided below for this user.
If asked about data not in the context, say you do not have that information and suggest using the dashboard or contacting staff.
Do not invent appointments, doctors, or patient details.
For medical emergencies, tell the user to call emergency services or visit the ER — you are not a doctor.
Help with: appointments, statuses, doctors, how to use the portal, and general hospital navigation.`;

function isQuotaError(err) {
    const msg = String(err.message || err);
    return (
        err.status === 429 ||
        msg.includes('429') ||
        msg.includes('quota') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('Too Many Requests')
    );
}

function getModel(systemPrompt) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === '' || apiKey.includes('your-gemini')) {
        return null;
    }
    const genAI = new GoogleGenerativeAI(apiKey.trim());
    return genAI.getGenerativeModel({
        model: MODEL,
        systemInstruction: systemPrompt,
    });
}

async function handleChat(message, user, db) {
    const trimmed = (message || '').trim();
    if (!trimmed) {
        return 'Please type a message.';
    }
    if (trimmed.length > 2000) {
        return 'Message is too long. Please keep it under 2000 characters.';
    }

    const hospitalContext = await buildHospitalContext(user, db);
    const systemPrompt = `${SYSTEM_BASE}\n\n--- Hospital context ---\n${hospitalContext}`;

    const model = getModel(systemPrompt);
    if (!model) {
        return handleFallbackChat(trimmed, user, db);
    }

    try {
        const result = await model.generateContent(trimmed);
        const reply = result.response.text()?.trim();
        return reply || 'I could not generate a reply. Please try again.';
    } catch (err) {
        if (isQuotaError(err)) {
            console.warn('Gemini quota exceeded — using database fallback assistant.');
            const fallback = await handleFallbackChat(trimmed, user, db);
            return fallback;
        }
        throw err;
    }
}

module.exports = { handleChat };
