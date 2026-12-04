export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-5 flex min-w-0 flex-col gap-1 sm:mb-6">
      <h1 className="break-words text-xl font-bold tracking-tight text-brand-navy sm:text-2xl">{title}</h1>
      {description && <p className="max-w-3xl text-sm leading-6 text-slate-500 sm:text-base">{description}</p>}
      <div className="mt-2 h-1 w-12 rounded-full bg-brand-orange" aria-hidden="true" />
    </div>
  );
}
