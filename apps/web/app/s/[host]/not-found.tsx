/**
 * Tenant-host 404. Triggered when the rewritten host doesn't match any row
 * in `tenants` (by slug) or `custom_domains` (by domain). The most common
 * dev case is hitting `unknown.localhost:3000` before seeding any tenant.
 */
export default function TenantNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Not found</h1>
      <p className="text-muted-foreground">
        No artist site is bound to this address.
      </p>
    </main>
  );
}
