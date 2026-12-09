import { AppShell } from "@/components/dashboard/app-shell";
import { requireActiveMembership } from "@/lib/auth/membership";

export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const membership = await requireActiveMembership();
  const userLabel =
    membership.fullName || membership.email || membership.authUserId;

  return (
    <AppShell
      businessName={membership.businessName ?? "Negocio"}
      userLabel={userLabel}
    >
      {children}
    </AppShell>
  );
}
