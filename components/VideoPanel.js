/** A rounded video tile. Overlays (badges, buttons, matching state) go in children. */
export default function VideoPanel({ videoRef, panelRef, muted = false, mirror = false, showVideo = true, variant, children }) {
  return (
    <div className={`vp vp-${variant}`} ref={panelRef}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={`${mirror ? 'mirror' : ''} ${showVideo ? '' : 'hidden'}`}
      />
      {children}
    </div>
  );
}
