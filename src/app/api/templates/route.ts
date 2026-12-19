import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/server/security/guards";
import { PERMISSIONS } from "@/server/security/permissions";
import { getServerConfig } from "@/server/config";
import axios from "axios";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, PERMISSIONS.WHATSAPP_LIVE_VIEW);
  if (auth instanceof NextResponse) return auth;

  const config = getServerConfig();
  const wabaId = config.WHATSAPP_WABA_ID || config.ACCOUNT_ID;
  const token = config.WHATSAPP_ACCESS_TOKEN || config.ACCESS_TOKEN;
  const version = config.META_GRAPH_API_VERSION || "v25.0";

  if (!wabaId || !token) {
    return NextResponse.json(
      { success: false, error: "Missing WHATSAPP_WABA_ID or WHATSAPP_ACCESS_TOKEN in .env.local" },
      { status: 400 }
    );
  }

  try {
    const res = await axios.get(
      `https://graph.facebook.com/${version}/${wabaId}/message_templates?limit=100`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return NextResponse.json({ success: true, templates: res.data?.data || [] });
  } catch (err: any) {
    const msg = err?.response?.data?.error?.message || err?.message || "Failed to fetch templates";
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, PERMISSIONS.WHATSAPP_CONNECTION_MANAGE);
  if (auth instanceof NextResponse) return auth;

  const body = await req.json().catch(() => ({}));
  const name = String(body?.name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_");
  const category = String(body?.category || "UTILITY").toUpperCase();
  const language = String(body?.language || "en_US").trim();
  const headerText = String(body?.headerText || "").trim();
  const bodyText = String(body?.bodyText || "").trim();
  const footerText = String(body?.footerText || "").trim();

  if (!name || !bodyText) {
    return NextResponse.json(
      { success: false, error: "Template name and body text are required" },
      { status: 400 }
    );
  }

  const config = getServerConfig();
  const wabaId = config.WHATSAPP_WABA_ID || config.ACCOUNT_ID;
  const token = config.WHATSAPP_ACCESS_TOKEN || config.ACCESS_TOKEN;
  const version = config.META_GRAPH_API_VERSION || "v25.0";

  if (!wabaId || !token) {
    return NextResponse.json(
      { success: false, error: "Missing WHATSAPP_WABA_ID or WHATSAPP_ACCESS_TOKEN in .env.local" },
      { status: 400 }
    );
  }

  const components: any[] = [];
  if (headerText) {
    components.push({ type: "HEADER", format: "TEXT", text: headerText });
  }
  components.push({ type: "BODY", text: bodyText });
  if (footerText) {
    components.push({ type: "FOOTER", text: footerText });
  }

  try {
    const res = await axios.post(
      `https://graph.facebook.com/${version}/${wabaId}/message_templates`,
      { name, category, language, components },
      { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }
    );
    return NextResponse.json({ success: true, data: res.data });
  } catch (err: any) {
    const msg =
      err?.response?.data?.error?.error_user_msg ||
      err?.response?.data?.error?.message ||
      err?.message ||
      "Failed to submit template to Meta";
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}
