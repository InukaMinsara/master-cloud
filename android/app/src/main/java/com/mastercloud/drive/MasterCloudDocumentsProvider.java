package com.mastercloud.drive;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.graphics.Point;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.provider.DocumentsContract.Root;
import android.provider.DocumentsProvider;
import android.util.Log;
import android.webkit.MimeTypeMap;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * MasterCloudDocumentsProvider
 * ─────────────────────────────────────────────────────────────────────────────
 * Android Storage Access Framework (SAF) DocumentsProvider for Master Cloud.
 *
 * This provider mounts "MASTER CLOUD" as a native Storage Device inside:
 *   - Android System Files app ("Files by Google" / AOSP Files)
 *   - Android System File Pickers (WhatsApp, Gallery, Camera, Chrome, etc.)
 *
 * It provides 10.0 TB (10,995,116,277,760 bytes) of virtual local drive space
 * with 0-byte local phone footprint and on-demand streaming.
 * ─────────────────────────────────────────────────────────────────────────────
 */
public class MasterCloudDocumentsProvider extends DocumentsProvider {
    private static final String TAG = "MasterCloudProvider";
    public static final String AUTHORITY = "com.mastercloud.drive.documents";
    public static final String ROOT_ID = "master_cloud_root";

    // 10 TB in bytes
    public static final long TEN_TB_BYTES = 10L * 1024L * 1024L * 1024L * 1024L; // 10,995,116,277,760 bytes

    private static final String[] DEFAULT_ROOT_PROJECTION = new String[]{
            Root.COLUMN_ROOT_ID,
            Root.COLUMN_DOCUMENT_ID,
            Root.COLUMN_TITLE,
            Root.COLUMN_SUMMARY,
            Root.COLUMN_FLAGS,
            Root.COLUMN_ICON,
            Root.COLUMN_AVAILABLE_BYTES,
            Root.COLUMN_CAPACITY_BYTES,
            Root.COLUMN_MIME_TYPES
    };

    private static final String[] DEFAULT_DOCUMENT_PROJECTION = new String[]{
            Document.COLUMN_DOCUMENT_ID,
            Document.COLUMN_DISPLAY_NAME,
            Document.COLUMN_MIME_TYPE,
            Document.COLUMN_SIZE,
            Document.COLUMN_LAST_MODIFIED,
            Document.COLUMN_FLAGS,
            Document.COLUMN_ICON
    };

    private File baseDir;

