/**
 * markdownToHtml — the sanitized mini-markdown renderer. Lessons rely on
 * ### sub-headings, lists, bold and code fences.
 */
import { describe, expect, it } from 'vitest';
import { markdownToHtml } from '../markdown';

describe('markdownToHtml', () => {
  it('renders ### and #### as sanitized headings', () => {
    const html = markdownToHtml('### Adding fractions\n#### Common mistake\nbody');
    expect(html).toContain('<h3 class="md-heading">Adding fractions</h3>');
    expect(html).toContain('<h4 class="md-heading">Common mistake</h4>');
  });

  it('keeps bold, lists and code fences working', () => {
    const html = markdownToHtml('**Key** point\n- one\n- two\n```\n1/5+2/5=3/5\n```');
    expect(html).toContain('<strong>Key</strong>');
    expect(html).toContain('<li>one</li>');
    expect(html).toContain('<pre');
    expect(html).toContain('1/5+2/5=3/5');
  });

  it('renders inline and display LaTeX math via KaTeX', () => {
    const html = markdownToHtml('Half of $a+b$ is below:\n\n$$ \\frac{a+b}{2} $$');
    expect(html).toContain('katex');
    expect(html).toContain('lws-formula');
    // KaTeX escapes its input — raw LaTeX never leaks as HTML.
    expect(html).not.toContain('<frac');
  });

  it('renders **Answer:** lines as a highlighted card', () => {
    const html = markdownToHtml('**Answer:** 3/5');
    expect(html).toContain('lws-answer');
    expect(html).toContain('3/5');
  });

  it('keeps quiz fences as code (splitQuiz handles them upstream)', () => {
    const fence = '`'.repeat(3);
    const html = markdownToHtml(`${fence}quiz\n[{"question":"q"}]\n${fence}`);
    expect(html).toContain('lws-diagram');
    expect(html).not.toContain('<question>');
  });

  it('renders \\`\\`\\`illustration fences as a captioned figure', () => {
    const fence = '`'.repeat(3);
    const json = JSON.stringify({
      url: '/api/images/' + 'a'.repeat(40) + '.png',
      alt: 'Playlist set "A" <x>',
      caption: 'Notice the four songs.',
    });
    const html = markdownToHtml(`${fence}illustration\n${json}\n${fence}`);
    expect(html).toContain('<figure class="lws-figure"');
    expect(html).toContain('<img src="/api/images/');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('Notice the four songs.');
    expect(html).not.toContain('<x>'); // alt escaped
  });

  it('rejects illustration fences with foreign URLs (XSS guard)', () => {
    const fence = '`'.repeat(3);
    const json = JSON.stringify({ url: 'https://evil.example/x.png', alt: 'x' });
    const html = markdownToHtml(`${fence}illustration\n${json}\n${fence}`);
    // Not rendered as an image — the URL may appear as inert escaped text.
    expect(html).not.toContain('<img');
    expect(html).not.toContain('src="https');
    expect(html).not.toContain('<figure');
  });

  it('does not treat plain dollar prices as math', () => {
    const html = markdownToHtml('It costs $5 today.');
    expect(html).toContain('$5');
    expect(html).not.toContain('katex');
  });

  it('escapes raw HTML so nothing unsanitized survives', () => {
    const html = markdownToHtml('### <script>alert(1)</script>\n<img src=x onerror=1>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
  });
});
