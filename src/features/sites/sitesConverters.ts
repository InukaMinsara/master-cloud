import JSZip from 'jszip';
import { MasterSiteDocumentTab, SitePage, SiteSection, SiteThemePreset } from './types';
import { getSiteThemeById } from './sitesThemes';
import { DRAW_TEMPLATES } from '@/features/draw/drawTemplates';
import { DrawConverters } from '@/features/draw/drawConverters';

const escHtml = (s: string = ''): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function renderEmbedDiagramSvg(templateId?: string): string {
  const tpl = DRAW_TEMPLATES.find((t) => t.id === templateId) || DRAW_TEMPLATES[0];
  const pages = tpl.buildPages();
  if (!pages[0]) return '';
  return DrawConverters.exportSvgString(pages[0], tpl.name, { includeBackground: true, padding: 32 });
}

function sectionToneStyle(section: SiteSection, theme: SiteThemePreset): string {
  const tone = section.props.tone || 'surface';
  if (tone === 'contrast') {
    return `background:linear-gradient(135deg, ${theme.primaryColor}, ${theme.accentColor});color:#ffffff;`;
  }
  if (tone === 'accent') {
    return `background:${theme.subtleColor};border-bottom:1px solid ${theme.borderColor};`;
  }
  if (tone === 'subtle') {
    return `background:${theme.subtleColor};color:${theme.textColor};`;
  }
  return `background:${theme.surfaceColor};color:${theme.textColor};`;
}

