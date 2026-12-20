export function PageHero({
  title,
  highlight,
  description,
  children,
}: {
  title: string;
  highlight?: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="gradient-hero relative isolate overflow-hidden border-b border-slate-100 py-12 sm:py-14 lg:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border-[32px] border-orange-500/5" />
      <div className="relative mx-auto max-w-7xl px-4 text-center lg:px-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl md:text-5xl lg:text-6xl">
          {title}
          {highlight && (
            <>
              {' '}
              <span className="text-brand-orange">{highlight}</span>
            </>
          )}
        </h1>
        {description && <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-slate-600 sm:text-base lg:text-lg">{description}</p>}
        {children}
      </div>
    </section>
  );
}
