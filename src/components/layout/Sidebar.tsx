"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tooltip } from "antd";
import {
  LayoutDashboard,
  PhoneCall,
  Webhook,
  KeyRound,
  FolderGit2,
  ChevronLeft,
  ChevronRight,
  Radio,
  X,
  BookOpen,
  AppWindow,
  Sun,
  Moon,
  ShieldAlert,
  ShieldCheck,
  FileText,
  Send,
  Workflow,
  Bot,
  MessageSquare,
  Megaphone,
  Activity,
  AlertCircle,
} from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import styles from "./Sidebar.module.css";

interface NavItem {
  key: string;
  label: string;
  shortLabel: string;
  href: string;
  icon: React.ReactNode;
}

const navItems: NavItem[] = [
  { key: "overview", label: "Overview", shortLabel: "Overview", href: "/overview", icon: <LayoutDashboard size={19} /> },
  { key: "send-message", label: "Send Message", shortLabel: "Send", href: "/send-message", icon: <Send size={19} /> },
  { key: "urgent-notice", label: "Urgent Notice", shortLabel: "Urgent", href: "/urgent-notice", icon: <AlertCircle size={19} /> },
  { key: "templates", label: "Templates", shortLabel: "Templates", href: "/templates", icon: <FileText size={19} /> },
  { key: "workflows", label: "Agent Management", shortLabel: "Agents", href: "/workflows", icon: <Bot size={19} /> },
];

interface SidebarProps {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onProjectLoaded?: () => void;
}

export function Sidebar({
  collapsed: externalCollapsed,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  onProjectLoaded,
}: SidebarProps) {
  const pathname = usePathname();
  const [internalCollapsed, setInternalCollapsed] = useState(true);
  const collapsed = onToggleCollapse !== undefined ? (externalCollapsed ?? true) : internalCollapsed;
  const toggleCollapse = onToggleCollapse || (() => setInternalCollapsed(!internalCollapsed));
  const expanded = !collapsed || mobileOpen;

  useEffect(() => {
    onProjectLoaded?.();
  }, [onProjectLoaded]);

  const renderBrandButton = () => (
    <Link
      href="/overview"
      className={styles.brandLink}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: expanded ? "flex-start" : "center",
        gap: 12,
        width: "100%",
        textDecoration: "none",
      }}
    >
      <div
        style={{
          width: 42,
          height: 42,
          borderRadius: 14,
          background: "linear-gradient(135deg, #ffb830 0%, #f59e0b 100%)",
          boxShadow: "0 6px 16px rgba(245, 158, 11, 0.35)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          padding: 6,
        }}
      >
        <img
          src="/logo-mark.png"
          alt="Logo"
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      </div>
      {expanded && (
        <span className={styles.brandTitle} style={{ fontWeight: 800, fontSize: 15, color: "#1b2559", whiteSpace: "nowrap" }}>
          GAYATHRI
        </span>
      )}
    </Link>
  );

  return (
    <>
      {mobileOpen && (
        <div className={styles.mobileBackdrop} onClick={onCloseMobile} />
      )}
      <aside
        className={`${styles.sidebar} ${expanded ? styles.sidebarExpanded : styles.sidebarCollapsed} ${
          mobileOpen ? styles.sidebarMobileOpen : ""
        }`}
      >
        {/* Top: WhatsApp Logo (left, centered) + Project Name & WhatsApp Studio (right, centered) */}
        <div className={styles.brandHeader} style={{ alignItems: "center", justifyContent: "center" }}>
          {renderBrandButton()}
          {mobileOpen && (
            <button
              onClick={onCloseMobile}
              className={styles.closeMobileButton}
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Nav List */}
        <div className={styles.navList}>
          {navItems.map((item) => {
            const isActive =
              pathname === item.href || (item.href !== "/overview" && pathname.startsWith(item.href));
            const linkClass = `${styles.navItem} ${isActive ? styles.navItemActive : ""}`;

            return (
              <Link
                key={item.key}
                href={item.href}
                className={linkClass}
                onClick={() => {
                  if (onCloseMobile) onCloseMobile();
                }}
              >
                <span className={styles.navIcon}>{item.icon}</span>
                <span className={styles.navLabel}>{expanded ? item.label : item.shortLabel}</span>
              </Link>
            );
          })}
        </div>

        {/* Custom Collapse / Expand Toggle */}
        <div className={styles.footer} style={{ justifyContent: "center", padding: "12px 10px" }}>
          <button
            type="button"
            onClick={toggleCollapse}
            className={styles.collapseButton}
            title={expanded ? "Collapse sidebar" : "Expand sidebar"}
            aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
            style={{
              width: expanded ? "100%" : 40,
              height: 40,
              borderRadius: 14,
              border: "1px solid #eef2f8",
              background: "#f8faff",
              color: "#1b2559",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              cursor: "pointer",
            }}
          >
            {expanded ? (
              <>
                <ChevronLeft size={16} />
                <span style={{ fontSize: 12, fontWeight: 600 }}>Collapse</span>
              </>
            ) : (
              <ChevronRight size={16} />
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
