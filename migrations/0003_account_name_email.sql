-- Sign-in with Google is required after the first lesson. The name and email identify each learner on the tracking screen.
ALTER TABLE learners ADD COLUMN name TEXT;
ALTER TABLE learners ADD COLUMN email TEXT;
