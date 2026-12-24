import { cn } from '@/lib/utils';

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn(
      'min-w-0 rounded-[20px] border border-slate-200/80 bg-white shadow-[0_7px_26px_rgba(11,31,77,0.055)] transition-all duration-200 hover:border-slate-300/80 hover:shadow-[0_12px_34px_rgba(11,31,77,0.085)]',
      className
    )}>
      {children}
    </div>
  );
}
