import { memo, useEffect, useRef, useState } from 'react';
import { BotAvatar } from 'bot-avatars';
import {
  Mic, MicOff, Video, Monitor, Maximize2, Hand, VolumeX, PenTool,
} from 'lucide-react';

const VideoTile = memo(function VideoTile({
  participant,
  isTeacherLocal,
  localStream,
  remoteStream,
  relayFrameUrl,
  onExpand,
  onTeacherMute,
}) {
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const [videoReady, setVideoReady] = useState(false);

  const isMicOn = participant.isLocal ? participant.micOn !== false && !participant.micMuted : !participant.micMuted;
  const isCamOn = participant.isLocal ? participant.camOn !== false && !participant.camOff : !participant.camOff;

  const activeStream = participant.isLocal ? localStream : remoteStream;
  const streamHasLiveVideo = Boolean(
    activeStream && isCamOn && activeStream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );
  const hasRelayImg = Boolean(relayFrameUrl && isCamOn);

  // Attach video stream and verify real non-empty decoded frame (prevents Android grey play button)
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (activeStream && streamHasLiveVideo) {
      if (el.srcObject !== activeStream) {
        el.srcObject = activeStream;
        setVideoReady(false);
      }
      el.play?.().catch(() => {});
    } else {
      setVideoReady(false);
      if (el.srcObject) el.srcObject = null;
    }
  }, [activeStream, streamHasLiveVideo]);

  // Attach dedicated audio element for every remote participant regardless of camera state
  useEffect(() => {
    const aud = audioRef.current;
    if (!aud || participant.isLocal) return;
    if (remoteStream && remoteStream.getAudioTracks().length > 0) {
      if (aud.srcObject !== remoteStream) {
        aud.srcObject = remoteStream;
      }
      aud.play?.().catch(() => {});
    } else if (aud.srcObject) {
      aud.srcObject = null;
    }
  }, [participant.isLocal, remoteStream]);

  const showVideoTag = streamHasLiveVideo && videoReady;

  return (
    <div
      className={`video-tile ${participant.handRaised ? 'hand-raised' : ''} ${isMicOn ? 'speaking-ring' : ''}`}
      onClick={() => onExpand(participant)}
    >
      <div className="video-tile-inner">
        {!participant.isLocal ? (
          <audio ref={audioRef} autoPlay playsInline style={{ display: 'none' }} />
        ) : null}

        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          onLoadedData={() => {
            if (videoRef.current && videoRef.current.videoWidth > 0) setVideoReady(true);
          }}
          onPlaying={() => {
            if (videoRef.current && videoRef.current.videoWidth > 0) setVideoReady(true);
          }}
          className={showVideoTag ? 'video-media' : 'video-media-hidden'}
        />

        {!showVideoTag && hasRelayImg ? (
          <img src={relayFrameUrl} alt={participant.name} className="video-media" />
        ) : null}

        {!showVideoTag && !hasRelayImg ? (
          <div className="video-avatar-fallback">
            <BotAvatar
              type="clover"
              state="default"
              size={40}
              color={participant.role === 'teacher' ? '#3b82f6' : '#10b981'}
            />
          </div>
        ) : null}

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
    </div>
  );
});

export const VideoSidebar = memo(function VideoSidebar({
  participants,
  localParticipant,
  localStream,
  remoteStreams,
  relayFrames,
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
            onExpand={onExpandParticipant}
            onTeacherMute={onTeacherMute}
          />
        ))}
      </div>

      {screenShareInfo?.active ? (
        <div
          id="screenShareCard"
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
        </div>
      ) : null}
    </aside>
  );
});
