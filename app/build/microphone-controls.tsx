"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, Hand, Mic, Monitor, X } from "lucide-react";

type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type SpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: (track?: MediaStreamTrack) => void;
  stop: () => void;
  abort: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognition;
  webkitSpeechRecognition?: new () => SpeechRecognition;
};
type Activity = "idle" | "starting" | "testing" | "listening" | "finishing" | "review";
type Session = {
  kind: "test" | "dictation";
  transcript: string;
  interim?: string;
  useOnFinish?: boolean;
  stream?: MediaStream;
  context?: AudioContext;
  recognition?: SpeechRecognition;
  frame?: number;
  timeout?: number;
};

const holdKey = "usebydev.microphone.hold";
const inputKey = "usebydev.microphone.input";
const waveHeights = [0.24, 0.38, 0.56, 0.44, 0.76, 0.61, 0.92, 0.65, 1, 0.78, 0.48, 0.69, 0.52, 0.34, 0.47, 0.23];

function speechConstructor() {
  const browser = window as SpeechWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

function canRouteAudioTrack() {
  const chromium = navigator.userAgent.match(/(?:Chrome|Chromium)\/(\d+)/);
  return Boolean(chromium && Number(chromium[1]) >= 135 && !/Android|Mobile/i.test(navigator.userAgent));
}

function release(session: Session) {
  window.cancelAnimationFrame(session.frame ?? 0);
  window.clearTimeout(session.timeout);
  if (session.recognition) {
    const recognition = session.recognition;
    recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null;
    try {
      recognition.abort();
    } catch {
      // The service may already be closed. Release the audio stream below.
    }
  }
  session.stream?.getTracks().forEach((track) => track.stop());
  if (session.context) void session.context.close().catch(() => {});
}

function recognitionError(error: string) {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "Enable microphone access in your browser to dictate.";
    case "no-speech":
      return "No speech was detected. Try speaking closer to the microphone.";
    case "audio-capture":
      return "The microphone is unavailable. Check that it’s connected.";
    case "network":
      return "The browser’s speech service couldn’t connect. Try again.";
    default:
      return "Dictation couldn’t finish. Try again or continue typing.";
  }
}

type MicrophoneControlsProps = {
  onTranscript: (text: string) => void;
  onPreviewChange: (text: string) => void;
  onDictationChange: (active: boolean) => void;
};

