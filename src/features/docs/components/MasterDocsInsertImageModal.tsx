import React, { useState } from 'react';
import { Image as ImageIcon, Upload, Link2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { EditorEngine } from '../editorEngine';
import { toast } from 'sonner';

export const MasterDocsInsertImageModal: React.FC = () => {
  const { isInsertImageOpen, setIsInsertImageOpen } = useMasterDocsStore();
  const [tab, setTab] = useState<'upload' | 'url'>('upload');
  const [imageUrl, setImageUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [widthPct, setWidthPct] = useState(80);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);

  if (!isInsertImageOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error('Please select an image file (PNG, JPEG, WebP, SVG)');
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const result = ev.target?.result as string;
        setPreviewSrc(result);
        if (!caption) setCaption(file.name.replace(/\.[^/.]+$/, ''));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleInsert = () => {
    const src = tab === 'upload' ? previewSrc : imageUrl;
    if (!src) {
      toast.error('Please select an image or provide a valid image URL');
      return;
    }

    EditorEngine.insertImage(src, caption, widthPct);
    setIsInsertImageOpen(false);
    setPreviewSrc(null);
    setImageUrl('');
    setCaption('');
    toast.success('Image inserted');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl p-6 text-foreground space-y-5">
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
              <ImageIcon className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-base">Insert Image</h3>
          </div>
          <button
            onClick={() => setIsInsertImageOpen(false)}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Source Toggle */}
        <div className="flex rounded-xl bg-secondary/60 p-1 text-xs">
          <button
            onClick={() => setTab('upload')}
            className={`flex-1 py-1.5 rounded-lg font-medium transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'upload' ? 'bg-background shadow-xs text-foreground' : 'text-muted-foreground'
            }`}
          >
            <Upload className="h-3.5 w-3.5" /> Upload File
          </button>
          <button
            onClick={() => setTab('url')}
            className={`flex-1 py-1.5 rounded-lg font-medium transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'url' ? 'bg-background shadow-xs text-foreground' : 'text-muted-foreground'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" /> Web URL
          </button>
        </div>

        {/* Upload Pane */}
        {tab === 'upload' ? (
          <div className="space-y-4">
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-border/80 hover:border-primary/60 rounded-xl p-6 cursor-pointer bg-secondary/20 transition-colors">
              <Upload className="h-8 w-8 text-muted-foreground mb-2" />
              <span className="text-xs font-semibold text-foreground">Click to upload or drag & drop</span>
              <span className="text-[11px] text-muted-foreground mt-0.5">PNG, JPG, SVG, WebP up to 25MB</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
            </label>
            {previewSrc && (
              <div className="relative rounded-xl overflow-hidden border border-border max-h-44 flex items-center justify-center bg-black/5">
                <img src={previewSrc} alt="Preview" className="max-h-44 object-contain" />
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <label className="text-xs font-medium text-foreground">Direct Image URL</label>
            <Input
              placeholder="https://example.com/photo.png"
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setPreviewSrc(e.target.value);
              }}
              className="text-xs"
            />
          </div>
        )}

        {/* Settings */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">Caption / Alt Text</label>
            <Input
              placeholder="Figure caption..."
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="text-xs"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">Width Size: {widthPct}%</label>
            <input
              type="range"
              min="20"
              max="100"
              step="5"
              value={widthPct}
              onChange={(e) => setWidthPct(Number(e.target.value))}
              className="w-full mt-2 accent-blue-600 cursor-pointer"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
          <Button variant="ghost" onClick={() => setIsInsertImageOpen(false)} className="text-xs">
            Cancel
          </Button>
          <Button variant="default" onClick={handleInsert} className="text-xs bg-blue-600 hover:bg-blue-700 text-white">
            Insert Image
          </Button>
        </div>
      </div>
    </div>
  );
};
