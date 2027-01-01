-- The token this one replaced. If an answer is lost, one token is replaced more than once.
-- No foreign key: a session's tokens expire together, and cleanup deletes them together.
ALTER TABLE refresh_tokens ADD COLUMN previous_id uuid;