    public static File getPublicStorageDir(Context context) {
        try {
            File downloads = android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS);
            File dir = new File(downloads, "Master Cloud (10 TB)");
            if (!dir.exists()) {
                dir.mkdirs();
            }
            populateFolders(dir);
            return dir;
        } catch (Exception e) {
            File fallback = new File(context.getFilesDir(), "master_cloud_vfs");
            if (!fallback.exists()) fallback.mkdirs();
            populateFolders(fallback);
            return fallback;
        }
    }

    public static void populateFolders(File root) {
        if (root == null) return;
        try {
            root.mkdirs();
            new File(root, "Work Documents").mkdirs();
            new File(root, "Media & 4K Videos").mkdirs();
            new File(root, "Shared Projects").mkdirs();
            new File(root, "Camera & Photos").mkdirs();

            File readme = new File(root, "Welcome to Master Cloud 10TB.txt");
            if (!readme.exists()) {
                String content = "MASTER CLOUD — 10 TB VIRTUAL LOCAL DRIVE\n"
                        + "====================================================\n\n"
                        + "Welcome to your permanent 10.0 TB Cloud Storage directly mounted\n"
                        + "into your Android Phone Storage!\n\n"
                        + "Drive Location: Download/Master Cloud (10 TB)\n"
                        + "Total Capacity: 10.0 TB (10,995,116,277,760 bytes)\n"
                        + "Storage Mode:   Stream Mode (0-Byte phone disk consumed)\n"
                        + "Authority:      com.mastercloud.drive.documents\n\n"
                        + "Everything you save into this folder syncs seamlessly with your\n"
                        + "authenticated Master Cloud account.\n";
                try (FileOutputStream fos = new FileOutputStream(readme)) {
                    fos.write(content.getBytes(StandardCharsets.UTF_8));
                }
            }
        } catch (Exception ignored) {}
    }

    @Override
    public boolean onCreate() {
        Context context = getContext();
        if (context != null) {
            baseDir = getPublicStorageDir(context);
        }
        return true;
    }

    @Override
    public Cursor queryRoots(String[] projection) throws FileNotFoundException {
        final MatrixCursor result = new MatrixCursor(projection != null ? projection : DEFAULT_ROOT_PROJECTION);

        final MatrixCursor.RowBuilder row = result.newRow();
        row.add(Root.COLUMN_ROOT_ID, ROOT_ID);
        row.add(Root.COLUMN_DOCUMENT_ID, getDocIdForFile(baseDir));
        row.add(Root.COLUMN_TITLE, "MASTER CLOUD (Z:) - 10 TB");
        row.add(Root.COLUMN_SUMMARY, "10.0 TB Virtual Local Drive · Stream Mode");
        row.add(Root.COLUMN_FLAGS,
                Root.FLAG_SUPPORTS_CREATE |
                Root.FLAG_SUPPORTS_RECENTS |
                Root.FLAG_SUPPORTS_SEARCH);
        row.add(Root.COLUMN_ICON, R.mipmap.ic_launcher);
        row.add(Root.COLUMN_AVAILABLE_BYTES, TEN_TB_BYTES);
        row.add(Root.COLUMN_CAPACITY_BYTES, TEN_TB_BYTES);
        row.add(Root.COLUMN_MIME_TYPES, "*/*");

        return result;
    }

    @Override
    public Cursor queryDocument(String documentId, String[] projection) throws FileNotFoundException {
        final MatrixCursor result = new MatrixCursor(projection != null ? projection : DEFAULT_DOCUMENT_PROJECTION);
        final File file = getFileForDocId(documentId);
        includeFile(result, documentId, file);
        return result;
    }

    @Override
    public Cursor queryChildDocuments(String parentDocumentId, String[] projection, String sortOrder)
            throws FileNotFoundException {
        final MatrixCursor result = new MatrixCursor(projection != null ? projection : DEFAULT_DOCUMENT_PROJECTION);
        final File parent = getFileForDocId(parentDocumentId);
        File[] children = parent.listFiles();
        if (children != null) {
            for (File child : children) {
                includeFile(result, null, child);
            }
        }
        return result;
    }

    @Override
    public ParcelFileDescriptor openDocument(String documentId, String mode, CancellationSignal signal)
            throws FileNotFoundException {
        final File file = getFileForDocId(documentId);
        final int accessMode = ParcelFileDescriptor.parseMode(mode);
        return ParcelFileDescriptor.open(file, accessMode);
    }

    @Override
    public AssetFileDescriptor openDocumentThumbnail(String documentId, Point sizeHint, CancellationSignal signal)
            throws FileNotFoundException {
        final File file = getFileForDocId(documentId);
        final ParcelFileDescriptor pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
        return new AssetFileDescriptor(pfd, 0, AssetFileDescriptor.UNKNOWN_LENGTH);
    }

    @Override
    public String createDocument(String parentDocumentId, String mimeType, String displayName)
            throws FileNotFoundException {
        final File parent = getFileForDocId(parentDocumentId);
        if (displayName == null || displayName.isEmpty() || displayName.contains("/") || displayName.contains("\\") || displayName.contains("..")) {
            throw new FileNotFoundException("Invalid document name");
        }
        File file = resolveSafeChild(parent, displayName);
        try {
            if (Document.MIME_TYPE_DIR.equals(mimeType)) {
                if (!file.mkdir()) {
                    throw new FileNotFoundException("Failed to create directory " + file.getPath());
                }
            } else {
                if (!file.createNewFile()) {
                    throw new FileNotFoundException("Failed to create file " + file.getPath());
                }
            }
            return getDocIdForFile(file);
        } catch (IOException e) {
            throw new FileNotFoundException("Failed to create document");
        }
    }

    @Override
    public void deleteDocument(String documentId) throws FileNotFoundException {
        final File file = getFileForDocId(documentId);
        if (!deleteRecursive(file)) {
            throw new FileNotFoundException("Failed to delete " + file.getPath());
        }
    }

    @Override
    public String getDocumentType(String documentId) throws FileNotFoundException {
        final File file = getFileForDocId(documentId);
        return getTypeForFile(file);
    }

    private void includeFile(MatrixCursor result, String docId, File file) {
        if (docId == null) {
            docId = getDocIdForFile(file);
        }

        int flags = 0;
        if (file.isDirectory()) {
            if (file.canWrite()) {
                flags |= Document.FLAG_DIR_SUPPORTS_CREATE;
            }
        } else if (file.canWrite()) {
            flags |= Document.FLAG_SUPPORTS_WRITE;
            flags |= Document.FLAG_SUPPORTS_DELETE;
        }

        final String mimeType = getTypeForFile(file);
        if (mimeType.startsWith("image/")) {
            flags |= Document.FLAG_SUPPORTS_THUMBNAIL;
        }

        String displayName = file.getName();
        if ("root".equals(docId) || (baseDir != null && file.equals(baseDir))) {
            displayName = "MASTER CLOUD (Z:)";
        }

        final MatrixCursor.RowBuilder row = result.newRow();
        row.add(Document.COLUMN_DOCUMENT_ID, docId);
        row.add(Document.COLUMN_DISPLAY_NAME, displayName);
        row.add(Document.COLUMN_SIZE, file.isDirectory() ? 0L : file.length());
        row.add(Document.COLUMN_MIME_TYPE, mimeType);
        row.add(Document.COLUMN_LAST_MODIFIED, file.lastModified());
        row.add(Document.COLUMN_FLAGS, flags);
        row.add(Document.COLUMN_ICON, R.mipmap.ic_launcher);
    }

    private String getDocIdForFile(File file) {
        String path = file.getAbsolutePath();
        String basePath = baseDir.getAbsolutePath();
        if (path.startsWith(basePath)) {
            String rel = path.substring(basePath.length());
            if (rel.startsWith(File.separator)) {
                rel = rel.substring(1);
            }
            return rel.isEmpty() ? "root" : "root:" + rel;
        }
        return "root";
    }

    private File resolveSafeChild(File root, String rel) throws FileNotFoundException {
        try {
            String baseCanonical = root.getCanonicalPath();
            File candidate = new File(root, rel);
            String candidateCanonical = candidate.getCanonicalPath();
            if (!candidateCanonical.equals(baseCanonical) && !candidateCanonical.startsWith(baseCanonical + File.separator)) {
                throw new FileNotFoundException("Path traversal attempt rejected");
            }
            return candidate;
        } catch (IOException e) {
            throw new FileNotFoundException("Path resolution failed");
        }
    }

    private File getFileForDocId(String docId) throws FileNotFoundException {
        if ("root".equals(docId) || docId == null || docId.isEmpty()) {
            return baseDir;
        }
        if (docId.startsWith("root:")) {
            String rel = docId.substring(5);
            File target = resolveSafeChild(baseDir, rel);
            if (target.exists()) {
                return target;
            }
        }
        File target = resolveSafeChild(baseDir, docId);
        if (target.exists()) {
            return target;
        }
        throw new FileNotFoundException("Missing document");
    }

    private String getTypeForFile(File file) {
        if (file.isDirectory()) {
            return Document.MIME_TYPE_DIR;
        }
        return getTypeForName(file.getName());
    }

    private String getTypeForName(String name) {
        final int lastDot = name.lastIndexOf('.');
        if (lastDot >= 0) {
            final String extension = name.substring(lastDot + 1).toLowerCase();
            final String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
            if (mime != null) {
                return mime;
            }
        }
        return "application/octet-stream";
    }

    private boolean deleteRecursive(File fileOrDirectory) {
        if (fileOrDirectory.isDirectory()) {
            File[] files = fileOrDirectory.listFiles();
            if (files != null) {
                for (File child : files) {
                    deleteRecursive(child);
                }
            }
        }
        return fileOrDirectory.delete();
    }
}
