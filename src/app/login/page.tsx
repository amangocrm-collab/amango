import type { Metadata } from "next";
import Image from "next/image";
import { LoginForm } from "@/app/login/login-form";
import { Card } from "@/components/ui";

export const metadata: Metadata = {
  title: "Iniciar sesión",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const initialError =
    error === "inactive"
      ? "Tu cuenta está desactivada. Consulta con los dueños."
      : null;

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-cream px-4 py-10">
      {/* Acentos suaves de marca en el fondo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-brand-light/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-24 h-72 w-72 rounded-full bg-mango/25 blur-3xl"
      />

      <Card className="relative z-10 w-full max-w-sm p-7">
        <div className="mb-6 flex flex-col items-center text-center">
          <Image
            src="/logo-amango.png"
            alt="Amango"
            width={168}
            height={43}
            priority
            className="h-10 w-auto"
          />
          <span className="font-brand mt-2.5 rounded-full bg-soft-yellow px-3 py-0.5 text-xs font-bold text-brand-deep">
            CRM de pedidos · Barranquilla
          </span>
        </div>

        <LoginForm initialError={initialError} />
      </Card>

      <p className="relative z-10 mt-5 text-center text-xs text-ink-3">
        Acceso exclusivo para el equipo de Amango
      </p>
    </div>
  );
}
