import React from 'react';
import { Link } from 'react-router-dom';
import { Cpu, Download, HardDrive, ShieldCheck } from 'lucide-react';
import { MasterRamHub } from '@/components/MasterRamHub';
import { isMasterCloudDesktopApp } from '@/services/desktopBridge';
import { Button } from '@/components/ui/button';

export function MasterRamPage() {
  if (!isMasterCloudDesktopApp()) {
    return (
      <div className="flex flex-col flex-1 h-full min-h-0 overflow-y-auto bg-background p-4 sm:p-6 lg:p-8 items-center justify-center">
        <div className="max-w-lg w-full rounded-3xl border border-border bg-card p-8 text-center shadow-xl space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Cpu className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <ShieldCheck className="h-3.5 w-3.5" />
              Desktop EXE Exclusive Feature
            </span>
            <h1 className="text-2xl font-extrabold text-foreground">Master RAM Is Only Available in Master Cloud Desktop EXE</h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              4 TB Cloud RAM offloading and Zero-AI Windows memory optimization require native Desktop EXE access. Install <code className="text-xs font-semibold">MASTER CLOUD Setup.exe</code> to sign in, mount your 10 TB Storage Drive, and run Master RAM.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link to="/download">
              <Button variant="gradient" className="w-full sm:w-auto gap-2">
                <Download className="h-4 w-4" />
                Download Desktop EXE
              </Button>
            </Link>
            <Link to="/drive">
              <Button variant="outline" className="w-full sm:w-auto gap-2">
                <HardDrive className="h-4 w-4" />
                Back to 10 TB Drive
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-y-auto bg-background p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl w-full mx-auto space-y-6">
        <MasterRamHub />
      </div>
    </div>
  );
}
