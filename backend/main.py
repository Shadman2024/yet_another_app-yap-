from __future__ import annotations

from io import BytesIO
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
import torch
from torchvision import transforms


BASE_DIR = Path(__file__).resolve().parent
MODEL_CANDIDATES = (BASE_DIR / "detection.pt", BASE_DIR.parent / "detection.pt")


class TranslationModel:
    def __init__(self, model_path: Path) -> None:
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model = self._load_model(model_path)
        self.preprocess = transforms.Compose(
            [
                transforms.Resize((224, 224)),
                transforms.ToTensor(),
            ]
        )

    def _load_model(self, model_path: Path) -> torch.nn.Module:
        if not model_path.exists():
            raise FileNotFoundError(f"Model file not found: {model_path}")

        try:
            model = torch.jit.load(str(model_path), map_location=self.device)
        except RuntimeError:
            model = torch.load(str(model_path), map_location=self.device)

        model.eval()
        return model

    def _extract_translation(self, output: Any) -> str:
        if isinstance(output, str):
            return output

        if isinstance(output, (list, tuple)) and output:
            if isinstance(output[0], str):
                return output[0]
            return str(output[0])

        if isinstance(output, dict):
            for key in ("translation", "text", "result", "output"):
                if key in output:
                    return str(output[key])
            return str(output)

        return str(output)

    @torch.inference_mode()
    def predict(self, image: Image.Image) -> str:
        tensor = self.preprocess(image).unsqueeze(0).to(self.device)
        output = self.model(tensor)
        translation = self._extract_translation(output).strip()
        return translation if translation else "No translation found"


app = FastAPI(title="Image Translation API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


translator: TranslationModel | None = None


@app.on_event("startup")
def load_model_once() -> None:
    global translator
    try:
        model_path = next((path for path in MODEL_CANDIDATES if path.exists()), None)
        if model_path is None:
            raise FileNotFoundError(
                "detection.pt not found. Place it in backend/ or project root."
            )
        translator = TranslationModel(model_path)
    except Exception as exc:
        raise RuntimeError(f"Failed to load model at startup: {exc}") from exc


@app.get("/health")
def health() -> dict[str, str]:
    if translator is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    return {"status": "ok"}


@app.post("/translate")
async def translate(file: UploadFile = File(...)) -> dict[str, str]:
    if translator is None:
        raise HTTPException(status_code=503, detail="Model is not loaded")

    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Uploaded file must be an image")

    try:
        image_bytes = await file.read()
        image = Image.open(BytesIO(image_bytes)).convert("RGB")
        translation = translator.predict(image)
        return {"translation": translation}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Inference failed: {exc}") from exc
