import { cn } from '@/lib/utils';

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn(
      'sd-card-premium group min-w-0 rounded-2xl border border-white/80 bg-white/80 shadow-[0_12px_34px_rgba(11,31,77,0.07)] backdrop-blur-xl transition-[transform,box-shadow,border-color] duration-300',
      className
    )}>
      {children}
    </div>
  );
}
