import { NextRequest, NextResponse } from "next/server";
import { executeQuery, sql } from "@/server/database/connection";
import { getServerConfig } from "@/server/config";
import { ProjectRepository } from "@/server/repositories/projectRepository";
import { PhoneNumberRepository } from "@/server/repositories/phoneNumberRepository";
import { ApiKeyRepository } from "@/server/repositories/apiKeyRepository";
import { verifyApiKeyHash, timingSafeCompare } from "@/server/security/crypto";
import crypto from "crypto";

async function verifyRunnerAccess(
  req: NextRequest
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
    return {
      ok: false,
      reason: "Authentication required. Provide API key via Bearer token, x-runner-secret, or x-api-key header.",
    };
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
          const scopes = candidate.scopes || [];
          const hasScope =
            scopes.includes("workflows:read") ||
            scopes.includes("workflows:import") ||
            scopes.includes("projects:read") ||
            scopes.includes("admin") ||
            scopes.includes("*");

          if (!hasScope) {
            return { ok: false, reason: "API key lacks 'projects:read' or 'workflows:read' scope" };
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
 * GET /api/runner/projects
 * Returns all active Studio projects and their phone mappings to sync with Engine runner.
 */
export async function GET(req: NextRequest) {
  const correlationId = crypto.randomUUID();

  const auth = await verifyRunnerAccess(req);
  if (!auth.ok) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: auth.reason || "Unauthorized" },
        meta: { correlationId, timestamp: new Date().toISOString() },
      },
      { status: 401 }
    );
  }

  try {
    const projectRepo = new ProjectRepository();
    const phoneRepo = new PhoneNumberRepository();

    const [projects, assignments] = await Promise.all([
      projectRepo.findAll(),
      phoneRepo.getProjectAssignments().catch(() => new Map()),
    ]);

    // Build map of phone numbers per project
    const projectPhonesMap: Record<string, string[]> = {};
    for (const [phoneNumberId, assign] of assignments.entries()) {
      if (assign.projectId) {
        if (!projectPhonesMap[assign.projectId]) {
          projectPhonesMap[assign.projectId] = [];
        }
        projectPhonesMap[assign.projectId].push(phoneNumberId);
      }
    }

    const payload = projects
      .filter((p) => p.status !== "archived")
      .map((p) => ({
        projectId: p.projectId,
        name: p.name,
        slug: p.slug,
        description: p.description || null,
        wabaId: p.wabaId || null,
        status: p.status || "active",
        callbackUrl: p.callbackUrl || null,
        eventTypes: p.eventTypes || [],
        phoneNumbers: projectPhonesMap[p.projectId] || [],
        phoneNumbersCount: (projectPhonesMap[p.projectId] || []).length || p.phoneNumbersCount || 0,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }));

    return NextResponse.json({
      success: true,
      data: payload,
      meta: {
        total: payload.length,
        correlationId,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "PROJECT_SYNC_FETCH_FAILED", message: err.message },
        meta: { correlationId, timestamp: new Date().toISOString() },
      },
      { status: 500 }
    );
  }
}
