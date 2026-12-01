import { GestureGate } from "./gate.mjs";
import { FlowerScene } from "./scene.mjs";
import { FlowerCollection } from "./collection.mjs";

const $ = (selector) => document.querySelector(selector);
const scene = new FlowerScene();
const video = $("#camera");
const cameraButton = $("#camera-button");
const rehearsalButton = $("#rehearse");
const manual = $("#manual");
const cameraNote = $("#camera-note");
const mode = $("#mode");
const placeholder = $("#camera-placeholder");
const log = $("#log");
const emptyLog = $("#empty-log");
const frame = document.createElement("canvas");
const context = frame.getContext("2d", { alpha: false });
const timeFormat = new Intl.DateTimeFormat("tr-TR", { timeStyle: "medium" });
const MIN_INTERVAL_MS = 115;
const FRAME_MAX_SIDE = 416;

let health = null;
let session = null;
let currentFlower = null;
const collection = new FlowerCollection(() => {
  if (session) stopCamera("Buket görünümü açıldı. Kamera kapalı.");
});

function renderMetrics(result, roundTrip) {
  $("#label").textContent = result?.label ?? "—";
  $("#confidence").textContent = result ? "%" + Math.round(result.confidence * 100) : "—";
  $("#processing").textContent = result ? result.processing_ms.toFixed(1) + " ms" : "—";
  $("#latency").textContent = result ? roundTrip.toFixed(1) + " ms" : "—";
}

function record(message, source) {
  const time = document.createElement("time");
  const now = new Date();
  time.dateTime = now.toISOString();
  time.textContent = timeFormat.format(now);
  const item = document.createElement("li");
  item.append(time, document.createTextNode(message + " · " + source));
  log.prepend(item);
  if (log.children.length > 30) log.lastElementChild.remove();
  emptyLog.hidden = true;
}

function apply(label, source) {
  const message = scene.apply(label);
  if (!message) return;
  record(message, source);
  if (scene.state.complete) currentFlower = collection.add(scene.design());
}

function setRehearsal(enabled) {
  manual.hidden = !enabled;
  rehearsalButton.setAttribute("aria-expanded", enabled);
  if (!session) mode.textContent = enabled ? "Prova" : "Hazırda";
}

function cameraButtonLabel() {
  return health?.model_ready && context ? "Kamerayı aç" : "Kamera önizlemesini aç";
}

function cameraStatus() {
  if (health?.model_ready) return "Model hazır. Kamera izni verdiğinde kareler tahmin için sunucuya gönderilir.";
  if (health) return "Hareket tanıma için eğitilmiş model gerekiyor. Önizlemeyi açabilir veya Prova düğmelerini kullanabilirsin.";
  return "Tahmin sunucusuna ulaşılamadı. Kamera önizlemesi ve Prova düğmeleri kullanılabilir.";
}

async function checkHealth() {
  try {
    const response = await fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error("Servis yanıt vermedi.");
    health = await response.json();
  } catch {
    health = null;
  }
  $("#threshold").textContent = health?.model_ready ? "%" + Math.round(health.threshold * 100) : "—";
  return health;
}

function releaseCamera() {
  if (!session) return;
  const active = session;
  session = null;
  active.abort.abort();
  clearTimeout(active.timer);
  active.stream?.getTracks().forEach((track) => track.stop());
  video.pause();
  video.srcObject = null;
  placeholder.hidden = false;
  cameraButton.disabled = false;
  cameraButton.textContent = cameraButtonLabel();
  mode.textContent = manual.hidden ? "Hazırda" : "Prova";
  renderMetrics(null);
}

function stopCamera(message = cameraStatus()) {
  releaseCamera();
  cameraNote.textContent = message;
}

