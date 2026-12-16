import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { ShieldCheck } from "lucide-react";
import ScrollRotatingLogo from "@/components/ScrollRotatingLogo";

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-[#f7f8f2] flex items-center justify-center px-4 py-16">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(0,151,178,0.18),_transparent_55%)]" />
      <div className="relative w-full max-w-4xl grid md:grid-cols-[1.1fr_0.9fr] gap-10 items-center">
        <div className="space-y-6 text-[#214b43]/90">
          <Link href="/" className="text-sm text-[#1d6559] hover:underline mb-8 block">
            ← Volver al inicio
          </Link>
          <div className="mb-2">
            <ScrollRotatingLogo size="lg" className="rounded-xl shadow-lg" />
          </div>
          <h1 className="text-4xl md:text-5xl font-ultra text-[#214b43] leading-[1.1]">
            Tu familia, un mismo plan de cuidado.
          </h1>
          <p className="text-base leading-relaxed">
            Entra para compartir tareas, citas y gastos con tu círculo de cuidado.
          </p>
          <div className="flex items-center gap-3 text-sm">
            <ShieldCheck className="h-4 w-4 text-[#1d6559]" />
            Tú decides qué compartir con tu familia
          </div>
        </div>
        <AuthForm mode="login" />
      </div>
    </div>
  );
}
