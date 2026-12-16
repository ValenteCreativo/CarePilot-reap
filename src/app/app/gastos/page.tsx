import CareWorkspace from "@/components/care/workspace";
import "../../admin/care.css";
export const metadata = { title: "Gastos · CarePilot" };
export default function ExpensesPage() {
  return <CareWorkspace initialView="payments" expensesFocus />;
}
