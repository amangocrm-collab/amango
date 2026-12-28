import type { ReactNode } from "react";
import { CrmShell } from "@/components/crm-shell";
import {
  getActiveLocation,
  getCurrentUser,
  getVisibleLocations,
} from "@/lib/auth";

export default async function CrmLayout({ children }: { children: ReactNode }) {
  const [user, locations, activeLocation] = await Promise.all([
    getCurrentUser(),
    getVisibleLocations(),
    getActiveLocation(),
  ]);

  return (
    <CrmShell user={user} locations={locations} activeLocation={activeLocation}>
      {children}
    </CrmShell>
  );
}
