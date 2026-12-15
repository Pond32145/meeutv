'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createRealtime } from '../lib/realtime';
import { REGIONS, ALL_PROVINCES, T as t } from '../lib/data';
import { Logo, ThaiFlag } from '../components/Brand';
import AppHeader from '../components/AppHeader';
import AppFooter from '../components/AppFooter';
import ChatPanel from '../components/ChatPanel';
import SelfPip from '../components/SelfPip';
import ConnectionStatus from '../components/ConnectionStatus';
import MatchingOverlay from '../components/MatchingOverlay';
import Modal from '../components/Modal';
import SettingsModal from '../components/SettingsModal';
import ReportButton from '../components/ReportButton';
import VideoPanel from '../components/VideoPanel';
import VideoControls, { ChatInput, CountrySelector, GenderSelector, NextButton, StopButton } from '../components/VideoControls';

const ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ...(process.env.NEXT_PUBLIC_TURN_URL
    ? [{
        urls: process.env.NEXT_PUBLIC_TURN_URL,
        username: process.env.NEXT_PUBLIC_TURN_USERNAME,
        credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL,
      }]
    : []),
];

const load = (k, d) => {
  try {
    const v = localStorage.getItem('jp_' + k);
    return v == null ? d : JSON.parse(v);
  } catch {
    return d;
  }
};
const save = (k, v) => {
  try { localStorage.setItem('jp_' + k, JSON.stringify(v)); } catch {}
};

function applyTheme(mode, accent) {
  const d = document.documentElement;
  d.dataset.theme = mode === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : mode;
  d.dataset.accent = accent;
}