function takeFrame() {
  const ratio = Math.min(1, FRAME_MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(1, Math.round(video.videoWidth * ratio));
  const height = Math.max(1, Math.round(video.videoHeight * ratio));
  if (frame.width !== width) frame.width = width;
  if (frame.height !== height) frame.height = height;
  // Önizleme CSS ile aynalanır. Sunucuya orijinal yön gider.
  context.drawImage(video, 0, 0, width, height);
  return new Promise((resolve) => frame.toBlob(resolve, "image/jpeg", 0.69));
}

async function sample(active) {
  if (session !== active) return;
  const started = performance.now();
  try {
    if (video.readyState >= 2 && video.videoWidth && video.currentTime !== active.lastVideoTime) {
      active.lastVideoTime = video.currentTime;
      const blob = await takeFrame();
      if (session !== active) return;
      if (!blob) throw new Error("Kamera karesi oluşturulamadı.");
      const fetchStarted = performance.now();
      const response = await fetch("/api/predict", {
        method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob,
        signal: AbortSignal.any([active.abort.signal, AbortSignal.timeout(6000)]),
      });
      if (!response.ok) throw new Error("Tahmin servisi hata döndürdü.");
      const result = await response.json();
      if (session !== active) return;
      const now = performance.now();
      renderMetrics(result, now - fetchStarted);
      const label = active.gate.update(result, now);
      if (label) apply(label, "Kamera");
      if (active.failures) cameraNote.textContent = "Canlı tahmin yeniden başladı.";
      active.failures = 0;
    }
  } catch {
    if (session !== active) return;
    active.gate.clearWindow();
    renderMetrics(null);
    active.failures += 1;
    if (active.failures >= 3) {
      stopCamera("Tahmin bağlantısı kesildi. Servisi kontrol edip kamerayı yeniden aç.");
      return;
    }
    cameraNote.textContent = "Tahmin alınamadı. Yeniden deneniyor…";
  }
  if (session === active) {
    const delay = Math.max(0, MIN_INTERVAL_MS - (performance.now() - started));
    active.timer = setTimeout(() => sample(active), active.failures ? 500 : delay);
  }
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraNote.textContent = "Kamera için güncel bir tarayıcıda HTTPS veya localhost adresini aç.";
    return;
  }
  cameraButton.disabled = true;
  const active = { abort: new AbortController(), failures: 0, lastVideoTime: -1 };
  session = active;
  try {
    // Önizleme düğmesinden başlatılan oturum tahmin kareleri göndermez.
    const state = health?.model_ready && context ? await checkHealth() : null;
    if (session !== active) return;
    if (state?.model_ready) {
      active.gate = new GestureGate(state.threshold);
      setRehearsal(false);
    } else {
      setRehearsal(true);
    }
    cameraNote.textContent = "Tarayıcıdaki kamera iznini onayla.";
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
    });
    if (session !== active) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    active.stream = stream;
    stream.getVideoTracks()[0].addEventListener("ended", () => {
      if (session === active) stopCamera("Kamera bağlantısı kapandı.");
    });
    video.srcObject = stream;
    await video.play();
    if (session !== active) return;
    placeholder.hidden = true;
    cameraButton.textContent = "Kamerayı kapat";
    cameraButton.disabled = false;
    mode.textContent = active.gate ? "Canlı" : "Önizleme";
    cameraNote.textContent = active.gate
      ? "Elini kadrajda tut. Her komuttan sonra nötr poza dön."
      : "Kamera önizlemesi açık. Görüntü yalnızca bu tarayıcıda kalır. Çiçeği Prova düğmeleriyle tasarlayabilirsin.";
    if (active.gate) void sample(active);
  } catch (error) {
    if (session !== active) return;
    const errors = {
      NotAllowedError: "Kamera izni verilmedi. Tarayıcıdaki site izinlerini kontrol et.",
      NotFoundError: "Bu cihazda kamera bulunamadı. Prova düğmelerini kullanabilirsin.",
    };
    const message = errors[error.name] ?? "Kamera açılamadı. Kamerayı kullanan diğer uygulamaları kapatıp yeniden dene.";
    stopCamera(message);
  }
}

cameraButton.addEventListener("click", () => {
  if (session) stopCamera();
  else void startCamera();
});
rehearsalButton.addEventListener("click", () => {
  const enabled = manual.hidden;
  if (enabled && session?.gate) stopCamera("Kamera kapalı. Prova modu açık.");
  setRehearsal(enabled);
});
manual.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (button && !manual.hidden) apply(button.dataset.action, "Prova");
});
$("#reset").addEventListener("click", () => {
  scene.reset();
  currentFlower = null;
  log.replaceChildren();
  emptyLog.hidden = false;
  if (session?.gate) session.gate = new GestureGate(session.gate.threshold, true);
});
$("#download").addEventListener("click", () => scene.download());
$("#card-bouquet").addEventListener("click", () => {
  if (currentFlower) collection.open([currentFlower]);
});
window.addEventListener("pagehide", releaseCamera);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && session?.stream) stopCamera("Sayfa arka plana geçtiği için kamera kapatıldı.");
});
cameraButton.disabled = true;
void checkHealth().then((state) => {
  cameraButton.textContent = cameraButtonLabel();
  cameraNote.textContent = cameraStatus();
  if (!state?.model_ready) setRehearsal(true);
  cameraButton.disabled = false;
});
