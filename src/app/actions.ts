"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ALL_LOCATIONS,
  getCurrentUser,
  getVisibleLocations,
  LOCATION_FILTER_COOKIE,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  error: string | null;
};

export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Ingresa tu correo y contraseña." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return { error: "Correo o contraseña incorrectos." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { error: "Esta cuenta está desactivada. Consulta con los dueños." };
  }

  redirect("/");
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const cookieStore = await cookies();
  cookieStore.delete(LOCATION_FILTER_COOKIE);

  redirect("/login");
}

export async function selectLocationAction(slug: string) {
  const user = await getCurrentUser();
  if (user.role !== "admin") return;

  const locations = await getVisibleLocations();
  const isValid =
    slug === ALL_LOCATIONS || locations.some((loc) => loc.slug === slug);
  if (!isValid) return;

  const cookieStore = await cookies();
  cookieStore.set(LOCATION_FILTER_COOKIE, slug, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/", "layout");
}
