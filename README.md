# Image Translation Web App

Full-stack app that accepts camera/gallery images in the browser, sends each image to a FastAPI backend, runs PyTorch inference using `detection.pt`, and displays the translated English text under each image.

## Project Structure

- `frontend/` - React (Vite) client
- `backend/` - FastAPI + PyTorch inference server
- `backend/main.py` - API and model loading

## 1) Backend Setup and Run

Place your model file as one of:

- `backend/detection.pt` (recommended), or
- `detection.pt` in project root

Commands:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Backend API:

- `POST /translate` with `multipart/form-data`
- field name: `file`
- response:

```json
{
  "translation": "translated english text"
}
```

## 2) Frontend Setup and Run

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Vite dev server defaults to `http://localhost:5173`.

Optional API override:

```bash
VITE_API_BASE_URL=http://127.0.0.1:8000 npm run dev
```

## Features Implemented

- Open camera and capture photo (MediaDevices API)
- Upload multiple gallery images
- Multipart upload to backend per image
- Independent state per image (`idle`, `loading`, `done`, `error`)
- Loading spinner while inference is running
- Translation shown under each image card
- CORS enabled in backend
- Model loaded once at backend startup (global singleton)

## Notes

- Camera access requires browser permission and HTTPS in production.
- Current preprocessing resizes to `224x224` and converts to tensor before inference.
- If your model expects different preprocessing, update `backend/main.py` accordingly.
