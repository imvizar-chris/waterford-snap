import { bootstrapCameraKit, createMediaStreamSource } from "@snap/camera-kit";

let captureBtn, videoContainer, shareButton, closeBtn, liveRenderTarget, mediaRecorderOptions, mediaRecorder, downloadUrl;
let recording_ui;

let captureFileName = "capture";
let captureMimeType = "application/octet-stream";

let holdTimerId = null;
let holdTriggered = false;
let isRecording = false;
let videoChunks = [];

function clearPreviewMedia() {
  const existingVideo = document.querySelector("#preview video");
  if (existingVideo) existingVideo.remove();

  const existingImg = document.querySelector("#preview img");
  if (existingImg) existingImg.remove();
}

async function captureScreenshot() {
  if (!liveRenderTarget) throw new Error("liveRenderTarget is not ready");

  const mimeType = "image/png";
  const blob = await new Promise((resolve, reject) => {
    if (typeof liveRenderTarget.toBlob === "function") {
      liveRenderTarget.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Screenshot was empty"))),
        mimeType
      );
      return;
    }

    // Fallback: draw the current frame to an offscreen canvas
    const canvas = document.createElement("canvas");
    const width = liveRenderTarget.videoWidth || liveRenderTarget.width || window.innerWidth || 1;
    const height = liveRenderTarget.videoHeight || liveRenderTarget.height || window.innerHeight || 1;

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return reject(new Error("2D context not available"));
    ctx.drawImage(liveRenderTarget, 0, 0, width, height);

    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Screenshot was empty"))),
      mimeType
    );
  });

  globalThis.blob = blob;
  captureMimeType = mimeType;
  captureFileName = "webar_rec.png";

  downloadUrl = window.URL.createObjectURL(blob);
  clearPreviewMedia();

  shareButton.innerText = 'Share Image';

  const img = document.createElement("img");
  img.alt = "Screenshot";
  img.src = downloadUrl;
  img.setAttribute("crossorigin", "anonymous");

  videoContainer.classList.add("show");
  document.querySelector("#preview").appendChild(img);
}

async function startVideoRecording() {
  if (isRecording) return;
  if (!liveRenderTarget || typeof liveRenderTarget.captureStream !== "function") {
    throw new Error("liveRenderTarget.captureStream is not available");
  }

  isRecording = true;
  captureBtn?.classList.add("recording");
  clearPreviewMedia();

  videoChunks = [];

  const mediaStream = liveRenderTarget.captureStream(30);
  mediaRecorderOptions = { videoBitsPerSecond: 2500000 };
  mediaRecorder = new MediaRecorder(mediaStream, mediaRecorderOptions);

  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size) videoChunks.push(e.data);
  };

  mediaRecorder.onstop = () => {
    const blobType = mediaRecorder.mimeType || "video/mp4";
    const blob = new Blob(videoChunks, {
      type: blobType,
    });
    globalThis.blob = blob;

    captureMimeType = blob.type || blobType;
    const ext = captureMimeType.includes("webm") ? "webm" : "mp4";
    captureFileName = `webar_rec.${ext}`;
    downloadUrl = window.URL.createObjectURL(blob);

    clearPreviewMedia();

    shareButton.innerText = 'Share Video';

    const video = document.createElement("video");
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.loop = false;
    video.setAttribute("crossorigin", "anonymous");

    const videoSource = document.createElement("source");
    videoSource.type = captureMimeType;
    videoSource.src = downloadUrl;
    video.appendChild(videoSource);

    videoContainer.classList.add("show");
    document.querySelector("#preview").appendChild(video);

    isRecording = false;
    captureBtn?.classList.remove("recording");
  };

  mediaRecorder.start();
}

function stopVideoRecording() {
  if (!mediaRecorder) return;
  if (mediaRecorder.state === "inactive") return;
  mediaRecorder.stop();
}

