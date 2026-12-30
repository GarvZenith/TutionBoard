import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { io as socketIoClient } from 'socket.io-client';
import { LobbyView } from './components/LobbyView';
import { TopHeaderBar } from './components/TopHeaderBar';
import { TopPaintDock, LeftPaintDock } from './components/PaintDocks';
import { BoardOverlay } from './components/BoardOverlay';
import { VideoSidebar } from './components/VideoSidebar';
import { BottomDock } from './components/BottomDock';
import { PdfViewerModal } from './components/PdfViewerModal';
import {
  TextEntryModal,
  SettingsModal,
  ExpandedMediaModal,
  ScreenPickerModal,
  SideDrawer,
} from './components/DrawersAndModals';
import {
  DEFAULT_CLOUD_URL,
  BOARD_TEMPLATES,
  SHAPE_KINDS,
  detectDefaultServerUrl,
  renderCanvasBoard,
  preloadStrokeImages,
  detectSimpleShape,
  isHorizontalBarStroke,
  groupStrokesByRow,
  splitRowIntoTokensWithSymbols,
  renderStrokesCropDataUrl,
  measureHandwrittenNormalizedWidth,
  recognizeStrokesNativeOrCloud,
  getItemsUnionBounds,
  selectStrokesInRect,
  selectStrokesInLasso,
  transformSelectedItems,
  rotateItemsAroundBox,
  flipItemsInBox,
} from './utils/canvasEngine';

