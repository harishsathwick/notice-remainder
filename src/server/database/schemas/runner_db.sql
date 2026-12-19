-- =============================================================================
-- Runner / Viewer (Execution Plane) Database Schema
-- Database: whatsapp_runner_db
-- Login:    runner_app_login (least-privilege access to whatsapp_runner_db ONLY)
-- =============================================================================
SET NOCOUNT ON;

IF DB_ID(N'whatsapp_runner_db') IS NULL
BEGIN
    CREATE DATABASE whatsapp_runner_db;
END;
GO

USE whatsapp_runner_db;
GO

-- Provision dedicated SQL login & database user (replace password before production use)
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'runner_app_login')
BEGIN
    CREATE LOGIN runner_app_login WITH PASSWORD = N'RunnerStrong@Pass2026!', CHECK_POLICY = ON;
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'runner_app_login')
BEGIN
    CREATE USER runner_app_login FOR LOGIN runner_app_login;
    ALTER ROLE db_datareader ADD MEMBER runner_app_login;
    ALTER ROLE db_datawriter ADD MEMBER runner_app_login;
END;
GO

-- =============================================================================
-- 1. IMMUTABLE DEPLOYED FLOWS & SYNCED RUNTIME CONFIG (READ-ONLY TO VIEWER)
-- =============================================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'deployed_flows')
BEGIN
    CREATE TABLE deployed_flows (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        flow_id NVARCHAR(64) NOT NULL,
        version INT NOT NULL,
        project_id NVARCHAR(64) NOT NULL,
        phone_number_id NVARCHAR(64) NULL,
        name NVARCHAR(150) NOT NULL,
        trigger_type NVARCHAR(30) NOT NULL DEFAULT 'keyword', -- keyword | any_reply | first_message
        trigger_value NVARCHAR(255) NULL,
        priority INT NOT NULL DEFAULT 0,
        status NVARCHAR(30) NOT NULL DEFAULT 'active', -- active | paused | disabled
        source NVARCHAR(30) NOT NULL DEFAULT 'studio_push', -- studio_push | file_import
        is_readonly BIT NOT NULL DEFAULT 1,
        package_json NVARCHAR(MAX) NOT NULL,
        graph_json NVARCHAR(MAX) NOT NULL,
        content_hash NVARCHAR(128) NOT NULL,
        signature NVARCHAR(256) NOT NULL,
        deployed_by NVARCHAR(64) NOT NULL,
        deployed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UQ_DEPLOYED_FLOW_VER ON deployed_flows(flow_id, version);
    CREATE INDEX IX_DEPLOYED_FLOWS_ACTIVE ON deployed_flows(project_id, status, trigger_type, priority DESC);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'runner_api_keys')
BEGIN
    CREATE TABLE runner_api_keys (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        key_prefix NVARCHAR(16) NOT NULL,
        key_hash NVARCHAR(255) NOT NULL,
        phone_number_id NVARCHAR(64) NOT NULL,
        project_id NVARCHAR(64) NULL,
        allowed_recipients NVARCHAR(MAX) NULL,
        scopes NVARCHAR(MAX) NOT NULL DEFAULT '["messages:send"]',
        rate_limit_per_minute INT NOT NULL DEFAULT 60,
        expires_at DATETIME2 NULL,
        revoked_at DATETIME2 NULL,
        synced_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_RUNNER_API_KEYS_PREFIX ON runner_api_keys(key_prefix);
    CREATE INDEX IX_RUNNER_API_KEYS_HASH ON runner_api_keys(key_hash);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'runner_runtime_config')
