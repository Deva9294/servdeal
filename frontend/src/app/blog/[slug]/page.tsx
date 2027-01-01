import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { BLOG_POSTS, getBlogBySlug } from '@/data/blog';
import { Badge } from '@/components/ui/Badge';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import { API_URL } from '@/lib/constants';

type BlogRecord = {
  slug: string;
  title: string;
  excerpt?: string;
  category?: string;
  tags?: string[];
  author?: string | { name?: string };
  createdAt?: string;
  date?: string;
  readTime?: string | number;
  image?: string;
  coverImage?: string;
  content?: string | string[];
};

async function getPost(slug: string): Promise<BlogRecord | null> {
  try {
    const response = await fetch(`${API_URL}/blogs/${encodeURIComponent(slug)}`, { next: { revalidate: 300 } });
    if (response.ok) {
      const payload = await response.json();
      if (payload?.data) return payload.data as BlogRecord;
    }
  } catch {
    // Use the bundled editorial copy if the blog API is temporarily unavailable.
  }
  return getBlogBySlug(slug) || null;
}

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return { title: 'Article Not Found' };
  return {
    title: post.title,
    description: post.excerpt || `Read ${post.title} on the ServDeal journal.`,
    openGraph: { title: post.title, description: post.excerpt || 'Practical home service guides from ServDeal.' },
  };
}

export default async function BlogDetailPage({ params }: Props) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();

  const author = typeof post.author === 'string' ? post.author : post.author?.name || 'ServDeal Editorial Team';
  const date = post.createdAt || post.date;
  const image = post.coverImage || post.image;
  const paragraphs = Array.isArray(post.content) ? post.content : (post.content || post.excerpt || '').split(/\n{2,}/).filter(Boolean);
  const related = BLOG_POSTS.filter((item) => item.slug !== slug).slice(0, 3);

  return (
    <PublicLayout>
      <article className="pb-20">
        <div className="border-b border-slate-100 bg-gradient-to-br from-orange-50 via-white to-blue-50 py-12 md:py-16">
          <div className="mx-auto max-w-4xl px-4 lg:px-6">
            <Link href="/blog" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-orange hover:underline"><ArrowLeft className="h-4 w-4" /> Back to journal</Link>
            <div className="mt-7"><Badge status="pending" className="bg-orange-100 text-orange-700">{post.category || post.tags?.[0] || 'ServDeal Guide'}</Badge></div>
            <h1 className="mt-4 max-w-3xl text-3xl font-bold leading-tight tracking-tight text-brand-navy md:text-5xl">{post.title}</h1>
            {post.excerpt && <p className="mt-5 max-w-2xl text-base leading-7 text-slate-600 md:text-lg">{post.excerpt}</p>}
            <p className="mt-5 text-sm text-slate-500">By {author}{date ? ` · ${new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}{post.readTime ? ` · ${post.readTime}${typeof post.readTime === 'number' ? ' min read' : ''}` : ''}</p>
          </div>
        </div>
        <div className="mx-auto max-w-3xl px-4 py-10 lg:px-6 md:py-14">
          <div className="mb-10 flex min-h-48 items-center justify-center overflow-hidden rounded-3xl bg-gradient-to-br from-orange-50 to-blue-50 text-7xl" style={image?.startsWith('http') ? { backgroundImage: `url("${image}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined} aria-label={post.title}>
            {!image?.startsWith('http') && (image || <BookOpen className="h-16 w-16 text-brand-orange" />)}
          </div>
          <div className="prose prose-slate max-w-none">
            {paragraphs.map((paragraph, index) => <p key={index} className="mb-5 text-base leading-8 text-slate-700">{paragraph}</p>)}
          </div>
          <div className="mt-12 rounded-3xl bg-[#0b1f4d] p-8 text-center text-white">
            <h2 className="text-2xl font-bold">Need a local service?</h2>
            <p className="mt-3 text-sm leading-6 text-white/70">Explore available services and professionals in your area.</p>
            <Link href="/services" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand-orange px-6 py-3 font-semibold text-white hover:bg-orange-600">Explore services <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {related.length > 0 && <div className="mt-14"><h2 className="text-xl font-bold text-brand-navy">More from the journal</h2><div className="mt-5 grid gap-3 sm:grid-cols-3">{related.map((item) => <Link key={item.slug} href={`/blog/${item.slug}`} className="rounded-xl border border-slate-200 p-4 text-sm font-semibold text-brand-navy transition hover:border-orange-200 hover:text-brand-orange">{item.title}</Link>)}</div></div>}
        </div>
      </article>
    </PublicLayout>
  );
}