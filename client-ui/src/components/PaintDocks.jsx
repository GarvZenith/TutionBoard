import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ThinkingOrb } from 'thinking-orbs';
import {
  Pencil, PaintBucket, Pipette, Type, StickyNote, Shapes,
  Eraser, CornerDownLeft, Sparkles, CircleDot, ChevronDown, Grid, Plus,
} from 'lucide-react';
import {
  BRUSH_LIST,
  SHAPE_LIST,
  SHAPE_KINDS,
  PAINT_COLORS_ROW1,
  PAINT_COLORS_ROW2,
  TEMPLATE_LABELS,
} from '../utils/canvasEngine';

export function TopPaintDock({
  tool,
  onSelectTool,
  brushType,
  onSelectBrush,
  autoWrite,
  onToggleAutoWrite,
  autoShape,
  onToggleAutoShape,
  ocrBusy,
  template,
  onCycleTemplate,
  onNewLine,
  theme,
}) {
  const [popover, setPopover] = useState(null); // 'brushes' | 'shapes' | null
  const dockRef = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (dockRef.current && !dockRef.current.contains(e.target)) {
        setPopover(null);
      }
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, []);

  const isShapeTool = SHAPE_KINDS.has(tool);
  const activeBrush = BRUSH_LIST.find((b) => b.id === brushType) || BRUSH_LIST[0];

  return (
    <div className="paint-top-dock" ref={dockRef}>
      <div className="dock-group">
        <div className="dock-popover-anchor">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            className={`dock-tool-btn ${tool === 'pen' ? 'active' : ''}`}
            onClick={() => {
              if (tool === 'pen') {
                setPopover((p) => (p === 'brushes' ? null : 'brushes'));
              } else {
                onSelectTool('pen');
              }
            }}
            title={`Brush: ${activeBrush.label}`}
          >
            <Pencil size={15} />
            <ChevronDown size={11} />
          </motion.button>

          <AnimatePresence>
            {popover === 'brushes' ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -6 }}
                transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                className="dock-popover brushes-popover"
                style={{ transformOrigin: 'top left' }}
              >
                <div className="popover-title">Brushes</div>
                {BRUSH_LIST.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`brush-row-btn ${brushType === b.id ? 'active' : ''}`}
                    onClick={() => {
                      onSelectBrush(b.id);
                      onSelectTool('pen');
                      setPopover(null);
                    }}
                  >
                    <span>{b.label}</span>
                    <span className={`brush-preview ${b.previewClass}`} />
                  </button>
                ))}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          className={`dock-tool-btn ${tool === 'fill' ? 'active' : ''}`}
          onClick={() => onSelectTool('fill')}
          title="Fill Bucket"
        >
          <PaintBucket size={15} />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          className={`dock-tool-btn ${tool === 'picker' ? 'active' : ''}`}
          onClick={() => onSelectTool('picker')}
          title="Eyedropper"
        >
          <Pipette size={15} />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          className={`dock-tool-btn ${tool === 'text' ? 'active' : ''}`}
          onClick={() => onSelectTool('text')}
          title="Text Box"
        >
          <Type size={15} />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          className={`dock-tool-btn ${tool === 'sticky' ? 'active' : ''}`}
          onClick={() => onSelectTool('sticky')}
          title="Sticky Note"
        >
          <StickyNote size={15} />
        </motion.button>

        <div className="dock-popover-anchor">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            className={`dock-tool-btn ${isShapeTool ? 'active' : ''}`}
            onClick={() => setPopover((p) => (p === 'shapes' ? null : 'shapes'))}
            title="Shapes (18)"
          >
            <Shapes size={15} />
            <ChevronDown size={11} />
          </motion.button>

          <AnimatePresence>
            {popover === 'shapes' ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -6 }}
                transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                className="dock-popover shapes-popover"
                style={{ transformOrigin: 'top center' }}
              >
                <div className="popover-title">Shapes</div>
                <div className="shapes-grid">
                  {SHAPE_LIST.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`shape-tile-btn ${tool === s.id ? 'active' : ''}`}
                      title={s.label}
                      onClick={() => {
                        onSelectTool(s.id);
                        setPopover(null);
                      }}
                    >
                      {s.glyph}
                    </button>
                  ))}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          className={`dock-tool-btn ${tool === 'eraser' ? 'active' : ''}`}
          onClick={() => onSelectTool('eraser')}
          title="Eraser"
        >
          <Eraser size={15} />
        </motion.button>
      </div>

      <span className="dock-sep" />

      <div className="dock-group">
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          className="dock-pill-btn"
          onClick={onNewLine}
          title="Start Next Writing Line"
        >
          <CornerDownLeft size={14} />
          <span>Line</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          className={`dock-pill-btn magic-btn ${autoWrite ? 'active' : ''}`}
          onClick={onToggleAutoWrite}
          title="Auto Convert Handwriting to Neat Text"
        >
          {ocrBusy ? (
            <ThinkingOrb
              state="solving"
              size={20}
              theme={theme === 'dark' ? 'dark' : 'light'}
            />
          ) : (
            <Sparkles size={14} />
          )}
          <span>Text</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          className={`dock-pill-btn ${autoShape ? 'active' : ''}`}
          onClick={onToggleAutoShape}
          title="Auto Snap Geometric Shapes"
        >
          <CircleDot size={14} />
          <span>Auto</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          className="dock-pill-btn hide-xs"
          onClick={onCycleTemplate}
          title="Switch Paper Style"
        >
          <Grid size={14} />
          <span>{TEMPLATE_LABELS[template] || template}</span>
        </motion.button>
      </div>
    </div>
  );
}

