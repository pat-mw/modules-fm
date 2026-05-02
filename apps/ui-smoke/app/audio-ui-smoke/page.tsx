import { AudioPlayerSmoke } from "./AudioPlayerSmoke";

export default function AudioUiSmokePage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-8" data-testid="audio-ui-smoke-root">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">
          audio-ui smoke
        </h1>
        <p className="text-muted-foreground">
          Mounts <code>@modules-fm/audio-ui</code>'s <code>&lt;AudioPlayer&gt;</code>{" "}
          with one public-domain track. Pressing play should produce sound.
        </p>
      </header>
      <AudioPlayerSmoke />
    </main>
  );
}
