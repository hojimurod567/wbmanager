"""Free local image super-resolution using the official Real-ESRGAN Windows build."""

from __future__ import annotations

import shutil
import subprocess
import tempfile
import threading
import urllib.request
import zipfile
from io import BytesIO
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response
from PIL import Image, UnidentifiedImageError

router = APIRouter(prefix="/api/image-tools", tags=["Image tools"])

_RELEASE_URL = (
    "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/"
    "realesrgan-ncnn-vulkan-20220424-windows.zip"
)
_TOOLS_DIR = Path(__file__).resolve().parents[2] / "storage" / "tools" / "realesrgan-ncnn-vulkan"
_MAX_UPLOAD_BYTES = 25 * 1024 * 1024
_MAX_PIXELS = 8_000_000
# The Intel HD 620 can take longer than the request budget on multi-megapixel
# photos. Cap the model input to keep local processing responsive; small images
# remain untouched, while large images are resized with Lanczos before inference.
_MODEL_MAX_PIXELS = 700_000
_INSTALL_LOCK = threading.Lock()
_ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def _install_runner() -> tuple[Path, Path]:
    """Fetch the pinned upstream Windows package on first use and cache it locally."""
    exe = next(_TOOLS_DIR.rglob("realesrgan-ncnn-vulkan.exe"), None) if _TOOLS_DIR.exists() else None
    if exe:
        models = exe.parent / "models"
        if models.is_dir():
            return exe, models

    with _INSTALL_LOCK:
        exe = next(_TOOLS_DIR.rglob("realesrgan-ncnn-vulkan.exe"), None) if _TOOLS_DIR.exists() else None
        if exe and (exe.parent / "models").is_dir():
            return exe, exe.parent / "models"
        _TOOLS_DIR.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="realesrgan-download-") as temp_dir:
            archive_path = Path(temp_dir) / "realesrgan.zip"
            try:
                with urllib.request.urlopen(_RELEASE_URL, timeout=90) as upstream, archive_path.open("wb") as out:
                    length = int(upstream.headers.get("Content-Length", "0"))
                    if length > 180 * 1024 * 1024:
                        raise HTTPException(status_code=502, detail="Бастаи модели Real-ESRGAN аз ҳад калон аст.")
                    shutil.copyfileobj(upstream, out)
            except HTTPException:
                raise
            except Exception as exc:
                raise HTTPException(status_code=503, detail="Модели Real-ESRGAN боргирӣ нашуд. Пайвасти интернетро санҷед.") from exc

            stage = Path(temp_dir) / "package"
            stage.mkdir()
            try:
                with zipfile.ZipFile(archive_path) as archive:
                    for member in archive.infolist():
                        target = (stage / member.filename).resolve()
                        if stage.resolve() not in target.parents and target != stage.resolve():
                            raise HTTPException(status_code=502, detail="Бастаи модели Real-ESRGAN файли нодуруст дорад.")
                    archive.extractall(stage)
            except (zipfile.BadZipFile, OSError) as exc:
                raise HTTPException(status_code=502, detail="Бастаи модели Real-ESRGAN кушода нашуд.") from exc

            exe = next(stage.rglob("realesrgan-ncnn-vulkan.exe"), None)
            models = (exe.parent / "models") if exe else None
            if not exe or not models or not models.is_dir():
                raise HTTPException(status_code=502, detail="Дар бастаи расмӣ файли иҷрокунанда ё модел ёфт нашуд.")
            if _TOOLS_DIR.exists():
                shutil.rmtree(_TOOLS_DIR)
            shutil.copytree(exe.parent, _TOOLS_DIR)
            exe = _TOOLS_DIR / exe.name
            return exe, _TOOLS_DIR / "models"


def _run_model(input_path: Path, output_path: Path, scale: int) -> None:
    exe, models = _install_runner()
    args = [
        str(exe), "-i", str(input_path), "-o", str(output_path),
        "-s", str(scale), "-n", "realesrgan-x4plus", "-m", str(models), "-f", "png",
    ]
    try:
        result = subprocess.run(args, capture_output=True, text=True, timeout=300, check=False,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(status_code=504, detail="Коркарди акс зиёда аз 5 дақиқа идома ёфт. Акси хурдтарро санҷед.") from exc
    except OSError as exc:
        raise HTTPException(status_code=503, detail="Real-ESRGAN оғоз нашуд. Windows ва драйвери графикиро санҷед.") from exc
    if result.returncode != 0 or not output_path.is_file():
        detail = (result.stderr or result.stdout or "")[-1200:]
        raise HTTPException(status_code=503, detail=("Real-ESRGAN кор накард. Шояд драйвери графикӣ Vulkan-ро дастгирӣ намекунад. " + detail).strip())


@router.post("/upscale")
async def upscale_image(file: UploadFile = File(...), scale: int = Form(2)):
    if scale not in (2, 4):
        raise HTTPException(status_code=400, detail="Андозаи зиёдкунӣ бояд 2 ё 4 бошад.")
    suffix = Path(file.filename or "image.jpg").suffix.lower()
    if suffix not in _ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Формати JPG, PNG ё WebP-ро истифода баред.")
    image_bytes = await file.read(_MAX_UPLOAD_BYTES + 1)
    if not image_bytes or len(image_bytes) > _MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Акс бояд хурдтар аз 25 МБ бошад.")
    try:
        with Image.open(BytesIO(image_bytes)) as image:
            if image.width * image.height > _MAX_PIXELS:
                raise HTTPException(status_code=413, detail="Акс бояд камтар аз 8 мегапиксел бошад, то модели Real-ESRGAN хотираи аз ҳад зиёд истифода набарад.")
            image.verify()
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(status_code=400, detail="Файли боршуда акси дуруст нест.") from exc

    with tempfile.TemporaryDirectory(prefix="wb-image-upscale-") as temp_dir:
        folder = Path(temp_dir)
        input_path = folder / f"input{suffix}"
        output_path = folder / "enhanced.png"
        with Image.open(BytesIO(image_bytes)) as image:
            original_width, original_height = image.size
            processed = image.copy()
            if original_width * original_height > _MODEL_MAX_PIXELS:
                ratio = (_MODEL_MAX_PIXELS / (original_width * original_height)) ** 0.5
                target_size = (max(1, int(original_width * ratio)), max(1, int(original_height * ratio)))
                processed = processed.resize(target_size, Image.Resampling.LANCZOS)
                # PNG avoids a second lossy JPEG compression before inference.
                input_path = folder / "input-optimized.png"
                processed.save(input_path, format="PNG")
            else:
                input_path.write_bytes(image_bytes)
        await run_in_threadpool(_run_model, input_path, output_path, scale)
        output = output_path.read_bytes()
        with Image.open(BytesIO(output)) as enhanced:
            width, height = enhanced.size
        return Response(
            content=output,
            media_type="image/png",
            headers={
                "X-Image-Width": str(width),
                "X-Image-Height": str(height),
                "X-Image-Original-Width": str(original_width),
                "X-Image-Original-Height": str(original_height),
                "X-Image-Processed-Width": str(processed.width),
                "X-Image-Processed-Height": str(processed.height),
                "Content-Disposition": "attachment; filename=enhanced.png",
            },
        )
