import CareWorkspace from "@/components/care/workspace";
import "../admin/care.css";
export const metadata = { title: "Hoy · CarePilot" };
export default async function AppPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const view = params.view;
  const initialView = view === "calendar" || view === "circle" || view === "quak" || view === "clinical" || view === "payments" ? view : "overview";
  return <CareWorkspace key={params.demo === "1" ? "demo" : "private"} initialView={initialView} demo={params.demo === "1"} />;
}
