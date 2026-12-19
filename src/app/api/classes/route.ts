import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/server/security/guards";
import { PERMISSIONS } from "@/server/security/permissions";
import { executeNeonQuery } from "@/server/database/neon";
import { decryptPhone } from "@/server/security/phoneCrypto";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, PERMISSIONS.WHATSAPP_LIVE_VIEW);
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = new URL(req.url);
  const classId = searchParams.get("classId");

  try {
    const classes = await executeNeonQuery<{ id: string; name: string; order: number }>(
      `SELECT id, name, "order" FROM academics_class WHERE is_active = true ORDER BY "order" ASC, name ASC`
    );
    const allClasses = [
      { id: "DEMO", name: "Demo Contacts (demo_contact)", order: 0 },
      ...(classes || []),
    ];

    let contacts: Array<{
      student_id: string;
      student_name: string;
      class_id: string;
      class_name: string;
      section_name: string;
      phone: string;
    }> = [];

    if (classId) {
      if (classId === "DEMO" || classId === "ALL") {
        try {
          const demoRows = await executeNeonQuery<{ id: number; name: string; class: string; mobile: string }>(
            `SELECT id, name, class, mobile FROM demo_contact ORDER BY id ASC`
          );
          for (const d of demoRows || []) {
            contacts.push({
              student_id: `demo_${d.id}`,
              student_name: d.name,
              class_id: "DEMO",
              class_name: d.class,
              section_name: "Demo",
              phone: d.mobile,
            });
          }
        } catch {
          // demo_contact table not yet created
        }
      }

      if (classId !== "DEMO") {
        const params: any[] = [];
        let whereClause = `WHERE scm.is_active = true AND sp.phone IS NOT NULL AND sp.phone <> ''`;
        if (classId !== "ALL") {
          params.push(classId);
          whereClause += ` AND c.id = $1`;
        }

      const rows = await executeNeonQuery<any>(
        `SELECT DISTINCT
           sp.id AS student_id,
           TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')) AS student_name,
           c.id AS class_id,
           c.name AS class_name,
           s.name AS section_name,
           sp.phone AS phone
         FROM academics_student_class_mapping scm
         INNER JOIN students_student_profile sp ON sp.id = scm.student_id AND sp.is_active = true
         INNER JOIN accounts_user u ON u.id = sp.user_id AND u.is_active = true
         INNER JOIN academics_section s ON s.id = scm.section_id AND s.is_active = true
         INNER JOIN academics_class c ON c.id = s.school_class_id AND c.is_active = true
         ${whereClause}
         ORDER BY c.name ASC, s.name ASC, student_name ASC`,
        params
      );

        contacts.push(
          ...(rows || []).map((r: any) => {
            let decoded = r.phone || "";
            try {
              decoded = decryptPhone(decoded);
            } catch {
              // Keep raw value if key format differs
            }
            return {
              student_id: String(r.student_id),
              student_name: r.student_name || `Student #${r.student_id}`,
              class_id: String(r.class_id),
              class_name: r.class_name,
              section_name: r.section_name,
              phone: decoded,
            };
          })
        );
      }
    }

    return NextResponse.json({ success: true, classes: allClasses, contacts });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load classes from Neon DB" },
      { status: 500 }
    );
  }
}
