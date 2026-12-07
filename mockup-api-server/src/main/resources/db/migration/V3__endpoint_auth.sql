-- An endpoint can ask for its own authentication instead of the project one. The columns mirror
-- the project ones and are only used when auth_mode is CUSTOM.
ALTER TABLE mock_endpoints ADD COLUMN auth_type VARCHAR(20) NOT NULL DEFAULT 'NONE';
ALTER TABLE mock_endpoints ADD COLUMN auth_api_key_header VARCHAR(100);
ALTER TABLE mock_endpoints ADD COLUMN auth_api_key_value VARCHAR(255);
ALTER TABLE mock_endpoints ADD COLUMN auth_jwt_secret VARCHAR(512);
ALTER TABLE mock_endpoints ADD COLUMN auth_basic_username VARCHAR(100);
ALTER TABLE mock_endpoints ADD COLUMN auth_basic_password VARCHAR(255);

ALTER TABLE mock_endpoints DROP CONSTRAINT ck_endpoints_auth_mode;
ALTER TABLE mock_endpoints
    ADD CONSTRAINT ck_endpoints_auth_mode CHECK (auth_mode IN ('INHERIT', 'NONE', 'CUSTOM'));
ALTER TABLE mock_endpoints
    ADD CONSTRAINT ck_endpoints_auth_type CHECK (auth_type IN ('NONE', 'API_KEY', 'BEARER', 'BASIC'));
