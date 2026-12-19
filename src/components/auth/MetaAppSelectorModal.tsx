"use client";

import React, { useEffect, useState } from "react";
import { Modal, Spin, Alert, Empty, Tag } from "antd";
import { AppWindow, CheckCircle2, ExternalLink, RefreshCw } from "lucide-react";

export interface MetaAppItem {
  id: string;
  name: string;
  link?: string;
  isActive?: boolean;
}

interface MetaAppSelectorModalProps {
  open: boolean;
  onSelect: (app: MetaAppItem) => void;
  onCancel?: () => void;
  closable?: boolean;
  title?: string;
}

export function MetaAppSelectorModal({
  open,
  onSelect,
  onCancel,
  closable = true,
  title = "Select Meta App to Manage",
}: MetaAppSelectorModalProps) {
  const [apps, setApps] = useState<MetaAppItem[]>([]);
  const [activeAppId, setActiveAppId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchApps = async (refresh = false) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/subscribed-apps${refresh ? "?refresh=true" : ""}`);
      const json = await res.json();
      console.log("[Meta API] /api/subscribed-apps response:", json);
      if (res.ok && json.success) {
        setApps(json.data?.apps || []);
        setActiveAppId(json.data?.activeAppId || "");
      } else {
        setError(json.error?.message || "Failed to fetch Meta apps.");
      }
    } catch {
      setError("Network error while fetching Meta apps.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      fetchApps(true);
    }
  }, [open]);

  const handleSelect = (app: MetaAppItem) => {
    try {
      document.cookie = `active_project_id=${encodeURIComponent(app.id)}; path=/; max-age=${3600 * 24 * 7}; SameSite=Lax`;
      localStorage.setItem("wa_active_app_id", app.id);
      localStorage.setItem("wa_active_app_name", app.name);
    } catch {}
    onSelect(app);
  };

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      closable={closable}
      maskClosable={closable}
      footer={null}
      centered
      width={520}
      title={
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingRight: closable ? 28 : 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
            <AppWindow size={18} color="#075E54" />
            {title}
          </span>
          <button
            type="button"
            onClick={() => fetchApps(true)}
            disabled={loading}
            title="Refresh from Meta API"
            style={{
              background: "transparent",
              border: "none",
              cursor: loading ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 12,
              color: "#6B7280",
            }}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      }
    >
      <p style={{ color: "#6B7280", fontSize: 13, marginBottom: 16 }}>
        Choose which WhatsApp Business / Meta App you want to manage in this session.
      </p>

      {error && (
        <Alert
          type="error"
          message={error}
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      {!activeAppId && !loading && (
        <Alert
          type="warning"
          showIcon
          message="No project selected. Please choose a project to manage."
          style={{ marginBottom: 16 }}
        />
      )}

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "36px 0" }}>
          <Spin size="large" />
        </div>
      ) : apps.length === 0 ? (
        <Empty
          description="No Meta apps found for this WhatsApp Business Account."
          style={{ padding: "24px 0" }}
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 360, overflowY: "auto" }}>
          {apps.map((app) => {
            const isSelected = Boolean(activeAppId && (app.id === activeAppId || app.isActive));
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => handleSelect(app)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: isSelected ? "1.5px solid #075E54" : "1px solid #E5E7EB",
                  background: isSelected ? "rgba(7, 94, 84, 0.06)" : "#FFFFFF",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.15s ease",
                  width: "100%",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 14, color: "#111827" }}>
                      {app.name}
                    </span>
                    {isSelected && (
                      <Tag color="green" style={{ margin: 0, fontSize: 11 }}>
                        Active
                      </Tag>
                    )}
                  </div>
                  <span style={{ fontSize: 12, color: "#6B7280", fontFamily: "monospace" }}>
                    App ID: {app.id}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {app.link && (
                    <a
                      href={app.link}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      style={{ color: "#9CA3AF", display: "flex", alignItems: "center" }}
                      title="Open in Meta Developers"
                    >
                      <ExternalLink size={14} />
                    </a>
                  )}
                  <CheckCircle2 size={18} color={isSelected ? "#075E54" : "#D1D5DB"} />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
