export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="sd-page-heading mb-6 flex min-w-0 flex-col gap-2 sm:mb-8">
      <div className="flex items-center gap-2">
        <span className="h-7 w-1 rounded-full bg-brand-orange shadow-[0_0_16px_rgba(255,122,0,.32)]" aria-hidden="true" />
        <h1 className="break-words text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">{title}</h1>
      </div>
      {description && <p className="max-w-3xl pl-3 text-sm leading-6 text-slate-500 sm:text-base">{description}</p>}
    </div>
  );
}
