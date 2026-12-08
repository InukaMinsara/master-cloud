# MASTER CLOUD COMPUTE FABRIC — PERSONAL BYO GPU WORKER LAUNCHER
# Legitimate single-user runtime connector for Google Colab / Kaggle / Local Python
# Run this cell in your own Google Colab (Runtime -> T4 GPU) or Kaggle Notebook

!pip install -q fastapi uvicorn python-multipart pydantic pycloudflared

import os
import secrets
import subprocess
import time

WORKER_TOKEN = secrets.token_urlsafe(24)

backend_code = '''
import io
import os
import time
import secrets
import contextlib
import traceback
import torch
from typing import Optional
from fastapi import FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="Master Cloud Personal GPU Worker")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:3000", "http://localhost:3000"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

# Fail closed: require strong bearer token (auto-generate ephemeral CSPRNG secret if omitted)
EXPECTED_TOKEN = os.environ.get("MC_WORKER_TOKEN", "").strip()
if len(EXPECTED_TOKEN) < 16:
    EXPECTED_TOKEN = secrets.token_urlsafe(32)
    print(f"[SECURITY] MC_WORKER_TOKEN missing/weak — generated ephemeral CSPRNG token for this session.")
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
GPU_NAME = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU"
TOTAL_VRAM = round(torch.cuda.get_device_properties(0).total_memory / (1024 ** 3), 2) if torch.cuda.is_available() else 0

NOTEBOOK_GLOBALS = {"torch": torch, "__name__": "__main__"}

def verify_auth(authorization: Optional[str]):
    if not EXPECTED_TOKEN:
        raise HTTPException(status_code=503, detail="Worker auth secret not initialized")
    token = (authorization or "").replace("Bearer ", "").strip()
    if not token or not secrets.compare_digest(token, EXPECTED_TOKEN):
        raise HTTPException(status_code=401, detail="Invalid or missing worker bearer token")

@app.get("/health")
def health():
    free_vram = 0
    if torch.cuda.is_available():
        free_vram = round(torch.cuda.mem_get_info()[0] / (1024 ** 3), 2)
    return {
        "status": "healthy",
        "online": True,
        "device": DEVICE,
        "gpu": GPU_NAME,
        "total_vram_gb": TOTAL_VRAM,
        "free_vram_gb": free_vram,
        "supports_exec": True,
        "auth_required": bool(EXPECTED_TOKEN),
        "timestamp": time.time(),
    }

class ExecRequest(BaseModel):
    code: str
    timeout_sec: Optional[int] = 45

@app.post("/api/v1/exec")
def exec_cell(req: ExecRequest, authorization: Optional[str] = Header(default=None)):
    verify_auth(authorization)
    start = time.perf_counter()
    stdout_buf = io.StringIO()
    stderr_buf = io.StringIO()
    result_str = ""
    success = True
    error_str = None

    try:
        with contextlib.redirect_stdout(stdout_buf), contextlib.redirect_stderr(stderr_buf):
            compiled = compile(req.code, "<master-notebook>", "exec")
            exec(compiled, NOTEBOOK_GLOBALS)
    except Exception:
        success = False
        error_str = traceback.format_exc()
        stderr_buf.write(error_str)

    elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
    return {
        "success": success,
        "stdout": stdout_buf.getvalue(),
        "stderr": stderr_buf.getvalue(),
        "result": result_str,
        "elapsed_ms": elapsed_ms,
        "hardware": f"{GPU_NAME} ({TOTAL_VRAM} GB VRAM)",
        "error": error_str,
    }
'''

with open("master_worker_backend.py", "w") as f:
    f.write(backend_code)

env = os.environ.copy()
env["MC_WORKER_TOKEN"] = WORKER_TOKEN
server_process = subprocess.Popen(
    ["uvicorn", "master_worker_backend:app", "--host", "0.0.0.0", "--port", "8000"],
    env=env,
)
time.sleep(3)

from pycloudflared import try_cloudflare
public_url = try_cloudflare(port=8000)
print("\n" + "=" * 68)
print("  MASTER CLOUD PERSONAL GPU WORKER IS LIVE!")
print(f"  1) Worker URL:   {public_url.tunnel_url}")
print(f"  2) Bearer Token: {WORKER_TOKEN}")
print("  Paste both into Master Cloud -> Compute Hub -> Connect Free GPU!")
print("=" * 68 + "\n")
