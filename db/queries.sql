-- GoldenBridge first location queries.
-- "here" is a point near MG Road, Bengaluru. PostGIS wants LONGITUDE first, then LATITUDE.
\set here 'ST_SetSRID(ST_MakePoint(77.6070, 12.9756), 4326)::geography'
\set ctype 'road_accident_major'

\echo '--- A. The 5 hospitals closest to "here" ---'
SELECT hospital_id, name, is_24x7,
       round((ST_Distance(location, :here) / 1000)::numeric, 2) AS km
FROM hospitals
ORDER BY location <-> :here
LIMIT 5;

\echo '--- B. The 3 closest 24x7 hospitals that CAN treat this case type ---'
SELECT h.hospital_id, h.name, c.trauma_level, c.has_icu, c.specialities,
       round((ST_Distance(h.location, :here) / 1000)::numeric, 2) AS km
FROM hospitals AS h
JOIN hospital_capabilities AS c ON c.hospital_id = h.hospital_id
JOIN case_requirements     AS r ON r.case_type = :'ctype'
WHERE h.is_24x7
  AND ST_DWithin(h.location, :here, 20000)
  AND (r.required_capabilities ->> 'max_trauma_level' IS NULL
       OR c.trauma_level <= (r.required_capabilities ->> 'max_trauma_level')::int)
  AND (COALESCE((r.required_capabilities ->> 'needs_icu')::boolean, false) = false
       OR c.has_icu)
  AND (r.required_capabilities ->> 'speciality' IS NULL
       OR r.required_capabilities ->> 'speciality' = ANY (c.specialities))
ORDER BY h.location <-> :here
LIMIT 3;

\echo '--- C. The 5 closest donors, and their blood groups ---'
SELECT donor_id, blood_group, available_flag, verified_flag,
       round((ST_Distance(approx_location, :here) / 1000)::numeric, 2) AS km
FROM donors
ORDER BY approx_location <-> :here
LIMIT 5;

\echo '--- D. Is the map index (GiST) being used? Look for "Index Scan" below ---'
SET enable_seqscan = off;
EXPLAIN ANALYZE
SELECT donor_id FROM donors ORDER BY approx_location <-> :here LIMIT 5;
RESET enable_seqscan;
