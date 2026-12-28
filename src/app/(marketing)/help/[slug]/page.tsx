import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { HELP_ARTICLES, findHelpArticle } from '@/features/help/help-articles';
import { pageMetadata } from '@/features/marketing/seo';
import { routes } from '@/shared/navigation/routes';

/** Every article is built ahead of time; an unknown slug is a 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return HELP_ARTICLES.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const article = findHelpArticle((await params).slug);
  if (!article) return {};
  return pageMetadata({ title: article.title, description: article.summary, path: routes.helpArticle(article.slug) });
}

export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const article = findHelpArticle((await params).slug);
  if (!article) notFound();

  return (
    <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <Link href={routes.help()} className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground no-underline hover:text-foreground">
        <ArrowLeft size={16} aria-hidden="true" /> Help centre
      </Link>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">{article.category}</p>
      <h1 className="mb-3 text-3xl font-extrabold tracking-tight">{article.title}</h1>
      <p className="mb-8 text-lg text-muted-foreground">{article.summary}</p>

      {article.sections.map((section) => (
        <section key={section.heading} className="mb-8">
          <h2 className="mb-3 text-xl font-bold">{section.heading}</h2>
          {section.paragraphs?.map((paragraph) => (
            <p key={paragraph} className="mb-3 leading-relaxed text-muted-foreground">{paragraph}</p>
          ))}
          {section.steps && (
            <ol className="mb-3 list-decimal space-y-2 pl-5 leading-relaxed text-muted-foreground">
              {section.steps.map((step) => <li key={step}>{step}</li>)}
            </ol>
          )}
        </section>
      ))}

      <div className="mt-12 rounded-xl border border-border bg-card p-5">
        <p className="mb-1 font-semibold">Still stuck?</p>
        <p className="text-sm text-muted-foreground">
          <Link href={routes.contact()} className="font-semibold text-primary no-underline">Contact us</Link> and tell us what you were trying to do.
        </p>
      </div>
    </article>
  );
}
