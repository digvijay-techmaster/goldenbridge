-- GoldenBridge database: the 12 tables from the ER diagram
-- Safe to run again and again: it deletes the old tables first.

CREATE EXTENSION IF NOT EXISTS postgis;

DROP TABLE IF EXISTS verifications, request_events, donor_history, match_candidates,
    blood_requests, emergency_requests, donors, blood_inventory,
    case_requirements, hospital_capabilities, hospitals, users CASCADE;
DROP FUNCTION IF EXISTS forbid_change() CASCADE;

-- 1. users: everyone who logs in
CREATE TABLE users (
    user_id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    role          text NOT NULL CHECK (role IN ('donor','hospital_staff','bloodbank_staff','verifier','admin')),
    full_name     text NOT NULL,
    phone         text UNIQUE,
    email         text UNIQUE,
    password_hash text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    is_synthetic  boolean NOT NULL DEFAULT false
);

-- 2. hospitals: where a patient can be taken
CREATE TABLE hospitals (
    hospital_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name          text NOT NULL,
    location      geography(Point, 4326) NOT NULL,
    is_24x7       boolean NOT NULL DEFAULT false,
    is_blood_bank boolean NOT NULL DEFAULT false,
    contact_phone text,
    is_synthetic  boolean NOT NULL DEFAULT false
);
CREATE INDEX hospitals_location_gix ON hospitals USING GIST (location);

-- 3. hospital_capabilities: what each hospital can treat
CREATE TABLE hospital_capabilities (
    capability_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hospital_id   bigint NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
    trauma_level  smallint CHECK (trauma_level BETWEEN 1 AND 3),  -- 1 = highest, empty = none
    has_icu       boolean NOT NULL DEFAULT false,
    specialities  text[] NOT NULL DEFAULT '{}'
);

-- 4. case_requirements: what each type of emergency needs
CREATE TABLE case_requirements (
    case_type             text PRIMARY KEY,
    required_capabilities jsonb NOT NULL,
    description           text
);

-- 5. blood_inventory: blood units in stock at a blood bank
CREATE TABLE blood_inventory (
    inventory_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hospital_id     bigint NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
    blood_group     text NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    units_available integer NOT NULL CHECK (units_available >= 0),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (hospital_id, blood_group)
);

-- 6. donors: people who can give blood
CREATE TABLE donors (
    donor_id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id            bigint UNIQUE REFERENCES users(user_id) ON DELETE SET NULL,
    blood_group        text NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    approx_location    geography(Point, 4326) NOT NULL,
    last_donation_date date,
    available_flag     boolean NOT NULL DEFAULT true,
    verified_flag      boolean NOT NULL DEFAULT false,
    is_synthetic       boolean NOT NULL DEFAULT false
);
CREATE INDEX donors_location_gix ON donors USING GIST (approx_location);

-- 7. emergency_requests: one row per emergency
CREATE TABLE emergency_requests (
    request_id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_type           text NOT NULL REFERENCES case_requirements(case_type),
    matched_hospital_id bigint REFERENCES hospitals(hospital_id),
    bystander_contact   text,
    location            geography(Point, 4326) NOT NULL,
    state               text NOT NULL DEFAULT 'submitted' CHECK (state IN
                        ('submitted','matched','verified','rejected','blood_needed',
                         'donor_notified','donor_confirmed','closed','escalated')),
    idempotency_key     text NOT NULL UNIQUE,   -- same key twice = same emergency
    tracking_token      text NOT NULL UNIQUE,   -- store it hashed, never as plain text
    created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX emergency_requests_location_gix ON emergency_requests USING GIST (location);

-- 8. blood_requests: the blood part of an emergency
CREATE TABLE blood_requests (
    blood_request_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    emergency_request_id bigint NOT NULL UNIQUE REFERENCES emergency_requests(request_id) ON DELETE CASCADE,
    blood_group          text NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    units_needed         integer NOT NULL CHECK (units_needed > 0),
    state                text NOT NULL DEFAULT 'open' CHECK (state IN ('open','matching','fulfilled','expired')),
    created_at           timestamptz NOT NULL DEFAULT now()
);

-- 9. match_candidates: the ranked donors (primary, standby1, standby2)
CREATE TABLE match_candidates (
    match_id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    blood_request_id bigint NOT NULL REFERENCES blood_requests(blood_request_id) ON DELETE CASCADE,
    donor_id         bigint NOT NULL REFERENCES donors(donor_id),
    rank             text NOT NULL CHECK (rank IN ('primary','standby1','standby2')),
    state            text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','notified','accepted','declined','expired')),
    notified_at      timestamptz,
    expires_at       timestamptz,
    UNIQUE (blood_request_id, donor_id)
);

-- 10. donor_history: what each donor did when asked
CREATE TABLE donor_history (
    history_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    donor_id     bigint NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
    match_id     bigint UNIQUE REFERENCES match_candidates(match_id) ON DELETE SET NULL,
    outcome      text NOT NULL CHECK (outcome IN ('accepted','declined','no_reply')),
    responded_at timestamptz
);

-- 11. request_events: the timeline of every emergency (append only)
CREATE TABLE request_events (
    event_id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    emergency_request_id bigint NOT NULL REFERENCES emergency_requests(request_id),
    actor_user_id        bigint REFERENCES users(user_id),
    event_type           text NOT NULL,
    event_at             timestamptz NOT NULL DEFAULT now()
);

-- 12. verifications: who approved or rejected what (append only)
CREATE TABLE verifications (
    verification_id  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    verifier_user_id bigint NOT NULL REFERENCES users(user_id),
    target_type      text NOT NULL CHECK (target_type IN ('donor','hospital','request')),
    target_id        bigint NOT NULL,
    decision         text NOT NULL CHECK (decision IN ('approved','rejected')),
    verified_at      timestamptz NOT NULL DEFAULT now()
);

-- "Append only" means rows can be added but never changed or deleted.
CREATE FUNCTION forbid_change() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% is append-only: rows cannot be changed or deleted', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER request_events_append_only BEFORE UPDATE OR DELETE ON request_events
    FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER verifications_append_only BEFORE UPDATE OR DELETE ON verifications
    FOR EACH ROW EXECUTE FUNCTION forbid_change();

-- Phase 4: matching rules the database itself enforces
-- A donor can wait in only ONE open line at a time (queued or notified).
CREATE UNIQUE INDEX IF NOT EXISTS one_waiting_match_per_donor
    ON match_candidates (donor_id) WHERE state IN ('queued', 'notified');
-- Makes "show me the donors of this blood request" fast.
CREATE INDEX IF NOT EXISTS match_candidates_request_idx ON match_candidates (blood_request_id);
