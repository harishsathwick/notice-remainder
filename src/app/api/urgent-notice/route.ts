import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/server/security/guards";
import { PERMISSIONS } from "@/server/security/permissions";
import { executeQuery, sql } from "@/server/database/connection";
import { executeNeonQuery } from "@/server/database/neon";
import { decryptPhone } from "@/server/security/phoneCrypto";
import { getServerConfig } from "@/server/config";
import { enqueueOutboundMessage } from "@/server/queues/queueManager";
import { normalizePhoneE164, isValidE164 } from "@/server/security/crypto";
import crypto from "crypto";

export interface UrgentNoticeRecord {
  id: string;
  title: string;
  message: string;
  total_recipients: number;
  sent_count: number;
  delivered_count: number;
  failed_count: number;
  status: string;
  created_at: string;
}

export interface UrgentNoticeRecipient {
  id: string;
  notice_id: string;
  phone: string;
  contact_name: string;
  store_name: string;
  status: "queued" | "sent" | "delivered" | "failed";
  error_message?: string | null;
  sent_at: string;
}

const g = globalThis as unknown as {
  __inMemoryNotices?: UrgentNoticeRecord[];
  __inMemoryNoticeRecipients?: UrgentNoticeRecipient[];
};
const inMemoryNotices = (g.__inMemoryNotices ??= []);
const inMemoryRecipients = (g.__inMemoryNoticeRecipients ??= []);

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, PERMISSIONS.WHATSAPP_LIVE_VIEW);
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = new URL(req.url);
  const noticeId = searchParams.get("noticeId");
  const filter = searchParams.get("filter");

  let notices: UrgentNoticeRecord[] = [];
  try {
    const rows = await executeQuery<UrgentNoticeRecord>(
      `SELECT TOP 50 * FROM urgent_notices ORDER BY created_at DESC`
    );
    notices = rows && rows.length > 0 ? rows : inMemoryNotices;
  } catch {
    notices = inMemoryNotices;
  }

  let recipients: UrgentNoticeRecipient[] = [];
  if (noticeId) {
    try {
      const rows = await executeQuery<UrgentNoticeRecipient>(
        `SELECT * FROM urgent_notice_recipients WHERE notice_id = @noticeId ORDER BY sent_at DESC`,
        { noticeId: { type: sql.NVarChar(64), value: noticeId } }
      );
      recipients =
        rows && rows.length > 0
          ? rows
          : inMemoryRecipients.filter((r) => r.notice_id === noticeId);
    } catch {
      recipients = inMemoryRecipients.filter((r) => r.notice_id === noticeId);
    }
    if (filter === "undelivered") {
      recipients = recipients.filter((r) => r.status !== "delivered");
    }
  }

  return NextResponse.json({ success: true, notices, recipients });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, PERMISSIONS.WHATSAPP_CONNECTION_MANAGE);
  if (auth instanceof NextResponse) return auth;

  const body = await req.json().catch(() => ({}));
  const title = String(body?.title || "").trim();
  const message = String(body?.message || "").trim();
  const classId = String(body?.classId || "ALL").trim();
  const selectedPhones: string[] = Array.isArray(body?.phones) ? body.phones : [];
  const templateName = String(body?.templateName || "").trim();
  const templateLanguage = String(body?.templateLanguage || "en_US").trim();
  const scheduledAt = body?.scheduledAt ? String(body.scheduledAt) : null;

  if (!title || !message) {
    return NextResponse.json(
      { success: false, error: "Title and message are required" },
      { status: 400 }
    );
  }

  // Fetch class-wise student/parent contacts from Neon DB
  let dbContacts: Array<{ phone: string; contact_name: string; store_name: string }> = [];
  if (selectedPhones.length > 0) {
    dbContacts = selectedPhones.map((p) => {
      const rawPhone = p.includes("::") ? p.split("::").slice(1).join("::") : p;
      return {
        phone: rawPhone,
        contact_name: "Selected Contact",
        store_name: classId === "ALL" ? "All Classes" : `Class ${classId}`,
      };
    });
  } else {
    try {
      if (classId === "DEMO" || classId === "ALL") {
        try {
          const demoRows = await executeNeonQuery<{ name: string; class: string; mobile: string }>(
            `SELECT name, class, mobile FROM demo_contact`
          );
          for (const d of demoRows || []) {
            dbContacts.push({
              phone: d.mobile,
              contact_name: d.name,
              store_name: d.class,
            });
          }
        } catch {
          // Ignore if demo_contact not present
        }
      }
      if (classId !== "DEMO") {
        const params: any[] = [];
        let whereClause = `WHERE scm.is_active = true AND sp.phone IS NOT NULL AND sp.phone <> ''`;
        if (classId && classId !== "ALL") {
          params.push(classId);
          whereClause += ` AND c.id = $1`;
        }
      const rows = await executeNeonQuery<any>(
        `SELECT DISTINCT
           sp.phone AS phone,
           TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')) AS contact_name,
           c.name || ' - ' || s.name AS store_name
         FROM academics_student_class_mapping scm
         INNER JOIN students_student_profile sp ON sp.id = scm.student_id AND sp.is_active = true
         INNER JOIN accounts_user u ON u.id = sp.user_id AND u.is_active = true
         INNER JOIN academics_section s ON s.id = scm.section_id AND s.is_active = true
         INNER JOIN academics_class c ON c.id = s.school_class_id AND c.is_active = true
         ${whereClause}`,
        params
      );
      if (rows && rows.length > 0) {
        dbContacts.push(
          ...rows.map((r: any) => {
            let decoded = r.phone || "";
            try {
              decoded = decryptPhone(decoded);
            } catch {
              // Keep raw if decryption key differs
            }
            return {
              phone: decoded,
              contact_name: r.contact_name || "Student",
              store_name: r.store_name || "Class",
            };
          })
        );
      }
      }
    } catch {
      // Fallback to empty if Neon query fails
    }
  }

  const validContacts = dbContacts
    .map((c) => ({
      phone: normalizePhoneE164(String(c.phone || "")),
      contact_name: c.contact_name || "Store Contact",
      store_name: c.store_name || "Store",
    }))
    .filter((c) => isValidE164(c.phone));

  const noticeId = `notice_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  const now = new Date().toISOString();
  const config = getServerConfig();
  const phoneNumberId = config.PHONE_NUMBER_ID || "";

  const notice: UrgentNoticeRecord = {
    id: noticeId,
    title,
    message,
    total_recipients: validContacts.length,
    sent_count: 0,
    delivered_count: 0,
    failed_count: 0,
    status: validContacts.length > 0 ? "sending" : "completed",
    created_at: now,
  };

  inMemoryNotices.unshift(notice);

  try {
    await executeQuery(
      `ALTER TABLE urgent_notices ADD COLUMN IF NOT EXISTS template_name VARCHAR(255)`
    );
    await executeQuery(
      `INSERT INTO urgent_notices (id, title, message, template_name, total_recipients, sent_count, delivered_count, failed_count, status, created_at)
       VALUES (@id, @title, @message, @templateName, @total, 0, 0, 0, @status, SYSUTCDATETIME())`,
      {
        id: { type: sql.NVarChar(64), value: noticeId },
        title: { type: sql.NVarChar(255), value: title },
        message: { type: sql.NVarChar(sql.MAX), value: message },
        templateName: { type: sql.NVarChar(255), value: templateName || null },
        total: { type: sql.Int, value: validContacts.length },
        status: { type: sql.NVarChar(32), value: notice.status },
      }
    );
  } catch {
    // In-memory fallback already populated
  }

  const createdRecipients: UrgentNoticeRecipient[] = [];

  for (const contact of validContacts) {
    const recId = `nrec_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const recStatus: UrgentNoticeRecipient["status"] = "queued";
    const errMsg: string | null = null;

    const rec: UrgentNoticeRecipient = {
      id: recId,
      notice_id: noticeId,
      phone: contact.phone,
      contact_name: contact.contact_name,
      store_name: contact.store_name,
      status: recStatus,
      error_message: errMsg,
      sent_at: new Date().toISOString(),
    };

    createdRecipients.push(rec);
    inMemoryRecipients.unshift(rec);

    try {
      await executeQuery(
        `INSERT INTO urgent_notice_recipients (id, notice_id, phone, contact_name, store_name, status, error_message, sent_at)
         VALUES (@id, @noticeId, @phone, @contactName, @storeName, @status, @err, SYSUTCDATETIME())`,
        {
          id: { type: sql.NVarChar(64), value: recId },
          noticeId: { type: sql.NVarChar(64), value: noticeId },
          phone: { type: sql.NVarChar(32), value: contact.phone },
          contactName: { type: sql.NVarChar(128), value: contact.contact_name },
          storeName: { type: sql.NVarChar(128), value: contact.store_name },
          status: { type: sql.NVarChar(32), value: recStatus },
          err: { type: sql.NVarChar(500), value: errMsg },
        }
      );
    } catch {
      // In-memory fallback already populated
    }
  }

  return NextResponse.json({
    success: true,
    notice,
    recipients: createdRecipients,
  });
}
