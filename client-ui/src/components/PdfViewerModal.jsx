import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut,
  Maximize2, Minimize2, ImagePlus, FileText, Download,
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function PdfViewerModal({
  pdfState, // { fileName, url, page, sharedBy }
  onPageChange,
  onClose,
  onStampPageToBoard,
}) {
  const canvasRef = useRef(null);
  const docRef = useRef(null);
  const modalBoxRef = useRef(null);
  const [numPages, setNumPages] = useState(1);
  const [zoom, setZoom] = useState(1.25);
  const [fullscreen, setFullscreen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    if (!pdfState?.url) return undefined;
    let cancelled = false;
    setLoading(true);
    setErrMsg('');
    docRef.current = null;

    pdfjsLib
      .getDocument({ url: pdfState.url, withCredentials: false })
      .promise.then((doc) => {
        if (cancelled) return;
        docRef.current = doc;
        setNumPages(doc.numPages || 1);
        setLoading(false);
        renderPage(doc, pdfState.page || 1, zoom);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          setErrMsg(err?.message || 'Could not load PDF');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pdfState?.url]);

  const renderPage = async (doc, pageNum, scaleVal) => {
    const canvas = canvasRef.current;
    if (!doc || !canvas) return;
    const clamped = Math.max(1, Math.min(doc.numPages, pageNum));
    try {
      const page = await doc.getPage(clamped);
      const viewport = page.getViewport({ scale: scaleVal * Math.min(2, window.devicePixelRatio || 1) });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = `${Math.round(viewport.width / Math.min(2, window.devicePixelRatio || 1))}px`;
      canvas.style.height = `${Math.round(viewport.height / Math.min(2, window.devicePixelRatio || 1))}px`;
      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport }).promise;
    } catch {}
  };

  useEffect(() => {
    if (docRef.current && pdfState) {
      renderPage(docRef.current, pdfState.page || 1, zoom);
    }
  }, [pdfState?.page, zoom]);

  const toggleFullscreen = async () => {
    const next = !fullscreen;
    setFullscreen(next);
    try {
      if (next && modalBoxRef.current?.requestFullscreen) {
        await modalBoxRef.current.requestFullscreen();
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {}
  };

  if (!pdfState) return null;

  const curPage = Math.max(1, Math.min(numPages, pdfState.page || 1));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={modalBoxRef}
        className={`modal-box pdf-modal ${fullscreen ? 'is-fullscreen' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div className="pdf-title-wrap">
            <FileText size={16} />
            <h3>{pdfState.fileName || 'Shared PDF'}</h3>
            <span className="pdf-shared-by">by {pdfState.sharedBy || 'Class'}</span>
          </div>

          <div className="pdf-toolbar-controls">
            <button
              type="button"
              className="tb-icon-btn"
              disabled={curPage <= 1}
              onClick={() => onPageChange(curPage - 1)}
              title="Previous Page"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="pdf-page-ind">{curPage} / {numPages}</span>
            <button
              type="button"
              className="tb-icon-btn"
              disabled={curPage >= numPages}
              onClick={() => onPageChange(curPage + 1)}
              title="Next Page"
            >
              <ChevronRight size={16} />
            </button>

            <button
              type="button"
              className="tb-icon-btn"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
              title="Zoom Out"
            >
              <ZoomOut size={15} />
            </button>
            <button
              type="button"
              className="tb-icon-btn"
              onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
              title="Zoom In"
            >
              <ZoomIn size={15} />
            </button>

            <button
              type="button"
              className="tb-pill-btn"
              onClick={() => {
                const c = canvasRef.current;
                if (c) onStampPageToBoard?.(c.toDataURL('image/png'));
              }}
              title="Import This Page onto Whiteboard to Write On It"
            >
              <ImagePlus size={14} />
              <span className="hide-xs">Draw on Page</span>
            </button>

            <a
              href={pdfState.url}
              download={pdfState.fileName || 'document.pdf'}
              className="tb-icon-btn"
              title="Download PDF"
            >
              <Download size={15} />
            </a>

            <button
              type="button"
              className="tb-icon-btn"
              onClick={toggleFullscreen}
              title={fullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>

            <button type="button" className="icon-close" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="pdf-canvas-stage">
          {loading ? <div className="pdf-status-msg">Loading PDF pages...</div> : null}
          {errMsg ? <div className="pdf-status-msg err">{errMsg}</div> : null}
          <canvas ref={canvasRef} className="pdf-render-canvas" />
        </div>
      </div>
    </div>
  );
}
