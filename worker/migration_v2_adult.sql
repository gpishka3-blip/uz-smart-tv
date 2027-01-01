-- Безопасная миграция для существующей базы uz-smart-tv-db (не удаляет каналы и данные)
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

INSERT OR IGNORE INTO settings (key, value) VALUES ('adult_enabled', '0');
INSERT OR IGNORE INTO settings (key, value) VALUES ('adult_pin_hash', '');

-- Внимание: если колонка is_adult уже добавлена ранее, SQLite вернёт "duplicate column name" — это безопасно.
ALTER TABLE channels ADD COLUMN is_adult INTEGER NOT NULL DEFAULT 0;
