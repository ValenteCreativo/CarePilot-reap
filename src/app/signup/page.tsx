import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { MessageSquare } from "lucide-react";
import ScrollRotatingLogo from "@/components/ScrollRotatingLogo";

export default function SignupPage() {
  return (
    <div className="min-h-screen bg-[#f7f8f2] flex items-center justify-center px-4 py-16">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(0,151,178,0.18),_transparent_55%)]" />
      <div className="relative w-full max-w-4xl grid md:grid-cols-[1.1fr_0.9fr] gap-10 items-center">
        <div className="space-y-6 text-[#214b43]/90">
          <Link href="/" className="text-sm text-[#1d6559] hover:underline">
            ← Volver al inicio
          </Link>
          <div className="mb-2">
            <ScrollRotatingLogo size="lg" className="rounded-xl shadow-lg" />
          </div>
          <h1 className="text-3xl md:text-4xl font-semibold text-[#214b43]">
            Cuidar empieza con un primer paso.
          </h1>
          <p className="text-base leading-relaxed">
            Crea tu cuenta para organizar el cuidado y compartir responsabilidades en familia.
          </p>
          <div className="flex items-center gap-3 text-sm">
            <MessageSquare className="h-4 w-4 text-[#1d6559]" />
            Tu plan, tu círculo y Quak, en un solo lugar
          </div>
        </div>
        <AuthForm mode="signup" />
      </div>
    </div>
  );
}
