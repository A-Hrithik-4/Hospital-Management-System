const { buildHospitalContext } = require('./chatContext');

/**
 * Free local assistant when Gemini/OpenAI quota is exceeded.
 * Uses your MySQL data — no external API.
 */
async function handleFallbackChat(message, user, db) {
    const text = (message || '').toLowerCase();
    const context = await buildHospitalContext(user, db);

    if (/^(hi|hello|hey)\b/.test(text)) {
        return `Hello ${user.username}! I'm Sylvie (offline mode). Ask about appointments, doctors, or how to use the portal.`;
    }

    if (/emergency|urgent|911|108/.test(text)) {
        return 'For emergencies, call your local emergency number or go to the nearest ER. This chat is not for emergency medical care.';
    }

    if (/how to book|book appointment|make appointment/.test(text)) {
        return user.role === 'patient'
            ? 'Go to your Patient Dashboard, pick a doctor, choose date/time, describe your problem, and submit. Status will show as Pending until the doctor approves.'
            : 'Only patients can book appointments from the Patient Dashboard.';
    }

    if (/doctor|specialist|physician/.test(text)) {
        if (/list|available|who|all|show/.test(text) || text.includes('doctor')) {
            return `Here is doctor info from your records:\n\n${extractSection(context, 'Available doctors', 'Appointments')}`;
        }
    }

    if (/appointment|visit|schedule/.test(text)) {
        const section = user.role === 'doctor'
            ? extractSection(context, 'Your appointments', null)
            : extractSection(context, 'Appointments', 'Available doctors');
        if (section && !section.includes('none')) {
            return `Your appointment records:\n\n${section}`;
        }
        return 'No appointments found in your records. Use the dashboard to book or manage visits.';
    }

    if (/pending|approved|status/.test(text)) {
        return `Status summary from your data:\n\n${context}`;
    }

    if (user.role === 'admin' && /user|stat|count|admin/.test(text)) {
        return `System overview:\n\n${context}`;
    }

    if (/help|what can you/.test(text)) {
        return [
            'I am running in offline mode (API quota reached). I can still help with:',
            '• Your appointments',
            '• Doctor list',
            '• How to book a visit',
            '• Basic portal guidance',
            '',
            'Your current data:',
            context,
        ].join('\n');
    }

    return [
        'Sylvie here — Gemini quota is used up, so I am answering from your hospital database (offline mode).',
        '',
        'Try asking: "my appointments", "list doctors", or "how to book".',
        '',
        'Your data:',
        context,
    ].join('\n');
}

function extractSection(text, startLabel, endLabel) {
    const start = text.indexOf(startLabel);
    if (start === -1) return '';
    const from = start + startLabel.length;
    const end = endLabel ? text.indexOf(endLabel, from) : -1;
    const slice = end === -1 ? text.slice(from) : text.slice(from, end);
    return slice.trim();
}

module.exports = { handleFallbackChat };
