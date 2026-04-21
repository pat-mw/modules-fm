export const metadata = { title: 'Admin · modules.fm' };

/**
 * Placeholder platform-admin home. The layout above gates on
 * `profiles.is_platform_admin`, so reaching this page proves the gate works.
 * Real surfaces (modules catalog, tenants list) ship with their own work.
 */
export default function AdminHome() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Platform admin</h1>
      <p className="text-muted-foreground mt-2">
        Modules catalog and tenant administration will live here.
      </p>
    </main>
  );
}
