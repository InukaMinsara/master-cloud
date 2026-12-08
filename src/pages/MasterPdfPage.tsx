import React, { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '@/services/api';
import { MasterPdfNavbar } from '@/features/pdf/components/MasterPdfNavbar';
import { MasterPdfStage } from '@/features/pdf/components/MasterPdfStage';
import { MasterPdfToolbar } from '@/features/pdf/components/MasterPdfToolbar';
import { MasterPdfModals } from '@/features/pdf/components/MasterPdfModals';
import { parseMpdfJson } from '@/features/pdf/pdfEngine';
import { useMasterPdfStore } from '@/features/pdf/stores/useMasterPdfStore';

export const MasterPdfPage: React.FC = () => {
  const { pdfId } = useParams<{ pdfId?: string }>();
  const [searchParams] = useSearchParams();
  const fileId = searchParams.get('fileId') || (pdfId && pdfId !== 'new' ? pdfId : null);

  const {
    pdfBytes,
    selectedAnnId,
    initStarterDocument,
    loadPdfBytes,
    loadMpdfBundle,
    undo,
    redo,
    deleteAnnotation,
    setTool,
    setToastMessage,
  } = useMasterPdfStore();

  useEffect(() => {
    if (fileId) {
      let cancelled = false;
      (async () => {
        try {
          setToastMessage('Loading PDF from Master Cloud...');
          const [meta, blob] = await Promise.all([api.getFileById(fileId), api.getFileBlob(fileId)]);
          if (cancelled || !blob) {
            if (!cancelled) await initStarterDocument();
            return;
          }
          const ext = (meta?.extension || meta?.name?.split('.').pop() || '').toLowerCase();
          if (ext === 'mpdf') {
            const parsed = parseMpdfJson(await blob.text());
            if (parsed) {
              await loadMpdfBundle(parsed, fileId);
              setToastMessage(`Loaded project "${meta?.name}"`);
              setTimeout(() => setToastMessage(null), 2000);
              return;
            }
          }
          const bytes = new Uint8Array(await blob.arrayBuffer());
          await loadPdfBytes(bytes, meta?.name || 'Cloud Document.pdf', fileId);
          setToastMessage(`Opened "${meta?.name || 'Document.pdf'}"`);
          setTimeout(() => setToastMessage(null), 2000);
        } catch {
          if (!cancelled) {
            await initStarterDocument();
            setToastMessage(null);
          }
        }
      })();
      return () => {
        cancelled = true;
      };
    } else if (!pdfBytes) {
      initStarterDocument();
    }
  }, [fileId, initStarterDocument, loadPdfBytes, loadMpdfBundle, setToastMessage]);

  // Clean keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAnnId) {
        e.preventDefault();
        deleteAnnotation(selectedAnnId);
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      switch (e.key.toLowerCase()) {
        case 'v':
          setTool('select');
          break;
        case 'e':
          setTool('edit-text');
          break;
        case 't':
          setTool('text');
          break;
        case 'h':
          setTool('highlight');
          break;
        case 'p':
          setTool('ink');
          break;
        case 'w':
          setTool('whiteout');
          break;
        case 'r':
          setTool('redact');
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, selectedAnnId, deleteAnnotation, setTool]);

  return (
    <main className="flex h-screen w-screen flex-col overflow-hidden bg-slate-200">
      <MasterPdfNavbar />
      <MasterPdfStage />
      <MasterPdfToolbar />
      <MasterPdfModals />
    </main>
  );
};

export default MasterPdfPage;
