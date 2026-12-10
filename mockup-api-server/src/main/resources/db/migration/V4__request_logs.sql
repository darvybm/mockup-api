-- Requests answered by each project's mock API, for the inspector. Only the latest ones are kept
-- (see RequestLogService). Headers and query are JSON arrays of [name, value] pairs, stored as
-- text to stay portable. Endpoint and response ids are kept without a foreign key, so a log
-- survives the deletion of what answered it; their names are copied for the same reason.
CREATE TABLE request_logs (
    id                      UUID                     NOT NULL,
    project_id              UUID                     NOT NULL,
    endpoint_id             UUID,
    response_id             UUID,
    endpoint_name           VARCHAR(100),
    response_name           VARCHAR(100),
    method                  VARCHAR(10)              NOT NULL,
    path                    VARCHAR(2048)            NOT NULL,
    query                   TEXT                     NOT NULL,
    request_headers         TEXT                     NOT NULL,
    request_body            TEXT,
    request_body_truncated  BOOLEAN                  NOT NULL,
    status                  INTEGER                  NOT NULL,
    response_headers        TEXT                     NOT NULL,
    response_body           TEXT,
    response_body_truncated BOOLEAN                  NOT NULL,
    duration_ms             BIGINT                   NOT NULL,
    handled_at              TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT pk_request_logs PRIMARY KEY (id),
    CONSTRAINT fk_request_logs_project FOREIGN KEY (project_id) REFERENCES projects (id)
        ON DELETE CASCADE
);

CREATE INDEX idx_request_logs_project_handled ON request_logs (project_id, handled_at DESC);
