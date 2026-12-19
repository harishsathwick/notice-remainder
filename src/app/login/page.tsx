"use client";

import React, { useEffect, useRef, useState } from "react";
import { Input, Button, Alert } from "antd";
import { MetaAppSelectorModal } from "@/components/auth/MetaAppSelectorModal";
import {
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  UserCog,
  Bot,
  Workflow,
  Zap,
  CheckCircle2,
  Radio,
} from "lucide-react";
import styles from "./login.module.css";

const FEATURE_CHIPS = [
  "Template Management",
  "Webhook Allowlist",
  "Multi-Project Control",
  "AI Agents",
  "Visual Flow Builder",
];

function WhatsAppLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M16 3C8.82 3 3 8.82 3 16c0 2.29.6 4.53 1.74 6.5L3 29l6.67-1.71A12.93 12.93 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Z"
        fill="#25D366"
      />
      <path
        d="M22.24 19.12c-.34-.17-2.01-.99-2.32-1.1-.31-.12-.54-.17-.77.17-.23.34-.88 1.1-1.08 1.33-.2.23-.4.26-.74.09-.34-.17-1.44-.53-2.74-1.69-1.01-.9-1.7-2.02-1.9-2.36-.2-.34-.02-.52.15-.69.15-.15.34-.4.51-.6.17-.2.23-.34.34-.57.11-.23.06-.43-.03-.6-.09-.17-.77-1.85-1.05-2.53-.28-.67-.56-.58-.77-.59h-.66c-.23 0-.6.09-.91.43-.31.34-1.2 1.17-1.2 2.86 0 1.69 1.23 3.32 1.4 3.55.17.23 2.42 3.7 5.87 5.19.82.35 1.46.56 1.96.72.82.26 1.57.22 2.16.13.66-.1 2.01-.82 2.29-1.61.28-.79.28-1.47.2-1.61-.09-.14-.31-.23-.65-.4Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showAppModal, setShowAppModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });
  const [canTilt, setCanTilt] = useState(false);
  const cardWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hoverQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateTiltSupport = () => {
      setCanTilt(hoverQuery.matches && !motionQuery.matches);
    };
    updateTiltSupport();
    hoverQuery.addEventListener("change", updateTiltSupport);
    motionQuery.addEventListener("change", updateTiltSupport);
    return () => {
      hoverQuery.removeEventListener("change", updateTiltSupport);
      motionQuery.removeEventListener("change", updateTiltSupport);
    };
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canTilt || !cardWrapRef.current) return;
    const rect = cardWrapRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rotateX: Number((-y * 12).toFixed(2)),
      rotateY: Number((x * 12).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    if (!canTilt) return;
    setTilt({ rotateX: 0, rotateY: 0 });
  };

  const doLogin = async () => {
    setErrorMsg("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        window.location.href = "/overview";
      } else {
        setErrorMsg(data.error?.message || "Invalid email or password.");
      }
    } catch {
      setErrorMsg("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    doLogin();
  };

  return (
    <div className={styles.splitContainer}>
      {/* Left Panel: WhatsApp Studio Poster Background */}
      <section className={styles.leftPanel} aria-label="WhatsApp Studio Showcase" />

      {/* Right Panel: Login Form */}
      <section className={styles.rightPanel} aria-label="Sign in">
        <div className={styles.loginCard}>
                <div className={styles.header}>
                  <h1 className={styles.title}>Admin Login</h1>
                  <p className={styles.subtitle}>(GWS)</p>
                </div>

                {errorMsg && (
                  <Alert
                    message={errorMsg}
                    type="error"
                    showIcon
                    closable
                    onClose={() => setErrorMsg("")}
                  />
                )}

                <form onSubmit={handleSubmit} className={styles.form}>
                  <div className={styles.field}>
                    <label htmlFor="login-email" className={styles.label}>
                      Username or Email
                    </label>
                    <Input
                      id="login-email"
                      size="large"
                      prefix={<Mail size={16} style={{ color: "#9CA3AF", marginRight: 6 }} />}
                      placeholder="Username"
                      type="text"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="login-password" className={styles.label}>
                      Password
                    </label>
                    <Input.Password
                      id="login-password"
                      size="large"
                      prefix={<Lock size={16} style={{ color: "#9CA3AF", marginRight: 6 }} />}
                      placeholder="Enter your password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>

                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={loading}
                    icon={<ArrowRight size={16} />}
                    iconPlacement="end"
                    className={styles.submitBtn}
                    block
                  >
                    Enter Dashboard
                  </Button>
                </form>
        </div>
      </section>

      <MetaAppSelectorModal
        open={showAppModal}
        closable={false}
        onSelect={() => {
          window.location.href = "/overview";
        }}
      />
    </div>
  );
}
