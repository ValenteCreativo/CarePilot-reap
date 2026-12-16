"use client";

import { useState, useTransition, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { careError } from "@/lib/care/presentation";
import { toast } from "sonner";

type AuthMode = "login" | "signup";

type AuthFormProps = {
  mode: AuthMode;
};

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [formState, setFormState] = useState({
    name: "",
    phone: "",
    email: "",
    password: "",
  });

  const isSignup = mode === "signup";

  const handleChange = (field: keyof typeof formState) => (event: ChangeEvent<HTMLInputElement>) => {
    setFormState((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    startTransition(async () => {
      const payload = isSignup
        ? {
          name: formState.name,
          phone: formState.phone,
          email: formState.email,
          password: formState.password,
        }
        : {
          email: formState.email,
          password: formState.password,
        };

      try {
      const response = await fetch(isSignup ? "/api/signup" : "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({ message: "No fue posible enviar la solicitud" }));
        toast.error(careError(data.message));
        return;
      }

      toast.success(isSignup ? "¡Te damos la bienvenida a CarePilot!" : "¡Qué gusto verte de nuevo!");
      router.push("/app");
      router.refresh();
      } catch { toast.error("No pudimos conectar. Revisa tu conexión e inténtalo de nuevo."); }
    });
  };

  return (
    <Card className="bg-white backdrop-blur-md border-2 border-[#1d6559]/30 shadow-2xl transition-all duration-300">
      <CardHeader className="pt-8">
        <CardTitle className="text-3xl font-parisienne text-[#1d6559] text-center">
          {isSignup ? "Crea tu cuenta" : "Bienvenido de nuevo"}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit}>
          {isSignup && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-xs font-medium text-[#214b43]">Nombre completo</Label>
                <Input
                  id="name"
                  placeholder="Ana García"
                  value={formState.name}
                  onChange={handleChange("name")}
                  required
                  className="text-[#214b43] bg-white border-[#1d6559]/30 placeholder:text-[#214b43]/40"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone" className="text-xs font-medium text-[#214b43]">Teléfono</Label>
                <Input
                  id="phone"
                  placeholder="+1 555 123 4567"
                  value={formState.phone}
                  onChange={handleChange("phone")}
                  required
                  className="text-[#214b43] bg-white border-[#1d6559]/30 placeholder:text-[#214b43]/40"
                />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-xs font-medium text-[#214b43]">Correo electrónico</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@carepilot.com"
              value={formState.email}
              onChange={handleChange("email")}
              required
              className="text-[#214b43] bg-white border-[#1d6559]/30 placeholder:text-[#214b43]/40"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-xs font-medium text-[#214b43]">Contraseña</Label>
            <Input
              id="password"
              type="password"
              placeholder="••••••••"
              value={formState.password}
              onChange={handleChange("password")}
              required
              className="text-[#214b43] bg-white border-[#1d6559]/30 placeholder:text-[#214b43]/40"
            />
          </div>

          <Button
            type="submit"
            className="w-full bg-[#1d6559] hover:bg-[#1d6559]/90 text-white font-bold rounded-full py-6 text-lg transition-all duration-300 shadow-xl hover:shadow-2xl"
            disabled={isPending}
          >
            {isSignup ? "Crear cuenta" : "Iniciar sesión"}
          </Button>
        </form>

        <div className="mt-6 text-sm text-[#214b43]/90">
          {isSignup ? "¿Ya tienes cuenta?" : "¿Aún no tienes cuenta?"}{" "}
          <Link href={isSignup ? "/login" : "/signup"} className="text-[#1d6559] hover:underline">
            {isSignup ? "Iniciar sesión" : "Crear cuenta"}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
