/** Deixa o telefone no formato do WhatsApp (só dígitos, com DDI). Sem DDI, assume Brasil. */
export function normalizePhone(value: string | null | undefined): string | null {
  const digits = (value ?? '').replace(/\D/g, '');
  if (!digits) return null;
  const hasCountryCode = value!.trim().startsWith('+');
  return !hasCountryCode && (digits.length === 10 || digits.length === 11) ? `55${digits}` : digits;
}
