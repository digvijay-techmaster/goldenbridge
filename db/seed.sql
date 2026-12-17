-- GoldenBridge sample data. Everything here is made up (is_synthetic = true).
-- No real people, no real patients, no real hospitals.
-- Safe to run again: it empties the tables first.

TRUNCATE verifications, request_events, donor_history, match_candidates, blood_requests,
         emergency_requests, donors, blood_inventory, case_requirements,
         hospital_capabilities, hospitals, users RESTART IDENTITY CASCADE;

-- 1. The rules: what each type of emergency needs.
-- SAMPLE RULES ONLY. A doctor must review these before any real use.
INSERT INTO case_requirements (case_type, required_capabilities, description) VALUES
 ('road_accident_major', '{"max_trauma_level": 2, "needs_icu": true}',
  'Serious road accident: trauma centre with ICU'),
 ('head_injury', '{"max_trauma_level": 2, "needs_icu": true, "speciality": "neuro"}',
  'Head injury: trauma centre, ICU and neurosurgery'),
 ('fracture', '{"speciality": "ortho"}',
  'Broken bones: orthopaedics'),
 ('burns', '{"speciality": "burns"}',
  'Burns: burns unit'),
 ('cardiac', '{"needs_icu": true, "speciality": "cardiac"}',
  'Heart emergency: ICU and cardiology');

-- 2. 60 made-up hospitals placed at random inside the Bengaluru area
INSERT INTO hospitals (name, location, is_24x7, is_blood_bank, contact_phone, is_synthetic)
SELECT 'Sample Hospital ' || lpad(g::text, 3, '0'),
       ST_SetSRID(ST_MakePoint(77.45 + random() * 0.30, 12.85 + random() * 0.28), 4326)::geography,
       random() < 0.75,
       random() < 0.50,
       '+91 80000 ' || lpad(g::text, 5, '0'),
       true
FROM generate_series(1, 60) AS g;

-- 3. What each hospital can treat (chosen by chance)
INSERT INTO hospital_capabilities (hospital_id, trauma_level, has_icu, specialities)
SELECT h.hospital_id,
       CASE WHEN h.r < 0.15 THEN 1 WHEN h.r < 0.40 THEN 2 WHEN h.r < 0.70 THEN 3 ELSE NULL END,
       random() < 0.70,
       array_remove(ARRAY[
           CASE WHEN random() < 0.40 THEN 'neuro'::text END,
           CASE WHEN random() < 0.50 THEN 'ortho'::text END,
           CASE WHEN random() < 0.20 THEN 'burns'::text END,
           CASE WHEN random() < 0.40 THEN 'cardiac'::text END,
           CASE WHEN random() < 0.30 THEN 'obstetric'::text END
       ], NULL)
FROM (SELECT hospital_id, random() AS r FROM hospitals) AS h;

-- 4. Blood stock at the hospitals that have a blood bank
INSERT INTO blood_inventory (hospital_id, blood_group, units_available)
SELECT h.hospital_id, bg.blood_group, (random() * 30)::int
FROM hospitals AS h
CROSS JOIN (VALUES ('A+'),('A-'),('B+'),('B-'),('AB+'),('AB-'),('O+'),('O-')) AS bg(blood_group)
WHERE h.is_blood_bank;

-- 5. 2000 made-up donor accounts (fake names, fake phone numbers)
INSERT INTO users (role, full_name, phone, email, is_synthetic)
SELECT 'donor',
       'Sample Donor ' || lpad(g::text, 4, '0'),
       '+91 90000 ' || lpad(g::text, 5, '0'),
       'donor' || g || '@example.invalid',
       true
FROM generate_series(1, 2000) AS g;

-- 6. The donor details: blood group mix, location, last donation, availability
INSERT INTO donors (user_id, blood_group, approx_location, last_donation_date,
                    available_flag, verified_flag, is_synthetic)
SELECT u.user_id,
       CASE WHEN u.r < 0.36 THEN 'O+'  WHEN u.r < 0.67 THEN 'B+'
            WHEN u.r < 0.88 THEN 'A+'  WHEN u.r < 0.95 THEN 'AB+'
            WHEN u.r < 0.97 THEN 'O-'  WHEN u.r < 0.985 THEN 'B-'
            WHEN u.r < 0.995 THEN 'A-' ELSE 'AB-' END,
       ST_SetSRID(ST_MakePoint(77.45 + random() * 0.30, 12.85 + random() * 0.28), 4326)::geography,
       CASE WHEN random() < 0.40 THEN NULL ELSE current_date - (random() * 400)::int END,
       random() < 0.80,
       random() < 0.85,
       true
FROM (SELECT user_id, random() AS r FROM users WHERE role = 'donor' AND is_synthetic) AS u;

-- Count the rows in every table
SELECT 'users' AS table_name, count(*) AS rows FROM users
UNION ALL SELECT 'hospitals',             count(*) FROM hospitals
UNION ALL SELECT 'hospital_capabilities', count(*) FROM hospital_capabilities
UNION ALL SELECT 'case_requirements',     count(*) FROM case_requirements
UNION ALL SELECT 'blood_inventory',       count(*) FROM blood_inventory
UNION ALL SELECT 'donors',                count(*) FROM donors;
