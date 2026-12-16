import CareWorkspace from "@/components/care/workspace";
import "../admin/care.css";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { view } = await searchParams;
  const titles: Record<string,string> = { calendar:"Agenda",circle:"Círculo",quak:"Quak",clinical:"Plan clínico",payments:"Gastos",settings:"Cuenta" };
  return { title: `${typeof view === "string" ? titles[view] || "Hoy" : "Hoy"} · CarePilot` };
}
export default async function AppPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const view = params.view;
  const initialView = view === "calendar" || view === "circle" || view === "quak" || view === "clinical" || view === "payments" || view === "settings" ? view : "overview";
  return <CareWorkspace key={params.demo === "1" ? "demo" : "private"} initialView={initialView} demo={params.demo === "1"} />;
}
