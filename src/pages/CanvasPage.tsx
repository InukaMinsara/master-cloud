import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { MasterCanvasHeader } from '@/features/canvas/components/MasterCanvasHeader';
import { MasterCanvasAppSwitcher } from '@/features/canvas/components/MasterCanvasAppSwitcher';
import { MasterCanvasTemplateGrid } from '@/features/canvas/components/MasterCanvasTemplateGrid';
import { MasterCanvasDocumentList } from '@/features/canvas/components/MasterCanvasDocumentList';
import { MasterCanvasActivityFeed } from '@/features/canvas/components/MasterCanvasActivityFeed';
import { CanvasDocumentItem } from '@/features/canvas/types';
import { FormatConverters } from '@/features/docs/formatConverters';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import { SlidesConverters } from '@/features/slides/slidesConverters';
import { useMasterSlidesStore } from '@/features/slides/stores/useMasterSlidesStore';
import { SheetsConverters } from '@/features/sheets/sheetsConverters';
import { useMasterSheetsStore } from '@/features/sheets/stores/useMasterSheetsStore';
import { useMasterFormsStore } from '@/features/forms/stores/useMasterFormsStore';
import { DrawConverters } from '@/features/draw/drawConverters';
import { useMasterDrawStore } from '@/features/draw/stores/useMasterDrawStore';
import { useMasterSitesStore } from '@/features/sites/stores/useMasterSitesStore';
import { useMasterVidsStore } from '@/features/vids/stores/useMasterVidsStore';
import { useMasterPicsStore } from '@/features/pics/stores/useMasterPicsStore';
import { useMasterMapsStore } from '@/features/maps/stores/useMasterMapsStore';
import { parseMmapProjectJson } from '@/features/maps/mapsEngine';
import { useMasterWhiteboardStore } from '@/features/whiteboard/stores/useMasterWhiteboardStore';
import { parseMboardJson } from '@/features/whiteboard/whiteboardEngine';
import { useMasterNotesStore } from '@/features/notes/stores/useMasterNotesStore';
import { parseMnoteJson } from '@/features/notes/notesEngine';
import { useMasterTasksStore } from '@/features/tasks/stores/useMasterTasksStore';
import { parseMtaskJson } from '@/features/tasks/tasksEngine';
import { useMasterCalendarStore } from '@/features/calendar/stores/useMasterCalendarStore';
import { importEventsFromIcs, parseMcalJson } from '@/features/calendar/calendarEngine';
import { useMasterPdfStore } from '@/features/pdf/stores/useMasterPdfStore';
import { parseMpdfJson } from '@/features/pdf/pdfEngine';
import { useMaster3dStore } from '@/features/studio3d/stores/useMaster3dStore';
import { importGlbToNodes, importObjToNodes, importStlToNodes, parseM3dBundle } from '@/features/studio3d/meshEngine';
import { useMasterAudioStore } from '@/features/audio/stores/useMasterAudioStore';
import { parseMaudioBundle } from '@/features/audio/audioEngine';
import { api } from '@/services/api';
import { toast } from 'sonner';

