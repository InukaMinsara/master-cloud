import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  FileCheck,
  FolderOpen,
  HardDrive,
  Laptop,
  Layers,
  Lock,
  Monitor,
  Shield,
  Wifi,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

const WINDOWS_EXE_URL = '/releases/MasterCloudSetup.exe';
const WINDOWS_MSI_URL = '/releases/MasterCloudSetup-x64.msi';
const WINDOWS_SHA256 = '7F2ECC8CCD7CB8CF0EAA7395848162A54F5DAA920CE8B32A7CE12F10297D4200';
const WINDOWS_VERSION = '1.0.0';
const WINDOWS_SIZE = '244.07 MB';

const INSTALL_STEPS = [
  { n: 1, icon: Download, title: 'Download', desc: 'Save the Windows installer.' },
  { n: 2, icon: Monitor, title: 'Install', desc: 'Run the guided Windows setup.' },
  { n: 3, icon: Lock, title: 'Sign in', desc: 'Connect your secure cloud account.' },
  { n: 4, icon: HardDrive, title: 'Mount drive', desc: 'Use your virtual drive in Explorer.' },
  { n: 5, icon: Layers, title: 'Choose mode', desc: 'Stream, cache, or work offline.' },
  { n: 6, icon: FolderOpen, title: 'Work normally', desc: 'Open files directly in Windows.' },
];

const COMPARISON = [
  { feature: '10 TB free cloud storage', web: true, windows: true },
  { feature: 'Access from any web browser', web: true, windows: false },
  { feature: 'Virtual drive in Windows File Explorer', web: false, windows: true },
  { feature: 'Stream mode with 0-byte local disk use', web: false, windows: true },
  { feature: 'Make folders available offline', web: false, windows: true },
  { feature: 'Crash-safe local cache', web: false, windows: true },
];