function renderSectionHtml(section: SiteSection, theme: SiteThemePreset, navIsMultiFile: boolean): string {
  if (section.visible === false) return '';
  const p = section.props;
  const pad = p.padding === 'spacious' ? '64px 24px' : p.padding === 'compact' ? '28px 24px' : '48px 24px';
  const styleAttr = `style="padding:${pad};${sectionToneStyle(section, theme)}"`;
  const targetHref = (slug?: string) => {
    const clean = (slug || 'home').replace(/^\/+/, '');
    if (navIsMultiFile) return clean === 'home' ? 'index.html' : `${clean}.html`;
    return `#page-${clean}`;
  };

  switch (section.type) {
    case 'hero':
      return `<section ${styleAttr}><div class="ms-container" style="text-align:${p.align || 'center'};max-width:840px;">` +
        (p.eyebrow ? `<div class="ms-badge">${escHtml(p.eyebrow)}</div>` : '') +
        `<h1 class="ms-h1">${escHtml(p.heading || '')}</h1>` +
        (p.subheading ? `<p class="ms-sub">${escHtml(p.subheading)}</p>` : '') +
        `<div class="ms-actions" style="justify-content:${p.align === 'left' ? 'flex-start' : 'center'};">` +
        (p.primaryCtaLabel ? `<a class="ms-btn ms-btn-primary" href="${escHtml(targetHref(p.primaryCtaTarget))}">${escHtml(p.primaryCtaLabel)}</a>` : '') +
        (p.secondaryCtaLabel ? `<a class="ms-btn ms-btn-outline" href="${escHtml(targetHref(p.secondaryCtaTarget))}">${escHtml(p.secondaryCtaLabel)}</a>` : '') +
        `</div></div></section>`;

    case 'metrics':
      return `<section ${styleAttr}><div class="ms-container">` +
        (p.heading ? `<h3 style="text-align:center;margin:0 0 24px;font-size:18px;opacity:0.85;">${escHtml(p.heading)}</h3>` : '') +
        `<div class="ms-grid ms-cols-${p.columns || 4}">` +
        (p.items || [])
          .map(
            (it) =>
              `<div class="ms-card" style="text-align:center;"><div style="font-size:28px;font-weight:800;color:${theme.primaryColor};">${escHtml(it.title)}</div><div style="font-size:13px;color:${theme.mutedColor};margin-top:4px;">${escHtml(it.description)}</div></div>`
          )
          .join('') +
        `</div></div></section>`;

    case 'features':
    case 'team':
      return `<section ${styleAttr}><div class="ms-container">` +
        (p.eyebrow ? `<div class="ms-eyebrow">${escHtml(p.eyebrow)}</div>` : '') +
        (p.heading ? `<h2 class="ms-h2">${escHtml(p.heading)}</h2>` : '') +
        (p.subheading ? `<p class="ms-sub">${escHtml(p.subheading)}</p>` : '') +
        `<div class="ms-grid ms-cols-${p.columns || 3}" style="margin-top:28px;">` +
        (p.items || [])
          .map(
            (it) =>
              `<div class="ms-card">` +
              (it.badge ? `<span class="ms-pill">${escHtml(it.badge)}</span>` : '') +
              `<h3 style="margin:8px 0 4px;font-size:17px;">${escHtml(it.title)}</h3>` +
              (it.subtitle ? `<div style="font-size:12px;color:${theme.primaryColor};font-weight:600;margin-bottom:6px;">${escHtml(it.subtitle)}</div>` : '') +
              `<p style="margin:0;font-size:14px;color:${theme.mutedColor};line-height:1.55;">${escHtml(it.description)}</p>` +
              `</div>`
          )
          .join('') +
        `</div></div></section>`;

    case 'pricing':
      return `<section ${styleAttr}><div class="ms-container">` +
        (p.eyebrow ? `<div class="ms-eyebrow" style="text-align:center;">${escHtml(p.eyebrow)}</div>` : '') +
        (p.heading ? `<h2 class="ms-h2" style="text-align:center;">${escHtml(p.heading)}</h2>` : '') +
        (p.subheading ? `<p class="ms-sub" style="text-align:center;margin:8px auto 0;">${escHtml(p.subheading)}</p>` : '') +
        `<div class="ms-grid ms-cols-${p.columns || 3}" style="margin-top:28px;">` +
        (p.items || [])
          .map(
            (it) =>
              `<div class="ms-card" style="${it.highlighted ? `border:2px solid ${theme.primaryColor};box-shadow:0 10px 25px rgba(8,145,178,0.12);` : ''}">` +
              (it.badge ? `<span class="ms-pill">${escHtml(it.badge)}</span>` : '') +
              `<h3 style="margin:6px 0;">${escHtml(it.title)}</h3>` +
              `<div style="font-size:30px;font-weight:800;margin:8px 0;">${escHtml(it.price || '')}<span style="font-size:13px;font-weight:500;color:${theme.mutedColor};">${escHtml(it.period || '')}</span></div>` +
              `<p style="font-size:13px;color:${theme.mutedColor};">${escHtml(it.description)}</p>` +
              `<ul style="padding-left:18px;font-size:13px;line-height:1.7;">${(it.bullets || []).map((b) => `<li>${escHtml(b)}</li>`).join('')}</ul>` +
              (it.ctaLabel ? `<div style="margin-top:14px;"><span class="ms-btn ms-btn-primary" style="display:block;text-align:center;">${escHtml(it.ctaLabel)}</span></div>` : '') +
              `</div>`
          )
          .join('') +
        `</div></div></section>`;

    case 'faq':
      return `<section ${styleAttr}><div class="ms-container" style="max-width:780px;">` +
        (p.eyebrow ? `<div class="ms-eyebrow">${escHtml(p.eyebrow)}</div>` : '') +
        (p.heading ? `<h2 class="ms-h2">${escHtml(p.heading)}</h2>` : '') +
        `<div style="margin-top:20px;display:flex;flex-direction:column;gap:10px;">` +
        (p.items || [])
          .map(
            (it, idx) =>
              `<details class="ms-card" ${idx === 0 ? 'open' : ''}><summary style="font-weight:600;cursor:pointer;">${escHtml(it.title)}</summary><p style="margin:10px 0 0;font-size:14px;color:${theme.mutedColor};line-height:1.6;">${escHtml(it.description)}</p></details>`
          )
          .join('') +
        `</div></div></section>`;

    case 'media-split':
      return `<section ${styleAttr}><div class="ms-container ms-grid ms-cols-2" style="align-items:center;">` +
        `<div>` +
        (p.eyebrow ? `<div class="ms-eyebrow">${escHtml(p.eyebrow)}</div>` : '') +
        (p.heading ? `<h2 class="ms-h2">${escHtml(p.heading)}</h2>` : '') +
        (p.subheading ? `<p class="ms-sub">${escHtml(p.subheading)}</p>` : '') +
        (p.primaryCtaLabel ? `<div style="margin-top:18px;"><a class="ms-btn ms-btn-primary" href="${escHtml(targetHref(p.primaryCtaTarget))}">${escHtml(p.primaryCtaLabel)}</a></div>` : '') +
        `</div>` +
        `<div class="ms-card" style="background:${theme.subtleColor};min-height:220px;display:flex;align-items:center;justify-content:center;text-align:center;"><div><strong>${escHtml(p.imageCaption || 'Visual Showcase')}</strong></div></div>` +
        `</div></section>`;

    case 'rich-text':
      return `<section ${styleAttr}><div class="ms-container" style="max-width:820px;text-align:${p.align || 'left'};">` +
        (p.eyebrow ? `<div class="ms-eyebrow">${escHtml(p.eyebrow)}</div>` : '') +
        (p.heading ? `<h2 class="ms-h2">${escHtml(p.heading)}</h2>` : '') +
        (p.body || '')
          .split('\n\n')
          .map((para) => `<p style="font-size:15px;line-height:1.75;color:${theme.mutedColor};margin:14px 0 0;">${escHtml(para)}</p>`)
          .join('') +
        `</div></section>`;

    case 'embed-form':
      return `<section ${styleAttr}><div class="ms-container" style="max-width:640px;">` +
        (p.eyebrow ? `<div class="ms-eyebrow">${escHtml(p.eyebrow)}</div>` : '') +
        (p.heading ? `<h2 class="ms-h2">${escHtml(p.heading)}</h2>` : '') +
        (p.subheading ? `<p class="ms-sub">${escHtml(p.subheading)}</p>` : '') +
        `<form class="ms-card" style="margin-top:20px;display:flex;flex-direction:column;gap:14px;" onsubmit="event.preventDefault();this.querySelector('.ms-form-done').style.display='block';">` +
        (p.items || [])
          .map(
            (f) =>
              `<label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;"><span>${escHtml(f.title)}</span>` +
              (f.subtitle === 'textarea'
                ? `<textarea rows="3" placeholder="${escHtml(f.description)}" style="padding:10px;border-radius:8px;border:1px solid ${theme.borderColor};"></textarea>`
                : `<input type="${escHtml(f.subtitle || 'text')}" placeholder="${escHtml(f.description)}" style="padding:10px;border-radius:8px;border:1px solid ${theme.borderColor};" />`) +
              `</label>`
          )
          .join('') +
        `<button type="submit" class="ms-btn ms-btn-primary">${escHtml(p.primaryCtaLabel || 'Submit')}</button>` +
        `<div class="ms-form-done" style="display:none;color:#059669;font-size:13px;font-weight:600;">${escHtml(p.embedSuccessMessage || 'Submitted successfully.')}</div>` +
        `</form></div></section>`;

    case 'embed-diagram': {
      const svg = renderEmbedDiagramSvg(p.embedTemplateId);
      return `<section ${styleAttr}><div class="ms-container">` +
        (p.eyebrow ? `<div class="ms-eyebrow" style="text-align:center;">${escHtml(p.eyebrow)}</div>` : '') +
        (p.heading ? `<h2 class="ms-h2" style="text-align:center;">${escHtml(p.heading)}</h2>` : '') +
        `<div class="ms-card" style="margin-top:20px;overflow:auto;">${svg}</div></div></section>`;
    }

    case 'cta-banner':
      return `<section ${styleAttr}><div class="ms-container" style="text-align:center;max-width:760px;">` +
        `<h2 class="ms-h2" style="color:inherit;">${escHtml(p.heading || '')}</h2>` +
        (p.subheading ? `<p style="opacity:0.9;font-size:15px;">${escHtml(p.subheading)}</p>` : '') +
        (p.primaryCtaLabel ? `<div style="margin-top:18px;"><a class="ms-btn" style="background:#fff;color:${theme.primaryColor};font-weight:700;" href="${escHtml(targetHref(p.primaryCtaTarget))}">${escHtml(p.primaryCtaLabel)}</a></div>` : '') +
        `</div></section>`;

    case 'divider':
    default:
      return `<div style="border-top:1px solid ${theme.borderColor};margin:12px auto;max-width:1100px;"></div>`;
  }
}

