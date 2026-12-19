"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Card,
  Input,
  Select,
  Button,
  Table,
  Tag,
  Typography,
  Tabs,
  Space,
  Row,
  Col,
  message as antMessage,
} from "antd";
import {
  FileText,
  Send,
  RefreshCw,
  GripVertical,
  Trash2,
  Plus,
  Smartphone,
} from "lucide-react";

const { Title, Text } = Typography;
const { TextArea } = Input;

type BlockType = "HEADER" | "BODY" | "FOOTER" | "BUTTON";

interface TemplateBlock {
  id: string;
  type: BlockType;
  text: string;
}

interface MetaTemplate {
  id: string;
  name: string;
  status: string;
  category: string;
  language: string;
  components?: Array<{ type: string; text?: string }>;
}

const statusColors: Record<string, string> = {
  APPROVED: "success",
  PENDING: "processing",
  REJECTED: "error",
  PAUSED: "warning",
};

const PALETTE_ITEMS: Array<{ type: BlockType; label: string; defaultText: string }> = [
  { type: "HEADER", label: "Header Text", defaultText: "Important School Notice" },
  { type: "BODY", label: "Body Message", defaultText: "Hello {{1}}, please note that..." },
  { type: "FOOTER", label: "Footer Note", defaultText: "GAYATHRI School Admin" },
  { type: "BUTTON", label: "Quick Reply Button", defaultText: "Acknowledge" },
];

