import { useState } from 'react';
import { motion } from 'framer-motion';
import { BorderBeam } from 'border-beam';
import { MetalFx } from 'metal-fx';
import { BotAvatar } from 'bot-avatars';
import {
  Video, Mic, MicOff, Camera, CameraOff, ArrowRight,
  GraduationCap, Users, Sun, Moon, Settings, Sparkles, Check,
} from 'lucide-react';

export function LobbyView({
  theme,
  onToggleTheme,
  serverOnline,
  errorText,
  isJoining,
  onCreateClass,
  onJoinClass,
  onOpenSettings,
}) {
  const [teacherName, setTeacherName] = useState('');
  const [classTitle, setClassTitle] = useState('');
  const [customCode, setCustomCode] = useState('');

  const [studentName, setStudentName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinMicOn, setJoinMicOn] = useState(true);
  const [joinCamOn, setJoinCamOn] = useState(false);

  const [activeAction, setActiveAction] = useState(null); // 'create' | 'join' | null

  const handleCreate = (e) => {
    e.preventDefault();
    setActiveAction('create');
    onCreateClass({ teacherName, classTitle, customCode }, () => setActiveAction(null));
  };

  const handleJoin = (e) => {
    e.preventDefault();
    setActiveAction('join');
    onJoinClass(
      { studentName, joinCode, joinMicOn, joinCamOn },
      () => setActiveAction(null)
    );
  };

  return (
    <div className="lobby-shell">
      <div className="lobby-bg-glow" aria-hidden="true" />
      <div className="lobby-container">
        <header className="lobby-header">
          <div className="lobby-brand-row">
            <motion.div
              className="lobby-avatar-wrap"
              whileHover={{ scale: 1.06, rotate: 2 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            >
              <BotAvatar
                type="clover"
                state={isJoining ? 'working' : 'default'}
                size={46}
                color="#3b82f6"
                glasses="round"
              />
            </motion.div>
            <div>
              <div className="lobby-title-row">
                <h1 className="lobby-title">TutionBoard</h1>
                <span className={`server-status-pill ${serverOnline ? 'online' : 'connecting'}`}>
                  <span className="status-dot" />
                  {serverOnline ? 'Connected' : 'Connecting...'}
                </span>
              </div>
            </div>
          </div>

          <div className="lobby-header-actions">
            <motion.button
              type="button"
              className="icon-glass-btn"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.94 }}
              onClick={onToggleTheme}
              title="Toggle Theme"
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </motion.button>
            <motion.button
              type="button"
              className="icon-glass-btn"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.94 }}
              onClick={onOpenSettings}
              title="Settings"
            >
              <Settings size={18} />
            </motion.button>
          </div>
        </header>

        {errorText ? (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="lobby-error-banner"
          >
            {errorText}
          </motion.div>
        ) : null}

        <div className="lobby-grid">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lobby-card-shell"
          >
            <BorderBeam
              size="md"
              colorVariant="ocean"
              theme={theme === 'dark' ? 'dark' : 'light'}
              borderRadius={22}
              active={!isJoining}
            >
              <form className="lobby-card" onSubmit={handleCreate}>
                <div className="lobby-card-head">
                  <span className="card-icon teacher-icon">
                    <GraduationCap size={20} />
                  </span>
                  <h2>Start Class</h2>
                </div>

                <label className="field-block">
                  <span>Your Name</span>
                  <input
                    type="text"
                    placeholder="e.g. Garv Sir"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                  />
                </label>

                <label className="field-block">
                  <span>Class Title</span>
                  <input
                    type="text"
                    placeholder="e.g. Maths Batch"
                    value={classTitle}
                    onChange={(e) => setClassTitle(e.target.value)}
                  />
                </label>

                <label className="field-block">
                  <span>Class Code (Optional)</span>
                  <input
                    type="text"
                    maxLength={8}
                    placeholder="Auto generate"
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                  />
                </label>

                <div className="lobby-cta-wrap">
                  <MetalFx preset="chromatic" theme={theme === 'dark' ? 'dark' : 'light'} borderRadius={14}>
                    <motion.button
                      type="submit"
                      className="btn-primary magnetic-cta"
                      whileHover={{ scale: 1.015 }}
                      whileTap={{ scale: 0.98 }}
                      disabled={isJoining}
                    >
                      {activeAction === 'create' && isJoining ? (
                        <>
                          <Sparkles size={17} className="spin-soft" />
                          <span>Starting...</span>
                        </>
                      ) : (
                        <>
                          <Video size={17} />
                          <span>Start Class</span>
                          <ArrowRight size={16} />
                        </>
                      )}
                    </motion.button>
                  </MetalFx>
                </div>
              </form>
            </BorderBeam>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="lobby-card-shell"
          >
            <BorderBeam
              size="md"
              colorVariant="forest"
              theme={theme === 'dark' ? 'dark' : 'light'}
              borderRadius={22}
              active={!isJoining}
            >
              <form className="lobby-card" onSubmit={handleJoin}>
                <div className="lobby-card-head">
                  <span className="card-icon student-icon">
                    <Users size={20} />
                  </span>
                  <h2>Join Class</h2>
                </div>

                <label className="field-block">
                  <span>Your Name</span>
                  <input
                    type="text"
                    placeholder="e.g. Aarav"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                  />
                </label>

                <label className="field-block">
                  <span>Class Code</span>
                  <input
                    type="text"
                    maxLength={8}
                    placeholder="e.g. K8M4P2"
                    className="code-input"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  />
                </label>

                <div className="join-media-toggles">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    className={`media-chip-btn ${joinMicOn ? 'active' : ''}`}
                    onClick={() => setJoinMicOn((v) => !v)}
                  >
                    {joinMicOn ? <Mic size={15} /> : <MicOff size={15} />}
                    <span>Mic {joinMicOn ? 'On' : 'Off'}</span>
                    {joinMicOn ? <Check size={13} /> : null}
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    className={`media-chip-btn ${joinCamOn ? 'active' : ''}`}
                    onClick={() => setJoinCamOn((v) => !v)}
                  >
                    {joinCamOn ? <Camera size={15} /> : <CameraOff size={15} />}
                    <span>Camera {joinCamOn ? 'On' : 'Off'}</span>
                    {joinCamOn ? <Check size={13} /> : null}
                  </motion.button>
                </div>

                <div className="lobby-cta-wrap">
                  <MetalFx preset="silver" theme={theme === 'dark' ? 'dark' : 'light'} borderRadius={14}>
                    <motion.button
                      type="submit"
                      className="btn-success magnetic-cta"
                      whileHover={{ scale: 1.015 }}
                      whileTap={{ scale: 0.98 }}
                      disabled={isJoining}
                    >
                      {activeAction === 'join' && isJoining ? (
                        <>
                          <Sparkles size={17} className="spin-soft" />
                          <span>Joining...</span>
                        </>
                      ) : (
                        <>
                          <ArrowRight size={17} />
                          <span>Join Class</span>
                        </>
                      )}
                    </motion.button>
                  </MetalFx>
                </div>
              </form>
            </BorderBeam>
          </motion.div>
        </div>
      </div>

      {isJoining ? (
        <div className="skeleton-handoff-overlay">
          <div className="skeleton-card">
            <div className="skeleton-shimmer sk-bar" />
            <div className="skeleton-shimmer sk-board" />
            <div className="skeleton-shimmer sk-dock" />
            <p className="skeleton-label">Preparing Live Classroom...</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
