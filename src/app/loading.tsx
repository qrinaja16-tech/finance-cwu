export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="h-36 rounded-3xl bg-emerald-950/10" />
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <div className="h-44 rounded-3xl bg-white shadow-sm ring-1 ring-slate-200/60" />
        <div className="h-44 rounded-3xl bg-white shadow-sm ring-1 ring-slate-200/60" />
      </div>
    </div>
  );
}
