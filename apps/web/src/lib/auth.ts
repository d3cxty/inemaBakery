export function normalizeLoginPhone(phone: string): string {
  const compact = phone.trim().replace(/[\s-]/g, "");
  return compact.startsWith("+250") ? `0${compact.slice(4)}` : compact;
}

export function buildLoginPayload(phone: string, pin: string): { phone: string; pin: string } {
  return { phone: normalizeLoginPhone(phone), pin };
}
