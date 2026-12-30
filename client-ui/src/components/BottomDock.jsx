import { memo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { VoiceBeam } from 'voice-glow';
import { Liquid } from 'liquid-gooey';
import {
  Mic, MicOff, Camera, CameraOff, SwitchCamera, MonitorUp,
  PhoneOff, Speech, Captions, Hand, Users, MessageSquare, Heart, ChevronUp, FolderUp,
} from 'lucide-react';

const REACTION_EMOJIS = ['❤️', '👍', '👏', '🎉', '🔥', '💡', '✅', '❓'];

export const BottomDock = memo(function BottomDock({
  micOn,
  onToggleMic,
  camOn,
  onToggleCam,
  onFlipCam,
  screenSharing,
  onToggleScreenShare,
  onLeaveClass,
  sttActive,
  onToggleStt,
  captionsEnabled,
  onToggleCaptions,
  captionTarget,
  onChangeCaptionTarget,
  handRaised,
  onToggleHand,
  role,
  onOpenPeople,
  onOpenChat,
  onOpenFiles,
  sharedFileCount,
  unreadChat,
  onSendReaction,
  hearts,
  activeCaption,
  localStream,
  theme,
}) {
  const [holdProgress, setHoldProgress] = useState(0);
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const holdTimerRef = useRef(null);
  const holdStartRef = useRef(0);

  const startLeaveHold = () => {
    clearInterval(holdTimerRef.current);
    holdStartRef.current = Date.now();
    holdTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / 850) * 100));
      setHoldProgress(pct);
      if (pct >= 100) {
        clearInterval(holdTimerRef.current);
        setHoldProgress(0);
        onLeaveClass();
      }
    }, 30);
  };

  const cancelLeaveHold = () => {
    clearInterval(holdTimerRef.current);
    setHoldProgress(0);
  };

  return (
    <>
      <AnimatePresence>
        {captionsEnabled && activeCaption ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="live-caption-bar"
          >
            <span className="cap-speaker">{activeCaption.senderName}:</span>
            <span className="cap-text">{activeCaption.text}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="floating-hearts-layer" aria-hidden="true">
        <AnimatePresence>
          {hearts.map((h) => (
            <motion.div
              key={h.id}
              initial={{ opacity: 0, y: 0, scale: 0.6, x: h.offsetX }}
              animate={{ opacity: [0, 1, 1, 0], y: -220, scale: [0.6, 1.25, 1] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.9, ease: 'easeOut' }}
              className="floating-heart-item"
            >
              <span className="heart-emoji">{h.emoji || '❤️'}</span>
              <span className="heart-sender">{h.senderName}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <footer className="bottom-dock-wrap">
        <div className="glass-pill-dock">
          {micOn ? (
            <VoiceBeam
              type="pill"
              look="glow"
              colorVariant="ocean"
              theme={theme === 'dark' ? 'dark' : 'light'}
              stream={localStream}
              scale={0.42}
            >
              <button
                type="button"
                className="dock-av-btn on"
                onClick={onToggleMic}
                title="Mute Microphone"
              >
                <Mic size={16} />
                <span>Mic</span>
              </button>
            </VoiceBeam>
          ) : (
            <button
              type="button"
              className="dock-av-btn muted"
              onClick={onToggleMic}
              title="Unmute Microphone"
            >
              <MicOff size={16} />
              <span>Muted</span>
            </button>
          )}

          <motion.button
            type="button"
            whileTap={{ scaleX: 1.12, scaleY: 0.88 }}
            className={`dock-av-btn ${camOn ? 'on' : ''}`}
            onClick={onToggleCam}
            title={camOn ? 'Turn Camera Off' : 'Turn Camera On'}
          >
            {camOn ? <Camera size={16} /> : <CameraOff size={16} />}
            <span>Cam</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            className="dock-av-btn"
            onClick={onFlipCam}
            title="Flip Front / Back Camera"
          >
            <SwitchCamera size={16} />
            <span className="hide-xs">Flip</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scaleX: 1.12, scaleY: 0.88 }}
            className={`dock-av-btn ${screenSharing ? 'sharing' : ''}`}
            onClick={onToggleScreenShare}
            title="Share Screen (keeps camera active)"
          >
            <MonitorUp size={16} />
            <span className="hide-xs">{screenSharing ? 'Stop Share' : 'Share'}</span>
          </motion.button>

          <motion.button
            type="button"
            className="dock-leave-btn"
            whileTap={{ scale: 0.95 }}
            onPointerDown={startLeaveHold}
            onPointerUp={cancelLeaveHold}
            onPointerLeave={cancelLeaveHold}
            onPointerCancel={cancelLeaveHold}
            title="Press & hold to leave classroom"
          >
            <span
              className="leave-hold-fill"
              style={{ width: `${holdProgress}%` }}
            />
            <PhoneOff size={15} />
            <span>{holdProgress > 0 ? 'Hold...' : 'Leave'}</span>
          </motion.button>
        </div>

        <div className="glass-pill-dock">
          {sttActive ? (
            <VoiceBeam
              type="pill"
              look="dither"
              colorVariant="sunset"
              theme={theme === 'dark' ? 'dark' : 'light'}
              level={0.65}
              scale={0.42}
            >
              <button
                type="button"
                className="dock-av-btn stt-on"
                onClick={onToggleStt}
                title="Stop Live Speech-to-Text"
              >
                <Speech size={16} />
                <span>Live Text</span>
              </button>
            </VoiceBeam>
          ) : (
            <button
              type="button"
              className="dock-av-btn"
              onClick={onToggleStt}
              title="Live Speech-to-Text"
            >
              <Speech size={16} />
              <span>Live Text</span>
            </button>
          )}

          <div className="cc-combo">
            <button
              type="button"
              className={`dock-av-btn cc-btn ${captionsEnabled ? 'on' : ''}`}
              onClick={onToggleCaptions}
              title="Toggle Live Captions"
            >
              <Captions size={15} />
              <span>CC</span>
            </button>
            <select
              className="cc-lang-select"
              value={captionTarget}
              onChange={(e) => onChangeCaptionTarget(e.target.value)}
              title="Caption Language"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
              <option value="original">Original</option>
            </select>
          </div>

          {role !== 'teacher' ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              className={`dock-av-btn ${handRaised ? 'warn' : ''}`}
              onClick={onToggleHand}
              title="Raise Hand"
            >
              <Hand size={16} />
            </motion.button>
          ) : null}

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            className="dock-av-btn hide-desktop"
            onClick={onOpenPeople}
            title="Participants"
          >
            <Users size={16} />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            className="dock-av-btn"
            onClick={onOpenFiles}
            title="Shared Files & PDFs"
          >
            <FolderUp size={16} />
            {sharedFileCount > 0 ? <span className="file-badge">{sharedFileCount}</span> : null}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            className="dock-av-btn"
            onClick={onOpenChat}
            title="Class Chat"
          >
            <MessageSquare size={16} />
            {unreadChat > 0 ? <span className="chat-badge">{unreadChat}</span> : null}
          </motion.button>

          <div className="reaction-combo">
            <Liquid blur={4} contrast={16} fill="rgba(244, 63, 94, 0.25)">
              <motion.button
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.85 }}
                className="liquid-heart-btn"
                onClick={() => onSendReaction('❤️')}
                title="Send Heart"
              >
                <Heart size={16} fill="#f43f5e" color="#f43f5e" />
              </motion.button>
            </Liquid>

            <button
              type="button"
              className="reaction-chevron-btn"
              onClick={() => setEmojiMenuOpen((o) => !o)}
              title="More Emojis"
            >
              <ChevronUp size={13} />
            </button>

            <AnimatePresence>
              {emojiMenuOpen ? (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.9 }}
                  className="emoji-picker-popover"
                >
                  {REACTION_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      className="emoji-pick-btn"
                      onClick={() => {
                        onSendReaction(em);
                        setEmojiMenuOpen(false);
                      }}
                    >
                      {em}
                    </button>
                  ))}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </footer>
    </>
  );
});
