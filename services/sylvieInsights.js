/**
 * Role-specific hologram stats — must match each dashboard's data model.
 */
async function getSylvieInsights(user, db) {
    const { id: userId, role } = user;

    if (role === 'patient') {
        const [[patient]] = await db.query(
            'SELECT id FROM patients WHERE user_id = ?',
            [userId]
        );
        const patientRowId = patient?.id;
        const ids = [userId, patientRowId].filter((x) => x != null);
        const placeholders = ids.map(() => '?').join(', ');

        const [[appt]] = await db.query(
            `SELECT
                COUNT(*) AS total,
                SUM(LOWER(TRIM(status)) = 'pending') AS pending,
                SUM(LOWER(TRIM(status)) IN ('rejected', 'rescheduled')) AS rejected,
                SUM(LOWER(TRIM(status)) = 'approved') AS approved
             FROM appointments
             WHERE patient_id IN (${placeholders})`,
            ids
        );

        return {
            role: 'patient',
            cards: [
                { icon: '📅', label: 'My visits', value: String(appt?.total ?? 0), sub: 'All appointments' },
                { icon: '⏳', label: 'Pending', value: String(appt?.pending ?? 0), sub: 'Awaiting doctor' },
                { icon: '✕', label: 'Declined', value: String(appt?.rejected ?? 0), sub: 'Rejected / rescheduled' },
            ],
        };
    }

    if (role === 'doctor') {
        const [[appt]] = await db.query(
            `SELECT
                COUNT(*) AS total,
                SUM(LOWER(TRIM(status)) = 'pending') AS pending,
                SUM(LOWER(TRIM(status)) = 'approved') AS approved,
                SUM(LOWER(TRIM(status)) IN ('rejected', 'rescheduled')) AS declined
             FROM appointments WHERE doctor_id = ?`,
            [userId]
        );
        const [[today]] = await db.query(
            `SELECT COUNT(*) AS n FROM appointments
             WHERE doctor_id = ? AND DATE(date) = CURDATE()`,
            [userId]
        );

        return {
            role: 'doctor',
            cards: [
                { icon: '⏳', label: 'Pending', value: String(appt?.pending ?? 0), sub: 'Needs your review' },
                { icon: '✓', label: 'Approved', value: String(appt?.approved ?? 0), sub: 'You confirmed' },
                { icon: '📆', label: 'Today', value: String(today?.n ?? 0), sub: `${appt?.total ?? 0} total requests` },
            ],
        };
    }

    if (role === 'admin') {
        const [[users]] = await db.query(`
            SELECT SUM(role = 'patient') AS p, SUM(role = 'doctor') AS d FROM users
        `);
        const [[appt]] = await db.query(`
            SELECT COUNT(*) AS total,
                   SUM(LOWER(TRIM(status)) = 'pending') AS pending
            FROM appointments
        `);

        return {
            role: 'admin',
            cards: [
                { icon: '👥', label: 'Patients', value: String(users?.p ?? 0), sub: 'Registered users' },
                { icon: '🩺', label: 'Doctors', value: String(users?.d ?? 0), sub: 'Medical staff' },
                { icon: '⚡', label: 'Queue', value: String(appt?.pending ?? 0), sub: `${appt?.total ?? 0} appointments` },
            ],
        };
    }

    return { role: 'guest', cards: [] };
}

module.exports = { getSylvieInsights };
