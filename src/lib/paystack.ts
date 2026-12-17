import crypto from "crypto";

const PAYSTACK_BASE = "https://api.paystack.co";
const isNGN = (process.env.PAYSTACK_CURRENCY || "NGN") === "NGN";

export const PLAN_CONFIG = {
  solo: {
    minutesToAdd: 300,
    amountSmallestUnit: isNGN ? 450000 : 300,
  },
  pro: {
    minutesToAdd: 1500,
    amountSmallestUnit: isNGN ? 1800000 : 1200,
  },
} as const;

export async function paystackRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${PAYSTACK_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const json = await res.json();
  if (!res.ok || !json.status) {
    throw new Error(json.message || `Paystack error on ${path}`);
  }
  return json.data as T;
}

export function verifyPaystackSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (!signatureHeader) return false;
  const secret = process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY!;
  const expected = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");

  const sigBuf = Buffer.from(signatureHeader, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;

  return crypto.timingSafeEqual(sigBuf, expBuf);
}