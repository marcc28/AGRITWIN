-- Password hash for the private MQTT broker. Each board logs in as its device
-- id. The plain password is shown once, when the board is registered, and is
-- not stored. Safe to run more than once.

ALTER TABLE devices ADD COLUMN IF NOT EXISTS mqtt_password_hash TEXT;
