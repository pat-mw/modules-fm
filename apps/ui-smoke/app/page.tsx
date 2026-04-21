import { UiPrimitivesDemo } from "./UiPrimitivesDemo";
import { ReactClientProbe } from "./orpc-smoke/ReactClientProbe";
import { ServerCallerProbe } from "./orpc-smoke/ServerCallerProbe";

export default function App() {
  return (
    <main className="mx-auto max-w-3xl space-y-8 p-8" data-testid="smoke-root">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">
          @modules-fm smoke test
        </h1>
        <p className="text-muted-foreground">
          UI primitives (update_07) + oRPC server/react clients (update_10).
        </p>
      </header>

      <section
        className="space-y-4"
        data-testid="orpc-smoke"
        aria-labelledby="orpc-heading"
      >
        <h2 id="orpc-heading" className="text-xl font-medium">
          oRPC clients
        </h2>
        <ServerCallerProbe />
        <ReactClientProbe />
      </section>

      <section className="space-y-4" aria-labelledby="ui-heading">
        <h2 id="ui-heading" className="text-xl font-medium">
          UI primitives
        </h2>
        <UiPrimitivesDemo />
      </section>
    </main>
  );
}
