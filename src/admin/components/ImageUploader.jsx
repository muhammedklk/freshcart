import React, { useRef, useState } from 'react';
import { ImagePlus, Link2, RefreshCw, Star, Trash2, UploadCloud } from 'lucide-react';
import { adminService } from '../../services/adminService';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 4 * 1024 * 1024;

export default function ImageUploader({
  value,
  onChange,
  type = 'product',
  multiple = false,
  label = 'Media',
  onNotify,
}) {
  const fileInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const [replaceIndex, setReplaceIndex] = useState(null);
  const [manualUrl, setManualUrl] = useState('');
  const [error, setError] = useState('');

  const items = multiple
    ? (Array.isArray(value) ? value.filter(Boolean) : value ? [value] : [])
    : (value ? [value] : []);

  const emitChange = (nextList) => {
    if (multiple) onChange(nextList);
    else onChange(nextList[0] || '');
  };

  const validateFiles = (files) => {
    for (const file of files) {
      if (!ALLOWED_TYPES.has(file.type)) {
        return `Unsupported format "${file.name}". Allowed: JPG, PNG, WEBP.`;
      }
      if (file.size > MAX_BYTES) {
        return `File "${file.name}" exceeds the 4 MB upload limit.`;
      }
    }
    return '';
  };

  const handleUploadFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const validationErr = validateFiles(files);
    if (validationErr) {
      setError(validationErr);
      onNotify?.(validationErr, 'danger');
      return;
    }

    setError('');
    setUploading(true);
    try {
      if (multiple) {
        const uploaded = await adminService.uploadMultiple(files, type);
        const urls = (Array.isArray(uploaded) ? uploaded : [uploaded]).map((u) => u?.url).filter(Boolean);
        emitChange([...items, ...urls]);
        onNotify?.(`${urls.length} image(s) uploaded`);
      } else {
        const uploaded = await adminService.uploadSingle(files[0], type);
        if (uploaded?.url) {
          emitChange([uploaded.url]);
          onNotify?.('Image uploaded');
        }
      }
    } catch (err) {
      const msg = err?.message || 'Image upload failed.';
      setError(msg);
      onNotify?.(msg, 'danger');
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceFile = async (file) => {
    if (!file || replaceIndex === null) return;
    const validationErr = validateFiles([file]);
    if (validationErr) {
      setError(validationErr);
      onNotify?.(validationErr, 'danger');
      return;
    }
    const previousUrl = items[replaceIndex];
    setError('');
    setUploading(true);
    try {
      const uploaded = await adminService.replaceImage(file, type, previousUrl);
      if (uploaded?.url) {
        const next = [...items];
        next[replaceIndex] = uploaded.url;
        emitChange(next);
        onNotify?.('Image replaced cleanly');
      }
    } catch (err) {
      const msg = err?.message || 'Could not replace image.';
      setError(msg);
      onNotify?.(msg, 'danger');
    } finally {
      setReplaceIndex(null);
      setUploading(false);
    }
  };

  const handleRemove = async (idx) => {
    const targetUrl = items[idx];
    const next = items.filter((_, i) => i !== idx);
    emitChange(next);
    if (targetUrl && targetUrl.includes('res.cloudinary.com')) {
      try {
        await adminService.deleteImage(targetUrl, type);
      } catch {
        // Asset may still be referenced by another entity; ignore remote cleanup failure
      }
    }
  };

  const setPrimary = (idx) => {
    if (idx === 0 || !multiple) return;
    const chosen = items[idx];
    const next = [chosen, ...items.filter((_, i) => i !== idx)];
    emitChange(next);
    onNotify?.('Primary image updated');
  };

  const handleTileDrop = (targetIdx) => {
    if (dragIndex === null || dragIndex === targetIdx || !multiple) return;
    const next = [...items];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIdx, 0, moved);
    setDragIndex(null);
    emitChange(next);
  };

  const handleAddUrl = () => {
    const clean = manualUrl.trim();
    if (!clean) return;
    try {
      const parsed = new URL(clean);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Invalid URL');
    } catch {
      setError('Enter a valid http/https image URL.');
      return;
    }
    setError('');
    if (multiple) emitChange(items.includes(clean) ? items : [...items, clean]);
    else emitChange([clean]);
    setManualUrl('');
  };

  return (
    <div className="adm-field adm-field--full">
      <span>{label}</span>

      {items.length > 0 && (
        <div className="adm-img-grid">
          {items.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className={`adm-img-tile ${idx === 0 ? 'is-primary' : ''}`}
              draggable={multiple}
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleTileDrop(idx)}
              title={multiple ? 'Drag to reorder gallery images' : 'Preview'}
            >
              <img src={url} alt={`Asset ${idx + 1}`} />
              {idx === 0 && multiple && <span className="adm-img-tile__badge">Primary</span>}
              <div className="adm-img-tile__actions">
                {multiple && idx > 0 && (
                  <button
                    type="button"
                    className="adm-icon-btn"
                    onClick={() => setPrimary(idx)}
                    aria-label="Make primary image"
                    title="Make primary"
                  >
                    <Star size={13} />
                  </button>
                )}
                <button
                  type="button"
                  className="adm-icon-btn"
                  onClick={() => {
                    setReplaceIndex(idx);
                    replaceInputRef.current?.click();
                  }}
                  aria-label="Replace image"
                  title="Replace image"
                >
                  <RefreshCw size={13} />
                </button>
                <button
                  type="button"
                  className="adm-icon-btn adm-icon-btn--danger"
                  onClick={() => handleRemove(idx)}
                  aria-label="Remove image"
                  title="Remove image"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleUploadFiles(e.dataTransfer.files);
        }}
        style={{
          border: `1.5px dashed ${dragOver ? 'var(--adm-accent)' : 'var(--adm-border)'}`,
          background: dragOver ? 'var(--adm-accent-soft)' : '#fafcf8',
          borderRadius: 11,
          padding: '12px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              background: '#ecf3ea',
              color: '#2e6b43',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {uploading ? <UploadCloud size={17} /> : <ImagePlus size={17} />}
          </span>
          <div style={{ fontSize: 12 }}>
            <strong style={{ display: 'block' }}>
              {uploading ? 'Uploading image…' : `Drop ${multiple ? 'images' : 'an image'} or click Upload`}
            </strong>
            <span style={{ color: 'var(--adm-muted)' }}>JPG, PNG or WEBP · Max 4 MB</span>
          </div>
        </div>
        <button
          type="button"
          className="adm-btn adm-btn--ghost adm-btn--sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          <UploadCloud size={14} /> Upload {multiple ? 'Files' : 'Image'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <input
            type="url"
            className="adm-input"
            value={manualUrl}
            onChange={(e) => setManualUrl(e.target.value)}
            placeholder="Or paste verified HTTPS image URL..."
            style={{ paddingLeft: 32 }}
          />
          <Link2 size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--adm-muted)' }} />
        </div>
        <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={handleAddUrl}>
          Use URL
        </button>
      </div>

      {error && (
        <small style={{ color: '#b9382e', fontWeight: 600 }}>{error}</small>
      )}

      <input
        ref={fileInputRef}
        type="file"
        hidden
        multiple={multiple}
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          handleUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          handleReplaceFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}

