-- Initial schema: users, projects and hand-defined mock endpoints.
-- Kept to portable SQL (no PostgreSQL-only types or functions) so the same migrations can run on an
-- embedded database for the public demo. CHECK constraints mirror the application's validation
-- rules, so data stays consistent even when written outside the application.

CREATE TABLE users (
    id            UUID                     NOT NULL,
    created_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    version       BIGINT                   NOT NULL,
    name          VARCHAR(100)             NOT NULL,
    username      VARCHAR(50)              NOT NULL,
    email         VARCHAR(254)             NOT NULL,
    password_hash VARCHAR(100)             NOT NULL,
    role          VARCHAR(20)              NOT NULL,
    enabled       BOOLEAN                  NOT NULL,
    CONSTRAINT pk_users PRIMARY KEY (id),
    CONSTRAINT uk_users_username UNIQUE (username),
    CONSTRAINT uk_users_email UNIQUE (email),
    CONSTRAINT ck_users_role CHECK (role IN ('ADMIN', 'USER'))
);

CREATE TABLE projects (
    id                  UUID                     NOT NULL,
    created_at          TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at          TIMESTAMP WITH TIME ZONE NOT NULL,
    version             BIGINT                   NOT NULL,
    owner_id            UUID                     NOT NULL,
    name                VARCHAR(100)             NOT NULL,
    public_id           VARCHAR(8)               NOT NULL,
    description         VARCHAR(1000),
    pagination_style    VARCHAR(20)              NOT NULL,
    response_envelope   VARCHAR(20)              NOT NULL,
    naming_convention   VARCHAR(20)              NOT NULL,
    error_format        VARCHAR(20)              NOT NULL,
    cors_enabled        BOOLEAN                  NOT NULL,
    default_delay_ms    INTEGER                  NOT NULL,
    auth_type           VARCHAR(20)              NOT NULL,
    auth_api_key_header VARCHAR(100),
    auth_api_key_value  VARCHAR(255),
    auth_jwt_secret     VARCHAR(512),
    auth_basic_username VARCHAR(100),
    auth_basic_password VARCHAR(255),
    CONSTRAINT pk_projects PRIMARY KEY (id),
    CONSTRAINT fk_projects_owner FOREIGN KEY (owner_id) REFERENCES users (id),
    CONSTRAINT uk_projects_public_id UNIQUE (public_id),
    CONSTRAINT uk_projects_owner_name UNIQUE (owner_id, name),
    CONSTRAINT ck_projects_pagination CHECK (pagination_style IN ('PAGE', 'OFFSET', 'CURSOR')),
    CONSTRAINT ck_projects_envelope CHECK (response_envelope IN ('NONE', 'DATA_META')),
    CONSTRAINT ck_projects_naming CHECK (naming_convention IN ('CAMEL_CASE', 'SNAKE_CASE')),
    CONSTRAINT ck_projects_error_format CHECK (error_format IN ('PROBLEM_DETAILS', 'SIMPLE')),
    CONSTRAINT ck_projects_delay CHECK (default_delay_ms BETWEEN 0 AND 10000),
    CONSTRAINT ck_projects_auth_type CHECK (auth_type IN ('NONE', 'API_KEY', 'BEARER', 'BASIC'))
);

CREATE INDEX idx_projects_owner ON projects (owner_id);

CREATE TABLE project_allowed_origins (
    project_id UUID         NOT NULL,
    origin     VARCHAR(255) NOT NULL,
    CONSTRAINT fk_allowed_origins_project FOREIGN KEY (project_id) REFERENCES projects (id)
);

CREATE INDEX idx_allowed_origins_project ON project_allowed_origins (project_id);

