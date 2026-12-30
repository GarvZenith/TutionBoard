import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Save, Share2, Undo2, Redo2, Trash2, Users, Settings,
  Megaphone, GraduationCap, PenTool, Sun, Moon, Columns2,
  ZoomIn, ZoomOut, Download, FileJson, Grid, Check, Lock, Unlock,
  FilePlus, FolderOpen, ImagePlus, Printer, FolderUp,
} from 'lucide-react';

export function TopHeaderBar({
  classTitle,
  roomCode,
  participantCount,
  role,
  activeScreen,
  onSelectScreen,
  splitView,
  onToggleSplit,
  allowStudentDraw,
  onToggleStudentDraw,
  spotlightActive,
  onToggleSpotlight,
  theme,
  onToggleTheme,
  zoom,
  onZoomChange,
  template,
  onCycleTemplate,
  onUndo,
  onRedo,
  onClear,
  onSavePng,
  onExportJson,
  onNewBoard,
  onOpenPdfOrFile,
  onImportImageToCanvas,
  onPrintBoard,
  onOpenFiles,
  sharedFileCount,
  onCopyCode,
  onOpenPeople,
  onOpenSettings,
}) {
  const [openMenu, setOpenMenu] = useState(null); // 'file' | 'edit' | 'view' | null
  const [copied, setCopied] = useState(false);
  const menuWrapRef = useRef(null);

  useEffect(() => {
    const onDocDown = (e) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('pointerdown', onDocDown);
    return () => window.removeEventListener('pointerdown', onDocDown);
  }, []);

  const handleCopy = () => {
    onCopyCode();
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <header className="tb-top-header">
      <div className="tb-top-left" ref={menuWrapRef}>
        <div className="tb-brand-chip">
          <span className="tb-logo-badge">TB</span>
          <span className="tb-class-name">{classTitle || 'Classroom'}</span>
          <button
            type="button"
            className="tb-code-pill"
            onClick={handleCopy}
            title="Copy Class Code"
          >
            <span>{roomCode}</span>
            {copied ? <Check size={12} /> : <Share2 size={12} />}
          </button>
        </div>

        <div className="tb-menubar">
          {['file', 'edit', 'view'].map((menuName) => (
            <div key={menuName} className="tb-menu-anchor">
              <button
                type="button"
                className={`tb-menu-trigger ${openMenu === menuName ? 'open' : ''}`}
                onClick={() => setOpenMenu((m) => (m === menuName ? null : menuName))}
              >
                {menuName[0].toUpperCase() + menuName.slice(1)}
              </button>

              <AnimatePresence>
                {openMenu === menuName ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.92, y: -6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.92, y: -6 }}
                    transition={{ type: 'spring', stiffness: 480, damping: 32 }}
                    className="tb-origin-menu"
                    style={{ transformOrigin: 'top left' }}
                  >
                    {menuName === 'file' ? (
                      <>
                        <button type="button" onClick={() => { onNewBoard?.(); setOpenMenu(null); }}>
                          <FilePlus size={15} /> New Board
                        </button>
                        <button type="button" onClick={() => { onOpenPdfOrFile?.(); setOpenMenu(null); }}>
                          <FolderOpen size={15} /> Open PDF / Document...
                        </button>
                        <button type="button" onClick={() => { onImportImageToCanvas?.(); setOpenMenu(null); }}>
                          <ImagePlus size={15} /> Import Image to Canvas
                        </button>
                        <div className="sel-sep" />
                        <button type="button" onClick={() => { onSavePng(); setOpenMenu(null); }}>
                          <Download size={15} /> Save as PNG
                        </button>
                        <button type="button" onClick={() => { onExportJson(); setOpenMenu(null); }}>
                          <FileJson size={15} /> Export Project JSON
                        </button>
                        <button type="button" onClick={() => { onPrintBoard?.(); setOpenMenu(null); }}>
                          <Printer size={15} /> Print
                        </button>
                        <div className="sel-sep" />
                        <button type="button" onClick={() => { onOpenFiles?.(); setOpenMenu(null); }}>
                          <FolderUp size={15} /> Shared Files ({sharedFileCount || 0})
                        </button>
                        <button type="button" onClick={() => { handleCopy(); setOpenMenu(null); }}>
                          <Share2 size={15} /> Copy Class Code
                        </button>
                      </>
                    ) : null}

                    {menuName === 'edit' ? (
                      <>
                        <button type="button" onClick={() => { onUndo(); setOpenMenu(null); }}>
                          <Undo2 size={15} /> Undo
                        </button>
                        <button type="button" onClick={() => { onRedo(); setOpenMenu(null); }}>
                          <Redo2 size={15} /> Redo
                        </button>
                        <button type="button" className="danger-item" onClick={() => { onClear(); setOpenMenu(null); }}>
                          <Trash2 size={15} /> Clear Active Board
                        </button>
                      </>
                    ) : null}

                    {menuName === 'view' ? (
                      <>
                        <button type="button" onClick={() => { onToggleTheme(); setOpenMenu(null); }}>
                          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                          {theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                        </button>
                        <button type="button" onClick={() => { onCycleTemplate(); setOpenMenu(null); }}>
                          <Grid size={15} /> Paper Style ({template})
                        </button>
                        <button type="button" onClick={() => { onToggleSplit(); setOpenMenu(null); }}>
                          <Columns2 size={15} /> {splitView ? 'Single Board View' : 'Split View'}
                        </button>
                        <div className="tb-menu-zoom-row">
                          <button type="button" onClick={() => onZoomChange(-0.15)}><ZoomOut size={14} /></button>
                          <span>{Math.round(zoom * 100)}%</span>
                          <button type="button" onClick={() => onZoomChange(0.15)}><ZoomIn size={14} /></button>
                        </div>
                      </>
                    ) : null}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          ))}
        </div>

        <div className="tb-quick-actions">
          <button type="button" className="tb-icon-btn" onClick={onSavePng} title="Save PNG">
            <Save size={15} />
          </button>
          <button type="button" className="tb-icon-btn" onClick={onUndo} title="Undo">
            <Undo2 size={15} />
          </button>
          <button type="button" className="tb-icon-btn" onClick={onRedo} title="Redo">
            <Redo2 size={15} />
          </button>
          <button type="button" className="tb-icon-btn danger" onClick={onClear} title="Clear Board">
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      <div className="tb-top-center">
        <div className="tb-board-switcher">
          <button
            type="button"
            className={`tb-tab-btn ${activeScreen === 'teacher' ? 'active' : ''}`}
            onClick={() => onSelectScreen('teacher')}
          >
            {activeScreen === 'teacher' ? (
              <motion.span
                layoutId="board-tab-pill"
                className="tb-tab-pill"
                transition={{ type: 'spring', stiffness: 520, damping: 36 }}
              />
            ) : null}
            <GraduationCap size={15} />
            <span>Teacher</span>
          </button>

          <button
            type="button"
            className={`tb-tab-btn ${activeScreen === 'student' ? 'active' : ''}`}
            onClick={() => onSelectScreen('student')}
          >
            {activeScreen === 'student' ? (
              <motion.span
                layoutId="board-tab-pill"
                className="tb-tab-pill"
                transition={{ type: 'spring', stiffness: 520, damping: 36 }}
              />
            ) : null}
            <PenTool size={15} />
            <span>Student</span>
          </button>
        </div>
      </div>

      <div className="tb-top-right">
        {role === 'teacher' ? (
          <>
            <button
              type="button"
              className={`tb-pill-btn ${allowStudentDraw ? 'active' : ''}`}
              onClick={onToggleStudentDraw}
              title="Allow Students on Teacher Board"
            >
              {allowStudentDraw ? <Unlock size={14} /> : <Lock size={14} />}
              <span className="hide-sm">{allowStudentDraw ? 'Unlocked' : 'Pen Lock'}</span>
            </button>
            <button
              type="button"
              className={`tb-pill-btn ${spotlightActive ? 'spotlight' : ''}`}
              onClick={onToggleSpotlight}
              title="Spotlight Student Board"
            >
              <Megaphone size={14} />
              <span className="hide-sm">Spotlight</span>
            </button>
          </>
        ) : null}

        <button
          type="button"
          className={`tb-pill-btn desktop-only ${splitView ? 'active' : ''}`}
          onClick={onToggleSplit}
          title="Split View"
        >
          <Columns2 size={14} />
        </button>

        <button type="button" className="tb-pill-btn" onClick={onOpenPeople} title="Participants">
          <Users size={14} />
          <span>{participantCount}</span>
        </button>

        <button type="button" className="tb-icon-btn" onClick={onOpenSettings} title="Settings">
          <Settings size={16} />
        </button>
      </div>
    </header>
  );
}
