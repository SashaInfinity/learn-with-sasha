/**
 * Shared Markdown renderer — sanitized with DOMPurify.
 *
 * Supported subset (everything the lessons emit):
 *  - fenced code blocks ```...```  (incl. the ```quiz fence handled upstream)
 *  - LaTeX math: display $$...$$ (rendered as a formula card) and inline $...$
 *    via KaTeX — KaTeX escapes its input, so its output is safe by design
 *  - inline `code`, **bold**, *italic*
 *  - bullet / ordered lists, ### / #### headings, paragraphs
 *  - a paragraph that starts with "**Answer:**" becomes a highlighted card
 *
 * Order: escape → transforms → sanitize the structural HTML → substitute the
 * pre-rendered KaTeX HTML (kept out of the sanitizer so its markup survives;
 * it contains no scripts and carries only class/style attributes KaTeX made).
 */
import React, { useMemo } from 'react';
import DOMPurify from 'dompurify';
import katex from 'katex';
import { diagramSvg, diagramFallbackSvg } from './diagram';

/** Rendered math placeholders: <!--m0--> etc., replaced after sanitizing. */
function renderMathToPlaceholders(src: string, mathStore: string[]): string {
  return (
    src
      // Display math first — $$ may wrap multiple lines.
      .replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr: string) => {
        mathStore.push(
          katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false }),
        );
        return `⟦m${mathStore.length - 1}⟧`;
      })
      // Inline math: no newlines inside; avoid matching plain prices like "$5" —
      // require a non-space right after $ and a non-space before the closing $.
      .replace(/\$([^\n$]+?\S)\$/g, (whole, expr: string) => {
        // "$5" alone (digits only) isn't math.
        if (/^\d+([.,]\d+)?$/.test(expr.trim())) return whole;
        mathStore.push(
          katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false }),
        );
        return `⟦m${mathStore.length - 1}⟧`;
      })
  );
}

