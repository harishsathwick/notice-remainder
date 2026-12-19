import { NextRequest, NextResponse } from "next/server";
import { executeNeonQuery } from "@/server/database/neon";
import { enqueueOutboundMessage } from "@/server/queues/queueManager";
import { getServerConfig } from "@/server/config";

export async function GET(req: NextRequest) {
  return handleSendQueue(req);
}

export async function POST(req: NextRequest) {
  return handleSendQueue(req);
}

const MAX_RETRIES = 3;

async function handleSendQueue(_req: NextRequest) {
  const config = getServerConfig();
  const phoneNumberId = config.PHONE_NUMBER_ID || "";

  let pending: Array<{
    id: string;
    notice_id: string;
    phone: string;
    contact_name: string;
    store_name: string;
    status: string;
    retry_count?: number;
    title?: string;
    message?: string;
    template_name?: string | null;
  }> = [];

  try {
    await executeNeonQuery(
      `ALTER TABLE urgent_notice_recipients ADD COLUMN IF NOT EXISTS retry_count INT DEFAULT 0`
    );

    pending = await executeNeonQuery(
      `SELECT r.id, r.notice_id, r.phone, r.contact_name, r.store_name, r.status,
              COALESCE(r.retry_count, 0) AS retry_count,
              n.title, n.message, n.template_name
       FROM urgent_notice_recipients r
       LEFT JOIN urgent_notices n ON n.id = r.notice_id
       WHERE r.status IN ('queued', 'pending')
          OR (r.status = 'failed' AND COALESCE(r.retry_count, 0) < ${MAX_RETRIES})
       ORDER BY r.sent_at ASC
       LIMIT 5`
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to query queue table", results: [] },
      { status: 500 }
    );
  }

  const results: Array<{
    id: string;
    phone: string;
    contact_name: string;
    status: "sent" | "failed";
    error_message: string | null;
    processed_at: string;
  }> = [];

  for (const row of pending) {
    let newStatus: "sent" | "failed" = "sent";
    let errorMessage: string | null = null;

    try {
      const bodyText = row.title
        ? `[URGENT NOTICE: ${row.title}]\n\n${row.message || ""}`
        : row.message || "Urgent Notice";

      await enqueueOutboundMessage({
        messageId: row.id,
        projectId: "default",
        phoneNumberId,
        recipientPhone: row.phone,
        messageType: row.template_name ? "template" : "text",
        templateName: row.template_name || undefined,
        contentText: bodyText,
      });
    } catch (err: any) {
      newStatus = "failed";
      errorMessage = err?.response?.data?.error?.message || err?.message || "Send failed";
    }

    try {
      if (newStatus === "sent") {
        await executeNeonQuery(
          `UPDATE urgent_notice_recipients
           SET status = $1, error_message = NULL, sent_at = NOW()
           WHERE id = $2`,
          [newStatus, row.id]
        );
      } else {
        await executeNeonQuery(
          `UPDATE urgent_notice_recipients
           SET status = $1, error_message = $2, retry_count = COALESCE(retry_count, 0) + 1, sent_at = NOW()
           WHERE id = $3`,
          [newStatus, errorMessage, row.id]
        );
      }
    } catch {
      // Ignore update error
    }

    results.push({
      id: row.id,
      phone: row.phone,
      contact_name: row.contact_name,
      status: newStatus,
      error_message: errorMessage,
      processed_at: new Date().toISOString(),
    });
  }

  return NextResponse.json({
    success: true,
    processed: results.length,
    results,
  });
}
