import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { localDb, binaryStorage } from './localDb';
import { DownloadService } from './downloadService';
import { TelegramCloudService } from './telegramCloudService';
import { useDownloadStore } from '@/stores/downloadStore';
import { FileItem, FolderItem, StorageBreakdown, DuplicateFileGroup } from '@/types/file';
import { getFileCategory } from '@/lib/utils';
import {
  ProfileRecord,
  FolderRecord,
  FileRecord,
  FileVersionRecord,
  ShareRecord,
  ShareLinkRecord,
  FileRequestRecord,
  CommentRecord,
  ActivityLogRecord,
  NotificationRecord,
  DeviceRecord,
} from '@/types/database';

class UnifiedApiService {
  isConfiguredWithSupabase(): boolean {
    if (!isSupabaseConfigured) return false;
    if (typeof localStorage !== 'undefined') {
      const mode = localStorage.getItem('master_cloud_backend_mode');
      if (mode === 'local') return false;
    }
    return true;
  }

  // --- Auth & Profile ---
  async getCurrentUser(): Promise<ProfileRecord | null> {
    // 1. Always check active Supabase Auth session first if configured
    if (isSupabaseConfigured) {
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) {
          console.warn('Supabase getSession error:', sessionError);
        }
        const user = session?.user;
        if (user) {
          // Sync backend mode to supabase
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('master_cloud_backend_mode', 'supabase');
          }

          const meta = user.user_metadata || {};
          const identityMeta = user.identities?.[0]?.identity_data || {};

          // Extract real Google metadata & email
          const realEmail = user.email || meta.email || identityMeta.email || '';
          const realName =
            meta.full_name ||
            meta.name ||
            identityMeta.full_name ||
            identityMeta.name ||
            meta.display_name ||
            (realEmail ? realEmail.split('@')[0] : 'Master Cloud User');
          const realAvatar =
            meta.avatar_url ||
            meta.picture ||
            identityMeta.avatar_url ||
            identityMeta.picture ||
            null;

          let profile: ProfileRecord | null = null;
          try {
            const { data } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', user.id)
              .single();
            profile = data;
          } catch {
            // Profile record may not exist yet, continue with session metadata
          }

          // Discard mock/placeholder values that might have been stored previously
          const isStaleName =
            !profile?.display_name ||
            profile.display_name === 'Microsoft User' ||
            profile.display_name === 'Master Cloud User' ||
            profile.display_name === 'User';
          const finalDisplayName = isStaleName ? realName : (profile?.display_name || realName);

          const isPlaceholderAvatar =
            !profile?.avatar_url ||
            profile.avatar_url.includes('unsplash.com');
          const finalAvatarUrl = isPlaceholderAvatar ? (realAvatar || null) : (profile?.avatar_url || realAvatar);

          const finalEmail = realEmail || (profile?.email && profile.email !== 'azure.user@outlook.com' ? profile.email : '');

          const resolvedUser: ProfileRecord = {
            id: user.id,
            email: finalEmail,
            display_name: finalDisplayName,
            avatar_url: finalAvatarUrl,
            role: profile?.role || (user.app_metadata?.role === 'admin' ? 'admin' : 'user'),
            created_at: profile?.created_at || user.created_at,
            updated_at: new Date().toISOString(),
          };

          // Sync safe profile attributes only (never write role from client code)
          try {
            await supabase.from('profiles').upsert({
              id: user.id,
              email: resolvedUser.email,
              display_name: resolvedUser.display_name,
              avatar_url: resolvedUser.avatar_url,
              updated_at: new Date().toISOString(),
            });
          } catch (syncErr) {
            console.warn('Profile sync non-blocking error:', syncErr);
          }

          localDb.setCurrentUser(resolvedUser);
          return resolvedUser;
        }
      } catch (err) {
        console.warn('Supabase getSession fallback:', err);
      }
    }

    return localDb.getCurrentUser();
  }

  async syncActiveWebSession(user: ProfileRecord | null): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      const { getProtectedApiHeaders } = await import('@/security/MasterApiShield');
      const secHeaders = await getProtectedApiHeaders({ 'Content-Type': 'application/json' });
      if (user) {
        // Never persist raw accessToken, refreshToken, or Supabase keys on disk or browser storage
        const publicSessionContext = {
          email: user.email,
          displayName: user.display_name,
          role: user.role,
          id: user.id,
          timestamp: Date.now(),
        };

        const urls = [
          '/api/auth/active-session',
          'http://127.0.0.1:8766/api/auth/active-session',
        ];
        for (const u of urls) {
          fetch(u, {
            method: 'POST',
            headers: secHeaders,
            body: JSON.stringify(publicSessionContext),
          }).catch(() => {});
        }
      } else {
        localStorage.removeItem('master_cloud_active_session');
        const urls = [
          '/api/auth/active-session',
          'http://127.0.0.1:8766/api/auth/active-session',
        ];
        for (const u of urls) {
          fetch(u, { method: 'DELETE', headers: secHeaders }).catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  }

  private async requestLocalBridge(endpoint: string, init?: RequestInit): Promise<Response | null> {
    if (typeof fetch === 'undefined') return null;
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        Boolean((window as any).masterCloudDesktop));
    const candidates = isLocalHost
      ? [`/api/local-drive/${endpoint}`, `http://127.0.0.1:8766/api/local-drive/${endpoint}`]
      : [`http://127.0.0.1:8766/api/local-drive/${endpoint}`, `/api/local-drive/${endpoint}`];

    const { getProtectedApiHeaders } = await import('@/security/MasterApiShield');
    const secHeaders = await getProtectedApiHeaders();
    const mergedInit: RequestInit = {
      ...init,
      headers: {
        ...secHeaders,
        ...((init?.headers as Record<string, string>) || {}),
      },
    };
    for (const url of candidates) {
      try {
        const res = await fetch(url, mergedInit);
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && !contentType.includes('text/html')) {
          return res;
        }
      } catch {
        // Try next endpoint
      }
    }
    return null;
  }

  private isUuid(value: string | null | undefined): boolean {
    return Boolean(
      value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    );
  }

  private async resolveFolderRelPath(folderId: string | null): Promise<string> {
    if (!folderId) return '';
    const localRel = localDb.getFolderRelPath(folderId);
    if (localRel) return localRel;
    if (!this.isConfiguredWithSupabase() || !this.isUuid(folderId)) return '';
    const parts: string[] = [];
    let cur: string | null = folderId;
    let guard = 0;
    while (cur && this.isUuid(cur) && guard++ < 25) {
      const folderResp: {
        data: { id: string; name: string; parent_folder_id: string | null } | null;
      } = await supabase
        .from('folders')
        .select('id,name,parent_folder_id')
        .eq('id', cur)
        .maybeSingle();
      if (!folderResp.data?.name) break;
      parts.unshift(folderResp.data.name);
      cur = folderResp.data.parent_folder_id || null;
    }
    return parts.join('/');
  }

  private async resolveFileSyncInfo(
    id: string
  ): Promise<{ name: string; relPath: string; storagePath: string; parentFolderId: string | null } | null> {
    const file = await this.getFileById(id).catch(() => null);
    if (file) {
      if (file.storage_path?.startsWith('zdrive:')) {
        return {
          name: file.name,
          relPath: file.storage_path.slice('zdrive:'.length),
          storagePath: file.storage_path,
          parentFolderId: file.parent_folder_id || null,
        };
      }
      const parentRel = await this.resolveFolderRelPath(file.parent_folder_id || null);
      return {
        name: file.name,
        relPath: parentRel ? `${parentRel}/${file.name}` : file.name,
        storagePath: file.storage_path || '',
        parentFolderId: file.parent_folder_id || null,
      };
    }
    const lf = await localDb.getFileById(id).catch(() => null);
    if (!lf) return null;
    return {
      name: lf.name,
      relPath: localDb.getFileRelPath(lf),
      storagePath: lf.storage_path || '',
      parentFolderId: lf.parent_folder_id || null,
    };
  }

  private async mirrorLocalDriveOp(payload: Record<string, any>): Promise<void> {
    await this.requestLocalBridge('fs-op', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => null);
  }

  private async mirrorLocalDriveUpload(
    file: Blob,
    name: string,
    parentFolderId: string | null,
    cloudUrl?: string
  ): Promise<void> {
    const parentRel = await this.resolveFolderRelPath(parentFolderId);
    const fullRel = parentRel ? `${parentRel}/${name}` : name;
    const headers: Record<string, string> = {
      'x-file-path': encodeURIComponent(fullRel),
    };
    if (cloudUrl && cloudUrl !== 'data:empty') {
      headers['x-cloud-url'] = encodeURIComponent(cloudUrl);
    }
    await this.requestLocalBridge('upload', {
      method: 'POST',
      headers,
      body: file,
    }).catch(() => null);
  }

  async loginWithGoogle(
    _mockGoogleEmail?: string,
    _mockGoogleName?: string,
    _mockGoogleAvatar?: string
  ): Promise<{ user: ProfileRecord | null; redirected?: boolean; error?: string }> {
    // Zero Trust Policy: Disabled unverified passwordless email impersonation.
    // Redirect through genuine verified Supabase/Google OAuth 2.0 flow only.
    if (isSupabaseConfigured) {
      return this.loginWithOAuth('google');
    }
    return {
      user: null,
      error: 'Zero Trust Auth requires verified Google OAuth configuration (unverified passwordless Google login disabled).',
    };
  }

  async loginWithOAuth(provider: 'google' | 'github' | 'azure'): Promise<{ user: ProfileRecord | null; redirected?: boolean; error?: string }> {
    if (isSupabaseConfigured) {
      try {
        const redirectTo = `${window.location.origin}/drive`;
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo,
            queryParams: {
              access_type: 'offline',
              prompt: 'select_account',
            },
          },
        });

        if (error) {
          console.error(`[Supabase OAuth Error] ${provider}:`, error);
          return { user: null, error: error.message };
        }

        if (data?.url) {
          window.location.href = data.url;
          return { user: null, redirected: true };
        }

        return { user: null, redirected: true };
      } catch (err: any) {
        console.error(`[Supabase OAuth Exception] ${provider}:`, err);
        return { user: null, error: err.message || `Failed to sign in with ${provider}` };
      }
    }

    // Direct fallback
    return this.loginWithGoogle();
  }

  async login(email: string, password: string): Promise<{ user: ProfileRecord | null; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { user: null, error: 'Email and password are required.' };
    }

    if (this.isConfiguredWithSupabase()) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          return {
            user: null,
            error: 'Email not confirmed. Please check your inbox to verify your email.',
          };
        }
        return { user: null, error: error.message };
      }
      if (data.user) {
        localStorage.setItem('master_cloud_backend_mode', 'supabase');
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();
        const userObj: ProfileRecord = {
          id: data.user.id,
          email: data.user.email || cleanEmail,
          display_name: profile?.display_name || data.user.user_metadata?.full_name || data.user.email?.split('@')[0] || 'User',
          avatar_url: profile?.avatar_url || data.user.user_metadata?.avatar_url || data.user.user_metadata?.picture || null,
          role: profile?.role || (data.user.app_metadata?.role === 'admin' ? 'admin' : 'user'),
          created_at: data.user.created_at,
          updated_at: data.user.updated_at || data.user.created_at,
        };
        localDb.setCurrentUser(userObj);
        this.syncActiveWebSession(userObj);
        return { user: userObj };
      }
    }

    // Verified Local Mode Authentication (salted SHA-256 credential store — no hardcoded passwords)
    return localDb.authenticateLocalAccount(cleanEmail, password);
  }

  async signup(email: string, password: string, displayName: string): Promise<{ user: ProfileRecord | null; error?: string }> {
    if (this.isConfiguredWithSupabase()) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: displayName, display_name: displayName },
          emailRedirectTo: `${window.location.origin}/drive`,
        },
      });
      if (error) return { user: null, error: error.message };
      if (!data.user) return { user: null, error: 'Registration pending verification' };
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();
      const userObj: ProfileRecord = {
        id: data.user.id,
        email: data.user.email || email,
        display_name: profile?.display_name || displayName.trim() || data.user.email?.split('@')[0] || 'User',
        avatar_url: profile?.avatar_url || data.user.user_metadata?.avatar_url || data.user.user_metadata?.picture || null,
        role: profile?.role || 'user',
        created_at: data.user.created_at,
        updated_at: data.user.updated_at || data.user.created_at,
      };
      localDb.setCurrentUser(userObj);
      return { user: userObj };
    }
    // Local mode verified signup
    return localDb.registerLocalAccount(email.trim(), password, displayName.trim());
  }

  async logout(): Promise<void> {
    if (this.isConfiguredWithSupabase()) {
      await supabase.auth.signOut().catch(() => {});
    }
    await this.syncActiveWebSession(null);
    localDb.setCurrentUser(null as any);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('master_cloud_v3_current_user');
      localStorage.removeItem('master_cloud_current_user');
      localStorage.removeItem('master_cloud_active_session');
    }
    await localDb.logActivity('auth', null, 'Current User', 'logout', {}).catch(() => {});
  }

  async resetPassword(email: string): Promise<{ success: boolean; error?: string }> {
    if (this.isConfiguredWithSupabase()) {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) return { success: false, error: error.message };
      return { success: true };
    }
    await new Promise(r => setTimeout(r, 600));
    return { success: true };
  }

  async updateProfile(updates: Partial<ProfileRecord>): Promise<ProfileRecord> {
    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          const { data, error } = await supabase
            .from('profiles')
            .update({ ...updates, updated_at: new Date().toISOString() })
            .eq('id', user.id)
            .select()
            .single();
          if (!error && data) {
            localDb.setCurrentUser(data);
            return data;
          }
        }
      } catch (err) {
        console.warn('Supabase updateProfile fallback:', err);
      }
    }
    return localDb.updateProfile(updates);
  }

  async deleteAccount(): Promise<void> {
    if (this.isConfiguredWithSupabase()) {
      const user = (await supabase.auth.getUser()).data.user;
      if (user) {
        await supabase.from('profiles').delete().eq('id', user.id);
        await supabase.auth.signOut();
      }
      return;
    }
    localStorage.clear();
  }

  async getFolders(parentFolderId: string | null = null, includeDeleted: boolean = false): Promise<FolderItem[]> {
    const localFolders = await localDb.getFolders(parentFolderId, includeDeleted);
    if (parentFolderId && !this.isUuid(parentFolderId)) {
      return localFolders;
    }
    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          const { data: profRow } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
          const isMasterAccount = profRow?.role === 'admin';
          const currentEmail = (user.email || '').trim().toLowerCase();

          let query = supabase.from('folders').select('*, owner:profiles(*)');
          if (!isMasterAccount) {
            query = query.eq('owner_id', user.id);
          }
          if (includeDeleted) {
            query = query.not('deleted_at', 'is', null);
          } else {
            query = query.is('deleted_at', null);
            if (parentFolderId === null) {
              query = query.is('parent_folder_id', null);
            } else {
              query = query.eq('parent_folder_id', parentFolderId);
            }
          }
          const { data, error } = await query.order('name');
          if (!error && Array.isArray(data)) {
            const remoteFolders = isMasterAccount ? (data as FolderItem[]) : (data as FolderItem[]).filter(f => f.owner_id === user.id);
            const remoteMap = new Map(remoteFolders.map((f) => [f.name.toLowerCase(), f]));
            const merged = [...remoteFolders];
            const remoteParentRel = parentFolderId && !includeDeleted ? await this.resolveFolderRelPath(parentFolderId) : '';
            const extraByPath = remoteParentRel ? localDb.getFoldersByRelPath(remoteParentRel) : [];
            const allLocalFolders = [...localFolders, ...extraByPath];
            const seenLocal = new Set<string>();

            for (const lf of allLocalFolders) {
              const key = lf.name.toLowerCase();
              if (seenLocal.has(key)) continue;
              seenLocal.add(key);
              const isUserOwned = isMasterAccount ? true : (lf.owner_id === user.id || Boolean(lf.owner_id && lf.owner_id.includes(currentEmail.split('@')[0])));
              if (!remoteMap.has(key) && isUserOwned) {
                merged.push(parentFolderId && !includeDeleted ? { ...lf, parent_folder_id: parentFolderId } : lf);
              }
            }
            return merged;
          }
        }
      } catch (err) {
        console.warn('Supabase getFolders fallback:', err);
      }
    }
    return localFolders;
  }

  async getFolderById(id: string): Promise<FolderRecord | null> {
    if (this.isConfiguredWithSupabase() && this.isUuid(id)) {
      const { data, error } = await supabase.from('folders').select('*').eq('id', id).maybeSingle();
      if (!error && data) return data;
    }
    return localDb.getFolderById(id);
  }

  async getFolderAncestors(folderId: string | null): Promise<FolderRecord[]> {
    if (this.isConfiguredWithSupabase() && folderId) {
      try {
        const ancestors: FolderRecord[] = [];
        let cur: string | null = folderId;
        let guard = 0;
        while (cur && guard++ < 25) {
          const folder = await this.getFolderById(cur);
          if (!folder) break;
          ancestors.unshift(folder);
          cur = folder.parent_folder_id;
        }
        if (ancestors.length > 0) return ancestors;
      } catch {}
    }
    return localDb.getFolderAncestors(folderId);
  }

  async createFolder(name: string, parentFolderId: string | null = null, color?: string): Promise<FolderRecord> {
    const cleanName = name.trim();
    const parentRel = await this.resolveFolderRelPath(parentFolderId);
    const relPath = parentRel ? `${parentRel}/${cleanName}` : cleanName;

    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          // Ensure profile exists in Supabase (never upsert role from client)
          const meta = user.user_metadata || {};
          const displayName = meta.full_name || meta.name || user.email?.split('@')[0] || 'User';
          await supabase.from('profiles').upsert({
            id: user.id,
            email: user.email || '',
            display_name: displayName,
            avatar_url: meta.avatar_url || meta.picture || null,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'id' });

          const { data, error } = await supabase
            .from('folders')
            .insert({
              owner_id: user.id,
              parent_folder_id: parentFolderId,
              name: cleanName,
              color: color || '#3b82f6',
            })
            .select()
            .single();
          if (!error && data) {
            await this.mirrorLocalDriveOp({ op: 'mkdir', relPath, name: cleanName });
            await localDb.syncWithLocalDrive(parentFolderId, true);
            return data;
          }
          console.warn('Supabase createFolder insert error:', error);
        }
      } catch (err) {
        console.warn('Supabase createFolder fallback to localDb:', err);
      }
    }
    return localDb.createFolder(name, parentFolderId, color);
  }

  async renameFolder(id: string, newName: string): Promise<FolderRecord> {
    const cleanNewName = newName.trim();
    const oldRel = await this.resolveFolderRelPath(id);
    const parentIdx = oldRel.lastIndexOf('/');
    const parentRel = parentIdx >= 0 ? oldRel.slice(0, parentIdx) : '';
    const newRelPath = parentRel ? `${parentRel}/${cleanNewName}` : cleanNewName;

    if (this.isConfiguredWithSupabase() && !id.startsWith('zfolder-') && !id.startsWith('folder-')) {
      const { data, error } = await supabase
        .from('folders')
        .update({ name: cleanNewName, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();
      if (!error && data) {
        if (oldRel) {
          await this.mirrorLocalDriveOp({ op: 'rename', relPath: oldRel, newRelPath });
        }
        await localDb.syncWithLocalDrive(data.parent_folder_id ?? null, true);
        return data;
      }
      if (error) throw error;
    }
    return localDb.renameFolder(id, newName);
  }

  async moveFolder(id: string, newParentFolderId: string | null): Promise<FolderRecord> {
    const existingFolder = await this.getFolderById(id).catch(() => null);
    const oldRel = await this.resolveFolderRelPath(id);
    const newParentRel = await this.resolveFolderRelPath(newParentFolderId);
    const folderName = existingFolder?.name || oldRel.split('/').pop() || '';
    const newRelPath = newParentRel ? `${newParentRel}/${folderName}` : folderName;

    if (this.isConfiguredWithSupabase() && !id.startsWith('zfolder-') && !id.startsWith('folder-')) {
      const { data, error } = await supabase
        .from('folders')
        .update({ parent_folder_id: newParentFolderId, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();
      if (!error && data) {
        if (oldRel && newRelPath) {
          await this.mirrorLocalDriveOp({ op: 'rename', relPath: oldRel, newRelPath });
        }
        await localDb.syncWithLocalDrive(newParentFolderId, true);
        return data;
      }
      if (error) throw error;
    }
    return localDb.moveFolder(id, newParentFolderId);
  }

  async softDeleteFolder(id: string): Promise<void> {
    const relPath = await this.resolveFolderRelPath(id);
    if (this.isConfiguredWithSupabase() && !id.startsWith('zfolder-') && !id.startsWith('folder-')) {
      try {
        const now = new Date().toISOString();
        await supabase.from('folders').update({ deleted_at: now }).eq('id', id);
      } catch {}
    }
    await localDb.softDeleteFolder(id).catch(() => {});
    if (relPath) {
      await this.mirrorLocalDriveOp({ op: 'trash', relPath });
    }
    await localDb.syncWithLocalDrive(null, true);
  }

  async restoreFolder(id: string): Promise<void> {
    const relPath = await this.resolveFolderRelPath(id);
    if (this.isConfiguredWithSupabase() && !id.startsWith('zfolder-') && !id.startsWith('folder-')) {
      try {
        await supabase.from('folders').update({ deleted_at: null }).eq('id', id);
      } catch {}
    }
    await localDb.restoreFolder(id).catch(() => {});
    if (relPath) {
      await this.mirrorLocalDriveOp({ op: 'restore', relPath });
    }
    await localDb.syncWithLocalDrive(null, true);
  }

  async permanentDeleteFolder(id: string): Promise<void> {
    const relPath = await this.resolveFolderRelPath(id);
    if (this.isConfiguredWithSupabase() && !id.startsWith('zfolder-') && !id.startsWith('folder-')) {
      try {
        await supabase.from('folders').delete().eq('id', id);
      } catch {}
    }
    await localDb.permanentDeleteFolder(id).catch(() => {});
    if (relPath) {
      await this.mirrorLocalDriveOp({ op: 'delete', relPath });
    }
    await localDb.syncWithLocalDrive(null, true);
  }

  async toggleStarFolder(id: string): Promise<boolean> {
    const localResult = await localDb.toggleStarFolder(id);
    if (this.isConfiguredWithSupabase()) {
      try {
        const { data } = await supabase.from('folders').select('is_starred').eq('id', id).maybeSingle();
        if (data) {
          const nextVal = !data.is_starred;
          await supabase.from('folders').update({ is_starred: nextVal, updated_at: new Date().toISOString() }).eq('id', id);
          return nextVal;
        } else {
          const f = await localDb.getFolderById(id);
          if (f) {
            const user = (await supabase.auth.getUser()).data.user;
            await supabase.from('folders').upsert({
              id: f.id,
              owner_id: user?.id || f.owner_id,
              name: f.name,
              color: f.color,
              parent_folder_id: f.parent_folder_id,
              is_starred: localResult,
              updated_at: new Date().toISOString(),
            });
          }
        }
      } catch (err) {
        console.warn('Supabase toggleStarFolder sync error:', err);
      }
    }
    return localResult;
  }

  // --- Files ---
  async getFiles(parentFolderId: string | null = null, includeDeleted: boolean = false): Promise<FileItem[]> {
    const localFiles = await localDb.getFiles(parentFolderId, includeDeleted);
    if (parentFolderId && !this.isUuid(parentFolderId)) {
      return localFiles;
    }
    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          const { data: profRow } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
          const isMasterAccount = profRow?.role === 'admin';
          const currentEmail = (user.email || '').trim().toLowerCase();

          let query = supabase.from('files').select('*, owner:profiles(*)');
          if (!isMasterAccount) {
            query = query.eq('owner_id', user.id);
          }
          if (includeDeleted) {
            query = query.not('deleted_at', 'is', null);
          } else {
            query = query.is('deleted_at', null);
            if (parentFolderId === null) {
              query = query.is('parent_folder_id', null);
            } else {
              query = query.eq('parent_folder_id', parentFolderId);
            }
          }
          const { data, error } = await query.order('created_at', { ascending: false });
          if (!error && Array.isArray(data)) {
            const remoteFiles = isMasterAccount ? (data as FileItem[]) : (data as FileItem[]).filter(f => f.owner_id === user.id);
            const remoteMap = new Map(remoteFiles.map((f) => [f.name.toLowerCase(), f]));
            const merged = [...remoteFiles];
            const remoteParentRel = parentFolderId && !includeDeleted ? await this.resolveFolderRelPath(parentFolderId) : '';
            const extraByPath = remoteParentRel ? localDb.getFilesByRelPath(remoteParentRel) : [];
            const allLocalFiles = [...localFiles, ...extraByPath];
            const seenLocal = new Set<string>();

            for (const lf of allLocalFiles) {
              const key = lf.name.toLowerCase();
              if (seenLocal.has(key)) continue;
              seenLocal.add(key);
              const isUserOwned = isMasterAccount ? true : (lf.owner_id === user.id || Boolean(lf.owner_id && lf.owner_id.includes(currentEmail.split('@')[0])));
              if (!remoteMap.has(key) && isUserOwned) {
                merged.push(parentFolderId && !includeDeleted ? { ...lf, parent_folder_id: parentFolderId } : lf);
              }
            }
            return merged;
          }
        }
      } catch (err) {
        console.warn('Supabase getFiles fallback:', err);
      }
    }
    return localFiles;
  }

  async getFileById(id: string): Promise<FileItem | null> {
    if (this.isConfiguredWithSupabase() && this.isUuid(id)) {
      const { data, error } = await supabase
        .from('files')
        .select('*, owner:profiles(*), versions:file_versions(*)')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) return data as FileItem;
    }
    return localDb.getFileById(id);
  }

  async uploadFile(
    file: File,
    parentFolderId: string | null = null,
    onProgress?: (progress: number, bytesUploaded: number) => void
  ): Promise<FileItem> {
    const { validateUploadFile } = await import('@/security/MasterStorageShield');
    const preCheck = await validateUploadFile(file);
    if (!preCheck.valid) {
      throw new Error(`Security Shield blocked upload: ${preCheck.reasons.join('; ')}`);
    }

    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          // Ensure profile & quota row exist in Supabase (never upsert role from client)
          const meta = user.user_metadata || {};
          const displayName = meta.full_name || meta.name || user.email?.split('@')[0] || 'User';
          await supabase.from('profiles').upsert({
            id: user.id,
            email: user.email || '',
            display_name: displayName,
            avatar_url: meta.avatar_url || meta.picture || null,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'id' });

          await supabase.from('storage_quotas').upsert({
            user_id: user.id,
            total_quota_bytes: 10995116277760,
            used_storage_bytes: 0,
          }, { onConflict: 'user_id', ignoreDuplicates: true });

          // Server-side Quota Enforcement: Verify (used + incoming) <= 10 TB
          const { data: quota } = await supabase
            .from('storage_quotas')
            .select('total_quota_bytes, used_storage_bytes')
            .eq('user_id', user.id)
            .single();
          if (quota && (quota.used_storage_bytes + file.size > quota.total_quota_bytes)) {
            throw new Error('Not enough storage available.');
          }

          // Upload via Telegram Cloud + Multi-CDN Hybrid Storage Engine (0$ server cost, 10 TB unlimited!)
          const storagePath = await TelegramCloudService.uploadFile(
            file,
            file.name,
            file.type || 'application/octet-stream',
            onProgress
          );

          const ext = file.name.split('.').pop() || '';
          const { data: fileData, error: dbErr } = await supabase
            .from('files')
            .insert({
              owner_id: user.id,
              parent_folder_id: parentFolderId,
              name: file.name,
              storage_path: storagePath,
              mime_type: file.type || 'application/octet-stream',
              size_bytes: file.size,
              extension: ext,
            })
            .select('*, owner:profiles(*)')
            .single();

          if (!dbErr && fileData) {
            // Cache locally for instant preview
            await binaryStorage.saveBlob(storagePath, file);

            // Two-way mirror: also write file directly into Z:\ (including folder path & cloud URL)
            await this.mirrorLocalDriveUpload(file, file.name, parentFolderId, storagePath);
            await localDb.syncWithLocalDrive(parentFolderId, true);

            // Update used quota in database
            if (quota) {
              await supabase
                .from('storage_quotas')
                .update({ used_storage_bytes: quota.used_storage_bytes + file.size })
                .eq('user_id', user.id);
            }
            return fileData as FileItem;
          }
          if (dbErr) {
            console.error('Supabase files.insert error:', dbErr);
          }
        }
      } catch (err: any) {
        if (err.message === 'Not enough storage available.') throw err;
        console.warn('Supabase uploadFile fallback to localDb:', err);
      }
    }
    return localDb.uploadFile(file, parentFolderId, onProgress);
  }

  async createDocumentFile(
    name: string,
    content: string,
    mimeType: string,
    extension: string,
    parentFolderId: string | null = null
  ): Promise<FileItem> {
    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          const blob = new Blob([content], { type: mimeType });
          const storagePath = `${user.id}/canvas_${Date.now()}_${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
          
          await supabase.storage.from('master-cloud-files').upload(storagePath, blob, { upsert: true });

          const { data: fileData, error } = await supabase
            .from('files')
            .insert({
              owner_id: user.id,
              parent_folder_id: parentFolderId,
              name,
              storage_path: storagePath,
              mime_type: mimeType,
              size_bytes: blob.size,
              extension,
            })
            .select('*, owner:profiles(*)')
            .single();

          if (!error && fileData) {
            await binaryStorage.saveBlob(storagePath, blob);
            await this.mirrorLocalDriveUpload(blob, name, parentFolderId, storagePath);
            await localDb.syncWithLocalDrive(parentFolderId, true);
            return fileData as FileItem;
          }
        }
      } catch (err) {
        console.warn('Supabase createDocumentFile fallback to localDb:', err);
      }
    }
    return localDb.createDocumentFile(name, content, mimeType, extension, parentFolderId);
  }

  async getFileBlob(storagePath: string): Promise<Blob | null> {
    if (storagePath.startsWith('zdrive:')) {
      return localDb.getFileBlob(storagePath);
    }

    if (storagePath.startsWith('seed/')) {
      return localDb.getFileBlob(storagePath);
    }

    // Check local binary cache first for instant high-speed preview
    const cached = await binaryStorage.getBlob(storagePath);
    if (cached) return cached;

    if (storagePath.startsWith('http://') || storagePath.startsWith('https://')) {
      try {
        const res = await fetch(storagePath);
        if (res.ok && !res.headers.get('content-type')?.includes('text/html')) {
          const blob = await res.blob();
          await binaryStorage.saveBlob(storagePath, blob);
          return blob;
        }
      } catch (err) {
        console.warn('Direct HTTP fetch error:', err);
      }
    }

    if (storagePath.startsWith('tgcloud:')) {
      try {
        const downloaded = await TelegramCloudService.downloadFile(storagePath);
        if (downloaded) {
          await binaryStorage.saveBlob(storagePath, downloaded);
          return downloaded;
        }
      } catch (err) {
        console.error('TelegramCloud download error:', err);
      }
      return null;
    }

    if (this.isConfiguredWithSupabase()) {
      try {
        const { data, error } = await supabase.storage
          .from('master-cloud-files')
          .download(storagePath);
        if (!error && data) {
          await binaryStorage.saveBlob(storagePath, data);
          return data;
        }
      } catch (err) {
        console.warn('Supabase download error:', err);
      }
    }
    return localDb.getFileBlob(storagePath);
  }

  async renameFile(id: string, newName: string): Promise<FileRecord> {
    const cleanNewName = newName.trim();
    const info = await this.resolveFileSyncInfo(id);
    const parentIdx = info?.relPath ? info.relPath.lastIndexOf('/') : -1;
    const parentRel = parentIdx >= 0 && info ? info.relPath.slice(0, parentIdx) : '';
    const newRel = parentRel ? `${parentRel}/${cleanNewName}` : cleanNewName;
    const ext = cleanNewName.split('.').pop()?.toLowerCase() || '';

    if (this.isConfiguredWithSupabase() && !id.startsWith('zfile-') && !id.startsWith('file-')) {
      const { data, error } = await supabase
        .from('files')
        .update({ name: cleanNewName, extension: ext, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('*, owner:profiles(*)')
        .single();
      if (!error && data) {
        if (info?.relPath) {
          await this.mirrorLocalDriveOp({ op: 'rename', relPath: info.relPath, newRelPath: newRel });
        }
        await localDb.syncWithLocalDrive(data.parent_folder_id ?? null, true);
        return data as FileRecord;
      }
      if (error) throw error;
    }
    return localDb.renameFile(id, newName);
  }

  async moveFile(id: string, newParentFolderId: string | null): Promise<FileRecord> {
    const info = await this.resolveFileSyncInfo(id);
    const newParentRel = await this.resolveFolderRelPath(newParentFolderId);
    const fileName = info?.name || '';
    const newRel = newParentRel && fileName ? `${newParentRel}/${fileName}` : fileName;

    if (this.isConfiguredWithSupabase() && !id.startsWith('zfile-') && !id.startsWith('file-')) {
      const { data, error } = await supabase
        .from('files')
        .update({ parent_folder_id: newParentFolderId, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('*, owner:profiles(*)')
        .single();
      if (!error && data) {
        if (info?.relPath && newRel) {
          await this.mirrorLocalDriveOp({ op: 'rename', relPath: info.relPath, newRelPath: newRel });
        }
        await localDb.syncWithLocalDrive(newParentFolderId, true);
        return data as FileRecord;
      }
      if (error) throw error;
    }
    return localDb.moveFile(id, newParentFolderId);
  }

  async copyFile(id: string, targetFolderId: string | null = null): Promise<FileItem> {
    return localDb.copyFile(id, targetFolderId);
  }

  async updateFileContent(fileId: string, content: string | Blob, mimeType?: string): Promise<FileItem> {
    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          const blob = typeof content === 'string' ? new Blob([content], { type: mimeType || 'application/json' }) : content;
          const storagePath = `${user.id}/${Date.now()}_canvas_doc`;
          const { error: uploadErr } = await supabase.storage
            .from('master-cloud-files')
            .upload(storagePath, blob, { upsert: true });
          if (!uploadErr) {
            const { data: updated, error: dbErr } = await supabase
              .from('files')
              .update({
                storage_path: storagePath,
                size_bytes: blob.size,
                updated_at: new Date().toISOString(),
              })
              .eq('id', fileId)
              .select('*, owner:profiles(*)')
              .single();
            if (!dbErr && updated) return updated as FileItem;
          }
        }
      } catch (err) {
        console.warn('Supabase updateFileContent fallback to localDb:', err);
      }
    }
    return localDb.updateFileContent(fileId, content, mimeType);
  }

  async getFileContentText(fileId: string): Promise<string | null> {
    if (this.isConfiguredWithSupabase()) {
      try {
        const file = await this.getFileById(fileId);
        if (file) {
          const blob = await this.getFileBlob(file.storage_path);
          if (blob) return await blob.text();
        }
      } catch (err) {
        console.warn('Supabase getFileContentText fallback:', err);
      }
    }
    return localDb.getFileContentText(fileId);
  }

  async softDeleteFile(id: string): Promise<void> {
    const info = await this.resolveFileSyncInfo(id);
    if (this.isConfiguredWithSupabase() && !id.startsWith('zfile-') && !id.startsWith('file-')) {
      try {
        await supabase.from('files').update({ deleted_at: new Date().toISOString() }).eq('id', id);
      } catch {}
    }
    await localDb.softDeleteFile(id).catch(() => {});
    if (info?.relPath) {
      await this.mirrorLocalDriveOp({ op: 'trash', relPath: info.relPath });
    }
    await localDb.syncWithLocalDrive(null, true);
  }

  async restoreFile(id: string): Promise<void> {
    const info = await this.resolveFileSyncInfo(id);
    if (this.isConfiguredWithSupabase() && !id.startsWith('zfile-') && !id.startsWith('file-')) {
      try {
        await supabase.from('files').update({ deleted_at: null }).eq('id', id);
      } catch {}
    }
    await localDb.restoreFile(id).catch(() => {});
    if (info?.relPath) {
      await this.mirrorLocalDriveOp({ op: 'restore', relPath: info.relPath });
    }
    await localDb.syncWithLocalDrive(null, true);
  }

  async permanentDeleteFile(id: string): Promise<void> {
    const info = await this.resolveFileSyncInfo(id);
    if (this.isConfiguredWithSupabase() && !id.startsWith('zfile-') && !id.startsWith('file-')) {
      try {
        await supabase.from('files').delete().eq('id', id);
      } catch {}
    }
    await localDb.permanentDeleteFile(id).catch(() => {});
    if (info?.relPath) {
      await this.mirrorLocalDriveOp({ op: 'delete', relPath: info.relPath });
    }
    await localDb.syncWithLocalDrive(null, true);
  }

  async emptyTrash(): Promise<void> {
    return localDb.emptyTrash();
  }

  async toggleStarFile(id: string): Promise<boolean> {
    const localResult = await localDb.toggleStarFile(id);
    if (this.isConfiguredWithSupabase()) {
      try {
        const { data } = await supabase.from('files').select('is_starred').eq('id', id).maybeSingle();
        if (data) {
          const nextVal = !data.is_starred;
          await supabase.from('files').update({ is_starred: nextVal, updated_at: new Date().toISOString() }).eq('id', id);
          return nextVal;
        } else {
          const file = await localDb.getFileById(id);
          if (file) {
            const user = (await supabase.auth.getUser()).data.user;
            await supabase.from('files').upsert({
              id: file.id,
              owner_id: user?.id || file.owner_id,
              parent_folder_id: file.parent_folder_id,
              name: file.name,
              storage_path: file.storage_path,
              mime_type: file.mime_type,
              size_bytes: file.size_bytes,
              extension: file.extension,
              is_starred: localResult,
              updated_at: new Date().toISOString(),
            });
          }
        }
      } catch (err) {
        console.warn('Supabase toggleStarFile sync error:', err);
      }
    }
    return localResult;
  }

  // --- Downloads ---
  async downloadFile(file: FileItem): Promise<void> {
    const jobId = `dl-file-${file.id}-${Date.now()}`;
    useDownloadStore.getState().startDownload({
      id: jobId,
      title: `Preparing ${file.name}`,
      fileName: file.name,
      itemCount: 1,
      isArchive: false,
    });

    try {
      await DownloadService.downloadSingleFile(file, (progress) => {
        useDownloadStore.getState().updateProgress(jobId, progress, 1);
      });
      useDownloadStore.getState().completeDownload(jobId);
    } catch (err: any) {
      useDownloadStore.getState().failDownload(jobId, err.message || 'Download failed');
      throw err;
    }
  }

  async downloadMultiple(files: FileItem[]): Promise<void> {
    const jobId = `zip-multi-${Date.now()}`;
    const totalCount = files.length;
    const title = totalCount === 1 ? 'Zipping 1 file' : `Zipping ${totalCount} files`;

    useDownloadStore.getState().startDownload({
      id: jobId,
      title,
      fileName: 'master-cloud-download.zip',
      itemCount: totalCount,
      isArchive: true,
    });

    try {
      await DownloadService.downloadMultipleFiles(files, 'master-cloud-download.zip', (progress, processed, total) => {
        useDownloadStore.getState().updateProgress(jobId, progress, processed);
      });
      useDownloadStore.getState().completeDownload(jobId);
    } catch (err: any) {
      useDownloadStore.getState().failDownload(jobId, err.message || 'Packaging failed');
      throw err;
    }
  }

  async downloadFolder(folder: FolderItem, allFiles?: FileItem[], allFolders?: FolderItem[]): Promise<void> {
    const descendants = localDb.getFolderDescendants(folder.id);
    const targetFiles = (descendants.files && descendants.files.length > 0)
      ? (descendants.files as FileItem[])
      : (allFiles || []);
    const targetFolders = (descendants.folders && descendants.folders.length > 0)
      ? (descendants.folders as FolderItem[])
      : (allFolders || []);

    const totalCount = targetFiles.length;
    const jobId = `zip-folder-${folder.id}-${Date.now()}`;
    const title = totalCount === 1 ? 'Zipping 1 file' : `Zipping ${totalCount} files`;

    useDownloadStore.getState().startDownload({
      id: jobId,
      title,
      fileName: `${folder.name}.zip`,
      itemCount: totalCount || 1,
      isArchive: true,
    });

    try {
      await DownloadService.downloadFolder(
        folder,
        targetFiles,
        targetFolders,
        (progress, processed, total) => {
          useDownloadStore.getState().updateProgress(jobId, progress, processed);
        }
      );
      useDownloadStore.getState().completeDownload(jobId);
    } catch (err: any) {
      useDownloadStore.getState().failDownload(jobId, err.message || 'Packaging failed');
      throw err;
    }
  }

  // --- Starred & Recent ---
  async getStarredItems(): Promise<{ files: FileItem[]; folders: FolderItem[] }> {
    const localStarred = await localDb.getStarredItems();
    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          const { data: profRow } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
          const isMasterAccount = profRow?.role === 'admin';

          let filesQuery = supabase.from('files').select('*, owner:profiles(*)').eq('is_starred', true).is('deleted_at', null).order('name');
          let foldersQuery = supabase.from('folders').select('*, owner:profiles(*)').eq('is_starred', true).is('deleted_at', null).order('name');

          if (!isMasterAccount) {
            filesQuery = filesQuery.eq('owner_id', user.id);
            foldersQuery = foldersQuery.eq('owner_id', user.id);
          }

          const [filesRes, foldersRes] = await Promise.all([filesQuery, foldersQuery]);
          const remoteFiles = ((filesRes.data || []) as FileItem[]).filter(f => isMasterAccount || f.owner_id === user.id);
          const remoteFolders = ((foldersRes.data || []) as FolderItem[]).filter(f => isMasterAccount || f.owner_id === user.id);

          const fileMap = new Map<string, FileItem>();
          for (const lf of localStarred.files) {
            fileMap.set(lf.id, lf);
          }
          for (const rf of remoteFiles) {
            fileMap.set(rf.id, rf);
          }

          const folderMap = new Map<string, FolderItem>();
          for (const lf of localStarred.folders) {
            folderMap.set(lf.id, lf);
          }
          for (const rf of remoteFolders) {
            folderMap.set(rf.id, rf);
          }

          return {
            files: Array.from(fileMap.values()).filter(f => Boolean(f.is_starred) && !f.deleted_at),
            folders: Array.from(folderMap.values()).filter(f => Boolean(f.is_starred) && !f.deleted_at),
          };
        }
      } catch (err) {
        console.warn('Supabase getStarredItems fallback:', err);
      }
    }
    return localStarred;
  }

  async getRecentItems(limit: number = 24): Promise<FileItem[]> {
    const localRecent = await localDb.getRecentItems(limit);
    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          const { data: profRow } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
          const isMasterAccount = profRow?.role === 'admin';

          let recentQuery = supabase
            .from('files')
            .select('*, owner:profiles(*)')
            .is('deleted_at', null);

          if (!isMasterAccount) {
            recentQuery = recentQuery.eq('owner_id', user.id);
          }

          const { data, error } = await recentQuery
            .order('updated_at', { ascending: false })
            .limit(limit);
          const remoteFiles = (!error && Array.isArray(data)) ? (data as FileItem[]).filter(f => isMasterAccount || f.owner_id === user.id) : [];

          const fileMap = new Map<string, FileItem>();
          for (const lf of localRecent) {
            fileMap.set(lf.id, lf);
          }
          for (const rf of remoteFiles) {
            fileMap.set(rf.id, rf);
          }

          return Array.from(fileMap.values())
            .filter(f => !f.deleted_at)
            .sort((a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime())
            .slice(0, limit);
        }
      } catch (err) {
        console.warn('Supabase getRecentItems fallback:', err);
      }
    }
    return localRecent;
  }

  // --- Media ---
  async getMediaFiles(type: 'all' | 'image' | 'video' | 'audio' = 'all'): Promise<FileItem[]> {
    const localMedia = await localDb.getMediaFiles(type);
    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          const { data: profRow } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
          const isMasterAccount = profRow?.role === 'admin';
          const currentEmail = (user.email || '').trim().toLowerCase();

          let mediaQuery = supabase
            .from('files')
            .select('*, owner:profiles(*)')
            .is('deleted_at', null);

          if (!isMasterAccount) {
            mediaQuery = mediaQuery.eq('owner_id', user.id);
          }

          const { data, error } = await mediaQuery.order('created_at', { ascending: false });

          if (!error && Array.isArray(data)) {
            const userFiles = (data as FileItem[]).filter(f => isMasterAccount || f.owner_id === user.id);
            const remoteMap = new Map(userFiles.map((f) => [f.name.toLowerCase(), f]));
            const mediaFiles = userFiles.filter(f => {
              const cat = getFileCategory(f.mime_type, f.extension);
              if (type === 'all') return ['image', 'video', 'audio'].includes(cat);
              return cat === type;
            });
            const merged = [...mediaFiles];
            for (const lm of localMedia) {
              const isUserOwned = isMasterAccount ? true : (lm.owner_id === user.id || Boolean(lm.owner_id && lm.owner_id.includes(currentEmail.split('@')[0])));
              if (!remoteMap.has(lm.name.toLowerCase()) && isUserOwned) {
                merged.push(lm);
              }
            }
            return merged;
          }
        }
      } catch (err) {
        console.warn('Supabase getMediaFiles fallback:', err);
      }
    }
    return localMedia;
  }

  // --- Global Search across all folders & files ---
  async search(query: string, category: string = 'all'): Promise<{ files: FileItem[]; folders: FolderItem[] }> {
    const localResults = await localDb.search(query, category);
    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          const { data: profRow } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
          const isMasterAccount = profRow?.role === 'admin';
          const currentEmail = (user.email || '').trim().toLowerCase();
          const q = query.trim();
          let fileQuery = supabase
            .from('files')
            .select('*, owner:profiles(*)')
            .is('deleted_at', null)
            .ilike('name', `%${q}%`);

          if (!isMasterAccount) {
            fileQuery = fileQuery.eq('owner_id', user.id);
          }

          const { data: remoteFiles } = await fileQuery.limit(100);
          if (remoteFiles && Array.isArray(remoteFiles)) {
            const userFiles = (remoteFiles as FileItem[]).filter(f => isMasterAccount || f.owner_id === user.id);
            const map = new Map(userFiles.map((f) => [f.name.toLowerCase(), f]));
            const merged = [...userFiles];
            for (const lf of localResults.files) {
              const isUserOwned = isMasterAccount ? true : (lf.owner_id === user.id || Boolean(lf.owner_id && lf.owner_id.includes(currentEmail.split('@')[0])));
              if (!map.has(lf.name.toLowerCase()) && isUserOwned) {
                merged.push(lf);
              }
            }
            localResults.files = merged;
          }
        }
      } catch (err) {
        console.warn('Supabase search fallback:', err);
      }
    }
    return localResults;
  }

  // --- Versions ---
  async getFileVersions(fileId: string): Promise<FileVersionRecord[]> {
    return localDb.getFileVersions(fileId);
  }

  async restoreFileVersion(fileId: string, versionId: string): Promise<FileRecord> {
    return localDb.restoreFileVersion(fileId, versionId);
  }

  // --- Shares & Links ---
  async getShares(resourceId: string): Promise<ShareRecord[]> {
    return localDb.getShares(resourceId);
  }

  async createShare(
    resourceType: 'file' | 'folder',
    resourceId: string,
    email: string,
    permission: 'viewer' | 'commenter' | 'editor'
  ): Promise<ShareRecord> {
    return localDb.createShare(resourceType, resourceId, email, permission);
  }

  async deleteShare(shareId: string): Promise<void> {
    return localDb.deleteShare(shareId);
  }

  async getShareLinks(resourceId: string): Promise<ShareLinkRecord[]> {
    return localDb.getShareLinks(resourceId);
  }

  async createShareLink(options: {
    resourceType: 'file' | 'folder';
    resourceId: string;
    item?: FileItem | FolderItem;
    permission?: 'viewer' | 'editor';
    hasPassword?: boolean;
    password?: string;
    allowDownload?: boolean;
    expiresAt?: string | null;
  }): Promise<ShareLinkRecord & { share_url?: string; encoded_data?: string }> {
    return localDb.createShareLink(options);
  }

  async getShareLinkByToken(token: string, encodedData?: string | null): Promise<{ link: ShareLinkRecord; item: FileItem | FolderItem } | null> {
    return localDb.getShareLinkByToken(token, encodedData);
  }

  async revokeShareLink(linkId: string): Promise<void> {
    return localDb.revokeShareLink(linkId);
  }

  async getSharedWithMe(): Promise<{ files: FileItem[]; folders: FolderItem[] }> {
    return localDb.getSharedWithMe();
  }

  async recordSharedAccess(item: FileItem | FolderItem, link: ShareLinkRecord): Promise<void> {
    return localDb.recordSharedAccess(item, link);
  }

  async isItemInMyDrive(itemId: string): Promise<boolean> {
    return localDb.isItemInMyDrive(itemId);
  }

  async saveSharedItemToDrive(item: FileItem | FolderItem, isFolder: boolean): Promise<FileItem | FolderItem> {
    const saved = await localDb.saveSharedItemToDrive(item, isFolder);
    if (this.isConfiguredWithSupabase()) {
      try {
        const user = (await supabase.auth.getUser()).data.user;
        if (user && !isFolder) {
          const file = saved as FileItem;
          await supabase.from('files').upsert({
            id: file.id,
            owner_id: user.id,
            parent_folder_id: null,
            name: file.name,
            storage_path: file.storage_path,
            mime_type: file.mime_type,
            size_bytes: file.size_bytes,
            extension: file.extension,
            updated_at: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.warn('Supabase saveSharedItemToDrive sync error:', err);
      }
    }
    return saved;
  }

  // --- File Requests ---
  async getFileRequests(): Promise<FileRequestRecord[]> {
    return localDb.getFileRequests();
  }

  async createFileRequest(options: {
    targetFolderId: string;
    title: string;
    description?: string;
    maxFileSizeBytes?: number;
    allowedExtensions?: string[];
    expiresAt?: string;
  }): Promise<FileRequestRecord> {
    return localDb.createFileRequest(options);
  }

  async getFileRequestByToken(token: string): Promise<FileRequestRecord | null> {
    return localDb.getFileRequestByToken(token);
  }

  // --- Comments ---
  async getComments(fileId: string): Promise<CommentRecord[]> {
    return localDb.getComments(fileId);
  }

  async addComment(fileId: string, content: string, parentCommentId: string | null = null): Promise<CommentRecord> {
    return localDb.addComment(fileId, content, parentCommentId);
  }

  async deleteComment(commentId: string): Promise<void> {
    return localDb.deleteComment(commentId);
  }

  // --- Activity & Notifications ---
  async getActivityLogs(limit: number = 50): Promise<ActivityLogRecord[]> {
    return localDb.getActivityLogs(limit);
  }

  async logActivity(
    resourceType: any,
    resourceId: string | null,
    resourceName: string | null,
    action: any,
    details: Record<string, any> = {}
  ): Promise<void> {
    return localDb.logActivity(resourceType, resourceId, resourceName, action, details);
  }

  async getNotifications(): Promise<NotificationRecord[]> {
    return localDb.getNotifications();
  }

  async markNotificationRead(id: string): Promise<void> {
    return localDb.markNotificationRead(id);
  }

  async markAllNotificationsRead(): Promise<void> {
    return localDb.markAllNotificationsRead();
  }

  // --- Devices ---
  async getDevices(): Promise<DeviceRecord[]> {
    return localDb.getDevices();
  }

  async revokeDevice(id: string): Promise<void> {
    return localDb.revokeDevice(id);
  }

  // --- Analytics & Cleanup ---
  getStorageBreakdown(): StorageBreakdown {
    return localDb.getStorageBreakdown();
  }

  getStorageCleanupSuggestions(): {
    largeFiles: FileItem[];
    oldFiles: FileItem[];
    duplicateGroups: DuplicateFileGroup[];
    trashCount: number;
    trashBytes: number;
  } {
    return localDb.getStorageCleanupSuggestions();
  }
}

export const api = new UnifiedApiService();
