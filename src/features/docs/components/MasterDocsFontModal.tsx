import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Type,
  Search,
  Upload,
  Globe,
  Check,
  Trash2,
  Sparkles,
  Download,
  Filter,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import {
  FontService,
  SUPPORTED_LANGUAGES,
  CURATED_FONTS,
  FontDefinition,
  CustomUploadedFont,
} from '../services/fontService';
import { EditorEngine } from '../editorEngine';
import { toast } from 'sonner';

export const MasterDocsFontModal: React.FC = () => {
  const { isFontModalOpen, setIsFontModalOpen } = useMasterDocsStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [previewText, setPreviewText] = useState('ශ්‍රී ලංකා • The quick brown fox • தமிழ்');
  const [customFonts, setCustomFonts] = useState<CustomUploadedFont[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  // Load custom fonts and rehydrate on open
  useEffect(() => {
    if (isFontModalOpen) {
      FontService.rehydrateCustomFonts();
      setCustomFonts(FontService.getCustomFonts());
    }
  }, [isFontModalOpen]);

  // Dismiss on Escape key
  useEffect(() => {
    if (!isFontModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFontModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFontModalOpen, setIsFontModalOpen]);

  if (!isFontModalOpen) return null;

  // Handle uploading font file (.ttf, .otf, .woff, .woff2)
  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['ttf', 'otf', 'woff', 'woff2'].includes(ext)) {
      toast.error('Unsupported file. Please select a .ttf, .otf, .woff, or .woff2 font file.');
      return;
    }

    setIsUploading(true);
    try {
      toast.loading(`Installing font "${file.name}"...`);
      const registered = await FontService.registerUploadedFont(file);
      setCustomFonts(FontService.getCustomFonts());
      toast.dismiss();
      toast.success(`Font "${registered.name}" uploaded and installed!`);

      // Automatically apply to selection
      EditorEngine.applyFontFamily(registered.name);
    } catch (err: any) {
      toast.dismiss();
      toast.error(`Font upload failed: ${err.message}`);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyFont = (fontFamily: string, isGoogleFont?: boolean) => {
    if (isGoogleFont) {
      FontService.loadGoogleFont(fontFamily);
    }
    EditorEngine.applyFontFamily(fontFamily);
    toast.success(`Applied font "${fontFamily}"`);
  };

  const handleDeleteCustomFont = (id: string, name: string) => {
    FontService.removeCustomFont(id);
    setCustomFonts(FontService.getCustomFonts());
    toast.info(`Removed custom font "${name}"`);
  };

  // Convert custom uploaded fonts into FontDefinition format
  const mappedCustomFonts: FontDefinition[] = customFonts.map((cf) => ({
    id: cf.id,
    name: cf.name,
    family: cf.name,
    category: 'display',
    language: 'sinhala',
    languageScript: 'Custom Font',
    isGoogleFont: false,
    isCustom: true,
  }));

  const allAvailableFonts: FontDefinition[] = [...mappedCustomFonts, ...CURATED_FONTS];

  // Filter fonts
  const filteredFonts = allAvailableFonts.filter((f) => {
    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = f.name.toLowerCase().includes(q);
      const matchLang = f.languageScript.toLowerCase().includes(q);
      if (!matchName && !matchLang) return false;
    }

    // Language filter
    if (selectedLanguage !== 'all') {
      if (selectedLanguage === 'uploaded') {
        if (!f.isCustom) return false;
      } else if (f.language !== selectedLanguage && !f.isCustom) {
        return false;
      }
    }

    // Category filter
    if (selectedCategory !== 'all') {
      if (f.category !== selectedCategory) return false;
    }

    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in-50 duration-150 select-none p-4">
      <div className="w-full max-w-4xl h-[85vh] rounded-2xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden">
        {/* Hidden Font Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          className="hidden"
          onChange={handleFontUpload}
        />

        {/* Modal Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/60 bg-secondary/30">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <Type className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-base text-foreground">
                  Master Font Hub &amp; Languages
                </h2>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-500 border border-blue-500/20">
                  34 LANGUAGES &bull; 3000+ FONTS
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Browse Sinhala, Tamil, English, Indic, Arabic &amp; International fonts, or upload your own font files (.ttf, .otf, .woff).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="default"
              size="sm"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-3 text-xs gap-1.5 font-semibold bg-[#185abd] hover:bg-[#124b9f] text-white shadow-xs"
            >
              <Upload className="h-4 w-4" />
              <span>Upload Font (ෆොන්ට් Upload)</span>
            </Button>

            <button
              onClick={() => setIsFontModalOpen(false)}
              className="p-1.5 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="p-4 border-b border-border/60 bg-card space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search font by name (Abhaya, Iskoola, Aptos...)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>

            {/* Language Selector Dropdown (34 Languages) */}
            <div className="relative">
              <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <select
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="w-full h-9 pl-9 pr-3 text-xs rounded-md border border-border bg-card text-foreground"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
                <option value="uploaded">Uploaded Fonts (මගේ Fonts - {customFonts.length})</option>
              </select>
            </div>

            {/* Custom Preview Text Input */}
            <div>
              <Input
                placeholder="Type custom preview text..."
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto text-xs pb-0.5">
            {[
              { id: 'all', label: 'All Styles' },
              { id: 'sans-serif', label: 'Sans-Serif' },
              { id: 'serif', label: 'Serif' },
              { id: 'display', label: 'Display' },
              { id: 'handwriting', label: 'Handwriting' },
              { id: 'monospace', label: 'Monospace / Code' },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors shrink-0 ${
                  selectedCategory === cat.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Font Cards Grid */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredFonts.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
              <Type className="h-10 w-10 opacity-30" />
              <p className="text-sm font-medium">No fonts match your criteria.</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedLanguage('all');
                  setSelectedCategory('all');
                }}
                className="text-xs"
              >
                Reset Filters
              </Button>
            </div>
          ) : (
            filteredFonts.map((f) => {
              // Preload Google Font on render
              if (f.isGoogleFont) {
                FontService.loadGoogleFont(f.family);
              }

              return (
                <div
                  key={f.id}
                  className="p-4 rounded-xl border border-border bg-secondary/20 hover:bg-secondary/60 hover:border-blue-500/50 transition-all flex flex-col justify-between group shadow-xs hover:shadow-md"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-xs text-foreground group-hover:text-blue-500 transition-colors">
                          {f.name}
                        </h4>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-secondary text-muted-foreground font-medium">
                            {f.languageScript}
                          </span>
                          <span className="text-[10px] uppercase font-semibold text-blue-500/80">
                            {f.category}
                          </span>
                          {f.isCustom && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
                              Uploaded
                            </span>
                          )}
                        </div>
                      </div>

                      {f.isCustom && (
                        <button
                          onClick={() => handleDeleteCustomFont(f.id, f.name)}
                          className="p-1 rounded-md text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"
                          title="Delete custom font"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Live Preview Text in target font */}
                    <div
                      className="p-3 rounded-lg bg-card border border-border/50 min-h-[56px] flex items-center text-sm sm:text-base leading-relaxed break-words"
                      style={{ fontFamily: f.family }}
                    >
                      {previewText || f.sampleText || 'ශ්‍රී ලංකා • The quick brown fox'}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-border/40 flex items-center justify-between">
                    <span className="text-[11px] font-mono text-muted-foreground">
                      {f.family.split(',')[0]}
                    </span>
                    <Button
                      size="sm"
                      onClick={() => {
                        handleApplyFont(f.family, f.isGoogleFont);
                        setIsFontModalOpen(false);
                      }}
                      className="h-7 text-xs px-3 font-semibold bg-[#185abd] text-white hover:bg-[#124b9f]"
                    >
                      Apply Font
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Bottom Footer */}
        <div className="px-6 py-3 border-t border-border/60 bg-secondary/30 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Showing <strong>{filteredFonts.length}</strong> of {allAvailableFonts.length} fonts across 34 languages
          </span>
          <Button
            size="sm"
            onClick={() => setIsFontModalOpen(false)}
            className="h-8 text-xs px-4"
          >
            Done
          </Button>
        </div>
      </div>
    </div>
  );
};
