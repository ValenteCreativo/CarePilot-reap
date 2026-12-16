"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Download, X, Share, PlusSquare } from "lucide-react";
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
export function PwaSetup() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
export default function InstallButton({ className = "" }: { className?: string }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [instructions, setInstructions] = useState(false);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setInstalled(window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)));
    const ready = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt); };
    const done = () => { setInstalled(true); setPrompt(null); setInstructions(false); };
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("beforeinstallprompt", ready); window.removeEventListener("appinstalled", done); };
  }, []);
  async function install() {
    if (!prompt) { setInstructions(true); return; }
    await prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  }
  if (installed) return null;
  return <><button className={className} onClick={install}><Download size={18} /> Instalar en mi celular</button>{instructions && <div className="install-backdrop" onClick={() => setInstructions(false)}><section className="install-sheet" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === "Escape") setInstructions(false); if (e.key === "Tab") { const buttons = e.currentTarget.querySelectorAll("button"); const first = buttons[0], last = buttons[buttons.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } }}><button className="install-close" aria-label="Cerrar instrucciones" onClick={() => setInstructions(false)} autoFocus><X /></button><Image src="/icon.png" width={64} height={64} alt="CarePilot" /><h2 id="install-title">Un lugar para cuidar.<br />En tu pantalla de inicio.</h2><p>Abre CarePilot en Safari en iPhone o en Chrome en Android.</p><ol><li><Share size={20} /> Abre Compartir o el menú ⋮ de tu navegador.</li><li><PlusSquare size={20} /> Elige “Agregar a pantalla de inicio” o “Instalar aplicación”.</li><li>Confirma y abre CarePilot desde su ícono.</li></ol><p className="install-hint">La instalación requiere HTTPS y un navegador compatible. Tu plan necesita conexión para sincronizarse.</p><button className="primary-action" onClick={() => setInstructions(false)}>Entendido</button></section></div>}</>;
}
