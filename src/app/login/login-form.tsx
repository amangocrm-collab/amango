"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "@/app/actions";
import { Button, Input } from "@/components/ui";

const INITIAL_STATE: LoginState = { error: null };

export function LoginForm({ initialError }: { initialError?: string | null }) {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    INITIAL_STATE,
  );

  const errorMessage = state.error ?? initialError;

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label
          htmlFor="email"
          className="mb-1.5 block text-[11px] font-extrabold tracking-wider text-ink-2 uppercase"
        >
          Correo
        </label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="sede@amangocol.com"
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="mb-1.5 block text-[11px] font-extrabold tracking-wider text-ink-2 uppercase"
        >
          Contraseña
        </label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
        />
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-xs font-semibold text-danger"
        >
          {errorMessage}
        </p>
      )}

      <Button type="submit" disabled={isPending} className="mt-2 w-full py-3">
        {isPending ? "Entrando..." : "Entrar al CRM"}
      </Button>
    </form>
  );
}
