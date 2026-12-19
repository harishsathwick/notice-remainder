-- =============================================================================
-- WhatsApp Studio (Control Plane) Database Schema
-- Database: whatsapp_studio_db
-- Login:    studio_app_login (least-privilege access to whatsapp_studio_db ONLY)
-- =============================================================================
SET NOCOUNT ON;

IF DB_ID(N'whatsapp_studio_db') IS NULL
BEGIN
    CREATE DATABASE whatsapp_studio_db;
END;
GO

USE whatsapp_studio_db;
GO

-- Provision dedicated SQL login & database user (replace password before production use)
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'studio_app_login')
BEGIN
    CREATE LOGIN studio_app_login WITH PASSWORD = N'StudioStrong@Pass2026!', CHECK_POLICY = ON;
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'studio_app_login')
BEGIN
    CREATE USER studio_app_login FOR LOGIN studio_app_login;
    ALTER ROLE db_datareader ADD MEMBER studio_app_login;
    ALTER ROLE db_datawriter ADD MEMBER studio_app_login;
END;
GO

-- =============================================================================
-- 1. USERS, ROLES & MULTI-TENANT ACCESS
-- =============================================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_ROLES')
BEGIN
    CREATE TABLE ENGINE_ROLES (
        role_id NVARCHAR(50) NOT NULL PRIMARY KEY,
        role_name NVARCHAR(100) NOT NULL,
        description NVARCHAR(255) NULL,
        permissions_json NVARCHAR(MAX) NOT NULL DEFAULT '[]',
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_USERS')
BEGIN
    CREATE TABLE ENGINE_USERS (
        user_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        email NVARCHAR(255) NOT NULL,
        password_hash NVARCHAR(255) NOT NULL,
        full_name NVARCHAR(150) NOT NULL,
        role_id NVARCHAR(50) NOT NULL DEFAULT 'user', -- user | admin | superadmin
        status NVARCHAR(30) NOT NULL DEFAULT 'active', -- active | suspended | invited
        last_login_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UQ_ENGINE_USERS_EMAIL ON ENGINE_USERS(email);
    CREATE INDEX IX_ENGINE_USERS_STATUS ON ENGINE_USERS(status);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'USER_WA_ACCOUNTS')
BEGIN
    CREATE TABLE USER_WA_ACCOUNTS (
        mapping_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        user_id NVARCHAR(64) NOT NULL,
        waba_id NVARCHAR(64) NOT NULL,
        account_role NVARCHAR(50) NOT NULL DEFAULT 'user',
        is_default BIT NOT NULL DEFAULT 0,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_USER_WA_ACCOUNTS_USER ON USER_WA_ACCOUNTS(user_id);
    CREATE INDEX IX_USER_WA_ACCOUNTS_WABA ON USER_WA_ACCOUNTS(waba_id);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_PROJECTS')
BEGIN
    CREATE TABLE ENGINE_PROJECTS (
        project_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        waba_id NVARCHAR(64) NULL,
        name NVARCHAR(150) NOT NULL,
        slug NVARCHAR(100) NOT NULL,
        description NVARCHAR(500) NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'active',
        callback_url NVARCHAR(500) NULL,
        event_types_json NVARCHAR(MAX) NOT NULL DEFAULT '["message.received","message.sent","message.delivered","message.read","message.failed"]',
        webhook_signing_secret NVARCHAR(255) NULL,
        created_by NVARCHAR(64) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UQ_ENGINE_PROJECTS_SLUG ON ENGINE_PROJECTS(slug);
    CREATE INDEX IX_ENGINE_PROJECTS_WABA ON ENGINE_PROJECTS(waba_id);
    CREATE INDEX IX_ENGINE_PROJECTS_STATUS ON ENGINE_PROJECTS(status);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_PROJECT_MEMBERS')
BEGIN
    CREATE TABLE ENGINE_PROJECT_MEMBERS (
        membership_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        user_id NVARCHAR(64) NOT NULL,
        project_role NVARCHAR(50) NOT NULL DEFAULT 'member',
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_PROJECT_MEMBERS_PROJ ON ENGINE_PROJECT_MEMBERS(project_id);
    CREATE INDEX IX_PROJECT_MEMBERS_USER ON ENGINE_PROJECT_MEMBERS(user_id);
END;

-- =============================================================================
-- 2. META WHATSAPP ACCOUNTS, ENCRYPTED CREDENTIALS & PHONE NUMBERS
-- =============================================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'WA_BUSINESS_ACCOUNTS')
BEGIN
    CREATE TABLE WA_BUSINESS_ACCOUNTS (
        waba_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        account_name NVARCHAR(150) NOT NULL,
        currency NVARCHAR(10) NOT NULL DEFAULT 'USD',
        timezone_id NVARCHAR(50) NOT NULL DEFAULT 'UTC',
        message_template_namespace NVARCHAR(150) NULL,
        account_review_status NVARCHAR(50) NOT NULL DEFAULT 'APPROVED',
        business_verification_status NVARCHAR(50) NOT NULL DEFAULT 'verified',
        health_status NVARCHAR(30) NOT NULL DEFAULT 'HEALTHY',
        is_demo_mode BIT NOT NULL DEFAULT 0,
        meta_app_id NVARCHAR(64) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WA_BUSINESS_ACCOUNTS_HEALTH ON WA_BUSINESS_ACCOUNTS(health_status);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'WA_ACCOUNT_CREDENTIALS')
BEGIN
    CREATE TABLE WA_ACCOUNT_CREDENTIALS (
        credential_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        waba_id NVARCHAR(64) NOT NULL,
        encrypted_access_token NVARCHAR(MAX) NOT NULL,
        token_iv NVARCHAR(64) NOT NULL,
        token_auth_tag NVARCHAR(64) NOT NULL,
        encrypted_app_secret NVARCHAR(MAX) NULL,
        app_secret_iv NVARCHAR(64) NULL,
        app_secret_auth_tag NVARCHAR(64) NULL,
        webhook_verify_token NVARCHAR(128) NULL,
        token_type NVARCHAR(50) NOT NULL DEFAULT 'system_user',
        expires_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WA_CREDENTIALS_WABA ON WA_ACCOUNT_CREDENTIALS(waba_id);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'WA_PHONE_NUMBERS')
BEGIN
    CREATE TABLE WA_PHONE_NUMBERS (
        phone_number_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        waba_id NVARCHAR(64) NOT NULL,
        display_phone_number NVARCHAR(50) NOT NULL,
        verified_name NVARCHAR(150) NOT NULL,
        quality_rating NVARCHAR(20) NOT NULL DEFAULT 'GREEN',
        code_verification_status NVARCHAR(30) NOT NULL DEFAULT 'VERIFIED',
        messaging_limit_tier NVARCHAR(50) NOT NULL DEFAULT 'TIER_10K',
        status NVARCHAR(30) NOT NULL DEFAULT 'CONNECTED',
        is_default BIT NOT NULL DEFAULT 0,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WA_PHONE_NUMBERS_WABA ON WA_PHONE_NUMBERS(waba_id);
    CREATE INDEX IX_WA_PHONE_NUMBERS_STATUS ON WA_PHONE_NUMBERS(status);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'WA_PROJECT_MAPPINGS')
BEGIN
    CREATE TABLE WA_PROJECT_MAPPINGS (
        mapping_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        waba_id NVARCHAR(64) NOT NULL,
        phone_number_id NVARCHAR(64) NOT NULL,
        is_active BIT NOT NULL DEFAULT 1,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WA_PROJECT_MAPPINGS_PHONE ON WA_PROJECT_MAPPINGS(phone_number_id);
    CREATE INDEX IX_WA_PROJECT_MAPPINGS_PROJECT ON WA_PROJECT_MAPPINGS(project_id);
END;

-- =============================================================================
-- 3. API KEYS, CALLBACK CONFIGS, ALLOWLIST & SAVED ACTIONS
-- =============================================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'api_keys')
BEGIN
    CREATE TABLE api_keys (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        name NVARCHAR(150) NOT NULL,
        key_prefix NVARCHAR(16) NOT NULL,
        key_hash NVARCHAR(255) NOT NULL,
        phone_number_id NVARCHAR(64) NOT NULL,
        project_id NVARCHAR(64) NULL,
        allowed_recipients NVARCHAR(MAX) NULL,
        scopes NVARCHAR(MAX) NOT NULL DEFAULT '["messages:send"]',
        rate_limit_per_minute INT NOT NULL DEFAULT 60,
        expires_at DATETIME2 NULL,
        revoked_at DATETIME2 NULL,
        last_used_at DATETIME2 NULL,
        created_by NVARCHAR(64) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_api_keys_prefix ON api_keys(key_prefix);
    CREATE INDEX IX_api_keys_hash ON api_keys(key_hash);
    CREATE INDEX IX_api_keys_project ON api_keys(project_id);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_API_KEYS')
BEGIN
    CREATE TABLE ENGINE_API_KEYS (
        key_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        key_name NVARCHAR(150) NOT NULL,
        key_prefix NVARCHAR(16) NOT NULL,
        key_hash NVARCHAR(255) NOT NULL,
        scopes_json NVARCHAR(MAX) NOT NULL DEFAULT '["messages.write","messages.read","templates.read"]',
        status NVARCHAR(30) NOT NULL DEFAULT 'active',
        expires_at DATETIME2 NULL,
        last_used_at DATETIME2 NULL,
        created_by NVARCHAR(64) NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_ENGINE_API_KEYS_HASH ON ENGINE_API_KEYS(key_hash);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'webhook_allowlist')
BEGIN
    CREATE TABLE webhook_allowlist (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NULL,
        host NVARCHAR(255) NOT NULL,
        created_by NVARCHAR(64) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WEBHOOK_ALLOWLIST_HOST ON webhook_allowlist(host);
    CREATE INDEX IX_WEBHOOK_ALLOWLIST_PROJ ON webhook_allowlist(project_id);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_WEBHOOK_ALLOWLIST')
BEGIN
    CREATE TABLE ENGINE_WEBHOOK_ALLOWLIST (
        allowlist_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        hostname NVARCHAR(255) NOT NULL,
        description NVARCHAR(255) NULL,
        is_active BIT NOT NULL DEFAULT 1,
        created_by NVARCHAR(64) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_ALLOWLIST_HOST ON ENGINE_WEBHOOK_ALLOWLIST(hostname);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_CALLBACK_CONFIG')
BEGIN
    CREATE TABLE ENGINE_CALLBACK_CONFIG (
        config_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        target_url NVARCHAR(500) NOT NULL,
        signing_secret NVARCHAR(255) NOT NULL,
        timeout_ms INT NOT NULL DEFAULT 10000,
        max_retries INT NOT NULL DEFAULT 5,
        retry_delay_seconds INT NOT NULL DEFAULT 5,
        is_active BIT NOT NULL DEFAULT 1,
        headers_json NVARCHAR(MAX) NOT NULL DEFAULT '{}',
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_CALLBACK_CONFIG_PROJ ON ENGINE_CALLBACK_CONFIG(project_id);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_SAVED_ACTIONS')
BEGIN
    CREATE TABLE ENGINE_SAVED_ACTIONS (
        action_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NULL,
        action_type NVARCHAR(50) NOT NULL,
        name NVARCHAR(150) NOT NULL,
        description NVARCHAR(500) NULL,
        config_json NVARCHAR(MAX) NOT NULL DEFAULT '{}',
        created_by NVARCHAR(64) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_SAVED_ACTIONS_PROJECT ON ENGINE_SAVED_ACTIONS(project_id);
END;

-- =============================================================================
-- 4. WORKFLOW AUTHORING, VERSIONS & RUNNER DEPLOYMENTS
-- =============================================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'workflows')
BEGIN
    CREATE TABLE workflows (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        phone_number_id NVARCHAR(64) NULL,
        name NVARCHAR(150) NOT NULL,
        trigger_type NVARCHAR(30) NOT NULL DEFAULT 'keyword',
        trigger_value NVARCHAR(255) NULL,
        priority INT NOT NULL DEFAULT 0,
        status NVARCHAR(30) NOT NULL DEFAULT 'draft', -- draft | active | archived
        version INT NOT NULL DEFAULT 1,
        graph_json NVARCHAR(MAX) NOT NULL DEFAULT '{"nodes":[],"edges":[]}',
        created_by NVARCHAR(64) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_WORKFLOWS_PROJECT ON workflows(project_id);
    CREATE INDEX IX_WORKFLOWS_STATUS ON workflows(status);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'workflow_versions')
BEGIN
    CREATE TABLE workflow_versions (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        workflow_id NVARCHAR(64) NOT NULL,
        version INT NOT NULL,
        package_json NVARCHAR(MAX) NOT NULL,
        content_hash NVARCHAR(128) NOT NULL,
        signature NVARCHAR(256) NOT NULL,
        created_by NVARCHAR(64) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UQ_WORKFLOW_VERSIONS_NUM ON workflow_versions(workflow_id, version);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'deployments')
BEGIN
    CREATE TABLE deployments (
        id NVARCHAR(64) NOT NULL PRIMARY KEY,
        workflow_id NVARCHAR(64) NOT NULL,
        version INT NOT NULL,
        project_id NVARCHAR(64) NOT NULL,
        runner_target_url NVARCHAR(500) NOT NULL,
        content_hash NVARCHAR(128) NOT NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'pending', -- pending | active | failed | failed_unreachable | rolled_back
        error_details NVARCHAR(MAX) NULL,
        deployed_by NVARCHAR(64) NOT NULL,
        deployed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_DEPLOYMENTS_WORKFLOW ON deployments(workflow_id, version DESC);
    CREATE INDEX IX_DEPLOYMENTS_STATUS ON deployments(status);
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_FLOWS')
BEGIN
    CREATE TABLE ENGINE_FLOWS (
        flow_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        project_id NVARCHAR(64) NOT NULL,
        name NVARCHAR(150) NOT NULL,
        description NVARCHAR(500) NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'draft',
        requires_approval BIT NOT NULL DEFAULT 0,
        active_version INT NOT NULL DEFAULT 1,
        created_by NVARCHAR(64) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ENGINE_FLOW_VERSIONS')
BEGIN
    CREATE TABLE ENGINE_FLOW_VERSIONS (
        version_id NVARCHAR(64) NOT NULL PRIMARY KEY,
        flow_id NVARCHAR(64) NOT NULL,
        version_number INT NOT NULL,
        definition_json NVARCHAR(MAX) NOT NULL,
        created_by NVARCHAR(64) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

-- =============================================================================
-- 5. STUDIO AUDIT LOGS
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
    CREATE INDEX IX_studio_audit_logs_ts ON audit_logs(timestamp DESC);
    CREATE INDEX IX_studio_audit_logs_event ON audit_logs(event);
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
    CREATE INDEX IX_ENGINE_AUDIT_CREATED ON ENGINE_AUDIT_LOGS(created_at DESC);
END;
GO
