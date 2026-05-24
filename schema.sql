-- ============================================
--  Hospital Management System — Schema + Seed
--  DBMS Academic Project
-- ============================================

CREATE DATABASE IF NOT EXISTS vitals_db;
USE vitals_db;

-- 1. Users (auth table — single source of identity)
CREATE TABLE IF NOT EXISTS users (
    id       INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50)  NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role     ENUM('patient', 'doctor', 'admin') NOT NULL
);

-- 2. Doctors (profile linked to users.id)
CREATE TABLE IF NOT EXISTS doctors (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    user_id        INT          NOT NULL UNIQUE,
    name           VARCHAR(100) NOT NULL,
    specialization VARCHAR(100) NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. Patients (profile linked to users.id)
CREATE TABLE IF NOT EXISTS patients (
    id      INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT          NOT NULL UNIQUE,
    name    VARCHAR(100) NOT NULL,
    age     INT          NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 4. Appointments
--    patient_id → users.id   (the logged-in patient's user row)
--    doctor_id  → users.id   (the targeted doctor's user row)
--    This lets us JOIN back to doctors/patients via their user_id columns.
CREATE TABLE IF NOT EXISTS appointments (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    patient_id       INT      NOT NULL,
    doctor_id        INT      NOT NULL,
    date             DATETIME NOT NULL,
    status           ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    problem          TEXT     NOT NULL,
    alternative_date DATETIME DEFAULT NULL,
    doctor_notes     TEXT     DEFAULT NULL,
    FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (doctor_id)  REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================
--  Sample Data
-- ============================================

-- Admin
INSERT INTO users (username, password, role) VALUES ('admin_vitals', 'admin456', 'admin');

-- 12 Doctors
INSERT INTO users (username, password, role) VALUES
  ('dr_arjun',    'pass456', 'doctor'),
  ('dr_priya',    'pass456', 'doctor'),
  ('dr_rahul',    'pass456', 'doctor'),
  ('dr_sneha',    'pass456', 'doctor'),
  ('dr_karan',    'pass456', 'doctor'),
  ('dr_meera',    'pass456', 'doctor'),
  ('dr_vikram',   'pass456', 'doctor'),
  ('dr_ananya',   'pass456', 'doctor'),
  ('dr_rohit',    'pass456', 'doctor'),
  ('dr_kavya',    'pass456', 'doctor'),
  ('dr_aditya',   'pass456', 'doctor'),
  ('dr_pooja',    'pass456', 'doctor');

INSERT INTO doctors (user_id, name, specialization) VALUES
  ((SELECT id FROM users WHERE username='dr_arjun'),    'Dr. Arjun Malhotra', 'Cardiology'),
  ((SELECT id FROM users WHERE username='dr_priya'),    'Dr. Priya Nair', 'Neurology'),
  ((SELECT id FROM users WHERE username='dr_rahul'),    'Dr. Rahul Verma', 'Orthopedics'),
  ((SELECT id FROM users WHERE username='dr_sneha'),    'Dr. Sneha Kapoor', 'Pediatrics'),
  ((SELECT id FROM users WHERE username='dr_karan'),    'Dr. Karan Mehta', 'Dermatology'),
  ((SELECT id FROM users WHERE username='dr_meera'),    'Dr. Meera Iyer', 'Oncology'),
  ((SELECT id FROM users WHERE username='dr_vikram'),   'Dr. Vikram Reddy', 'Psychiatry'),
  ((SELECT id FROM users WHERE username='dr_ananya'),   'Dr. Ananya Sharma', 'Gynecology'),
  ((SELECT id FROM users WHERE username='dr_rohit'),    'Dr. Rohit Desai', 'Emergency Medicine'),
  ((SELECT id FROM users WHERE username='dr_kavya'),    'Dr. Kavya Menon', 'Endocrinology'),
  ((SELECT id FROM users WHERE username='dr_aditya'),   'Dr. Aditya Joshi', 'Gastroenterology'),
  ((SELECT id FROM users WHERE username='dr_pooja'),    'Dr. Pooja Kulkarni', 'Ophthalmology');

-- 3 Patients
INSERT INTO users (username, password, role) VALUES
  ('pat_anish',  'pass456', 'patient'),
  ('pat_riya',   'pass456', 'patient'),
  ('pat_varun',  'pass456', 'patient');

INSERT INTO patients (user_id, name, age) VALUES
  ((SELECT id FROM users WHERE username='pat_anish'), 'Anish Rao', 29),
  ((SELECT id FROM users WHERE username='pat_riya'),  'Riya Sharma', 24),
  ((SELECT id FROM users WHERE username='pat_varun'), 'Varun Nair', 41);

-- Sample Appointments (standard rows)
-- NOTE: patient_id and doctor_id both reference users.id
INSERT INTO appointments (patient_id, doctor_id, date, status, problem) VALUES
(
  (SELECT id FROM users WHERE username='pat_anish'),
  (SELECT id FROM users WHERE username='dr_arjun'),
  '2026-08-10 10:30:00', 'Pending', 'Chest discomfort and breathing difficulty'
),
(
  (SELECT id FROM users WHERE username='pat_riya'),
  (SELECT id FROM users WHERE username='dr_priya'),
  '2026-08-12 14:00:00', 'Approved', 'Frequent headaches and dizziness'
),
(
  (SELECT id FROM users WHERE username='pat_varun'),
  (SELECT id FROM users WHERE username='dr_rahul'),
  '2026-08-15 16:45:00', 'Pending', 'Lower back pain after physical activity'
);

-- Pre-seeded counter-offer
-- Log in as pat_riya / pass456 to test the Accept / Dismiss flow.
INSERT INTO appointments (patient_id, doctor_id, date, status, problem, alternative_date, doctor_notes) VALUES
(
  (SELECT id FROM users WHERE username='pat_riya'),
  (SELECT id FROM users WHERE username='dr_sneha'),
  '2026-08-11 09:00:00', 'Rejected', 'Routine health consultation',
  '2026-08-18 11:30:00', 'Requested slot unavailable. Please confirm the alternate timing.'
);