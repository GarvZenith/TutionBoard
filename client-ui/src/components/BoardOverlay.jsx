import { useState, useRef, useEffect } from 'react';
import { RotateCw, FlipHorizontal, Trash2, Check, X, GripHorizontal } from 'lucide-react';

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export function BoardOverlay({
  boardId,
  canvasRef,
  selectionState,
  marqueeRect,
  lassoPoints,
  textDragRect,
  inlineTextBox,
  onUpdateInlineText,
  onCommitInlineText,
  onCancelInlineText,
  onStartBoxDrag,
  onStartHandleDrag,
  onRotateSelection,
  onFlipSelection,
  onDeleteSelection,
  onClearSelection,
  textColor,
  hoverCursor,
  tool,
  lineWidth,
}) {
  const textareaRef = useRef(null);
  const [boxDragOrigin, setBoxDragOrigin] = useState(null);

  useEffect(() => {
    if (inlineTextBox && inlineTextBox.boardId === boardId) {
      setTimeout(() => textareaRef.current?.focus(), 30);
    }
  }, [inlineTextBox, boardId]);

  const showSelection = selectionState && selectionState.boardId === boardId && selectionState.box;
  const box = showSelection ? selectionState.box : null;

  const isInlineHere = inlineTextBox && inlineTextBox.boardId === boardId;

  return (
    <div className="board-overlay-layer">
      {/* Live hover cursor indicator visible in both Light & Dark themes */}
      {hoverCursor && hoverCursor.boardId === boardId && !isInlineHere ? (
        <div
          className={`high-contrast-cursor ${tool === 'eraser' ? 'eraser' : ''}`}
          style={{
            left: `${hoverCursor.xPct}%`,
            top: `${hoverCursor.yPct}%`,
            width: tool === 'eraser' ? Math.max(18, lineWidth * 3.2) : Math.max(10, lineWidth + 6),
            height: tool === 'eraser' ? Math.max(18, lineWidth * 3.2) : Math.max(10, lineWidth + 6),
          }}
        />
      ) : null}

      {/* Rectangle Selection or Text Box Drag Marquee */}
      {(marqueeRect && marqueeRect.boardId === boardId) || (textDragRect && textDragRect.boardId === boardId) ? (
        (() => {
          const r = marqueeRect?.boardId === boardId ? marqueeRect : textDragRect;
          const isTextMode = textDragRect?.boardId === boardId;
          const left = Math.min(r.x1, r.x2) * 100;
          const top = Math.min(r.y1, r.y2) * 100;
          const width = Math.abs(r.x2 - r.x1) * 100;
          const height = Math.abs(r.y2 - r.y1) * 100;
          return (
            <div
              className={`marquee-box ${isTextMode ? 'text-draft' : ''}`}
              style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
            />
          );
        })()
      ) : null}

      {/* Free-form Lasso Path */}
      {lassoPoints && lassoPoints.boardId === boardId && lassoPoints.points.length > 1 ? (
        <svg className="lasso-svg-overlay" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polygon
            points={lassoPoints.points.map((p) => `${(p[0] * 100).toFixed(2)},${(p[1] * 100).toFixed(2)}`).join(' ')}
            className="lasso-polygon-stroke"
          />
        </svg>
      ) : null}

      {/* Interactive Selection Transform Box (Transparent background: moves/scales selected strokes only) */}
      {box ? (
        <div
          className="selection-transform-box"
          style={{
            left: `${box.minX * 100}%`,
            top: `${box.minY * 100}%`,
            width: `${box.bw * 100}%`,
            height: `${box.bh * 100}%`,
          }}
          onPointerDown={(e) => {
            if (e.target.dataset.handle || e.target.closest('.sel-floating-bar')) return;
            e.stopPropagation();
            onStartBoxDrag(e, canvasRef.current);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <div className="sel-floating-bar">
            <button type="button" onClick={onRotateSelection} title="Rotate 90°">
              <RotateCw size={12} />
            </button>
            <button type="button" onClick={() => onFlipSelection('h')} title="Flip Horizontal">
              <FlipHorizontal size={12} />
            </button>
            <button type="button" className="danger" onClick={onDeleteSelection} title="Delete Selected">
              <Trash2 size={12} />
            </button>
            <button type="button" onClick={onClearSelection} title="Done (or double-click blank space)">
              <Check size={12} />
            </button>
          </div>

          {HANDLES.map((h) => (
            <span
              key={h}
              data-handle={h}
              className={`sel-handle handle-${h}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                onStartHandleDrag(e, h, canvasRef.current);
              }}
            />
          ))}
        </div>
      ) : null}

      {/* Inline Positioned Text Box */}
      {isInlineHere ? (
        <div
          className="inline-text-box-wrap"
          style={{
            left: `${inlineTextBox.x * 100}%`,
            top: `${inlineTextBox.y * 100}%`,
            width: `${Math.max(18, inlineTextBox.w * 100)}%`,
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div
            className="inline-text-drag-bar"
            onPointerDown={(e) => {
              e.stopPropagation();
              const rect = canvasRef.current?.getBoundingClientRect();
              if (!rect) return;
              setBoxDragOrigin({
                startX: e.clientX,
                startY: e.clientY,
                origX: inlineTextBox.x,
                origY: inlineTextBox.y,
                w: rect.width,
                h: rect.height,
              });
            }}
            onPointerMove={(e) => {
              if (!boxDragOrigin) return;
              const dx = (e.clientX - boxDragOrigin.startX) / Math.max(1, boxDragOrigin.w);
              const dy = (e.clientY - boxDragOrigin.startY) / Math.max(1, boxDragOrigin.h);
              onUpdateInlineText({
                x: Math.max(0.01, Math.min(0.85, boxDragOrigin.origX + dx)),
                y: Math.max(0.01, Math.min(0.85, boxDragOrigin.origY + dy)),
              });
            }}
            onPointerUp={() => setBoxDragOrigin(null)}
          >
            <GripHorizontal size={13} />
            <span>Text Box</span>
            <div className="inline-text-actions">
              <button type="button" onClick={onCommitInlineText} title="Place Text (Ctrl+Enter)">
                <Check size={12} /> Place
              </button>
              <button type="button" onClick={onCancelInlineText} title="Cancel">
                <X size={12} />
              </button>
            </div>
          </div>

          <textarea
            ref={textareaRef}
            className="inline-text-input"
            style={{ color: textColor }}
            rows={2}
            placeholder="Type here..."
            value={inlineTextBox.text}
            onChange={(e) => onUpdateInlineText({ text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
                e.preventDefault();
                onCommitInlineText();
              } else if (e.key === 'Escape') {
                onCancelInlineText();
              }
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
