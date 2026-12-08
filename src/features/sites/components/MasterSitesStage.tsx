import React, { useMemo, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Plus,
  Menu,
  X,
  Check,
  ChevronDown,
  ChevronRight,
  Lock,
} from 'lucide-react';
import { useMasterSitesStore } from '../stores/useMasterSitesStore';
import { getSiteThemeById } from '../sitesThemes';
import { DRAW_TEMPLATES } from '@/features/draw/drawTemplates';
import { DrawConverters } from '@/features/draw/drawConverters';
import { SiteSection, SiteThemePreset } from '../types';
import { toast } from 'sonner';

const InlineDiagramPreview: React.FC<{ templateId?: string }> = ({ templateId }) => {
  const svgHtml = useMemo(() => {
    const tpl = DRAW_TEMPLATES.find((t) => t.id === templateId) || DRAW_TEMPLATES[0];
    const pages = tpl.buildPages();
    if (!pages[0]) return '';
    return DrawConverters.exportSvgString(pages[0], tpl.name, { includeBackground: true, padding: 28 });
  }, [templateId]);

  return (
    <div
      className="w-full overflow-x-auto rounded-xl border bg-white p-2 shadow-xs [&_svg]:w-full [&_svg]:h-auto [&_svg]:max-h-[420px]"
      dangerouslySetInnerHTML={{ __html: svgHtml }}
    />
  );
};

