import { NextRequest, NextResponse } from "next/server";
import { executeQuery, sql } from "@/server/database/connection";
import { getServerConfig } from "@/server/config";
import { PhoneNumberRepository } from "@/server/repositories/phoneNumberRepository";
import { ApiKeyRepository } from "@/server/repositories/apiKeyRepository";
import { verifyApiKeyHash, timingSafeCompare } from "@/server/security/crypto";
import crypto from "crypto";

async function verifyRunnerAccess(
  req: NextRequest,
  requestedProjectId?: string
): Promise<{ ok: boolean; reason?: string }> {
  const authHeader = req.headers.get("authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  const provided =
    req.headers.get("x-runner-secret") ||
    req.headers.get("x-api-key") ||
    bearerToken ||
    new URL(req.url).searchParams.get("secret") ||
    "";

  if (!provided) {
    return { ok: false, reason: "Authentication required. Provide API key via Bearer token, x-runner-secret, or x-api-key header." };
  }

  // 1. Verify against dynamically generated API keys (wae_live_...)
  if (provided.startsWith("wae_live_") || provided.length > 20) {
    try {
      const apiKeyRepo = new ApiKeyRepository();
      const prefix = provided.slice(0, 16);
      const candidates = await apiKeyRepo.findByPrefix(prefix);
      for (const candidate of candidates) {
        if (candidate.revoked_at) continue;
        if (candidate.expires_at && new Date(candidate.expires_at).getTime() < Date.now()) continue;

        if (verifyApiKeyHash(provided, candidate.key_hash)) {
          // Check scope: allow workflows:read, workflows:import, admin, or wildcard
          const scopes = candidate.scopes || [];
          const hasScope =
            scopes.includes("workflows:read") ||
            scopes.includes("workflows:import") ||
            scopes.includes("admin") ||
            scopes.includes("*");

          if (!hasScope) {
            return { ok: false, reason: "API key lacks 'workflows:read' or 'workflows:import' scope" };
          }

          // If key is scoped to a specific project, verify project match
          if (candidate.project_id && requestedProjectId && candidate.project_id !== requestedProjectId) {
            return { ok: false, reason: "API key is scoped to a different project" };
          }

          await apiKeyRepo.updateLastUsed(candidate.id).catch(() => {});
          return { ok: true };
        }
      }
    } catch {
      // In-memory or fallback
    }
  }

  // 2. Fallback to server secret (RUNNER_SECRET or CRON_SECRET)
  const config = getServerConfig();
  const expectedSecret = process.env.RUNNER_SECRET || config.CRON_SECRET;
  if (expectedSecret && timingSafeCompare(provided, expectedSecret)) {
    return { ok: true };
  }

  return { ok: false, reason: "Invalid API key or runner secret" };
}

/**
 * GET /api/runner/workflows?projectId=... (or ?phoneNumberId=...)
 * Allows the runner service to fetch all workflows for a project/phone
 * using the secret key or dynamic API key so it can import them into its db.
 */
export async function GET(req: NextRequest) {
  const correlationId = crypto.randomUUID();

  const { searchParams } = new URL(req.url);
  let requestedProjectId = searchParams.get("projectId")?.trim();
  const phoneNumberId = searchParams.get("phoneNumberId")?.trim();
  let statusFilter = searchParams.get("status")?.trim();

  // Support malformed URLs where parameters were combined with a second '?', e.g.
  // ?projectId=proj_1379717908564812?status='published'
  if (requestedProjectId && (requestedProjectId.includes("?status=") || requestedProjectId.includes("&status="))) {
    const separator = requestedProjectId.includes("?status=") ? "?status=" : "&status=";
    const parts = requestedProjectId.split(separator);
    requestedProjectId = parts[0]?.trim();
    if (!statusFilter && parts[1]) {
      statusFilter = parts[1]?.trim();
    }
  }

  // Strip leading and trailing quotes if passed as 'published' or "published"
  if (statusFilter) {
    statusFilter = statusFilter.replace(/^['"]|['"]$/g, "").trim();
  }

  const authCheck = await verifyRunnerAccess(req, requestedProjectId);
  if (!authCheck.ok) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: authCheck.reason || "Invalid or missing runner secret/API key" },
        meta: { correlationId, timestamp: new Date().toISOString() },
      },
      { status: 401 }
    );
  }

  if (!requestedProjectId && !phoneNumberId) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "MISSING_IDENTIFIER",
          message: "projectId or phoneNumberId query parameter is required",
        },
        meta: { correlationId, timestamp: new Date().toISOString() },
      },
      { status: 400 }
    );
  }

  try {
    let resolvedProjectId = requestedProjectId;

    // Everything is handled primarily by projectId: resolve project if only phone number was given
    if (!resolvedProjectId && phoneNumberId) {
      try {
        const phoneRepo = new PhoneNumberRepository();
        const assignments = await phoneRepo.getProjectAssignments();
        const mapped = assignments.get(phoneNumberId);
        if (mapped?.projectId) {
          resolvedProjectId = mapped.projectId;
        }
      } catch {}
    }

    let query = `
      SELECT *
      FROM workflows
      WHERE status != 'archived'
    `;
    const params: Record<string, { type: any; value: any }> = {};

    if (resolvedProjectId) {
      query += ` AND project_id = @projectId`;
      params.projectId = { type: sql.NVarChar(64), value: resolvedProjectId };

      if (phoneNumberId) {
        query += ` AND (phone_number_id = @phoneNumberId OR phone_number_id IS NULL)`;
        params.phoneNumberId = { type: sql.NVarChar(64), value: phoneNumberId };
      }
    } else if (phoneNumberId) {
      query += ` AND phone_number_id = @phoneNumberId`;
      params.phoneNumberId = { type: sql.NVarChar(64), value: phoneNumberId };
    }

    if (statusFilter) {
      if (statusFilter.toLowerCase() === "published" || statusFilter.toLowerCase() === "active") {
        query += ` AND (status = 'published' OR status = 'active')`;
      } else {
        query += ` AND status = @status`;
        params.status = { type: sql.NVarChar(30), value: statusFilter };
      }
    }

    query += ` ORDER BY priority DESC, updated_at DESC`;

    const workflows = await executeQuery(query, params);

    return NextResponse.json({
      success: true,
      data: {
        ...(resolvedProjectId ? { projectId: resolvedProjectId } : {}),
        ...(phoneNumberId ? { phoneNumberId } : {}),
        count: workflows.length,
        workflows,
      },
      meta: { correlationId, timestamp: new Date().toISOString() },
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "WORKFLOW_FETCH_FAILED", message: error.message || "Failed to fetch workflows" },
        meta: { correlationId, timestamp: new Date().toISOString() },
      },
      { status: 500 }
    );
  }
}