BEGIN
    CREATE TABLE runner_runtime_config (
        project_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        phone_number_id NVARCHAR(64) NULL,
        callback_url NVARCHAR(500) NULL,
        webhook_signing_secret NVARCHAR(255) NULL,
        allowed_hosts_json NVARCHAR(MAX) NOT NULL DEFAULT '[]',
        synced_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

-- =============================================================================
-- 2. WORKFLOW EXECUTION RUNS & STEP TRACES
-- =============================================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'workflow_runs')
BEGIN
    CREATE TABLE workflow_runs (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        workflow_id NVARCHAR(64) NOT NULL,
        workflow_version INT NOT NULL DEFAULT 1,
        project_id NVARCHAR(64) NOT NULL,
        phone_number_id NVARCHAR(64) NULL,
        customer_phone NVARCHAR(50) NOT NULL,
        current_node_id NVARCHAR(64) NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'running', -- running | waiting_reply | completed | failed | expired
        context_json NVARCHAR(MAX) NOT NULL DEFAULT '{}',
        step_count INT NOT NULL DEFAULT 0,
        expires_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WORKFLOW_RUNS_WORKFLOW ON workflow_runs(workflow_id);
    CREATE INDEX IX_WORKFLOW_RUNS_STATUS ON workflow_runs(status);
    CREATE INDEX IX_WORKFLOW_RUNS_ACTIVE_LOOKUP ON workflow_runs(project_id, customer_phone, status) INCLUDE (workflow_id, current_node_id, updated_at);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'workflow_audit_log')
