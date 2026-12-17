-- Runs before Hibernate on every start. Hibernate adds columns and tables by itself but never loosens a rule
-- that is already there: colour leagues came first, and a private league has neither a season nor a side.
ALTER TABLE IF EXISTS leagues ALTER COLUMN season_id DROP NOT NULL;
ALTER TABLE IF EXISTS leagues ALTER COLUMN colours DROP NOT NULL;
