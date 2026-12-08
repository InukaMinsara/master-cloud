import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Database,
  Download,
  FolderSync,
  HardDrive,
  Laptop,
  Shield,
  WifiOff,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const STORAGE_MODES = [
  {
    title: 'Stream mode',
    subtitle: '0-byte local disk footprint',
    description: 'View your cloud files in Windows File Explorer without consuming local storage. Files are streamed only when an application opens them.',
    icon: Zap,
    color: 'text-blue-500',
    background: 'bg-blue-500/10',
    benefits: ['Consumes 0 bytes of local drive space', 'Instant directory listings', 'On-demand stream cache'],
  },
  {
    title: 'Smart hybrid mode',
    subtitle: 'Intelligent D: cache offloading',
    description: 'Frequently used files are cached on secondary storage while your Windows system drive is protected from unnecessary growth.',
    icon: Database,
    color: 'text-indigo-500',
    background: 'bg-indigo-500/10',
    benefits: ['Keeps the C: drive clear', 'Fast local access for active work', 'Automatic cache eviction'],
  },
  {
    title: 'Offline mirror mode',
    subtitle: 'Work without a connection',
    description: 'Pin selected folders for a local mirror and automatically synchronize changes when your Windows computer reconnects.',
    icon: WifiOff,
    color: 'text-emerald-500',
    background: 'bg-emerald-500/10',
    benefits: ['Offline access to pinned folders', 'Background synchronization', 'Conflict detection and resolution'],
  },
];

export function LocalDriveExperiencePage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-16 space-y-24 select-none">
      <section className="text-center max-w-3xl mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold tracking-wide">
          <Laptop className="h-3.5 w-3.5" />
          <span>Windows local drive architecture</span>
        </div>
        <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-foreground">Mount 10 TB directly into Windows File Explorer.</h1>
        <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
          Master Cloud transforms your cloud storage into a high-performance Windows virtual drive with native Explorer integration and zero local disk waste.
        </p>
      </section>

      <section className="space-y-8">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-black text-foreground">Three virtual filesystem modes</h2>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">Choose how your files are cached and synchronized on Windows.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {STORAGE_MODES.map((mode) => {
            const Icon = mode.icon;
            return (
              <article key={mode.title} className="p-8 rounded-3xl border border-border/80 bg-card shadow-sm hover:shadow-xl transition-all space-y-5 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className={`h-12 w-12 rounded-2xl ${mode.background} ${mode.color} flex items-center justify-center`}><Icon className="h-6 w-6" /></div>
                  <div><h3 className="text-lg font-bold text-foreground">{mode.title}</h3><span className="text-xs font-semibold text-primary">{mode.subtitle}</span></div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{mode.description}</p>
                  <div className="space-y-2 pt-2 border-t border-border/60">
                    {mode.benefits.map((benefit) => <div key={benefit} className="flex items-center gap-2 text-xs font-medium text-foreground"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />{benefit}</div>)}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="rounded-3xl border border-border/80 bg-card p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        <div className="space-y-4">
          <span className="text-xs font-bold uppercase tracking-wider text-primary">Windows shell integration</span>
          <h2 className="text-2xl sm:text-4xl font-black text-foreground tracking-tight">Windows right-click context menu</h2>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Manage cloud assets straight from Windows File Explorer. Pin files offline, free space, generate secure share links, and inspect version history without leaving your desktop.
          </p>
          <div className="space-y-2.5 pt-2">
            <div className="p-3 rounded-xl bg-secondary/50 border border-border/60 text-xs font-mono flex items-center justify-between"><span>Make available offline</span><span className="text-emerald-500 font-bold">1-click</span></div>
            <div className="p-3 rounded-xl bg-secondary/50 border border-border/60 text-xs font-mono flex items-center justify-between"><span>Free up local disk space</span><span className="text-blue-500 font-bold">0-byte local</span></div>
            <div className="p-3 rounded-xl bg-secondary/50 border border-border/60 text-xs font-mono flex items-center justify-between"><span>Copy Master Cloud share link</span><span className="text-purple-500 font-bold">Instant</span></div>
          </div>
        </div>
        <div className="p-6 rounded-2xl bg-secondary/30 border border-border/80 space-y-4 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-border/60 pb-3"><span className="font-bold text-foreground">Virtual Drive Status (M:)</span><Badge variant="success">ONLINE</Badge></div>
          <div className="space-y-2 text-[11px] text-muted-foreground">
            <div className="flex justify-between gap-4"><span>Mount point:</span><span className="font-bold text-foreground">M:\\ (or Z:\\)</span></div>
            <div className="flex justify-between gap-4"><span>VFS protocol:</span><span className="font-bold text-foreground">WebDAV HTTP/1.1</span></div>
            <div className="flex justify-between gap-4"><span>Cache directory:</span><span className="font-bold text-primary">D:\\MasterCloudCache</span></div>
            <div className="flex justify-between gap-4"><span>Windows C: impact:</span><span className="font-bold text-emerald-500">0 MB</span></div>
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-primary/30 bg-primary/5 p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold tracking-wide"><FolderSync className="h-3.5 w-3.5" />Windows file synchronization</div>
          <h2 className="text-2xl sm:text-4xl font-black text-foreground tracking-tight">A cloud drive that works like a local drive.</h2>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">Browse folders, open files, and save work using familiar Windows Explorer workflows while Master Cloud handles streaming, caching, and synchronization.</p>
          <Link to="/download"><Button variant="gradient" size="lg" className="rounded-2xl text-xs font-bold gap-2"><Download className="h-4 w-4" />Download for Windows</Button></Link>
        </div>
        <div className="rounded-2xl bg-card border border-border/80 p-6 space-y-3 shadow-sm">
          <div className="flex items-center gap-3"><HardDrive className="h-8 w-8 text-primary" /><div><div className="font-black text-foreground">MASTER CLOUD (Z:)</div><div className="text-xs text-muted-foreground">10 TB virtual storage</div></div></div>
          <div className="h-2 bg-muted rounded-full overflow-hidden"><div className="h-full w-[1%] bg-primary" /></div>
          <div className="flex justify-between text-xs"><span className="text-muted-foreground">Storage mode</span><span className="font-bold text-primary">Stream mode</span></div>
          <div className="flex justify-between text-xs"><span className="text-muted-foreground">Available space</span><span className="font-bold text-emerald-500">10.0 TB free</span></div>
        </div>
      </section>

      <section className="text-center space-y-6 max-w-2xl mx-auto pt-8">
        <h2 className="text-3xl font-black text-foreground">Ready to mount 10 TB storage in Windows?</h2>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link to="/download"><Button variant="gradient" size="lg" className="rounded-2xl text-xs font-bold gap-2"><Download className="h-4 w-4" />Download for Windows</Button></Link>
          <Link to="/signup"><Button variant="outline" size="lg" className="rounded-2xl text-xs font-bold"><Shield className="h-4 w-4 mr-2" />Get a free 10 TB account</Button></Link>
        </div>
      </section>
    </div>
  );
}