BEGIN
    CREATE TABLE workflow_audit_log (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        run_id NVARCHAR(64) NOT NULL,
        node_id NVARCHAR(64) NULL,
        event NVARCHAR(50) NOT NULL,
        detail NVARCHAR(MAX) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WORKFLOW_AUDIT_RUN ON workflow_audit_log(run_id);
    CREATE INDEX IX_WORKFLOW_AUDIT_EVENT ON workflow_audit_log(event);
END;

-- Legacy Step-Array Engine Execution Tables (Runner-only until retired)
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_FLOW_RUNS')
BEGIN
    CREATE TABLE ENGINE_FLOW_RUNS (
        run_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        flow_id NVARCHAR(64) NOT NULL,
        version_id NVARCHAR(64) NOT NULL,
        project_id NVARCHAR(64) NOT NULL,
        triggered_by NVARCHAR(64) NOT NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'queued',
        input_json NVARCHAR(MAX) NOT NULL DEFAULT '{}',
        variables_json NVARCHAR(MAX) NOT NULL DEFAULT '{}',
        current_step_index INT NOT NULL DEFAULT 0,
        step_execution_count INT NOT NULL DEFAULT 0,
        waiting_for_reply BIT NOT NULL DEFAULT 0,
        waiting_customer_phone NVARCHAR(50) NULL,
        last_error_code NVARCHAR(50) NULL,
        last_error_message NVARCHAR(MAX) NULL,
        claimed_at DATETIME2 NULL,
        completed_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_FLOW_RUNS_STATUS ON ENGINE_FLOW_RUNS(status);
    CREATE INDEX IX_FLOW_RUNS_WAITING ON ENGINE_FLOW_RUNS(waiting_for_reply, waiting_customer_phone);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_RUN_STEPS')
BEGIN
    CREATE TABLE ENGINE_RUN_STEPS (
        step_run_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        run_id NVARCHAR(64) NOT NULL,
        step_id NVARCHAR(64) NOT NULL,
        action_type NVARCHAR(50) NOT NULL,
        status NVARCHAR(30) NOT NULL,
        input_snapshot_json NVARCHAR(MAX) NULL,
        output_result_json NVARCHAR(MAX) NULL,
        idempotency_key NVARCHAR(128) NULL,
        error_code NVARCHAR(50) NULL,
        error_message NVARCHAR(MAX) NULL,
        duration_ms INT NULL,
        executed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_RUN_STEPS_RUN ON ENGINE_RUN_STEPS(run_id);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_REPLY_TRIGGERS')
BEGIN
    CREATE TABLE ENGINE_REPLY_TRIGGERS (
        trigger_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        flow_id NVARCHAR(64) NOT NULL,
        trigger_type NVARCHAR(30) NOT NULL,
        keyword NVARCHAR(150) NULL,
        priority INT NOT NULL DEFAULT 100,
        rate_limit_per_customer_per_hour INT NOT NULL DEFAULT 10,
        is_active BIT NOT NULL DEFAULT 1,
        created_by NVARCHAR(64) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_TRIGGERS_PROJECT ON ENGINE_REPLY_TRIGGERS(project_id, is_active);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_RUN_APPROVALS')
BEGIN
    CREATE TABLE ENGINE_RUN_APPROVALS (
        approval_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        run_id NVARCHAR(64) NOT NULL,
        project_id NVARCHAR(64) NOT NULL,
        requested_by NVARCHAR(64) NOT NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'pending',
        reviewed_by NVARCHAR(64) NULL,
        review_note NVARCHAR(500) NULL,
        reviewed_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

-- =============================================================================
-- 3. CUSTOMERS, CONVERSATIONS & MESSAGE LOGS
-- =============================================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'WA_CUSTOMERS')
BEGIN
    CREATE TABLE WA_CUSTOMERS (
        customer_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        phone_number NVARCHAR(50) NOT NULL,
        display_name NVARCHAR(150) NULL,
        profile_name NVARCHAR(150) NULL,
        country_code NVARCHAR(10) NULL,
        metadata_json NVARCHAR(MAX) NOT NULL DEFAULT '{}',
        opt_in_status BIT NOT NULL DEFAULT 1,
        opt_in_timestamp DATETIME2 NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WA_CUSTOMERS_PHONE ON WA_CUSTOMERS(phone_number);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'WA_CONVERSATIONS')
BEGIN
    CREATE TABLE WA_CONVERSATIONS (
        conversation_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        phone_number_id NVARCHAR(64) NOT NULL,
        customer_id NVARCHAR(64) NOT NULL,
        meta_conversation_id NVARCHAR(128) NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'open',
        category NVARCHAR(50) NOT NULL DEFAULT 'service',
        window_expires_at DATETIME2 NULL,
        last_message_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        last_message_snippet NVARCHAR(500) NULL,
        last_message_direction NVARCHAR(10) NOT NULL DEFAULT 'inbound',
        unread_count INT NOT NULL DEFAULT 0,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WA_CONVERSATIONS_PROJECT ON WA_CONVERSATIONS(project_id, phone_number_id, customer_id);
    CREATE INDEX IX_WA_CONVERSATIONS_LAST_MSG ON WA_CONVERSATIONS(last_message_at DESC);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'WA_MESSAGES')
BEGIN
    CREATE TABLE WA_MESSAGES (
        message_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        wamid NVARCHAR(128) NULL,
        idempotency_key NVARCHAR(128) NULL,
        project_id NVARCHAR(64) NOT NULL,
        phone_number_id NVARCHAR(64) NOT NULL,
        customer_id NVARCHAR(64) NOT NULL,
        conversation_id NVARCHAR(64) NULL,
        direction NVARCHAR(10) NOT NULL,
        message_type NVARCHAR(30) NOT NULL DEFAULT 'text',
        content_text NVARCHAR(MAX) NULL,
        template_name NVARCHAR(150) NULL,
        template_language NVARCHAR(10) NULL,
        template_parameters_json NVARCHAR(MAX) NULL,
        media_url NVARCHAR(1000) NULL,
        media_mime_type NVARCHAR(100) NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'queued',
        error_code NVARCHAR(50) NULL,
        error_message NVARCHAR(1000) NULL,
        retry_count INT NOT NULL DEFAULT 0,
        is_mock BIT NOT NULL DEFAULT 0,
        sent_at DATETIME2 NULL,
        delivered_at DATETIME2 NULL,
        read_at DATETIME2 NULL,
        raw_payload_json NVARCHAR(MAX) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WA_MESSAGES_WAMID ON WA_MESSAGES(wamid);
    CREATE INDEX IX_WA_MESSAGES_IDEMPOTENCY ON WA_MESSAGES(idempotency_key);
    CREATE INDEX IX_WA_MESSAGES_STATUS ON WA_MESSAGES(status);
    CREATE INDEX IX_WA_MESSAGES_PROJECT ON WA_MESSAGES(project_id, created_at DESC);
    CREATE INDEX IX_WA_MESSAGES_CUSTOMER ON WA_MESSAGES(customer_id, created_at DESC);
END;

-- =============================================================================
-- 4. WEBHOOK EVENTS, CALLBACK DELIVERIES, IDEMPOTENCY & REQUEST LOGS
-- =============================================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'WA_WEBHOOK_EVENTS')
BEGIN
    CREATE TABLE WA_WEBHOOK_EVENTS (
        event_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        meta_event_id NVARCHAR(128) NULL,
        event_type NVARCHAR(100) NOT NULL,
        phone_number_id NVARCHAR(64) NULL,
        waba_id NVARCHAR(64) NULL,
        payload_json NVARCHAR(MAX) NOT NULL,
        signature NVARCHAR(255) NULL,
        processing_status NVARCHAR(30) NOT NULL DEFAULT 'pending',
        error_message NVARCHAR(1000) NULL,
        received_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        processed_at DATETIME2 NULL
    );
    CREATE INDEX IX_WA_WEBHOOK_EVENTS_STATUS ON WA_WEBHOOK_EVENTS(processing_status);
    CREATE INDEX IX_WA_WEBHOOK_EVENTS_RECEIVED ON WA_WEBHOOK_EVENTS(received_at DESC);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_CALLBACK_DELIVERIES')
BEGIN
    CREATE TABLE ENGINE_CALLBACK_DELIVERIES (
        delivery_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        event_type NVARCHAR(100) NOT NULL,
        source_event_id NVARCHAR(64) NULL,
        target_url NVARCHAR(500) NOT NULL,
        payload_json NVARCHAR(MAX) NOT NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'pending',
        http_status_code INT NULL,
        response_body NVARCHAR(MAX) NULL,
        attempt_count INT NOT NULL DEFAULT 0,
        next_retry_at DATETIME2 NULL,
        last_attempt_at DATETIME2 NULL,
        delivered_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_DELIVERY_PROJECT ON ENGINE_CALLBACK_DELIVERIES(project_id);
    CREATE INDEX IX_DELIVERY_STATUS ON ENGINE_CALLBACK_DELIVERIES(status);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_IDEMPOTENCY_KEYS')
BEGIN
    CREATE TABLE ENGINE_IDEMPOTENCY_KEYS (
        idempotency_key NVARCHAR(128) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        request_path NVARCHAR(255) NOT NULL,
        request_hash NVARCHAR(64) NOT NULL,
        response_status_code INT NOT NULL,
        response_body NVARCHAR(MAX) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        expires_at DATETIME2 NOT NULL
    );
    CREATE INDEX IX_IDEMPOTENCY_EXPIRES ON ENGINE_IDEMPOTENCY_KEYS(expires_at);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_REQUEST_LOGS')
BEGIN
    CREATE TABLE ENGINE_REQUEST_LOGS (
        request_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        source NVARCHAR(20) NOT NULL,
        direction NVARCHAR(20) NOT NULL,
        from_number NVARCHAR(50) NOT NULL,
        to_number NVARCHAR(50) NOT NULL,
        phone_number_id NVARCHAR(64) NULL,
        message_text NVARCHAR(MAX) NOT NULL,
        message_type NVARCHAR(30) NOT NULL DEFAULT 'text',
        webhook_url NVARCHAR(500) NULL,
        forward_status NVARCHAR(30) NULL,
        forward_status_code INT NULL,
        forward_response_body NVARCHAR(MAX) NULL,
        status NVARCHAR(30) NOT NULL,
        wamid NVARCHAR(128) NULL,
        error_code NVARCHAR(50) NULL,
        error_message NVARCHAR(MAX) NULL,
        metadata_json NVARCHAR(MAX) NULL,
        raw_payload_json NVARCHAR(MAX) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_REQ_DIRECTION ON ENGINE_REQUEST_LOGS(direction);
    CREATE INDEX IX_REQ_FROM ON ENGINE_REQUEST_LOGS(from_number);
END;

-- =============================================================================
-- 5. BROADCAST CAMPAIGNS
-- =============================================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'campaigns')
BEGIN
    CREATE TABLE campaigns (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        phone_number_id NVARCHAR(64) NOT NULL,
        name NVARCHAR(150) NOT NULL,
        template_name NVARCHAR(150) NOT NULL,
        template_language NVARCHAR(20) NOT NULL DEFAULT 'en_US',
        status NVARCHAR(30) NOT NULL DEFAULT 'draft',
        total_recipients INT NOT NULL DEFAULT 0,
        sent_count INT NOT NULL DEFAULT 0,
        delivered_count INT NOT NULL DEFAULT 0,
        failed_count INT NOT NULL DEFAULT 0,
        rate_limit_mps INT NOT NULL DEFAULT 10,
        scheduled_at DATETIME2 NULL,
        started_at DATETIME2 NULL,
        completed_at DATETIME2 NULL,
        created_by NVARCHAR(64) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_CAMPAIGNS_PROJECT ON campaigns(project_id, created_at DESC);
    CREATE INDEX IX_CAMPAIGNS_STATUS ON campaigns(status);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'campaign_recipients')
BEGIN
    CREATE TABLE campaign_recipients (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        campaign_id NVARCHAR(64) NOT NULL,
        recipient_phone NVARCHAR(50) NOT NULL,
        variables_json NVARCHAR(MAX) NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'pending',
        message_id NVARCHAR(64) NULL,
        error_message NVARCHAR(500) NULL,
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_CAMPAIGN_RECIPIENTS_CAMPAIGN ON campaign_recipients(campaign_id, status);
END;

-- =============================================================================
-- 6. RUNNER AUDIT LOGS
-- =============================================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'audit_logs')
BEGIN
    CREATE TABLE audit_logs (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        request_id NVARCHAR(64) NOT NULL,
        timestamp DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        event NVARCHAR(50) NOT NULL,
        outcome NVARCHAR(20) NOT NULL,
        reason NVARCHAR(50) NULL,
        key_prefix NVARCHAR(16) NULL,
        api_key_id NVARCHAR(64) NULL,
        ip NVARCHAR(45) NULL,
        user_agent NVARCHAR(500) NULL,
        endpoint NVARCHAR(255) NOT NULL,
        http_status INT NOT NULL,
        recipient_masked NVARCHAR(50) NULL,
        meta_message_id NVARCHAR(128) NULL,
        error_summary NVARCHAR(1000) NULL
    );
    CREATE INDEX IX_runner_audit_logs_ts ON audit_logs(timestamp DESC);
    CREATE INDEX IX_runner_audit_logs_event ON audit_logs(event);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_AUDIT_LOGS')
BEGIN
    CREATE TABLE ENGINE_AUDIT_LOGS (
        log_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        user_id NVARCHAR(64) NULL,
        project_id NVARCHAR(64) NULL,
        action NVARCHAR(100) NOT NULL,
        resource_type NVARCHAR(100) NOT NULL,
        resource_id NVARCHAR(100) NULL,
        details_json NVARCHAR(MAX) NULL,
        ip_address NVARCHAR(45) NULL,
        user_agent NVARCHAR(500) NULL,
        status NVARCHAR(20) NOT NULL DEFAULT 'success',
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_RUNNER_ENGINE_AUDIT_CREATED ON ENGINE_AUDIT_LOGS(created_at DESC);
END;
GO
