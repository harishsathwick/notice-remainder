"use client";

import React, { useEffect, useState } from "react";
import {
  Bot,
  Activity,
  Radio,
  Send,
  PhoneCall,
  Plus,
  PlayCircle,
  ExternalLink,
  Pencil,
  CheckCircle2,
  Clock,
  Sparkles,
  Zap,
  ShieldCheck,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import { Tag, Tooltip as AntTooltip } from "antd";
import Link from "next/link";
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import styles from "./overview.module.css";

interface AgentMetricSummary {
  totalAgents: number;
  publishedAgents: number;
  draftAgents: number;
  totalRuns: number;
  completedRuns: number;
  successRate: number;
  activeTriggers: number;
}

interface PublishedAgentItem {
  id: string;
  name: string;
  status: string;
  triggerType: string;
  triggerValue: string | null;
  version: number;
  updatedAt: string;
}

interface RecentRunItem {
  id: string;
  workflowId: string;
  workflowName: string;
  customerPhone: string;
  status: string;
  stepCount: number;
  createdAt: string;
}

interface EnrichedProject {
  projectId: string;
  name: string;
  slug: string;
  wabaId: string;
  status: string;
  phoneNumbersCount: number;
  deliveryCount: number;
  messageCount: number;
  assignedNumbers: Array<{
    phoneNumberId: string;
    displayPhoneNumber: string;
    verifiedName: string;
    status: string;
    qualityRating: string;
  }>;
}

interface OverviewData {
  agentMetrics?: AgentMetricSummary;
  publishedAgents?: PublishedAgentItem[];
  recentRuns?: RecentRunItem[];
  kpis: {
    serverRequests: number;
    userRequests: number;
    inboundWebhookMessages: number;
    activePhoneNumbers: number;
    subscribedApps: number;
    totalDeliveries: number;
    totalMessages: number;
    failedRequests?: number;
  };
  deliveryBreakdown: Array<{ name: string; value: number; color: string }>;
  projectActivity: Array<{ name: string; slug: string; phoneCount: number; deliveryCount: number }>;
  projects: EnrichedProject[];
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData>({
    kpis: {
      serverRequests: 0,
      userRequests: 0,
      inboundWebhookMessages: 0,
      activePhoneNumbers: 0,
      subscribedApps: 0,
      totalDeliveries: 0,
      totalMessages: 0,
      failedRequests: 0,
    },
    deliveryBreakdown: [],
    projectActivity: [],
    projects: [],
  });
  const [loading, setLoading] = useState(true);

  const loadOverview = () => {
    setLoading(true);
    fetch("/api/v1/overview")
      .then((res) => res.json())
      .then((res) => {
        if (res.success && res.data) {
          setData(res.data);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const agentMetrics = data.agentMetrics || {
    totalAgents: 0,
    publishedAgents: 0,
    draftAgents: 0,
    totalRuns: 0,
    completedRuns: 0,
    successRate: 100,
    activeTriggers: 0,
  };

  const publishedAgents = data.publishedAgents || [];
  const recentRuns = data.recentRuns || [];

  // Executive Senior-Developer KPIs
  const seniorKpis = [
    {
      title: "Active AI Agents",
      value: String(agentMetrics.publishedAgents),
      badge: agentMetrics.publishedAgents > 0 ? "Live on WhatsApp" : "Draft Mode",
      badgeColor: agentMetrics.publishedAgents > 0 ? "#10B981" : "#F59E0B",
      description: `${agentMetrics.totalAgents} Total Workflow${agentMetrics.totalAgents === 1 ? "" : "s"} (${agentMetrics.draftAgents} Draft)`,
      href: "/workflows",
      icon: <Bot size={20} color="#10B981" />,
    },
    {
      title: "Agent Execution Runs",
      value: String(agentMetrics.totalRuns),
      badge: `${agentMetrics.successRate}% Success`,
      badgeColor: "#6366F1",
      description: `${agentMetrics.completedRuns} Completed • ${agentMetrics.totalRuns - agentMetrics.completedRuns} In-flight`,
      href: "/workflows",
      icon: <Activity size={20} color="#6366F1" />,
    },
    {
      title: "Active Trigger Rules",
      value: String(agentMetrics.activeTriggers),
      badge: "Instant Routing",
      badgeColor: "#0EA5E9",
      description: "Keyword & intent dispatch rules",
      href: "/workflows",
      icon: <Radio size={20} color="#0EA5E9" />,
    },
    {
      title: "Total Message Volume",
      value: String(data.kpis?.totalMessages || 0),
      badge: "Meta Cloud API",
      badgeColor: "#059669",
      description: `${data.kpis?.totalDeliveries || 0} Webhooks Delivered`,
      href: "/phone-numbers",
      icon: <Send size={20} color="#059669" />,
    },
  ];

  const totalTraffic = data.deliveryBreakdown?.reduce((sum, item) => sum + (item.value || 0), 0) || 0;

  return (
    <div className={styles.container}>
      {/* Top Operations Header */}
      <div className={`glass-strong ${styles.banner}`}>
        <div className={styles.bannerLeft}>
          <div className={styles.bannerHeading}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "3px 10px",
                borderRadius: 9999,
                background: "rgba(16, 185, 129, 0.15)",
                border: "1px solid rgba(16, 185, 129, 0.3)",
                color: "#10B981",
                fontSize: 11,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.5px",
              }}
            >
              <Zap size={12} />
              Meta Cloud API v25.0
            </span>
            <h2 className={styles.bannerTitle}>Agent Studio & Execution Engine</h2>
          </div>
          <p className={styles.bannerDesc}>
            Autonomous conversational agent orchestration, instant trigger keywords, and real-time execution telemetry.
          </p>
        </div>
        <div className={styles.bannerActions}>
          <Link href="/workflows" className="btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Plus size={15} />
            <span>Create Agent</span>
          </Link>
          <Link href="/workflow" className="btn-secondary" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <PlayCircle size={15} />
            <span>Agent Management</span>
          </Link>
        </div>
      </div>

      {/* Senior Executive KPI Cards Grid */}
      <div className={styles.kpiGrid}>
        {seniorKpis.map((kpi, idx) => (
          <Link key={idx} href={kpi.href} className={styles.kpiLink}>
            <div className={`glass ${styles.kpiCard}`} style={{ position: "relative", overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div className={styles.kpiTitle}>{kpi.title}</div>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: "rgba(255, 255, 255, 0.05)",
                    border: "1px solid var(--stroke)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {kpi.icon}
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 4 }}>
                <div className={styles.kpiValue}>{kpi.value}</div>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 6,
                    background: `${kpi.badgeColor}20`,
                    color: kpi.badgeColor,
                    border: `1px solid ${kpi.badgeColor}40`,
                    whiteSpace: "nowrap",
                  }}
                >
                  {kpi.badge}
                </span>
              </div>

              <div className={styles.kpiDesc}>{kpi.description}</div>
            </div>
          </Link>
        ))}
      </div>



      {/* Traffic Analytics & System Distribution */}
      <div className={styles.chartsGrid}>
        {/* Project Activity Bar Chart */}
        <div className={`glass ${styles.chartCard}`}>
          <div className={styles.chartHeader}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <TrendingUp size={16} color="var(--brand, #10B981)" />
              <h3 className={styles.chartTitle}>Project Telemetry & Deliveries</h3>
            </div>
          </div>
          <div className={styles.chartBody}>
            {data.projectActivity.length === 0 || totalTraffic === 0 ? (
              <div className={styles.dashedPlaceholder}>
                <span>No traffic recorded yet</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.projectActivity} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.08)" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "var(--muted)" }}
                    interval={0}
                    angle={-10}
                    textAnchor="end"
                  />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--glass-strong)",
                      border: "1px solid var(--stroke)",
                      borderRadius: "14px",
                      boxShadow: "var(--shadow)",
                      color: "var(--text)",
                    }}
                  />
                  <Bar dataKey="deliveryCount" name="Count" fill="var(--brand, #10B981)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Traffic Share Pie Chart */}
        <div className={`glass ${styles.chartCard}`}>
          <div className={styles.chartHeader}>
            <h3 className={styles.chartTitle}>Message & Webhook Balance</h3>
          </div>
          <div className={styles.chartBody}>
            {data.deliveryBreakdown.length === 0 || totalTraffic === 0 ? (
              <div className={styles.donutEmptyContainer}>
                <svg width="180" height="180" viewBox="0 0 200 200" className={styles.donutSvg}>
                  <circle
                    cx="100"
                    cy="100"
                    r="75"
                    fill="none"
                    stroke="var(--stroke)"
                    strokeWidth="22"
                    strokeDasharray="6 4"
                    opacity={0.6}
                  />
                </svg>
                <div className={styles.donutCenterLabel}>
                  <span>Standby</span>
                </div>
              </div>
            ) : (
              <div className={styles.donutChartContainer}>
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={data.deliveryBreakdown}
                      cx="50%"
                      cy="50%"
                      innerRadius={65}
                      outerRadius={95}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {data.deliveryBreakdown.map((entry, index) => {
                        const isViolet =
                          entry.name.toLowerCase().includes("inbound") || entry.name.toLowerCase().includes("user");
                        const sliceColor = isViolet ? "#7C3AED" : entry.color || "#10B981";
                        return <Cell key={`cell-${index}`} fill={sliceColor} />;
                      })}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: "var(--glass-strong)",
                        border: "1px solid var(--stroke)",
                        borderRadius: "14px",
                        boxShadow: "var(--shadow)",
                        color: "var(--text)",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
