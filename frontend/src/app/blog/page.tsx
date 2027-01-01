'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PageHero } from '@/components/content/PageHero';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import api from '@/lib/api';
import { BLOG_POSTS } from '@/data/blog';
import { ArrowRight, BookOpen } from 'lucide-react';

type Post = { slug: string; image?: string; coverImage?: string; category?: string; tags?: string[]; title: string; excerpt?: string; author?: string | { name?: string }; createdAt?: string; date?: string; readTime?: string | number };

export default function BlogPage() {
  const { data: posts = BLOG_POSTS, isLoading, isError } = useQuery<Post[]>({
    queryKey: ['blogs'],
    queryFn: async () => {
      try {
        const res = await api.get('/blogs');
        return Array.isArray(res.data?.data) && res.data.data.length ? res.data.data : BLOG_POSTS;
      } catch {
        return BLOG_POSTS;
      }
    },
    initialData: BLOG_POSTS as Post[],
  });

  return (
    <PublicLayout>
      <PageHero title="Ideas for better" highlight="home care" description="Useful reads on maintenance, repair planning, service safety and making informed booking decisions." />
      <section className="pb-20">
        <div className="mx-auto max-w-7xl px-4 lg:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-[.18em] text-brand-orange">The ServDeal journal</p><h2 className="mt-2 text-2xl font-bold text-brand-navy">Guides and updates</h2><p className="mt-2 text-sm text-slate-600">Practical information for customers and service professionals.</p></div><div className="flex items-center gap-2 text-sm text-slate-500"><BookOpen className="h-4 w-4" /> {posts.length} articles</div></div>
          {isLoading && <p role="status" className="mb-4 text-sm text-slate-500">Refreshing articles…</p>}
          {isError && <p className="mb-4 text-sm text-slate-500">Showing the latest available editorial guides while the article service is unavailable.</p>}
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {(posts as Post[]).map((post) => {
              const author = typeof post.author === 'string' ? post.author : post.author?.name || 'ServDeal Editorial Team';
              const date = post.createdAt || post.date;
              const image = post.coverImage || post.image;
              const isUrl = Boolean(image?.startsWith('https://') || image?.startsWith('http://'));
              return (
                <Link key={post.slug} href={`/blog/${post.slug}`} className="group">
                  <Card className="h-full overflow-hidden rounded-2xl border border-slate-100 shadow-sm transition duration-200 group-hover:-translate-y-1 group-hover:shadow-lg">
                    <div className="relative flex h-48 items-center justify-center overflow-hidden bg-gradient-to-br from-orange-50 via-white to-blue-50">
                      {isUrl ? <div role="img" aria-label={post.title} className="absolute inset-0 bg-cover bg-center transition duration-300 group-hover:scale-105" style={{ backgroundImage: `url("${image}")` }} /> : <span className="text-6xl">{image || '📘'}</span>}
                      <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-brand-navy shadow-sm">{post.category || post.tags?.[0] || 'Guides'}</span>
                    </div>
                    <div className="p-6">
                      <Badge status="pending" className="bg-orange-50 text-orange-700">{post.category || 'ServDeal Guide'}</Badge>
                      <h3 className="mt-3 line-clamp-2 text-lg font-bold leading-snug text-brand-navy">{post.title}</h3>
                      <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{post.excerpt || 'Read this ServDeal guide for useful information and practical next steps.'}</p>
                      <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500"><span className="truncate">{author}</span><span className="shrink-0">{date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</span></div>
                      <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-orange">Read article <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
          {!posts.length && <div className="rounded-2xl border border-dashed border-slate-300 p-12 text-center"><p className="font-semibold text-brand-navy">No articles published yet</p><p className="mt-2 text-sm text-slate-500">Please check back soon.</p><Link href="/services" className="mt-5 inline-block"><Button>Explore services</Button></Link></div>}
        </div>
      </section>
    </PublicLayout>
  );
}