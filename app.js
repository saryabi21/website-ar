/* ============================================================= */
/* AR Learning - Mengenal Dunia                                  */
/* App logic: splash, navigation, AR scene, markers, audio       */
/*                                                               */
/* AR Scanner layout:                                            */
/*   LEFT  = live camera (marker detection, position guidance)   */
/*   RIGHT = rotating 3D preview (model-viewer)                  */
/* ============================================================= */

"use strict";

/* -------------------------------------------------------------
 * Object database
 * Add/edit entries here. Each object maps to a marker (.patt),
 * a 3D model (.glb) and an audio clip (.mp3).
 * ----------------------------------------------------------- */
const OBJECTS = {
  gajah: {
    name: "Gajah",
    emoji: "🐘",
    desc: "Gajah adalah hewan mamalia terbesar di darat.",
    model: "model/gajah.glb",
    marker: "marker/gajah.patt",
    audio: "audio/gajah.mp3",
  },
  apel: {
    name: "Apel",
    emoji: "🍎",
    desc: "Apel adalah buah yang kaya vitamin dan menyehatkan.",
    model: "model/apel.glb",
    marker: "marker/apel.patt",
    audio: "audio/apel.mp3",
  },
  mobil: {
    name: "Mobil",
    emoji: "🚗",
    desc: "Mobil adalah kendaraan darat beroda empat.",
    model: "model/mobil.glb",
    marker: "marker/mobil.patt",
    audio: "audio/mobil.mp3",
  },
  buku: {
    name: "Buku",
    emoji: "📖",
    desc: "Buku adalah sumber ilmu untuk dibaca dan dipelajari.",
    model: "model/buku.glb",
    marker: "marker/buku.patt",
    audio: "audio/buku.mp3",
  },
};

/* -------------------------------------------------------------
 * Element references
 * ----------------------------------------------------------- */
const $ = (sel) => document.querySelector(sel);

const splash = $("#splash");
const home = $("#home");
const arScanner = $("#arScanner");
const arSceneHolder = $("#arSceneHolder");

const foundPopup = $("#foundPopup");
const objectInfo = $("#objectInfo");
const arStatus = $("#arStatus");
const arStatusText = $("#arStatusText");

const camHint = $("#camHint");
const previewModel = $("#previewModel");
const previewPlaceholder = $("#previewPlaceholder");

const oiEmoji = $("#oiEmoji");
const oiName = $("#oiName");
const oiDesc = $("#oiDesc");
const objectAudio = $("#objectAudio");
const playAudioBtn = $("#playAudioBtn");
const repeatAudioBtn = $("#repeatAudioBtn");

let sceneBuilt = false;   // has the A-Frame scene been injected yet?
let currentObject = null; // key of last detected object

/* -------------------------------------------------------------
 * 1. Splash screen -> Home (auto)
 * ----------------------------------------------------------- */
window.addEventListener("load", () => {
  setTimeout(() => {
    splash.classList.add("leave");
    setTimeout(() => {
      splash.classList.add("hidden");
      home.classList.remove("hidden");
    }, 600);
  }, 2600);
});

/* -------------------------------------------------------------
 * 2. Home interactions
 * ----------------------------------------------------------- */
document.querySelectorAll(".obj-card").forEach((card) => {
  card.addEventListener("click", () => {
    card.classList.add("tapped");
    setTimeout(() => card.classList.remove("tapped"), 400);
    openScanner();
  });
});

$("#startScanBtn").addEventListener("click", openScanner);

/* -------------------------------------------------------------
 * 3. AR scanner open / close
 * ----------------------------------------------------------- */
function openScanner() {
  home.classList.add("hidden");
  arScanner.classList.remove("hidden");
  document.body.classList.add("ar-active"); // clamps camera to left pane
  buildScene();
  resetStatus();
  resetPreview();
}

function closeScanner() {
  // Stop the camera video stream if present
  const video = document.querySelector("video");
  if (video && video.srcObject) {
    video.srcObject.getTracks().forEach((t) => t.stop());
  }
  stopAudio();
  hideInfo();
  resetPreview();
  document.body.classList.remove("ar-active");
  arScanner.classList.add("hidden");
  home.classList.remove("hidden");
}

$("#backFromAr").addEventListener("click", closeScanner);
$("#backFromInfo").addEventListener("click", () => {
  hideInfo();
  resetStatus();
});

/* -------------------------------------------------------------
 * 4. Build the A-Frame + AR.js scene lazily
 *    Markers only DETECT — the 3D object is shown in the right
 *    preview pane, so marker children are kept invisible to keep
 *    the live camera on the left clean.
 * ----------------------------------------------------------- */
