ALTER TABLE entanglements
    ADD COLUMN IF NOT EXISTS request_message TEXT;
