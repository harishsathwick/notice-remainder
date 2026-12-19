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
  href: string;
  icon: React.ReactNode;
}

const navItems: NavItem[] = [
  { key: "overview", label: "Overview", href: "/overview", icon: <LayoutDashboard size={19} /> },
  { key: "send-message", label: "Send Message", href: "/send-message", icon: <Send size={19} /> },
  { key: "urgent-notice", label: "Urgent Notice", href: "/urgent-notice", icon: <AlertCircle size={19} /> },
  { key: "templates", label: "Templates", href: "/templates", icon: <FileText size={19} /> },
  { key: "workflows", label: "Agent Management", href: "/workflows", icon: <Bot size={19} /> },
  { key: "workflow", label: "Workflow", href: "/workflow", icon: <Workflow size={19} /> },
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
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const collapsed = onToggleCollapse !== undefined ? (externalCollapsed ?? false) : internalCollapsed;
  const toggleCollapse = onToggleCollapse || (() => setInternalCollapsed(!internalCollapsed));
  const { isDark, toggleTheme } = useTheme();

  useEffect(() => {
    onProjectLoaded?.();
  }, [onProjectLoaded]);

  const renderBrandButton = () => (
    <Link
      href="/overview"
      className={styles.brandLink}
      style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, width: "100%", textDecoration: "none" }}
    >
      <img src="/logo-mark.png" alt="Logo" style={{ width: 34, height: 34, objectFit: "contain", flexShrink: 0, background: "#f59e0b", padding: 5, borderRadius: 10 }} />
      {(!collapsed || mobileOpen) && (
        <span className={styles.brandTitle} style={{ fontWeight: 700, fontSize: 15, color: "var(--text)", whiteSpace: "nowrap" }}>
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
        className={`glass ${styles.sidebar} ${collapsed ? styles.sidebarCollapsed : ""} ${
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
            const linkClass = `${styles.navItem} ${isActive ? styles.navItemActive : ""} ${
              collapsed && !mobileOpen ? styles.navItemCollapsed : ""
            }`;

            const linkContent = (
              <Link
                href={item.href}
                className={linkClass}
                onClick={() => {
                  if (onCloseMobile) onCloseMobile();
                }}
              >
                <span className={styles.navIcon}>{item.icon}</span>
                {(!collapsed || mobileOpen) && <span className={styles.navLabel}>{item.label}</span>}
                {(!collapsed || mobileOpen) && isActive && <div className={styles.activeDot} />}
              </Link>
            );

            if (collapsed && !mobileOpen) {
              return (
                <Tooltip key={item.key} title={item.label} placement="right">
                  <div>{linkContent}</div>
                </Tooltip>
              );
            }
            return <div key={item.key}>{linkContent}</div>;
          })}
        </div>

        {/* Collapse Footer */}
        <div className={styles.footer} style={{ justifyContent: "center" }}>
          <button
            onClick={toggleCollapse}
            className={styles.collapseButton}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            style={{ width: "100%", display: "flex", justifyContent: "center" }}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
      </aside>
    </>
  );
}