export function DownloadPage() {
  const [copied, setCopied] = React.useState(false);

  function download(url: string, filename: string, message: string) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(message);
  }

  function copyHash() {
    navigator.clipboard.writeText(WINDOWS_SHA256);
    setCopied(true);
    toast.success('SHA-256 checksum copied to clipboard');
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20 space-y-24 select-none">
      <section className="text-center space-y-6 max-w-3xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-bold tracking-wide border border-primary/20">
          <Cloud className="h-3.5 w-3.5" />
          <span>MASTER CLOUD FOR WINDOWS</span>
        </div>
        <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-foreground">
          Your 10 TB storage in Windows File Explorer.
        </h1>
        <p className="text-lg text-muted-foreground leading-relaxed">
          Install Master Cloud on Windows to mount a virtual drive, stream files on demand, and keep selected folders available offline.
        </p>
      </section>

      <section className="max-w-2xl mx-auto">
        <div className="rounded-3xl border-2 border-blue-500/40 bg-card p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0 border border-blue-500/20 shadow-inner">
                <Laptop className="h-7 w-7" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-black text-foreground">Master Cloud for Windows</h2>
                  <Badge className="text-[10px] bg-blue-600 text-white font-bold">v{WINDOWS_VERSION}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">Windows 10/11 (64-bit) · {WINDOWS_SIZE}</p>
              </div>
            </div>
            <Badge variant="outline" className="w-fit text-[10px] border-blue-500/40 text-blue-600 dark:text-blue-400">DESKTOP CLIENT</Badge>
          </div>

          <p className="text-sm text-muted-foreground leading-relaxed">
            Mount <b>MASTER CLOUD</b> directly in File Explorer. Stream files without filling your local disk, pin important folders for offline work, and manage everything from Windows.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-medium">
            <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/40 border border-border/60"><HardDrive className="h-4 w-4 text-blue-500" />10 TB virtual drive</div>
            <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/40 border border-border/60"><Zap className="h-4 w-4 text-amber-500" />On-demand file streaming</div>
            <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/40 border border-border/60"><Wifi className="h-4 w-4 text-emerald-500" />Offline folder support</div>
            <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/40 border border-border/60"><Shield className="h-4 w-4 text-indigo-500" />Secure account connection</div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/60">
            <Button
              onClick={() => download(WINDOWS_EXE_URL, 'MasterCloudSetup.exe', 'Downloading Master Cloud for Windows...')}
              size="lg"
              className="h-12 text-xs font-bold gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/25"
            >
              <Download className="h-4 w-4" />
              Download installer (.exe)
            </Button>
            <Button
              onClick={() => download(WINDOWS_MSI_URL, 'MasterCloudSetup-x64.msi', 'Downloading Master Cloud Windows MSI package...')}
              variant="outline"
              size="lg"
              className="h-12 text-xs font-bold gap-2 border-blue-500/30 hover:bg-blue-500/10"
            >
              <FileCheck className="h-4 w-4 text-blue-500" />
              Download MSI package
            </Button>
          </div>

          <div className="rounded-2xl bg-muted/30 border border-border/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-foreground">SHA-256 integrity check</span>
              <Button onClick={copyHash} size="sm" variant="outline" className="h-7 px-3 text-[11px] font-bold shrink-0">
                {copied ? <Check className="h-3.5 w-3.5 mr-1 text-emerald-500" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                {copied ? 'Copied' : 'Copy checksum'}
              </Button>
            </div>
            <code className="block text-[10px] sm:text-[11px] text-muted-foreground break-all leading-relaxed">{WINDOWS_SHA256}</code>
          </div>
        </div>
      </section>

      <section className="max-w-3xl mx-auto space-y-4">
        <div className="text-center space-y-1">
          <h2 className="text-2xl font-black text-foreground">How Master Cloud mounts</h2>
          <p className="text-xs text-muted-foreground">Master Cloud appears as a virtual drive in Windows This PC.</p>
        </div>
        <div className="rounded-3xl border border-border bg-card shadow-2xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-muted/40">
            <span className="text-xs text-muted-foreground mx-auto font-medium">This PC — Virtual Cloud Drive</span>
          </div>
          <div className="p-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Local Disk (C:)', pct: 76, note: '24% free' },
              { label: 'Data Disk (D:)', pct: 54, note: '46% free' },
              { label: 'System (E:)', pct: 88, note: '12% free' },
            ].map((drive) => (
              <div key={drive.label} className="p-3 rounded-2xl border border-border/60 bg-muted/20 space-y-1">
                <HardDrive className="h-6 w-6 text-muted-foreground mb-2" />
                <div className="text-xs font-bold text-foreground truncate">{drive.label}</div>
                <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden"><div className="h-full bg-slate-500" style={{ width: `${drive.pct}%` }} /></div>
                <div className="text-[10px] text-muted-foreground">{drive.note}</div>
              </div>
            ))}
            <div className="p-3 rounded-2xl border-2 border-primary bg-primary/10 relative shadow-lg">
              <Badge className="absolute -top-2 -right-2 text-[9px] px-1.5 py-0.5 bg-primary text-primary-foreground font-bold">10 TB MOUNTED</Badge>
              <Cloud className="h-7 w-7 text-primary mb-2" />
              <div className="text-xs font-black text-foreground">MASTER CLOUD (Z:)</div>
              <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden mt-1"><div className="h-full bg-primary" style={{ width: '1%' }} /></div>
              <div className="text-[10px] text-primary mt-1 font-bold">10.0 TB Free · Stream Mode</div>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-10">
        <div className="text-center space-y-2">
          <h2 className="text-3xl font-black text-foreground">How it works</h2>
          <p className="text-sm text-muted-foreground">From download to your 10 TB drive in a few simple Windows steps.</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {INSTALL_STEPS.map((step) => {
            const Icon = step.icon;
            return <div key={step.n} className="flex flex-col items-center text-center gap-2 p-3 rounded-2xl bg-muted/20 border border-border/60">
              <div className="h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center"><Icon className="h-5 w-5" /></div>
              <div className="text-[10px] font-black text-primary uppercase tracking-wide">Step {step.n}</div>
              <div className="text-xs font-bold text-foreground">{step.title}</div>
              <div className="text-[10px] text-muted-foreground leading-tight">{step.desc}</div>
            </div>;
          })}
        </div>
      </section>

      <section className="space-y-6">
        <h2 className="text-3xl font-black text-center text-foreground">Platform comparison</h2>
        <div className="rounded-2xl border border-border overflow-x-auto shadow-sm max-w-3xl mx-auto">
          <table className="w-full text-sm min-w-[460px]">
            <thead><tr className="bg-muted/40 border-b border-border"><th className="text-left p-4 font-bold text-foreground">Feature</th><th className="text-center p-4 font-bold text-foreground">Web browser</th><th className="text-center p-4 font-bold text-blue-500">Windows app</th></tr></thead>
            <tbody>{COMPARISON.map((row, index) => <tr key={row.feature} className={index % 2 === 0 ? 'bg-background' : 'bg-muted/10'}><td className="p-4 text-foreground font-medium">{row.feature}</td><td className="p-4 text-center">{row.web ? <CheckCircle2 className="h-4 w-4 text-emerald-500 mx-auto" /> : <span className="text-muted-foreground">—</span>}</td><td className="p-4 text-center">{row.windows ? <CheckCircle2 className="h-4 w-4 text-blue-500 mx-auto" /> : <span className="text-muted-foreground">—</span>}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="text-center space-y-6 pt-4 pb-8">
        <h2 className="text-3xl sm:text-4xl font-black text-foreground">Mount your 10 TB Master Cloud storage today.</h2>
        <div className="flex flex-wrap gap-4 justify-center">
          <Button onClick={() => download(WINDOWS_EXE_URL, 'MasterCloudSetup.exe', 'Downloading Master Cloud for Windows...')} size="lg" className="h-14 px-7 text-sm font-black gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-xl shadow-blue-500/20"><Laptop className="h-5 w-5" />Download for Windows</Button>
          <Link to="/cloud"><Button variant="outline" size="lg" className="h-14 px-6 gap-2">Open web app <ArrowRight className="h-4 w-4" /></Button></Link>
        </div>
        <p className="text-xs text-muted-foreground">Free · 10 TB storage · No credit card required · Windows 10/11 supported</p>
      </section>
    </div>
  );
}
