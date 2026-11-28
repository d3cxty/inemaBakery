export function normalizeLoginPhone(phone: string): string {
  const compact = phone.trim().replace(/[\s-]/g, "");
  return compact.startsWith("+250") ? `0${compact.slice(4)}` : compact;
}

export function isValidLoginPhone(phone: string): boolean {
  return /^0(?:78|79)\d{7}$/.test(normalizeLoginPhone(phone));
}

export function buildLoginPayload(phone: string, pin: string): { phone: string; pin: string } {
  return { phone: normalizeLoginPhone(phone), pin };
}

export function loginErrorMessage(message: string, fallback: string): string {
  const showDirectly = [
    "Too many",
    "Wrong phone",
    "phone or PIN",
    "Set up the database"
  ].some((fragment) => message.includes(fragment));
  return showDirectly ? message : fallback;
}
