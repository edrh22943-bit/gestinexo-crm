import { ContactsPanel } from "@/components/contacts/contacts-panel";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export const instant = false;

export default async function ContactsPage() {
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: contacts, error } = await supabase
    .from("contacts")
    .select("*")
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("created_at", { ascending: false });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-gx-ink">
          Contactos
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          Personas de tu negocio, aisladas por organización y negocio.
        </p>
      </div>

      {error ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          role="alert"
        >
          {toUserFacingCrmError(error, "contact")}
        </p>
      ) : null}

      <ContactsPanel contacts={contacts ?? []} />
    </div>
  );
}
