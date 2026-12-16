import CareWorkspace from "@/components/care/workspace";
import "../../admin/care.css";
export const metadata = { title: "Gastos · CarePilot" };
export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return <CareWorkspace key={params.demo === "1" ? "demo" : "private"} initialView="payments" expensesFocus demo={params.demo === "1"} />;
}
