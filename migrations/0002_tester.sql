-- 1 = the owner's own test runs, shown apart from the real learners on the tracking screen.
ALTER TABLE learners ADD COLUMN tester INTEGER NOT NULL DEFAULT 0;
