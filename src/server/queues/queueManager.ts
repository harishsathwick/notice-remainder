import axios from "axios";
import { getServerConfig } from "../config";

export interface OutboundMessageJob {
  messageId: string;
  projectId: string;
  phoneNumberId: string;
  recipientPhone: string;
  messageType: string;
  contentText?: string | null;
  templateName?: string | null;
  templateLanguage?: string | null;
  templateParameters?: Record<string, any> | null;
}

/**
 * Direct outbound WhatsApp sender (replaces Redis/BullMQ queue).
 */
export async function enqueueOutboundMessage(job: OutboundMessageJob): Promise<void> {
  const config = getServerConfig();
  const token = config.WHATSAPP_ACCESS_TOKEN || config.ACCESS_TOKEN;
  const phoneNumberId = job.phoneNumberId || config.PHONE_NUMBER_ID;
  const version = config.META_GRAPH_API_VERSION || "v25.0";

  if (!token || !phoneNumberId) {
    throw new Error("WHATSAPP_ACCESS_TOKEN or PHONE_NUMBER_ID is not configured");
  }

  const to = job.recipientPhone.replace(/^\+/, "");
  const body: Record<string, any> = {
    messaging_product: "whatsapp",
    to,
  };

  if (job.messageType === "template" && job.templateName) {
    body.type = "template";
    body.template = {
      name: job.templateName,
      language: { code: job.templateLanguage || "en_US" },
    };
  } else {
    body.type = "text";
    body.text = { body: job.contentText || "" };
  }

  await axios.post(
    `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
    body,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    }
  );
}

export async function enqueueWebhookDelivery(_payload: any): Promise<void> {
  // No-op (Redis/BullMQ removed)
}

export async function getQueueStats() {
  return { outbound: { waiting: 0, active: 0, completed: 0, failed: 0 } };
}

export function getRedisConnection(): any {
  return null;
}
