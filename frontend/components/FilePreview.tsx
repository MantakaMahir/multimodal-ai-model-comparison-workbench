import { Attachment } from "@/lib/types";

/** Render staged attachments before submission. */
export default function FilePreview({ files, onRemove }: { files: Attachment[]; onRemove: (id: string) => void }) {
  if (!files.length) {
    return null;
  }

  return (
    <div className="file-preview-list">
      {files.map((file) => (
        <div key={file.id} className="file-chip">
          <strong>{file.kind.toUpperCase()}</strong>
          <span className="file-chip-name">{file.name}</span>
          <button type="button" className="file-chip-remove" onClick={() => onRemove(file.id)} aria-label={`Remove ${file.name}`}>
            x
          </button>
        </div>
      ))}
    </div>
  );
}
