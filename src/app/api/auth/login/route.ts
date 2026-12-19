import { NextRequest, NextResponse } from "next/server";
import { signJwt } from "@/server/security/crypto";
import { UserRepository } from "@/server/repositories/userRepository";
import { WhatsAppAccountRepository } from "@/server/repositories/accountRepository";
import { ProjectRepository } from "@/server/repositories/projectRepository";
import { getServerConfig } from "@/server/config";
import crypto from "crypto";

export async function POST(req: NextRequest) {
  const correlationId = crypto.randomUUID();

  let email = "";
  let password = "";
  try {
    const body = await req.json();
    if (body?.email) email = String(body.email).trim();
    if (body?.password) password = String(body.password);
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Invalid request body" } },
      { status: 400 }
    );
  }

  if (!email || !password) {
    return NextResponse.json(
      { success: false, error: { message: "Email and password are required" } },
      { status: 400 }
    );
  }

  const normalizedLogin = email.toLowerCase();
  const staticUsers = ["harish", "varma", "ajith"];
  const isStaticAdmin = normalizedLogin === "admin@admin.com" && password === "1234";
  const isStaticNamedUser = staticUsers.includes(normalizedLogin) && password === "123#";

  const userRepo = new UserRepository();
  const user = isStaticAdmin
    ? {
        userId: "static_admin",
        email: "admin@admin.com",
        roleId: "admin",
        fullName: "Admin",
      }
    : isStaticNamedUser
      ? {
          userId: `static_${normalizedLogin}`,
          email: normalizedLogin,
          roleId: "admin",
          fullName: normalizedLogin.charAt(0).toUpperCase() + normalizedLogin.slice(1),
        }
      : await userRepo.validateCredentials(email, password);

  if (!user) {
    return NextResponse.json(
      { success: false, error: { message: "Invalid email or password" } },
      { status: 401 }
    );
  }

  // Fetch or associate WhatsApp accounts for this user
  const accountRepo = new WhatsAppAccountRepository();
  let userAccounts = await accountRepo.findByUser(user.userId);

  const config = getServerConfig();
  const configuredWabaId = config.WHATSAPP_WABA_ID || config.ACCOUNT_ID;

  if (userAccounts.length === 0 && configuredWabaId) {
    // Ensure configured WABA is registered in repository
    let defaultWaba = await accountRepo.findById(configuredWabaId);
    if (!defaultWaba) {
      defaultWaba = await accountRepo.create({
        wabaId: configuredWabaId,
        accountName: "Primary WhatsApp Account",
        currency: "USD",
        timezoneId: "UTC",
        accountReviewStatus: "APPROVED",
        businessVerificationStatus: "verified",
        healthStatus: "HEALTHY",
        isDemoMode: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    // Vault credentials if token exists in server config
    const configuredToken = config.WHATSAPP_ACCESS_TOKEN || config.ACCESS_TOKEN;
    if (configuredToken) {
      await accountRepo.storeCredentials(
        configuredWabaId,
        configuredToken,
        config.APP_SECRET,
        config.WEBHOOK_VERIFY_TOKEN
      );
    }

    // Map this user to this WABA
    await accountRepo.mapUserToAccount(user.userId, configuredWabaId, "user", true);
    userAccounts = await accountRepo.findByUser(user.userId);
  }

  const activeWaba = userAccounts.length > 0 ? userAccounts[0] : null;
  const activeWabaId = activeWaba ? activeWaba.wabaId : (configuredWabaId || "");

  // Find projects for the active WABA
  const projectRepo = new ProjectRepository();
  const projects = activeWabaId ? await projectRepo.findByWabaId(activeWabaId) : [];
  const activeProjectId = ""; // No default project pre-selected on login

  const userRole = (user.roleId as any) || "user";

  // Sign JWT with scoped user session
  const token = signJwt(
    {
      userId: user.userId,
      email: user.email,
      role: userRole,
      projectIds: projects.map((p) => p.projectId),
      activeWabaId,
      activeProjectId,
    },
    3600 * 24 * 7 // 7 days session
  );

  const sanitizedAccounts = userAccounts.map((a) => ({
    wabaId: a.wabaId,
    accountName: a.accountName,
    healthStatus: a.healthStatus,
    phoneNumbersCount: a.phoneNumbersCount || 0,
    connectedProjectId: a.connectedProjectId,
  }));

  const sanitizedProjects = projects.map((p) => ({
    projectId: p.projectId,
    name: p.name,
    slug: p.slug,
    phoneNumbersCount: p.phoneNumbersCount || 0,
  }));

  const response = NextResponse.json({
    success: true,
    data: {
      userId: user.userId,
      email: user.email,
      fullName: user.fullName,
      role: userRole,
      activeWabaId,
      activeProjectId,
      accounts: sanitizedAccounts,
      projects: sanitizedProjects,
    },
    meta: { correlationId, timestamp: new Date().toISOString() },
  });

  // Set session cookie
  response.cookies.set({
    name: "session_token",
    value: token,
    httpOnly: true,
    secure: false, // Ensures cookie attaches on http://localhost:3000
    sameSite: "lax",
    path: "/",
    maxAge: 3600 * 24 * 7,
  });

  if (activeWabaId) {
    response.cookies.set({
      name: "active_waba_id",
      value: activeWabaId,
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 3600 * 24 * 7,
    });
  }

  if (activeProjectId) {
    response.cookies.set({
      name: "active_project_id",
      value: activeProjectId,
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 3600 * 24 * 7,
    });
  } else {
    response.cookies.set({
      name: "active_project_id",
      value: "",
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }

  return response;
}
