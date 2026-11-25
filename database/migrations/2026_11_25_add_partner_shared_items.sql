ALTER TABLE items
    ADD COLUMN IF NOT EXISTS shared_with_user_id UUID
    REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_items_shared_with_user_id
    ON items(shared_with_user_id)
    WHERE shared_with_user_id IS NOT NULL;