export default function MicrophoneControls({ onTranscript, onPreviewChange, onDictationChange }: MicrophoneControlsProps) {
  const [supported, setSupported] = useState(false);
  const [canTest, setCanTest] = useState(false);
  const [trackRouting, setTrackRouting] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [defaultInput, setDefaultInput] = useState("Default microphone");
  const [device, setDevice] = useState("");
  const [hold, setHold] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activity, setActivity] = useState<Activity>("idle");
  const [level, setLevel] = useState(0);
  const [message, setMessage] = useState("");
  const [liveWords, setLiveWords] = useState("");
  const [recordedText, setRecordedText] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const menu = useRef<HTMLDetailsElement>(null);
  const micButton = useRef<HTMLButtonElement>(null);
  const current = useRef<Session | null>(null);

  async function refreshDevices() {
    try {
      const list = await navigator.mediaDevices?.enumerateDevices();
      const microphones = list?.filter((item) => item.kind === "audioinput") ?? [];
      const defaultMic = microphones.find((item) => item.deviceId === "default") ?? microphones[0];
      const inputs = microphones.filter((item) => item.deviceId && !["default", "communications"].includes(item.deviceId));
      setDefaultInput(defaultMic?.label.replace(/^Default\s*[-–—:]\s*/i, "") || "Default microphone");
      setDevices(inputs);
    } catch {
      setDevices([]);
    }
  }

  useEffect(() => {
    const available = Boolean(navigator.mediaDevices?.getUserMedia);
    setSupported(Boolean(window.isSecureContext && speechConstructor()));
    setCanTest(available);
    setTrackRouting(available && canRouteAudioTrack());
    try {
      setHold(localStorage.getItem(holdKey) === "true");
      setDevice(localStorage.getItem(inputKey) ?? "");
    } catch {
      // Tap-to-dictate remains the default.
    }
    const media = navigator.mediaDevices;
    const update = () => void refreshDevices();
    if (menu.current?.open) setMenuOpen(true);
    update();
    media?.addEventListener("devicechange", update);

    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && !event.composedPath().includes(menu.current)) menu.current.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      media?.removeEventListener("devicechange", update);
      if (current.current) release(current.current);
      current.current = null;
      onPreviewChange("");
    };
  }, [onPreviewChange]);

  function finish(session: Session, error = "", discarded = false) {
    if (current.current !== session) return;
    current.current = null;
    release(session);
    const transcript = discarded ? "" : session.transcript.trim() || session.interim || "";
    const needsReview = Boolean(transcript && !session.useOnFinish);
    setActivity(needsReview ? "review" : "idle");
    setRecordedText(needsReview ? transcript : "");
    onPreviewChange(needsReview ? transcript : "");
    setLevel(0);
    setLiveWords("");
    setMessage(error);
    if (transcript && session.useOnFinish) onTranscript(transcript);
  }

  function stop() {
    const session = current.current;
    if (!session) return;
    if (!session.recognition) {
      const connecting = session.kind === "dictation" && hold;
      finish(session, connecting ? "Hold the mic until it starts listening. Allow access if the browser asks." : "");
      return;
    }
    if (session.timeout !== undefined) return;
    setActivity("finishing");
    session.timeout = window.setTimeout(() => finish(session), 1800);
    try {
      session.recognition.stop();
    } catch {
      finish(session);
    }
  }

  function discardRecording() {
    if (current.current) finish(current.current, "", true);
    else {
      setRecordedText("");
      onPreviewChange("");
      setActivity("idle");
      setMessage("");
    }
    window.requestAnimationFrame(() => micButton.current?.focus());
  }

  function useRecording() {
    if (current.current?.kind === "dictation") {
      current.current.useOnFinish = true;
      stop();
    } else if (recordedText) {
      setRecordedText("");
      onPreviewChange("");
      setActivity("idle");
      setMessage("");
      onTranscript(recordedText);
    }
  }

  async function start(kind: Session["kind"]) {
    if (current.current?.kind === kind) return;
    if (current.current) finish(current.current);
    if (kind === "test" && !navigator.mediaDevices?.getUserMedia) {
      setMessage("Microphone access is unavailable in this browser.");
      return;
    }
    const Constructor = speechConstructor();
    if (kind === "dictation" && !Constructor) {
      setMessage("This browser doesn’t support dictation.");
      return;
    }

    const session: Session = { kind, transcript: "" };
    current.current = session;
    setMessage("");
    setElapsed(0);
    setActivity("starting");
    try {
      const routeTrack = kind === "dictation" && trackRouting;
      let track: MediaStreamTrack | undefined;
      // Browsers that use their own dictation input must be able to open the mic themselves.
      if (kind === "test" || routeTrack) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: selectedInput ? { deviceId: { exact: selectedInput } } : true,
          video: false,
        });
        if (current.current !== session) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        session.stream = stream;
        track = stream.getAudioTracks()[0];
        void refreshDevices();

        track?.addEventListener("ended", () => finish(session, "The microphone was disconnected."), { once: true });
        if (typeof AudioContext !== "undefined") {
          try {
            const context = new AudioContext();
            session.context = context;
            const analyser = context.createAnalyser();
            analyser.fftSize = 256;
            context.createMediaStreamSource(stream).connect(analyser);
            const samples = new Float32Array(analyser.fftSize);
            let lastLevel = 0;
            function measure(time: number) {
              if (current.current !== session) return;
              if (time - lastLevel >= 65) {
                analyser.getFloatTimeDomainData(samples);
                const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
                // Map quiet speech into the visible range without filling the bar at ordinary volume.
                const decibels = 10 * Math.log10(power);
                const quiet = -55;
                const loud = -10;
                const percentage = (decibels - quiet) * 100 / (loud - quiet);
                setLevel(Math.round(Math.min(100, Math.max(0, percentage))));
                lastLevel = time;
              }
              session.frame = window.requestAnimationFrame(measure);
            }
            void context.resume().catch(() => {});
            session.frame = window.requestAnimationFrame(measure);
          } catch {
            // Dictation can still work without a level meter.
          }
        }
      }

      if (kind === "test" || !Constructor) {
        setActivity("testing");
        return;
      }
      const recognition = new Constructor();
      session.recognition = recognition;
      recognition.lang = navigator.language;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onstart = () => setActivity((previous) => previous === "starting" ? "listening" : previous);
      recognition.onresult = ({ results }) => {
        const items = Array.from(results);
        session.transcript = items.filter((item) => item.isFinal).map((item) => item[0].transcript).join(" ");
        const preview = items.map((item) => item[0].transcript).join(" ").trim();
        session.interim = preview;
        setLiveWords(preview);
        onPreviewChange(preview);
      };
      recognition.onerror = ({ error }) => finish(session, error === "aborted" ? "" : recognitionError(error));
      recognition.onend = () => finish(session);
      if (track) recognition.start(track);
      else recognition.start();
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      const hint = ["NotAllowedError", "SecurityError"].includes(name) ? "Enable microphone access in your browser to continue."
        : ["NotFoundError", "OverconstrainedError"].includes(name) ? "No matching microphone is available. Reconnect it or choose a different input."
        : name === "NotReadableError" ? "The microphone is busy or unavailable. Close other apps using it and try again."
        : "Couldn’t start the microphone. Check your input and try again.";
      finish(session, hint);
    }
  }

  function selectInput(id: string) {
    if (testing) stop();
    setDevice(id);
    try {
      localStorage.setItem(inputKey, id);
    } catch {
      // The input is still selected for this visit.
    }
  }

  function toggleHold(checked: boolean) {
    setHold(checked);
    try {
      localStorage.setItem(holdKey, String(checked));
    } catch {
      // The switch still works for this visit.
    }
  }

  const testing = activity === "testing" || (activity === "starting" && current.current?.kind === "test");
  const listening = activity === "listening" || activity === "finishing" || (activity === "starting" && current.current?.kind === "dictation");
  const reviewing = activity === "review";
  const showRecording = listening || reviewing;
  useEffect(() => {
    onDictationChange(showRecording);
    return () => onDictationChange(false);
  }, [showRecording, onDictationChange]);

  useEffect(() => {
    if (activity !== "listening") return;
    const started = performance.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((performance.now() - started) / 1000)), 200);
    return () => window.clearInterval(timer);
  }, [activity]);

  const micLabel = activity === "finishing" ? "Finishing dictation" : reviewing ? "Recording ready" : listening ? "Finish recording" : hold ? "Hold to dictate" : "Start dictation";
  const statusText = message || (activity === "finishing" ? "Finishing dictation…" : activity === "starting" ? "Connecting microphone…" : reviewing ? "Recording ready. Confirm to keep the transcript." : "");
  const clock = [Math.floor(elapsed / 60), elapsed % 60].map((unit) => String(unit).padStart(2, "0")).join(":");
  const selectedInput = devices.find(({ deviceId }) => deviceId === device)?.deviceId ?? "";
  const inputLabel = (showRecording && !trackRouting ? "" : devices.find(({ deviceId }) => deviceId === selectedInput)?.label) || defaultInput;
  const inputChoices = [
    { id: "", name: defaultInput },
    ...devices
      .filter(({ deviceId, label }) => label !== defaultInput || deviceId === selectedInput)
      .map(({ deviceId, label }, index) => ({ id: deviceId, name: label || `Microphone ${index + 1}` })),
  ];
  const canChooseInput = !showRecording && inputChoices.length > 1;

  return (
    <div className={`microphone-tools ${showRecording ? "microphone-recording" : ""}`}>
      <details ref={menu} name="builder-tools" className="composer-menu mic-settings" suppressHydrationWarning onToggle={(event) => {
        const open = event.currentTarget.open;
        setMenuOpen(open);
        if (open) void refreshDevices();
        else if (current.current?.kind === "test") stop();
      }}>
        <summary className={`icon-button ${activity === "listening" ? "mic-device-active" : ""}`} aria-label="Microphone settings" title="Microphone settings">
          {showRecording ? <Monitor size={18} aria-hidden="true" /> : menuOpen ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
        </summary>
        {/* Keep focus inside the menu while a click on a label transfers to its input. */}
        <div className="composer-menu-panel mic-panel" role="group" aria-label="Microphone settings" tabIndex={-1}>
          <button type="button" className="mic-meter-row" aria-label="Test microphone" aria-pressed={testing} data-tooltip={testing ? "Stop microphone test" : undefined}
            disabled={showRecording || !canTest} onClick={() => testing ? stop() : void start("test")}>
            <Mic size={17} aria-hidden="true" />
            {!testing && <span className="mic-meter-label">Test microphone</span>}
            <span className="mic-level-track" aria-hidden="true">
              <span className="mic-level-fill" style={{ transform: `scaleX(${level / 100})` }} />
            </span>
          </button>
          {canChooseInput ? (
            <fieldset className="mic-input-options">
              <legend className="sr-only">Microphone input</legend>
              {inputChoices.map(({ id, name }) => <label key={id} className="mic-device mic-input-choice">
                <input type="radio" className="sr-only" name="microphone-input" checked={selectedInput === id} onChange={() => selectInput(id)} />
                <Monitor size={17} aria-hidden="true" />
                <span className="mic-device-name">{name}</span>
                {selectedInput === id && <Check size={16} aria-hidden="true" />}
              </label>)}
            </fieldset>
          ) : (
            <div className="mic-device">
              <Monitor size={17} aria-hidden="true" />
              <span className="sr-only">Microphone input: </span>
              <span className="mic-device-name">{inputLabel}</span>
              <Check size={16} aria-hidden="true" />
            </div>
          )}
          <p className="mic-hint">{supported
            ? hold ? "Hold the mic button to dictate. Release to review." : "Press the mic button to dictate."
            : "Dictation is unavailable in this browser."}</p>
          {canChooseInput && supported && !trackRouting && <p className="mic-hint">This browser uses its default microphone for dictation.</p>}
          <label className="mic-hold">
            <Hand size={17} aria-hidden="true" />
            <span>Hold to record</span>
            <input type="checkbox" role="switch" checked={hold} disabled={showRecording} onChange={(event) => toggleHold(event.target.checked)} />
          </label>
          {statusText && <p className="mic-hint" role="status">{statusText}</p>}
        </div>
      </details>
      <div className={`mic-recorder ${showRecording ? "mic-recorder-active" : ""}`} data-activity={activity}>
        <button ref={micButton} type="button" className="icon-button mic-button" data-hold={hold} aria-label={micLabel} aria-pressed={listening} title={supported ? showRecording ? micLabel : `${micLabel}. Your browser’s speech service may process audio online.` : "Dictation unavailable"} disabled={!supported || activity === "finishing" || reviewing}
          onClick={(event) => {
            if (hold && event.detail > 0) return;
            if (listening) stop();
            else void start("dictation");
          }}
          onPointerDown={(event) => {
            if (!hold || !event.isPrimary || event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
            void start("dictation");
          }}
          onPointerUp={() => { if (hold) stop(); }}
          onPointerCancel={() => { if (hold) stop(); }}
          onLostPointerCapture={() => { if (hold) stop(); }}
          onContextMenu={(event) => { if (hold) event.preventDefault(); }}
          onKeyDown={(event) => {
            if (!hold || ![" ", "Enter"].includes(event.key)) return;
            event.preventDefault();
            if (!event.repeat) void start("dictation");
          }}
          onKeyUp={(event) => {
            if (!hold || ![" ", "Enter"].includes(event.key)) return;
            event.preventDefault();
            stop();
          }}
          onBlur={() => { if (hold && listening) stop(); }}
        >
          {showRecording ? <span className="mic-record-dot" aria-hidden="true" /> : <Mic size={19} aria-hidden="true" />}
        </button>
        {showRecording && <>
          <span className="mic-record-timer" aria-label={`${elapsed} seconds recorded`}>{clock}</span>
          <span className="mic-waveform" aria-hidden="true">
            {waveHeights.map((factor, index) => <i key={index} style={{ height: `${4 + Math.round(factor * level * 0.18)}px` }} />)}
          </span>
          <button type="button" className="icon-button mic-record-discard" aria-label="Discard recording" title="Discard recording" onClick={discardRecording}><X size={16} aria-hidden="true" /></button>
          <button type="button" className="icon-button mic-record-use" aria-label="Use recording" title="Use recording" disabled={activity === "starting" || activity === "finishing"} onClick={useRecording}><Check size={17} aria-hidden="true" /></button>
        </>}
      </div>
      {activity === "listening" && liveWords && <span className="sr-only" role="status">{liveWords}</span>}
      {!menuOpen && statusText && <p className="mic-status" role="status">{statusText}</p>}
    </div>
  );
}