function getOrCreateClientId() {
  let id = localStorage.getItem('tb_client_id');
  if (!id) {
    id = `c_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('tb_client_id', id);
  }
  return id;
}

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export default function App() {
  const clientIdRef = useRef(getOrCreateClientId());

  const [theme, setTheme] = useState(() => localStorage.getItem('tb_theme') || 'dark');
  const [serverUrl, setServerUrl] = useState(() => {
    const detected = detectDefaultServerUrl();
    const saved = (localStorage.getItem('tb_server_url') || '').trim();
    if (saved && (saved.includes('192.168.') || saved.includes('localhost'))) {
      localStorage.removeItem('tb_server_url');
      return detected;
    }
    return saved || detected;
  });
  const [geminiApiKey, setGeminiApiKey] = useState(() => localStorage.getItem('tb_gemini_key') || '');

  const [serverOnline, setServerOnline] = useState(false);
  const [lobbyError, setLobbyError] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [inClassroom, setInClassroom] = useState(false);

  // Room & Participant state
  const [roomCode, setRoomCode] = useState('');
  const [classTitle, setClassTitle] = useState('');
  const [role, setRole] = useState('teacher');
  const [userName, setUserName] = useState('');
  const [participants, setParticipants] = useState([]);
  const [allowStudentDraw, setAllowStudentDraw] = useState(false);
  const [spotlightBoardId, setSpotlightBoardId] = useState(null);

  // Navigation & Board view
  const [activeScreen, setActiveScreen] = useState('teacher'); // 'teacher' | 'student'
  const [selectedStudentBoardId, setSelectedStudentBoardId] = useState(null);
  const [splitView, setSplitView] = useState(() => window.innerWidth >= 1060);
  const [zoom, setZoom] = useState(1);

  // Paint tools
  const [tool, setTool] = useState('pen');
  const [brushType, setBrushType] = useState('brush');
  const [color, setColor] = useState('#f8fafc');
  const [lineWidth, setLineWidth] = useState(4);
  const [opacity, setOpacity] = useState(1);
  const [autoWrite, setAutoWrite] = useState(true);
  const [autoShape, setAutoShape] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState('dots');
  const [transparentSelection, setTransparentSelection] = useState(true);
  const [selectionState, setSelectionState] = useState(null); // { boardId, ids: string[], box }
  const [marqueeRect, setMarqueeRect] = useState(null);
  const [lassoPoints, setLassoPoints] = useState(null);
  const [textDragRect, setTextDragRect] = useState(null);
  const [inlineTextBox, setInlineTextBox] = useState(null);

  // Media & Comms
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [facingMode, setFacingMode] = useState('user');
  const [screenSharing, setScreenSharing] = useState(false);
  const [screenShareInfo, setScreenShareInfo] = useState({ active: false, isLocal: false, senderName: '', frameUrl: '' });
  const [sttActive, setSttActive] = useState(false);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [captionTarget, setCaptionTarget] = useState(() => localStorage.getItem('tb_caption_target') || 'en');
  const [activeCaption, setActiveCaption] = useState(null);
  const [handRaised, setHandRaised] = useState(false);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [relayFrames, setRelayFrames] = useState({});
  const [localStreamState, setLocalStreamState] = useState(null);
  const [localScreenStreamState, setLocalScreenStreamState] = useState(null);

  // Modals / Drawers / Toasts / Reactions
  const [drawerTab, setDrawerTab] = useState(null);
  const [messages, setMessages] = useState([]);
  const [unreadChat, setUnreadChat] = useState(0);
  const [sharedFiles, setSharedFiles] = useState([]);
  const [activePdf, setActivePdf] = useState(null);
  const [screenPicker, setScreenPicker] = useState({ open: false, sources: [] });
  const [dragOverClass, setDragOverClass] = useState(false);
  const [textModal, setTextModal] = useState({ open: false, mode: 'text', anchor: [0.5, 0.5], boardId: null });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [expandedMedia, setExpandedMedia] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [hearts, setHearts] = useState([]);

  const openFileInputRef = useRef(null);
  const importImgInputRef = useRef(null);

  // High-frequency refs
  const socketRef = useRef(null);
  const boardsRef = useRef({});
  const liveStrokeRef = useRef({});
  const undoOwnerRef = useRef({});
  const writeCursorsRef = useRef({});
  const pendingMagicRef = useRef({ boardId: null, strokes: [], timer: null });
  const twoFingerRef = useRef({ active: false, startX: 0, startY: 0, swiped: false });
  const wheelSwipeRef = useRef({ sumX: 0, lastAt: 0, cooldownUntil: 0 });
  const transformDragRef = useRef(null);
  const activeCanvasStrokeRef = useRef(null);

  const teacherCanvasRef = useRef(null);
  const studentCanvasRef = useRef(null);

  const localStreamRef = useRef(null);
  const localScreenStreamRef = useRef(null);
  const localRelayVideoRef = useRef(null);
  const peersRef = useRef({});
  const pendingIceRef = useRef({});
  const relayTimerRef = useRef(null);
  const screenRelayTimerRef = useRef(null);
  const recognitionRef = useRef(null);
  const captionTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  // Synced state refs for imperative handlers
  const stateRef = useRef({});
  stateRef.current = {
    role,
    userName,
    roomCode,
    inClassroom,
    activeScreen,
    selectedStudentBoardId,
    splitView,
    allowStudentDraw,
    spotlightBoardId,
    theme,
    zoom,
    tool,
    brushType,
    color,
    lineWidth,
    opacity,
    autoWrite,
    autoShape,
    micOn,
    camOn,
    facingMode,
    screenSharing,
    sttActive,
    captionTarget,
    captionsEnabled,
    serverUrl,
    geminiApiKey,
    drawerTab,
    transparentSelection,
    selectionState,
  };

  // Selection operations
  const getCanvasDims = (boardId) => {
    const c = boardId === 'teacher' ? teacherCanvasRef.current : studentCanvasRef.current;
    const rect = c?.getBoundingClientRect();
    return {
      w: Math.max(320, rect?.width || 900),
      h: Math.max(220, rect?.height || 520),
    };
  };

  const syncSelectionBox = useCallback((boardId, ids) => {
    if (!ids || !ids.length) {
      setSelectionState(null);
      return;
    }
    const b = ensureBoard(boardId);
    const items = b.strokes.filter((s) => ids.includes(s.id));
    const dims = getCanvasDims(boardId);
    const box = getItemsUnionBounds(items, dims.w, dims.h, stateRef.current.zoom);
    if (!box) {
      setSelectionState(null);
      return;
    }
    setSelectionState({ boardId, ids: items.map((s) => s.id), box });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectionState(null);
    setMarqueeRect(null);
    setLassoPoints(null);
  }, []);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 2600);
  }, []);

  const commitBatchReplace = useCallback((boardId, removeIds, replacements) => {
    const b = ensureBoard(boardId);
    const removeSet = new Set(removeIds || []);
    b.strokes = b.strokes.filter((s) => !removeSet.has(s.id));
    if (Array.isArray(replacements)) {
      b.strokes.push(...replacements);
    }
    renderBoardNow(boardId);
    socketRef.current?.emit('board:replace-strokes', {
      boardId,
      removeIds,
      replacements: Array.isArray(replacements) ? replacements : [],
    });
  }, []);

  const handleSelectAll = useCallback(() => {
    const boardId = stateRef.current.selectionState?.boardId || getActiveBoardId();
    const b = ensureBoard(boardId);
    const ids = b.strokes
      .filter((s) => s.kind !== 'fill_bg' && s.tool !== 'eraser')
      .map((s) => s.id);
    if (!ids.length) {
      showToast('Nothing on board to select');
      return;
    }
    syncSelectionBox(boardId, ids);
    setTool('select_rect');
  }, [syncSelectionBox, showToast]);

  const handleInvertSelection = useCallback(() => {
    const boardId = stateRef.current.selectionState?.boardId || getActiveBoardId();
    const b = ensureBoard(boardId);
    const curSet = new Set(stateRef.current.selectionState?.ids || []);
    const inv = b.strokes
      .filter((s) => s.kind !== 'fill_bg' && s.tool !== 'eraser' && !curSet.has(s.id))
      .map((s) => s.id);
    if (!inv.length) {
      clearSelection();
      return;
    }
    syncSelectionBox(boardId, inv);
  }, [clearSelection, syncSelectionBox]);

  const handleDeleteSelection = useCallback(() => {
    const curSel = stateRef.current.selectionState;
    if (!curSel?.ids?.length) return;
    const { boardId, ids } = curSel;
    if (!canDrawOn(boardId)) {
      showToast('Board is locked');
      return;
    }
    commitBatchReplace(boardId, ids, []);
    clearSelection();
    showToast('Deleted selected objects');
  }, [commitBatchReplace, clearSelection, showToast]);

  const handleRotateSelection = useCallback(() => {
    const curSel = stateRef.current.selectionState;
    if (!curSel?.ids?.length) return;
    const { boardId, ids, box } = curSel;
    if (!canDrawOn(boardId)) return;
    const b = ensureBoard(boardId);
    const selectedItems = b.strokes.filter((s) => ids.includes(s.id));
    const updated = rotateItemsAroundBox(selectedItems, box, 90);
    commitBatchReplace(boardId, ids, updated);
    syncSelectionBox(boardId, ids);
  }, [commitBatchReplace, syncSelectionBox]);

  const handleFlipSelection = useCallback((axis) => {
    const curSel = stateRef.current.selectionState;
    if (!curSel?.ids?.length) return;
    const { boardId, ids, box } = curSel;
    if (!canDrawOn(boardId)) return;
    const b = ensureBoard(boardId);
    const selectedItems = b.strokes.filter((s) => ids.includes(s.id));
    const updated = flipItemsInBox(selectedItems, box, axis);
    commitBatchReplace(boardId, ids, updated);
    syncSelectionBox(boardId, ids);
  }, [commitBatchReplace, syncSelectionBox]);

  const handleCropToSelection = useCallback(() => {
    if (!stateRef.current.selectionState?.box) return;
    setZoom((z) => (z > 1.25 ? 1 : 1.35));
    showToast('Toggled selection focus zoom');
  }, [showToast]);

  const startBoxMoveDrag = useCallback((e, canvasEl) => {
    const curSel = stateRef.current.selectionState;
    if (!curSel || !canvasEl) return;
    const { boardId, ids, box } = curSel;
    if (!canDrawOn(boardId)) return;
    const b = ensureBoard(boardId);
    const origItems = b.strokes.filter((s) => ids.includes(s.id));
    const rect = canvasEl.getBoundingClientRect();
    transformDragRef.current = {
      mode: 'move',
      boardId,
      ids,
      origBox: { ...box },
      origItems,
      startX: e.clientX,
      startY: e.clientY,
      rectW: Math.max(1, rect.width),
      rectH: Math.max(1, rect.height),
      latestItems: origItems,
      latestBox: { ...box },
    };
  }, []);

  const startBoxHandleDrag = useCallback((e, handle, canvasEl) => {
    const curSel = stateRef.current.selectionState;
    if (!curSel || !canvasEl) return;
    const { boardId, ids, box } = curSel;
    if (!canDrawOn(boardId)) return;
    const b = ensureBoard(boardId);
    const origItems = b.strokes.filter((s) => ids.includes(s.id));
    const rect = canvasEl.getBoundingClientRect();
    transformDragRef.current = {
      mode: 'resize',
      handle,
      boardId,
      ids,
      origBox: { ...box },
      origItems,
      startX: e.clientX,
      startY: e.clientY,
      rectW: Math.max(1, rect.width),
      rectH: Math.max(1, rect.height),
      latestItems: origItems,
      latestBox: { ...box },
    };
  }, []);

  useEffect(() => {
    const onWinMove = (e) => {
      const td = transformDragRef.current;
      if (!td) return;
      const dx = (e.clientX - td.startX) / td.rectW;
      const dy = (e.clientY - td.startY) / td.rectH;
      let nextBox = { ...td.origBox };

      if (td.mode === 'move') {
        const clampedDx = Math.max(-td.origBox.minX, Math.min(1 - td.origBox.maxX, dx));
        const clampedDy = Math.max(-td.origBox.minY, Math.min(1 - td.origBox.maxY, dy));
        nextBox = {
          minX: td.origBox.minX + clampedDx,
          maxX: td.origBox.maxX + clampedDx,
          minY: td.origBox.minY + clampedDy,
          maxY: td.origBox.maxY + clampedDy,
          bw: td.origBox.bw,
          bh: td.origBox.bh,
        };
      } else {
        const h = td.handle;
        if (h.includes('w')) nextBox.minX = Math.min(td.origBox.maxX - 0.02, Math.max(0, td.origBox.minX + dx));
        if (h.includes('e')) nextBox.maxX = Math.max(td.origBox.minX + 0.02, Math.min(1, td.origBox.maxX + dx));
        if (h.includes('n')) nextBox.minY = Math.min(td.origBox.maxY - 0.02, Math.max(0, td.origBox.minY + dy));
        if (h.includes('s')) nextBox.maxY = Math.max(td.origBox.minY + 0.02, Math.min(1, td.origBox.maxY + dy));
        nextBox.bw = nextBox.maxX - nextBox.minX;
        nextBox.bh = nextBox.maxY - nextBox.minY;
      }

      const transformed = transformSelectedItems(td.origItems, td.origBox, nextBox);
      td.latestItems = transformed;
      td.latestBox = nextBox;

      const b = ensureBoard(td.boardId);
      const idSet = new Set(td.ids);
      b.strokes = [...b.strokes.filter((s) => !idSet.has(s.id)), ...transformed];
      renderBoardNow(td.boardId);
      setSelectionState({ boardId: td.boardId, ids: td.ids, box: nextBox });
    };

    const onWinUp = () => {
      const td = transformDragRef.current;
      if (!td) return;
      transformDragRef.current = null;
      if (td.latestItems) {
        commitBatchReplace(td.boardId, td.ids, td.latestItems);
      }
    };

    const onKeyDown = (e) => {
      if (!stateRef.current.inClassroom) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        handleSelectAll();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (stateRef.current.selectionState?.ids?.length) {
          e.preventDefault();
          handleDeleteSelection();
        }
      } else if (e.key === 'Escape') {
        clearSelection();
      }
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [commitBatchReplace, handleSelectAll, handleDeleteSelection, clearSelection]);

  // Two-finger slide gestures (Touch screens & Windows EXE Trackpad horizontal slide)
  const triggerBoardSlide = useCallback((direction) => {
    const next = direction === 'to_student' ? 'student' : 'teacher';
    setSplitView(false);
    setActiveScreen(next);
    showToast(next === 'teacher' ? 'Teacher Board' : 'Student Board');
  }, [showToast]);

  const handleStageWheel = useCallback((e) => {
    if (e.ctrlKey) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.35 || Math.abs(e.deltaX) < 8) return;
    const now = Date.now();
    const ws = wheelSwipeRef.current;
    if (now < ws.cooldownUntil) return;
    if (now - ws.lastAt > 240) ws.sumX = 0;
    ws.sumX += e.deltaX;
    ws.lastAt = now;

    if (ws.sumX > 85) {
      ws.sumX = 0;
      ws.cooldownUntil = now + 600;
      triggerBoardSlide('to_student');
    } else if (ws.sumX < -85) {
      ws.sumX = 0;
      ws.cooldownUntil = now + 600;
      triggerBoardSlide('to_teacher');
    }
  }, [triggerBoardSlide]);

  const handleStageTouchStart = useCallback((e) => {
    if (e.touches && e.touches.length === 2) {
      const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      twoFingerRef.current = { active: true, startX: mx, startY: my, swiped: false };
      if (activeCanvasStrokeRef.current) {
        const bId = activeCanvasStrokeRef.current.boardId;
        activeCanvasStrokeRef.current = null;
        delete liveStrokeRef.current[bId];
        renderBoardNow(bId);
      }
    }
  }, []);

  const handleStageTouchMove = useCallback((e) => {
    const tf = twoFingerRef.current;
    if (!tf.active || tf.swiped || !e.touches || e.touches.length !== 2) return;
    const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
    const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    const dx = mx - tf.startX;
    const dy = my - tf.startY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      tf.swiped = true;
      triggerBoardSlide(dx < 0 ? 'to_student' : 'to_teacher');
    }
  }, [triggerBoardSlide]);

  const handleStageTouchEnd = useCallback((e) => {
    if (!e.touches || e.touches.length < 2) {
      twoFingerRef.current.active = false;
    }
  }, []);

  const commitInlineTextBox = useCallback(() => {
    if (!inlineTextBox) return;
    const txt = (inlineTextBox.text || '').trim();
    const { boardId, x, y, w } = inlineTextBox;
    setInlineTextBox(null);
    if (!txt) return;
    const stroke = {
      id: `${clientIdRef.current}-text-${Date.now()}`,
      kind: 'text',
      tool: 'text',
      color: stateRef.current.color,
      opacity: stateRef.current.opacity,
      width: stateRef.current.lineWidth,
      points: [[Number(x.toFixed(4)), Number(y.toFixed(4))]],
      maxWidth: Number(Math.max(0.14, w).toFixed(4)),
      text: txt,
      fontSize: 28,
      authorClientId: clientIdRef.current,
      createdAt: Date.now(),
    };
    ensureBoard(boardId).strokes.push(stroke);
    renderBoardNow(boardId);
    socketRef.current?.emit('board:stroke-commit', { boardId, stroke });
  }, [inlineTextBox]);

  const commitInlineTextRef = useRef(commitInlineTextBox);
  commitInlineTextRef.current = commitInlineTextBox;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('tb_theme', theme);
  }, [theme]);

  const getStudentBoardId = useCallback(() => {
    const s = stateRef.current;
    if (s.role === 'teacher') {
      return s.selectedStudentBoardId || `student:${clientIdRef.current}`;
    }
    if (s.spotlightBoardId && s.spotlightBoardId !== 'teacher') {
      return s.spotlightBoardId;
    }
    return `student:${clientIdRef.current}`;
  }, []);

  const getActiveBoardId = useCallback(() => {
    const s = stateRef.current;
    if (s.activeScreen === 'teacher') return 'teacher';
    return getStudentBoardId();
  }, [getStudentBoardId]);

  const ensureBoard = useCallback((boardId) => {
    if (!boardsRef.current[boardId]) {
      boardsRef.current[boardId] = { strokes: [], template: 'dots' };
    }
    return boardsRef.current[boardId];
  }, []);

  const renderBoardNow = useCallback((boardId) => {
    const s = stateRef.current;
    const tBoard = ensureBoard('teacher');
    if (teacherCanvasRef.current && (boardId === 'teacher' || !boardId)) {
      preloadStrokeImages(tBoard.strokes, teacherCanvasRef.current, () => renderBoardNow('teacher'));
      renderCanvasBoard(
        teacherCanvasRef.current,
        tBoard.strokes,
        liveStrokeRef.current['teacher'] || null,
        tBoard.template,
        s.theme,
        s.zoom
      );
    }
    const sId = getStudentBoardId();
    const sBoard = ensureBoard(sId);
    if (studentCanvasRef.current && (boardId === sId || !boardId)) {
      preloadStrokeImages(sBoard.strokes, studentCanvasRef.current, () => renderBoardNow(sId));
      renderCanvasBoard(
        studentCanvasRef.current,
        sBoard.strokes,
        liveStrokeRef.current[sId] || null,
        sBoard.template,
        s.theme,
        s.zoom
      );
    }
  }, [ensureBoard, getStudentBoardId]);

  const renderBoth = useCallback(() => {
    renderBoardNow('teacher');
    renderBoardNow(getStudentBoardId());
  }, [renderBoardNow, getStudentBoardId]);

  useEffect(() => {
    renderBoth();
  }, [theme, zoom, activeScreen, splitView, selectedStudentBoardId, spotlightBoardId, inClassroom, renderBoth]);

  useEffect(() => {
    const onResize = () => renderBoth();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [renderBoth]);

  // Spawn floating reaction emoji
  const spawnHeart = useCallback((senderName, emoji = '❤️') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const offsetX = Math.round((Math.random() - 0.5) * 90);
    setHearts((prev) => [...prev, { id, senderName: senderName || 'Class', emoji, offsetX }]);
    setTimeout(() => {
      setHearts((prev) => prev.filter((h) => h.id !== id));
    }, 2000);
  }, []);

  // Caption display with server-provided translations or API fallback
  const displayCaption = useCallback(async (cap) => {
    const target = stateRef.current.captionTarget || 'en';
    const rawText = cap[target] || cap.original || cap.text || '';
    let text = rawText;
    if (!cap[target] && target !== 'original' && target !== cap.lang && stateRef.current.serverUrl) {
      try {
        const resp = await fetch(`${stateRef.current.serverUrl}/api/translate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, target }),
        });
        const data = await resp.json();
        if (data.ok && data.translatedText) text = data.translatedText;
      } catch {}
    }
    setActiveCaption({ senderName: cap.speakerName || cap.senderName || 'Speaker', text });
    clearTimeout(captionTimerRef.current);
    captionTimerRef.current = setTimeout(() => setActiveCaption(null), 5000);
  }, []);

  // Keep local offscreen relay video synced with localStreamState
  useEffect(() => {
    const el = localRelayVideoRef.current;
    if (!el) return;
    if (localStreamState) {
      el.srcObject = localStreamState;
      el.play?.().catch(() => {});
    } else if (el.srcObject) {
      el.srcObject = null;
    }
  }, [localStreamState]);

  // WebRTC & Relay helpers
  const stopRelaySender = useCallback(() => {
    clearInterval(relayTimerRef.current);
    relayTimerRef.current = null;
  }, []);

  const startRelaySender = useCallback(() => {
    if (relayTimerRef.current) return;
    const capCanvas = document.createElement('canvas');
    capCanvas.width = 240;
    capCanvas.height = 180;
    const cctx = capCanvas.getContext('2d');

    relayTimerRef.current = setInterval(() => {
      const s = stateRef.current;
      const sock = socketRef.current;
      const stream = localStreamRef.current;
      if (!s.inClassroom || !sock || !s.camOn || !stream) return;
      const vid = localRelayVideoRef.current;
      if (!vid || vid.readyState < 2 || !vid.videoWidth) return;
      try {
        cctx.drawImage(vid, 0, 0, 240, 180);
        sock.emit('media:video-frame', { frame: capCanvas.toDataURL('image/jpeg', 0.55) });
      } catch {}
    }, 280);
  }, []);

  const syncLocalTracksAndRenegotiate = useCallback(async () => {
    const stream = localStreamRef.current;
    const sock = socketRef.current;
    if (!stream || !sock) return;

    for (const [remoteSid, pc] of Object.entries(peersRef.current)) {
      try {
        const senders = pc.getSenders();
        for (const track of stream.getTracks()) {
          const existing = senders.find((s) => s.track && s.track.kind === track.kind)
            || senders.find((s) => !s.track && pc.getTransceivers().some((t) => t.sender === s && t.receiver.track?.kind === track.kind));
          if (existing) {
            await existing.replaceTrack(track);
            const tr = pc.getTransceivers().find((t) => t.sender === existing);
            if (tr && tr.direction === 'recvonly') tr.direction = 'sendrecv';
          } else {
            pc.addTrack(track, stream);
          }
        }
        if (pc.signalingState === 'stable') {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sock.emit('webrtc:offer', { targetSocketId: remoteSid, sdp: pc.localDescription });
        }
      } catch {}
    }
  }, []);

  const closePeer = useCallback((sid) => {
    const pc = peersRef.current[sid];
    if (pc) {
      try { pc.close(); } catch {}
      delete peersRef.current[sid];
    }
    delete pendingIceRef.current[sid];
    setRemoteStreams((prev) => {
      if (!prev[sid]) return prev;
      const next = { ...prev };
      delete next[sid];
      return next;
    });
  }, []);

  const closeAllPeers = useCallback(() => {
    Object.keys(peersRef.current).forEach(closePeer);
  }, [closePeer]);

  const getOrCreatePeer = useCallback((remoteSid) => {
    if (peersRef.current[remoteSid]) return peersRef.current[remoteSid];
    const pc = new RTCPeerConnection(RTC_CONFIG);
    peersRef.current[remoteSid] = pc;

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((tr) => pc.addTrack(tr, localStreamRef.current));
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
      pc.addTransceiver('video', { direction: 'recvonly' });
    }

    pc.onicecandidate = (evt) => {
      if (evt.candidate && socketRef.current) {
        socketRef.current.emit('webrtc:ice', { targetSocketId: remoteSid, candidate: evt.candidate });
      }
    };

    pc.ontrack = (evt) => {
      let [stream] = evt.streams;
      if (!stream && evt.track) {
        stream = new MediaStream([evt.track]);
      }
      if (stream) {
        setRemoteStreams((prev) => ({ ...prev, [remoteSid]: new MediaStream(stream.getTracks()) }));
      }
    };

    pc.onconnectionstatechange = () => {
      if (['failed', 'disconnected'].includes(pc.connectionState)) {
        socketRef.current?.emit('media:request-relay', { targetSocketId: remoteSid });
        if (stateRef.current.camOn) startRelaySender();
      }
    };

    return pc;
  }, [startRelaySender]);

  const initiatePeer = useCallback(async (remoteSid) => {
    const mySid = socketRef.current?.id;
    if (!mySid || !remoteSid || mySid === remoteSid || mySid > remoteSid) return;
    const pc = getOrCreatePeer(remoteSid);
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current?.emit('webrtc:offer', { targetSocketId: remoteSid, sdp: pc.localDescription });
    } catch {}
  }, [getOrCreatePeer]);

  const initLocalMedia = useCallback(async (withMic, withCam, mode = 'user') => {
    if (!navigator.mediaDevices?.getUserMedia || (!withMic && !withCam)) {
      setMicOn(false);
      setCamOn(false);
      return { micOn: false, camOn: false };
    }
    const attempts = [];
    if (withMic && withCam) {
      attempts.push({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: mode },
      });
      attempts.push({ audio: true, video: { facingMode: mode } });
      attempts.push({ audio: true, video: true });
      attempts.push({ audio: true, video: false });
      attempts.push({ audio: false, video: true });
    } else if (withMic) {
      attempts.push({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      attempts.push({ audio: true, video: false });
    } else if (withCam) {
      attempts.push({ audio: false, video: { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: mode } });
      attempts.push({ audio: false, video: true });
    }

    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        localStreamRef.current = stream;
        setLocalStreamState(stream);
        const hasAudio = stream.getAudioTracks().length > 0 && withMic;
        const hasVideo = stream.getVideoTracks().length > 0 && withCam;
        stream.getAudioTracks().forEach((t) => { t.enabled = hasAudio; });
        stream.getVideoTracks().forEach((t) => { t.enabled = hasVideo; });
        setMicOn(hasAudio);
        setCamOn(hasVideo);
        if (hasVideo) startRelaySender();
        await syncLocalTracksAndRenegotiate();
        return { micOn: hasAudio, camOn: hasVideo };
      } catch {}
    }

    setMicOn(false);
    setCamOn(false);
    return { micOn: false, camOn: false };
  }, [startRelaySender, syncLocalTracksAndRenegotiate]);

  // Socket.IO connection manager
  useEffect(() => {
    let active = true;
    const url = serverUrl || DEFAULT_CLOUD_URL;

    fetch(`${url}/api/info`)
      .then((r) => r.json())
      .then(() => { if (active) setServerOnline(true); })
      .catch(() => { if (active) setServerOnline(false); });

    const ioFactory = typeof window.io === 'function' ? window.io : socketIoClient;
    const sock = ioFactory(url, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1200,
    });
    socketRef.current = sock;

    sock.on('connect', () => {
      setServerOnline(true);
      const s = stateRef.current;
      if (s.inClassroom && s.roomCode) {
        sock.emit(
          'room:join',
          {
            roomCode: s.roomCode,
            name: s.userName || 'User',
            clientId: clientIdRef.current,
            role: s.role,
            micMuted: !s.micOn,
            camOff: !s.camOn,
          },
          (res) => {
            if (res?.ok) {
              setParticipants(res.participants || []);
              if (res.boards) {
                Object.entries(res.boards).forEach(([id, d]) => {
                  const loc = ensureBoard(id);
                  loc.strokes = Array.isArray(d?.strokes) ? d.strokes : [];
                  if (d?.template) loc.template = d.template;
                });
                renderBoth();
              }
            }
          }
        );
      }
    });

    sock.on('disconnect', () => {
      setServerOnline(false);
    });

    sock.on('room:participants-updated', (payload) => {
      const list = Array.isArray(payload) ? payload : (payload?.participants || []);
      setParticipants(list);
      const s = stateRef.current;
      const activeSharer = list.find((p) => p.screenSharing && p.socketId !== sock.id);
      if (!activeSharer) {
        setScreenShareInfo((prev) =>
          prev.isLocal ? prev : { active: false, isLocal: false, senderName: '', frameUrl: '' }
        );
      }
      const me = list.find((p) => p.socketId === sock.id);
      if (me && s.role !== 'teacher') {
        setAllowStudentDraw(Boolean(me.canDrawOnTeacherBoard));
      }
      if (s.role === 'teacher' && list.length) {
        const studentList = list.filter((p) => p.role !== 'teacher');
        if (studentList.length > 0 && !s.selectedStudentBoardId) {
          setSelectedStudentBoardId(`student:${studentList[0].clientId}`);
        }
      }
    });

    sock.on('room:participant-joined', ({ participant, board, participants: list }) => {
      if (Array.isArray(list)) setParticipants(list);
      if (board?.boardId) {
        const b = ensureBoard(board.boardId);
        b.strokes = Array.isArray(board.strokes) ? board.strokes : [];
        if (board.template) b.template = board.template;
      }
      if (participant?.socketId && participant.socketId !== sock.id) {
        initiatePeer(participant.socketId);
      }
      showToast(`${participant?.name || 'Someone'} joined`);
    });

    sock.on('room:participant-left', ({ socketId }) => {
      closePeer(socketId);
      setParticipants((prev) => prev.filter((p) => p.socketId !== socketId));
      setRelayFrames((prev) => {
        const next = { ...prev };
        delete next[socketId];
        return next;
      });
    });

    sock.on('room:spotlight', ({ spotlightBoardId: nextSpot, boardId }) => {
      const val = nextSpot !== undefined ? nextSpot : boardId;
      setSpotlightBoardId(val || null);
      if (val) showToast('Teacher spotlighted a student board');
    });

    sock.on('media:force-mute', () => {
      setMicOn(false);
      localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = false; });
      sock.emit('media:state', { micMuted: true });
      showToast('Teacher muted your microphone');
    });

    sock.on('board:stroke-live', ({ boardId, stroke }) => {
      if (!boardId || !stroke) return;
      liveStrokeRef.current[boardId] = stroke;
      renderBoardNow(boardId);
    });

    sock.on('board:stroke-commit', ({ boardId, stroke }) => {
      if (!boardId || !stroke) return;
      delete liveStrokeRef.current[boardId];
      const b = ensureBoard(boardId);
      if (!b.strokes.some((x) => x.id === stroke.id)) {
        b.strokes.push(stroke);
      }
      renderBoardNow(boardId);
    });

    sock.on('board:sync', ({ boardId, strokes, template }) => {
      if (!boardId) return;
      delete liveStrokeRef.current[boardId];
      const b = ensureBoard(boardId);
      b.strokes = Array.isArray(strokes) ? strokes : [];
      if (template) b.template = template;
      if (boardId === getActiveBoardId()) {
        setActiveTemplate(b.template);
      }
      renderBoardNow(boardId);
    });

    sock.on('board:template', ({ boardId, template }) => {
      if (!boardId || !template) return;
      const b = ensureBoard(boardId);
      b.template = template;
      if (boardId === getActiveBoardId()) setActiveTemplate(template);
      renderBoardNow(boardId);
    });

    sock.on('board:reaction', ({ senderName, emoji }) => {
      spawnHeart(senderName, emoji || '❤️');
    });

    sock.on('room:file-shared', (fileMeta) => {
      if (!fileMeta) return;
      setSharedFiles((prev) => [fileMeta, ...prev.filter((f) => f.id !== fileMeta.id)].slice(0, 25));
      showToast(`Shared: ${fileMeta.name}`);
    });

    sock.on('pdf:sync', (pdf) => {
      if (!pdf || !pdf.open) {
        setActivePdf(null);
        return;
      }
      const fullUrl = pdf.fileUrl?.startsWith('http') ? pdf.fileUrl : `${url}${pdf.fileUrl}`;
      setActivePdf({
        fileId: pdf.fileId,
        fileName: pdf.fileName,
        url: fullUrl,
        page: pdf.page || 1,
        sharedBy: pdf.sharedBy,
      });
    });

    sock.on('chat:message', (msg) => {
      setMessages((prev) => [...prev, msg]);
      if (stateRef.current.drawerTab !== 'chat') {
        setUnreadChat((n) => n + 1);
      }
    });

    sock.on('caption:broadcast', (cap) => {
      if (cap && cap.speakerSocketId !== sock.id && cap.senderSocketId !== sock.id) {
        displayCaption(cap);
      }
    });

    sock.on('media:video-frame', ({ fromSocketId, frame, dataUrl }) => {
      const img = frame || dataUrl;
      if (!fromSocketId || !img) return;
      setRelayFrames((prev) => ({ ...prev, [fromSocketId]: img }));
    });

    sock.on('media:request-relay', () => {
      startRelaySender();
    });

    sock.on('media:screen-frame', ({ fromSocketId, fromName, senderName, frame, dataUrl, active }) => {
      if (fromSocketId === sock.id) return;
      const img = frame || dataUrl;
      if (active === false || !img) {
        setScreenShareInfo((prev) =>
          prev.isLocal ? prev : { active: false, isLocal: false, senderName: '', frameUrl: '' }
        );
      } else {
        setScreenShareInfo({
          active: true,
          isLocal: false,
          senderName: fromName || senderName || 'Presenter',
          frameUrl: img,
        });
      }
    });

    sock.on('webrtc:offer', async ({ fromSocketId, sdp }) => {
      const pc = getOrCreatePeer(fromSocketId);
      try {
        if (pc.signalingState !== 'stable') {
          await pc.setLocalDescription({ type: 'rollback' });
        }
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const list = pendingIceRef.current[fromSocketId] || [];
        delete pendingIceRef.current[fromSocketId];
        for (const c of list) await pc.addIceCandidate(new RTCIceCandidate(c));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sock.emit('webrtc:answer', { targetSocketId: fromSocketId, sdp: pc.localDescription });
      } catch {}
    });

    sock.on('webrtc:answer', async ({ fromSocketId, sdp }) => {
      const pc = peersRef.current[fromSocketId];
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const list = pendingIceRef.current[fromSocketId] || [];
        delete pendingIceRef.current[fromSocketId];
        for (const c of list) await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {}
    });

    sock.on('webrtc:ice', async ({ fromSocketId, candidate }) => {
      const pc = peersRef.current[fromSocketId];
      if (!pc || !candidate) return;
      if (pc.remoteDescription?.type) {
        try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch {}
      } else {
        pendingIceRef.current[fromSocketId] = pendingIceRef.current[fromSocketId] || [];
        pendingIceRef.current[fromSocketId].push(candidate);
      }
    });

    return () => {
      active = false;
      closeAllPeers();
      stopRelaySender();
      sock.disconnect();
    };
  }, [serverUrl, closeAllPeers, closePeer, displayCaption, ensureBoard, getActiveBoardId, getOrCreatePeer, initiatePeer, renderBoardNow, showToast, spawnHeart, startRelaySender]);

  // Enter Classroom handler
  const handleEnterRoom = useCallback(async (res, { initMic, initCam }) => {
    const code = res.roomCode || res.code;
    const myRole = res.self?.role || res.role || 'teacher';
    setRoomCode(code);
    setClassTitle(res.title);
    setRole(myRole);
    setAllowStudentDraw(Boolean(res.self?.canDrawOnTeacherBoard ?? res.allowStudentDraw));
    setSpotlightBoardId(res.spotlightBoardId || null);
    setParticipants(res.participants || []);
    setMessages(res.messages || []);
    setSharedFiles(res.files || []);
    if (res.activePdf?.open && res.activePdf?.fileUrl) {
      const u = res.activePdf.fileUrl.startsWith('http') ? res.activePdf.fileUrl : `${stateRef.current.serverUrl}${res.activePdf.fileUrl}`;
      setActivePdf({ ...res.activePdf, url: u });
    } else {
      setActivePdf(null);
    }

    boardsRef.current = {};
    const boardsList = Array.isArray(res.boards)
      ? res.boards
      : Object.entries(res.boards || {}).map(([boardId, d]) => ({ boardId, ...(d || {}) }));
    boardsList.forEach((b) => {
      if (!b?.boardId) return;
      boardsRef.current[b.boardId] = {
        strokes: Array.isArray(b.strokes) ? b.strokes : [],
        template: b.template || 'dots',
      };
    });

    if (myRole === 'teacher') {
      setActiveScreen('teacher');
      const firstStudent = (res.participants || []).find((p) => p.role !== 'teacher');
      setSelectedStudentBoardId(firstStudent ? `student:${firstStudent.clientId}` : null);
    } else {
      setActiveScreen('student');
      setSelectedStudentBoardId(`student:${clientIdRef.current}`);
    }

    const mediaRes = await initLocalMedia(initMic, initCam, stateRef.current.facingMode);
    socketRef.current?.emit('media:state', {
      micMuted: !(mediaRes?.micOn),
      camOff: !(mediaRes?.camOn),
    });

    (res.participants || []).forEach((p) => {
      if (p.socketId !== socketRef.current?.id) initiatePeer(p.socketId);
    });
    socketRef.current?.emit('media:request-relay');

    setIsJoining(false);
    setInClassroom(true);
    setTimeout(renderBoth, 100);
  }, [initLocalMedia, initiatePeer, renderBoth]);

  const handleCreateClass = ({ teacherName, classTitle: title, customCode }, done) => {
    setLobbyError('');
    const name = teacherName.trim() || 'Teacher';
    const sock = socketRef.current;
    if (!sock || !sock.connected) {
      setLobbyError('Connecting to cloud classroom server... try again in a second.');
      done?.();
      return;
    }
    setUserName(name);
    setIsJoining(true);
    sock.emit(
      'room:create',
      {
        name,
        className: title.trim() || 'Live Class',
        customCode: customCode.trim(),
        clientId: clientIdRef.current,
        micMuted: false,
        camOff: false,
      },
      (res) => {
        done?.();
        if (!res?.ok) {
          setIsJoining(false);
          setLobbyError(res?.error || 'Could not start class');
          return;
        }
        handleEnterRoom(res, { initMic: true, initCam: true });
      }
    );
  };

  const handleJoinClass = ({ studentName, joinCode, joinMicOn, joinCamOn }, done) => {
    setLobbyError('');
    const name = studentName.trim() || 'Student';
    const code = joinCode.trim().toUpperCase();
    if (!code) {
      setLobbyError('Please enter a Class Code');
      done?.();
      return;
    }
    const sock = socketRef.current;
    if (!sock || !sock.connected) {
      setLobbyError('Connecting to cloud classroom server... try again in a second.');
      done?.();
      return;
    }
    setUserName(name);
    setIsJoining(true);
    sock.emit(
      'room:join',
      {
        roomCode: code,
        name,
        clientId: clientIdRef.current,
        micMuted: !joinMicOn,
        camOff: !joinCamOn,
      },
      (res) => {
        done?.();
        if (!res?.ok) {
          setIsJoining(false);
          setLobbyError(res?.error || 'Invalid Class Code');
          return;
        }
        handleEnterRoom(res, { initMic: joinMicOn, initCam: joinCamOn });
      }
    );
  };

  const handleLeaveClass = () => {
    socketRef.current?.emit('room:leave');
    closeAllPeers();
    stopRelaySender();
    clearInterval(screenRelayTimerRef.current);
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localScreenStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    localScreenStreamRef.current = null;
    setLocalStreamState(null);
    setLocalScreenStreamState(null);
    setScreenSharing(false);
    setScreenShareInfo({ active: false, isLocal: false, senderName: '', frameUrl: '' });
    if (sttActive) toggleStt();
    setInClassroom(false);
    setDrawerTab(null);
  };

  // Native Screen Share & Speech bridge callbacks
  useEffect(() => {
    window.onNativeScreenShareState = (active) => {
      setScreenSharing(Boolean(active));
      socketRef.current?.emit('media:state', { screenSharing: Boolean(active) });
      if (!active) {
        setScreenShareInfo({ active: false, isLocal: false, senderName: '', frameUrl: '' });
      }
    };
    window.onNativeScreenFrame = (dataUrl) => {
      if (!dataUrl || !stateRef.current.inClassroom) return;
      socketRef.current?.emit('media:screen-frame', { frame: dataUrl });
      setScreenShareInfo({
        active: true,
        isLocal: true,
        senderName: stateRef.current.userName,
        frameUrl: dataUrl,
      });
    };
    window.onNativeSpeechResult = (text, isFinal) => {
      if (!text || !stateRef.current.inClassroom) return;
      const cap = {
        text,
        isFinal: Boolean(isFinal),
        lang: stateRef.current.captionTarget === 'hi' ? 'hi' : 'en',
        senderName: stateRef.current.userName,
      };
      displayCaption(cap);
      socketRef.current?.emit('caption:send', cap);
    };
    window.onNativeSpeechError = (errMsg) => {
      setSttActive(false);
      showToast(`Live Text: ${errMsg || 'Speech service unavailable'}`);
    };

    let unsubWinRes = null;
    let unsubWinErr = null;
    if (window.WindowsApp?.onSpeechResult) {
      unsubWinRes = window.WindowsApp.onSpeechResult((data) => {
        if (!data?.text || !stateRef.current.inClassroom) return;
        const cap = {
          text: data.text,
          isFinal: Boolean(data.isFinal),
          lang: 'en',
          senderName: stateRef.current.userName,
        };
        displayCaption(cap);
        socketRef.current?.emit('caption:send', cap);
      });
    }
    if (window.WindowsApp?.onSpeechError) {
      unsubWinErr = window.WindowsApp.onSpeechError((msg) => {
        setSttActive(false);
        showToast(`Live Text: ${msg || 'Speech error'}`);
      });
    }
    return () => {
      unsubWinRes?.();
      unsubWinErr?.();
    };
  }, [displayCaption, showToast]);

  // AV Controls
  const toggleMic = async () => {
    const next = !micOn;
    if (next && (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0)) {
      try {
        const audStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        const aTrack = audStream.getAudioTracks()[0];
        if (!localStreamRef.current) {
          localStreamRef.current = audStream;
        } else {
          localStreamRef.current.addTrack(aTrack);
        }
        setLocalStreamState(new MediaStream(localStreamRef.current.getTracks()));
        await syncLocalTracksAndRenegotiate();
      } catch {
        showToast('Microphone permission denied');
        setMicOn(false);
        socketRef.current?.emit('media:state', { micMuted: true });
        return;
      }
    }
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = next; });
    setMicOn(next);
    socketRef.current?.emit('media:state', { micMuted: !next });
  };

  const toggleCam = async () => {
    const next = !camOn;
    if (next) {
      if (!localStreamRef.current || localStreamRef.current.getVideoTracks().length === 0) {
        let vidStream = null;
        for (const vc of [
          { width: { ideal: 480 }, height: { ideal: 360 }, facingMode },
          { facingMode },
          true,
        ]) {
          try {
            vidStream = await navigator.mediaDevices.getUserMedia({ video: vc, audio: false });
            break;
          } catch {}
        }
        if (!vidStream || vidStream.getVideoTracks().length === 0) {
          showToast('Camera unavailable or permission denied');
          return;
        }
        const track = vidStream.getVideoTracks()[0];
        if (!localStreamRef.current) {
          localStreamRef.current = vidStream;
        } else {
          localStreamRef.current.addTrack(track);
        }
        setLocalStreamState(new MediaStream(localStreamRef.current.getTracks()));
        await syncLocalTracksAndRenegotiate();
      } else {
        localStreamRef.current.getVideoTracks().forEach((t) => { t.enabled = true; });
      }
      startRelaySender();
    } else {
      localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = false; });
      stopRelaySender();
    }
    setCamOn(next);
    socketRef.current?.emit('media:state', { camOff: !next });
  };

  const flipCamera = async () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    if (!camOn) return;
    try {
      localStreamRef.current?.getVideoTracks().forEach((t) => t.stop());
      const vStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: nextMode },
        audio: false,
      });
      const newTrack = vStream.getVideoTracks()[0];
      const audioTracks = localStreamRef.current ? localStreamRef.current.getAudioTracks() : [];
      const merged = new MediaStream([...audioTracks, newTrack]);
      localStreamRef.current = merged;
      setLocalStreamState(merged);
      await syncLocalTracksAndRenegotiate();
      showToast(nextMode === 'user' ? 'Front camera active' : 'Back camera active');
    } catch {
      showToast('Could not switch camera');
    }
  };

  const startDisplayCapture = async (withAudio = false) => {
    try {
      const sStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: withAudio });
      localScreenStreamRef.current = sStream;
      setLocalScreenStreamState(sStream);
      setScreenSharing(true);
      socketRef.current?.emit('media:state', { screenSharing: true });
      setScreenShareInfo({ active: true, isLocal: true, senderName: userName, frameUrl: '' });

      const vid = document.createElement('video');
      vid.srcObject = sStream;
      vid.muted = true;
      await vid.play().catch(() => {});

      const sc = document.createElement('canvas');
      sc.width = 1280;
      sc.height = 720;
      const sctx = sc.getContext('2d');

      clearInterval(screenRelayTimerRef.current);
      screenRelayTimerRef.current = setInterval(() => {
        if (!vid.videoWidth || !socketRef.current) return;
        const aspect = vid.videoHeight / vid.videoWidth;
        sc.height = Math.max(360, Math.round(1280 * aspect));
        sctx.drawImage(vid, 0, 0, sc.width, sc.height);
        socketRef.current.emit('media:screen-frame', {
          frame: sc.toDataURL('image/jpeg', 0.8),
        });
      }, 380);

      sStream.getVideoTracks()[0].onended = () => {
        clearInterval(screenRelayTimerRef.current);
        setScreenSharing(false);
        setScreenShareInfo({ active: false, isLocal: false, senderName: '', frameUrl: '' });
        socketRef.current?.emit('media:state', { screenSharing: false });
      };
    } catch {
      showToast('Screen share cancelled');
    }
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      if (window.NativeBridge?.stopScreenShare) window.NativeBridge.stopScreenShare();
      clearInterval(screenRelayTimerRef.current);
      localScreenStreamRef.current?.getTracks().forEach((t) => t.stop());
      localScreenStreamRef.current = null;
      setLocalScreenStreamState(null);
      setScreenSharing(false);
      setScreenShareInfo({ active: false, isLocal: false, senderName: '', frameUrl: '' });
      socketRef.current?.emit('media:state', { screenSharing: false });
      return;
    }

    // Android APK uses native Android MediaProjection chooser (user preferred)
    if (window.NativeBridge?.startScreenShare) {
      window.NativeBridge.startScreenShare();
      return;
    }

    // Windows EXE opens Window / Entire Screen picker before capturing
    if (window.WindowsApp?.getScreenSources) {
      const sources = await window.WindowsApp.getScreenSources();
      if (sources && sources.length > 0) {
        setScreenPicker({ open: true, sources });
        return;
      }
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      showToast('Screen share is unavailable on this browser');
      return;
    }

    await startDisplayCapture(false);
  };

  const toggleStt = async () => {
    if (sttActive) {
      if (window.NativeBridge?.stopSpeech) window.NativeBridge.stopSpeech();
      if (window.WindowsApp?.stopSpeech) window.WindowsApp.stopSpeech();
      try { recognitionRef.current?.stop(); } catch {}
      setSttActive(false);
      return;
    }

    if (window.NativeBridge?.startSpeech) {
      window.NativeBridge.startSpeech(captionTarget === 'hi' ? 'hi-IN' : 'en-IN');
      setSttActive(true);
      showToast('Listening for live captions...');
      return;
    }

    if (window.WindowsApp?.startSpeech) {
      const res = await window.WindowsApp.startSpeech(captionTarget === 'hi' ? 'hi-IN' : 'en-US');
      if (res?.ok) {
        setSttActive(true);
        showToast('Windows Live Speech active (speak clearly)');
        return;
      }
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Speech recognition unavailable on this device');
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = captionTarget === 'hi' ? 'hi-IN' : 'en-IN';
    rec.onresult = (evt) => {
      const res = evt.results[evt.results.length - 1];
      const text = res?.[0]?.transcript?.trim();
      if (text) {
        const cap = {
          text,
          isFinal: res.isFinal,
          lang: captionTarget === 'hi' ? 'hi' : 'en',
          senderName: stateRef.current.userName,
        };
        displayCaption(cap);
        socketRef.current?.emit('caption:send', cap);
      }
    };
    rec.onerror = (evt) => {
      setSttActive(false);
      showToast(`Live Text error: ${evt?.error || 'mic unavailable'}`);
    };
    rec.onend = () => {
      if (stateRef.current.sttActive) {
        try { rec.start(); } catch {}
      }
    };
    recognitionRef.current = rec;
    try {
      rec.start();
      setSttActive(true);
    } catch {
      showToast('Could not start speech recognition');
    }
  };

  // Board Permissions & Actions
  const canDrawOn = (boardId) => {
    const s = stateRef.current;
    if (s.role === 'teacher') return true;
    if (boardId === 'teacher') return s.allowStudentDraw;
    return boardId === `student:${clientIdRef.current}`;
  };

  const performUndo = () => {
    const boardId = getActiveBoardId();
    const b = ensureBoard(boardId);
    const owner = stateRef.current.role === 'teacher' ? null : clientIdRef.current;
    if (b.strokes.length) {
      for (let i = b.strokes.length - 1; i >= 0; i -= 1) {
        if (!owner || b.strokes[i].authorClientId === owner) {
          undoOwnerRef.current[boardId] = b.strokes[i].authorClientId;
          b.strokes.splice(i, 1);
          break;
        }
      }
      renderBoardNow(boardId);
    }
    socketRef.current?.emit('board:undo', { boardId, authorClientId: owner });
  };

  const performRedo = () => {
    const boardId = getActiveBoardId();
    socketRef.current?.emit('board:redo', {
      boardId,
      authorClientId: stateRef.current.role === 'teacher' ? null : clientIdRef.current,
    });
  };

  const performClear = () => {
    const boardId = getActiveBoardId();
    if (!canDrawOn(boardId)) {
      showToast('Pen lock enabled on Teacher board');
      return;
    }
    ensureBoard(boardId).strokes = [];
    delete writeCursorsRef.current[boardId];
    renderBoardNow(boardId);
    socketRef.current?.emit('board:clear', { boardId });
    showToast('Board cleared');
  };

  const cycleTemplate = () => {
    const boardId = getActiveBoardId();
    const b = ensureBoard(boardId);
    const nextIdx = (BOARD_TEMPLATES.indexOf(b.template) + 1) % BOARD_TEMPLATES.length;
    const nextTpl = BOARD_TEMPLATES[nextIdx];
    b.template = nextTpl;
    setActiveTemplate(nextTpl);
    renderBoardNow(boardId);
    socketRef.current?.emit('board:template', { boardId, template: nextTpl });
  };

  const saveBoardPng = () => {
    const boardId = getActiveBoardId();
    const canvas = boardId === 'teacher' ? teacherCanvasRef.current : studentCanvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = `TutionBoard-${roomCode || 'board'}-${Date.now()}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    showToast('Board image saved');
  };

  const exportBoardJson = () => {
    const boardId = getActiveBoardId();
    const data = JSON.stringify(ensureBoard(boardId), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a');
    a.download = `TutionBoard-${boardId}-${Date.now()}.json`;
    a.href = URL.createObjectURL(blob);
    a.click();
  };

  // File Sharing, PDF Sync, and Import Image to Canvas
  const stampImageDataUrlToBoard = useCallback((dataUrl) => {
    const boardId = getActiveBoardId();
    if (!canDrawOn(boardId)) {
      showToast('Teacher board is locked');
      return;
    }
    const img = new Image();
    img.onload = () => {
      const ar = img.naturalWidth / Math.max(1, img.naturalHeight);
      const boxW = Math.min(0.64, Math.max(0.28, 0.44 * ar));
      const boxH = Math.min(0.76, boxW / Math.max(0.3, ar));
      const x1 = 0.08;
      const y1 = 0.08;
      const stroke = {
        id: `${clientIdRef.current}-img-${Date.now()}`,
        kind: 'image',
        tool: 'image',
        color: '#000000',
        opacity: 1,
        width: 2,
        points: [[x1, y1], [x1 + boxW, y1 + boxH]],
        imageDataUrl: dataUrl,
        authorClientId: clientIdRef.current,
        createdAt: Date.now(),
      };
      ensureBoard(boardId).strokes.push(stroke);
      renderBoardNow(boardId);
      socketRef.current?.emit('board:stroke-commit', { boardId, stroke });
      showToast('Image added to board');
    };
    img.src = dataUrl;
  }, [getActiveBoardId, ensureBoard, renderBoardNow, showToast]);

  const uploadAndShareFiles = useCallback(async (fileList, autoOpenPdf = true) => {
    if (!fileList || !fileList.length || !stateRef.current.roomCode) return;
    const base = stateRef.current.serverUrl || DEFAULT_CLOUD_URL;

    for (const file of fileList) {
      if (file.size > 11.5 * 1024 * 1024) {
        showToast(`${file.name} is over 11.5 MB limit`);
        continue;
      }
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        const resp = await fetch(`${base}/api/rooms/${stateRef.current.roomCode}/files`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: file.name,
            mime: file.type || 'application/octet-stream',
            dataBase64: dataUrl,
            senderName: stateRef.current.userName,
            senderRole: stateRef.current.role,
          }),
        });
        const res = await resp.json();
        if (res?.ok && res.file) {
          const f = res.file;
          const fullUrl = f.url.startsWith('http') ? f.url : `${base}${f.url}`;
          if (autoOpenPdf && (f.mime?.includes('pdf') || f.name.toLowerCase().endsWith('.pdf'))) {
            socketRef.current?.emit('pdf:sync', {
              fileId: f.id,
              fileName: f.name,
              fileUrl: f.url,
              page: 1,
              open: true,
              sharedBy: stateRef.current.userName,
            });
            setActivePdf({ fileId: f.id, fileName: f.name, url: fullUrl, page: 1, sharedBy: stateRef.current.userName });
          } else {
            showToast(`Shared ${f.name}`);
          }
        }
      } catch {
        showToast(`Failed to share ${file.name}`);
      }
    }
  }, [showToast]);

  const handleImportLocalImageFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        stampImageDataUrlToBoard(c.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const triggerNewLine = () => {
    const boardId = getActiveBoardId();
    const cur = writeCursorsRef.current[boardId];
    if (cur) {
      cur.forceNewLine = true;
      showToast('Next word will start on a new line');
    } else {
      writeCursorsRef.current[boardId] = {
        startX: 0.08,
        nextX: 0.08,
        y: 0.14,
        fontSize: 32,
        forceNewLine: false,
      };
      showToast('Line start set');
    }
  };

  // Auto-Write OCR Batch Pipeline
  const runMagicBatch = useCallback(async () => {
    const batch = pendingMagicRef.current;
    const boardId = batch.boardId;
    const strokes = batch.strokes.slice();
    batch.strokes = [];
    batch.boardId = null;
    if (!boardId || strokes.length === 0) return;

    setOcrBusy(true);
    try {
      const rows = groupStrokesByRow(strokes);
      const canvas = boardId === 'teacher' ? teacherCanvasRef.current : studentCanvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const cssW = Math.max(360, rect?.width || 900);
      const cssH = Math.max(240, rect?.height || 520);
      const aspect = Number((cssW / cssH).toFixed(3));

      for (const rowStrokes of rows) {
        const tokens = splitRowIntoTokensWithSymbols(rowStrokes);
        const parts = [];
        for (const tok of tokens) {
          if (tok.type === 'symbol') {
            parts.push(tok.text);
          } else {
            const txt = await recognizeStrokesNativeOrCloud(tok.strokes, {
              cssW,
              cssH,
              aspect,
              captionTarget: stateRef.current.captionTarget,
              serverUrl: stateRef.current.serverUrl,
              geminiApiKey: stateRef.current.geminiApiKey,
            });
            if (txt && !/^[.,'`~_\-]+$/.test(txt)) parts.push(txt);
          }
        }

        if (parts.length > 0) {
          const text = parts.join(' ');
          const { minX, minY } = renderStrokesCropDataUrl(rowStrokes);
          const cur = writeCursorsRef.current[boardId];
          const fontSize = cur ? cur.fontSize : 32;
          const { wordW, spaceW, lineStepY } = measureHandwrittenNormalizedWidth(
            canvas,
            text,
            fontSize,
            stateRef.current.zoom
          );

          let placeX = minX;
          let placeY = minY;
          let startX = minX;

          if (cur && cur.forceNewLine) {
            startX = cur.startX;
            placeX = cur.startX;
            placeY = Math.min(0.88, cur.y + lineStepY);
          } else if (cur && Math.abs(minY - cur.y) <= 0.065 && minX >= cur.startX - 0.04) {
            startX = cur.startX;
            placeX = cur.nextX;
            placeY = cur.y;
            if (placeX + wordW > 0.92) {
              placeX = startX;
              placeY = Math.min(0.88, cur.y + lineStepY);
            }
          } else if (cur && minY > cur.y + 0.055 && minY < cur.y + 0.16 && Math.abs(minX - cur.startX) < 0.14) {
            startX = cur.startX;
            placeX = cur.startX;
            placeY = Math.min(0.88, cur.y + lineStepY);
          }

          writeCursorsRef.current[boardId] = {
            startX,
            nextX: placeX + wordW + spaceW,
            y: placeY,
            fontSize,
            forceNewLine: false,
          };

          const removeIds = rowStrokes.map((s) => s.id);
          const replacement = {
            id: `${clientIdRef.current}-neat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            kind: 'text',
            tool: 'text',
            color: stateRef.current.color,
            opacity: stateRef.current.opacity,
            width: stateRef.current.lineWidth,
            points: [[Number(placeX.toFixed(4)), Number(placeY.toFixed(4))]],
            text,
            fontSize,
            authorClientId: clientIdRef.current,
            createdAt: Date.now(),
          };
          const removeSet = new Set(removeIds);
          const b = ensureBoard(boardId);
          b.strokes = b.strokes.filter((s) => !removeSet.has(s.id));
          b.strokes.push(replacement);
          renderBoardNow(boardId);
          socketRef.current?.emit('board:replace-strokes', { boardId, removeIds, replacement });
          showToast(`✨ ${text}`);
        }
      }
    } finally {
      setOcrBusy(false);
    }
  }, [ensureBoard, renderBoardNow, showToast]);

  // Canvas Pointer Handler Hook
  const attachCanvasHandlers = (getBoardIdFn) => {
    let lastEmit = 0;

    const getNorm = (canvas, e) => {
      const rect = canvas.getBoundingClientRect();
      return [
        Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
        Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
      ];
    };

    return {
      onPointerDown: (e) => {
        if (twoFingerRef.current.active) return;
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const canvas = e.currentTarget;
        const boardId = getBoardIdFn();
        const pt = getNorm(canvas, e);
        const s = stateRef.current;

        if (inlineTextBox) {
          commitInlineTextRef.current();
          return;
        }

        if (s.tool === 'picker') {
          const rect = canvas.getBoundingClientRect();
          const dpr = canvas.width / Math.max(1, rect.width);
          const px = Math.min(canvas.width - 1, Math.max(0, Math.round((e.clientX - rect.left) * dpr)));
          const py = Math.min(canvas.height - 1, Math.max(0, Math.round((e.clientY - rect.top) * dpr)));
          const [r, g, b] = canvas.getContext('2d').getImageData(px, py, 1, 1).data;
          const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
          setColor(hex);
          setTool('pen');
          showToast(`Picked ${hex}`);
          return;
        }

        if (!canDrawOn(boardId)) {
          showToast('Teacher board is locked');
          return;
        }

        if (s.tool === 'select_rect') {
          clearSelection();
          canvas.setPointerCapture?.(e.pointerId);
          activeCanvasStrokeRef.current = { mode: 'select_rect', boardId, x1: pt[0], y1: pt[1], x2: pt[0], y2: pt[1] };
          setMarqueeRect({ boardId, x1: pt[0], y1: pt[1], x2: pt[0], y2: pt[1] });
          return;
        }

        if (s.tool === 'select_lasso') {
          clearSelection();
          canvas.setPointerCapture?.(e.pointerId);
          activeCanvasStrokeRef.current = { mode: 'select_lasso', boardId, points: [pt] };
          setLassoPoints({ boardId, points: [pt] });
          return;
        }

        if (s.tool === 'text') {
          canvas.setPointerCapture?.(e.pointerId);
          activeCanvasStrokeRef.current = { mode: 'text_box', boardId, x1: pt[0], y1: pt[1], x2: pt[0], y2: pt[1] };
          setTextDragRect({ boardId, x1: pt[0], y1: pt[1], x2: pt[0], y2: pt[1] });
          return;
        }

        if (s.tool === 'sticky') {
          setTextModal({ open: true, mode: 'sticky', anchor: pt, boardId });
          return;
        }

        if (s.tool === 'fill') {
          const fillStroke = {
            id: `${clientIdRef.current}-fill-${Date.now()}`,
            kind: 'fill_bg',
            tool: 'fill',
            color: s.color,
            fill: s.color,
            opacity: s.opacity,
            points: [pt],
            authorClientId: clientIdRef.current,
            createdAt: Date.now(),
          };
          ensureBoard(boardId).strokes.push(fillStroke);
          renderBoardNow(boardId);
          socketRef.current?.emit('board:stroke-commit', { boardId, stroke: fillStroke });
          return;
        }

        clearSelection();
        canvas.setPointerCapture?.(e.pointerId);
        const activeStroke = {
          mode: 'draw',
          boardId,
          stroke: {
            id: `${clientIdRef.current}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            kind: SHAPE_KINDS.has(s.tool) ? s.tool : 'stroke',
            tool: s.tool,
            brushType: s.brushType,
            seed: Math.floor(Math.random() * 99999),
            color: s.role === 'teacher' && boardId.startsWith('student:') ? '#ef4444' : s.color,
            opacity: s.opacity,
            width: s.lineWidth,
            points: [pt],
            authorClientId: clientIdRef.current,
            createdAt: Date.now(),
          },
        };
        activeCanvasStrokeRef.current = activeStroke;
        liveStrokeRef.current[boardId] = activeStroke.stroke;
        renderBoardNow(boardId);
      },

      onPointerMove: (e) => {
        const op = activeCanvasStrokeRef.current;
        if (!op || twoFingerRef.current.active) return;
        const canvas = e.currentTarget;
        const boardId = op.boardId;
        const pt = getNorm(canvas, e);

        if (op.mode === 'select_rect') {
          op.x2 = pt[0];
          op.y2 = pt[1];
          setMarqueeRect({ boardId, x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2 });
          return;
        }
        if (op.mode === 'select_lasso') {
          op.points.push(pt);
          setLassoPoints({ boardId, points: [...op.points] });
          return;
        }
        if (op.mode === 'text_box') {
          op.x2 = pt[0];
          op.y2 = pt[1];
          setTextDragRect({ boardId, x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2 });
          return;
        }

        const activeStroke = op.stroke;
        if (SHAPE_KINDS.has(activeStroke.kind)) {
          activeStroke.points = [activeStroke.points[0], pt];
        } else {
          activeStroke.points.push(pt);
        }
        renderBoardNow(boardId);

        const now = Date.now();
        if (now - lastEmit > 32) {
          lastEmit = now;
          socketRef.current?.emit('board:stroke-live', { boardId, stroke: activeStroke });
        }
      },

      onPointerUp: () => {
        const op = activeCanvasStrokeRef.current;
        if (!op) return;
        activeCanvasStrokeRef.current = null;
        const boardId = op.boardId;

        if (op.mode === 'select_rect') {
          setMarqueeRect(null);
          const dims = getCanvasDims(boardId);
          const ids = selectStrokesInRect(
            ensureBoard(boardId).strokes,
            [op.x1, op.y1, op.x2, op.y2],
            dims.w,
            dims.h,
            stateRef.current.zoom
          );
          if (ids.length) syncSelectionBox(boardId, ids);
          else showToast('No objects inside box');
          return;
        }

        if (op.mode === 'select_lasso') {
          const pts = op.points.slice();
          setLassoPoints(null);
          const dims = getCanvasDims(boardId);
          const ids = selectStrokesInLasso(
            ensureBoard(boardId).strokes,
            pts,
            dims.w,
            dims.h,
            stateRef.current.zoom
          );
          if (ids.length) syncSelectionBox(boardId, ids);
          else showToast('No objects inside lasso');
          return;
        }

        if (op.mode === 'text_box') {
          setTextDragRect(null);
          const x = Math.min(op.x1, op.x2);
          const y = Math.min(op.y1, op.y2);
          const w = Math.max(0.24, Math.abs(op.x2 - op.x1));
          setInlineTextBox({ boardId, x: Math.min(0.74, x), y: Math.min(0.84, y), w, text: '' });
          return;
        }

        const finished = op.stroke;
        delete liveStrokeRef.current[boardId];

        if (stateRef.current.autoShape && finished.tool === 'pen') {
          const snapped = detectSimpleShape(finished.points);
          if (snapped) {
            finished.kind = snapped.kind;
            finished.points = snapped.points;
            showToast(`Snapped ${snapped.kind}`);
          }
        }

        ensureBoard(boardId).strokes.push(finished);
        renderBoardNow(boardId);
        socketRef.current?.emit('board:stroke-commit', { boardId, stroke: finished });

        if (stateRef.current.autoWrite && finished.tool === 'pen' && finished.kind === 'stroke') {
          if (!isHorizontalBarStroke(finished.points)) {
            const batch = pendingMagicRef.current;
            if (batch.boardId && batch.boardId !== boardId) batch.strokes = [];
            batch.boardId = boardId;
            batch.strokes.push(finished);
            clearTimeout(batch.timer);
            batch.timer = setTimeout(runMagicBatch, 620);
          }
        }
      },

      onDoubleClick: () => {
        if (stateRef.current.selectionState) {
          clearSelection();
        }
      },
    };
  };

  const teacherHandlers = useMemo(() => attachCanvasHandlers(() => 'teacher'), []);
  const studentHandlers = useMemo(() => attachCanvasHandlers(getStudentBoardId), [getStudentBoardId]);

  const studentParticipants = participants.filter((p) => p.role !== 'teacher');
  const activeStudentObj = participants.find((p) => `student:${p.clientId}` === getStudentBoardId());

  if (!inClassroom) {
    return (
      <>
        <LobbyView
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          serverOnline={serverOnline}
          errorText={lobbyError}
          isJoining={isJoining}
          onCreateClass={handleCreateClass}
          onJoinClass={handleJoinClass}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          serverUrl={serverUrl}
          geminiApiKey={geminiApiKey}
          onSaveSettings={({ serverUrl: u, geminiApiKey: k }) => {
            localStorage.setItem('tb_server_url', u);
            localStorage.setItem('tb_gemini_key', k);
            setServerUrl(u);
            setGeminiApiKey(k);
          }}
        />
      </>
    );
  }

  return (
    <div
      className="classroom-shell"
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          if (!dragOverClass) setDragOverClass(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget)) {
          setDragOverClass(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverClass(false);
        const dropped = Array.from(e.dataTransfer?.files || []);
        if (!dropped.length) return;
        const imgs = dropped.filter((f) => f.type.startsWith('image/'));
        const others = dropped.filter((f) => !f.type.startsWith('image/'));
        if (imgs.length) {
          imgs.forEach(handleImportLocalImageFile);
          uploadAndShareFiles(imgs, false);
        }
        if (others.length) {
          uploadAndShareFiles(others, true);
        }
      }}
    >
      {dragOverClass ? (
        <div className="drag-drop-overlay">
          <div className="drag-drop-card">
            <h3>Drop Files to Share with Class</h3>
            <p>PDFs open live for everyone • Images stamp to board • Documents &amp; Media go to Shared Files</p>
          </div>
        </div>
      ) : null}

      <input
        ref={openFileInputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) uploadAndShareFiles(Array.from(e.target.files), true);
          e.target.value = '';
        }}
      />
      <input
        ref={importImgInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportLocalImageFile(f);
          e.target.value = '';
        }}
      />

      <video
        ref={localRelayVideoRef}
        muted
        autoPlay
        playsInline
        style={{ position: 'fixed', width: 2, height: 2, opacity: 0, pointerEvents: 'none' }}
      />
      <TopHeaderBar
        classTitle={classTitle}
        roomCode={roomCode}
        participantCount={participants.length}
        role={role}
        activeScreen={activeScreen}
        onSelectScreen={setActiveScreen}
        splitView={splitView}
        onToggleSplit={() => setSplitView((v) => !v)}
        allowStudentDraw={allowStudentDraw}
        onToggleStudentDraw={() => {
          const next = !allowStudentDraw;
          setAllowStudentDraw(next);
          participants
            .filter((p) => p.role !== 'teacher')
            .forEach((st) => {
              socketRef.current?.emit('teacher:toggle-student-draw', {
                targetSocketId: st.socketId,
                allow: next,
              });
            });
          showToast(next ? 'Students allowed on Teacher Board' : 'Teacher Board locked for students');
        }}
        spotlightActive={Boolean(spotlightBoardId)}
        onToggleSpotlight={() => {
          const target = spotlightBoardId ? null : getStudentBoardId();
          setSpotlightBoardId(target);
          socketRef.current?.emit('teacher:spotlight-board', { boardId: target });
        }}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        zoom={zoom}
        onZoomChange={(delta) => setZoom((z) => Math.max(0.8, Math.min(2, Number((z + delta).toFixed(2)))))}
        template={activeTemplate}
        onCycleTemplate={cycleTemplate}
        onUndo={performUndo}
        onRedo={performRedo}
        onClear={performClear}
        onSavePng={saveBoardPng}
        onExportJson={exportBoardJson}
        onNewBoard={performClear}
        onOpenPdfOrFile={() => openFileInputRef.current?.click()}
        onImportImageToCanvas={() => importImgInputRef.current?.click()}
        onPrintBoard={() => window.print()}
        onOpenFiles={() => setDrawerTab('files')}
        sharedFileCount={sharedFiles.length}
        onCopyCode={() => {
          navigator.clipboard?.writeText(roomCode);
          showToast(`Copied Class Code ${roomCode}`);
        }}
        onOpenPeople={() => setDrawerTab('people')}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="classroom-main">
        <LeftPaintDock
          color={color}
          onSelectColor={setColor}
          lineWidth={lineWidth}
          onChangeWidth={setLineWidth}
          opacity={opacity}
          onChangeOpacity={setOpacity}
        />

        <main
          className="boards-stage"
          onWheel={handleStageWheel}
          onTouchStart={handleStageTouchStart}
          onTouchMove={handleStageTouchMove}
          onTouchEnd={handleStageTouchEnd}
        >
          <TopPaintDock
            tool={tool}
            onSelectTool={setTool}
            brushType={brushType}
            onSelectBrush={setBrushType}
            autoWrite={autoWrite}
            onToggleAutoWrite={() => setAutoWrite((v) => !v)}
            autoShape={autoShape}
            onToggleAutoShape={() => setAutoShape((v) => !v)}
            ocrBusy={ocrBusy}
            template={activeTemplate}
            onCycleTemplate={cycleTemplate}
            onNewLine={triggerNewLine}
            theme={theme}
            transparentSelection={transparentSelection}
            onToggleTransparentSelection={() => setTransparentSelection((v) => !v)}
            hasSelection={Boolean(selectionState?.ids?.length)}
            onSelectAll={handleSelectAll}
            onInvertSelection={handleInvertSelection}
            onDeleteSelection={handleDeleteSelection}
            onRotateSelection={handleRotateSelection}
            onFlipSelection={handleFlipSelection}
            onCropToSelection={handleCropToSelection}
            color={color}
            onSelectColor={setColor}
            lineWidth={lineWidth}
            onChangeWidth={setLineWidth}
            opacity={opacity}
            onChangeOpacity={setOpacity}
          />

          <div className={`boards-grid ${splitView ? 'split' : 'single'}`}>
            {(splitView || activeScreen === 'teacher') ? (
              <section className="board-pane">
                <div className="board-pane-head">
                  <span className="board-dot teacher" />
                  <strong>Teacher Board</strong>
                  <span className="board-sub">
                    {role === 'teacher'
                      ? 'Shared live with all students'
                      : allowStudentDraw
                      ? 'Collaborative mode enabled'
                      : 'View only'}
                  </span>
                </div>
                <div className="board-canvas-wrap">
                  <canvas
                    ref={teacherCanvasRef}
                    className="board-canvas"
                    {...teacherHandlers}
                  />
                  <BoardOverlay
                    boardId="teacher"
                    canvasRef={teacherCanvasRef}
                    selectionState={selectionState}
                    marqueeRect={marqueeRect}
                    lassoPoints={lassoPoints}
                    textDragRect={textDragRect}
                    inlineTextBox={inlineTextBox}
                    onUpdateInlineText={(patch) => setInlineTextBox((b) => (b ? { ...b, ...patch } : b))}
                    onCommitInlineText={commitInlineTextBox}
                    onCancelInlineText={() => setInlineTextBox(null)}
                    onStartBoxDrag={startBoxMoveDrag}
                    onStartHandleDrag={startBoxHandleDrag}
                    onRotateSelection={handleRotateSelection}
                    onFlipSelection={handleFlipSelection}
                    onDeleteSelection={handleDeleteSelection}
                    onClearSelection={clearSelection}
                    textColor={color}
                  />
                </div>
              </section>
            ) : null}

            {(splitView || activeScreen === 'student') ? (
              <section className="board-pane">
                <div className="board-pane-head">
                  <span className="board-dot student" />
                  <strong>
                    {role === 'teacher'
                      ? `${activeStudentObj?.name || 'Student'} Board`
                      : 'My Notebook Board'}
                  </strong>
                  {role === 'teacher' && studentParticipants.length > 0 ? (
                    <div className="student-board-pills">
                      {studentParticipants.map((st) => {
                        const bId = `student:${st.clientId}`;
                        return (
                          <button
                            key={st.clientId}
                            type="button"
                            className={`stu-pill ${selectedStudentBoardId === bId ? 'active' : ''}`}
                            onClick={() => {
                              setSelectedStudentBoardId(bId);
                              socketRef.current?.emit('board:request', { boardId: bId }, (bd) => {
                                if (bd) {
                                  const loc = ensureBoard(bId);
                                  loc.strokes = Array.isArray(bd.strokes) ? bd.strokes : [];
                                  if (bd.template) loc.template = bd.template;
                                  renderBoardNow(bId);
                                }
                              });
                            }}
                          >
                            {st.name}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
                <div className="board-canvas-wrap">
                  <canvas
                    ref={studentCanvasRef}
                    className="board-canvas"
                    {...studentHandlers}
                  />
                  <BoardOverlay
                    boardId={getStudentBoardId()}
                    canvasRef={studentCanvasRef}
                    selectionState={selectionState}
                    marqueeRect={marqueeRect}
                    lassoPoints={lassoPoints}
                    textDragRect={textDragRect}
                    inlineTextBox={inlineTextBox}
                    onUpdateInlineText={(patch) => setInlineTextBox((b) => (b ? { ...b, ...patch } : b))}
                    onCommitInlineText={commitInlineTextBox}
                    onCancelInlineText={() => setInlineTextBox(null)}
                    onStartBoxDrag={startBoxMoveDrag}
                    onStartHandleDrag={startBoxHandleDrag}
                    onRotateSelection={handleRotateSelection}
                    onFlipSelection={handleFlipSelection}
                    onDeleteSelection={handleDeleteSelection}
                    onClearSelection={clearSelection}
                    textColor={color}
                  />
                </div>
              </section>
            ) : null}
          </div>

          <BottomDock
            micOn={micOn}
            onToggleMic={toggleMic}
            camOn={camOn}
            onToggleCam={toggleCam}
            onFlipCam={flipCamera}
            screenSharing={screenSharing}
            onToggleScreenShare={toggleScreenShare}
            onLeaveClass={handleLeaveClass}
            sttActive={sttActive}
            onToggleStt={toggleStt}
            captionsEnabled={captionsEnabled}
            onToggleCaptions={() => setCaptionsEnabled((v) => !v)}
            captionTarget={captionTarget}
            onChangeCaptionTarget={(val) => {
              setCaptionTarget(val);
              localStorage.setItem('tb_caption_target', val);
            }}
            handRaised={handRaised}
            onToggleHand={() => {
              const next = !handRaised;
              setHandRaised(next);
              socketRef.current?.emit('media:state', { handRaised: next });
            }}
            role={role}
            onOpenPeople={() => setDrawerTab('people')}
            onOpenFiles={() => setDrawerTab('files')}
            sharedFileCount={sharedFiles.length}
            onOpenChat={() => {
              setUnreadChat(0);
              setDrawerTab('chat');
            }}
            unreadChat={unreadChat}
            onSendReaction={(emoji) => {
              spawnHeart(userName, emoji);
              socketRef.current?.emit('board:reaction', { senderName: userName, emoji });
            }}
            hearts={hearts}
            activeCaption={activeCaption}
            localStream={localStreamState}
            theme={theme}
          />
        </main>

        <VideoSidebar
          participants={participants}
          localParticipant={participants.find((p) => p.socketId === socketRef.current?.id)}
          localStream={localStreamState}
          remoteStreams={remoteStreams}
          relayFrames={relayFrames}
          theme={theme}
          onExpandParticipant={(participant) => setExpandedMedia({ type: 'participant', participant })}
          onTeacherMute={(sid) => socketRef.current?.emit('teacher:mute-student', { targetSocketId: sid })}
          screenShareInfo={screenShareInfo}
          localScreenStream={localScreenStreamState}
          onExpandScreenShare={() => setExpandedMedia({ type: 'screen' })}
        />
      </div>

      <AnimatePresence>
        {toastMsg ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="toast-banner"
          >
            {toastMsg}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <TextEntryModal
        open={textModal.open}
        mode={textModal.mode}
        onClose={() => setTextModal((m) => ({ ...m, open: false }))}
        onConfirm={(val) => {
          const txt = val.trim();
          const bId = textModal.boardId || getActiveBoardId();
          setTextModal((m) => ({ ...m, open: false }));
          if (!txt) return;
          const stroke = {
            id: `${clientIdRef.current}-${textModal.mode}-${Date.now()}`,
            kind: textModal.mode,
            tool: textModal.mode,
            color,
            fill: textModal.mode === 'sticky' ? '#fef08a' : undefined,
            opacity,
            width: lineWidth,
            points: [textModal.anchor],
            text: txt,
            fontSize: 28,
            authorClientId: clientIdRef.current,
            createdAt: Date.now(),
          };
          ensureBoard(bId).strokes.push(stroke);
          renderBoardNow(bId);
          socketRef.current?.emit('board:stroke-commit', { boardId: bId, stroke });
        }}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        serverUrl={serverUrl}
        geminiApiKey={geminiApiKey}
        onSaveSettings={({ serverUrl: u, geminiApiKey: k }) => {
          localStorage.setItem('tb_server_url', u);
          localStorage.setItem('tb_gemini_key', k);
          setServerUrl(u);
          setGeminiApiKey(k);
        }}
      />

      <ScreenPickerModal
        open={screenPicker.open}
        sources={screenPicker.sources}
        onClose={() => setScreenPicker({ open: false, sources: [] })}
        onConfirm={async (sourceId, withAudio) => {
          setScreenPicker({ open: false, sources: [] });
          if (window.WindowsApp?.selectScreenSource) {
            await window.WindowsApp.selectScreenSource(sourceId, withAudio);
          }
          await startDisplayCapture(withAudio);
        }}
      />

      <PdfViewerModal
        pdfState={activePdf}
        onClose={() => {
          setActivePdf(null);
          socketRef.current?.emit('pdf:sync', { open: false });
        }}
        onPageChange={(nextPage) => {
          if (!activePdf) return;
          const updated = { ...activePdf, page: nextPage };
          setActivePdf(updated);
          socketRef.current?.emit('pdf:sync', {
            fileId: updated.fileId,
            fileName: updated.fileName,
            fileUrl: updated.url,
            page: nextPage,
            open: true,
            sharedBy: userName,
          });
        }}
        onStampPageToBoard={(dataUrl) => {
          stampImageDataUrlToBoard(dataUrl);
          setActivePdf(null);
          socketRef.current?.emit('pdf:sync', { open: false });
        }}
      />

      <ExpandedMediaModal
        media={expandedMedia}
        localStream={localStreamState}
        remoteStreams={remoteStreams}
        relayFrames={relayFrames}
        localScreenStream={localScreenStreamState}
        screenShareInfo={screenShareInfo}
        onClose={() => setExpandedMedia(null)}
      />

      <SideDrawer
        tab={drawerTab}
        onClose={() => setDrawerTab(null)}
        onSwitchTab={(t) => {
          if (t === 'chat') setUnreadChat(0);
          setDrawerTab(t);
        }}
        participants={participants}
        localRole={role}
        onToggleDrawPermission={(sid, allow) => {
          socketRef.current?.emit('teacher:toggle-student-draw', {
            boardId: 'teacher',
            targetSocketId: sid,
            allow,
          });
        }}
        onTeacherMute={(sid) => socketRef.current?.emit('teacher:mute-student', { targetSocketId: sid })}
        messages={messages}
        onSendChat={(text) => {
          socketRef.current?.emit('chat:send', { senderName: userName, text });
        }}
        files={sharedFiles}
        serverUrl={serverUrl}
        onUploadFiles={(fl) => uploadAndShareFiles(fl, true)}
        onOpenPdfFile={(f) => {
          const pdfObj = {
            fileId: f.id,
            fileName: f.name,
            fileUrl: f.fullUrl,
            page: 1,
            open: true,
            sharedBy: userName,
          };
          setActivePdf({ ...pdfObj, url: f.fullUrl });
          socketRef.current?.emit('pdf:sync', pdfObj);
        }}
        onImportImageUrlToCanvas={(url) => stampImageDataUrlToBoard(url)}
      />
    </div>
  );
}
