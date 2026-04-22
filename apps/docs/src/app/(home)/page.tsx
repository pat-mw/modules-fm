import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="flex flex-col justify-center text-center flex-1 gap-4 px-6">
      <h1 className="text-3xl font-bold">modules.fm docs</h1>
      <p className="text-fd-muted-foreground">
        Architecture, local setup, and the module system.
      </p>
      <p>
        Open{' '}
        <Link href="/docs" className="font-medium underline">
          /docs
        </Link>{' '}
        to start reading.
      </p>
    </div>
  );
}
