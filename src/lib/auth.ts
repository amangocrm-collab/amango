import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "location_staff";

export type Location = {
  id: string;
  slug: string;
  name: string;
};

export type CurrentUser = {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  location: Location | null;
};

export const LOCATION_FILTER_COOKIE = "amango_sede";
export const ALL_LOCATIONS = "todas";

/**
 * Usuario actual + perfil. Una sola lectura por request (React cache).
 * Redirige a /login si no hay sesión o el perfil está inactivo.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, is_active, locations ( id, slug, name )")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    redirect("/login?error=inactive");
  }

  return {
    id: profile.id,
    fullName: profile.full_name || profile.email || "Usuario",
    email: profile.email ?? "",
    role: profile.role,
    location: profile.locations ?? null,
  };
});

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user.role !== "admin") redirect("/");
  return user;
}

/** Sedes visibles para el usuario (RLS decide). */
export const getVisibleLocations = cache(async (): Promise<Location[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("locations")
    .select("id, slug, name")
    .order("name");
  return data ?? [];
});

/**
 * Sede seleccionada en el filtro.
 * - location_staff: siempre su sede (no puede cambiarla).
 * - admin: la elegida en la cookie, o null = todas.
 */
export async function getActiveLocation(): Promise<Location | null> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return user.location;

  const slug = (await cookies()).get(LOCATION_FILTER_COOKIE)?.value;
  if (!slug || slug === ALL_LOCATIONS) return null;

  const locations = await getVisibleLocations();
  return locations.find((l) => l.slug === slug) ?? null;
}
