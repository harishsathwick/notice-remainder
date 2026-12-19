"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Card,
  Form,
  Input,
  Button,
  Select,
  Table,
  Tag,
  Typography,
  Space,
  Statistic,
  Row,
  Col,
  Tabs,
  DatePicker,
  Switch,
  message as antMessage,
} from "antd";
import { AlertCircle, Send, RefreshCw, Download, RotateCcw } from "lucide-react";

const { Title, Text } = Typography;
const { TextArea } = Input;

interface UrgentNotice {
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

interface NoticeRecipient {
  id: string;
  notice_id: string;
  phone: string;
  contact_name: string;
  store_name: string;
  status: "queued" | "sent" | "delivered" | "failed";
  error_message?: string | null;
  sent_at: string;
}

const statusColors: Record<string, string> = {
  queued: "default",
  sent: "processing",
  delivered: "success",
  failed: "error",
};

export default function UrgentNoticePage() {
  const [form] = Form.useForm();
  const [activeTab, setActiveTab] = useState<string>("send");
  const [notices, setNotices] = useState<UrgentNotice[]>([]);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string>("");
  const [recipients, setRecipients] = useState<NoticeRecipient[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("ALL");
  const [classContacts, setClassContacts] = useState<
    Array<{ student_id: string; student_name: string; class_name: string; section_name: string; phone: string }>
  >([]);
  const [selectedPhones, setSelectedPhones] = useState<string[]>([]);
  const [approvedTemplates, setApprovedTemplates] = useState<Array<{ name: string; language: string }>>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [scheduledAt, setScheduledAt] = useState<string | null>(null);
  const [onlyUndelivered, setOnlyUndelivered] = useState(false);

  const fetchNotices = useCallback(async (noticeId?: string) => {
    setLoading(true);
    try {
      const url = noticeId
        ? `/api/urgent-notice?noticeId=${encodeURIComponent(noticeId)}`
        : "/api/urgent-notice";
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        const list: UrgentNotice[] = data.notices || [];
        setNotices(list);
        if (!noticeId && list.length > 0) {
          setSelectedNoticeId(list[0].id);
        } else if (noticeId) {
          setRecipients(data.recipients || []);
        }
      }
    } catch {
      antMessage.error("Failed to load urgent notices");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotices();
    fetch("/api/classes")
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setClasses(d.classes || []);
      })
      .catch(() => {});
    fetch("/api/templates")
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setApprovedTemplates(
            (d.templates || []).filter((t: any) => t.status === "APPROVED")
          );
        }
      })
      .catch(() => {});
  }, [fetchNotices]);

  useEffect(() => {
    fetch(`/api/classes?classId=${encodeURIComponent(selectedClassId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setClassContacts(d.contacts || []);
          setSelectedPhones([]);
        }
      })
      .catch(() => {});
  }, [selectedClassId]);

  useEffect(() => {
    if (selectedNoticeId) {
      fetchNotices(selectedNoticeId);
    }
  }, [selectedNoticeId, fetchNotices]);

  const handleSendNotice = async (values: { title: string; message: string }) => {
    setSending(true);
    try {
      const payload = {
        ...values,
        classId: selectedClassId,
        phones: selectedPhones,
        templateName: selectedTemplate || undefined,
        scheduledAt: scheduledAt || undefined,
      };
      console.log("[UrgentNotice] Request payload:", payload);

      const res = await fetch("/api/urgent-notice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      console.log("[UrgentNotice] Response:", { status: res.status, ok: res.ok, data });
      if (data.success) {
        antMessage.success(
          `Urgent notice dispatched to ${data.notice.total_recipients} store contact(s)`
        );
        form.resetFields();
        setSelectedNoticeId(data.notice.id);
        setRecipients(data.recipients || []);
        setActiveTab("status");
        fetchNotices(data.notice.id);
      } else {
        antMessage.error(data.error || "Failed to send urgent notice");
      }
    } catch {
      antMessage.error("Failed to send urgent notice");
    } finally {
      setSending(false);
    }
  };

  const selectedNotice = notices.find((n) => n.id === selectedNoticeId);

  const columns = [
    { title: "Contact Name", dataIndex: "contact_name", key: "contact_name" },
    { title: "Store", dataIndex: "store_name", key: "store_name" },
    { title: "Phone", dataIndex: "phone", key: "phone" },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status: string) => (
        <Tag color={statusColors[status] || "default"}>{status.toUpperCase()}</Tag>
      ),
    },
    {
      title: "Sent At",
      dataIndex: "sent_at",
      key: "sent_at",
      render: (val: string) => (val ? new Date(val).toLocaleString() : "-"),
    },
    {
      title: "Error",
      dataIndex: "error_message",
      key: "error_message",
      render: (val: string | null) => val || "-",
    },
  ];

  return (
    <div style={{ padding: "12px 16px", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <AlertCircle size={20} color="#ef4444" />
        <Title level={4} style={{ margin: 0 }}>
          Urgent Notice
        </Title>
        <Text type="secondary" style={{ fontSize: 13 }}>
          — Broadcast to all store contacts &amp; track notice-wise delivery
        </Text>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        size="small"
        items={[
          {
            key: "send",
            label: "Send Notice",
            children: (
              <Card size="small">
                <Form form={form} layout="vertical" onFinish={handleSendNotice} size="small">
                  <Row gutter={12}>
                    <Col xs={24} md={10}>
                      <Form.Item label="Select Class" style={{ marginBottom: 10 }}>
                        <Select
                          value={selectedClassId}
                          onChange={(val) => setSelectedClassId(val)}
                          options={[
                            { value: "ALL", label: "All Classes" },
                            ...classes.map((c) => ({ value: c.id, label: c.name })),
                          ]}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={14}>
                      <Form.Item
                        label={`Select Contacts (${classContacts.length} found — leave empty to send to all)`}
                        style={{ marginBottom: 10 }}
                      >
                        <Select
                          mode="multiple"
                          allowClear
                          placeholder="All contacts in selected class"
                          value={selectedPhones}
                          onChange={(vals) => setSelectedPhones(vals)}
                          options={classContacts.map((c) => ({
                            value: `${c.student_id}::${c.phone}`,
                            label: `${c.student_name} (${c.class_name} - ${c.section_name})`,
                          }))}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={12}>
                    <Col xs={24} md={12}>
                      <Form.Item label="Approved Template (Optional)" style={{ marginBottom: 10 }}>
                        <Select
                          allowClear
                          placeholder="Plain text (or pick an APPROVED Meta template)"
                          value={selectedTemplate || undefined}
                          onChange={(val) => setSelectedTemplate(val || "")}
                          options={approvedTemplates.map((t) => ({
                            value: t.name,
                            label: `${t.name} (${t.language})`,
                          }))}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item label="Schedule For Later (Optional)" style={{ marginBottom: 10 }}>
                        <DatePicker
                          showTime
                          style={{ width: "100%" }}
                          onChange={(val) => setScheduledAt(val ? val.toISOString() : null)}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item
                    name="title"
                    label="Notice Title"
                    style={{ marginBottom: 10 }}
                    rules={[{ required: true, message: "Please enter a notice title" }]}
                  >
                    <Input placeholder="e.g., System Maintenance / Urgent Store Update" />
                  </Form.Item>
                  <Form.Item
                    name="message"
                    label="Notice Message"
                    style={{ marginBottom: 12 }}
                    rules={[{ required: true, message: "Please enter the notice message" }]}
                  >
                    <TextArea rows={3} placeholder="Enter the urgent notice message..." />
                  </Form.Item>
                  <Button
                    type="primary"
                    danger
                    htmlType="submit"
                    loading={sending}
                    icon={<Send size={14} />}
                  >
                    Send Urgent Notice
                  </Button>
                </Form>
              </Card>
            ),
          },
          {
            key: "status",
            label: "Notice-Wise Data",
            children: (
              <Card
                size="small"
                title="Delivery Status"
                extra={
                  <Space size="small" wrap>
                    <Space size={4}>
                      <Text style={{ fontSize: 12 }}>Undelivered only:</Text>
                      <Switch
                        size="small"
                        checked={onlyUndelivered}
                        onChange={(v) => setOnlyUndelivered(v)}
                      />
                    </Space>
                    <Select
                      size="small"
                      style={{ width: 240 }}
                      placeholder="Select a notice"
                      value={selectedNoticeId || undefined}
                      onChange={(val) => setSelectedNoticeId(val)}
                      options={notices.map((n) => ({
                        value: n.id,
                        label: `${n.title} (${new Date(n.created_at).toLocaleDateString()})`,
                      }))}
                    />
                    <Button
                      size="small"
                      icon={<Download size={13} />}
                      onClick={() => {
                        const rows = (onlyUndelivered
                          ? recipients.filter((r) => r.status !== "delivered")
                          : recipients
                        ).map((r) => [r.contact_name, r.store_name, r.phone, r.status, r.sent_at, r.error_message || ""].join(","));
                        const csv = ["Contact,Class,Phone,Status,SentAt,Error", ...rows].join("\n");
                        const blob = new Blob([csv], { type: "text/csv" });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `notice-${selectedNoticeId || "report"}.csv`;
                        a.click();
                      }}
                    >
                      Export CSV
                    </Button>
                    <Button
                      size="small"
                      icon={<RefreshCw size={13} />}
                      onClick={() => fetchNotices(selectedNoticeId)}
                      loading={loading}
                    >
                      Refresh
                    </Button>
                  </Space>
                }
              >
                {selectedNotice && (
                  <Row gutter={12} style={{ marginBottom: 12 }}>
                    <Col span={6}>
                      <Statistic title="Total Contacts" value={selectedNotice.total_recipients} />
                    </Col>
                    <Col span={6}>
                      <Statistic title="Sent" value={selectedNotice.sent_count} />
                    </Col>
                    <Col span={6}>
                      <Statistic title="Delivered" value={selectedNotice.delivered_count} />
                    </Col>
                    <Col span={6}>
                      <Statistic title="Failed" value={selectedNotice.failed_count} />
                    </Col>
                  </Row>
                )}

                <Table
                  size="small"
                  rowKey="id"
                  loading={loading}
                  columns={columns}
                  dataSource={
                    onlyUndelivered
                      ? recipients.filter((r) => r.status !== "delivered")
                      : recipients
                  }
                  pagination={{ pageSize: 10 }}
                  locale={{ emptyText: "Select a notice to view recipient delivery statuses" }}
                />
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
