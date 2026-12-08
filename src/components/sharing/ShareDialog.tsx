import React from 'react';
import {
  Link2,
  Copy,
  Check,
  QrCode,
  Lock,
  Calendar,
  Download,
  Trash2,
  Users,
  Shield,
  Globe,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useUIStore } from '@/stores/uiStore';
import { Dialog, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/services/api';
import { binaryStorage, localDb } from '@/services/localDb';
import { TelegramCloudService } from '@/services/telegramCloudService';
import { FileItem } from '@/types/file';
import { ShareLinkRecord, ShareRecord } from '@/types/database';
import { toast } from 'sonner';

export function ShareDialog() {
  const { shareModalItem, setShareModalItem } = useUIStore();
  const [activeTab, setActiveTab] = React.useState<'link' | 'invite'>('link');

  // Invite state
  const [inviteEmail, setInviteEmail] = React.useState('');
  const [invitePermission, setInvitePermission] = React.useState<'viewer' | 'commenter' | 'editor'>('viewer');
  const [shares, setShares] = React.useState<ShareRecord[]>([]);

  // Public link state
  const [links, setLinks] = React.useState<ShareLinkRecord[]>([]);
  const [hasPassword, setHasPassword] = React.useState(false);
  const [password, setPassword] = React.useState('');
  const [allowDownload, setAllowDownload] = React.useState(true);
  const [expiresInDays, setExpiresInDays] = React.useState<number | null>(null);
  const [showQrCode, setShowQrCode] = React.useState(false);
  const [copiedToken, setCopiedToken] = React.useState<string | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = React.useState(false);

  const isOpen = Boolean(shareModalItem);
  const item = shareModalItem?.item;
  const isFolder = shareModalItem?.isFolder ?? false;

  const loadData = React.useCallback(async () => {
    if (!item?.id) return;
    try {
      const [sharesData, linksData] = await Promise.all([
        api.getShares(item.id),
        api.getShareLinks(item.id),
      ]);
      setShares(sharesData);
      setLinks(linksData);
    } catch {
      // Ignored
    }
  }, [item?.id]);

  React.useEffect(() => {
    if (isOpen) {
      loadData();
    }
    const onSynced = (e: any) => {
      if (item && e.detail?.fileId === item.id) {
        loadData();
        toast.success('Cloud sync complete! Share link is now live globally.');
      }
    };
    window.addEventListener('mc_file_cloud_synced', onSynced);
    return () => window.removeEventListener('mc_file_cloud_synced', onSynced);
  }, [isOpen, loadData, item?.id]);

  if (!isOpen || !item) return null;

  const handleCreateShareLink = async () => {
    let expiresAt: string | null = null;
    if (expiresInDays) {
      expiresAt = new Date(Date.now() + expiresInDays * 86400000).toISOString();
    }

    let targetItem = item;

    // If file is stored on local Z: drive, read bytes & sync to cloud so remote users/phones can play & download!
    if (!isFolder && (item as FileItem).storage_path?.startsWith('zdrive:')) {
      const fileItem = item as FileItem;
      setIsSyncingCloud(true);
      try {
        let cachedBlob = await binaryStorage.getBlob(fileItem.storage_path);
        if (!cachedBlob && typeof window !== 'undefined') {
          const rel = fileItem.storage_path.slice('zdrive:'.length);
          const localRes = await fetch(`/api/local-drive/read?path=${encodeURIComponent(rel)}`).catch(() => null);
          if (localRes && localRes.ok && !localRes.headers.get('content-type')?.includes('text/html')) {
            cachedBlob = await localRes.blob();
          }
        }
        if (cachedBlob && (typeof navigator === 'undefined' || navigator.onLine)) {
          toast.info('Syncing to Cloud Storage for public streaming...');
          const cloudPath = await TelegramCloudService.uploadFile(cachedBlob, fileItem.name, fileItem.mime_type);
          if (cloudPath) {
            fileItem.storage_path = cloudPath;
            targetItem = { ...fileItem };
            await localDb.updateFile(fileItem.id, { storage_path: cloudPath });
          }
        }
      } catch (err) {
        console.warn('Cloud sync error on share creation:', err);
      } finally {
        setIsSyncingCloud(false);
      }
    }

    const newLink = await api.createShareLink({
      resourceType: isFolder ? 'folder' : 'file',
      resourceId: item.id,
      item: targetItem,
      permission: 'viewer',
      hasPassword,
      password: hasPassword ? password : '',
      allowDownload,
      expiresAt,
    });

    setLinks(prev => [newLink, ...prev]);
    toast.success('Public share link generated');
  };

  const handleRevokeLink = async (linkId: string) => {
    await api.revokeShareLink(linkId);
    setLinks(prev => prev.filter(l => l.id !== linkId));
    toast.success('Share link revoked');
  };

  const handleInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;

    try {
      const newShare = await api.createShare(
        isFolder ? 'folder' : 'file',
        item.id,
        inviteEmail.trim(),
        invitePermission
      );
      setShares(prev => [...prev, newShare]);
      setInviteEmail('');
      toast.success(`Access granted to ${inviteEmail}`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to share');
    }
  };

  const handleRemoveShare = async (shareId: string) => {
    await api.deleteShare(shareId);
    setShares(prev => prev.filter(s => s.id !== shareId));
    toast.success('Access removed');
  };

  const getFullShareUrl = (link: ShareLinkRecord) => {
    return (link as any).share_url || `${window.location.origin}/share/${link.token}${(link as any).encoded_data ? `?d=${(link as any).encoded_data}` : ''}`;
  };

  const copyToClipboard = (link: ShareLinkRecord) => {
    const fullUrl = getFullShareUrl(link);
    navigator.clipboard.writeText(fullUrl);
    setCopiedToken(link.token);
    toast.success('Link copied to clipboard!');
    setTimeout(() => setCopiedToken(null), 2500);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && setShareModalItem(null)} className="max-w-lg">
      <DialogHeader>
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-primary" />
          <DialogTitle>Share "{item.name}"</DialogTitle>
        </div>
        <DialogDescription>
          Invite team members directly or create a secure public link.
        </DialogDescription>
      </DialogHeader>

      {/* Tabs */}
      <div className="flex border-b border-border mb-4">
        <button
          onClick={() => setActiveTab('link')}
          className={`flex-1 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
            activeTab === 'link' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
          }`}
        >
          <Link2 className="h-4 w-4" /> Public Links
        </button>
        <button
          onClick={() => setActiveTab('invite')}
          className={`flex-1 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
            activeTab === 'invite' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
          }`}
        >
          <Users className="h-4 w-4" /> People & Collaborators
        </button>
      </div>

      {activeTab === 'link' ? (
        <div className="space-y-4">
          {/* Active Links */}
          {links.length > 0 ? (
            <div className="space-y-2">
              <h5 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Active Public Links
              </h5>
              {links.map((link) => {
                const fullUrl = getFullShareUrl(link);
                return (
                  <div key={link.id} className="p-3 rounded-xl border border-border bg-secondary/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        readOnly
                        value={fullUrl}
                        className="bg-transparent text-xs font-mono text-foreground truncate w-full select-all focus:outline-none"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => copyToClipboard(link)}
                          className="h-8 rounded-lg text-xs"
                        >
                          {copiedToken === link.token ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setShowQrCode(!showQrCode)}
                          className="h-8 rounded-lg text-xs"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handleRevokeLink(link.id)}
                          className="h-8 rounded-lg text-xs"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    {showQrCode && (
                      <div className="flex flex-col items-center justify-center p-3 bg-white rounded-xl shadow-inner my-2">
                        <QRCodeSVG value={fullUrl} size={140} />
                        <span className="text-[10px] text-gray-500 mt-2 font-mono">Scan QR Code</span>
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                      <span>{link.view_count} views</span>
                      <span>•</span>
                      <span>{link.download_count} downloads</span>
                      {link.has_password && <span>• Password protected</span>}
                      {link.expires_at && <span>• Expires {new Date(link.expires_at).toLocaleDateString()}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-dashed border-border text-center space-y-3">
              <p className="text-xs text-muted-foreground">No active public link created yet.</p>

              {/* Options */}
              <div className="space-y-2 text-left pt-2 border-t border-border/40">
                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasPassword}
                    onChange={(e) => setHasPassword(e.target.checked)}
                    className="rounded"
                  />
                  <span>Require password to view / download</span>
                </label>
                {hasPassword && (
                  <Input
                    type="password"
                    placeholder="Enter security password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-8 text-xs rounded-lg"
                  />
                )}

                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowDownload}
                    onChange={(e) => setAllowDownload(e.target.checked)}
                    className="rounded"
                  />
                  <span>Allow viewers to download</span>
                </label>

                <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
                  <span>Expiration:</span>
                  <select
                    value={expiresInDays || ''}
                    onChange={(e) => setExpiresInDays(e.target.value ? Number(e.target.value) : null)}
                    className="bg-secondary text-foreground text-xs rounded-lg p-1 border border-border"
                  >
                    <option value="">Never</option>
                    <option value="1">1 Day</option>
                    <option value="7">7 Days</option>
                    <option value="30">30 Days</option>
                  </select>
                </div>
              </div>

              <Button onClick={handleCreateShareLink} disabled={isSyncingCloud} className="w-full text-xs rounded-xl">
                {isSyncingCloud ? 'Syncing to Cloud...' : 'Create Public Link'}
              </Button>
            </div>
          )}
        </div>
      ) : (
        /* Invite user by email */
        <div className="space-y-4">
          <form onSubmit={handleInviteUser} className="space-y-2">
            <div className="flex gap-2">
              <Input
                type="email"
                placeholder="colleague@company.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="h-9 text-xs rounded-xl"
              />
              <select
                value={invitePermission}
                onChange={(e) => setInvitePermission(e.target.value as any)}
                className="bg-secondary text-foreground text-xs rounded-xl px-2 border border-border"
              >
                <option value="viewer">Viewer</option>
                <option value="commenter">Commenter</option>
                <option value="editor">Editor</option>
              </select>
            </div>
            <Button type="submit" className="w-full text-xs rounded-xl">
              Send Invitation
            </Button>
          </form>

          {/* Current Collaborators */}
          <div className="space-y-2 pt-2">
            <h5 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Current Access
            </h5>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-secondary/30 text-xs">
                <div>
                  <span className="font-semibold text-foreground">You (Owner)</span>
                </div>
                <span className="text-[11px] text-muted-foreground">Full Access</span>
              </div>

              {shares.map((share) => (
                <div key={share.id} className="flex items-center justify-between p-2.5 rounded-xl bg-secondary/30 text-xs">
                  <div>
                    <span className="font-medium text-foreground">{share.grantee_email}</span>
                    <span className="text-[10px] text-muted-foreground block capitalize">{share.permission}</span>
                  </div>
                  <button
                    onClick={() => handleRemoveShare(share.id)}
                    className="text-destructive hover:underline text-[11px]"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
