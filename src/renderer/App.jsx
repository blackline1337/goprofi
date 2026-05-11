/* eslint-disable react/prop-types */
import { useState, useEffect, useCallback, useRef } from 'react';

const POLL_INTERVAL = 5000;

// pywebview api may not be ready immediately on load
function getApi() {
  return window.pywebview?.api ?? null;
}

function formatBytes(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StatusDot({ connected, checking }) {
  return (
    <span
      style={{
        display: 'inline-block',
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: checking ? '#555' : connected ? '#22c55e' : '#ef4444',
        boxShadow: checking ? 'none' : connected ? '0 0 6px #22c55e88' : 'none',
        transition: 'background 0.3s, box-shadow 0.3s',
        flexShrink: 0,
      }}
    />
  );
}

function FileRow({ file, selected, onToggle }) {
  const icon = file.type === 'video' ? '▶' : '◼';
  return (
    <label
      style={{
        display: 'grid',
        gridTemplateColumns: '28px 1fr 80px 60px',
        alignItems: 'center',
        gap: 8,
        padding: '7px 12px',
        borderBottom: '1px solid #1a1a1a',
        cursor: 'pointer',
        background: selected ? 'rgba(59,130,246,0.08)' : 'transparent',
        transition: 'background 0.15s',
      }}
      onMouseEnter={(e) => { if (!selected) e.currentTarget.style.background = '#161616'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = selected ? 'rgba(59,130,246,0.08)' : 'transparent'; }}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={() => onToggle(file)}
        style={{ accentColor: '#3b82f6', width: 14, height: 14 }}
      />
      <span style={{ color: '#d0d0d0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {file.name}
      </span>
      <span style={{ color: '#666', textAlign: 'right' }}>{formatBytes(file.size)}</span>
      <span style={{ color: file.type === 'video' ? '#818cf8' : '#a78bfa', textAlign: 'right', fontSize: 10 }}>
        {icon} {file.type.toUpperCase()}
      </span>
    </label>
  );
}

function ProgressBar({ value, label }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {label && <div style={{ color: '#999', fontSize: 11 }}>{label}</div>}
      <div style={{ height: 4, background: '#1e1e1e', borderRadius: 2, overflow: 'hidden' }}>
        <div
          style={{
            height: '100%',
            width: `${Math.round(value * 100)}%`,
            background: 'linear-gradient(90deg, #3b82f6, #60a5fa)',
            borderRadius: 2,
            transition: 'width 0.2s ease',
          }}
        />
      </div>
    </div>
  );
}

export default function App() {
  const [apiReady, setApiReady] = useState(false);
  const [connected, setConnected] = useState(false);
  const [checking, setChecking] = useState(true);
  const [files, setFiles] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [destFolder, setDestFolder] = useState(null);
  const [done, setDone] = useState(null);

  // Wait for pywebview to be ready
  useEffect(() => {
    if (window.pywebview) {
      setApiReady(true);
      return;
    }
    const handler = () => setApiReady(true);
    window.addEventListener('pywebviewready', handler);
    return () => window.removeEventListener('pywebviewready', handler);
  }, []);

  // Register global progress callback for Python to call
  useEffect(() => {
    window.__goProProgress = (data) => setProgress(data);
    return () => { delete window.__goProProgress; };
  }, []);

  const ping = useCallback(async () => {
    const api = getApi();
    if (!api) return;
    setChecking(true);
    try {
      const res = await api.ping();
      setConnected(res.connected);
    } catch {
      setConnected(false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!apiReady) return;
    ping();
    const id = setInterval(ping, POLL_INTERVAL);
    return () => clearInterval(id);
  }, [apiReady, ping]);

  async function loadMedia() {
    const api = getApi();
    if (!api) return;
    setLoading(true);
    setError(null);
    setFiles([]);
    setSelected(new Set());
    setDone(null);
    try {
      const list = await api.list_media();
      setFiles(list);
    } catch (e) {
      setError('Failed to load media: ' + e.message);
    } finally {
      setLoading(false);
    }
  }

  function toggleFile(file) {
    setSelected((prev) => {
      const next = new Set(prev);
      const key = `${file.folder}/${file.name}`;
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === files.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(files.map((f) => `${f.folder}/${f.name}`)));
    }
  }

  async function chooseFolder() {
    const api = getApi();
    if (!api) return;
    const folder = await api.choose_folder();
    if (folder) setDestFolder(folder);
  }

  async function startDownload() {
    const api = getApi();
    if (!api) return;

    let folder = destFolder;
    if (!folder) {
      folder = await api.choose_folder();
      if (!folder) return;
      setDestFolder(folder);
    }

    const toDownload = files.filter((f) => selected.has(`${f.folder}/${f.name}`));
    if (!toDownload.length) return;

    setDownloading(true);
    setProgress({ file: '', fileProgress: 0, overall: 0 });
    setDone(null);
    setError(null);

    try {
      const result = await api.download_files(toDownload, folder);
      setDone(`Downloaded ${result.count} file${result.count !== 1 ? 's' : ''} to ${folder}`);
      setProgress(null);
    } catch (e) {
      setError('Download failed: ' + (e.message || String(e)));
      setProgress(null);
    } finally {
      setDownloading(false);
    }
  }

  const selectedCount = selected.size;
  const allSelected = files.length > 0 && selected.size === files.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#0d0d0d' }}>
      {/* Title bar */}
      <div
        style={{
          height: 44,
          background: '#111',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderBottom: '1px solid #1c1c1c',
          flexShrink: 0,
        }}
      >
        <span style={{ color: '#888', fontSize: 13, fontWeight: 500, letterSpacing: '0.02em' }}>GoProFi</span>
      </div>

      {/* Status bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 20px',
          background: '#111',
          borderBottom: '1px solid #1c1c1c',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <StatusDot connected={connected} checking={checking} />
          <span style={{ color: checking ? '#666' : connected ? '#22c55e' : '#ef4444', fontSize: 12 }}>
            {!apiReady ? 'Initializing…' : checking ? 'Checking…' : connected ? 'GoPro connected  ·  10.5.5.9' : 'Camera not reachable'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={ping} disabled={checking || !apiReady} style={btnStyle('secondary')}>
            Refresh
          </button>
          <button onClick={loadMedia} disabled={loading || !connected || !apiReady} style={btnStyle('primary')}>
            {loading ? 'Loading…' : 'Load Media'}
          </button>
        </div>
      </div>

      {/* File list header */}
      {files.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '28px 1fr 80px 60px',
            gap: 8,
            padding: '6px 12px',
            background: '#0f0f0f',
            borderBottom: '1px solid #1a1a1a',
            flexShrink: 0,
          }}
        >
          <input
            type="checkbox"
            checked={allSelected}
            onChange={toggleAll}
            style={{ accentColor: '#3b82f6', width: 14, height: 14 }}
          />
          <span style={{ color: '#555', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Name</span>
          <span style={{ color: '#555', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: 'right' }}>Size</span>
          <span style={{ color: '#555', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: 'right' }}>Type</span>
        </div>
      )}

      {/* File list */}
      <div style={{ flex: 1, overflowY: 'auto', background: '#0d0d0d' }}>
        {!connected && !loading && files.length === 0 && apiReady && (
          <EmptyState icon="📡" title="No camera detected" body="Connect your Mac to the GoPro WiFi hotspot, then click Refresh." />
        )}
        {connected && !loading && files.length === 0 && !error && apiReady && (
          <EmptyState icon="📂" title="No media loaded" body={'Click "Load Media" to browse files on the camera.'} />
        )}
        {loading && (
          <EmptyState icon="⏳" title="Loading files…" body="Reading media list from camera." />
        )}
        {!apiReady && (
          <EmptyState icon="⚡" title="Starting up…" body="Initializing application." />
        )}
        {error && (
          <div style={{ padding: 24, color: '#ef4444', textAlign: 'center', fontSize: 13 }}>{error}</div>
        )}
        {files.map((file) => (
          <FileRow
            key={`${file.folder}/${file.name}`}
            file={file}
            selected={selected.has(`${file.folder}/${file.name}`)}
            onToggle={toggleFile}
          />
        ))}
      </div>

      {/* Bottom bar */}
      <div
        style={{
          padding: '12px 20px',
          background: '#111',
          borderTop: '1px solid #1c1c1c',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          flexShrink: 0,
        }}
      >
        {progress && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <ProgressBar value={progress.fileProgress} label={`File: ${progress.file}`} />
            <ProgressBar value={progress.overall} label={`Overall: ${Math.round(progress.overall * 100)}%`} />
          </div>
        )}
        {done && (
          <div style={{ color: '#22c55e', fontSize: 12 }}>{done}</div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ color: '#555', fontSize: 12 }}>
              {files.length > 0 ? `${files.length} file${files.length !== 1 ? 's' : ''}` : 'No files'}
              {selectedCount > 0 ? `  ·  ${selectedCount} selected` : ''}
            </span>
            {destFolder && (
              <span style={{ color: '#444', fontSize: 11, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                → {destFolder}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={chooseFolder} disabled={!apiReady} style={btnStyle('secondary')}>
              {destFolder ? 'Change folder' : 'Choose folder'}
            </button>
            <button
              onClick={startDownload}
              disabled={downloading || selectedCount === 0 || !apiReady}
              style={btnStyle('primary', selectedCount === 0 || downloading || !apiReady)}
            >
              {downloading
                ? 'Downloading…'
                : `Download ${selectedCount > 0 ? selectedCount : ''} file${selectedCount !== 1 ? 's' : ''}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ icon, title, body }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 10, padding: 40 }}>
      <span style={{ fontSize: 36 }}>{icon}</span>
      <span style={{ color: '#ccc', fontSize: 15, fontWeight: 500 }}>{title}</span>
      <span style={{ color: '#555', fontSize: 13, textAlign: 'center', maxWidth: 340 }}>{body}</span>
    </div>
  );
}

function btnStyle(variant, disabled = false) {
  const base = {
    padding: '6px 14px',
    borderRadius: 6,
    border: 'none',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: 12,
    fontWeight: 500,
    transition: 'background 0.15s, opacity 0.15s',
    opacity: disabled ? 0.4 : 1,
  };
  if (variant === 'primary') {
    return { ...base, background: '#3b82f6', color: '#fff' };
  }
  return { ...base, background: '#1e1e1e', color: '#bbb', border: '1px solid #2a2a2a' };
}
