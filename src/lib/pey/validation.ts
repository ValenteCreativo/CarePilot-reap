import { z } from 'zod';
export function validClabe(value: string) {
  if (!/^\d{18}$/.test(value)) return false;
  const sum = [...value.slice(0,17)].reduce((n,d,i) => n + (Number(d) * [3,7,1][i%3]) % 10, 0);
  return (10 - sum % 10) % 10 === Number(value[17]);
}
export const registrationInput = z.object({ alias: z.string().trim().min(1).max(255), name: z.string().trim().min(1).max(255), clabe: z.string().refine(validClabe), entity: z.enum(['PERSON','BUSINESS']), taxId: z.string().trim().min(12).max(13).optional(), ownershipAttested: z.literal(true) }).strict().refine(v => !v.taxId || v.taxId.length === (v.entity === 'PERSON' ? 13 : 12));
export const paymentInput = z.object({contributionId: z.uuid()}).strict();
export function toMinorUnits(amount: number) {
  const minor = Math.round(amount * 100);
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(minor) || Math.abs(amount * 100 - minor) > 0.000001) throw new Error('Invalid MXN amount');
  return minor;
}
