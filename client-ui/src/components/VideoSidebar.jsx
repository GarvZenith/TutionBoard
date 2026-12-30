import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { BotAvatar } from 'bot-avatars';
import { VoiceBeam } from 'voice-glow';
import {
  Mic, MicOff, Video, Monitor, Maximize2, Hand, VolumeX, PenTool,
} from 'lucide-react';

function VideoTile({
  participant,
  isTeacherLocal,
  localStream,
  remoteStream,
  relayFrameUrl,
  localMicStream,
  theme,
  onExpand,
  onTeacherMute,
}) {
  const videoRef = useRef(null);
  const isMicOn = participant.isLocal ? participant.micOn !== false && !participant.micMuted : !participant.micMuted;
  const isCamOn = participant.isLocal ? participant.camOn !== false && !participant.camOff : !participant.camOff;
  const hasStream = participant.isLocal
    ? Boolean(localStream && isCamOn)
    : Boolean(remoteStream && isCamOn);
  const hasRelayImg = !hasStream && Boolean(relayFrameUrl && isCamOn);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const stream = participant.isLocal ? localStream : remoteStream;
    if (stream && el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      el.play?.().catch(() => {});
    }
  }, [participant.isLocal, localStream, remoteStream, hasStream]);

  return (
    <motion.div
      className={`video-tile ${participant.handRaised ? 'hand-raised' : ''}`}
      whileHover={{ scale: 1.02, rotateY: 2, rotateX: -1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      onClick={() => onExpand(participant)}
    >
      <VoiceBeam
        type="pill"
        look="glow"
        colorVariant={participant.role === 'teacher' ? 'ocean' : 'forest'}
        theme={theme === 'dark' ? 'dark' : 'light'}
        stream={participant.isLocal && isMicOn ? localMicStream : null}
        level={!participant.isLocal && isMicOn ? 0.32 : 0}
        scale={0.65}
        style={{ width: '100%', height: '100%', borderRadius: 12 }}
      >
        <div className="video-tile-inner">
          {hasStream ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted={participant.isLocal || participant.role === 'local'}
              className="video-media"
            />
          ) : hasRelayImg ? (
            <img src={relayFrameUrl} alt={participant.name} className="video-media" />
          ) : (
            <div className="video-avatar-fallback">
              <BotAvatar
                type="clover"
                state={isMicOn ? 'working' : 'default'}
                size={42}
                color={participant.role === 'teacher' ? '#3b82f6' : '#10b981'}
              />
            </div>
          )}

          <div className="video-tile-overlay">
            <span className="tile-name">
              {participant.name}
              {participant.role === 'teacher' ? ' (Host)' : ''}
            </span>
            <div className="tile-badges">
              {participant.handRaised ? (
                <span className="tile-chip warn" title="Hand Raised">
                  <Hand size={11} />
                </span>
              ) : null}
              {participant.canDrawOnTeacherBoard ? (
                <span className="tile-chip info" title="Can draw on Teacher Board">
                  <PenTool size={11} />
                </span>
              ) : null}
              <span className={`tile-chip ${isMicOn ? 'on' : 'off'}`}>
                {isMicOn ? <Mic size={11} /> : <MicOff size={11} />}
              </span>
            </div>
          </div>

          {isTeacherLocal && !participant.isLocal && isMicOn ? (
            <button
              type="button"
              className="tile-mute-btn"
              title="Mute Student"
              onClick={(e) => {
                e.stopPropagation();
                onTeacherMute(participant.socketId);
              }}
            >
              <VolumeX size={12} />
            </button>
          ) : null}
        </div>
      </VoiceBeam>
    </motion.div>
  );
}

export function VideoSidebar({
  participants,
  localParticipant,
  localStream,
  remoteStreams,
  relayFrames,
  theme,
  onExpandParticipant,
  onTeacherMute,
  screenShareInfo,
  localScreenStream,
  onExpandScreenShare,
}) {
  const screenVideoRef = useRef(null);

  useEffect(() => {
    const el = screenVideoRef.current;
    if (!el) return;
    if (screenShareInfo?.isLocal && localScreenStream) {
      el.srcObject = localScreenStream;
      el.play?.().catch(() => {});
    }
  }, [screenShareInfo?.isLocal, localScreenStream]);

  const localWithState = localParticipant
    ? {
        ...localParticipant,
        isLocal: true,
        micMuted: localParticipant.micMuted,
        camOff: localParticipant.camOff,
      }
    : null;
  const ordered = [
    ...(localWithState ? [localWithState] : []),
    ...participants.filter((p) => p.socketId !== localParticipant?.socketId),
  ];

  return (
    <aside className="video-sidebar">
      <div className="sidebar-section-head">
        <span className="sidebar-title">
          <Video size={14} /> Cameras
        </span>
        <span className="sidebar-count">{ordered.length} online</span>
      </div>

      <div className="video-grid">
        {ordered.map((p) => (
          <VideoTile
            key={p.socketId || p.clientId || p.name}
            participant={p}
            isTeacherLocal={localParticipant?.role === 'teacher'}
            localStream={localStream}
            remoteStream={remoteStreams[p.socketId]}
            relayFrameUrl={relayFrames[p.socketId]}
            localMicStream={!localParticipant?.micMuted ? localStream : null}
            theme={theme}
            onExpand={onExpandParticipant}
            onTeacherMute={onTeacherMute}
          />
        ))}
      </div>

      {screenShareInfo?.active ? (
        <motion.div
          id="screenShareCard"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="screen-share-card"
          onClick={onExpandScreenShare}
        >
          <div className="screen-share-head">
            <span>
              <Monitor size={13} /> {screenShareInfo.senderName || 'Screen Share'}
            </span>
            <span className="expand-hint">
              <Maximize2 size={12} /> Expand
            </span>
          </div>
          <div className="screen-share-preview">
            {screenShareInfo.isLocal && localScreenStream ? (
              <video ref={screenVideoRef} autoPlay playsInline muted className="screen-media" />
            ) : screenShareInfo.frameUrl ? (
              <img src={screenShareInfo.frameUrl} alt="Shared Screen" className="screen-media" />
            ) : (
              <div className="screen-waiting">Waiting for screen frame...</div>
            )}
          </div>
        </motion.div>
      ) : null}
    </aside>
  );
}
