"use client";

import React, { useState } from "react";
import { Form, Input, Button, Alert, Tag, Typography, message } from "antd";
import { Send, Phone, MessageSquare, CheckCircle2, AlertCircle } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";

const { Title, Text } = Typography;
const { TextArea } = Input;

interface SentLog {
  id: string;
  to: string;
  text: string;
  status: "sent" | "failed";
  detail?: string;
  timestamp: string;
}

export default function SendMessagePage() {
  const [form] = Form.useForm();
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<{
    type: "success" | "error";
    title: string;
    description: string;
  } | null>(null);
  const [history, setHistory] = useState<SentLog[]>([]);

  const handleSend = async (values: {
    to: string;
    templateName: string;
    language: string;
    text?: string;
  }) => {
    const to = values.to.trim();
    const templateName = values.templateName.trim();
    const language = (values.language || "en_US").trim();
    const text = values.text?.trim() || "";

    if (!to || !templateName) return;

    setSending(true);
    setLastResult(null);

    try {
      const components = text
        ? [
            {
              type: "body",
              parameters: [{ type: "text", text }],
            },
          ]
        : undefined;

      const payload = {
        to,
        type: "template",
        template: {
          name: templateName,
          language,
          ...(components ? { components } : {}),
        },
      };

      console.log("[SendMessage] Request payload:", payload);

      const res = await fetch("/api/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      console.log("[SendMessage] Response:", { status: res.status, ok: res.ok, data });

      if (!res.ok) {
        const errMsg = data?.message || data?.error || "Failed to send message";
        setLastResult({
          type: "error",
          title: "Send Failed",
          description: errMsg,
        });
        setHistory((prev) => [
          {
            id: `err_${Date.now()}`,
            to,
            text: text || `[Template: ${templateName} (${language})]`,
            status: "failed",
            detail: errMsg,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...prev,
        ]);
        message.error(errMsg);
        return;
      }

      const msgId = data?.messageId || data?.id || data?.wamid || "Queued";
      setLastResult({
        type: "success",
        title: "Message Sent",
        description: `Sent to ${to} (ID: ${msgId})`,
      });
      setHistory((prev) => [
        {
          id: String(msgId),
          to,
          text,
          status: "sent",
          detail: `ID: ${msgId}`,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...prev,
      ]);
      message.success("Message sent successfully");
      form.setFieldsValue({ text: "" });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "Network error while sending message";
      setLastResult({
        type: "error",
        title: "Request Error",
        description: errMsg,
      });
      message.error(errMsg);
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ maxWidth: 820, margin: "0 auto", padding: "8px 0 32px" }}>
      <div style={{ marginBottom: 24 }}>
        <Title level={3} style={{ margin: 0, display: "flex", alignItems: "center", gap: 10 }}>
          <MessageSquare size={24} />
          Send Individual Message
        </Title>
        <Text type="secondary">
          Type and send a direct WhatsApp text message to an individual recipient.
        </Text>
      </div>

      <GlassCard style={{ padding: 24, marginBottom: 24 }}>
        {lastResult && (
          <Alert
            type={lastResult.type}
            message={lastResult.title}
            description={lastResult.description}
            showIcon
            closable
            onClose={() => setLastResult(null)}
            style={{ marginBottom: 20 }}
          />
        )}

        <Form
          form={form}
          layout="vertical"
          onFinish={handleSend}
          requiredMark={false}
          initialValues={{
            templateName: "hello_world",
            language: "en_US",
          }}
        >
          <Form.Item
            name="to"
            label="Recipient Phone Number"
            rules={[
              { required: true, message: "Please enter a recipient phone number" },
              {
                pattern: /^\+?[1-9]\d{6,14}$/,
                message: "Enter a valid phone number in E.164 format (e.g. +919014683627)",
              },
            ]}
            extra="Include country code in E.164 format (e.g. +919014683627 or +15551234567)"
          >
            <Input
              prefix={<Phone size={15} style={{ opacity: 0.55 }} />}
              placeholder="+919014683627"
              size="large"
              disabled={sending}
            />
          </Form.Item>

          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16 }}>
            <Form.Item
              name="templateName"
              label="Template Name"
              rules={[{ required: true, message: "Please enter a template name" }]}
              extra="Approved Meta template name (e.g. hello_world)"
            >
              <Input placeholder="hello_world" size="large" disabled={sending} />
            </Form.Item>

            <Form.Item
              name="language"
              label="Language Code"
              rules={[{ required: true, message: "Required" }]}
            >
              <Input placeholder="en_US" size="large" disabled={sending} />
            </Form.Item>
          </div>

          <Form.Item
            name="text"
            label="Body Parameter (Optional)"
            extra="Leave blank for templates without variables (like hello_world), or enter text for {{1}}."
          >
            <TextArea
              rows={4}
              placeholder="Optional text for template {{1}} parameter..."
              showCount
              maxLength={4096}
              disabled={sending}
            />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              loading={sending}
              icon={<Send size={16} />}
            >
              {sending ? "Sending..." : "Send Message"}
            </Button>
          </Form.Item>
        </Form>
      </GlassCard>

      {history.length > 0 && (
        <GlassCard style={{ padding: 20 }}>
          <Title level={5} style={{ marginTop: 0, marginBottom: 14 }}>
            Recent Sent Messages (This Session)
          </Title>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {history.map((item, idx) => (
              <div
                key={`${item.id}-${idx}`}
                style={{
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: "1px solid var(--border, rgba(148, 163, 184, 0.2))",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <Text strong>{item.to}</Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {item.timestamp}
                    </Text>
                  </div>
                  <Text style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                    {item.text}
                  </Text>
                  {item.detail && (
                    <div style={{ marginTop: 4 }}>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {item.detail}
                      </Text>
                    </div>
                  )}
                </div>
                <Tag
                  color={item.status === "sent" ? "success" : "error"}
                  icon={
                    item.status === "sent" ? (
                      <CheckCircle2 size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />
                    ) : (
                      <AlertCircle size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />
                    )
                  }
                >
                  {item.status === "sent" ? "Sent" : "Failed"}
                </Tag>
              </div>
            ))}
          </div>
        </GlassCard>
      )}
    </div>
  );
}
