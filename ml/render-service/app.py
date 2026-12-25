"""
EigenPlot Small-Model Inference Service (Render Free Tier: 512 MB RAM, CPU-only)

Pure onnxruntime + tokenizers + numpy (NO PyTorch, NO CUDA, NO Transformers, NO Optimum).
Peak memory usage is ~160-200 MB, comfortably under Render's 512 MB Free Tier cap.

Environment Variables:
  MODEL_REPO    - Hugging Face repo ID or local path containing the quantized ONNX model
                  (e.g. "your-username/flan-t5-eigenplot-onnx")
  MODEL_API_KEY - Optional shared secret checked against `Authorization: Bearer <key>`
"""

import json
import os
import re
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import List, Optional

import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, Header, HTTPException
from huggingface_hub import hf_hub_download
from pydantic import BaseModel
from tokenizers import Tokenizer

PREFIX = "translate to eigenplot: "
MODEL_REPO = os.getenv("MODEL_REPO", "")
MODEL_API_KEY = os.getenv("MODEL_API_KEY", "")

state = {
    "tokenizer": None,
    "encoder": None,
    "decoder": None,
    "pad_id": 0,
    "eos_id": 1,
    "ready": False,
}


def resolve_file(repo_or_dir: str, filename: str) -> str:
    local_path = Path(repo_or_dir) / filename
    if local_path.is_file():
        return str(local_path)
    return hf_hub_download(repo_id=repo_or_dir, filename=filename)


def make_session(onnx_path: str) -> ort.InferenceSession:
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    opts.enable_cpu_mem_arena = False
    opts.enable_mem_pattern = False
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
    return ort.InferenceSession(
        onnx_path,
        sess_options=opts,
        providers=["CPUExecutionProvider"],
    )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if MODEL_REPO:
        print(f"[EigenPlot ML] Loading pure-ONNX model from {MODEL_REPO}...")
        tok_path = resolve_file(MODEL_REPO, "tokenizer.json")
        cfg_path = resolve_file(MODEL_REPO, "config.json")

        try:
            enc_path = resolve_file(MODEL_REPO, "encoder_model_quantized.onnx")
            dec_path = resolve_file(MODEL_REPO, "decoder_model_quantized.onnx")
        except Exception:
            enc_path = resolve_file(MODEL_REPO, "encoder_model.onnx")
            dec_path = resolve_file(MODEL_REPO, "decoder_model.onnx")

        with open(cfg_path, "r", encoding="utf-8") as f:
            cfg = json.load(f)

        state["pad_id"] = int(cfg.get("decoder_start_token_id", cfg.get("pad_token_id", 0)))
        state["eos_id"] = int(cfg.get("eos_token_id", 1))
        state["tokenizer"] = Tokenizer.from_file(tok_path)
        state["encoder"] = make_session(enc_path)
        state["decoder"] = make_session(dec_path)
        state["ready"] = True
        print("[EigenPlot ML] Pure-ONNX sessions ready.")
    else:
        print("[EigenPlot ML] MODEL_REPO not set; running in uninitialized mode.")
    yield
    state["encoder"] = None
    state["decoder"] = None
    state["tokenizer"] = None
    state["ready"] = False


app = FastAPI(title="EigenPlot Small Math Translator", lifespan=lifespan)


class TranslateRequest(BaseModel):
    prompt: str


class TranslateResponse(BaseModel):
    equations: List[str]
    summary: str
    latency_ms: float


def greedy_generate(prompt: str, max_new_tokens: int = 128) -> str:
    tokenizer: Tokenizer = state["tokenizer"]
    encoder: ort.InferenceSession = state["encoder"]
    decoder: ort.InferenceSession = state["decoder"]
    eos_id: int = state["eos_id"]

    encoded = tokenizer.encode(PREFIX + prompt)
    ids = encoded.ids[:96]
    if not ids or ids[-1] != eos_id:
        ids = ids[:95] + [eos_id]

    input_ids = np.array([ids], dtype=np.int64)
    attention_mask = np.ones_like(input_ids, dtype=np.int64)

    (encoder_hidden_states,) = encoder.run(
        ["last_hidden_state"],
        {
            "input_ids": input_ids,
            "attention_mask": attention_mask,
        },
    )

    generated = [state["pad_id"]]
    for _ in range(max_new_tokens):
        dec_ids = np.array([generated], dtype=np.int64)
        (logits,) = decoder.run(
            ["logits"],
            {
                "input_ids": dec_ids,
                "encoder_hidden_states": encoder_hidden_states,
                "encoder_attention_mask": attention_mask,
            },
        )
        next_token = int(np.argmax(logits[0, -1]))
        if next_token == eos_id:
            break
        generated.append(next_token)

    return tokenizer.decode(generated[1:], skip_special_tokens=True).strip()


@app.get("/health")
def health():
    return {
        "status": "ok" if state["ready"] else "no_model_configured",
        "model_repo": MODEL_REPO or None,
    }


def sanitize_equation(expr: str) -> str:
    # T5 SentencePiece treats '^' as <unk>, so recover powers like x2 -> x^2, y3 -> y^3, )2 -> )^2
    s = expr.strip()
    s = re.sub(r"([xy\)])([2-9])\b", r"\1^\2", s)
    return s


def parse_model_output(raw: str) -> tuple[List[str], str]:
    candidate = raw.strip()
    if candidate.startswith('"') and not candidate.startswith("{"):
        candidate = "{" + candidate + "}"
    parsed = json.loads(candidate)
    eqs = [sanitize_equation(str(e)) for e in parsed.get("equations", []) if str(e).strip()]
    summary = str(parsed.get("summary", "")).strip() or "Generated by EigenPlot Small Model."
    return eqs, summary


@app.post("/translate", response_model=TranslateResponse)
def translate(
    req: TranslateRequest,
    authorization: Optional[str] = Header(default=None),
):
    if MODEL_API_KEY:
        expected = f"Bearer {MODEL_API_KEY}"
        if authorization != expected:
            raise HTTPException(status_code=401, detail="Unauthorized")

    if not state["ready"]:
        raise HTTPException(status_code=503, detail="Model not loaded. Set MODEL_REPO.")

    prompt = req.prompt.strip()
    if not prompt:
        return TranslateResponse(equations=[], summary="", latency_ms=0.0)

    t0 = time.perf_counter()
    raw = greedy_generate(prompt)
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    try:
        eqs, summary = parse_model_output(raw)
        return TranslateResponse(equations=eqs, summary=summary, latency_ms=latency_ms)
    except Exception:
        if raw and ("=" in raw or "x" in raw or "vec(" in raw):
            return TranslateResponse(
                equations=[sanitize_equation(raw)],
                summary="Generated by EigenPlot Small Model.",
                latency_ms=latency_ms,
            )
        raise HTTPException(status_code=422, detail=f"Unparseable model output: {raw}")
