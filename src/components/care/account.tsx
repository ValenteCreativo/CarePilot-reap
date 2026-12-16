"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, LogOut } from "lucide-react";
import InstallButton from "@/components/pwa/install";
import { productPlans } from "@/lib/product/plans";
type Props = {
    demo: boolean;
    person: string;
    onPerson: (name: string) => void;
    onCircle: () => void;
    onBank: () => void;
};
export default function Account({ demo, person, onPerson, onCircle, onBank }: Props) {
    const [identity, setIdentity] = useState<{
        name: string;
        email: string;
    } | null>(null);
    const [status, setStatus] = useState("Cargando cuenta…");
    const [error, setError] = useState("");
    useEffect(() => { if (demo)
        return; const controller = new AbortController(); fetch("/api/care/agent/session", { signal: controller.signal, cache: "no-store" }).then(async (response) => { if (!response.ok) {
        setStatus(response.status === 401 ? "Inicia sesión para consultar tu cuenta." : "No pudimos consultar tu cuenta.");
        return;
    } const data = await response.json(); setIdentity(data.identity); setStatus(""); }).catch(() => { if (!controller.signal.aborted)
        setStatus("No pudimos consultar tu cuenta."); }); return () => controller.abort(); }, [demo]);
    async function logout() { setError(""); try {
        const response = await fetch("/api/logout", { method: "POST" });
        if (!response.ok)
            throw new Error();
        window.location.assign("/login");
    }
    catch {
        setError("No pudimos cerrar la sesión. Inténtalo de nuevo.");
    } }
    return <div className="account-space">
 <section className="account-section"><h2>Mi cuenta</h2>{demo ? <p>Estás explorando una familia ficticia. <Link href="/signup">Crear mi cuenta</Link></p> : identity ? <><strong>{identity.name}</strong><p>{identity.email}</p><button className="text-action" onClick={() => void logout()}><LogOut size={16}/> Cerrar sesión</button></> : <><p role="status">{status}</p><Link className="text-action" href="/login?next=%2Fapp%3Fview%3Dsettings">Iniciar sesión <ArrowRight size={16}/></Link></>}{error && <p role="alert">{error}</p>}</section>
 <section className="account-section"><h2>Perfil de cuidado</h2><form onSubmit={event => { event.preventDefault(); const name = String(new FormData(event.currentTarget).get("person") || "").trim(); if (name)
        onPerson(name); }}><label>Persona acompañada<input name="person" defaultValue={person} required maxLength={80}/></label><button className="secondary-action" type="submit">Guardar nombre</button></form><button className="account-row" onClick={onCircle}>Familia y responsabilidades <ArrowRight size={17}/></button><button className="account-row" onClick={onBank}>{demo ? "Ver gastos de ejemplo" : "Gastos y cuentas receptoras"} <ArrowRight size={17}/></button></section>
 <section className="account-section"><h2>Suscripción</h2><p>Los planes Individual y Familiar están en preparación. No hay una suscripción de pago activa ni se realizan cargos desde esta pantalla.</p><div className="account-plans">{productPlans.filter(plan => plan.id !== "demo").map(plan => <div key={plan.id}><strong>{plan.name}</strong><span>{plan.price}</span></div>)}</div></section>
 <section className="account-section"><h2>Privacidad y seguridad</h2><details><summary>¿Dónde se guarda mi información?</summary><p>Las actividades locales se guardan en este navegador. Al conectar un círculo, su plan se sincroniza entre sus integrantes. Evita compartir el acceso a tu dispositivo.</p></details><details><summary>¿Qué información recibe Quak?</summary><p>Quak recibe tus mensajes y el contexto del plan para ayudarte a organizarlo. Comparte solo lo necesario y revisa sus propuestas antes de aplicarlas. No sustituye a un profesional de salud.</p></details><details><summary>¿Cómo se autorizan los pagos?</summary><p>Cada aportación requiere la aceptación de su responsable. El pago se autoriza desde el banco y solo se muestra como pagado cuando el proveedor lo confirma. Las cuentas de prueba nunca reciben aportaciones familiares de manera automática.</p></details></section>
 <section className="account-section"><h2>Ayuda y acceso</h2><InstallButton className="secondary-action"/><Link className="account-row" href="/#preguntas">Preguntas frecuentes <ArrowRight size={17}/></Link><Link className="account-row" href="/">Conocer CarePilot <ArrowRight size={17}/></Link></section>
 </div>;
}