async function main() {

  init();

  const apiToken = globalThis?.__APP_CONFIG__?.CAMERA_KIT_API_TOKEN;
  if (!apiToken) {
    throw new Error(
      "Missing CAMERA_KIT_API_TOKEN. Set it as an environment variable on the server."
    );
  }
  const cameraKit = await bootstrapCameraKit({ apiToken });

  liveRenderTarget = document.getElementById("canvas");
  const session = await cameraKit.createSession({ liveRenderTarget: liveRenderTarget });
  liveRenderTarget.replaceWith(session.output.live);
  // Keep reference to the element we replaced with (needed for captureStream/toBlob).
  liveRenderTarget = session.output.live;

  session.events.addEventListener('error', (event) => {
    if (event.detail.error.name === 'LensExecutionError') {
      console.log('The current Lens encountered an error and was removed.', event.detail.error);
    }
  });

  const urlParams = new URLSearchParams(window.location.search);

  // Front camera by default (face lens); ?camera=rear switches to the back camera.
  const useRear = ['rear', 'back'].includes(urlParams.get('camera'));
  const facingMode = useRear ? 'environment' : 'user';
  const cameraType = useRear ? 'back' : 'front';

  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode } });
  const source = createMediaStreamSource(stream, { cameraType });
  
  await session.setSource(source);
  
  const defaultLensId = 'c478898a-7df9-4e89-9316-4a37c3941043';
  const lensId = urlParams.get('lensId') || defaultLensId;
  const groupId = '56189e84-0e19-4170-ae86-40ce470f657c';

  const lens = await cameraKit.lensRepository.loadLens(lensId, groupId);
  await session.applyLens(lens);

  session.source.setRenderSize(window.innerWidth, window.innerHeight)
  await session.play();
  console.log("Lens rendering has started!");

  recording_ui.classList.add('show')
}

async function init() {

  videoContainer = document.getElementById("preview");
  captureBtn = document.getElementById("capture_btn");
  shareButton = document.getElementById("share_btn");
  closeBtn = document.getElementById("close_btn");
  recording_ui = document.querySelector("#recording_ui");

  const HOLD_MS = 250;

  const onPressStart = (e) => {
    if (!captureBtn || !liveRenderTarget) return;
    e.preventDefault();

    holdTriggered = false;
    if (holdTimerId) window.clearTimeout(holdTimerId);

    clearPreviewMedia();
    if (videoContainer) videoContainer.classList.remove("show");

    holdTimerId = window.setTimeout(async () => {
      holdTriggered = true;
      try {
        await startVideoRecording();
      } catch (err) {
        console.error(err);
        holdTriggered = false;
        isRecording = false;
        captureBtn?.classList.remove("recording");
      }
    }, HOLD_MS);

    try {
      captureBtn.setPointerCapture(e.pointerId);
    } catch (_err) {
      // Ignore pointer capture failures
    }
  };

  const onPressEnd = (e) => {
    e.preventDefault();

    if (holdTimerId) window.clearTimeout(holdTimerId);
    holdTimerId = null;

    if (holdTriggered) {
      stopVideoRecording();
      return;
    }

    captureScreenshot().catch((err) => console.error(err));
  };

  captureBtn.addEventListener("pointerdown", onPressStart);
  captureBtn.addEventListener("pointerup", onPressEnd);
  captureBtn.addEventListener("pointercancel", onPressEnd);
  captureBtn.addEventListener("pointerleave", onPressEnd);

  shareButton.addEventListener("click", async () => {
    if (navigator.share) {
      if (!globalThis.blob) return;

      let filesArray = [];
      let shareData = null;

      const isVideo = globalThis.blob.type.includes('video');
      const ext = isVideo ? 'mp4' : 'png';
      const file = new File([globalThis.blob], `webar_rec.${ext}`, { type: globalThis.blob.type });

      filesArray = [file];
      shareData = { files: filesArray };

      if (navigator.canShare && navigator.canShare(shareData)) {
        // Adding title afterwards as navigator.canShare just takes files as input
        shareData.title = isVideo ? 'Shared Video' : 'Shared Image';
        shareData.text = isVideo ? 'Check out this video!' : 'Check out this image!';
        shareData.url = 'URL';
        navigator.share(shareData)
          .then(() => console.log('Share was successful.'))
          .catch((error) => console.log('Sharing failed', error));
      } else {
        console.log("Your system doesn't support sharing files");
      }
    }
  });

  closeBtn.addEventListener("click", () => {
    videoContainer.classList.remove('show');
  });
}

document.addEventListener("DOMContentLoaded", main);