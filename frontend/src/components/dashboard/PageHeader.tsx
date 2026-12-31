export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-6 flex min-w-0 flex-col gap-1.5 sm:mb-7">
      <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-orange-700">ServDeal workspace</p>
      <h1 className="sd-page-title break-words text-2xl sm:text-[1.75rem]">{title}</h1>
      {description && <p className="max-w-3xl text-sm leading-6 text-slate-500 sm:text-[15px]">{description}</p>}
      <div className="mt-2 h-1 w-14 rounded-full bg-gradient-to-r from-brand-orange to-orange-200" aria-hidden="true" />
    </div>
  );
}