CREATE TABLE mock_endpoints (
    id            UUID                     NOT NULL,
    created_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    version       BIGINT                   NOT NULL,
    project_id    UUID                     NOT NULL,
    name          VARCHAR(100)             NOT NULL,
    description   VARCHAR(1000),
    method        VARCHAR(10)              NOT NULL,
    path_template VARCHAR(255)             NOT NULL,
    route_key     VARCHAR(255)             NOT NULL,
    enabled       BOOLEAN                  NOT NULL,
    expires_at    TIMESTAMP WITH TIME ZONE,
    auth_mode     VARCHAR(20)              NOT NULL,
    CONSTRAINT pk_mock_endpoints PRIMARY KEY (id),
    CONSTRAINT fk_endpoints_project FOREIGN KEY (project_id) REFERENCES projects (id),
    CONSTRAINT uk_endpoints_project_method_route UNIQUE (project_id, method, route_key),
    CONSTRAINT ck_endpoints_method CHECK (method IN ('GET', 'POST', 'PUT', 'PATCH', 'DELETE')),
    CONSTRAINT ck_endpoints_auth_mode CHECK (auth_mode IN ('INHERIT', 'NONE'))
);

CREATE TABLE endpoint_responses (
    id                  UUID                     NOT NULL,
    created_at          TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at          TIMESTAMP WITH TIME ZONE NOT NULL,
    version             BIGINT                   NOT NULL,
    endpoint_id         UUID                     NOT NULL,
    name                VARCHAR(100)             NOT NULL,
    is_default          BOOLEAN                  NOT NULL,
    priority            INTEGER                  NOT NULL,
    match_mode          VARCHAR(10)              NOT NULL,
    status_code         INTEGER                  NOT NULL,
    content_type        VARCHAR(100)             NOT NULL,
    body                VARCHAR(60000),
    templated           BOOLEAN                  NOT NULL,
    delay_min_ms        INTEGER                  NOT NULL,
    delay_max_ms        INTEGER                  NOT NULL,
    failure_rate        INTEGER                  NOT NULL,
    failure_status_code INTEGER                  NOT NULL,
    CONSTRAINT pk_endpoint_responses PRIMARY KEY (id),
    CONSTRAINT fk_responses_endpoint FOREIGN KEY (endpoint_id) REFERENCES mock_endpoints (id),
    CONSTRAINT ck_responses_priority CHECK (priority BETWEEN 0 AND 1000),
    CONSTRAINT ck_responses_match_mode CHECK (match_mode IN ('ALL', 'ANY')),
    CONSTRAINT ck_responses_status CHECK (status_code BETWEEN 100 AND 599),
    CONSTRAINT ck_responses_failure_status CHECK (failure_status_code BETWEEN 100 AND 599),
    CONSTRAINT ck_responses_failure_rate CHECK (failure_rate BETWEEN 0 AND 100),
    CONSTRAINT ck_responses_delay
        CHECK (delay_min_ms >= 0 AND delay_max_ms <= 10000 AND delay_min_ms <= delay_max_ms)
);

CREATE INDEX idx_responses_endpoint ON endpoint_responses (endpoint_id);

CREATE TABLE endpoint_response_headers (
    response_id  UUID          NOT NULL,
    header_name  VARCHAR(100)  NOT NULL,
    header_value VARCHAR(2000) NOT NULL,
    CONSTRAINT pk_endpoint_response_headers PRIMARY KEY (response_id, header_name),
    CONSTRAINT fk_response_headers_response FOREIGN KEY (response_id)
        REFERENCES endpoint_responses (id)
);

CREATE TABLE response_rules (
    id          UUID                     NOT NULL,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at  TIMESTAMP WITH TIME ZONE NOT NULL,
    version     BIGINT                   NOT NULL,
    response_id UUID                     NOT NULL,
    source      VARCHAR(20)              NOT NULL,
    rule_key    VARCHAR(200)             NOT NULL,
    operator    VARCHAR(20)              NOT NULL,
    rule_value  VARCHAR(1000),
    CONSTRAINT pk_response_rules PRIMARY KEY (id),
    CONSTRAINT fk_rules_response FOREIGN KEY (response_id) REFERENCES endpoint_responses (id),
    CONSTRAINT ck_rules_source CHECK (source IN ('HEADER', 'QUERY', 'PATH_PARAM', 'BODY')),
    CONSTRAINT ck_rules_operator
        CHECK (operator IN ('EQUALS', 'NOT_EQUALS', 'CONTAINS', 'REGEX', 'EXISTS', 'NOT_EXISTS'))
);

CREATE INDEX idx_rules_response ON response_rules (response_id);