export const CanvasPage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<CanvasDocumentItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const { openNewDocument } = useMasterDocsStore();
  const { openImportedDeck } = useMasterSlidesStore();
  const { openImportedWorkbook } = useMasterSheetsStore();
  const { openImportedForm } = useMasterFormsStore();
  const { openImportedDocument } = useMasterDrawStore();
  const { openImportedSite } = useMasterSitesStore();
  const { openImportedProject } = useMasterVidsStore();
  const { openImportedProject: openImportedPicsProject } = useMasterPicsStore();
  const { loadMmapProject } = useMasterMapsStore();
  const { loadBoardDoc } = useMasterWhiteboardStore();
  const { loadBundle: loadNotesBundle } = useMasterNotesStore();
  const { loadBundle: loadTasksBundle } = useMasterTasksStore();
  const { loadBundle: loadCalendarBundle, importEventsBatch } = useMasterCalendarStore();
  const { loadPdfBytes, loadMpdfBundle } = useMasterPdfStore();
  const { loadBundle: load3dBundle, importNodes: import3dNodes } = useMaster3dStore();
  const { loadAudioFile, loadMaudioBundle } = useMasterAudioStore();

  // Load documents from Master Cloud
  const loadDocuments = async () => {
    setIsLoading(true);
    try {
      const files = await api.getFiles(null, false);
      const docExtensions = ['docx', 'doc', 'mdoc', 'mword', 'md', 'txt', 'xlsx', 'xls', 'csv', 'msheet', 'pptx', 'ppt', 'mslide', 'mform', 'mdraw', 'mboard', 'mnote', 'mtask', 'mcal', 'ics', 'pdf', 'mpdf', 'm3d', 'glb', 'gltf', 'obj', 'stl', 'maudio', 'msite', 'mvid', 'mpic', 'mmap'];

      const docItems: CanvasDocumentItem[] = files
        .filter((f) => {
          const ext = f.extension.toLowerCase();
          return (
            docExtensions.includes(ext) ||
            f.mime_type.includes('word') ||
            f.mime_type.includes('document') ||
            f.mime_type.includes('spreadsheet') ||
            f.mime_type.includes('excel') ||
            f.mime_type.includes('master-sheet') ||
            f.mime_type.includes('master-form') ||
            f.mime_type.includes('master-draw') ||
            f.mime_type.includes('master-site') ||
            f.mime_type.includes('master-vids') ||
            f.mime_type.includes('master-pics') ||
            f.mime_type.includes('master-map') ||
            f.mime_type.includes('mastercloud.whiteboard') ||
            f.mime_type.includes('master-board') ||
            f.mime_type.includes('master-note') ||
            f.mime_type.includes('master-task') ||
            f.mime_type.includes('master-calendar') ||
            f.mime_type.includes('text/calendar') ||
            f.mime_type.includes('application/pdf') ||
            f.mime_type.includes('master-pdf') ||
            f.mime_type.includes('master-3d') ||
            f.mime_type.includes('master-audio') ||
            f.mime_type.includes('model/') ||
            f.mime_type.includes('presentation') ||
            f.mime_type.includes('master-slide') ||
            f.mime_type.includes('markdown') ||
            f.mime_type.includes('master-doc')
          );
        })
        .map((f) => ({
          id: f.id,
          name: f.name,
          title: f.name.replace(/\.[^/.]+$/, ''),
          extension: f.extension,
          updatedAt: f.updated_at,
          createdAt: f.created_at,
          sizeBytes: f.size_bytes,
          isStarred: f.is_starred,
          fileItem: f,
          sourceApp:
            ['xlsx', 'xls', 'csv', 'msheet'].includes(f.extension.toLowerCase())
              ? 'sheets'
              : ['pptx', 'ppt', 'mslide'].includes(f.extension.toLowerCase())
              ? 'slides'
              : f.extension.toLowerCase() === 'mform'
              ? 'forms'
              : ['mdraw', 'svg'].includes(f.extension.toLowerCase())
              ? 'draw'
              : f.extension.toLowerCase() === 'msite'
              ? 'sites'
              : f.extension.toLowerCase() === 'mvid'
              ? 'vids'
              : f.extension.toLowerCase() === 'mpic'
              ? 'pics'
              : f.extension.toLowerCase() === 'mmap'
              ? 'maps'
              : f.extension.toLowerCase() === 'mboard'
              ? 'whiteboard'
              : f.extension.toLowerCase() === 'mnote'
              ? 'notes'
              : f.extension.toLowerCase() === 'mtask'
              ? 'tasks'
              : ['mcal', 'ics'].includes(f.extension.toLowerCase())
              ? 'calendar'
              : ['pdf', 'mpdf'].includes(f.extension.toLowerCase())
              ? 'pdf'
              : ['m3d', 'glb', 'gltf', 'obj', 'stl'].includes(f.extension.toLowerCase())
              ? '3d'
              : ['maudio', 'mp3', 'wav', 'flac', 'm4a', 'ogg'].includes(f.extension.toLowerCase())
              ? 'audio'
              : 'docs',
        }));

      setDocuments(docItems);
    } catch (err) {
      console.error('Failed to load documents for Master Canvas:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const handleStarToggle = async (id: string) => {
    try {
      await api.toggleStarFile(id);
      setDocuments((prev) =>
        prev.map((d) => (d.id === id ? { ...d, isStarred: !d.isStarred } : d))
      );
      toast.success('Updated starred document');
    } catch {
      toast.error('Failed to update star status');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.softDeleteFile(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      toast.success('Document moved to trash');
    } catch {
      toast.error('Failed to delete document');
    }
  };

  const handleDownload = async (doc: CanvasDocumentItem) => {
    try {
      const blob = await api.getFileBlob(doc.fileItem?.storage_path || '');
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = doc.name;
        a.click();
        URL.revokeObjectURL(url);
        toast.success(`Downloaded ${doc.name}`);
      }
    } catch {
      toast.error('Could not download file');
    }
  };

  const handleNewDoc = () => {
    openNewDocument();
    navigate('/canvas/docs');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
        toast.loading('Importing Spreadsheet into Master Sheets...');
        const sheets = await SheetsConverters.importSpreadsheet(file, file.name.replace(/\.[^/.]+$/, ''));
        openImportedWorkbook(file.name.replace(/\.[^/.]+$/, ''), sheets);
        toast.dismiss();
        navigate('/canvas/sheets');
      } else if (ext === 'msheet') {
        const data = JSON.parse(await file.text());
        openImportedWorkbook(
          data.title || file.name.replace(/\.msheet$/i, ''),
          Array.isArray(data.sheets) ? data.sheets : []
        );
        navigate('/canvas/sheets');
      } else if (ext === 'mform') {
        const data = JSON.parse(await file.text());
        openImportedForm(data, null);
        navigate('/canvas/forms');
      } else if (ext === 'mdraw') {
        const data = JSON.parse(await file.text());
        openImportedDocument(data, null, file.name.replace(/\.mdraw$/i, ''));
        navigate('/canvas/draw');
      } else if (ext === 'svg') {
        const elements = DrawConverters.importSvgToElements(await file.text());
        openImportedDocument({ elements, title: file.name.replace(/\.svg$/i, '') }, null);
        navigate('/canvas/draw');
      } else if (ext === 'msite') {
        const data = JSON.parse(await file.text());
        openImportedSite(data, null, file.name.replace(/\.msite$/i, ''));
        navigate('/canvas/sites');
      } else if (ext === 'mvid') {
        const data = JSON.parse(await file.text());
        openImportedProject(data, null, file.name.replace(/\.mvid$/i, ''));
        navigate('/canvas/vids');
      } else if (ext === 'mpic') {
        const data = JSON.parse(await file.text());
        openImportedPicsProject(data, null, file.name.replace(/\.mpic$/i, ''));
        navigate('/canvas/pics');
      } else if (ext === 'mmap') {
        const parsed = parseMmapProjectJson(await file.text());
        if (parsed) {
          loadMmapProject(parsed, null);
          navigate('/canvas/maps');
        }
      } else if (ext === 'mboard') {
        const parsed = parseMboardJson(await file.text());
        if (parsed) {
          loadBoardDoc(parsed);
          navigate('/canvas/whiteboard');
        }
      } else if (ext === 'mnote') {
        const parsed = parseMnoteJson(await file.text());
        if (parsed) {
          loadNotesBundle(parsed, null);
          navigate('/canvas/notes');
        }
      } else if (ext === 'mtask') {
        const parsed = parseMtaskJson(await file.text());
        if (parsed) {
          loadTasksBundle(parsed, null);
          navigate('/canvas/tasks');
        }
      } else if (ext === 'mcal' || ext === 'ics') {
        const raw = await file.text();
        if (ext === 'ics') {
          importEventsBatch(importEventsFromIcs(raw));
          navigate('/canvas/calendar');
        } else {
          const parsed = parseMcalJson(raw);
          if (parsed) {
            loadCalendarBundle(parsed, null);
            navigate('/canvas/calendar');
          }
        }
      } else if (ext === 'pdf') {
        const buf = new Uint8Array(await file.arrayBuffer());
        await loadPdfBytes(buf, file.name, null);
        navigate('/canvas/pdf');
      } else if (ext === 'mpdf') {
        const parsed = parseMpdfJson(await file.text());
        if (parsed) {
          await loadMpdfBundle(parsed, null);
          navigate('/canvas/pdf');
        }
      } else if (ext === 'm3d') {
        const parsed = parseM3dBundle(await file.text());
        if (parsed) {
          load3dBundle(parsed);
          navigate('/canvas/3d');
        }
      } else if (ext === 'obj') {
        const nodes = importObjToNodes(await file.text(), file.name.replace(/\.obj$/i, ''));
        import3dNodes(nodes, file.name);
        navigate('/canvas/3d');
      } else if (ext === 'stl') {
        const nodes = importStlToNodes(await file.arrayBuffer(), file.name.replace(/\.stl$/i, ''));
        import3dNodes(nodes, file.name);
        navigate('/canvas/3d');
      } else if (ext === 'glb' || ext === 'gltf') {
        const nodes = await importGlbToNodes(await file.arrayBuffer(), file.name.replace(/\.(glb|gltf)$/i, ''));
        import3dNodes(nodes, file.name);
        navigate('/canvas/3d');
      } else if (ext === 'maudio') {
        const parsed = parseMaudioBundle(await file.text());
        if (parsed) {
          loadMaudioBundle(parsed, null);
          navigate('/canvas/audio');
        }
      } else if (['mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac'].includes(ext || '')) {
        await loadAudioFile(file, file.name, null);
        navigate('/canvas/audio');
      } else if (ext === 'pptx') {
        toast.loading('Importing PowerPoint (.pptx) into Master Slides...');
        const imported = await SlidesConverters.importPptx(file);
        openImportedDeck(file.name.replace(/\.pptx$/i, ''), imported.slides);
        toast.dismiss();
        navigate('/canvas/slides');
      } else if (ext === 'mslide') {
        const data = JSON.parse(await file.text());
        openImportedDeck(
          data.title || file.name.replace(/\.mslide$/i, ''),
          Array.isArray(data.slides) ? data.slides : [],
          null,
          data.themeId || 'swiss-light'
        );
        navigate('/canvas/slides');
      } else if (ext === 'docx') {
        toast.loading('Importing Word (.docx) into Master Docs...');
        const imported = await FormatConverters.importDocx(file);
        openNewDocument(imported.title || file.name.replace(/\.docx$/i, ''), imported.html);
        toast.dismiss();
        navigate('/canvas/docs');
      } else if (ext === 'md' || ext === 'txt') {
        const text = await file.text();
        const html = text
          .split('\n\n')
          .map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`)
          .join('');
        openNewDocument(file.name.replace(/\.[^/.]+$/, ''), html);
        navigate('/canvas/docs');
      } else {
        toast.error('Unsupported file. Upload .docx, .pptx, .mslide, .md, or .txt');
      }
    } catch (err: any) {
      toast.dismiss();
      toast.error(`Import failed: ${err.message}`);
    }
  };

  return (
    <div className="flex-1 flex flex-col p-4 sm:p-6 lg:p-8 overflow-y-auto space-y-8 bg-background">
      {/* Hidden file input for file import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,.doc,.xlsx,.xls,.csv,.msheet,.mform,.mdraw,.mboard,.mnote,.mtask,.mcal,.ics,.pdf,.mpdf,.m3d,.glb,.gltf,.obj,.stl,.maudio,.mp3,.wav,.flac,.m4a,.ogg,.msite,.mvid,.mpic,.mmap,.svg,.pptx,.mslide,.md,.txt,.mdoc,.json"
        className="hidden"
        onChange={handleImportFile}
      />

      {/* Workspace Header & Search */}
      <MasterCanvasHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNewDoc={handleNewDoc}
        onImportClick={() => fileInputRef.current?.click()}
      />

      {/* Productivity Suite App Switcher */}
      <MasterCanvasAppSwitcher />

      {/* Start New Document Templates Carousel */}
      <MasterCanvasTemplateGrid />

      {/* Main Content Area: Document List + Activity Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 pt-2">
        {/* Left 3 Cols: Document Browser & Filters */}
        <div className="lg:col-span-3 space-y-4">
          <MasterCanvasDocumentList
            documents={documents}
            searchQuery={searchQuery}
            onStarToggle={handleStarToggle}
            onDelete={handleDelete}
            onDownload={handleDownload}
            onNewDoc={handleNewDoc}
          />
        </div>

        {/* Right Col: Activity Feed & Cloud Storage Status */}
        <div className="lg:col-span-1 space-y-4">
          <MasterCanvasActivityFeed documents={documents} />
        </div>
      </div>
    </div>
  );
};

export default CanvasPage;