export default function Home() {
  const [ready, setReady] = useState(false); // hydrated prefs

  const [accepted, setAccepted] = useState(false);
  const [checks, setChecks] = useState([false, false, false]);
  const [camError, setCamError] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const [status, setStatus] = useState('idle'); // idle | searching | connected
  const [online, setOnline] = useState(0);
  const [partner, setPartner] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [remoteReady, setRemoteReady] = useState(false);
  const [socketUp, setSocketUp] = useState(true);
  const [endReason, setEndReason] = useState(''); // '' | 'left'
  const [info, setInfo] = useState(null); // footer modal: terms | privacy | help

  const [profile, setProfile] = useState({ gender: 'unspecified', province: '' });
  const [filter, setFilter] = useState({ gender: 'any', region: 'any' });
  const [mirror, setMirror] = useState(true);
  const [theme, setTheme] = useState('system');
  const [accent, setAccent] = useState('orange');
  const [autoNext, setAutoNext] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [strangerMuted, setStrangerMuted] = useState(false);
  const [devices, setDevices] = useState({ cams: [], mics: [] });
  const [camId, setCamId] = useState('');
  const [micId, setMicId] = useState('');

  const [showSettings, setShowSettings] = useState(false);
  const [permission, setPermission] = useState({ cam: 'unknown', mic: 'unknown' });
  const [showReport, setShowReport] = useState(false);
  const [toast, setToast] = useState('');
  const [notice, setNotice] = useState(null);
  const noticeTimer = useRef(null);

  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const pairRef = useRef(null);
  const pendingIce = useRef([]);
  const goneRef = useRef(() => {});
  const localStream = useRef(null);
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const statusRef = useRef('idle');
  const optsRef = useRef({});
  const autoNextRef = useRef(true);
  const typingTimer = useRef(null);
  const remotePanel = useRef(null);
  const tRef = useRef(t);
  optsRef.current = { profile, filter };
  autoNextRef.current = autoNext;

  const setStat = (s) => { statusRef.current = s; setStatus(s); };
  const addMsg = (from, text, state) => {
    if (from === 'sys') return notify(text); // system events pop up briefly instead of filling the chat
    const id = Math.random();
    setMessages((m) => [...m.slice(-199), { from, text, id, ts: Date.now(), state }]);
    return id;
  };
  const notify = (text) => {
    clearTimeout(noticeTimer.current);
    setNotice({ id: Math.random(), text });
    noticeTimer.current = setTimeout(() => setNotice(null), 3200);
  };
  const setMsgState = (id, state) => setMessages((m) => m.map((x) => (x.id === id ? { ...x, state } : x)));
  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 4000); };

  // ---- load prefs ------------------------------------------------------------
  useEffect(() => {
    setProfile(load('profile', { gender: 'unspecified', province: '' }));
    setFilter(load('filter', { gender: 'any', region: 'any' }));
    setMirror(load('mirror', true));
    setTheme(load('theme', 'system'));
    setAccent(load('accent', 'orange'));
    setAutoNext(load('autoNext', true));
    setCamId(load('camId', ''));
    setMicId(load('micId', ''));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    save('profile', profile); save('filter', filter);
    save('mirror', mirror); save('theme', theme); save('accent', accent); save('autoNext', autoNext); save('camId', camId); save('micId', micId);
  }, [ready, profile, filter, mirror, theme, accent, autoNext, camId, micId]);

  // Apply theme to <html>; "system" follows the OS and updates live.
  useEffect(() => {
    applyTheme(theme, accent);
    if (theme !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme('system', accent);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [theme, accent]);

  // ---- WebRTC --------------------------------------------------------------
  const closePeer = useCallback(() => {
    pairRef.current = null;
    pendingIce.current = [];
    if (pcRef.current) {
      pcRef.current.ontrack = pcRef.current.onicecandidate = pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    setRemoteReady(false);
    setPartner(null);
    setPartnerTyping(false);
  }, []);

  const createPeer = useCallback((pairId) => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;
    localStream.current?.getTracks().forEach((tr) => pc.addTrack(tr, localStream.current));
    pc.onicecandidate = (e) => {
      if (e.candidate) socketRef.current.emit('signal', { pairId, candidate: e.candidate });
    };
    pc.ontrack = (e) => {
      if (remoteVideo.current && remoteVideo.current.srcObject !== e.streams[0]) {
        remoteVideo.current.srcObject = e.streams[0];
      }
      setRemoteReady(true);
    };
    // The partner vanished without telling us (crash, lost network): don't leave a frozen frame on screen.
    let dropTimer;
    pc.oniceconnectionstatechange = () => {
      clearTimeout(dropTimer);
      const st = pc.iceConnectionState;
      if (pcRef.current !== pc) return;
      if (st === 'failed') goneRef.current();
      else if (st === 'disconnected') dropTimer = setTimeout(() => { if (pcRef.current === pc && pc.iceConnectionState !== 'connected') goneRef.current(); }, 6000);
    };
    return pc;
  }, []);

  const find = useCallback((type = 'find') => {
    if (statusRef.current === 'searching') return; // never send duplicate search requests
    closePeer();
    setEndReason('');
    setStat('searching');
    socketRef.current?.emit(type, optsRef.current);
  }, [closePeer]);

  const next = useCallback(() => {
    if (statusRef.current === 'connected') addMsg('sys', tRef.current.youSkipped);
    find('next');
  }, [find]);

  const nextRef = useRef(null);
  nextRef.current = next;

  const stop = useCallback(() => {
    socketRef.current?.emit('stop');
    closePeer();
    setEndReason('');
    setStat('idle');
    addMsg('sys', tRef.current.stopped);
  }, [closePeer]);

  // Phones: swipe the other person's video sideways to skip to the next one.
  useEffect(() => {
    if (!accepted) return;
    const el = remotePanel.current;
    if (!el) return;
    let sx = 0, sy = 0, dx = 0, tracking = false;
    const settle = () => { el.style.transition = 'transform .22s ease, opacity .22s ease'; el.style.transform = ''; el.style.opacity = ''; };
    const start = (e) => {
      if (statusRef.current !== 'connected' || e.touches.length !== 1 || e.target.closest?.('.pip')) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; tracking = true;
      el.style.transition = 'none';
    };
    const move = (e) => {
      if (!tracking) return;
      dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (Math.abs(dy) > Math.abs(dx) * 1.2) return; // mostly vertical: ignore
      el.style.transform = `translateX(${dx * 0.6}px) rotate(${dx / 70}deg)`;
      el.style.opacity = String(1 - Math.min(Math.abs(dx) / 400, 0.5));
    };
    const end = () => {
      if (!tracking) return;
      tracking = false;
      const go = Math.abs(dx) > 80;
      settle();
      if (go) nextRef.current?.();
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [accepted]);

  // ---- socket --------------------------------------------------------------
  useEffect(() => {
    if (!accepted) return;
    const s = createRealtime();
    socketRef.current = s;

    s.on('online', setOnline);
    s.on('searching', () => setStat('searching'));

    s.on('matched', async ({ pairId, initiator, partner }) => {
      closePeer();
      pairRef.current = pairId;
      setEndReason('');
      setPartner(partner);
      setMessages([]);
      setStat('connected');
      let hint = '';
      try {
        const n = Number(localStorage.getItem('jp_swipeHint') || 0);
        if (matchMedia('(pointer: coarse)').matches && n < 3) { hint = '\n' + tRef.current.swipeHint; localStorage.setItem('jp_swipeHint', String(n + 1)); }
      } catch {}
      addMsg('sys', `${tRef.current.connectedFrom} ${partner.province ? '📍 ' + partner.province : '📍 ประเทศไทย'}${hint}`);
      const pc = createPeer(pairId);
      if (initiator) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        s.emit('signal', { pairId, sdp: pc.localDescription });
      }
    });

    s.on('signal', async ({ pairId, sdp, candidate }) => {
      const pc = pcRef.current;
      if (!pc || pairId !== pairRef.current) return;
      try {
        if (sdp) {
          await pc.setRemoteDescription(sdp);
          for (const c of pendingIce.current) await pc.addIceCandidate(c);
          pendingIce.current = [];
          if (sdp.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            s.emit('signal', { pairId, sdp: pc.localDescription });
          }
        } else if (candidate) {
          if (pc.remoteDescription) await pc.addIceCandidate(candidate);
          else pendingIce.current.push(candidate);
        }
      } catch (err) {
        console.warn('signal error', err);
      }
    });

    const onPartnerLeft = () => {
      closePeer();
      addMsg('sys', tRef.current.partnerLeft);
      setEndReason('left');
      if (autoNextRef.current && statusRef.current !== 'idle') {
        setStat('searching');
        s.emit('find', optsRef.current);
      } else {
        s.emit('stop');
        setStat('idle');
      }
    };
    s.on('partner-left', onPartnerLeft);
    goneRef.current = onPartnerLeft;

    s.on('chat', (text) => { setPartnerTyping(false); addMsg('them', text); });
    s.on('typing', (on) => setPartnerTyping(on));
    s.on('rate-limited', () => flash(tRef.current.rateLimited));
    s.on('report-ok', () => flash(tRef.current.reportThanks));
    s.on('banned', ({ until }) => {
      closePeer();
      setStat('idle');
      flash(`${tRef.current.banned} ${new Date(until).toLocaleTimeString()}`);
    });
    s.on('geo-blocked', () => { setBlocked(true); setStat('idle'); });
    s.on('connect', () => setSocketUp(true));
    s.on('connect_error', () => setSocketUp(false));
    s.on('disconnect', () => { setSocketUp(false); closePeer(); setStat('idle'); });

    return () => { s.disconnect(); closePeer(); };
  }, [accepted, closePeer, createPeer]);

  // ---- media ---------------------------------------------------------------
  const refreshDevices = useCallback(async () => {
    const list = await navigator.mediaDevices.enumerateDevices();
    setDevices({
      cams: list.filter((d) => d.kind === 'videoinput'),
      mics: list.filter((d) => d.kind === 'audioinput'),
    });
  }, []);

  const startMedia = useCallback(async (cam = camId, mic = micId) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { deviceId: cam ? { ideal: cam } : undefined, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: { deviceId: mic ? { ideal: mic } : undefined, echoCancellation: true, noiseSuppression: true },
    });
    const old = localStream.current;
    localStream.current = stream;
    stream.getAudioTracks().forEach((tr) => (tr.enabled = micOn));
    if (localVideo.current) localVideo.current.srcObject = stream;
    // hot-swap tracks in an active call
    const pc = pcRef.current;
    if (pc) {
      for (const sender of pc.getSenders()) {
        const nt = stream.getTracks().find((tr) => tr.kind === sender.track?.kind);
        if (nt) await sender.replaceTrack(nt);
      }
    }
    old?.getTracks().forEach((tr) => tr.stop());
    await refreshDevices();
    return stream;
  }, [camId, micId, micOn, refreshDevices]);

  const enter = async () => {
    try {
      await startMedia();
      setCamError(false);
      save('accepted', true);
      setAccepted(true);
    } catch (e) {
      console.warn(e);
      setCamError(true);
    }
  };

  useEffect(() => {
    if (accepted && localVideo.current && localStream.current) localVideo.current.srcObject = localStream.current;
  }, [accepted]);

  useEffect(() => {
    localStream.current?.getAudioTracks().forEach((tr) => (tr.enabled = micOn));
  }, [micOn]);

  // ---- keyboard shortcuts ----------------------------------------------------
  useEffect(() => {
    if (!accepted) return;
    const onKey = (e) => {
      if (e.key !== 'Escape' || showSettings || showReport) return;
      e.preventDefault();
      if (statusRef.current === 'searching') return;
      if (statusRef.current === 'idle') find(); else next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [accepted, showSettings, showReport, find, next]);

  // ---- chat ------------------------------------------------------------------
  const send = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || status !== 'connected') return;
    socketRef.current.emit('typing', false);
    deliver(addMsg('me', text, 'sending'), text);
    setDraft('');
  };

  // Send with server acknowledgement: sending -> sent | failed (tap to retry)
  const deliver = (id, text) => {
    setMsgState(id, 'sending');
    socketRef.current.timeout(5000).emit('chat', text, (err, res) => {
      setMsgState(id, !err && res?.ok ? 'sent' : 'failed');
    });
  };
  const retry = (m) => {
    if (statusRef.current !== 'connected') return;
    deliver(m.id, m.text);
  };

  const onDraft = (v) => {
    setDraft(v);
    if (status !== 'connected') return;
    socketRef.current.emit('typing', true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socketRef.current?.emit('typing', false), 1500);
  };

  const report = (reason) => {
    socketRef.current.emit('report', reason);
    setShowReport(false);
    next();
  };


  const queryPermissions = useCallback(async () => {
    const ask = async (name) => {
      try { return (await navigator.permissions.query({ name })).state; } catch { return 'unknown'; }
    };
    setPermission({ cam: await ask('camera'), mic: await ask('microphone') });
  }, []);

  const openSettings = () => { queryPermissions(); refreshDevices().catch(() => {}); setShowSettings(true); };

  const saveSettings = async (d) => {
    setProfile((pr) => ({ ...pr, gender: d.gender, province: d.province }));
    setFilter({ region: d.filterRegion, gender: d.filterGender });
    setMirror(d.mirror);
    setTheme(d.theme);
    setAccent(d.accent);
    setAutoNext(d.autoNext);
    setShowSettings(false);
    if (d.camId !== (camId || devices.cams[0]?.deviceId || '') || d.micId !== (micId || devices.mics[0]?.deviceId || '')) {
      setCamId(d.camId);
      setMicId(d.micId);
      try { await startMedia(d.camId, d.micId); setCamError(false); } catch { setCamError(true); flash(tRef.current.camError); }
    }
  };

  const toggleFullscreen = () => {
    const el = remotePanel.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.();
  };

  // ---- render ----------------------------------------------------------------
  if (!ready) return null;

  if (blocked) {
    return (
      <main className="gate">
        <div className="gate-card">
          <Logo size="lg" />
          <h2><ThaiFlag className="flag-inline" /> {t.thaiOnly}</h2>
          <p className="muted">{t.geoBlocked}</p>
        </div>
      </main>
    );
  }

  if (!accepted) {
    const ok = checks.every(Boolean);
    return (
      <main className="gate">
        <div className="gate-card">
          <Logo size="lg" />
          <p className="muted">{t.tagline}</p>
          <h2>{t.gateTitle}</h2>
          {[t.gate1, t.gate2, t.gate3].map((label, i) => (
            <label key={i} className="check">
              <input
                type="checkbox"
                checked={checks[i]}
                onChange={(e) => setChecks((c) => c.map((x, j) => (j === i ? e.target.checked : x)))}
              />
              <span>{label}</span>
            </label>
          ))}
          {camError && <p className="error">{t.camError}</p>}
          <button className="btn btn-next btn-lg" disabled={!ok} onClick={enter}>{t.gateBtn}</button>
        </div>
      </main>
    );
  }

  // idle | searching | connecting | connected | disconnected | error
  const conn = !socketUp ? 'error'
    : status === 'searching' ? 'searching'
    : status === 'connected' ? (remoteReady ? 'connected' : 'connecting')
    : endReason === 'left' ? 'disconnected'
    : 'idle';
  const partnerLabel = partner ? (partner.province || 'ประเทศไทย') : '';
  const media = {
    cam: !!localStream.current?.getVideoTracks().some((tr) => tr.readyState === 'live'),
    mic: micOn,
    region: filter.region === 'any' ? t.anyRegion : REGIONS[filter.region]?.name || t.anyRegion,
  };

  return (
    <main className="app">
      <AppHeader online={online} onlineLabel={t.online} settingsLabel={t.settings} onSettings={openSettings} />

      <div className="shell">
        <section className="stage">
          <VideoPanel variant="remote" videoRef={remoteVideo} panelRef={remotePanel} muted={strangerMuted} showVideo={conn === 'connected'}>
            <MatchingOverlay state={conn} t={t} onStart={() => find()} onCancel={stop} media={media} />
            {notice && <div key={notice.id} className="notice" role="status">{notice.text}</div>}
            <SelfPip streamRef={localStream} mirror={mirror} label={t.you} />
            {partner && (
              <div className="badge"><ThaiFlag /> {partnerLabel}</div>
            )}
            <div className={`vp-actions ${conn === 'connected' ? '' : 'on-light'}`}>
              {conn === 'connected' && (
                <button className="icon-btn" title={strangerMuted ? t.unmuteStranger : t.muteStranger}
                  onClick={() => setStrangerMuted((m) => !m)}>{strangerMuted ? '🔇' : '🔊'}</button>
              )}
              <button className="icon-btn" title={t.fullscreen} onClick={toggleFullscreen}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" /></svg>
              </button>
              {status === 'connected' && <ReportButton label={t.report} onClick={() => setShowReport(true)} />}
            </div>
          </VideoPanel>

          <VideoPanel variant="local" videoRef={localVideo} muted mirror={mirror}>
            <div className="badge badge-sm"><ThaiFlag /> {t.you}{profile.province ? ' · ' + profile.province : ''}</div>
            <div className="vp-actions">
              <button className="icon-btn" title={micOn ? t.muteMic : t.unmuteMic} onClick={() => setMicOn((m) => !m)}>
                {micOn ? '🎤' : '🔇'}
              </button>
            </div>
          </VideoPanel>
          <ChatPanel messages={messages} typing={partnerTyping} t={t} onRetry={retry} />
        </section>

        <div className="dock">
  
          <VideoControls>
            <NextButton label={t.next} onClick={next} disabled={conn === 'idle' || conn === 'searching' || conn === 'error'} />
            <StopButton label={t.stop} onClick={stop} disabled={status === 'idle'} />
            <CountrySelector value={filter.region} onChange={(region) => setFilter({ ...filter, region })}
              regions={REGIONS} label={t.regionFilter} anyLabel={t.anyRegion} />
            <GenderSelector value={filter.gender} onChange={(gender) => setFilter({ ...filter, gender })}
              label={t.lookingFor} options={[['any', t.any], ['male', t.male], ['female', t.female]]} />
            <ChatInput value={draft} onChange={onDraft} onSend={send} disabled={status !== 'connected'}
              placeholder={status === 'connected' ? t.typeMsg : t.typeMsgOff} sendLabel={t.send} />
          </VideoControls>
        </div>
      </div>

      <AppFooter
        labels={t.footer}
        onOpen={setInfo}
        statusSlot={
          <div className="footer-status">
            <ConnectionStatus state={conn} labels={t.conn} />
            <span className="hint hide-sm">{t.shortcuts}</span>
          </div>
        }
      />

      {showSettings && (
        <SettingsModal
          t={t}
          regions={REGIONS}
          provinces={ALL_PROVINCES}
          devices={devices}
          permission={permission}
          initial={{ gender: profile.gender, province: profile.province, camId: camId || devices.cams[0]?.deviceId || '', micId: micId || devices.mics[0]?.deviceId || '', mirror, autoNext, theme, accent, filterRegion: filter.region, filterGender: filter.gender }}
          onPreview={(th, ac) => applyTheme(th, ac)}
          onClose={() => { applyTheme(theme, accent); setShowSettings(false); }}
          onSave={saveSettings}
        />
      )}

      {showReport && (
        <Modal title={t.reportTitle} onClose={() => setShowReport(false)} closeLabel={t.close}>
          <div className="reasons">
            {Object.entries(t.reasons).map(([k, label]) => (
              <button key={k} className="btn btn-soft reason" onClick={() => report(k)}>{label}</button>
            ))}
          </div>
        </Modal>
      )}

      {info && (
        <Modal title={t.footer[info]} onClose={() => setInfo(null)} closeLabel={t.close}>
          <p className="info-text">{t.footerText[info]}</p>
        </Modal>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
