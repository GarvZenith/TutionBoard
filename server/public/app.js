/* TutionBoard Client — Smart Classroom, 9 Paint Brushes, Shapes, OCR, Screen Share & Micro-Interactions */
(() => {
  'use strict';

  const CLOUD_SERVER_URL = 'https://server-production-deed11e6.up.railway.app';
  const STORAGE_CLIENT_ID = 'tutionboard_client_id';
  const STORAGE_SERVER_URL = 'tutionboard_server_url_v2';
  const STORAGE_NAME = 'tutionboard_user_name';
  const STORAGE_SPEAK_LANG = 'tutionboard_speak_lang';
  const STORAGE_CAPTION_TARGET = 'tutionboard_caption_target_v2';
  const STORAGE_THEME = 'tutionboard_theme';
  const STORAGE_GEMINI_KEY = 'tutionboard_gemini_key';

  function getOrCreateClientId() {
    let id = localStorage.getItem(STORAGE_CLIENT_ID);
    if (!id) {
      id = 'cli_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem(STORAGE_CLIENT_ID, id);
    }
    return id;
  }

  function detectDefaultServerUrl() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('server')) return params.get('server').replace(/\/$/, '');
    if (window.NativeBridge && typeof window.NativeBridge.getServerUrl === 'function') {
      const nativeUrl = window.NativeBridge.getServerUrl();
      if (nativeUrl) return nativeUrl.replace(/\/$/, '');
    }
    const saved = localStorage.getItem(STORAGE_SERVER_URL);
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      if (!window.location.hostname.includes('androidplatform.net')) {
        return window.location.origin;
      }
    }
    return saved || CLOUD_SERVER_URL;
  }

  const state = {
    clientId: getOrCreateClientId(),
    serverUrl: detectDefaultServerUrl(),
    socket: null,
    roomCode: null,
    roomTitle: '',
    self: null,
    participants: [],
    boards: {},
    redoStacks: {}, // local optimistic redo per board
    clearedSnapshots: {}, // local optimistic clear recovery per board
    liveStrokes: new Map(),
    activeScreen: 'teacher',
    lastTouchedBoardId: 'teacher',
    selectedStudentBoardId: null,
    spotlightBoardId: null,
    splitMode: false,
    penLock: true,
    theme: localStorage.getItem(STORAGE_THEME) || 'dark',
    zoom: 1,
    tool: 'pen',
    brushType: 'brush',
    autoText: true,
    autoShape: true,
    color: '#f8fafc',
    secondaryColor: '#161922',
    lineWidth: 4,
    opacity: 1,
    micMuted: false,
    camOff: true,
    facingMode: 'user',
    handRaised: false,
    videoVisible: true,
    unreadChat: 0,
    localStream: null,
    peers: new Map(),
    pendingIce: new Map(),
    remoteStreams: new Map(),
    relayFrames: new Map(),
    relaySenderTimer: null,
    relayRequested: false,
    zoomedSocketId: null,

    screenSharing: false,
    screenStream: null,
    screenSenderTimer: null,
    activeRemoteScreenSocketId: null,
    lastRemoteScreenFrame: null,
    zoomedScreenActive: false,

    sttActive: false,
    speakLang: localStorage.getItem(STORAGE_SPEAK_LANG) || 'en-IN',
    captionTarget: localStorage.getItem(STORAGE_CAPTION_TARGET) || 'en',
    captionsVisible: false,
    lastCaption: null,
    webSpeechRec: null,

    geminiApiKey: localStorage.getItem(STORAGE_GEMINI_KEY) || '',
    pendingMagicBatch: [],
    pendingMagicBoardId: null,
    magicTimer: null,
    writeCursors: {},
    pendingTextPos: null,
    pendingTextMode: 'text',
  };

  const el = {
    lobbyView: document.getElementById('lobbyView'),
    classroomView: document.getElementById('classroomView'),
    skeletonHandoff: document.getElementById('skeletonHandoff'),
    serverUrlInput: document.getElementById('serverUrlInput'),
    connectServerBtn: document.getElementById('connectServerBtn'),
    serverStatusBadge: document.getElementById('serverStatusBadge'),
    lanHints: document.getElementById('lanHints'),
    createRoomForm: document.getElementById('createRoomForm'),
    joinRoomForm: document.getElementById('joinRoomForm'),
    startClassSubmitBtn: document.getElementById('startClassSubmitBtn'),
    joinClassSubmitBtn: document.getElementById('joinClassSubmitBtn'),
    teacherNameInput: document.getElementById('teacherNameInput'),
    classNameInput: document.getElementById('classNameInput'),
    customCodeInput: document.getElementById('customCodeInput'),
    studentNameInput: document.getElementById('studentNameInput'),
    joinCodeInput: document.getElementById('joinCodeInput'),
    joinWithMic: document.getElementById('joinWithMic'),
    joinWithCam: document.getElementById('joinWithCam'),
    lobbyError: document.getElementById('lobbyError'),

    fileMenuBtn: document.getElementById('fileMenuBtn'),
    editMenuBtn: document.getElementById('editMenuBtn'),
    viewMenuBtn: document.getElementById('viewMenuBtn'),
    headerMenuPopover: document.getElementById('headerMenuPopover'),
    headerMenuContent: document.getElementById('headerMenuContent'),
    roomCodeText: document.getElementById('roomCodeText'),
    copyCodeBtn: document.getElementById('copyCodeBtn'),
    participantCountPill: document.getElementById('participantCountPill'),
    tabTeacherBoard: document.getElementById('tabTeacherBoard'),
    tabStudentBoard: document.getElementById('tabStudentBoard'),
    boardGlideIndicator: document.getElementById('boardGlideIndicator'),
    studentTabLabel: document.getElementById('studentTabLabel'),
    headerSpotlightBtn: document.getElementById('headerSpotlightBtn'),
    peopleHeaderBtn: document.getElementById('peopleHeaderBtn'),
    langMenuBtn: document.getElementById('langMenuBtn'),
    langBadgeText: document.getElementById('langBadgeText'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    splitViewBtn: document.getElementById('splitViewBtn'),
    penLockBtn: document.getElementById('penLockBtn'),
    settingsBtn: document.getElementById('settingsBtn'),

    videoStrip: document.getElementById('videoStrip'),
    collapseVideoBtn: document.getElementById('collapseVideoBtn'),
    videoGrid: document.getElementById('videoGrid'),
    screenShareCard: document.getElementById('screenShareCard'),
    screenShareLabel: document.getElementById('screenShareLabel'),
    localScreenVideo: document.getElementById('localScreenVideo'),
    remoteScreenImg: document.getElementById('remoteScreenImg'),

    boardStage: document.getElementById('boardStage'),
    boardTrack: document.getElementById('boardTrack'),
    teacherCanvas: document.getElementById('teacherCanvas'),
    studentCanvas: document.getElementById('studentCanvas'),
    teacherDrawHint: document.getElementById('teacherDrawHint'),
    studentBoardTitle: document.getElementById('studentBoardTitle'),
    studentBoardHint: document.getElementById('studentBoardHint'),
    teacherStudentActions: document.getElementById('teacherStudentActions'),
    spotlightBoardBtn: document.getElementById('spotlightBoardBtn'),
    studentSelectorStrip: document.getElementById('studentSelectorStrip'),
    studentPills: document.getElementById('studentPills'),
    noStudentsOverlay: document.getElementById('noStudentsOverlay'),
    overlayRoomCode: document.getElementById('overlayRoomCode'),
    swipeToStudentBtn: document.getElementById('swipeToStudentBtn'),
    swipeToTeacherBtn: document.getElementById('swipeToTeacherBtn'),

    brushMenuBtn: document.getElementById('brushMenuBtn'),
    brushPopover: document.getElementById('brushPopover'),
    shapesMenuBtn: document.getElementById('shapesMenuBtn'),
    shapesPopover: document.getElementById('shapesPopover'),
    activeColorTrigger: document.getElementById('activeColorTrigger'),
    activeColorSwatch: document.getElementById('activeColorSwatch'),
    palettePopover: document.getElementById('palettePopover'),
    palPrimaryBox: document.getElementById('palPrimaryBox'),
    palSecondaryBox: document.getElementById('palSecondaryBox'),
    customColorWheel: document.getElementById('customColorWheel'),
    brushSizeSlider: document.getElementById('brushSizeSlider'),
    brushOpacitySlider: document.getElementById('brushOpacitySlider'),

    autoShapeBtn: document.getElementById('autoShapeBtn'),
    autoTextBtn: document.getElementById('autoTextBtn'),
    newLineBtn: document.getElementById('newLineBtn'),
    templateBtn: document.getElementById('templateBtn'),
    undoBtn: document.getElementById('undoBtn'),
    redoBtn: document.getElementById('redoBtn'),
    clearBtn: document.getElementById('clearBtn'),
    savePngBtn: document.getElementById('savePngBtn'),
    zoomOutBtn: document.getElementById('zoomOutBtn'),
    zoomInBtn: document.getElementById('zoomInBtn'),
    zoomLabel: document.getElementById('zoomLabel'),

    reactionLayer: document.getElementById('reactionLayer'),
    captionsBar: document.getElementById('captionsBar'),
    captionSpeakerName: document.getElementById('captionSpeakerName'),
    captionMainText: document.getElementById('captionMainText'),
    captionSubText: document.getElementById('captionSubText'),
    pinCaptionBtn: document.getElementById('pinCaptionBtn'),
    closeCaptionsBtn: document.getElementById('closeCaptionsBtn'),

    textInputOverlay: document.getElementById('textInputOverlay'),
    textInputTitle: document.getElementById('textInputTitle'),
    boardTextInput: document.getElementById('boardTextInput'),
    cancelBoardTextBtn: document.getElementById('cancelBoardTextBtn'),
    applyBoardTextBtn: document.getElementById('applyBoardTextBtn'),

    sideDrawer: document.getElementById('sideDrawer'),
    drawerTabPeople: document.getElementById('drawerTabPeople'),
    drawerTabChat: document.getElementById('drawerTabChat'),
    drawerGlideIndicator: document.getElementById('drawerGlideIndicator'),
    closeDrawerBtn: document.getElementById('closeDrawerBtn'),
    drawerPeopleBody: document.getElementById('drawerPeopleBody'),
    drawerChatBody: document.getElementById('drawerChatBody'),
    participantsList: document.getElementById('participantsList'),
    chatMessages: document.getElementById('chatMessages'),
    chatForm: document.getElementById('chatForm'),
    chatInput: document.getElementById('chatInput'),

    micBtn: document.getElementById('micBtn'),
    camBtn: document.getElementById('camBtn'),
    flipCamBtn: document.getElementById('flipCamBtn'),
    screenShareBtn: document.getElementById('screenShareBtn'),
    leaveBtn: document.getElementById('leaveBtn'),
    sttBtn: document.getElementById('sttBtn'),
    ccToggleBtn: document.getElementById('ccToggleBtn'),
    heartBtn: document.getElementById('heartBtn'),
    handBtn: document.getElementById('handBtn'),
    toggleVideoBtn: document.getElementById('toggleVideoBtn'),
    chatBtn: document.getElementById('chatBtn'),
    chatUnread: document.getElementById('chatUnread'),

    langModal: document.getElementById('langModal'),
    closeLangModalBtn: document.getElementById('closeLangModalBtn'),
    speakLangSelect: document.getElementById('speakLangSelect'),
    captionTargetSelect: document.getElementById('captionTargetSelect'),
    saveLangBtn: document.getElementById('saveLangBtn'),

    settingsModal: document.getElementById('settingsModal'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    geminiApiKeyInput: document.getElementById('geminiApiKeyInput'),
    saveSettingsBtn: document.getElementById('saveSettingsBtn'),

    videoZoomModal: document.getElementById('videoZoomModal'),
    videoZoomName: document.getElementById('videoZoomName'),
    videoZoomStage: document.getElementById('videoZoomStage'),
    closeVideoZoomBtn: document.getElementById('closeVideoZoomBtn'),
    remoteAudioContainer: document.getElementById('remoteAudioContainer'),
    toastBanner: document.getElementById('toastBanner'),
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toastBanner.textContent = msg;
    el.toastBanner.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toastBanner.classList.add('hidden'), 2400);
  }

  function showLobbyError(msg) {
    if (!msg) {
      el.lobbyError.classList.add('hidden');
      return;
    }
    el.lobbyError.textContent = msg;
    el.lobbyError.classList.remove('hidden');
  }

  // ---------- MICRO-INTERACTIONS ----------
  function showSkeletonHandoff() {
    el.skeletonHandoff.classList.remove('hidden');
    el.skeletonHandoff.classList.add('active');
  }

  function hideSkeletonHandoff() {
    el.skeletonHandoff.classList.remove('active');
    setTimeout(() => el.skeletonHandoff.classList.add('hidden'), 180);
  }

  function updateGlideIndicator(container, indicator, activeBtn) {
    if (!container || !indicator || !activeBtn) return;
    const cRect = container.getBoundingClientRect();
    const bRect = activeBtn.getBoundingClientRect();
    if (bRect.width === 0) return;
    indicator.style.width = `${bRect.width}px`;
    indicator.style.transform = `translateX(${bRect.left - cRect.left - 3}px)`;
  }

  function triggerToggleSquash(btn) {
    if (!btn) return;
    btn.classList.remove('squashing');
    void btn.offsetWidth;
    btn.classList.add('squashing');
  }

  function setButtonProgress(btn, mode) {
    if (!btn) return;
    btn.classList.remove('is-loading', 'is-done');
    if (mode === 'loading') btn.classList.add('is-loading');
    if (mode === 'done') {
      btn.classList.add('is-done');
      setTimeout(() => btn.classList.remove('is-done'), 900);
    }
  }

  function setOriginFromTrigger(menuEl, triggerEl) {
    if (!menuEl || !triggerEl) return;
    const t = triggerEl.getBoundingClientRect();
    const m = menuEl.getBoundingClientRect();
    const ox = Math.max(0, Math.min(100, ((t.left + t.width / 2 - m.left) / Math.max(1, m.width)) * 100));
    const oy = Math.max(0, Math.min(100, ((t.top + t.height / 2 - m.top) / Math.max(1, m.height)) * 100));
    menuEl.style.setProperty('--origin-x', `${ox}%`);
    menuEl.style.setProperty('--origin-y', `${oy}%`);
  }

  function closeAllPopovers(except = null) {
    [el.brushPopover, el.shapesPopover, el.palettePopover, el.headerMenuPopover].forEach((p) => {
      if (p && p !== except) p.classList.add('hidden');
    });
  }

  function initMagneticAndTilt() {
    document.querySelectorAll('.magnetic-btn').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        const dx = ((e.clientX - r.left) / r.width - 0.5) * 8;
        const dy = ((e.clientY - r.top) / r.height - 0.5) * 6;
        btn.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.transform = '';
      });
    });

    document.querySelectorAll('.velocity-card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const rx = ((e.clientY - r.top) / r.height - 0.5) * -5;
        const ry = ((e.clientX - r.left) / r.width - 0.5) * 5;
        card.style.transform = `perspective(700px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      });
      card.addEventListener('pointerleave', () => {
        card.style.transform = '';
      });
    });
  }

  function spawnLiquidHeart(senderName) {
    const heart = document.createElement('div');
    heart.className = 'floating-heart';
    heart.style.left = `${15 + Math.random() * 70}%`;
    heart.textContent = senderName ? `❤️ ${senderName}` : '❤️';
    el.reactionLayer.appendChild(heart);
    setTimeout(() => heart.remove(), 1850);
  }

  // ---------- THEME & COLORS ----------
  function applyTheme(theme) {
    state.theme = theme;
    localStorage.setItem(STORAGE_THEME, theme);
    document.body.classList.toggle('theme-light', theme === 'light');
    document.body.classList.toggle('theme-dark', theme !== 'light');
    el.themeToggleBtn.textContent = theme === 'light' ? '🌙 Dark' : '☀️ Light';

    if (theme === 'light' && state.color === '#f8fafc') {
      selectColor('#000000');
    } else if (theme === 'dark' && state.color === '#000000') {
      selectColor('#f8fafc');
    }
    state.secondaryColor = theme === 'light' ? '#ffffff' : '#161922';
    updatePaletteSwatchesUI();
    renderBothCanvases();
  }

  function updatePaletteSwatchesUI() {
    el.activeColorSwatch.style.background = state.color;
    el.palPrimaryBox.style.background = state.color;
    el.palSecondaryBox.style.background = state.secondaryColor;
    document.querySelectorAll('.color-dot, .pal-dot').forEach((d) => {
      d.classList.toggle('active', d.dataset.color?.toLowerCase() === state.color.toLowerCase());
    });
  }

  function selectColor(color) {
    state.color = color;
    if (state.tool === 'eraser' || state.tool === 'picker') {
      selectTool('pen');
    }
    updatePaletteSwatchesUI();
  }

  function selectTool(tool) {
    state.tool = tool;
    document.querySelectorAll('.ftool-btn[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
    document.querySelectorAll('.shape-tile[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  }

  function updateLangBadge() {
    const map = { hinglish: 'Hinglish', en: 'EN', hi: 'HI', original: 'ORIG' };
    el.langBadgeText.textContent = map[state.captionTarget] || 'EN';
  }

  // ---------- SERVER CONNECTION ----------
  async function checkServerHealth(url) {
    const cleanUrl = (url || '').trim().replace(/\/$/, '');
    if (!cleanUrl) return;
    state.serverUrl = cleanUrl;
    localStorage.setItem(STORAGE_SERVER_URL, cleanUrl);
    if (window.NativeBridge && typeof window.NativeBridge.saveServerUrl === 'function') {
      window.NativeBridge.saveServerUrl(cleanUrl);
    }

    el.serverStatusBadge.className = 'status-pill status-idle';
    el.serverStatusBadge.textContent = 'Connecting...';

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6500);
      const resp = await fetch(`${cleanUrl}/api/info`, { mode: 'cors', signal: controller.signal });
      clearTimeout(timeout);
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      el.serverStatusBadge.className = 'status-pill status-ok';
      el.serverStatusBadge.textContent = 'Connected ✓';
      initSocket(cleanUrl);
    } catch {
      el.serverStatusBadge.className = 'status-pill status-err';
      el.serverStatusBadge.textContent = 'Offline / Unreachable';
    }
  }

  function initSocket(url) {
    if (state.socket) {
      state.socket.disconnect();
      state.socket = null;
    }
    const socket = window.io(url, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 12,
    });
    state.socket = socket;

    socket.on('connect', () => {
      el.serverStatusBadge.className = 'status-pill status-ok';
      el.serverStatusBadge.textContent = 'Connected ✓';
    });

    socket.on('disconnect', () => {
      el.serverStatusBadge.className = 'status-pill status-err';
      el.serverStatusBadge.textContent = 'Disconnected';
      if (state.roomCode) showToast('Connection lost — reconnecting...');
    });

    socket.on('room:participant-joined', ({ participant, board, participants }) => {
      state.participants = participants;
      if (board && board.boardId) state.boards[board.boardId] = board;
      if (state.self?.role === 'teacher' && participant.role === 'student' && !state.selectedStudentBoardId) {
        state.selectedStudentBoardId = board?.boardId || `student:${participant.clientId}`;
      }
      refreshParticipantsUI();
      renderBothCanvases();
      showToast(`${participant.name} joined`);
      maybeInitiatePeer(participant.socketId);
    });

    socket.on('room:participant-left', ({ socketId, name, participants }) => {
      state.participants = participants;
      if (state.activeRemoteScreenSocketId === socketId) {
        state.activeRemoteScreenSocketId = null;
        state.lastRemoteScreenFrame = null;
        updateScreenShareCardVisibility();
      }
      closePeer(socketId);
      refreshParticipantsUI();
      renderBothCanvases();
      showToast(`${name} left`);
    });

    socket.on('room:participants-updated', ({ participants }) => {
      state.participants = participants;
      const updatedSelf = participants.find((p) => p.socketId === state.socket.id);
      if (updatedSelf) state.self = updatedSelf;

      if (participants.some((p) => !p.camOff) && !state.videoVisible) {
        state.videoVisible = true;
        el.videoStrip.classList.remove('hidden');
        updateMediaButtons();
        setTimeout(resizeCanvases, 60);
      }
      const activeSharer = participants.find((p) => p.screenSharing);
      if (!activeSharer && !state.screenSharing) {
        state.activeRemoteScreenSocketId = null;
        state.lastRemoteScreenFrame = null;
        updateScreenShareCardVisibility();
      }
      refreshParticipantsUI();
    });

    socket.on('room:spotlight', ({ spotlightBoardId }) => {
      state.spotlightBoardId = spotlightBoardId;
      refreshParticipantsUI();
      if (spotlightBoardId) {
        const owner = state.boards[spotlightBoardId]?.ownerName || 'Student';
        showToast(`Spotlight: ${owner}'s board`);
      }
    });

    socket.on('media:force-mute', () => {
      setMicMuted(true);
      showToast('Teacher muted your microphone');
    });

    socket.on('board:stroke-live', (data) => {
      const { strokeId, boardId, tool, brushType, opacity, seed, color, width, points } = data;
      if (!boardId || !strokeId) return;
      let existing = state.liveStrokes.get(strokeId);
      if (!existing) {
        existing = { boardId, tool, brushType, opacity, seed, color, width, points: [] };
        state.liveStrokes.set(strokeId, existing);
      }
      if (Array.isArray(points)) existing.points.push(...points);
      markBoardActive(boardId);
      renderBoardIfVisible(boardId);
    });

    socket.on('board:stroke-commit', ({ boardId, stroke }) => {
      if (!boardId || !stroke) return;
      if (stroke.id) state.liveStrokes.delete(stroke.id);
      ensureBoard(boardId);
      state.boards[boardId].strokes.push(stroke);
      markBoardActive(boardId);
      renderBoardIfVisible(boardId);
    });

    socket.on('board:sync', ({ boardId, template, strokes }) => {
      ensureBoard(boardId);
      if (template) state.boards[boardId].template = template;
      state.boards[boardId].strokes = strokes || [];
      if (!strokes || strokes.length === 0) {
        delete state.writeCursors[boardId];
      }
      renderBoardIfVisible(boardId);
    });

    socket.on('board:template', ({ boardId, template }) => {
      ensureBoard(boardId);
      state.boards[boardId].template = template;
      renderBoardIfVisible(boardId);
      updateTemplateButtonLabel();
    });

    socket.on('board:reaction', ({ senderName }) => {
      spawnLiquidHeart(senderName);
    });

    socket.on('chat:message', (msg) => {
      appendChatMessage(msg);
      if (el.sideDrawer.classList.contains('hidden') || el.drawerChatBody.classList.contains('hidden')) {
        state.unreadChat += 1;
        el.chatUnread.textContent = String(state.unreadChat);
        el.chatUnread.classList.remove('hidden');
      }
    });

    socket.on('caption:broadcast', (caption) => {
      state.lastCaption = caption;
      if (!state.captionsVisible) {
        state.captionsVisible = true;
        el.captionsBar.classList.remove('hidden');
        el.ccToggleBtn.classList.add('active');
      }
      renderCaptionOverlay(caption);
    });

    socket.on('media:screen-frame', ({ fromSocketId, fromName, frame }) => {
      if (!frame || state.screenSharing) return;
      state.activeRemoteScreenSocketId = fromSocketId;
      state.lastRemoteScreenFrame = frame;
      el.screenShareLabel.textContent = `🖥️ ${fromName || 'Screen'}`;
      el.localScreenVideo.classList.add('hidden');
      el.remoteScreenImg.classList.remove('hidden');
      el.remoteScreenImg.src = frame;
      el.screenShareCard.classList.remove('hidden');
      if (state.zoomedScreenActive) {
        const zImg = el.videoZoomStage.querySelector('img');
        if (zImg) zImg.src = frame;
      }
    });

    socket.on('webrtc:offer', async ({ fromSocketId, sdp }) => {
      try {
        const pc = getOrCreatePeer(fromSocketId);
        if (pc.signalingState !== 'stable') {
          const isPolite = state.socket.id > fromSocketId;
          if (!isPolite) return;
          await pc.setLocalDescription({ type: 'rollback' });
        }
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushPendingIce(fromSocketId, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { targetSocketId: fromSocketId, sdp: pc.localDescription });
      } catch (err) {
        console.warn('WebRTC offer error', err);
      }
    });

    socket.on('webrtc:answer', async ({ fromSocketId, sdp }) => {
      const pc = state.peers.get(fromSocketId);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushPendingIce(fromSocketId, pc);
      } catch (err) {
        console.warn('WebRTC answer error', err);
      }
    });

    socket.on('webrtc:ice', async ({ fromSocketId, candidate }) => {
      const pc = state.peers.get(fromSocketId);
      if (!pc || !candidate) return;
      try {
        if (pc.remoteDescription && pc.remoteDescription.type) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          const q = state.pendingIce.get(fromSocketId) || [];
          q.push(candidate);
          state.pendingIce.set(fromSocketId, q);
        }
      } catch (err) {
        console.warn('WebRTC ICE error', err);
      }
    });

    socket.on('media:request-relay', () => {
      state.relayRequested = true;
      if (!state.camOff) startRelaySender();
    });

    socket.on('media:video-frame', ({ fromSocketId, frame }) => {
      if (!fromSocketId || !frame) return;
      state.relayFrames.set(fromSocketId, frame);
      const existingImg = document.querySelector(`img.relay-img[data-socket-id="${fromSocketId}"]`);
      if (existingImg) {
        existingImg.src = frame;
      } else {
        renderVideoGrid();
      }
      if (state.zoomedSocketId === fromSocketId) {
        const zoomImg = el.videoZoomStage.querySelector('img.relay-img');
        if (zoomImg) zoomImg.src = frame;
      }
    });
  }

  function updateScreenShareCardVisibility() {
    const active = state.screenSharing || Boolean(state.activeRemoteScreenSocketId);
    el.screenShareCard.classList.toggle('hidden', !active);
  }

  function renderCaptionOverlay(caption) {
    if (!caption) return;
    const target = state.captionTarget;
    const display =
      target === 'en'
        ? caption.en || caption.original
        : target === 'hi'
          ? caption.hi || caption.original
          : target === 'hinglish'
            ? caption.hinglish || caption.original
            : caption.original;

    el.captionSpeakerName.textContent = `${caption.speakerName}`;
    el.captionMainText.textContent = display;
    if (display !== caption.original) {
      el.captionSubText.textContent = `Original: ${caption.original}`;
      el.captionSubText.classList.remove('hidden');
    } else {
      el.captionSubText.classList.add('hidden');
    }
  }

  function ensureBoard(boardId) {
    if (!state.boards[boardId]) {
      state.boards[boardId] = {
        boardId,
        ownerName: '',
        template: state.theme === 'dark' ? 'dots' : 'ruled',
        strokes: [],
      };
    }
  }

  const activeBoardTimers = new Map();
  function markBoardActive(boardId) {
    const dot = document.querySelector(`[data-active-board="${boardId}"]`);
    if (dot) {
      dot.classList.remove('hidden');
      clearTimeout(activeBoardTimers.get(boardId));
      activeBoardTimers.set(boardId, setTimeout(() => dot.classList.add('hidden'), 2000));
    }
  }

  // ---------- WEBRTC MEDIA & CAMERA RELAY ----------
  const RTC_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  };

  const TRANSPARENT_POSTER =
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  async function initLocalMedia(withMic, withCam) {
    state.micMuted = !withMic;
    state.camOff = !withCam;
    updateMediaButtons();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Mic/Camera unavailable — Whiteboard active');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: withCam ? { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: state.facingMode } : false,
      });
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !state.micMuted;
      });
      state.localStream = stream;
      renderVideoGrid();
    } catch {
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        audioOnly.getAudioTracks().forEach((t) => {
          t.enabled = !state.micMuted;
        });
        state.localStream = audioOnly;
        state.camOff = true;
        updateMediaButtons();
        renderVideoGrid();
      } catch {
        state.micMuted = true;
        state.camOff = true;
        updateMediaButtons();
      }
    }
  }

  async function flushPendingIce(remoteSocketId, pc) {
    const queued = state.pendingIce.get(remoteSocketId);
    if (!queued || queued.length === 0) return;
    state.pendingIce.delete(remoteSocketId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('Queued ICE error', err);
      }
    }
  }

  function startRelaySender() {
    if (state.relaySenderTimer) return;
    const capCanvas = document.createElement('canvas');
    capCanvas.width = 320;
    capCanvas.height = 180;
    const capCtx = capCanvas.getContext('2d');
    const hiddenVideo = document.createElement('video');
    hiddenVideo.muted = true;
    hiddenVideo.playsInline = true;
    hiddenVideo.autoplay = true;

    state.relaySenderTimer = setInterval(() => {
      if (state.camOff || !state.localStream || !state.socket || !state.roomCode) {
        stopRelaySender();
        return;
      }
      const vTrack = state.localStream.getVideoTracks()[0];
      if (!vTrack || vTrack.readyState !== 'live') return;
      if (hiddenVideo.srcObject !== state.localStream) {
        hiddenVideo.srcObject = state.localStream;
        hiddenVideo.play().catch(() => {});
      }
      if (hiddenVideo.videoWidth > 0 && hiddenVideo.videoHeight > 0) {
        capCtx.drawImage(hiddenVideo, 0, 0, capCanvas.width, capCanvas.height);
        const frame = capCanvas.toDataURL('image/jpeg', 0.55);
        state.socket.emit('media:video-frame', { frame });
      }
    }, 125);
  }

  function stopRelaySender() {
    if (state.relaySenderTimer) {
      clearInterval(state.relaySenderTimer);
      state.relaySenderTimer = null;
    }
  }

  function getOrCreatePeer(remoteSocketId) {
    if (state.peers.has(remoteSocketId)) return state.peers.get(remoteSocketId);

    const pc = new RTCPeerConnection(RTC_CONFIG);
    state.peers.set(remoteSocketId, pc);

    if (state.localStream) {
      for (const track of state.localStream.getTracks()) {
        pc.addTrack(track, state.localStream);
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && state.socket) {
        state.socket.emit('webrtc:ice', { targetSocketId: remoteSocketId, candidate: event.candidate });
      }
    };

    pc.ontrack = (event) => {
      let stream = event.streams && event.streams[0];
      if (!stream) {
        stream = state.remoteStreams.get(remoteSocketId) || new MediaStream();
        if (!stream.getTracks().some((t) => t.id === event.track.id)) {
          stream.addTrack(event.track);
        }
      }
      state.remoteStreams.set(remoteSocketId, stream);
      event.track.onunmute = () => renderVideoGrid();
      renderVideoGrid();
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
        if (state.socket && state.roomCode) state.socket.emit('media:request-relay');
      }
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        renderVideoGrid();
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        if (state.socket && state.roomCode) state.socket.emit('media:request-relay');
      } else if (pc.connectionState === 'closed') {
        closePeer(remoteSocketId);
      }
    };

    return pc;
  }

  async function maybeInitiatePeer(remoteSocketId) {
    if (!state.socket || remoteSocketId === state.socket.id) return;
    if (state.socket.id < remoteSocketId) {
      const pc = getOrCreatePeer(remoteSocketId);
      try {
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
        await pc.setLocalDescription(offer);
        state.socket.emit('webrtc:offer', { targetSocketId: remoteSocketId, sdp: pc.localDescription });
      } catch (err) {
        console.warn('Create offer failed', err);
      }
    }
  }

  function closePeer(remoteSocketId) {
    const pc = state.peers.get(remoteSocketId);
    if (pc) {
      pc.close();
      state.peers.delete(remoteSocketId);
    }
    state.pendingIce.delete(remoteSocketId);
    state.remoteStreams.delete(remoteSocketId);
    state.relayFrames.delete(remoteSocketId);
    renderVideoGrid();
  }

  function closeAllPeers() {
    stopRelaySender();
    stopScreenShare();
    stopSTT();
    state.relayRequested = false;
    for (const socketId of Array.from(state.peers.keys())) {
      closePeer(socketId);
    }
    if (state.localStream) {
      state.localStream.getTracks().forEach((t) => t.stop());
      state.localStream = null;
    }
  }

  function setMicMuted(muted) {
    state.micMuted = muted;
    if (state.localStream) {
      state.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
    updateMediaButtons();
    if (state.socket && state.roomCode) state.socket.emit('media:state', { micMuted: state.micMuted });
  }

  async function startCameraWithFacing(facingMode) {
    const camStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode },
    });
    const videoTrack = camStream.getVideoTracks()[0];

    if (!state.localStream) {
      state.localStream = new MediaStream([videoTrack]);
    } else {
      state.localStream.getVideoTracks().forEach((old) => {
        old.stop();
        state.localStream.removeTrack(old);
      });
      state.localStream.addTrack(videoTrack);
    }

    for (const [remoteId, pc] of state.peers.entries()) {
      const videoSender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(videoTrack);
      } else {
        pc.addTrack(videoTrack, state.localStream);
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
        await pc.setLocalDescription(offer);
        state.socket.emit('webrtc:offer', { targetSocketId: remoteId, sdp: pc.localDescription });
      }
    }
  }

  async function toggleCamera() {
    triggerToggleSquash(el.camBtn);
    if (!state.camOff) {
      stopRelaySender();
      if (state.localStream) {
        state.localStream.getVideoTracks().forEach((t) => {
          t.stop();
          state.localStream.removeTrack(t);
        });
      }
      for (const pc of state.peers.values()) {
        const videoSender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
        if (videoSender) videoSender.replaceTrack(null).catch(() => {});
      }
      state.camOff = true;
      updateMediaButtons();
      renderVideoGrid();
      if (state.socket && state.roomCode) state.socket.emit('media:state', { camOff: true });
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Camera unavailable');
      return;
    }

    try {
      await startCameraWithFacing(state.facingMode);
      state.camOff = false;
      state.videoVisible = true;
      el.videoStrip.classList.remove('hidden');
      updateMediaButtons();
      renderVideoGrid();
      if (state.socket && state.roomCode) state.socket.emit('media:state', { camOff: false });
      setTimeout(() => {
        if (state.camOff) return;
        const anyPeerUnconnected = Array.from(state.peers.values()).some(
          (pc) => !['connected', 'completed'].includes(pc.iceConnectionState)
        );
        if (state.relayRequested || anyPeerUnconnected) startRelaySender();
      }, 3500);
    } catch {
      showToast('Could not open camera');
    }
  }

  async function flipCamera() {
    if (state.camOff || !navigator.mediaDevices) return;
    const nextFacing = state.facingMode === 'user' ? 'environment' : 'user';
    try {
      await startCameraWithFacing(nextFacing);
      state.facingMode = nextFacing;
      renderVideoGrid();
      showToast(nextFacing === 'environment' ? 'Back Camera ON' : 'Front Camera ON');
    } catch {
      showToast('Could not switch camera');
    }
  }

  // ---------- SCREEN SHARE IN RIGHT SIDEBAR (CAMERA STAYS ON!) ----------
  async function toggleScreenShare() {
    triggerToggleSquash(el.screenShareBtn);
    if (state.screenSharing) {
      stopScreenShare();
      return;
    }

    if (window.NativeBridge && typeof window.NativeBridge.startScreenShare === 'function') {
      window.NativeBridge.startScreenShare();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      showToast('Screen share is not supported here');
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 10 } },
        audio: false,
      });
      state.screenStream = displayStream;
      state.screenSharing = true;
      state.videoVisible = true;
      el.videoStrip.classList.remove('hidden');
      updateMediaButtons();

      el.screenShareLabel.textContent = '🖥️ Your Screen';
      el.remoteScreenImg.classList.add('hidden');
      el.localScreenVideo.classList.remove('hidden');
      el.localScreenVideo.srcObject = displayStream;
      el.localScreenVideo.play().catch(() => {});
      updateScreenShareCardVisibility();

      if (state.socket && state.roomCode) {
        state.socket.emit('media:state', { screenSharing: true });
      }

      const capCanvas = document.createElement('canvas');
      const capCtx = capCanvas.getContext('2d');
      state.screenSenderTimer = setInterval(() => {
        if (!state.screenSharing || !state.socket || !state.roomCode) return;
        const vw = el.localScreenVideo.videoWidth;
        const vh = el.localScreenVideo.videoHeight;
        if (vw > 0 && vh > 0) {
          const scale = Math.min(1, 1024 / vw);
          capCanvas.width = Math.round(vw * scale);
          capCanvas.height = Math.round(vh * scale);
          capCtx.drawImage(el.localScreenVideo, 0, 0, capCanvas.width, capCanvas.height);
          const frame = capCanvas.toDataURL('image/jpeg', 0.62);
          state.socket.emit('media:screen-frame', { frame });
        }
      }, 180);

      displayStream.getVideoTracks()[0].onended = () => stopScreenShare();
      showToast('Screen shared in right panel (Click card to expand)');
    } catch {
      showToast('Screen share cancelled');
    }
  }

  function stopScreenShare() {
    if (state.screenSenderTimer) {
      clearInterval(state.screenSenderTimer);
      state.screenSenderTimer = null;
    }
    if (state.screenStream) {
      state.screenStream.getTracks().forEach((t) => t.stop());
      state.screenStream = null;
    }
    if (window.NativeBridge && typeof window.NativeBridge.stopScreenShare === 'function') {
      try {
        window.NativeBridge.stopScreenShare();
      } catch {
        // ignore
      }
    }
    const wasSharing = state.screenSharing;
    state.screenSharing = false;
    el.localScreenVideo.srcObject = null;
    updateScreenShareCardVisibility();
    updateMediaButtons();
    if (wasSharing && state.socket && state.roomCode) {
      state.socket.emit('media:state', { screenSharing: false });
    }
  }

  window.onNativeScreenShareState = (active) => {
    state.screenSharing = Boolean(active);
    updateMediaButtons();
    if (state.screenSharing) {
      state.videoVisible = true;
      el.videoStrip.classList.remove('hidden');
      el.screenShareLabel.textContent = '🖥️ Your Screen';
      el.localScreenVideo.classList.add('hidden');
      el.remoteScreenImg.classList.remove('hidden');
      updateScreenShareCardVisibility();
      if (state.socket && state.roomCode) state.socket.emit('media:state', { screenSharing: true });
      showToast('Screen share started (Camera stays ON)');
    } else {
      updateScreenShareCardVisibility();
      if (state.socket && state.roomCode) state.socket.emit('media:state', { screenSharing: false });
    }
  };

  window.onNativeScreenFrame = (dataUrl) => {
    if (!state.screenSharing || !dataUrl) return;
    el.remoteScreenImg.src = dataUrl;
    if (state.zoomedScreenActive) {
      const zImg = el.videoZoomStage.querySelector('img');
      if (zImg) zImg.src = dataUrl;
    }
    if (state.socket && state.roomCode) {
      state.socket.emit('media:screen-frame', { frame: dataUrl });
    }
  };

  function openExpandedScreenShare() {
    state.zoomedScreenActive = true;
    state.zoomedSocketId = null;
    el.videoZoomName.textContent = el.screenShareLabel.textContent || 'Shared Screen';
    el.videoZoomStage.innerHTML = '';

    if (state.screenSharing && state.screenStream) {
      const v = document.createElement('video');
      v.autoplay = true;
      v.playsInline = true;
      v.muted = true;
      v.srcObject = state.screenStream;
      v.play().catch(() => {});
      el.videoZoomStage.appendChild(v);
    } else {
      const img = document.createElement('img');
      img.src = el.remoteScreenImg.src || state.lastRemoteScreenFrame || '';
      el.videoZoomStage.appendChild(img);
    }
    el.videoZoomModal.classList.remove('hidden');
  }

  // ---------- SPEECH TO TEXT ----------
  function emitCaption(text, isFinal) {
    if (!text || !state.socket || !state.roomCode) return;
    state.socket.emit('caption:send', {
      text,
      sourceLang: state.speakLang,
      isFinal: Boolean(isFinal),
      apiKey: state.geminiApiKey,
    });
  }

  window.onNativeSpeechResult = (text, isFinal) => {
    if (text) emitCaption(text, isFinal);
  };

  window.onNativeSpeechError = (errMsg) => {
    if (state.sttActive) showToast('Speech mic: ' + errMsg);
  };

  function toggleSTT() {
    triggerToggleSquash(el.sttBtn);
    if (state.sttActive) {
      stopSTT();
      return;
    }

    state.sttActive = true;
    state.captionsVisible = true;
    el.captionsBar.classList.remove('hidden');
    el.ccToggleBtn.classList.add('active');
    updateMediaButtons();

    if (window.NativeBridge && typeof window.NativeBridge.startSpeech === 'function') {
      window.NativeBridge.startSpeech(state.speakLang);
      showToast(`Live Speech ON (${state.speakLang})`);
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = state.speakLang;
      rec.onresult = (event) => {
        const latest = event.results[event.results.length - 1];
        if (latest && latest[0]) emitCaption(latest[0].transcript, latest.isFinal);
      };
      rec.onerror = () => {
        if (state.sttActive) {
          showToast('Speech API unavailable — type caption instead');
          stopSTT();
        }
      };
      rec.onend = () => {
        if (state.sttActive) {
          try { rec.start(); } catch { stopSTT(); }
        }
      };
      state.webSpeechRec = rec;
      try {
        rec.start();
        showToast(`Live Speech ON (${state.speakLang})`);
      } catch {
        stopSTT();
      }
      return;
    }

    stopSTT();
    openTextModal('speech-caption');
  }

  function stopSTT() {
    state.sttActive = false;
    updateMediaButtons();
    if (window.NativeBridge && typeof window.NativeBridge.stopSpeech === 'function') {
      try { window.NativeBridge.stopSpeech(); } catch {}
    }
    if (state.webSpeechRec) {
      try {
        state.webSpeechRec.onend = null;
        state.webSpeechRec.stop();
      } catch {}
      state.webSpeechRec = null;
    }
  }

  function updateMediaButtons() {
    el.micBtn.textContent = state.micMuted ? '🔇 Mic' : '🎙️ Mic';
    el.micBtn.classList.toggle('off', state.micMuted);

    el.camBtn.textContent = state.camOff ? '📷 Cam' : '📹 Cam';
    el.camBtn.classList.toggle('off', state.camOff);

    el.flipCamBtn.classList.toggle('hidden', state.camOff);
    el.screenShareBtn.classList.toggle('active', state.screenSharing);
    el.screenShareBtn.textContent = state.screenSharing ? '🛑 Stop' : '🖥️ Share';

    el.sttBtn.classList.toggle('active', state.sttActive);
    el.sttBtn.textContent = state.sttActive ? '🔴 Live' : '🎤 Live Text';

    el.handBtn.classList.toggle('active-hand', state.handRaised);
    el.toggleVideoBtn.classList.toggle('active', state.videoVisible);
  }

  function openVideoZoom(participant) {
    state.zoomedScreenActive = false;
    state.zoomedSocketId = participant.socketId;
    el.videoZoomName.textContent = `${participant.name}${participant.role === 'teacher' ? ' (Sir)' : ''}`;
    el.videoZoomStage.innerHTML = '';
    const isSelf = state.socket && participant.socketId === state.socket.id;
    const stream = isSelf ? state.localStream : state.remoteStreams.get(participant.socketId);
    const relayFrame = !isSelf ? state.relayFrames.get(participant.socketId) : null;
    const hasVideo = stream && stream.getVideoTracks().some((t) => t.readyState === 'live');
    const pc = !isSelf ? state.peers.get(participant.socketId) : null;
    const iceOk = isSelf || (pc && ['connected', 'completed'].includes(pc.iceConnectionState));

    if (hasVideo && iceOk && !participant.camOff) {
      const v = document.createElement('video');
      v.autoplay = true;
      v.playsInline = true;
      v.muted = true;
      v.poster = TRANSPARENT_POSTER;
      v.srcObject = stream;
      v.play().catch(() => {});
      el.videoZoomStage.appendChild(v);
    } else if (relayFrame && !participant.camOff) {
      const img = document.createElement('img');
      img.className = 'relay-img';
      img.src = relayFrame;
      el.videoZoomStage.appendChild(img);
    } else {
      const msg = document.createElement('div');
      msg.style.color = '#94a3b8';
      msg.textContent = 'Camera Off';
      el.videoZoomStage.appendChild(msg);
    }
    el.videoZoomModal.classList.remove('hidden');
  }

  function renderVideoGrid() {
    el.videoGrid.innerHTML = '';
    el.remoteAudioContainer.innerHTML = '';

    for (const p of state.participants) {
      const isSelf = state.socket && p.socketId === state.socket.id;
      const stream = isSelf ? state.localStream : state.remoteStreams.get(p.socketId);
      const relayFrame = !isSelf ? state.relayFrames.get(p.socketId) : null;

      if (!isSelf && stream) {
        const audio = document.createElement('audio');
        audio.autoplay = true;
        audio.srcObject = stream;
        audio.play().catch(() => {});
        el.remoteAudioContainer.appendChild(audio);
      }

      const tile = document.createElement('div');
      tile.className = `video-tile velocity-card ${p.role === 'teacher' ? 'teacher-tile' : ''}`;
      tile.title = 'Click to expand';
      tile.addEventListener('click', () => openVideoZoom(p));

      const hasVideo = stream && stream.getVideoTracks().some((t) => t.readyState === 'live');
      const pc = !isSelf ? state.peers.get(p.socketId) : null;
      const iceConnected = isSelf || (pc && ['connected', 'completed'].includes(pc.iceConnectionState));

      if (hasVideo && !p.camOff && (iceConnected || !relayFrame)) {
        const video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;
        video.controls = false;
        video.poster = TRANSPARENT_POSTER;
        video.setAttribute('playsinline', '');
        video.setAttribute('muted', '');
        video.setAttribute('autoplay', '');
        video.srcObject = stream;
        video.onloadedmetadata = () => video.play().catch(() => {});
        if (!isSelf) {
          setTimeout(() => {
            if (video.videoWidth === 0 && !p.camOff && state.socket && state.roomCode) {
              state.socket.emit('media:request-relay');
            }
          }, 3000);
        }
        tile.appendChild(video);
      } else if (relayFrame && !p.camOff) {
        const img = document.createElement('img');
        img.className = 'relay-img';
        img.dataset.socketId = p.socketId;
        img.src = relayFrame;
        tile.appendChild(img);
      } else {
        const avatar = document.createElement('div');
        avatar.className = 'video-avatar';
        avatar.textContent = (p.name || '?').slice(0, 2).toUpperCase();
        tile.appendChild(avatar);
      }

      const label = document.createElement('div');
      label.className = 'video-label';
      label.innerHTML = `<span>${escapeHtml(p.name)}${p.role === 'teacher' ? ' (Sir)' : ''}</span><span>${p.micMuted ? '🔇' : '🎙️'}${p.handRaised ? ' ✋' : ''}</span>`;
      tile.appendChild(label);

      el.videoGrid.appendChild(tile);
    }
  }

  // ---------- ROOM LIFECYCLE ----------
  async function enterClassroom(data) {
    state.roomCode = data.roomCode;
    state.roomTitle = data.title || 'Live Class';
    state.self = data.self;
    state.participants = data.participants || [];
    state.boards = data.boards || {};
    state.spotlightBoardId = data.spotlightBoardId || null;
    state.liveStrokes.clear();
    state.lastTouchedBoardId = 'teacher';

    if (state.self.role === 'teacher') {
      const firstStudent = state.participants.find((p) => p.role === 'student');
      state.selectedStudentBoardId = firstStudent ? firstStudent.boardId : null;
      el.studentTabLabel.textContent = 'Student';
      el.handBtn.classList.add('hidden');
      el.teacherStudentActions.classList.remove('hidden');
      el.studentSelectorStrip.classList.remove('hidden');
    } else {
      state.selectedStudentBoardId = state.self.boardId;
      el.studentTabLabel.textContent = 'My Board';
      el.handBtn.classList.remove('hidden');
      el.teacherStudentActions.classList.add('hidden');
      el.studentSelectorStrip.classList.add('hidden');
    }

    el.roomCodeText.textContent = state.roomCode;
    el.overlayRoomCode.textContent = state.roomCode;

    el.chatMessages.innerHTML = '';
    (data.messages || []).forEach(appendChatMessage);
    state.unreadChat = 0;
    el.chatUnread.classList.add('hidden');

    el.lobbyView.classList.add('hidden');
    el.classroomView.classList.remove('hidden');
    hideSkeletonHandoff();

    if (!state.camOff || state.participants.some((p) => !p.camOff)) {
      state.videoVisible = true;
      el.videoStrip.classList.remove('hidden');
      updateMediaButtons();
    }

    setActiveScreen('teacher');
    refreshParticipantsUI();
    resizeCanvases();
    initMagneticAndTilt();

    for (const p of state.participants) {
      maybeInitiatePeer(p.socketId);
    }

    if (!state.camOff) {
      setTimeout(() => {
        if (state.camOff) return;
        const anyPeerUnconnected = Array.from(state.peers.values()).some(
          (pc) => !['connected', 'completed'].includes(pc.iceConnectionState)
        );
        if (state.relayRequested || anyPeerUnconnected) startRelaySender();
      }, 3500);
    }
  }

  function leaveClassroom() {
    if (state.socket) state.socket.emit('room:leave');
    closeAllPeers();
    state.roomCode = null;
    state.self = null;
    state.participants = [];
    state.boards = {};
    state.selectedStudentBoardId = null;
    el.classroomView.classList.add('hidden');
    el.lobbyView.classList.remove('hidden');
  }

  // ---------- BOARD SWITCHING & SWIPE ----------
  function setActiveScreen(screen) {
    state.activeScreen = screen;
    state.lastTouchedBoardId = screen === 'teacher' ? 'teacher' : state.selectedStudentBoardId || 'teacher';
    el.tabTeacherBoard.classList.toggle('active', screen === 'teacher');
    el.tabStudentBoard.classList.toggle('active', screen === 'student');
    updateGlideIndicator(
      el.tabTeacherBoard.parentElement,
      el.boardGlideIndicator,
      screen === 'teacher' ? el.tabTeacherBoard : el.tabStudentBoard
    );
    if (!state.splitMode) {
      el.boardTrack.classList.toggle('show-teacher', screen === 'teacher');
      el.boardTrack.classList.toggle('show-student', screen === 'student');
    }
    updateTemplateButtonLabel();
  }

  function getActiveBoardIdForToolbar() {
    if (state.splitMode && state.lastTouchedBoardId) {
      if (state.lastTouchedBoardId === 'teacher' || state.lastTouchedBoardId === state.selectedStudentBoardId) {
        return state.lastTouchedBoardId;
      }
    }
    if (state.activeScreen === 'teacher') return 'teacher';
    return state.selectedStudentBoardId || null;
  }

  function updateTemplateButtonLabel() {
    const boardId = getActiveBoardIdForToolbar();
    const tpl = (boardId && state.boards[boardId]?.template) || (state.theme === 'dark' ? 'dots' : 'ruled');
    const icons = { dots: '⋮⋮', ruled: '📄', grid: '📐', blank: '⬜', dark: '🌑', blackboard: '🟩' };
    el.templateBtn.textContent = icons[tpl] || '⋮⋮';
  }

  function refreshParticipantsUI() {
    el.participantCountPill.textContent = `${state.participants.length}`;

    if (state.self?.role === 'student') {
      el.teacherDrawHint.textContent = state.self.canDrawOnTeacherBoard ? 'Draw Access ON' : 'View Only';
    } else {
      el.teacherDrawHint.textContent = 'Live';
    }

    const students = state.participants.filter((p) => p.role === 'student');
    if (state.self?.role === 'teacher') {
      if (students.length === 0) {
        state.selectedStudentBoardId = null;
        el.noStudentsOverlay.classList.remove('hidden');
        el.studentBoardTitle.textContent = 'Student Boards';
        el.studentBoardHint.textContent = '';
      } else {
        el.noStudentsOverlay.classList.add('hidden');
        if (!students.some((s) => s.boardId === state.selectedStudentBoardId)) {
          state.selectedStudentBoardId = students[0].boardId;
        }
        const selected = students.find((s) => s.boardId === state.selectedStudentBoardId);
        el.studentBoardTitle.textContent = selected ? `${selected.name}'s Board` : 'Student Board';
        el.studentBoardHint.textContent = selected ? 'Live' : '';
      }

      el.studentPills.innerHTML = '';
      for (const s of students) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `student-pill ${s.boardId === state.selectedStudentBoardId ? 'active' : ''}`;
        btn.innerHTML = `<span class="active-dot hidden" data-active-board="${s.boardId}"></span>${escapeHtml(s.name)}${s.handRaised ? ' ✋' : ''}`;
        btn.addEventListener('click', () => {
          state.selectedStudentBoardId = s.boardId;
          state.lastTouchedBoardId = s.boardId;
          setActiveScreen('student');
          refreshParticipantsUI();
          renderCanvas(el.studentCanvas, state.selectedStudentBoardId);
        });
        el.studentPills.appendChild(btn);
      }

      const isSpotlighted = state.spotlightBoardId && state.spotlightBoardId === state.selectedStudentBoardId;
      el.spotlightBoardBtn.classList.toggle('active', Boolean(isSpotlighted));
      el.headerSpotlightBtn.classList.toggle('active', Boolean(state.spotlightBoardId));
    } else if (state.self) {
      el.noStudentsOverlay.classList.add('hidden');
      el.studentBoardTitle.textContent = `${state.self.name}'s Board`;
      el.studentBoardHint.textContent = 'Synced to Teacher';
    }

    el.participantsList.innerHTML = '';
    for (const p of state.participants) {
      const row = document.createElement('div');
      row.className = 'participant-row';
      const top = document.createElement('div');
      top.className = 'participant-top';
      top.innerHTML = `<span>${p.role === 'teacher' ? '👨‍🏫' : '🎓'} ${escapeHtml(p.name)} ${p.handRaised ? '✋' : ''}</span><span>${p.micMuted ? '🔇' : '🎙️'}</span>`;
      row.appendChild(top);

      if (state.self?.role === 'teacher' && p.role === 'student') {
        const actions = document.createElement('div');
        actions.className = 'participant-actions';

        const viewBtn = document.createElement('button');
        viewBtn.className = 'btn-chip-sm';
        viewBtn.textContent = '👁️ View Board';
        viewBtn.onclick = () => {
          state.selectedStudentBoardId = p.boardId;
          state.lastTouchedBoardId = p.boardId;
          setActiveScreen('student');
          refreshParticipantsUI();
          renderCanvas(el.studentCanvas, p.boardId);
        };

        const allowBtn = document.createElement('button');
        allowBtn.className = `btn-chip-sm ${p.canDrawOnTeacherBoard ? 'active' : ''}`;
        allowBtn.textContent = p.canDrawOnTeacherBoard ? '✏️ Board: ON' : '✏️ Allow Draw';
        allowBtn.onclick = () => {
          state.socket.emit('teacher:toggle-student-draw', {
            targetSocketId: p.socketId,
            allow: !p.canDrawOnTeacherBoard,
          });
        };

        const muteBtn = document.createElement('button');
        muteBtn.className = 'btn-chip-sm';
        muteBtn.textContent = '🔇 Mute';
        muteBtn.onclick = () => {
          state.socket.emit('teacher:mute-student', { targetSocketId: p.socketId });
        };

        actions.append(viewBtn, allowBtn, muteBtn);
        row.appendChild(actions);
      }
      el.participantsList.appendChild(row);
    }

    renderVideoGrid();
    updateTemplateButtonLabel();
  }

  // ---------- 9 BRUSHES, 18 SHAPES, FILL BUCKET & EYEDROPPER ----------
  function mulberry32(seed) {
    let a = seed || 12345;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function resizeCanvases() {
    [el.teacherCanvas, el.studentCanvas].forEach((canvas) => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
    });
    renderBothCanvases();
  }

  function drawBoardTemplate(ctx, w, h, template) {
    const isDarkTheme = state.theme === 'dark';
    const effective = template === 'ruled' && isDarkTheme ? 'dots' : template;

    if (effective === 'blackboard') {
      ctx.fillStyle = '#14332b';
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (effective === 'dark' || (effective === 'dots' && isDarkTheme)) {
      ctx.fillStyle = '#161922';
      ctx.fillRect(0, 0, w, h);
      if (effective === 'dots') {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
        const step = 28;
        for (let x = step; x < w; x += step) {
          for (let y = step; y < h; y += step) {
            ctx.fillRect(x, y, 1.5, 1.5);
          }
        }
      }
      return;
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    if (effective === 'dots') {
      ctx.fillStyle = '#cbd5e1';
      const step = 28;
      for (let x = step; x < w; x += step) {
        for (let y = step; y < h; y += step) {
          ctx.fillRect(x, y, 1.5, 1.5);
        }
      }
    } else if (effective === 'ruled') {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      const step = Math.max(28, Math.round(h / 18));
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#fecaca';
      ctx.beginPath();
      ctx.moveTo(Math.min(56, w * 0.08), 0);
      ctx.lineTo(Math.min(56, w * 0.08), h);
      ctx.stroke();
    } else if (effective === 'grid') {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      const step = 32;
      for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }
  }

  function resolveStrokeColor(rawColor, template) {
    const isDarkBg =
      template === 'blackboard' ||
      template === 'dark' ||
      (state.theme === 'dark' && (template === 'dots' || template === 'ruled'));
    if (isDarkBg && (rawColor === '#1e293b' || rawColor === '#000000')) return '#f8fafc';
    if (!isDarkBg && rawColor === '#f8fafc') return '#0f172a';
    return rawColor || (isDarkBg ? '#f8fafc' : '#0f172a');
  }

  function drawPolygonPoints(ctx, ptsPx, fill, strokeColor) {
    ctx.beginPath();
    ctx.moveTo(ptsPx[0][0], ptsPx[0][1]);
    for (let i = 1; i < ptsPx.length; i += 1) {
      ctx.lineTo(ptsPx[i][0], ptsPx[i][1]);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = strokeColor;
    ctx.stroke();
  }

  function drawArrowHead(ctx, x1, y1, x2, y2, head) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  }

  function drawStar(ctx, cx, cy, outerR, innerR, pointsCount, fill, strokeColor) {
    const verts = [];
    const step = Math.PI / pointsCount;
    for (let i = 0; i < pointsCount * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = i * step - Math.PI / 2;
      verts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    drawPolygonPoints(ctx, verts, fill, strokeColor);
  }

  function drawRegularPoly(ctx, cx, cy, rx, ry, sides, fill, strokeColor) {
    const verts = [];
    for (let i = 0; i < sides; i += 1) {
      const a = (i * 2 * Math.PI) / sides - Math.PI / 2;
      verts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    drawPolygonPoints(ctx, verts, fill, strokeColor);
  }

  const SHAPE_KINDS = new Set([
    'rect',
    'roundrect',
    'circle',
    'triangle',
    'right_triangle',
    'diamond',
    'pentagon',
    'hexagon',
    'line',
    'curve',
    'arrow',
    'arrow_left',
    'arrow_up',
    'arrow_down',
    'star4',
    'star5',
    'star6',
    'bubble',
  ]);

  function drawStrokeItem(ctx, w, h, item, template) {
    const pts = item.points;
    if (!pts || pts.length === 0) return;

    const kind = item.kind || item.tool || 'stroke';
    const baseScale = Math.max(0.7, Math.min(1.6, w / 900)) * state.zoom;
    const inkColor = resolveStrokeColor(item.color, template);
    const alpha = item.opacity !== undefined ? Number(item.opacity) : 1;

    ctx.save();
    ctx.globalAlpha = Math.max(0.08, Math.min(1, alpha));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (kind === 'fill_bg' && item.fill) {
      ctx.fillStyle = item.fill;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      return;
    }

    if (kind === 'text' && item.text) {
      const px = pts[0][0] * w;
      const py = pts[0][1] * h;
      const fSize = Math.round((item.fontSize || 28) * baseScale);
      ctx.fillStyle = inkColor;
      ctx.font = `600 ${fSize}px "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive`;
      ctx.textBaseline = 'top';
      String(item.text)
        .split('\n')
        .forEach((line, idx) => ctx.fillText(line, px, py + idx * (fSize * 1.25)));
      ctx.restore();
      return;
    }

    if (kind === 'sticky' && item.text) {
      const px = pts[0][0] * w;
      const py = pts[0][1] * h;
      const boxW = Math.max(150, 200 * baseScale);
      const fSize = Math.round(18 * baseScale);
      const lines = wrapTextLines(ctx, item.text, boxW - 24, fSize);
      const boxH = Math.max(96, lines.length * (fSize * 1.3) + 28);

      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = item.fill || '#fef08a';
      ctx.fillRect(px, py, boxW, boxH);
      ctx.shadowColor = 'transparent';

      ctx.fillStyle = '#1e293b';
      ctx.font = `600 ${fSize}px "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive`;
      ctx.textBaseline = 'top';
      lines.forEach((ln, idx) => ctx.fillText(ln, px + 12, py + 12 + idx * (fSize * 1.3)));
      ctx.restore();
      return;
    }

    if (SHAPE_KINDS.has(kind) && pts.length >= 2) {
      const x1 = pts[0][0] * w;
      const y1 = pts[0][1] * h;
      const x2 = pts[pts.length - 1][0] * w;
      const y2 = pts[pts.length - 1][1] * h;
      const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
      const bw = Math.max(4, maxX - minX);
      const bh = Math.max(4, maxY - minY);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;

      ctx.strokeStyle = inkColor;
      ctx.lineWidth = (item.width || 4) * baseScale;
      const fill = item.fill || null;

      if (kind === 'rect') {
        if (fill) { ctx.fillStyle = fill; ctx.fillRect(minX, minY, bw, bh); }
        ctx.strokeRect(minX, minY, bw, bh);
      } else if (kind === 'roundrect') {
        const r = Math.min(18, bw * 0.2, bh * 0.2);
        ctx.beginPath();
        ctx.roundRect(minX, minY, bw, bh, r);
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        ctx.stroke();
      } else if (kind === 'circle') {
        ctx.beginPath();
        ctx.ellipse(cx, cy, bw / 2, bh / 2, 0, 0, Math.PI * 2);
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        ctx.stroke();
      } else if (kind === 'triangle') {
        if (pts.length >= 3) {
          drawPolygonPoints(ctx, pts.slice(0, 3).map((p) => [p[0] * w, p[1] * h]), fill, inkColor);
        } else {
          drawPolygonPoints(ctx, [[cx, minY], [minX, maxY], [maxX, maxY]], fill, inkColor);
        }
      } else if (kind === 'right_triangle') {
        drawPolygonPoints(ctx, [[minX, minY], [minX, maxY], [maxX, maxY]], fill, inkColor);
      } else if (kind === 'diamond') {
        drawPolygonPoints(ctx, [[cx, minY], [maxX, cy], [cx, maxY], [minX, cy]], fill, inkColor);
      } else if (kind === 'pentagon') {
        drawRegularPoly(ctx, cx, cy, bw / 2, bh / 2, 5, fill, inkColor);
      } else if (kind === 'hexagon') {
        drawRegularPoly(ctx, cx, cy, bw / 2, bh / 2, 6, fill, inkColor);
      } else if (kind === 'star4') {
        const r = Math.min(bw, bh) / 2;
        drawStar(ctx, cx, cy, r, r * 0.38, 4, fill, inkColor);
      } else if (kind === 'star5') {
        const r = Math.min(bw, bh) / 2;
        drawStar(ctx, cx, cy, r, r * 0.42, 5, fill, inkColor);
      } else if (kind === 'star6') {
        const r = Math.min(bw, bh) / 2;
        drawStar(ctx, cx, cy, r, r * 0.5, 6, fill, inkColor);
      } else if (kind === 'bubble') {
        const r = Math.min(14, bw * 0.18, bh * 0.18);
        const bodyH = bh * 0.78;
        ctx.beginPath();
        ctx.roundRect(minX, minY, bw, bodyH, r);
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(minX + bw * 0.25, minY + bodyH);
        ctx.lineTo(minX + bw * 0.18, maxY);
        ctx.lineTo(minX + bw * 0.42, minY + bodyH);
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        ctx.stroke();
      } else if (kind === 'curve') {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(x1, y2, x2, y2);
        ctx.stroke();
      } else if (kind === 'line') {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      } else if (kind === 'arrow') {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        drawArrowHead(ctx, x1, y1, x2, y2, 14 * baseScale);
      } else if (kind === 'arrow_left') {
        ctx.beginPath(); ctx.moveTo(maxX, cy); ctx.lineTo(minX, cy); ctx.stroke();
        drawArrowHead(ctx, maxX, cy, minX, cy, 14 * baseScale);
      } else if (kind === 'arrow_up') {
        ctx.beginPath(); ctx.moveTo(cx, maxY); ctx.lineTo(cx, minY); ctx.stroke();
        drawArrowHead(ctx, cx, maxY, cx, minY, 14 * baseScale);
      } else if (kind === 'arrow_down') {
        ctx.beginPath(); ctx.moveTo(cx, minY); ctx.lineTo(cx, maxY); ctx.stroke();
        drawArrowHead(ctx, cx, minY, cx, maxY, 14 * baseScale);
      }
      ctx.restore();
      return;
    }

    // Eraser or 9 Paint Brushes
    const strokeWidth = (item.width || 4) * baseScale;
    if (item.tool === 'eraser') {
      const isDarkBg =
        template === 'blackboard' ||
        template === 'dark' ||
        (state.theme === 'dark' && (template === 'dots' || template === 'ruled'));
      ctx.globalAlpha = 1;
      ctx.strokeStyle = template === 'blackboard' ? '#14332b' : isDarkBg ? '#161922' : '#ffffff';
      ctx.lineWidth = strokeWidth * 3.8;
      drawSmoothPath(ctx, pts, w, h);
      ctx.restore();
      return;
    }

    const bType = item.brushType || 'brush';
    const rand = mulberry32(item.seed || 777);

    if (bType === 'airbrush') {
      ctx.fillStyle = inkColor;
      const radius = Math.max(6, strokeWidth * 2.4);
      const density = Math.max(10, Math.round(strokeWidth * 2.5));
      for (let i = 0; i < pts.length; i += 1) {
        const px = pts[i][0] * w;
        const py = pts[i][1] * h;
        for (let k = 0; k < density; k += 1) {
          const ang = rand() * Math.PI * 2;
          const dist = rand() * radius;
          ctx.globalAlpha = alpha * (0.18 + rand() * 0.3);
          ctx.fillRect(px + Math.cos(ang) * dist, py + Math.sin(ang) * dist, 1.8, 1.8);
        }
      }
      ctx.restore();
      return;
    }

    if (bType === 'crayon' || bType === 'pencil') {
      ctx.fillStyle = inkColor;
      const rad = bType === 'pencil' ? Math.max(1.5, strokeWidth * 0.55) : Math.max(3, strokeWidth * 1.15);
      const dotsPerPt = bType === 'pencil' ? 4 : 9;
      for (let i = 1; i < pts.length; i += 1) {
        const x0 = pts[i - 1][0] * w, y0 = pts[i - 1][1] * h;
        const x1 = pts[i][0] * w, y1 = pts[i][1] * h;
        const steps = Math.max(1, Math.min(8, Math.round(Math.hypot(x1 - x0, y1 - y0) / 3)));
        for (let s = 0; s <= steps; s += 1) {
          const t = s / steps;
          const bx = x0 + (x1 - x0) * t;
          const by = y0 + (y1 - y0) * t;
          for (let d = 0; d < dotsPerPt; d += 1) {
            ctx.globalAlpha = alpha * (bType === 'pencil' ? 0.35 + rand() * 0.45 : 0.3 + rand() * 0.55);
            ctx.fillRect(bx + (rand() - 0.5) * rad * 2, by + (rand() - 0.5) * rad * 2, bType === 'pencil' ? 1.4 : 2.3, bType === 'pencil' ? 1.4 : 2.3);
          }
        }
      }
      ctx.restore();
      return;
    }

    if (bType === 'calligraphy_brush' || bType === 'calligraphy_pen') {
      ctx.strokeStyle = inkColor;
      ctx.lineCap = bType === 'calligraphy_pen' ? 'square' : 'round';
      for (let i = 1; i < pts.length; i += 1) {
        const x0 = pts[i - 1][0] * w, y0 = pts[i - 1][1] * h;
        const x1 = pts[i][0] * w, y1 = pts[i][1] * h;
        const ang = Math.atan2(y1 - y0, x1 - x0);
        const factor = Math.abs(Math.sin(ang - Math.PI / 4));
        ctx.lineWidth = Math.max(1.5, strokeWidth * (0.35 + factor * 1.45));
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (bType === 'oil') {
      ctx.strokeStyle = inkColor;
      for (let b = -2; b <= 2; b += 1) {
        ctx.globalAlpha = alpha * (0.28 + (2 - Math.abs(b)) * 0.18);
        ctx.lineWidth = Math.max(1.5, strokeWidth * 0.42);
        const off = b * strokeWidth * 0.28;
        ctx.beginPath();
        ctx.moveTo(pts[0][0] * w + off, pts[0][1] * h + off);
        for (let i = 1; i < pts.length; i += 1) {
          ctx.lineTo(pts[i][0] * w + off, pts[i][1] * h + off);
        }
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (bType === 'watercolor') {
      ctx.strokeStyle = inkColor;
      ctx.globalAlpha = alpha * 0.22;
      ctx.lineWidth = strokeWidth * 2.4;
      drawSmoothPath(ctx, pts, w, h);
      ctx.globalAlpha = alpha * 0.34;
      ctx.lineWidth = strokeWidth * 1.3;
      drawSmoothPath(ctx, pts, w, h);
      ctx.restore();
      return;
    }

    if (bType === 'marker') {
      ctx.strokeStyle = inkColor;
      ctx.lineCap = 'butt';
      ctx.globalAlpha = alpha * 0.55;
      ctx.lineWidth = strokeWidth * 2.2;
      drawSmoothPath(ctx, pts, w, h);
      ctx.restore();
      return;
    }

    // Default smooth round brush
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth;
    drawSmoothPath(ctx, pts, w, h);
    ctx.restore();
  }

  function drawSmoothPath(ctx, pts, w, h) {
    ctx.beginPath();
    const p0x = pts[0][0] * w;
    const p0y = pts[0][1] * h;
    ctx.moveTo(p0x, p0y);
    if (pts.length === 1) {
      ctx.lineTo(p0x + 0.1, p0y + 0.1);
    } else {
      for (let i = 1; i < pts.length - 1; i += 1) {
        const cx = pts[i][0] * w;
        const cy = pts[i][1] * h;
        const nx = pts[i + 1][0] * w;
        const ny = pts[i + 1][1] * h;
        ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last[0] * w, last[1] * h);
    }
    ctx.stroke();
  }

  function wrapTextLines(ctx, text, maxWidth, fontSize) {
    ctx.font = `600 ${fontSize}px "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive`;
    const words = String(text).split(/\s+/);
    const lines = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function renderCanvas(canvas, boardId) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    if (w <= 0 || h <= 0) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const board = boardId ? state.boards[boardId] : null;
    const template = board?.template || (state.theme === 'dark' ? 'dots' : 'ruled');
    drawBoardTemplate(ctx, w, h, template);

    if (board && Array.isArray(board.strokes)) {
      for (const stroke of board.strokes) {
        drawStrokeItem(ctx, w, h, stroke, template);
      }
    }

    for (const live of state.liveStrokes.values()) {
      if (live.boardId === boardId) {
        drawStrokeItem(ctx, w, h, live, template);
      }
    }
    ctx.restore();
  }

  function renderBothCanvases() {
    renderCanvas(el.teacherCanvas, 'teacher');
    renderCanvas(el.studentCanvas, state.selectedStudentBoardId);
  }

  function renderBoardIfVisible(boardId) {
    if (boardId === 'teacher') {
      renderCanvas(el.teacherCanvas, 'teacher');
    } else if (boardId === state.selectedStudentBoardId) {
      renderCanvas(el.studentCanvas, boardId);
    }
  }

  function canLocalUserDrawOn(boardId) {
    if (!state.self || !boardId) return false;
    if (state.self.role === 'teacher') return true;
    if (boardId === state.self.boardId) return true;
    if (boardId === 'teacher' && state.self.canDrawOnTeacherBoard) return true;
    return false;
  }

  // ---------- SHAPES, MATH SYMBOLS & HANDWRITING OCR ----------
  function detectSimpleShape(points) {
    if (!points || points.length < 6) return null;
    let minX = 1, maxX = 0, minY = 1, maxY = 0, pathLen = 0;
    let topPt = points[0];
    for (let i = 0; i < points.length; i += 1) {
      const [x, y] = points[i];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (y <= topPt[1]) topPt = points[i];
      if (i > 0) pathLen += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
    }
    const bw = maxX - minX;
    const bh = maxY - minY;
    const diag = Math.hypot(bw, bh);
    if (diag < 0.065) return null;

    const first = points[0];
    const last = points[points.length - 1];
    const endDist = Math.hypot(last[0] - first[0], last[1] - first[1]);

    if (diag > 0.085 && endDist > diag * 0.85 && pathLen < endDist * 1.12) {
      return { kind: 'line', points: [first, last] };
    }

    if (endDist < diag * 0.30 && bw > 0.065 && bh > 0.065) {
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const rx = bw / 2;
      const ry = bh / 2;
      let radialErr = 0;
      for (const [x, y] of points) {
        radialErr += Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1);
      }
      radialErr /= points.length;
      if (radialErr < 0.23) {
        return { kind: 'circle', points: [[minX, minY], [maxX, maxY]] };
      }

      let topBandPts = 0, botBandPts = 0;
      for (const [, y] of points) {
        if (y < minY + bh * 0.25) topBandPts += 1;
        if (y > maxY - bh * 0.25) botBandPts += 1;
      }
      if (botBandPts > topBandPts * 1.65 && topPt[0] > minX + bw * 0.2 && topPt[0] < maxX - bw * 0.2) {
        return { kind: 'triangle', points: [topPt, [minX, maxY], [maxX, maxY]] };
      }
      return { kind: 'rect', points: [[minX, minY], [maxX, maxY]] };
    }
    return null;
  }

  function renderStrokesCropDataUrl(strokes) {
    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (const s of strokes) {
      for (const [x, y] of s.points || []) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    const pad = 0.02;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(1, maxX + pad);
    maxY = Math.min(1, maxY + pad);

    const w = 380, h = 150;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const spanX = Math.max(0.05, maxX - minX);
    const spanY = Math.max(0.05, maxY - minY);
    for (const s of strokes) {
      const pts = s.points || [];
      if (pts.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(((pts[0][0] - minX) / spanX) * (w - 24) + 12, ((pts[0][1] - minY) / spanY) * (h - 24) + 12);
      for (let i = 1; i < pts.length; i += 1) {
        ctx.lineTo(((pts[i][0] - minX) / spanX) * (w - 24) + 12, ((pts[i][1] - minY) / spanY) * (h - 24) + 12);
      }
      ctx.stroke();
    }
    return { dataUrl: c.toDataURL('image/png'), minX, minY, maxY };
  }

  function getBoardDimensions(boardId) {
    const canvas = boardId === 'teacher' ? el.teacherCanvas : el.studentCanvas;
    const w = canvas?.clientWidth || 900;
    const h = canvas?.clientHeight || 550;
    return { w, h, aspect: w / Math.max(1, h) };
  }

  function measureHandwrittenNormalizedWidth(boardId, text, fontSize) {
    const canvas = boardId === 'teacher' ? el.teacherCanvas : el.studentCanvas;
    const { w, h } = getBoardDimensions(boardId);
    const ctx = canvas.getContext('2d');
    const baseScale = Math.max(0.7, Math.min(1.6, w / 900)) * state.zoom;
    const fSize = Math.round(fontSize * baseScale);
    ctx.save();
    ctx.font = `600 ${fSize}px "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive`;
    const wordPx = ctx.measureText(text).width;
    const spacePx = ctx.measureText('  ').width;
    ctx.restore();
    return {
      wordW: wordPx / Math.max(1, w),
      spaceW: spacePx / Math.max(1, w),
      lineStepY: (fSize * 1.45) / Math.max(1, h),
    };
  }

  function getStrokeBounds(points) {
    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (const [x, y] of points || []) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { minX, maxX, minY, maxY, bw: maxX - minX, bh: maxY - minY };
  }

  function isHorizontalBarStroke(points) {
    if (!points || points.length < 3) return false;
    const { bw, bh } = getStrokeBounds(points);
    return bw > 0.065 && bh < 0.038 && bw / Math.max(0.004, bh) > 3.6;
  }

  function groupStrokesByRow(strokes) {
    const withBounds = strokes.map((s) => ({ s, ...getStrokeBounds(s.points) })).sort((a, b) => a.minY - b.minY);
    const rows = [];
    for (const item of withBounds) {
      let placed = false;
      for (const row of rows) {
        const overlap = Math.min(row.maxY, item.maxY) - Math.max(row.minY, item.minY);
        const minH = Math.max(0.01, Math.min(row.maxY - row.minY, item.maxY - item.minY));
        if (overlap > -0.012 || Math.abs((row.minY + row.maxY) / 2 - (item.minY + item.maxY) / 2) < Math.max(0.03, minH * 0.6)) {
          row.items.push(item.s);
          row.minY = Math.min(row.minY, item.minY);
          row.maxY = Math.max(row.maxY, item.maxY);
          placed = true;
          break;
        }
      }
      if (!placed) rows.push({ minY: item.minY, maxY: item.maxY, items: [item.s] });
    }
    return rows.map((r) => r.items);
  }

  function isStraightStroke(pts) {
    if (!pts || pts.length < 2) return false;
    let pathLen = 0;
    for (let i = 1; i < pts.length; i += 1) {
      pathLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    const endDist = Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]);
    return endDist > 0.01 && pathLen < endDist * 1.18;
  }

  function detectSingleSymbolPair(a, b) {
    const ba = getStrokeBounds(a.points);
    const bb = getStrokeBounds(b.points);
    const overlapX = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX);
    if (overlapX < -0.005) return null;
    if (!isStraightStroke(a.points) || !isStraightStroke(b.points)) return null;

    const aHoriz = ba.bw > ba.bh * 2.0 && ba.bh < 0.025;
    const bHoriz = bb.bw > bb.bh * 2.0 && bb.bh < 0.025;
    const aVert = ba.bh > ba.bw * 2.0 && ba.bw < 0.025;
    const bVert = bb.bh > bb.bw * 2.0 && bb.bw < 0.025;

    if ((aHoriz && bVert) || (aVert && bHoriz)) {
      const overlapY = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
      if (overlapY > -0.005) return '+';
    }
    if (aHoriz && bHoriz && ba.bw < 0.07 && bb.bw < 0.07) {
      const dy = Math.abs((ba.minY + ba.maxY) / 2 - (bb.minY + bb.maxY) / 2);
      if (dy > 0.004 && dy < 0.04) return '=';
    }
    const daX = a.points[a.points.length - 1][0] - a.points[0][0];
    const daY = a.points[a.points.length - 1][1] - a.points[0][1];
    const dbX = b.points[b.points.length - 1][0] - b.points[0][0];
    const dbY = b.points[b.points.length - 1][1] - b.points[0][1];
    if (Math.abs(daX) > 0.008 && Math.abs(daY) > 0.01 && Math.abs(dbX) > 0.008 && Math.abs(dbY) > 0.01) {
      const sA = daY / daX;
      const sB = dbY / dbX;
      if (sA * sB < -0.25 && Math.abs(sA) < 4 && Math.abs(sB) < 4) return '×';
    }
    return null;
  }

  function splitRowIntoTokensWithSymbols(rowStrokes) {
    const sorted = rowStrokes.map((s) => ({ s, ...getStrokeBounds(s.points) })).sort((a, b) => a.minX - b.minX);
    const tokens = [];
    let currentInk = [];

    const flushInk = () => {
      if (currentInk.length > 0) {
        tokens.push({ type: 'ocr', strokes: currentInk.slice() });
        currentInk = [];
      }
    };

    for (let i = 0; i < sorted.length; i += 1) {
      const cur = sorted[i];
      const next = sorted[i + 1];

      if (next) {
        const afterNext = sorted[i + 2];
        const overlapsThird = afterNext && afterNext.minX < Math.max(cur.maxX, next.maxX) - 0.002;
        if (!overlapsThird) {
          const sym2 = detectSingleSymbolPair(cur.s, next.s);
          if (sym2) {
            flushInk();
            tokens.push({ type: 'symbol', text: sym2, strokes: [cur.s, next.s] });
            i += 1;
            continue;
          }
        }
      }

      const prev = sorted[i - 1];
      const overlapsPrev = prev && prev.maxX > cur.minX + 0.002;
      const overlapsNext = next && next.minX < cur.maxX - 0.002;
      if (!overlapsPrev && !overlapsNext && isStraightStroke(cur.s.points)) {
        const pts = cur.s.points;
        const dx = pts[pts.length - 1][0] - pts[0][0];
        const dy = pts[pts.length - 1][1] - pts[0][1];
        const adx = Math.abs(dx);
        const ady = Math.abs(dy);
        if (adx > 0.008 && ady > 0.022 && dx * dy < 0 && ady / adx >= 0.55 && ady / adx <= 4.2) {
          flushInk();
          tokens.push({ type: 'symbol', text: '/', strokes: [cur.s] });
          continue;
        }
        if (cur.bw > 0.012 && cur.bw < 0.065 && cur.bh < 0.015 && cur.bw > cur.bh * 2.5) {
          flushInk();
          tokens.push({ type: 'symbol', text: '-', strokes: [cur.s] });
          continue;
        }
      }
      currentInk.push(cur.s);
    }
    flushInk();
    return tokens;
  }

  function applyMagicReplacement(boardId, removeIds, minX, minY, text) {
    if (!text || !boardId) return;

    const cur = state.writeCursors[boardId];
    const fontSize = cur ? cur.fontSize : 32;
    const { wordW, spaceW, lineStepY } = measureHandwrittenNormalizedWidth(boardId, text, fontSize);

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

    state.writeCursors[boardId] = {
      startX,
      nextX: placeX + wordW + spaceW,
      y: placeY,
      fontSize,
      forceNewLine: false,
    };

    const replacement = {
      id: `${state.clientId}-neat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      kind: 'text',
      tool: 'text',
      color: state.color,
      opacity: state.opacity,
      width: state.lineWidth,
      points: [[Number(placeX.toFixed(4)), Number(placeY.toFixed(4))]],
      text,
      fontSize,
      fontFamily: 'handwritten',
      authorClientId: state.clientId,
      createdAt: Date.now(),
    };
    const removeSet = new Set(removeIds || []);
    ensureBoard(boardId);
    state.boards[boardId].strokes = state.boards[boardId].strokes.filter((s) => !removeSet.has(s.id));
    state.boards[boardId].strokes.push(replacement);
    renderBoardIfVisible(boardId);

    if (state.socket) {
      state.socket.emit('board:replace-strokes', { boardId, removeIds, replacement });
    }
    showToast(`✨ ${text}`);
  }

  async function runOcrOnStrokes(boardId, strokes) {
    const { dataUrl } = renderStrokesCropDataUrl(strokes);
    const { w: cssW, h: cssH, aspect } = getBoardDimensions(boardId);
    let recognized = '';

    if (window.NativeBridge && typeof window.NativeBridge.recognizeInk === 'function') {
      try {
        const inkPayload = JSON.stringify(
          strokes.map((s) => ({
            points: (s.points || []).map((p, idx) => ({
              x: Math.round(p[0] * cssW),
              y: Math.round(p[1] * cssH),
              t: (s.createdAt || Date.now()) + idx * 12,
            })),
          }))
        );
        const lang = state.captionTarget === 'hi' ? 'hi' : 'en-US';
        recognized = await new Promise((resolve) => {
          window._onInkRecognized = (res) => resolve(res || '');
          window.NativeBridge.recognizeInk(inkPayload, lang);
          setTimeout(() => resolve(''), 3500);
        });
      } catch {
        recognized = '';
      }
    }

    if (!recognized && window.WindowsApp && typeof window.WindowsApp.recognizeInk === 'function') {
      try {
        recognized = (await window.WindowsApp.recognizeInk(
          strokes.map((s) => s.points || []),
          state.captionTarget === 'hi' ? 'hi-IN' : 'en-US',
          aspect
        )) || '';
      } catch {
        recognized = '';
      }
    }

    if (!recognized && state.serverUrl) {
      try {
        const resp = await fetch(`${state.serverUrl}/api/ocr-handwriting`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            strokes: strokes.map((s) => s.points || []),
            imageDataUrl: dataUrl,
            aspect,
            lang: state.captionTarget === 'hi' ? 'hi-IN' : 'en-US',
            apiKey: state.geminiApiKey,
          }),
        });
        const data = await resp.json();
        if (data.ok && data.text) recognized = data.text.trim();
      } catch {}
    }
    return recognized;
  }

  async function recognizeSingleRowBatch(boardId, rowStrokes) {
    const tokens = splitRowIntoTokensWithSymbols(rowStrokes);
    const parts = [];
    for (const tok of tokens) {
      if (tok.type === 'symbol') {
        parts.push(tok.text);
      } else {
        const txt = await runOcrOnStrokes(boardId, tok.strokes);
        if (txt && !/^[.,'`~_\-]+$/.test(txt)) parts.push(txt);
      }
    }

    if (parts.length > 0) {
      const combined = parts.join(' ');
      const { minX, minY } = renderStrokesCropDataUrl(rowStrokes);
      const removeIds = rowStrokes.map((s) => s.id);
      applyMagicReplacement(boardId, removeIds, minX, minY, combined);
    }
  }

  async function processMagicHandwritingBatch() {
    const strokes = state.pendingMagicBatch.slice();
    const boardId = state.pendingMagicBoardId;
    state.pendingMagicBatch = [];
    state.pendingMagicBoardId = null;
    if (strokes.length === 0 || !boardId) return;

    const rows = groupStrokesByRow(strokes);
    for (const rowStrokes of rows) {
      await recognizeSingleRowBatch(boardId, rowStrokes);
    }
  }

  window.onNativeInkResult = (text) => {
    if (typeof window._onInkRecognized === 'function') {
      const cb = window._onInkRecognized;
      window._onInkRecognized = null;
      cb(text);
    }
  };

  function openTextModal(mode, anchor) {
    state.pendingTextMode = mode;
    state.pendingTextPos = anchor || [0.15, 0.2];
    el.boardTextInput.value = '';
    if (mode === 'sticky') {
      el.textInputTitle.textContent = 'Add Sticky Note';
      el.applyBoardTextBtn.textContent = 'Add Note';
    } else if (mode === 'speech-caption') {
      el.textInputTitle.textContent = 'Type Live Caption';
      el.applyBoardTextBtn.textContent = 'Send';
    } else {
      el.textInputTitle.textContent = 'Add Text';
      el.applyBoardTextBtn.textContent = 'Add';
    }
    el.textInputOverlay.classList.remove('hidden');
    setTimeout(() => el.boardTextInput.focus(), 40);
  }

  function handleFillAction(boardId, pt) {
    ensureBoard(boardId);
    const strokes = state.boards[boardId].strokes;
    // Check top-most closed shape containing point pt
    for (let i = strokes.length - 1; i >= 0; i -= 1) {
      const item = strokes[i];
      if (!SHAPE_KINDS.has(item.kind) || !item.points || item.points.length < 2) continue;
      const b = getStrokeBounds(item.points);
      if (pt[0] >= b.minX && pt[0] <= b.maxX && pt[1] >= b.minY && pt[1] <= b.maxY) {
        const updated = { ...item, fill: state.color };
        strokes[i] = updated;
        renderBoardIfVisible(boardId);
        if (state.socket) {
          state.socket.emit('board:replace-strokes', { boardId, removeIds: [item.id], replacement: updated });
        }
        return;
      }
    }
    // Otherwise fill background layer
    const bgFill = {
      id: `${state.clientId}-fill-${Date.now()}`,
      kind: 'fill_bg',
      tool: 'fill',
      color: state.color,
      fill: state.color,
      points: [[0, 0]],
      createdAt: Date.now(),
    };
    state.boards[boardId].strokes.push(bgFill);
    renderBoardIfVisible(boardId);
    if (state.socket) state.socket.emit('board:stroke-commit', { boardId, stroke: bgFill });
  }

  function handleEyedropperAction(canvas, evt) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.max(0, Math.min(canvas.width - 1, Math.round((evt.clientX - rect.left) * dpr)));
    const py = Math.max(0, Math.min(canvas.height - 1, Math.round((evt.clientY - rect.top) * dpr)));
    const pixel = canvas.getContext('2d').getImageData(px, py, 1, 1).data;
    const hex = '#' + [pixel[0], pixel[1], pixel[2]].map((n) => n.toString(16).padStart(2, '0')).join('');
    selectColor(hex);
    showToast(`Picked ${hex}`);
  }

  function setupCanvasInput(canvas, getBoardId) {
    let activeStroke = null;
    let pendingPoints = [];
    let emitTimer = null;

    function getNormalizedPoint(evt) {
      const rect = canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (evt.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (evt.clientY - rect.top) / rect.height));
      return [Number(x.toFixed(4)), Number(y.toFixed(4))];
    }

    function flushLivePoints() {
      if (!activeStroke || pendingPoints.length === 0 || !state.socket) return;
      if (SHAPE_KINDS.has(activeStroke.kind)) return;
      state.socket.emit('board:stroke-live', {
        strokeId: activeStroke.id,
        boardId: activeStroke.boardId,
        tool: activeStroke.tool,
        brushType: activeStroke.brushType,
        opacity: activeStroke.opacity,
        seed: activeStroke.seed,
        color: activeStroke.color,
        width: activeStroke.width,
        points: pendingPoints,
      });
      pendingPoints = [];
    }

    canvas.addEventListener('pointerdown', (evt) => {
      closeAllPopovers();
      if (evt.button !== 0 && evt.pointerType === 'mouse') return;
      const boardId = getBoardId();
      if (!boardId || !canLocalUserDrawOn(boardId)) {
        if (boardId === 'teacher' && state.self?.role === 'student') {
          showToast('Teacher Board is View Only — switch to "My Board" to write');
        }
        return;
      }

      state.lastTouchedBoardId = boardId;
      if (!state.splitMode) {
        setActiveScreen(boardId === 'teacher' ? 'teacher' : 'student');
      }

      const pt = getNormalizedPoint(evt);

      if (state.tool === 'picker') {
        handleEyedropperAction(canvas, evt);
        return;
      }
      if (state.tool === 'fill') {
        handleFillAction(boardId, pt);
        return;
      }
      if (state.tool === 'text' || state.tool === 'sticky') {
        openTextModal(state.tool, pt);
        state.pendingTextBoardId = boardId;
        return;
      }

      if (state.tool === 'pen') {
        clearTimeout(state.magicTimer);
      }
      canvas.setPointerCapture(evt.pointerId);
      const isShape = SHAPE_KINDS.has(state.tool);
      const strokeId = `${state.clientId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      activeStroke = {
        id: strokeId,
        boardId,
        kind: isShape ? state.tool : 'stroke',
        tool: state.tool,
        brushType: state.tool === 'pen' ? state.brushType : 'brush',
        opacity: state.opacity,
        seed: Math.floor(Math.random() * 100000) + 1,
        isAutoWrite: state.tool === 'pen' && state.autoText && state.brushType === 'brush',
        color: state.color,
        width: state.lineWidth,
        points: isShape ? [pt, pt] : [pt],
        createdAt: Date.now(),
      };
      pendingPoints = isShape ? [] : [pt];
      state.liveStrokes.set(strokeId, activeStroke);
      renderBoardIfVisible(boardId);

      clearInterval(emitTimer);
      emitTimer = setInterval(flushLivePoints, 28);
    });

    canvas.addEventListener('pointermove', (evt) => {
      if (!activeStroke) return;
      const pt = getNormalizedPoint(evt);
      if (SHAPE_KINDS.has(activeStroke.kind)) {
        activeStroke.points[1] = pt;
        renderBoardIfVisible(activeStroke.boardId);
        return;
      }
      const last = activeStroke.points[activeStroke.points.length - 1];
      const dx = pt[0] - last[0];
      const dy = pt[1] - last[1];
      if (dx * dx + dy * dy < 0.000004) return;
      activeStroke.points.push(pt);
      pendingPoints.push(pt);
      renderBoardIfVisible(activeStroke.boardId);
    });

    async function finishStroke() {
      if (!activeStroke) return;
      clearInterval(emitTimer);
      flushLivePoints();

      let completed = activeStroke;
      activeStroke = null;
      state.liveStrokes.delete(completed.id);

      let snappedToShape = false;
      if (completed.kind === 'stroke' && completed.tool === 'pen' && state.brushType === 'brush') {
        if (isHorizontalBarStroke(completed.points)) {
          const b = getStrokeBounds(completed.points);
          const avgY = Number(((b.minY + b.maxY) / 2).toFixed(4));
          completed = { ...completed, kind: 'line', tool: 'line', points: [[b.minX, avgY], [b.maxX, avgY]] };
          snappedToShape = true;
        } else if (state.autoShape) {
          const snapped = detectSimpleShape(completed.points);
          if (snapped) {
            completed = { ...completed, kind: snapped.kind, tool: snapped.kind, points: snapped.points };
            snappedToShape = true;
          }
        }
      }

      ensureBoard(completed.boardId);
      state.redoStacks[completed.boardId] = [];
      state.boards[completed.boardId].strokes.push(completed);
      renderBoardIfVisible(completed.boardId);

      if (state.socket) {
        state.socket.emit('board:stroke-commit', { boardId: completed.boardId, stroke: completed });
      }

      if (snappedToShape && state.pendingMagicBatch.length > 0) {
        clearTimeout(state.magicTimer);
        await processMagicHandwritingBatch();
        delete state.writeCursors[completed.boardId];
      } else if (completed.isAutoWrite && !snappedToShape) {
        state.pendingMagicBoardId = completed.boardId;
        state.pendingMagicBatch.push(completed);
        clearTimeout(state.magicTimer);
        state.magicTimer = setTimeout(processMagicHandwritingBatch, 1150);
      }
    }

    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', finishStroke);
  }

  // ---------- UNDO / REDO / CLEAR (Immediate Optimistic + Synced) ----------
  function performUndo() {
    const boardId = getActiveBoardIdForToolbar();
    if (!boardId || !canLocalUserDrawOn(boardId)) return;
    clearTimeout(state.magicTimer);
    state.pendingMagicBatch = [];

    ensureBoard(boardId);
    const board = state.boards[boardId];
    if (!state.redoStacks[boardId]) state.redoStacks[boardId] = [];

    if (board.strokes.length === 0 && state.clearedSnapshots[boardId]?.length) {
      board.strokes = state.clearedSnapshots[boardId];
      delete state.clearedSnapshots[boardId];
    } else if (board.strokes.length > 0) {
      if (state.self?.role === 'teacher') {
        const popped = board.strokes.pop();
        if (popped) state.redoStacks[boardId].push(popped);
      } else {
        for (let i = board.strokes.length - 1; i >= 0; i -= 1) {
          if (board.strokes[i].authorClientId === state.clientId) {
            const [popped] = board.strokes.splice(i, 1);
            if (popped) state.redoStacks[boardId].push(popped);
            break;
          }
        }
      }
    }
    renderBoardIfVisible(boardId);
    if (state.socket) state.socket.emit('board:undo', { boardId });
  }

  function performRedo() {
    const boardId = getActiveBoardIdForToolbar();
    if (!boardId || !canLocalUserDrawOn(boardId)) return;
    const stack = state.redoStacks[boardId];
    if (stack && stack.length > 0) {
      const restored = stack.pop();
      ensureBoard(boardId);
      state.boards[boardId].strokes.push(restored);
      renderBoardIfVisible(boardId);
    }
    if (state.socket) state.socket.emit('board:redo', { boardId });
  }

  function performClear() {
    const boardId = getActiveBoardIdForToolbar();
    if (!boardId || !canLocalUserDrawOn(boardId)) return;
    clearTimeout(state.magicTimer);
    state.pendingMagicBatch = [];
    delete state.writeCursors[boardId];

    ensureBoard(boardId);
    if (state.boards[boardId].strokes.length > 0) {
      state.clearedSnapshots[boardId] = state.boards[boardId].strokes.slice();
    }
    state.boards[boardId].strokes = [];
    state.redoStacks[boardId] = [];
    renderBoardIfVisible(boardId);
    if (state.socket) state.socket.emit('board:clear', { boardId });
    showToast('Board cleared (Undo to restore)');
  }

  // ---------- TOUCH SWIPE GESTURE ----------
  let touchStartX = null, touchStartY = null, touchCount = 0;

  el.boardStage.addEventListener('touchstart', (e) => {
    touchCount = e.touches.length;
    if (e.touches.length === 1 || e.touches.length === 2) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
  }, { passive: true });

  el.boardStage.addEventListener('touchend', (e) => {
    if (state.splitMode || touchStartX === null) return;
    if (state.penLock && touchCount < 2) {
      touchStartX = null;
      return;
    }
    const endTouch = e.changedTouches[0];
    const dx = endTouch.clientX - touchStartX;
    const dy = endTouch.clientY - touchStartY;
    touchStartX = null;
    if (Math.abs(dx) > 65 && Math.abs(dy) < 50) {
      setActiveScreen(dx < 0 ? 'student' : 'teacher');
    }
  }, { passive: true });

  function appendChatMessage(msg) {
    const div = document.createElement('div');
    div.className = 'chat-bubble';
    div.innerHTML = `<div class="chat-meta">${escapeHtml(msg.senderName)} (${msg.senderRole})</div><div>${escapeHtml(msg.text)}</div>`;
    el.chatMessages.appendChild(div);
    el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------- HEADER ORIGIN-AWARE MENUS (File / Edit / View) ----------
  function openHeaderMenu(kind, triggerEl) {
    const isSame = !el.headerMenuPopover.classList.contains('hidden') && el.headerMenuPopover.dataset.kind === kind;
    closeAllPopovers();
    if (isSame) return;

    el.headerMenuPopover.dataset.kind = kind;
    const r = triggerEl.getBoundingClientRect();
    el.headerMenuPopover.style.left = `${r.left}px`;
    el.headerMenuPopover.style.top = `${r.bottom + 6}px`;

    const items =
      kind === 'file'
        ? [
            { label: '💾 Save Board PNG', action: () => el.savePngBtn.click() },
            { label: '↗ Copy Class Code', action: () => el.copyCodeBtn.click() },
            { label: '🗑️ Clear Board', action: performClear },
          ]
        : kind === 'edit'
          ? [
              { label: '↩ Undo', action: performUndo },
              { label: '↪ Redo', action: performRedo },
              { label: '↵ New Line', action: () => el.newLineBtn.click() },
            ]
          : [
              { label: state.theme === 'dark' ? '☀️ Light Theme' : '🌙 Dark Theme', action: () => el.themeToggleBtn.click() },
              { label: state.splitMode ? '▢ Single View' : '◫ Split View', action: () => el.splitViewBtn.click() },
              { label: state.penLock ? '🔓 Unlock Swipe' : '🔒 Lock Swipe', action: () => el.penLockBtn.click() },
              { label: '⋮⋮ Cycle Background', action: () => el.templateBtn.click() },
            ];

    el.headerMenuContent.innerHTML = '';
    items.forEach((it) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'header-menu-item';
      b.textContent = it.label;
      b.onclick = () => {
        closeAllPopovers();
        it.action();
      };
      el.headerMenuContent.appendChild(b);
    });

    el.headerMenuPopover.classList.remove('hidden');
    setOriginFromTrigger(el.headerMenuPopover, triggerEl);
  }

  // ---------- UI EVENT WIRING ----------
  el.fileMenuBtn.addEventListener('click', (e) => { e.stopPropagation(); openHeaderMenu('file', el.fileMenuBtn); });
  el.editMenuBtn.addEventListener('click', (e) => { e.stopPropagation(); openHeaderMenu('edit', el.editMenuBtn); });
  el.viewMenuBtn.addEventListener('click', (e) => { e.stopPropagation(); openHeaderMenu('view', el.viewMenuBtn); });

  el.brushMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const wasOpen = !el.brushPopover.classList.contains('hidden');
    closeAllPopovers();
    if (!wasOpen) {
      el.brushPopover.classList.remove('hidden');
      setOriginFromTrigger(el.brushPopover, el.brushMenuBtn);
    }
  });

  el.shapesMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const wasOpen = !el.shapesPopover.classList.contains('hidden');
    closeAllPopovers();
    if (!wasOpen) {
      el.shapesPopover.classList.remove('hidden');
      setOriginFromTrigger(el.shapesPopover, el.shapesMenuBtn);
    }
  });

  el.activeColorTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const wasOpen = !el.palettePopover.classList.contains('hidden');
    closeAllPopovers();
    if (!wasOpen) {
      el.palettePopover.classList.remove('hidden');
      setOriginFromTrigger(el.palettePopover, el.activeColorTrigger);
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.origin-menu') && !e.target.closest('.menu-text-btn')) {
      closeAllPopovers();
    }
  });

  document.querySelectorAll('.brush-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.brushType = btn.dataset.brush;
      document.querySelectorAll('.brush-item').forEach((b) => b.classList.toggle('active', b === btn));
      selectTool('pen');
      closeAllPopovers();
      showToast(`Brush: ${btn.querySelector('span').textContent}`);
    });
  });

  document.querySelectorAll('.shape-tile').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectTool(btn.dataset.tool);
      closeAllPopovers();
    });
  });

  document.querySelectorAll('.color-dot, .pal-dot').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectColor(btn.dataset.color);
    });
  });

  el.customColorWheel.addEventListener('input', (e) => {
    selectColor(e.target.value);
  });

  el.brushSizeSlider.addEventListener('input', (e) => {
    state.lineWidth = Number(e.target.value);
  });

  el.brushOpacitySlider.addEventListener('input', (e) => {
    state.opacity = Number(e.target.value) / 100;
  });

  el.createRoomForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showLobbyError('');
    const name = el.teacherNameInput.value.trim();
    const className = el.classNameInput.value.trim();
    const customCode = el.customCodeInput.value.trim();
    if (!name) return;

    setButtonProgress(el.startClassSubmitBtn, 'loading');
    showSkeletonHandoff();
    localStorage.setItem(STORAGE_NAME, name);

    if (!state.socket || !state.socket.connected) {
      await checkServerHealth(state.serverUrl);
      if (!state.socket || !state.socket.connected) {
        setButtonProgress(el.startClassSubmitBtn, 'idle');
        hideSkeletonHandoff();
        return showLobbyError('Unable to reach server. Please check your internet connection.');
      }
    }

    await initLocalMedia(true, false);
    state.socket.emit(
      'room:create',
      { name, className, customCode, clientId: state.clientId, micMuted: state.micMuted, camOff: state.camOff },
      (resp) => {
        if (!resp || !resp.ok) {
          setButtonProgress(el.startClassSubmitBtn, 'idle');
          hideSkeletonHandoff();
          return showLobbyError(resp?.error || 'Could not create class');
        }
        setButtonProgress(el.startClassSubmitBtn, 'done');
        enterClassroom(resp);
      }
    );
  });

  el.joinRoomForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showLobbyError('');
    const name = el.studentNameInput.value.trim();
    const roomCode = el.joinCodeInput.value.trim().toUpperCase();
    if (!name || !roomCode) return;

    setButtonProgress(el.joinClassSubmitBtn, 'loading');
    showSkeletonHandoff();
    localStorage.setItem(STORAGE_NAME, name);

    if (!state.socket || !state.socket.connected) {
      await checkServerHealth(state.serverUrl);
      if (!state.socket || !state.socket.connected) {
        setButtonProgress(el.joinClassSubmitBtn, 'idle');
        hideSkeletonHandoff();
        return showLobbyError('Unable to reach server. Please check your internet connection.');
      }
    }

    await initLocalMedia(el.joinWithMic.checked, el.joinWithCam.checked);
    state.socket.emit(
      'room:join',
      { name, roomCode, role: 'student', clientId: state.clientId, micMuted: state.micMuted, camOff: state.camOff },
      (resp) => {
        if (!resp || !resp.ok) {
          setButtonProgress(el.joinClassSubmitBtn, 'idle');
          hideSkeletonHandoff();
          return showLobbyError(resp?.error || 'Could not join class');
        }
        setButtonProgress(el.joinClassSubmitBtn, 'done');
        enterClassroom(resp);
      }
    );
  });

  el.tabTeacherBoard.addEventListener('click', () => setActiveScreen('teacher'));
  el.tabStudentBoard.addEventListener('click', () => setActiveScreen('student'));
  el.swipeToStudentBtn.addEventListener('click', () => setActiveScreen('student'));
  el.swipeToTeacherBtn.addEventListener('click', () => setActiveScreen('teacher'));

  el.themeToggleBtn.addEventListener('click', () => {
    triggerToggleSquash(el.themeToggleBtn);
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  el.splitViewBtn.addEventListener('click', () => {
    triggerToggleSquash(el.splitViewBtn);
    state.splitMode = !state.splitMode;
    el.splitViewBtn.textContent = state.splitMode ? '◫ On' : '◫ Off';
    el.splitViewBtn.classList.toggle('btn-primary', state.splitMode);
    el.boardTrack.classList.toggle('split-mode', state.splitMode);
    if (!state.splitMode) setActiveScreen(state.activeScreen);
    setTimeout(resizeCanvases, 60);
  });

  el.penLockBtn.addEventListener('click', () => {
    triggerToggleSquash(el.penLockBtn);
    state.penLock = !state.penLock;
    el.penLockBtn.textContent = state.penLock ? '🔒 Locked' : '🔓 Unlocked';
    el.penLockBtn.classList.toggle('btn-primary', state.penLock);
    showToast(state.penLock ? 'Swipe Locked' : 'Swipe Free');
  });

  el.copyCodeBtn.addEventListener('click', async () => {
    if (!state.roomCode) return;
    try {
      await navigator.clipboard.writeText(state.roomCode);
      showToast(`Code ${state.roomCode} copied!`);
    } catch {
      showToast(`Class Code: ${state.roomCode}`);
    }
  });

  document.querySelectorAll('.ftool-btn[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => selectTool(btn.dataset.tool));
  });

  function triggerNewLine() {
    const boardId = getActiveBoardIdForToolbar();
    if (!boardId) return;
    if (state.writeCursors[boardId]) {
      state.writeCursors[boardId].forceNewLine = true;
      showToast('↵ Next word on new line');
    } else {
      showToast('Write a word first, then tap ↵ Line');
    }
  }

  el.newLineBtn.addEventListener('click', triggerNewLine);

  window.addEventListener('keydown', (e) => {
    if (el.classroomView.classList.contains('hidden')) return;
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      performUndo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      performRedo();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      triggerNewLine();
    }
  });

  el.autoTextBtn.addEventListener('click', () => {
    triggerToggleSquash(el.autoTextBtn);
    state.autoText = !state.autoText;
    el.autoTextBtn.classList.toggle('active', state.autoText);
    showToast(state.autoText ? '✨ Auto-Text ON' : '✏️ Freehand Ink ON');
  });

  el.autoShapeBtn.addEventListener('click', () => {
    triggerToggleSquash(el.autoShapeBtn);
    state.autoShape = !state.autoShape;
    el.autoShapeBtn.classList.toggle('active', state.autoShape);
    showToast(state.autoShape ? '◯ Auto-Shape ON' : '◯ Auto-Shape OFF');
  });

  el.templateBtn.addEventListener('click', () => {
    const boardId = getActiveBoardIdForToolbar();
    if (!boardId || !canLocalUserDrawOn(boardId)) return;
    const order = ['dots', 'ruled', 'grid', 'blank', 'blackboard'];
    const cur = state.boards[boardId]?.template || 'dots';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    ensureBoard(boardId);
    state.boards[boardId].template = next;
    renderBoardIfVisible(boardId);
    updateTemplateButtonLabel();
    state.socket.emit('board:template', { boardId, template: next });
  });

  el.undoBtn.addEventListener('click', performUndo);
  el.redoBtn.addEventListener('click', performRedo);
  el.clearBtn.addEventListener('click', performClear);

  el.savePngBtn.addEventListener('click', () => {
    setButtonProgress(el.savePngBtn, 'loading');
    const boardId = getActiveBoardIdForToolbar();
    const canvas = boardId === 'teacher' ? el.teacherCanvas : el.studentCanvas;
    const link = document.createElement('a');
    link.download = `tutionboard-${state.roomCode || 'board'}-${boardId}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setButtonProgress(el.savePngBtn, 'done');
    showToast('Board saved as PNG');
  });

  el.zoomInBtn.addEventListener('click', () => {
    state.zoom = Math.min(2, Number((state.zoom + 0.15).toFixed(2)));
    el.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
    renderBothCanvases();
  });

  el.zoomOutBtn.addEventListener('click', () => {
    state.zoom = Math.max(0.6, Number((state.zoom - 0.15).toFixed(2)));
    el.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
    renderBothCanvases();
  });

  el.cancelBoardTextBtn.addEventListener('click', () => el.textInputOverlay.classList.add('hidden'));
  el.applyBoardTextBtn.addEventListener('click', () => {
    const val = el.boardTextInput.value.trim();
    el.textInputOverlay.classList.add('hidden');
    if (!val) return;
    if (state.pendingTextMode === 'speech-caption') {
      emitCaption(val, true);
      return;
    }
    const boardId = state.pendingTextBoardId || getActiveBoardIdForToolbar();
    if (!boardId || !canLocalUserDrawOn(boardId)) return;
    const item = {
      id: `${state.clientId}-${Date.now()}`,
      kind: state.pendingTextMode === 'sticky' ? 'sticky' : 'text',
      tool: state.pendingTextMode === 'sticky' ? 'sticky' : 'text',
      color: state.color,
      opacity: state.opacity,
      width: state.lineWidth,
      points: [state.pendingTextPos || [0.15, 0.2]],
      text: val,
      fontSize: 28,
      fill: '#fef08a',
      createdAt: Date.now(),
    };
    ensureBoard(boardId);
    state.boards[boardId].strokes.push(item);
    renderBoardIfVisible(boardId);
    state.socket.emit('board:stroke-commit', { boardId, stroke: item });
  });

  function toggleSpotlight() {
    if (state.self?.role !== 'teacher' || !state.selectedStudentBoardId) {
      showToast('Select a student board first to spotlight');
      return;
    }
    const next = state.spotlightBoardId === state.selectedStudentBoardId ? null : state.selectedStudentBoardId;
    state.socket.emit('teacher:spotlight-board', { boardId: next });
  }

  el.spotlightBoardBtn.addEventListener('click', toggleSpotlight);
  el.headerSpotlightBtn.addEventListener('click', toggleSpotlight);

  // Meet Controls & Hold-to-Confirm Leave
  el.micBtn.addEventListener('click', () => {
    triggerToggleSquash(el.micBtn);
    setMicMuted(!state.micMuted);
  });
  el.camBtn.addEventListener('click', () => toggleCamera());
  el.flipCamBtn.addEventListener('click', () => flipCamera());
  el.screenShareBtn.addEventListener('click', () => toggleScreenShare());
  el.screenShareCard.addEventListener('click', openExpandedScreenShare);
  el.sttBtn.addEventListener('click', () => toggleSTT());
  el.ccToggleBtn.addEventListener('click', () => {
    triggerToggleSquash(el.ccToggleBtn);
    state.captionsVisible = !state.captionsVisible;
    el.captionsBar.classList.toggle('hidden', !state.captionsVisible);
    el.ccToggleBtn.classList.toggle('active', state.captionsVisible);
  });
  el.closeCaptionsBtn.addEventListener('click', () => {
    state.captionsVisible = false;
    el.captionsBar.classList.add('hidden');
    el.ccToggleBtn.classList.remove('active');
  });
  el.pinCaptionBtn.addEventListener('click', () => {
    const text = el.captionMainText.textContent.trim();
    const boardId = getActiveBoardIdForToolbar();
    if (!text || !boardId || !canLocalUserDrawOn(boardId)) return;
    const item = {
      id: `${state.clientId}-cc-${Date.now()}`,
      kind: 'text',
      tool: 'text',
      color: state.color,
      opacity: state.opacity,
      width: 3,
      points: [[0.08, 0.14 + Math.random() * 0.45]],
      text,
      fontSize: 24,
    };
    ensureBoard(boardId);
    state.boards[boardId].strokes.push(item);
    renderBoardIfVisible(boardId);
    state.socket.emit('board:stroke-commit', { boardId, stroke: item });
  });

  // Liquid Heart reaction
  el.heartBtn.addEventListener('click', () => {
    el.heartBtn.classList.add('filled');
    setTimeout(() => el.heartBtn.classList.remove('filled'), 700);
    spawnLiquidHeart(state.self?.name);
    if (state.socket && state.roomCode) {
      state.socket.emit('board:reaction', { kind: 'heart' });
    }
  });

  // Hold-to-Confirm Leave Class
  let holdTimer = null;
  let holdProgressTimer = null;
  const holdFill = el.leaveBtn.querySelector('.hold-fill');

  function cancelLeaveHold() {
    clearTimeout(holdTimer);
    clearInterval(holdProgressTimer);
    if (holdFill) holdFill.style.width = '0%';
  }

  el.leaveBtn.addEventListener('pointerdown', () => {
    const start = Date.now();
    const duration = 650;
    clearInterval(holdProgressTimer);
    holdProgressTimer = setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / duration) * 100);
      if (holdFill) holdFill.style.width = `${pct}%`;
    }, 25);
    holdTimer = setTimeout(() => {
      cancelLeaveHold();
      leaveClassroom();
    }, duration);
  });
  el.leaveBtn.addEventListener('pointerup', cancelLeaveHold);
  el.leaveBtn.addEventListener('pointerleave', cancelLeaveHold);
  el.leaveBtn.addEventListener('pointercancel', cancelLeaveHold);

  el.closeVideoZoomBtn.addEventListener('click', () => {
    state.zoomedSocketId = null;
    state.zoomedScreenActive = false;
    el.videoZoomModal.classList.add('hidden');
    el.videoZoomStage.innerHTML = '';
  });

  el.handBtn.addEventListener('click', () => {
    triggerToggleSquash(el.handBtn);
    state.handRaised = !state.handRaised;
    updateMediaButtons();
    if (state.socket) state.socket.emit('media:state', { handRaised: state.handRaised });
  });

  el.toggleVideoBtn.addEventListener('click', () => {
    state.videoVisible = !state.videoVisible;
    el.videoStrip.classList.toggle('hidden', !state.videoVisible);
    updateMediaButtons();
    setTimeout(resizeCanvases, 60);
  });
  el.collapseVideoBtn.addEventListener('click', () => {
    state.videoVisible = false;
    el.videoStrip.classList.add('hidden');
    updateMediaButtons();
    setTimeout(resizeCanvases, 60);
  });

  el.langMenuBtn.addEventListener('click', () => {
    el.speakLangSelect.value = state.speakLang;
    el.captionTargetSelect.value = state.captionTarget;
    el.langModal.classList.remove('hidden');
  });
  el.closeLangModalBtn.addEventListener('click', () => el.langModal.classList.add('hidden'));
  el.saveLangBtn.addEventListener('click', () => {
    state.speakLang = el.speakLangSelect.value;
    state.captionTarget = el.captionTargetSelect.value;
    localStorage.setItem(STORAGE_SPEAK_LANG, state.speakLang);
    localStorage.setItem(STORAGE_CAPTION_TARGET, state.captionTarget);
    updateLangBadge();
    if (state.lastCaption) renderCaptionOverlay(state.lastCaption);
    el.langModal.classList.add('hidden');
    if (state.sttActive) {
      stopSTT();
      toggleSTT();
    }
    showToast(`Language: ${el.langBadgeText.textContent}`);
  });

  el.settingsBtn.addEventListener('click', () => {
    el.geminiApiKeyInput.value = state.geminiApiKey;
    el.settingsModal.classList.remove('hidden');
  });
  el.closeSettingsBtn.addEventListener('click', () => el.settingsModal.classList.add('hidden'));
  el.saveSettingsBtn.addEventListener('click', () => {
    state.geminiApiKey = el.geminiApiKeyInput.value.trim();
    localStorage.setItem(STORAGE_GEMINI_KEY, state.geminiApiKey);
    el.settingsModal.classList.add('hidden');
    showToast('Settings saved');
  });

  function openDrawer(tab) {
    el.sideDrawer.classList.remove('hidden');
    const isPeople = tab === 'people';
    el.drawerTabPeople.classList.toggle('active', isPeople);
    el.drawerTabChat.classList.toggle('active', !isPeople);
    el.drawerPeopleBody.classList.toggle('hidden', !isPeople);
    el.drawerChatBody.classList.toggle('hidden', isPeople);
    setTimeout(() => {
      updateGlideIndicator(
        el.drawerTabPeople.parentElement,
        el.drawerGlideIndicator,
        isPeople ? el.drawerTabPeople : el.drawerTabChat
      );
    }, 10);
    if (!isPeople) {
      state.unreadChat = 0;
      el.chatUnread.classList.add('hidden');
    }
  }

  el.peopleHeaderBtn.addEventListener('click', () => openDrawer('people'));
  el.chatBtn.addEventListener('click', () => openDrawer('chat'));
  el.drawerTabPeople.addEventListener('click', () => openDrawer('people'));
  el.drawerTabChat.addEventListener('click', () => openDrawer('chat'));
  el.closeDrawerBtn.addEventListener('click', () => el.sideDrawer.classList.add('hidden'));

  el.chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = el.chatInput.value.trim();
    if (!text || !state.socket) return;
    state.socket.emit('chat:send', { text });
    el.chatInput.value = '';
  });

  setupCanvasInput(el.teacherCanvas, () => 'teacher');
  setupCanvasInput(el.studentCanvas, () => state.selectedStudentBoardId);
  window.addEventListener('resize', () => {
    resizeCanvases();
    updateGlideIndicator(
      el.tabTeacherBoard.parentElement,
      el.boardGlideIndicator,
      state.activeScreen === 'teacher' ? el.tabTeacherBoard : el.tabStudentBoard
    );
  });

  const savedName = localStorage.getItem(STORAGE_NAME) || '';
  if (savedName) {
    el.teacherNameInput.value = savedName;
    el.studentNameInput.value = savedName;
  }
  applyTheme(state.theme);
  updateLangBadge();
  initMagneticAndTilt();
  el.serverUrlInput.value = state.serverUrl;
  checkServerHealth(state.serverUrl);
})();