function buildScene() {
  if (sceneBuilt) return;
  sceneBuilt = true;

  const markers = Object.keys(OBJECTS)
    .map((key) => {
      const o = OBJECTS[key];
      return `
      <a-marker type="pattern" url="${o.marker}" data-object="${key}" registerevents>
        <a-box position="0 0.5 0" scale="0.01 0.01 0.01"
               material="opacity: 0; transparent: true"></a-box>
      </a-marker>`;
    })
    .join("");

  arSceneHolder.innerHTML = `
    <a-scene
      embedded
      vr-mode-ui="enabled: false"
      renderer="logarithmicDepthBuffer: true; precision: medium;"
      arjs="sourceType: webcam; debugUIEnabled: false; detectionMode: mono; maxDetectionRate: 60; trackingMethod: best;">
      ${markers}
      <a-entity camera></a-entity>
    </a-scene>`;

  requestAnimationFrame(bindMarkerEvents);
}

function bindMarkerEvents() {
  document.querySelectorAll("a-marker[registerevents]").forEach((marker) => {
    const key = marker.getAttribute("data-object");
    marker.addEventListener("markerFound", () => onMarkerFound(key));
    marker.addEventListener("markerLost", () => onMarkerLost(key));
  });
}

/* -------------------------------------------------------------
 * 5. Marker found / lost handling
 * ----------------------------------------------------------- */
function onMarkerFound(key) {
  const obj = OBJECTS[key];
  if (!obj) return;
  currentObject = key;

  // Top status -> found
  arStatus.classList.add("found");
  arStatusText.textContent = "Marker terdeteksi: " + obj.name;

  markCameraPositioned(); // "Posisi sudah pas" hint on the live camera (left)
  showPreview(obj);       // load rotating 3D model in the preview (right)
  showFoundPopup();       // "Objek ditemukan" popup

  // Reveal info panel + auto play audio (quick response)
  setTimeout(() => {
    showInfo(obj);
    playAudio(obj);
  }, 300);
}

function onMarkerLost(key) {
  if (currentObject === key) {
    // keep panel + preview visible; just reset the top status & camera hint
    arStatus.classList.remove("found");
    arStatusText.textContent = "Menunggu marker...";
    resetCamHint();
  }
}

/* -------------------------------------------------------------
 * 6. UI helpers: popup, info panel, status, camera hint, preview
 * ----------------------------------------------------------- */
function showFoundPopup() {
  foundPopup.classList.remove("hidden");
  foundPopup.style.animation = "none";
  void foundPopup.offsetWidth; // restart animation
  foundPopup.style.animation = "";
  setTimeout(() => foundPopup.classList.add("hidden"), 1300);
}

function showInfo(obj) {
  oiEmoji.textContent = obj.emoji;
  oiName.textContent = obj.name;
  oiDesc.textContent = obj.desc;
  objectInfo.classList.remove("hidden");
}

function hideInfo() {
  objectInfo.classList.add("hidden");
  stopAudio();
}

function resetStatus() {
  arStatus.classList.remove("found");
  arStatusText.textContent = "Menunggu marker...";
  resetCamHint();
}

/* Live-camera guidance: default vs "position locked" state */
function markCameraPositioned() {
  if (!camHint) return;
  camHint.classList.add("ok");
  camHint.querySelector("i").className = "fa-solid fa-circle-check";
  camHint.querySelector("span").textContent =
    "Posisi sudah pas! Jangan digerakkan";
}

function resetCamHint() {
  if (!camHint) return;
  camHint.classList.remove("ok");
  camHint.querySelector("i").className = "fa-solid fa-crosshairs";
  camHint.querySelector("span").textContent = "Arahkan kamera ke marker";
}

/* 3D preview (right pane) */
function showPreview(obj) {
  if (!previewModel) return;
  previewModel.setAttribute("src", obj.model);
  previewModel.classList.remove("hidden");
  if (previewPlaceholder) previewPlaceholder.classList.add("hidden");
}

function resetPreview() {
  if (previewModel) {
    previewModel.classList.add("hidden");
    previewModel.removeAttribute("src");
  }
  if (previewPlaceholder) previewPlaceholder.classList.remove("hidden");
}

/* -------------------------------------------------------------
 * 7. Audio playback
 * ----------------------------------------------------------- */
function playAudio(obj) {
  const target = obj || (currentObject && OBJECTS[currentObject]);
  if (!target) return;
  try {
    objectAudio.src = target.audio;
    objectAudio.currentTime = 0;
    const p = objectAudio.play();
    if (p && p.catch) p.catch(() => {/* autoplay blocked - user can tap */});
    playAudioBtn.classList.add("playing");
  } catch (e) {
    console.warn("Audio play failed:", e);
  }
}

function stopAudio() {
  objectAudio.pause();
  playAudioBtn.classList.remove("playing");
}

objectAudio.addEventListener("ended", () => playAudioBtn.classList.remove("playing"));

// "Dengarkan" and "Ulangi Suara" both replay the current object's audio
playAudioBtn.addEventListener("click", () => playAudio());
repeatAudioBtn.addEventListener("click", () => playAudio());
