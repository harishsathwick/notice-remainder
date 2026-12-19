"use client";

import React, { useEffect, useState } from "react";
import { Form, Input, Button, Card, Tag, message, Spin } from "antd";
import { ShieldCheck, CheckCircle2, RefreshCw } from "lucide-react";

interface WabaAccount {
  wabaId: string;
  accountName: string;
  healthStatus?: string;
  phoneNumbersCount?: number;
}

export default function WabaConfigurationPage() {
  const [form] = Form.useForm();
  const [accounts, setAccounts] = useState<WabaAccount[]>([]);
  const [activeWabaId, setActiveWabaId] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadAccounts = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/me");
      const json = await res.json();
      if (json.success && json.data) {
        setAccounts(json.data.accounts || []);
        setActiveWabaId(json.data.activeWabaId || "");
      }
    } catch {
      message.error("Failed to load WABA accounts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, []);

  const handleSubmit = async (values: {
    accountName: string;
    wabaId: string;
    accessToken: string;
    appSecret?: string;
    webhookVerifyToken?: string;
  }) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/waba-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (json.success) {
        message.success("WABA credentials saved to WA_ACCOUNT_CREDENTIALS");
        form.resetFields();
        await loadAccounts();
      } else {
        message.error(json.error?.message || "Failed to save WABA configuration");
      }
    } catch {
      message.error("Network error while saving WABA configuration");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ padding: 24, maxWidth: 960, margin: "0 auto", display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={22} color="#25D366" />
            WABA Configuration
          </h1>
          <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: 13 }}>
            Add or update WhatsApp Business Account credentials stored encrypted in WA_ACCOUNT_CREDENTIALS.
          </p>
        </div>
        <Button icon={<RefreshCw size={14} />} onClick={loadAccounts} loading={loading}>
          Refresh
        </Button>
      </div>

      <Card title="Connected WABA Accounts" size="small">
        {loading ? (
          <div style={{ padding: 24, textAlign: "center" }}>
            <Spin />
          </div>
        ) : accounts.length === 0 ? (
          <div style={{ color: "var(--muted)", fontSize: 13 }}>No WABA accounts connected yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {accounts.map((acc) => (
              <div
                key={acc.wabaId}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 14px",
                  borderRadius: 10,
                  border: "1px solid var(--stroke)",
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
                    {acc.accountName}
                    {acc.wabaId === activeWabaId && (
                      <Tag color="green" icon={<CheckCircle2 size={11} style={{ marginRight: 4 }} />}>
                        Active
                      </Tag>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>WABA ID: {acc.wabaId}</div>
                </div>
                <Button
                  size="small"
                  onClick={() =>
                    form.setFieldsValue({
                      accountName: acc.accountName,
                      wabaId: acc.wabaId,
                    })
                  }
                >
                  Edit Credentials
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Add / Update WABA Credentials">
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item
            name="accountName"
            label="Account Display Name"
            rules={[{ required: true, message: "Please enter an account name" }]}
          >
            <Input placeholder="e.g. Primary WhatsApp Account" />
          </Form.Item>

          <Form.Item
            name="wabaId"
            label="Meta WhatsApp Business Account ID (WABA ID)"
            rules={[{ required: true, message: "Please enter your Meta WABA ID" }]}
          >
            <Input placeholder="e.g. 1847118983154024" />
          </Form.Item>

          <Form.Item
            name="accessToken"
            label="System User Access Token"
            rules={[{ required: true, message: "Please provide your Meta Access Token" }]}
            extra="Encrypted with AES-256-GCM before storing in WA_ACCOUNT_CREDENTIALS."
          >
            <Input.Password placeholder="EAAG..." />
          </Form.Item>

          <Form.Item
            name="appSecret"
            label="Meta App Secret (Optional)"
            extra="Used for HMAC-SHA256 signature and appsecret_proof verification."
          >
            <Input.Password placeholder="Meta App Secret" />
          </Form.Item>

          <Form.Item name="webhookVerifyToken" label="Webhook Verify Token (Optional)">
            <Input placeholder="Custom verify token" />
          </Form.Item>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <Button onClick={() => form.resetFields()}>Clear</Button>
            <Button type="primary" htmlType="submit" loading={submitting}>
              Save WABA Configuration
            </Button>
          </div>
        </Form>
      </Card>
    </div>
  );
}