export function buildThemeStylesheet(theme: SiteThemePreset): string {
  return `:root{--bg:${theme.bgColor};--surface:${theme.surfaceColor};--text:${theme.textColor};--muted:${theme.mutedColor};--primary:${theme.primaryColor};--accent:${theme.accentColor};--border:${theme.borderColor};--radius:${theme.borderRadius}px;}
*{box-sizing:border-box;}
body{margin:0;background:var(--bg);color:var(--text);font-family:${theme.fontBody};-webkit-font-smoothing:antialiased;}
.ms-nav{position:sticky;top:0;z-index:20;backdrop-filter:blur(10px);background:${theme.isDark ? 'rgba(9,13,22,0.88)' : 'rgba(255,255,255,0.9)'};border-bottom:1px solid var(--border);}
.ms-nav-inner{max-width:1140px;margin:0 auto;padding:12px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px;}
.ms-nav-links{display:flex;gap:18px;flex-wrap:wrap;}
.ms-nav-links a{text-decoration:none;color:var(--text);font-size:14px;font-weight:600;opacity:0.85;}
.ms-nav-links a:hover{color:var(--primary);opacity:1;}
.ms-container{max-width:1100px;margin:0 auto;}
.ms-h1{font-family:${theme.fontHeading};font-size:clamp(30px,5vw,50px);line-height:1.12;margin:12px 0;}
.ms-h2{font-family:${theme.fontHeading};font-size:clamp(22px,3vw,32px);line-height:1.22;margin:8px 0;}
.ms-sub{font-size:16px;color:var(--muted);line-height:1.65;max-width:680px;}
.ms-badge{display:inline-block;padding:5px 12px;border-radius:999px;background:${theme.primaryColor}1a;color:var(--primary);font-size:12px;font-weight:700;}
.ms-eyebrow{font-size:11px;font-weight:800;letter-spacing:0.08em;color:var(--primary);text-transform:uppercase;}
.ms-pill{display:inline-block;padding:2px 8px;border-radius:999px;background:${theme.primaryColor}18;color:var(--primary);font-size:11px;font-weight:700;}
.ms-actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:22px;}
.ms-btn{display:inline-block;padding:10px 20px;border-radius:10px;text-decoration:none;font-size:14px;font-weight:600;cursor:pointer;border:none;}
.ms-btn-primary{background:var(--primary);color:#fff;}
.ms-btn-outline{border:1px solid var(--border);color:var(--text);background:transparent;}
.ms-grid{display:grid;gap:18px;}
.ms-cols-2{grid-template-columns:repeat(2,minmax(0,1fr));}
.ms-cols-3{grid-template-columns:repeat(3,minmax(0,1fr));}
.ms-cols-4{grid-template-columns:repeat(4,minmax(0,1fr));}
@media(max-width:768px){.ms-cols-2,.ms-cols-3,.ms-cols-4{grid-template-columns:1fr;}}
.ms-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:20px;}
.ms-footer{border-top:1px solid var(--border);padding:24px;text-align:center;font-size:13px;color:var(--muted);}`;
}

