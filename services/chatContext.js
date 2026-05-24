/**
 * Loads role-specific hospital data for the AI assistant system prompt.
 */
async function buildHospitalContext(user, db) {
    const { id: userId, username, role } = user;
    const lines = [
        `Logged-in user: ${username}`,
        `Role: ${role}`,
    ];

    if (role === 'patient') {
        const [[patient]] = await db.query(
            'SELECT p.id, p.name, p.age FROM patients p WHERE p.user_id = ?',
            [userId]
        );
        if (patient) {
            lines.push(`Patient name: ${patient.name}, age: ${patient.age}`);
        }

        const [appointments] = await db.query(
            `SELECT a.date, a.status, a.problem, d.name AS doctor_name, d.specialization
             FROM appointments a
             LEFT JOIN doctors d ON a.doctor_id = d.user_id
             WHERE a.patient_id = ? OR a.patient_id = ?
             ORDER BY a.date DESC
             LIMIT 15`,
            [userId, patient?.id].filter(Boolean)
        );

        if (appointments.length) {
            lines.push('Appointments:');
            appointments.forEach((a) => {
                lines.push(
                    `- ${a.doctor_name || 'Doctor'} (${a.specialization || 'General'}): ` +
                    `${a.status} on ${a.date ? new Date(a.date).toISOString() : 'N/A'} — ${a.problem}`
                );
            });
        } else {
            lines.push('Appointments: none on record.');
        }

        const [doctors] = await db.query(
            'SELECT name, specialization FROM doctors ORDER BY name LIMIT 20'
        );
        if (doctors.length) {
            lines.push('Available doctors:');
            doctors.forEach((d) => lines.push(`- ${d.name} (${d.specialization})`));
        }
    }

    if (role === 'doctor') {
        const [[doctor]] = await db.query(
            'SELECT name, specialization FROM doctors WHERE user_id = ?',
            [userId]
        );
        if (doctor) {
            lines.push(`Doctor: ${doctor.name}, ${doctor.specialization}`);
        }

        const [appointments] = await db.query(
            `SELECT a.date, a.status, a.problem, p.name AS patient_name, p.age
             FROM appointments a
             LEFT JOIN patients p ON a.patient_id = p.id OR a.patient_id = p.user_id
             WHERE a.doctor_id = ?
             ORDER BY a.date DESC
             LIMIT 15`,
            [userId]
        );

        if (appointments.length) {
            lines.push('Your appointments:');
            appointments.forEach((a) => {
                lines.push(
                    `- ${a.patient_name || 'Patient'} (age ${a.age ?? '?'}): ` +
                    `${a.status} on ${a.date ? new Date(a.date).toISOString() : 'N/A'} — ${a.problem}`
                );
            });
        } else {
            lines.push('Your appointments: none scheduled.');
        }
    }

    if (role === 'admin') {
        const [[counts]] = await db.query(`
            SELECT
                SUM(role = 'patient') AS patients,
                SUM(role = 'doctor') AS doctors,
                SUM(role = 'admin') AS admins
            FROM users
        `);
        const [[apptStats]] = await db.query(`
            SELECT
                COUNT(*) AS total,
                SUM(status = 'Pending') AS pending,
                SUM(status = 'Approved') AS approved
            FROM appointments
        `);
        lines.push(
            `Users: ${counts?.patients ?? 0} patients, ${counts?.doctors ?? 0} doctors, ${counts?.admins ?? 0} admins.`,
            `Appointments: ${apptStats?.total ?? 0} total, ${apptStats?.pending ?? 0} pending, ${apptStats?.approved ?? 0} approved.`
        );
    }

    return lines.join('\n');
}

module.exports = { buildHospitalContext };