export const MasterSitesStage: React.FC = () => {
  const {
    tabs,
    activeTabId,
    selectedSectionId,
    selectSection,
    viewportMode,
    modeView,
    setModeView,
    switchPage,
    switchPageBySlug,
    moveSection,
    duplicateSection,
    deleteSection,
    addSection,
  } = useMasterSitesStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({});
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [submittedForms, setSubmittedForms] = useState<Record<string, boolean>>({});

  const activeSite = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = activeSite?.pages.find((p) => p.id === activeSite.activePageId) || activeSite?.pages[0];
  if (!activeSite || !activePage) return null;

  const theme = getSiteThemeById(activeSite.themeId);
  const navPages = activeSite.pages.filter((p) => p.showInNav);
  const isMobileFrame = viewportMode === 'mobile';
  const isPreview = modeView === 'preview';

  const frameWidthClass =
    viewportMode === 'mobile'
      ? 'w-[390px]'
      : viewportMode === 'tablet'
      ? 'w-[768px]'
      : 'w-full max-w-[1160px]';

  const handleCtaNavigate = (target?: string) => {
    if (!target) return;
    if (target.startsWith('http://') || target.startsWith('https://')) {
      if (isPreview) window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    switchPageBySlug(target);
  };

  const sectionWrapperStyle = (sec: SiteSection, th: SiteThemePreset): React.CSSProperties => {
    const tone = sec.props.tone || 'surface';
    const pad =
      sec.props.padding === 'spacious'
        ? isMobileFrame
          ? '36px 20px'
          : '64px 40px'
        : sec.props.padding === 'compact'
        ? '24px 28px'
        : isMobileFrame
        ? '32px 20px'
        : '48px 36px';

    if (tone === 'contrast') {
      return {
        padding: pad,
        background: `linear-gradient(135deg, ${th.primaryColor}, ${th.accentColor})`,
        color: '#ffffff',
      };
    }
    if (tone === 'accent') {
      return {
        padding: pad,
        backgroundColor: th.subtleColor,
        color: th.textColor,
        borderBottom: `1px solid ${th.borderColor}`,
      };
    }
    if (tone === 'subtle') {
      return {
        padding: pad,
        backgroundColor: th.subtleColor,
        color: th.textColor,
      };
    }
    return {
      padding: pad,
      backgroundColor: th.surfaceColor,
      color: th.textColor,
    };
  };

  const gridColsClass = (cols?: 2 | 3 | 4) => {
    if (isMobileFrame) return 'grid-cols-1';
    if (viewportMode === 'tablet') return 'grid-cols-2';
    if (cols === 4) return 'grid-cols-4';
    if (cols === 2) return 'grid-cols-2';
    return 'grid-cols-3';
  };

  const renderSectionContent = (sec: SiteSection) => {
    const p = sec.props;
    const radius = `${theme.borderRadius}px`;

    switch (sec.type) {
      case 'hero':
        return (
          <div className={`max-w-3xl mx-auto ${p.align === 'left' ? 'text-left' : 'text-center'}`}>
            {p.eyebrow && (
              <span
                className="inline-block px-3 py-1 rounded-full text-xs font-bold mb-3"
                style={{ backgroundColor: `${theme.primaryColor}1d`, color: theme.primaryColor }}
              >
                {p.eyebrow}
              </span>
            )}
            <h1
              className={`font-extrabold tracking-tight leading-tight ${
                isMobileFrame ? 'text-2xl' : 'text-4xl'
              }`}
              style={{ fontFamily: theme.fontHeading }}
            >
              {p.heading}
            </h1>
            {p.subheading && (
              <p className="mt-4 text-sm sm:text-base leading-relaxed" style={{ color: theme.mutedColor }}>
                {p.subheading}
              </p>
            )}
            <div
              className={`mt-6 flex flex-wrap gap-3 ${
                p.align === 'left' ? 'justify-start' : 'justify-center'
              }`}
            >
              {p.primaryCtaLabel && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCtaNavigate(p.primaryCtaTarget);
                  }}
                  className="px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-90 transition-opacity cursor-pointer"
                  style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}
                >
                  {p.primaryCtaLabel}
                </button>
              )}
              {p.secondaryCtaLabel && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCtaNavigate(p.secondaryCtaTarget);
                  }}
                  className="px-5 py-2.5 text-sm font-semibold border hover:opacity-80 transition-opacity cursor-pointer"
                  style={{ borderColor: theme.borderColor, color: theme.textColor, borderRadius: radius }}
                >
                  {p.secondaryCtaLabel}
                </button>
              )}
            </div>
          </div>
        );

      case 'metrics':
        return (
          <div className="max-w-5xl mx-auto">
            {p.heading && (
              <h3 className="text-center text-sm font-bold mb-5 opacity-80">{p.heading}</h3>
            )}
            <div className={`grid gap-4 ${gridColsClass(p.columns || 4)}`}>
              {(p.items || []).map((it) => (
                <div
                  key={it.id}
                  className="p-4 border text-center"
                  style={{
                    backgroundColor: theme.surfaceColor,
                    borderColor: theme.borderColor,
                    borderRadius: radius,
                  }}
                >
                  <div className="text-2xl font-extrabold" style={{ color: theme.primaryColor }}>
                    {it.title}
                  </div>
                  <div className="text-xs mt-1" style={{ color: theme.mutedColor }}>
                    {it.description}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'features':
      case 'team':
        return (
          <div className="max-w-5xl mx-auto">
            {p.eyebrow && (
              <div className="text-[11px] font-extrabold uppercase tracking-wider mb-1" style={{ color: theme.primaryColor }}>
                {p.eyebrow}
              </div>
            )}
            {p.heading && (
              <h2 className="text-2xl font-bold tracking-tight" style={{ fontFamily: theme.fontHeading }}>
                {p.heading}
              </h2>
            )}
            {p.subheading && (
              <p className="text-sm mt-2 max-w-2xl" style={{ color: theme.mutedColor }}>
                {p.subheading}
              </p>
            )}
            <div className={`grid gap-4 mt-6 ${gridColsClass(p.columns || 3)}`}>
              {(p.items || []).map((it) => (
                <div
                  key={it.id}
                  className="p-5 border transition-shadow hover:shadow-md"
                  style={{
                    backgroundColor: theme.surfaceColor,
                    borderColor: theme.borderColor,
                    borderRadius: radius,
                  }}
                >
                  {it.badge && (
                    <span
                      className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold mb-2"
                      style={{ backgroundColor: `${theme.primaryColor}1a`, color: theme.primaryColor }}
                    >
                      {it.badge}
                    </span>
                  )}
                  <h3 className="font-bold text-base">{it.title}</h3>
                  {it.subtitle && (
                    <div className="text-xs font-semibold mt-0.5 mb-1.5" style={{ color: theme.primaryColor }}>
                      {it.subtitle}
                    </div>
                  )}
                  <p className="text-xs leading-relaxed mt-1.5" style={{ color: theme.mutedColor }}>
                    {it.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        );

      case 'pricing':
        return (
          <div className="max-w-5xl mx-auto">
            <div className="text-center max-w-2xl mx-auto">
              {p.eyebrow && (
                <div className="text-[11px] font-extrabold uppercase tracking-wider mb-1" style={{ color: theme.primaryColor }}>
                  {p.eyebrow}
                </div>
              )}
              {p.heading && (
                <h2 className="text-2xl font-bold" style={{ fontFamily: theme.fontHeading }}>
                  {p.heading}
                </h2>
              )}
              {p.subheading && (
                <p className="text-sm mt-2" style={{ color: theme.mutedColor }}>
                  {p.subheading}
                </p>
              )}
            </div>
            <div className={`grid gap-5 mt-8 ${gridColsClass(p.columns || 3)}`}>
              {(p.items || []).map((it) => (
                <div
                  key={it.id}
                  className="p-5 flex flex-col justify-between border"
                  style={{
                    backgroundColor: theme.surfaceColor,
                    borderColor: it.highlighted ? theme.primaryColor : theme.borderColor,
                    borderWidth: it.highlighted ? 2 : 1,
                    borderRadius: radius,
                    boxShadow: it.highlighted ? `0 12px 28px ${theme.primaryColor}20` : undefined,
                  }}
                >
                  <div>
                    {it.badge && (
                      <span
                        className="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold mb-2"
                        style={{ backgroundColor: theme.primaryColor, color: '#ffffff' }}
                      >
                        {it.badge}
                      </span>
                    )}
                    <h3 className="font-bold text-lg">{it.title}</h3>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold">{it.price}</span>
                      <span className="text-xs" style={{ color: theme.mutedColor }}>
                        {it.period}
                      </span>
                    </div>
                    <p className="text-xs mt-2" style={{ color: theme.mutedColor }}>
                      {it.description}
                    </p>
                    <ul className="mt-4 space-y-2 text-xs">
                      {(it.bullets || []).map((b, i) => (
                        <li key={i} className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 shrink-0" style={{ color: theme.primaryColor }} />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {it.ctaLabel && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCtaNavigate('contact');
                      }}
                      className="mt-5 w-full py-2 rounded-lg text-xs font-bold text-white cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: theme.primaryColor }}
                    >
                      {it.ctaLabel}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );

      case 'faq':
        return (
          <div className="max-w-3xl mx-auto">
            {p.eyebrow && (
              <div className="text-[11px] font-extrabold uppercase tracking-wider mb-1" style={{ color: theme.primaryColor }}>
                {p.eyebrow}
              </div>
            )}
            {p.heading && (
              <h2 className="text-2xl font-bold mb-5" style={{ fontFamily: theme.fontHeading }}>
                {p.heading}
              </h2>
            )}
            <div className="space-y-2.5">
              {(p.items || []).map((it, idx) => {
                const isOpen = openFaqIds[it.id] ?? idx === 0;
                return (
                  <div
                    key={it.id}
                    className="border overflow-hidden"
                    style={{
                      backgroundColor: theme.surfaceColor,
                      borderColor: theme.borderColor,
                      borderRadius: radius,
                    }}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenFaqIds((prev) => ({ ...prev, [it.id]: !isOpen }));
                      }}
                      className="w-full flex items-center justify-between px-4 py-3 text-left text-sm font-semibold cursor-pointer"
                    >
                      <span>{it.title}</span>
                      {isOpen ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-3.5 text-xs leading-relaxed" style={{ color: theme.mutedColor }}>
                        {it.description}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );

      case 'media-split':
        return (
          <div className={`max-w-5xl mx-auto grid gap-8 items-center ${isMobileFrame ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <div className={p.imageSide === 'left' && !isMobileFrame ? 'order-2' : ''}>
              {p.eyebrow && (
                <div className="text-[11px] font-extrabold uppercase tracking-wider mb-1" style={{ color: theme.primaryColor }}>
                  {p.eyebrow}
                </div>
              )}
              <h2 className="text-2xl font-bold">{p.heading}</h2>
              {p.subheading && (
                <p className="text-sm mt-2.5 leading-relaxed" style={{ color: theme.mutedColor }}>
                  {p.subheading}
                </p>
              )}
              {p.items && p.items.length > 0 && (
                <div className="mt-4 space-y-2">
                  {p.items.map((it) => (
                    <div key={it.id} className="flex items-start gap-2 text-xs">
                      <Check className="h-4 w-4 mt-0.5 shrink-0" style={{ color: theme.primaryColor }} />
                      <div>
                        <strong>{it.title}: </strong>
                        <span style={{ color: theme.mutedColor }}>{it.description}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {p.primaryCtaLabel && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCtaNavigate(p.primaryCtaTarget);
                  }}
                  className="mt-5 px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer"
                  style={{ backgroundColor: theme.primaryColor }}
                >
                  {p.primaryCtaLabel}
                </button>
              )}
            </div>
            <div
              className="min-h-[210px] border p-6 flex flex-col items-center justify-center text-center"
              style={{
                background: `linear-gradient(135deg, ${theme.primaryColor}18, ${theme.accentColor}20)`,
                borderColor: theme.borderColor,
                borderRadius: radius,
              }}
            >
              <div
                className="h-12 w-12 rounded-2xl flex items-center justify-center text-white font-bold text-lg mb-3 shadow-md"
                style={{ backgroundColor: theme.primaryColor }}
              >
                {activeSite.faviconEmoji || '🌐'}
              </div>
              <div className="font-bold text-sm">{p.imageCaption || 'Visual Product Showcase'}</div>
              <div className="text-[11px] mt-1" style={{ color: theme.mutedColor }}>
                Adaptive Responsive Layout Block
              </div>
            </div>
          </div>
        );

      case 'rich-text':
        return (
          <div className={`max-w-3xl mx-auto ${p.align === 'center' ? 'text-center' : 'text-left'}`}>
            {p.eyebrow && (
              <div className="text-[11px] font-extrabold uppercase tracking-wider mb-1" style={{ color: theme.primaryColor }}>
                {p.eyebrow}
              </div>
            )}
            {p.heading && (
              <h2 className="text-2xl font-bold mb-3" style={{ fontFamily: theme.fontHeading }}>
                {p.heading}
              </h2>
            )}
            <div className="space-y-3 text-sm leading-relaxed" style={{ color: theme.mutedColor }}>
              {(p.body || '').split('\n\n').map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </div>
        );

      case 'embed-form':
        return (
          <div className="max-w-xl mx-auto">
            {p.eyebrow && (
              <div className="text-[11px] font-extrabold uppercase tracking-wider mb-1" style={{ color: theme.primaryColor }}>
                {p.eyebrow}
              </div>
            )}
            {p.heading && <h2 className="text-2xl font-bold">{p.heading}</h2>}
            {p.subheading && (
              <p className="text-xs mt-1.5 mb-5" style={{ color: theme.mutedColor }}>
                {p.subheading}
              </p>
            )}
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                setSubmittedForms((prev) => ({ ...prev, [sec.id]: true }));
                toast.success(p.embedSuccessMessage || 'Form submitted cleanly via Master Forms');
              }}
              className="p-5 border space-y-3.5"
              style={{
                backgroundColor: theme.surfaceColor,
                borderColor: theme.borderColor,
                borderRadius: radius,
              }}
            >
              {(p.items || []).map((f) => {
                const key = `${sec.id}:${f.id}`;
                return (
                  <label key={f.id} className="block space-y-1 text-xs font-semibold">
                    <span>{f.title}</span>
                    {f.subtitle === 'textarea' ? (
                      <textarea
                        rows={3}
                        value={formValues[key] || ''}
                        onChange={(e) => setFormValues((v) => ({ ...v, [key]: e.target.value }))}
                        placeholder={f.description}
                        className="w-full rounded-lg border p-2.5 text-xs font-normal focus:outline-none"
                        style={{
                          backgroundColor: theme.bgColor,
                          borderColor: theme.borderColor,
                          color: theme.textColor,
                        }}
                      />
                    ) : (
                      <input
                        type={f.subtitle || 'text'}
                        value={formValues[key] || ''}
                        onChange={(e) => setFormValues((v) => ({ ...v, [key]: e.target.value }))}
                        placeholder={f.description}
                        className="w-full rounded-lg border px-3 py-2 text-xs font-normal focus:outline-none"
                        style={{
                          backgroundColor: theme.bgColor,
                          borderColor: theme.borderColor,
                          color: theme.textColor,
                        }}
                      />
                    )}
                  </label>
                );
              })}
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg text-xs font-bold text-white cursor-pointer hover:opacity-90"
                style={{ backgroundColor: theme.primaryColor }}
              >
                {p.primaryCtaLabel || 'Submit Request'}
              </button>
              {submittedForms[sec.id] && (
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 text-xs font-semibold text-center">
                  {p.embedSuccessMessage || 'Submission captured via Master Forms!'}
                </div>
              )}
            </form>
          </div>
        );

      case 'embed-diagram':
        return (
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-5">
              {p.eyebrow && (
                <div className="text-[11px] font-extrabold uppercase tracking-wider mb-1" style={{ color: theme.primaryColor }}>
                  {p.eyebrow}
                </div>
              )}
              {p.heading && <h2 className="text-2xl font-bold">{p.heading}</h2>}
              {p.subheading && (
                <p className="text-xs mt-1.5" style={{ color: theme.mutedColor }}>
                  {p.subheading}
                </p>
              )}
            </div>
            <InlineDiagramPreview templateId={p.embedTemplateId} />
          </div>
        );

      case 'cta-banner':
        return (
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-2xl font-bold">{p.heading}</h2>
            {p.subheading && <p className="text-sm mt-2 opacity-90">{p.subheading}</p>}
            {p.primaryCtaLabel && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCtaNavigate(p.primaryCtaTarget);
                }}
                className="mt-5 px-5 py-2.5 rounded-lg text-xs font-bold bg-white shadow-md cursor-pointer hover:opacity-95"
                style={{ color: theme.primaryColor }}
              >
                {p.primaryCtaLabel}
              </button>
            )}
          </div>
        );

      case 'divider':
      default:
        return <div className="max-w-5xl mx-auto border-t" style={{ borderColor: theme.borderColor }} />;
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-secondary/40 p-4 sm:p-6 flex flex-col items-center">
      {isPreview && (
        <div className="w-full max-w-[1160px] mb-3 px-4 py-2 rounded-xl bg-card border border-border flex items-center justify-between text-xs shadow-sm">
          <div className="flex items-center gap-2 font-semibold">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Live Visitor Preview · master.site/{activeSite.slug}/{activePage.slug}</span>
          </div>
          <button
            type="button"
            onClick={() => setModeView('editor')}
            className="px-3 py-1 rounded-lg bg-[#0891b2] text-white font-semibold hover:bg-[#0e7490] cursor-pointer"
          >
            Back to Editor
          </button>
        </div>
      )}

      {/* Browser Mockup Frame Scaled to Viewport (Desktop / Tablet / Mobile) */}
      <div
        data-testid="master-sites-viewport"
        className={`${frameWidthClass} transition-all duration-300 rounded-2xl border border-border shadow-2xl overflow-hidden flex flex-col shrink-0`}
        style={{ backgroundColor: theme.bgColor, color: theme.textColor }}
      >
        {/* Browser Chrome Bar */}
        <div className="h-9 px-3 bg-muted/80 border-b border-border flex items-center justify-between text-[11px] text-muted-foreground select-none">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>
          <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-md bg-background/80 border border-border/60 font-mono text-[10px] truncate max-w-[65%]">
            <Lock className="h-2.5 w-2.5 text-emerald-500 shrink-0" />
            <span className="truncate">
              https://master.site/{activeSite.slug}
              {activePage.slug === 'home' ? '' : `/${activePage.slug}`}
            </span>
          </div>
          <div className="text-[10px] uppercase font-bold tracking-wider">{viewportMode}</div>
        </div>

        {/* Website Shell (Top Header / Sidebar Nav) */}
        <div className={`flex flex-1 ${activeSite.navLayout === 'sidebar' && !isMobileFrame ? 'flex-row' : 'flex-col'}`}>
          {/* Top Navbar Layout (or Mobile Header Drawer) */}
          {(activeSite.navLayout !== 'sidebar' || isMobileFrame) && (
            <header
              className="px-6 py-3.5 border-b flex items-center justify-between gap-4 sticky top-0 z-10 backdrop-blur-md"
              style={{
                backgroundColor: theme.isDark ? 'rgba(9,13,22,0.88)' : 'rgba(255,255,255,0.9)',
                borderColor: theme.borderColor,
              }}
            >
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <span>{activeSite.faviconEmoji || '🌐'}</span>
                <span>{activeSite.title}</span>
              </div>

              {isMobileFrame ? (
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  className="p-1.5 rounded-lg border cursor-pointer"
                  style={{ borderColor: theme.borderColor }}
                >
                  {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>
              ) : (
                <nav className="flex items-center gap-5">
                  {navPages.map((pg) => {
                    const active = pg.id === activePage.id;
                    return (
                      <button
                        key={pg.id}
                        type="button"
                        onClick={() => switchPage(pg.id)}
                        className="text-xs font-semibold transition-colors cursor-pointer"
                        style={{ color: active ? theme.primaryColor : theme.textColor }}
                      >
                        {pg.title}
                      </button>
                    );
                  })}
                </nav>
              )}
            </header>
          )}

          {isMobileFrame && mobileMenuOpen && (
            <div
              className="px-5 py-3 border-b space-y-2"
              style={{ backgroundColor: theme.subtleColor, borderColor: theme.borderColor }}
            >
              {navPages.map((pg) => (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => {
                    switchPage(pg.id);
                    setMobileMenuOpen(false);
                  }}
                  className="block w-full text-left text-xs font-semibold py-1 cursor-pointer"
                  style={{ color: pg.id === activePage.id ? theme.primaryColor : theme.textColor }}
                >
                  {pg.title}
                </button>
              ))}
            </div>
          )}

          {/* Sidebar Wiki Nav Layout on Desktop/Tablet */}
          {activeSite.navLayout === 'sidebar' && !isMobileFrame && (
            <aside
              className="w-56 border-r p-5 space-y-4 shrink-0"
              style={{ backgroundColor: theme.subtleColor, borderColor: theme.borderColor }}
            >
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <span>{activeSite.faviconEmoji || '🌐'}</span>
                <span>{activeSite.title}</span>
              </div>
              <nav className="space-y-1">
                {navPages.map((pg) => {
                  const active = pg.id === activePage.id;
                  return (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => switchPage(pg.id)}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? `${theme.primaryColor}1d` : 'transparent',
                        color: active ? theme.primaryColor : theme.textColor,
                      }}
                    >
                      {pg.title}
                    </button>
                  );
                })}
              </nav>
            </aside>
          )}

          {/* Main Page Sections */}
          <div className="flex-1">
            {activePage.sections.length === 0 ? (
              <div className="py-24 text-center space-y-3">
                <div className="text-sm font-semibold opacity-70">This page is empty</div>
                {!isPreview && (
                  <button
                    type="button"
                    onClick={() => addSection('hero')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0891b2] text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="h-4 w-4" /> Add Hero Section
                  </button>
                )}
              </div>
            ) : (
              activePage.sections.map((sec, idx) => {
                if (sec.visible === false && isPreview) return null;
                const isSelected = !isPreview && selectedSectionId === sec.id;
                return (
                  <div
                    key={sec.id}
                    onClick={() => !isPreview && selectSection(sec.id)}
                    style={sectionWrapperStyle(sec, theme)}
                    className={`relative group transition-all ${
                      !isPreview ? 'cursor-pointer' : ''
                    } ${sec.visible === false ? 'opacity-45' : ''} ${
                      isSelected ? 'ring-2 ring-inset ring-[#0891b2]' : ''
                    }`}
                  >
                    {!isPreview && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute top-2.5 right-3 z-10 flex items-center gap-1 px-2 py-1 rounded-xl border border-border bg-card/95 text-foreground shadow-md text-[10px] transition-opacity ${
                          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <span className="font-bold text-[#0891b2] px-1">{sec.label}</span>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSection(sec.id, 'up')}
                          className="p-1 rounded hover:bg-secondary disabled:opacity-30 cursor-pointer"
                          title="Move Section Up"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === activePage.sections.length - 1}
                          onClick={() => moveSection(sec.id, 'down')}
                          className="p-1 rounded hover:bg-secondary disabled:opacity-30 cursor-pointer"
                          title="Move Section Down"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateSection(sec.id)}
                          className="p-1 rounded hover:bg-secondary cursor-pointer"
                          title="Duplicate Section"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSection(sec.id)}
                          className="p-1 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                          title="Delete Section"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                    {renderSectionContent(sec)}
                  </div>
                );
              })
            )}

            {!isPreview && activePage.sections.length > 0 && (
              <div className="p-4 flex justify-center border-t border-dashed border-border/70">
                <button
                  type="button"
                  onClick={() => addSection('features')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#0891b2]/40 text-[#0891b2] hover:bg-cyan-500/10 text-xs font-semibold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Section Block
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        {activeSite.showFooter && (
          <footer
            className="px-6 py-5 border-t text-center text-xs"
            style={{ borderColor: theme.borderColor, color: theme.mutedColor }}
          >
            {activeSite.footerText}
          </footer>
        )}
      </div>
    </div>
  );
};
