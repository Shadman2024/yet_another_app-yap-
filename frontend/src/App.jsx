import { useMemo, useRef, useState } from "react";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000";

function createImageItem(file) {
  return {
    id: crypto.randomUUID(),
    file,
    previewUrl: URL.createObjectURL(file),
    status: "idle",
    translation: "",
    error: "",
  };
}

export default function App() {
  const [images, setImages] = useState([]);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const mediaStreamRef = useRef(null);

  const hasImages = useMemo(() => images.length > 0, [images]);

  const updateImage = (id, patch) => {
    setImages((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const runTranslation = async (id, file) => {
    updateImage(id, { status: "loading", error: "" });

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${API_BASE_URL}/translate`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || "Translation request failed");
      }

      const data = await response.json();
      updateImage(id, {
        status: "done",
        translation: data.translation || "No translation returned",
        error: "",
      });
    } catch (error) {
      updateImage(id, {
        status: "error",
        translation: "",
        error: error instanceof Error ? error.message : "Unexpected error",
      });
    }
  };

  const addFiles = (files) => {
    const nextItems = Array.from(files).map((file) => createImageItem(file));
    setImages((prev) => [...nextItems, ...prev]);
    nextItems.forEach((item) => {
      runTranslation(item.id, item.file);
    });
  };

  const onSelectUpload = (event) => {
    if (!event.target.files || event.target.files.length === 0) {
      return;
    }

    addFiles(event.target.files);
    event.target.value = "";
  };

  const openCamera = async () => {
    setCameraError("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });

      mediaStreamRef.current = stream;
      setIsCameraOpen(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (error) {
      setIsCameraOpen(false);
      setCameraError(error instanceof Error ? error.message : "Camera access failed");
    }
  };

  const closeCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    setIsCameraOpen(false);
  };

  const capturePhoto = async () => {
    if (!videoRef.current || !canvasRef.current) {
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;

    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setCameraError("Could not initialize capture context");
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError("Failed to capture image");
          return;
        }

        const file = new File([blob], `camera-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });

        addFiles([file]);
      },
      "image/jpeg",
      0.95
    );
  };

  return (
    <div className="app-shell">
      <header className="header">
        <h1>Image to English Translation</h1>
        <p>Capture from camera or upload images from gallery.</p>
      </header>

      <section className="controls">
        <button type="button" className="btn btn-primary" onClick={openCamera}>
          Open Camera
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => fileInputRef.current?.click()}
        >
          Upload Image
        </button>

        <input
          ref={fileInputRef}
          className="hidden-input"
          type="file"
          accept="image/*"
          multiple
          onChange={onSelectUpload}
        />
      </section>

      {cameraError ? <p className="error">Camera error: {cameraError}</p> : null}

      {isCameraOpen ? (
        <section className="camera-panel">
          <video ref={videoRef} autoPlay playsInline muted />
          <canvas ref={canvasRef} className="hidden-canvas" />
          <div className="camera-buttons">
            <button type="button" className="btn btn-primary" onClick={capturePhoto}>
              Capture Photo
            </button>
            <button type="button" className="btn btn-danger" onClick={closeCamera}>
              Close Camera
            </button>
          </div>
        </section>
      ) : null}

      <section className="gallery">
        {!hasImages ? (
          <p className="placeholder">No images yet. Capture or upload to start translating.</p>
        ) : (
          images.map((item) => (
            <article key={item.id} className="card">
              <img src={item.previewUrl} alt="uploaded preview" />

              {item.status === "loading" ? (
                <div className="translation loading">
                  <span className="spinner" /> Translating...
                </div>
              ) : null}

              {item.status === "done" ? (
                <div className="translation">Translation: {item.translation}</div>
              ) : null}

              {item.status === "error" ? (
                <div className="translation error">Failed: {item.error}</div>
              ) : null}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
