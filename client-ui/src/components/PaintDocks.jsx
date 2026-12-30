import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ThinkingOrb } from 'thinking-orbs';
import {
  Pencil, PaintBucket, Pipette, Type, StickyNote, Shapes,
  Eraser, CornerDownLeft, Sparkles, CircleDot, ChevronDown, Grid, Plus,
  BoxSelect, Lasso, CheckSquare, ArrowLeftRight, Eraser as TrashIcon,
  Crop, RotateCw, FlipHorizontal, FlipVertical, ChevronLeft, ChevronRight,
  Check, Palette,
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
  transparentSelection,
  onToggleTransparentSelection,
  hasSelection,
  onSelectAll,
  onInvertSelection,
  onDeleteSelection,
  onRotateSelection,
  onFlipSelection,
  onCropToSelection,
  color,
  onSelectColor,
  lineWidth,
  onChangeWidth,
  opacity,
  onChangeOpacity,
}) {
  const [popover, setPopover] = useState(null); // 'select' | 'brushes' | 'shapes' | 'palette' | null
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

  const isSelectTool = tool === 'select_rect' || tool === 'select_lasso';
  const isShapeTool = SHAPE_KINDS.has(tool);
  const activeBrush = BRUSH_LIST.find((b) => b.id === brushType) || BRUSH_LIST[0];

  return (
    <div className="paint-top-dock" ref={dockRef}>
      <div className="dock-group">
        <div className="dock-popover-anchor">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            className={`dock-tool-btn ${isSelectTool ? 'active' : ''}`}
            onClick={() => {
              if (popover === 'select') setPopover(null);
              else {
                if (!isSelectTool) onSelectTool('select_rect');
                setPopover('select');
              }
            }}
            title="Select & Transform Objects (Move / Resize)"
          >
            {tool === 'select_lasso' ? <Lasso size={15} /> : <BoxSelect size={15} />}
            <ChevronDown size={11} />
          </motion.button>

          <AnimatePresence>
            {popover === 'select' ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -6 }}
                transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                className="dock-popover select-popover"
                style={{ transformOrigin: 'top left' }}
              >
                <div className="popover-title">Selection</div>
                <button
                  type="button"
                  className={`brush-row-btn ${tool === 'select_rect' ? 'active' : ''}`}
                  onClick={() => {
                    onSelectTool('select_rect');
                    setPopover(null);
                  }}
                >
                  <span className="sel-item-lbl"><BoxSelect size={14} /> Rectangle</span>
                </button>
                <button
                  type="button"
                  className={`brush-row-btn ${tool === 'select_lasso' ? 'active' : ''}`}
                  onClick={() => {
                    onSelectTool('select_lasso');
                    setPopover(null);
                  }}
                >
                  <span className="sel-item-lbl"><Lasso size={14} /> Free-form</span>
                </button>

                <div className="sel-sep" />

                <button
                  type="button"
                  className="brush-row-btn"
                  onClick={() => {
                    onSelectAll();
                    setPopover(null);
                  }}
                >
                  <span className="sel-item-lbl"><CheckSquare size={14} /> Select all</span>
                  <span className="kbd-hint">Ctrl+A</span>
                </button>
                <button
                  type="button"
                  className="brush-row-btn"
                  onClick={() => {
                    onInvertSelection();
                    setPopover(null);
                  }}
                >
                  <span className="sel-item-lbl"><ArrowLeftRight size={14} /> Invert selection</span>
                </button>
                <button
                  type="button"
                  className={`brush-row-btn ${transparentSelection ? 'active' : ''}`}
                  onClick={() => {
                    onToggleTransparentSelection();
                    setPopover(null);
                  }}
                >
                  <span className="sel-item-lbl">
                    {transparentSelection ? <Check size={14} /> : <span className="spacer-14" />}
                    Transparent selection
                  </span>
                </button>

                <div className="sel-sep" />

                <button
                  type="button"
                  className="brush-row-btn danger-row"
                  disabled={!hasSelection}
                  onClick={() => {
                    onDeleteSelection();
                    setPopover(null);
                  }}
                >
                  <span className="sel-item-lbl"><TrashIcon size={14} /> Delete</span>
                  <span className="kbd-hint">Delete</span>
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          className="dock-tool-btn"
          disabled={!hasSelection}
          onClick={onCropToSelection}
          title="Fit View to Selection"
        >
          <Crop size={14} />
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          className="dock-tool-btn"
          disabled={!hasSelection}
          onClick={onRotateSelection}
          title="Rotate Selection 90°"
        >
          <RotateCw size={14} />
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          className="dock-tool-btn"
          disabled={!hasSelection}
          onClick={() => onFlipSelection('h')}
          title="Flip Selection Horizontal"
        >
          <FlipHorizontal size={14} />
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          className="dock-tool-btn hide-xs"
          disabled={!hasSelection}
          onClick={() => onFlipSelection('v')}
          title="Flip Selection Vertical"
        >
          <FlipVertical size={14} />
        </motion.button>
      </div>

      <span className="dock-sep" />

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
          title="Text Box (Drag or Click Anywhere on Board)"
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

        {/* Compact Color, Size & Opacity dropdown for APK / small screens */}
        <div className="dock-popover-anchor mobile-palette-anchor">
          <button
            type="button"
            className={`dock-tool-btn ${popover === 'palette' ? 'active' : ''}`}
            onClick={() => setPopover((p) => (p === 'palette' ? null : 'palette'))}
            title="Colors, Brush Size & Opacity"
          >
            <span className="mini-color-circle" style={{ background: color }} />
            <Palette size={14} />
          </button>

          <AnimatePresence>
            {popover === 'palette' ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -6 }}
                transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                className="dock-popover mobile-palette-popover"
                style={{ transformOrigin: 'top right' }}
              >
                <div className="popover-title">Color &amp; Brush</div>
                <div className="mobile-swatch-grid">
                  {[...PAINT_COLORS_ROW1, ...PAINT_COLORS_ROW2].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      className={`paint-swatch ${color.toLowerCase() === hex.toLowerCase() ? 'active' : ''}`}
                      style={{ background: hex }}
                      onClick={() => {
                        onSelectColor(hex);
                        setPopover(null);
                      }}
                    />
                  ))}
                  <label className="color-wheel-btn mini-wheel" title="Custom Color">
                    <span className="wheel-ring" />
                    <Plus size={10} className="wheel-plus" />
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => onSelectColor(e.target.value)}
                    />
                  </label>
                </div>

                <div className="vertical-sliders-row" style={{ marginTop: 8 }}>
                  <div className="v-slider-col">
                    <span className="slider-lbl">Sz {lineWidth}</span>
                    <div className="v-range-wrap">
                      <input
                        type="range"
                        min="1"
                        max="32"
                        value={lineWidth}
                        onChange={(e) => onChangeWidth(Number(e.target.value))}
                        className="vertical-slider"
                      />
                    </div>
                  </div>
                  <div className="v-slider-col">
                    <span className="slider-lbl">Op {Math.round(opacity * 100)}%</span>
                    <div className="v-range-wrap">
                      <input
                        type="range"
                        min="15"
                        max="100"
                        value={Math.round(opacity * 100)}
                        onChange={(e) => onChangeOpacity(Number(e.target.value) / 100)}
                        className="vertical-slider"
                      />
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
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
  const [collapsed, setCollapsed] = useState(false);

  const handlePickCustom = (hex) => {
    onSelectColor(hex);
    setRecentColors((prev) => [hex, ...prev.filter((c) => c !== hex)].slice(0, 4));
  };

  return (
    <div className={`floating-left-wrap ${collapsed ? 'collapsed' : ''}`}>
      <AnimatePresence initial={false}>
        {!collapsed ? (
          <motion.aside
            key="paint-left-panel"
            initial={{ opacity: 0, x: -24, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -24, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className="paint-left-dock floating-card"
          >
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

            <div className="vertical-sliders-row">
              <div className="v-slider-col" title={`Size ${lineWidth}`}>
                <span className="slider-lbl">Sz {lineWidth}</span>
                <div className="v-range-wrap">
                  <input
                    type="range"
                    min="1"
                    max="32"
                    value={lineWidth}
                    onChange={(e) => onChangeWidth(Number(e.target.value))}
                    className="vertical-slider"
                  />
                </div>
              </div>

              <div className="v-slider-col" title={`Opacity ${Math.round(opacity * 100)}%`}>
                <span className="slider-lbl">Op {Math.round(opacity * 100)}%</span>
                <div className="v-range-wrap">
                  <input
                    type="range"
                    min="15"
                    max="100"
                    value={Math.round(opacity * 100)}
                    onChange={(e) => onChangeOpacity(Number(e.target.value) / 100)}
                    className="vertical-slider"
                  />
                </div>
              </div>
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>

      <motion.button
        type="button"
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.92 }}
        className="left-dock-arrow-btn"
        onClick={() => setCollapsed((c) => !c)}
        title={collapsed ? 'Expand Palette & Sliders' : 'Collapse Palette Bar'}
      >
        {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
      </motion.button>
    </div>
  );
}