export class SitesConverters {
  /**
   * Export responsive standalone HTML5 document for either a specific page (for multi-page ZIP)
   * or combined single-file portable portal.
   */
  static exportStandaloneHtml(
    site: MasterSiteDocumentTab,
    targetPage?: SitePage,
    options?: { multiFileNav?: boolean; externalCssHref?: string }
  ): string {
    const theme = getSiteThemeById(site.themeId);
    const navPages = site.pages.filter((p) => p.showInNav);
    const multiFileNav = options?.multiFileNav ?? false;

    const navHtml =
      `<header class="ms-nav"><div class="ms-nav-inner">` +
      `<div style="font-weight:800;font-size:16px;display:flex;align-items:center;gap:8px;"><span>${escHtml(site.faviconEmoji || '🌐')}</span><span>${escHtml(site.title)}</span></div>` +
      `<nav class="ms-nav-links">` +
      navPages
        .map((p) => {
          const href = multiFileNav
            ? p.slug === 'home'
              ? 'index.html'
              : `${escHtml(p.slug)}.html`
            : `#page-${escHtml(p.slug)}`;
          return `<a href="${href}">${escHtml(p.title)}</a>`;
        })
        .join('') +
      `</nav></div></header>`;

    const pagesToRender = targetPage ? [targetPage] : site.pages;
    const bodyHtml = pagesToRender
      .map(
        (pg) =>
          `<main id="page-${escHtml(pg.slug)}">` +
          pg.sections.map((sec) => renderSectionHtml(sec, theme, multiFileNav)).join('') +
          `</main>`
      )
      .join('');

    const footerHtml = site.showFooter
      ? `<footer class="ms-footer">${escHtml(site.footerText)}</footer>`
      : '';

    const headCss = options?.externalCssHref
      ? `<link rel="stylesheet" href="${escHtml(options.externalCssHref)}" />`
      : `<style>${buildThemeStylesheet(theme)}</style>`;

    return (
      `<!DOCTYPE html>\n<html lang="en">\n<head>\n` +
      `<meta charset="UTF-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n` +
      `<title>${escHtml(targetPage ? `${targetPage.title} — ${site.seoTitle || site.title}` : site.seoTitle || site.title)}</title>\n` +
      `<meta name="description" content="${escHtml(targetPage?.seoDescription || site.seoDescription || '')}" />\n` +
      `${headCss}\n</head>\n<body>\n${navHtml}\n${bodyHtml}\n${footerHtml}\n</body>\n</html>`
    );
  }

