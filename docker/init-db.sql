-- MedConnect initial database initialization
-- Essential for GiST exclusion constraints on appointments (Sprint 3)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS btree_gist;

COMMENT ON EXTENSION btree_gist IS 'Needed for EXCLUDE USING gist (doctor_id WITH =, tstzrange(start_time, end_time) WITH &&)';
