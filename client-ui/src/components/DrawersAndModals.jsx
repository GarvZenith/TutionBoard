import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Send, Check, PenTool, VolumeX, Volume2, RotateCcw,
  Maximize2, Minimize2, Monitor, AppWindow, Volume, UploadCloud,
  FileText, Image as ImageIcon, Film, Download, ImagePlus,
} from 'lucide-react';
import { DEFAULT_CLOUD_URL } from '../utils/canvasEngine';

export function TextEntryModal({ open, mode, onConfirm, onClose }) {
  const [value, setValue] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setValue('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.92 }}
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3>{mode === 'sticky' ? 'Add Sticky Note' : 'Add Text to Board'}</h3>
          <button type="button" className="icon-close" onClick={onClose}><X size={16} /></button>
        </div>
        <textarea
          ref={inputRef}
          rows={3}
          placeholder={mode === 'sticky' ? 'Write a note...' : 'Type text to place on board...'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onConfirm(value);
            }
          }}
        />
        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary-sm" onClick={() => onConfirm(value)}>
            <Check size={14} /> Place
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function SettingsModal({
  open,
  onClose,
  serverUrl,
  geminiApiKey,
  onSaveSettings,
}) {
  const [urlVal, setUrlVal] = useState(serverUrl);
  const [keyVal, setKeyVal] = useState(geminiApiKey);

  useEffect(() => {
    if (open) {
      setUrlVal(serverUrl);
      setKeyVal(geminiApiKey);
    }
  }, [open, serverUrl, geminiApiKey]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3>Classroom Settings</h3>
          <button type="button" className="icon-close" onClick={onClose}><X size={16} /></button>
        </div>

        <label className="field-block">
          <span>Classroom Server URL</span>
          <input
            type="url"
            value={urlVal}
            onChange={(e) => setUrlVal(e.target.value)}
            placeholder={DEFAULT_CLOUD_URL}
          />
        </label>

        <label className="field-block">
          <span>Gemini Vision Key (Optional Fallback)</span>
          <input
            type="password"
            value={keyVal}
            onChange={(e) => setKeyVal(e.target.value)}
            placeholder="AIza..."
          />
        </label>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setUrlVal(DEFAULT_CLOUD_URL)}
            title="Reset to Cloud Server"
          >
            <RotateCcw size={14} /> Cloud Default
          </button>
          <button
            type="button"
            className="btn-primary-sm"
            onClick={() => {
              onSaveSettings({ serverUrl: urlVal.trim() || DEFAULT_CLOUD_URL, geminiApiKey: keyVal.trim() });
              onClose();
            }}
          >
            <Check size={14} /> Save
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function ExpandedMediaModal({
  media,
  localStream,
  remoteStreams,
  relayFrames,
  localScreenStream,
  screenShareInfo,
  onClose,
}) {
  const videoRef = useRef(null);
  const boxRef = useRef(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    setFullscreen(false);
  }, [media]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !media) return;
    if (media.type === 'screen' && screenShareInfo?.isLocal && localScreenStream) {
      el.srcObject = localScreenStream;
      el.play?.().catch(() => {});
    } else if (media.type === 'participant') {
      const stream = media.participant.isLocal ? localStream : remoteStreams[media.participant.socketId];
      if (stream) {
        el.srcObject = stream;
        el.play?.().catch(() => {});
      }
    }
  }, [media, localStream, remoteStreams, localScreenStream, screenShareInfo]);

  const toggleFullscreen = async () => {
    const next = !fullscreen;
    setFullscreen(next);
    try {
      if (next && boxRef.current?.requestFullscreen) {
        await boxRef.current.requestFullscreen();
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {}
  };

  if (!media) return null;

  const isScreen = media.type === 'screen';
  const p = media.participant;
  const hasVideo = isScreen
    ? Boolean(screenShareInfo?.isLocal && localScreenStream)
    : Boolean(p && (p.isLocal ? localStream : remoteStreams[p.socketId]) && !p.camOff);
  const relayUrl = isScreen
    ? screenShareInfo?.frameUrl
    : p && relayFrames[p.socketId];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <motion.div
        ref={boxRef}
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        className={`modal-box expand-modal ${fullscreen ? 'is-fullscreen' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3>
            {isScreen
              ? `${screenShareInfo?.senderName || 'Screen Share'} — Live View`
              : p?.name || 'Participant'}
          </h3>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="tb-pill-btn"
              onClick={toggleFullscreen}
              title={fullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{fullscreen ? 'Exit Fullscreen' : 'Full Screen'}</span>
            </button>
            <button type="button" className="icon-close" onClick={onClose}><X size={16} /></button>
          </div>
        </div>
        <div className="expand-stage">
          {hasVideo ? (
            <video ref={videoRef} autoPlay playsInline muted className="expand-media" />
          ) : relayUrl ? (
            <img src={relayUrl} alt="Expanded Media" className="expand-media" />
          ) : (
            <div className="expand-empty">Camera or screen video is not active</div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export function ScreenPickerModal({ open, sources, onConfirm, onClose }) {
  const [tab, setTab] = useState('window'); // 'window' | 'screen'
  const [selectedId, setSelectedId] = useState(null);
  const [withAudio, setWithAudio] = useState(false);

  const list = (sources || []).filter((s) => s.kind === tab);

  useEffect(() => {
    if (open) {
      const firstWin = (sources || []).find((s) => s.kind === 'window');
      const firstScr = (sources || []).find((s) => s.kind === 'screen');
      if (firstWin) {
        setTab('window');
        setSelectedId(firstWin.id);
      } else if (firstScr) {
        setTab('screen');
        setSelectedId(firstScr.id);
      }
    }
  }, [open, sources]);

  useEffect(() => {
    const firstInTab = (sources || []).find((s) => s.kind === tab);
    if (firstInTab && !list.some((s) => s.id === selectedId)) {
      setSelectedId(firstInTab.id);
    }
  }, [tab]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box screen-picker-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Choose what to share</h3>
          <button type="button" className="icon-close" onClick={onClose}><X size={16} /></button>
        </div>

        <div className="picker-tabs">
          <button
            type="button"
            className={tab === 'window' ? 'active' : ''}
            onClick={() => setTab('window')}
          >
            <AppWindow size={14} /> Window
          </button>
          <button
            type="button"
            className={tab === 'screen' ? 'active' : ''}
            onClick={() => setTab('screen')}
          >
            <Monitor size={14} /> Entire Screen
          </button>
        </div>

        <div className="picker-grid">
          {list.map((src) => (
            <button
              key={src.id}
              type="button"
              className={`picker-item ${selectedId === src.id ? 'active' : ''}`}
              onClick={() => setSelectedId(src.id)}
            >
              {src.thumbnail ? (
                <img src={src.thumbnail} alt={src.name} className="picker-thumb" />
              ) : (
                <div className="picker-thumb empty" />
              )}
              <span className="picker-name">{src.name}</span>
            </button>
          ))}
        </div>

        <div className="picker-footer">
          <label className="audio-share-toggle">
            <input
              type="checkbox"
              checked={withAudio}
              onChange={(e) => setWithAudio(e.target.checked)}
            />
            <Volume size={14} />
            <span>Share system audio</span>
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button
              type="button"
              className="btn-primary-sm"
              disabled={!selectedId}
              onClick={() => onConfirm(selectedId, withAudio)}
            >
              Share
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SideDrawer({
  tab, // 'people' | 'chat' | 'files' | null
  onClose,
  onSwitchTab,
  participants,
  localRole,
  onToggleDrawPermission,
  onTeacherMute,
  messages,
  onSendChat,
  files,
  serverUrl,
  onUploadFiles,
  onOpenPdfFile,
  onImportImageUrlToCanvas,
}) {
  const [chatText, setChatText] = useState('');
  const listRef = useRef(null);
  const filePickRef = useRef(null);

  useEffect(() => {
    if (tab === 'chat' && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [tab, messages]);

  const formatSize = (bytes) => {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <AnimatePresence>
      {tab ? (
        <div className="drawer-backdrop" onClick={onClose}>
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            className="side-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <div className="drawer-tabs">
                <button
                  type="button"
                  className={tab === 'people' ? 'active' : ''}
                  onClick={() => onSwitchTab('people')}
                >
                  People ({participants.length})
                </button>
                <button
                  type="button"
                  className={tab === 'files' ? 'active' : ''}
                  onClick={() => onSwitchTab('files')}
                >
                  Files ({files?.length || 0})
                </button>
                <button
                  type="button"
                  className={tab === 'chat' ? 'active' : ''}
                  onClick={() => onSwitchTab('chat')}
                >
                  Chat
                </button>
              </div>
              <button type="button" className="icon-close" onClick={onClose}><X size={16} /></button>
            </div>

            {tab === 'people' ? (
              <div className="drawer-body people-list">
                {participants.map((p) => (
                  <div key={p.socketId} className="person-row">
                    <div>
                      <div className="person-name">
                        {p.name} {p.role === 'teacher' ? '(Host)' : ''}
                      </div>
                      <div className="person-meta">
                        {!p.micMuted ? 'Mic On' : 'Muted'} • {!p.camOff ? 'Cam On' : 'Cam Off'}
                        {p.handRaised ? ' • Hand Raised' : ''}
                      </div>
                    </div>
                    {localRole === 'teacher' && p.role !== 'teacher' ? (
                      <div className="person-actions">
                        <button
                          type="button"
                          className={`mini-chip-btn ${p.canDrawOnTeacherBoard ? 'on' : ''}`}
                          onClick={() => onToggleDrawPermission(p.socketId, !p.canDrawOnTeacherBoard)}
                          title="Allow drawing on Teacher Board"
                        >
                          <PenTool size={13} />
                        </button>
                        <button
                          type="button"
                          className="mini-chip-btn"
                          onClick={() => onTeacherMute(p.socketId)}
                          title="Mute Mic"
                        >
                          {!p.micMuted ? <Volume2 size={13} /> : <VolumeX size={13} />}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : tab === 'files' ? (
              <div className="drawer-body files-drawer">
                <div className="file-upload-box" onClick={() => filePickRef.current?.click()}>
                  <UploadCloud size={20} />
                  <div>
                    <strong>Upload / Share File or PDF</strong>
                    <div className="upload-sub">Tap to browse or drag &amp; drop anywhere (up to 12 MB)</div>
                  </div>
                  <input
                    ref={filePickRef}
                    type="file"
                    multiple
                    hidden
                    onChange={(e) => {
                      if (e.target.files?.length) onUploadFiles(Array.from(e.target.files));
                      e.target.value = '';
                    }}
                  />
                </div>

                <div className="shared-files-list">
                  {(!files || files.length === 0) ? (
                    <div className="empty-files-msg">No files shared yet. Drop a PDF, photo, document, or video anywhere!</div>
                  ) : null}
                  {(files || []).map((f) => {
                    const fullUrl = f.url?.startsWith('http') ? f.url : `${serverUrl}${f.url}`;
                    const isPdf = f.mime?.includes('pdf') || f.name?.toLowerCase().endsWith('.pdf');
                    const isImg = f.mime?.startsWith('image/');
                    const isMedia = f.mime?.startsWith('video/') || f.mime?.startsWith('audio/');
                    return (
                      <div key={f.id} className="shared-file-row">
                        <div className="file-icon-pill">
                          {isPdf ? <FileText size={16} /> : isImg ? <ImageIcon size={16} /> : isMedia ? <Film size={16} /> : <UploadCloud size={16} />}
                        </div>
                        <div className="file-meta-col">
                          <div className="file-title">{f.name}</div>
                          <div className="file-sub">{formatSize(f.size)} • {f.senderName}</div>
                        </div>
                        <div className="file-actions-col">
                          {isPdf ? (
                            <button
                              type="button"
                              className="mini-chip-btn on"
                              onClick={() => onOpenPdfFile({ ...f, fullUrl })}
                              title="Open Shared PDF Viewer"
                            >
                              Open
                            </button>
                          ) : null}
                          {isImg ? (
                            <button
                              type="button"
                              className="mini-chip-btn on"
                              onClick={() => onImportImageUrlToCanvas(fullUrl, f.name)}
                              title="Place Image on Whiteboard"
                            >
                              <ImagePlus size={13} />
                            </button>
                          ) : null}
                          <a href={fullUrl} download={f.name} target="_blank" rel="noreferrer" className="mini-chip-btn" title="Download">
                            <Download size={13} />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="drawer-chat-wrap">
                <div className="chat-messages" ref={listRef}>
                  {messages.map((m, idx) => (
                    <div key={idx} className="chat-msg">
                      <span className="chat-author">{m.senderName}:</span>
                      <span className="chat-body">{m.text}</span>
                    </div>
                  ))}
                </div>
                <form
                  className="chat-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatText.trim()) return;
                    onSendChat(chatText.trim());
                    setChatText('');
                  }}
                >
                  <input
                    type="text"
                    placeholder="Send a message..."
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                  />
                  <button type="submit" className="btn-send"><Send size={15} /></button>
                </form>
              </div>
            )}
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