  /**
   * Build genuine deployable static site ZIP bundle using JSZip (index.html, per-page HTML, styles.css, sitemap.xml).
   */
  static async exportStaticZipBlob(site: MasterSiteDocumentTab): Promise<Blob> {
    const zip = new JSZip();
    const theme = getSiteThemeById(site.themeId);
    zip.file('styles.css', buildThemeStylesheet(theme));

    const urls: string[] = [];
    site.pages.forEach((pg, idx) => {
      const fileName = idx === 0 || pg.slug === 'home' ? 'index.html' : `${pg.slug}.html`;
      urls.push(fileName);
      zip.file(
        fileName,
        this.exportStandaloneHtml(site, pg, { multiFileNav: true, externalCssHref: 'styles.css' })
      );
    });

    const baseOrigin = `https://master.site/${site.slug || 'portal'}`;
    zip.file(
      'sitemap.xml',
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        urls.map((u) => `  <url><loc>${escHtml(baseOrigin)}/${escHtml(u)}</loc></url>`).join('\n') +
        `\n</urlset>`
    );

    zip.file(
      'site.msite.json',
      JSON.stringify({ format: 'msite', version: '1.0', ...site, historyPast: [], historyFuture: [] }, null, 2)
    );

    return await zip.generateAsync({ type: 'blob' });
  }

  static exportMsiteBlob(site: MasterSiteDocumentTab): Blob {
    const clean = {
      format: 'msite',
      version: '1.0',
      title: site.title,
      slug: site.slug,
      faviconEmoji: site.faviconEmoji,
      navLayout: site.navLayout,
      themeId: site.themeId,
      seoTitle: site.seoTitle,
      seoDescription: site.seoDescription,
      footerText: site.footerText,
      showFooter: site.showFooter,
      pages: site.pages,
      author: site.author,
      updatedAt: new Date().toISOString(),
    };
    return new Blob([JSON.stringify(clean, null, 2)], { type: 'application/x-master-site' });
  }

  static buildDocsBriefHtml(site: MasterSiteDocumentTab): string {
    return (
      `<h1>${escHtml(site.title)} — Website Content Brief</h1>` +
      `<p><strong>Published URL Slug:</strong> /${escHtml(site.slug)} · <strong>Pages:</strong> ${site.pages.length}</p>` +
      site.pages
        .map(
          (pg) =>
            `<h2>Page: ${escHtml(pg.title)} (/${escHtml(pg.slug)})</h2>` +
            `<p><em>${escHtml(pg.seoDescription)}</em></p>` +
            pg.sections
              .map(
                (sec) =>
                  `<h3>[${escHtml(sec.label)}] ${escHtml(sec.props.heading || '')}</h3>` +
                  (sec.props.subheading ? `<p>${escHtml(sec.props.subheading)}</p>` : '') +
                  (sec.props.body ? `<p>${escHtml(sec.props.body)}</p>` : '')
              )
              .join('')
        )
        .join('<hr/>')
    );
  }

  static printSitePage(site: MasterSiteDocumentTab, page: SitePage): void {
    const html = this.exportStandaloneHtml(site, page, { multiFileNav: false });
    const win = window.open('', '_blank', 'width=1100,height=800');
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.onload = () => setTimeout(() => win.print(), 180);
  }
}
