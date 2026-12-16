export type Payment = {
  id: string; contributionId: string; status: "CREATING" | "PENDING" | "PAID" | "EXPIRED" | "REVIEW_REQUIRED";
  amountMinor: number; currency: "MXN"; providerQrId: string | null; qrImage: string | null; qrString: string | null;
  expiresAt: string; transactionId: string | null; canRegenerate?: boolean;
};
export type Contribution = {
  id: string; payerId: string; amountMinor: number; status: "PROPOSED" | "APPROVED" | "PAID";
  payment?: Payment | null; canPay?: boolean; blockedReason?: string | null; receivingAccountId?: string | null;
};
export type Expense = {
  id: string; circleId: string; title: string; amountMinor: number; currency: "MXN"; beneficiaryId: string;
  date?: string; createdAt?: string; ownShareMinor: number; receivingAccountId?: string | null; receivingAccount?: {alias:string;last4:string;codiStatus:string;ownershipVerified:boolean} | null; contributions: Contribution[];
};
export type Account = { id: string; alias: string; last4: string; codiStatus: string; ownershipVerified: boolean; ownerId?: string };
export type Overview = {
  currentUserId: string;
  circles: { id: string; person?: string; name?: string; members: {userId: string; name: string}[] }[];
  accounts: Account[]; expenses: Expense[];
  capabilities: {multiBeneficiaryEnabled: boolean; webhookConfigured: boolean; qrRegenerationEnabled?: boolean; peyConfigured?:boolean; operatorDemoEnabled?:boolean};
  operatorDemo?: unknown;
};
export const pesos = (minor: number) => new Intl.NumberFormat("es-MX", {style:"currency",currency:"MXN"}).format(minor / 100);
export const financeDate = (date: string) => new Date(`${date.slice(0,10)}T12:00:00`).toLocaleDateString("es-MX", {day:"numeric",month:"short"});