export function markdownToHtml(markdown: string): string {
  if (!markdown) return '';

  // 1. Escape everything so no raw HTML from the model can survive.
  const escape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Pull out ``` fences and math FIRST; fences keep their content verbatim.
  const mathStore: string[] = [];
  const diagramStore: string[] = [];
  const figureStore: string[] = [];
  const segments = markdown.split(/(```[\s\S]*?```)/g);
  const htmlParts: string[] = [];

  for (const segment of segments) {
    const fenceMatch = segment.match(/^```(\w*)\n?([\s\S]*?)```$/);
    if (fenceMatch) {
      // AI-generated illustration fences render as a captioned figure.
      if (fenceMatch[1] === 'illustration') {
        try {
          const { url, alt, caption } = JSON.parse(fenceMatch[2].trim()) as {
            url: string;
            alt?: string;
            caption?: string;
          };
          // Only same-origin API images; attributes fully escaped.
          if (typeof url === 'string' && url.startsWith('/api/images/')) {
            const safeAlt = escape(alt ?? 'Lesson illustration');
            const safeCap = caption ? escape(caption) : '';
            figureStore.push(
              `<figure class="lws-figure"><img src="${escape(url)}" alt="${safeAlt}" loading="lazy" />${
                safeCap ? `<figcaption>${safeCap}</figcaption>` : ''
              }</figure>`,
            );
            htmlParts.push(`⟦f${figureStore.length - 1}⟧`);
            continue;
          }
        } catch {
          /* falls through to the plain-fence branch */
        }
      }
      // Diagram fences render as educational SVG illustrations; anything
      // invalid falls back to a clean styled panel — never a black box.
      if (fenceMatch[1] === 'diagram') {
        const raw = fenceMatch[2].trim();
        const svg = diagramSvg(raw) ?? diagramFallbackSvg(raw);
        diagramStore.push(`<div class="lws-illustration">${svg}</div>`);
        htmlParts.push(`⟦d${diagramStore.length - 1}⟧`);
        continue;
      }
      const code = escape(fenceMatch[2].replace(/\n$/, ''));
      htmlParts.push(`<pre class="lws-diagram"><code>${code}</code></pre>`);
      continue;
    }

    // Math → placeholders BEFORE escaping (raw LaTeX must stay unescaped);
    // the placeholder survives escaping untouched.
    const withMath = renderMathToPlaceholders(segment, mathStore);

    // Inline + block transforms on escaped text.
    const lines = escape(withMath).split('\n');
    let inUl = false;
    let inOl = false;
    const closeLists = () => {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine;
      // Sub-section headings (### / ####) — lessons use these to structure
      // their Core Concepts.
      const hMatch = line.match(/^(#{3,4})\s+(.*)$/);
      const ulMatch = line.match(/^\s*[-*•]\s+(.*)$/);
      const olMatch = line.match(/^\s*\d+\.\s+(.*)$/);

      if (hMatch) {
        closeLists();
        const tag = hMatch[1].length === 3 ? 'h3' : 'h4';
        htmlParts.push(`<${tag} class="md-heading">${inline(hMatch[2])}</${tag}>`);
      } else if (ulMatch) {
        if (inOl) {
          htmlParts.push('</ol>');
          inOl = false;
        }
        if (!inUl) {
          htmlParts.push('<ul class="list-disc list-inside my-2 space-y-1">');
          inUl = true;
        }
        htmlParts.push(`<li>${inline(ulMatch[1])}</li>`);
      } else if (olMatch) {
        if (inUl) {
          htmlParts.push('</ul>');
          inUl = false;
        }
        if (!inOl) {
          htmlParts.push('<ol class="list-decimal list-inside my-2 space-y-1">');
          inOl = true;
        }
        htmlParts.push(`<li>${inline(olMatch[1])}</li>`);
      } else {
        closeLists();
        const trimmed = line.trim();
        if (!trimmed) continue;
        // Display-math line → formula card.
        if (/^⟦m\d+⟧$/.test(trimmed)) {
          htmlParts.push(`<div class="lws-formula">${trimmed}</div>`);
          continue;
        }
        // "**Answer:** …" → highlighted result card (Easy Example finale).
        if (/^\*\*Answer:\*\*/.test(trimmed)) {
          htmlParts.push(
            `<p class="lws-answer">${inline(trimmed.replace(/^\*\*Answer:\*\*/, 'Answer: '))}</p>`,
          );
          continue;
        }
        htmlParts.push(`<p class="my-1">${inline(line)}</p>`);
      }
    }
    closeLists();
  }

  let rawHtml = htmlParts.join('\n');

  // 2. Sanitize the structural HTML (math is placeholder comments for now).
  rawHtml = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [
      'p',
      'br',
      'strong',
      'em',
      'ul',
      'ol',
      'li',
      'pre',
      'code',
      'span',
      'h3',
      'h4',
      'div',
    ],
    ALLOWED_ATTR: ['class'],
  });

  // 3. Substitute the KaTeX HTML and the diagram SVGs (both generated
  // locally with escaped fields, never from network HTML).
  rawHtml = rawHtml.replace(/⟦m(\d+)⟧/g, (_m, i: string) => mathStore[Number(i)] ?? '');
  rawHtml = rawHtml.replace(
    /⟦d(\d+)⟧/g,
    (_m, i: string) => diagramStore[Number(i)] ?? '',
  );
  return rawHtml.replace(/⟦f(\d+)⟧/g, (_m, i: string) => figureStore[Number(i)] ?? '');
}

/** Inline transforms: code, bold, italic. Input is already HTML-escaped. */
function inline(text: string): string {
  let out = text;
  // inline code first so its content isn't bolded/italicized
  out = out.replace(/`([^`]+)`/g, '<code class="lws-inline-code">$1</code>');
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*(.+?)\*/g, '<em>$1</em>');
  return out;
}

/** React component wrapper. Memoized so re-renders don't re-parse. */
export const Markdown: React.FC<{ content: string; className?: string }> = React.memo(
  function Markdown({ content, className }) {
    const html = useMemo(() => markdownToHtml(content), [content]);
    return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
  },
);
