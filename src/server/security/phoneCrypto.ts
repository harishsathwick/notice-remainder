import crypto from "crypto";
import { getServerConfig } from "../config";

function getKeys() {
  const config = getServerConfig();
  const encHex = config.PHONE_ENC_KEY || process.env.PHONE_ENC_KEY || "";
  const hmacHex = config.PHONE_HMAC_KEY || process.env.PHONE_HMAC_KEY || "";
  return {
    encKey: encHex ? Buffer.from(encHex, "hex") : null,
    hmacKey: hmacHex ? Buffer.from(hmacHex, "hex") : null,
  };
}

// Normalize first, so the same number always produces the same hash
export const normalize = (p: string) => p.replace(/\D/g, ""); // e.g. 919174417446

export function encryptPhone(phone: string): string {
  const { encKey } = getKeys();
  if (!encKey || encKey.length !== 32) {
    throw new Error("PHONE_ENC_KEY must be a 64-char hex string (32 bytes)");
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encKey, iv);
  const enc = Buffer.concat([cipher.update(normalize(phone), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return "enc::" + Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptPhone(stored: string): string {
  if (!stored) return "";
  if (!stored.startsWith("enc::")) return stored;

  const { encKey } = getKeys();
  if (!encKey || encKey.length !== 32) {
    throw new Error("PHONE_ENC_KEY must be a 64-char hex string (32 bytes)");
  }

  const raw = Buffer.from(stored.slice(5), "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const data = raw.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", encKey, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export const phoneHash = (phone: string): string => {
  const { hmacKey } = getKeys();
  if (!hmacKey) {
    throw new Error("PHONE_HMAC_KEY is not configured");
  }
  return crypto.createHmac("sha256", hmacKey).update(normalize(phone)).digest("hex");
};

export const last4 = (phone: string): string => normalize(phone).slice(-4);
