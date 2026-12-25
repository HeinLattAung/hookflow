export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-24">
      <h1 className="text-4xl font-semibold tracking-tight">HookFlow</h1>
      <p className="text-lg opacity-75">
        Reliable webhook delivery infrastructure for developers.
      </p>
      <p className="text-sm opacity-75">
        The dashboard is not built yet. The API reference is at{' '}
        <a className="underline" href="http://localhost:4000/docs">
          localhost:4000/docs
        </a>
        .
      </p>
    </main>
  );
}