export function LeftPaintDock({
  color,
  onSelectColor,
  lineWidth,
  onChangeWidth,
  opacity,
  onChangeOpacity,
}) {
  const [recentColors, setRecentColors] = useState([]);

  const handlePickCustom = (hex) => {
    onSelectColor(hex);
    setRecentColors((prev) => [hex, ...prev.filter((c) => c !== hex)].slice(0, 5));
  };

  return (
    <aside className="paint-left-dock">
      <div className="active-color-badge" style={{ background: color }} title={`Current Color ${color}`} />

      <div className="paint-grid">
        {[...PAINT_COLORS_ROW1, ...PAINT_COLORS_ROW2].map((hex) => (
          <button
            key={hex}
            type="button"
            className={`paint-swatch ${color.toLowerCase() === hex.toLowerCase() ? 'active' : ''}`}
            style={{ background: hex }}
            onClick={() => onSelectColor(hex)}
            title={hex}
          />
        ))}
      </div>

      {recentColors.length > 0 ? (
        <div className="recent-colors-row">
          {recentColors.map((hex) => (
            <button
              key={hex}
              type="button"
              className="paint-swatch mini"
              style={{ background: hex }}
              onClick={() => onSelectColor(hex)}
            />
          ))}
        </div>
      ) : null}

      <label className="color-wheel-btn" title="Custom Color Picker">
        <span className="wheel-ring" />
        <Plus size={12} className="wheel-plus" />
        <input
          type="color"
          value={color}
          onChange={(e) => handlePickCustom(e.target.value)}
        />
      </label>

      <div className="dock-slider-group">
        <span className="slider-lbl">Size {lineWidth}</span>
        <input
          type="range"
          min="1"
          max="32"
          value={lineWidth}
          onChange={(e) => onChangeWidth(Number(e.target.value))}
          className="compact-slider"
        />
      </div>

      <div className="dock-slider-group">
        <span className="slider-lbl">Opacity {Math.round(opacity * 100)}%</span>
        <input
          type="range"
          min="15"
          max="100"
          value={Math.round(opacity * 100)}
          onChange={(e) => onChangeOpacity(Number(e.target.value) / 100)}
          className="compact-slider"
        />
      </div>
    </aside>
  );
}
