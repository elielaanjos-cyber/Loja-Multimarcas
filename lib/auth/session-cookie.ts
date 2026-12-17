import "server-only";
import { cookies } from "next/headers";
import { DEVICE_COOKIE, DEVICE_COOKIE_MAX_AGE_S, MFA_COOKIE, SESSION_COOKIE } from "@/lib/auth/constants";

const secure = () => process.env.NODE_ENV === "production";

/** HttpOnly (inacessível ao JavaScript), Secure em produção, SameSite=Lax, Path=/ e sem Domain (exigências do prefixo __Host-). */
export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", expires: expiresAt });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, "", { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: 0 });
}

export async function readSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** Login em duas etapas em andamento (a senha conferiu; falta o código). Strict: só vale navegando dentro do site. */
export async function setMfaCookie(token: string, expiresAt: Date): Promise<void> {
  (await cookies()).set(MFA_COOKIE, token, { httpOnly: true, secure: secure(), sameSite: "strict", path: "/", expires: expiresAt });
}

export async function readMfaToken(): Promise<string | null> {
  return (await cookies()).get(MFA_COOKIE)?.value ?? null;
}

export async function clearMfaCookie(): Promise<void> {
  (await cookies()).set(MFA_COOKIE, "", { httpOnly: true, secure: secure(), sameSite: "strict", path: "/", maxAge: 0 });
}

/** Cookie de dispositivo conhecido (lib/auth/device.ts). Longo (1 ano): não dá acesso a nada sozinho. */
export async function setDeviceCookie(value: string): Promise<void> {
  (await cookies()).set(DEVICE_COOKIE, value, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: DEVICE_COOKIE_MAX_AGE_S });
}

export async function readDeviceCookie(): Promise<string | null> {
  return (await cookies()).get(DEVICE_COOKIE)?.value ?? null;
}