export default function TemplatesPage() {
  const [activeTab, setActiveTab] = useState("create");
  const [templates, setTemplates] = useState<MetaTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Builder state
  const [name, setName] = useState("");
  const [category, setCategory] = useState("UTILITY");
  const [language, setLanguage] = useState("en_US");
  const [blocks, setBlocks] = useState<TemplateBlock[]>([
    { id: "b_header", type: "HEADER", text: "Urgent Notice" },
    { id: "b_body", type: "BODY", text: "Hello {{1}}, this is an important update from GAYATHRI." },
    { id: "b_footer", type: "FOOTER", text: "Reply STOP to opt out" },
  ]);
  const [draggedPaletteType, setDraggedPaletteType] = useState<BlockType | null>(null);
  const [draggedBlockIdx, setDraggedBlockIdx] = useState<number | null>(null);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/templates");
      const data = await res.json();
      if (data.success) {
        setTemplates(data.templates || []);
      }
    } catch {
      antMessage.error("Failed to load templates");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const addBlock = (type: BlockType) => {
    const preset = PALETTE_ITEMS.find((p) => p.type === type);
    setBlocks((prev) => [
      ...prev,
      {
        id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type,
        text: preset?.defaultText || "",
      },
    ]);
  };

  const updateBlockText = (id: string, text: string) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, text } : b)));
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const handleDropOnCanvas = (e: React.DragEvent) => {
    e.preventDefault();
    if (draggedPaletteType) {
      addBlock(draggedPaletteType);
      setDraggedPaletteType(null);
    }
  };

  const handleDropOnBlock = (targetIdx: number) => {
    if (draggedBlockIdx === null || draggedBlockIdx === targetIdx) return;
    setBlocks((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(draggedBlockIdx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
    setDraggedBlockIdx(null);
  };

  const handleSubmit = async () => {
    const headerText = blocks.find((b) => b.type === "HEADER")?.text || "";
    const bodyText = blocks
      .filter((b) => b.type === "BODY")
      .map((b) => b.text)
      .join("\n");
    const footerText = blocks.find((b) => b.type === "FOOTER")?.text || "";

    if (!name.trim() || !bodyText.trim()) {
      antMessage.error("Template name and at least one Body block are required");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          category,
          language,
          headerText,
          bodyText,
          footerText,
        }),
      });
      const data = await res.json();
      if (data.success) {
        antMessage.success("Template submitted to Meta for approval!");
        setName("");
        setActiveTab("list");
        fetchTemplates();
      } else {
        antMessage.error(data.error || "Failed to submit template");
      }
    } catch {
      antMessage.error("Failed to submit template");
    } finally {
      setSubmitting(false);
    }
  };

  const headerBlock = blocks.find((b) => b.type === "HEADER");
  const bodyBlocks = blocks.filter((b) => b.type === "BODY");
  const footerBlock = blocks.find((b) => b.type === "FOOTER");
  const buttonBlocks = blocks.filter((b) => b.type === "BUTTON");

  const columns = [
    { title: "Name", dataIndex: "name", key: "name" },
    { title: "Category", dataIndex: "category", key: "category" },
    { title: "Language", dataIndex: "language", key: "language" },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status: string) => (
        <Tag color={statusColors[status] || "default"}>{status}</Tag>
      ),
    },
    {
      title: "Body",
      key: "body",
      render: (_: any, record: MetaTemplate) => {
        const body = record.components?.find((c) => c.type === "BODY")?.text;
        return (
          <Text ellipsis style={{ maxWidth: 360 }}>
            {body || "-"}
          </Text>
        );
      },
    },
  ];

  return (
    <div style={{ padding: "16px", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <FileText size={20} color="#10b981" />
        <Title level={4} style={{ margin: 0 }}>
          Message Templates
        </Title>
        <Text type="secondary" style={{ fontSize: 13 }}>
          — Drag &amp; drop blocks to design your template with live mobile preview
        </Text>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        size="small"
        items={[
          {
            key: "create",
            label: "Drag & Drop Builder",
            children: (
              <Row gutter={16}>
                <Col xs={24} lg={15}>
                  <Card size="small" style={{ marginBottom: 12 }}>
                    <Space wrap style={{ width: "100%", marginBottom: 12 }}>
                      <Input
                        size="small"
                        style={{ width: 220 }}
                        placeholder="template_name_here"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                      <Select
                        size="small"
                        style={{ width: 150 }}
                        value={category}
                        onChange={setCategory}
                        options={[
                          { value: "UTILITY", label: "UTILITY" },
                          { value: "MARKETING", label: "MARKETING" },
                          { value: "AUTHENTICATION", label: "AUTHENTICATION" },
                        ]}
                      />
                      <Select
                        size="small"
                        style={{ width: 140 }}
                        value={language}
                        onChange={setLanguage}
                        options={[
                          { value: "en_US", label: "English (en_US)" },
                          { value: "en", label: "English (en)" },
                          { value: "hi", label: "Hindi (hi)" },
                        ]}
                      />
                    </Space>

                    {/* Draggable Palette */}
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        flexWrap: "wrap",
                        padding: "8px 10px",
                        background: "rgba(16, 185, 129, 0.06)",
                        borderRadius: 8,
                        border: "1px dashed #10b981",
                        marginBottom: 12,
                      }}
                    >
                      <Text strong style={{ fontSize: 12, alignSelf: "center", marginRight: 4 }}>
                        Drag or click to add:
                      </Text>
                      {PALETTE_ITEMS.map((item) => (
                        <Button
                          key={item.type}
                          size="small"
                          draggable
                          onDragStart={() => setDraggedPaletteType(item.type)}
                          onClick={() => addBlock(item.type)}
                          icon={<Plus size={12} />}
                        >
                          {item.label}
                        </Button>
                      ))}
                    </div>

                    {/* Drop Canvas */}
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={handleDropOnCanvas}
                      style={{
                        minHeight: 220,
                        padding: 10,
                        borderRadius: 8,
                        border: "1px dashed #cbd5e1",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      {blocks.map((block, idx) => (
                        <div
                          key={block.id}
                          draggable
                          onDragStart={() => setDraggedBlockIdx(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropOnBlock(idx)}
                          style={{
                            padding: 8,
                            borderRadius: 6,
                            border: "1px solid #e2e8f0",
                            background: "#ffffff",
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 8,
                          }}
                        >
                          <GripVertical size={16} color="#94a3b8" style={{ cursor: "grab", marginTop: 4 }} />
                          <div style={{ flex: 1 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                              <Tag color="green" style={{ fontSize: 11 }}>{block.type}</Tag>
                              <Button
                                type="text"
                                size="small"
                                danger
                                icon={<Trash2 size={13} />}
                                onClick={() => removeBlock(block.id)}
                              />
                            </div>
                            {block.type === "BODY" ? (
                              <TextArea
                                size="small"
                                rows={2}
                                value={block.text}
                                onChange={(e) => updateBlockText(block.id, e.target.value)}
                              />
                            ) : (
                              <Input
                                size="small"
                                value={block.text}
                                onChange={(e) => updateBlockText(block.id, e.target.value)}
                              />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div style={{ marginTop: 12 }}>
                      <Button
                        type="primary"
                        loading={submitting}
                        icon={<Send size={14} />}
                        onClick={handleSubmit}
                      >
                        Submit for Meta Approval
                      </Button>
                    </div>
                  </Card>
                </Col>

                {/* Live Mobile Preview */}
                <Col xs={24} lg={9}>
                  <Card
                    size="small"
                    title={
                      <Space size={6}>
                        <Smartphone size={15} />
                        <span>Mobile Preview</span>
                      </Space>
                    }
                  >
                    <div
                      style={{
                        width: 290,
                        margin: "0 auto",
                        borderRadius: 28,
                        border: "8px solid #1e293b",
                        overflow: "hidden",
                        background: "#efeae2",
                        boxShadow: "0 10px 25px rgba(0,0,0,0.15)",
                      }}
                    >
                      {/* WhatsApp Top Bar */}
                      <div
                        style={{
                          background: "#075e54",
                          color: "#fff",
                          padding: "10px 14px",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: "50%",
                            background: "#25d366",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: 700,
                            fontSize: 12,
                          }}
                        >
                          G
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>GAYATHRI</div>
                          <div style={{ fontSize: 10, opacity: 0.85 }}>Official Business Account</div>
                        </div>
                      </div>

                      {/* Chat Area */}
                      <div style={{ padding: 12, minHeight: 300 }}>
                        <div
                          style={{
                            background: "#ffffff",
                            borderRadius: 10,
                            padding: "10px 12px",
                            boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
                          }}
                        >
                          {headerBlock && (
                            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6, color: "#111827" }}>
                              {headerBlock.text}
                            </div>
                          )}
                          {bodyBlocks.map((b) => (
                            <div
                              key={b.id}
                              style={{
                                fontSize: 13,
                                color: "#1f2937",
                                whiteSpace: "pre-wrap",
                                marginBottom: 6,
                                lineHeight: 1.4,
                              }}
                            >
                              {b.text.replace(/\{\{1\}\}/g, "Parent")}
                            </div>
                          ))}
                          {footerBlock && (
                            <div style={{ fontSize: 11, color: "#6b7280", marginTop: 4 }}>
                              {footerBlock.text}
                            </div>
                          )}
                          <div style={{ fontSize: 10, color: "#9ca3af", textAlign: "right", marginTop: 4 }}>
                            12:00 PM ✓✓
                          </div>
                        </div>

                        {buttonBlocks.map((btn) => (
                          <div
                            key={btn.id}
                            style={{
                              marginTop: 6,
                              background: "#ffffff",
                              borderRadius: 8,
                              padding: "8px",
                              textAlign: "center",
                              color: "#0284c7",
                              fontWeight: 600,
                              fontSize: 12,
                              boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
                            }}
                          >
                            {btn.text}
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>
                </Col>
              </Row>
            ),
          },
          {
            key: "list",
            label: "Meta Templates & Status",
            children: (
              <Card
                size="small"
                title="Submitted Templates"
                extra={
                  <Button
                    size="small"
                    icon={<RefreshCw size={13} />}
                    onClick={fetchTemplates}
                    loading={loading}
                  >
                    Refresh
                  </Button>
                }
              >
                <Table
                  size="small"
                  rowKey="id"
                  loading={loading}
                  columns={columns}
                  dataSource={templates}
                  pagination={{ pageSize: 10 }}
                />
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
