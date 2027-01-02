"""
Inference service for Eigen, EigenPlot's own small model (Render Free Tier: 512 MB RAM, CPU-only)

Pure onnxruntime + tokenizers + numpy (NO PyTorch, NO CUDA, NO Transformers, NO Optimum).
Peak memory usage is ~160-200 MB, comfortably under Render's 512 MB Free Tier cap.

Environment Variables:
  MODEL_REPO    - Hugging Face repo ID or local path containing the quantized ONNX model
                  (e.g. "your-username/eigen")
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

from eigen_text import from_model, to_model

# Models trained before eigen_text.py existed were given this prefix and answered with JSON
PREFIX = "translate to eigenplot: "
MODEL_REPO = os.getenv("MODEL_REPO", "")
MODEL_API_KEY = os.getenv("MODEL_API_KEY", "")

state = {
    "tokenizer": None,
    "encoder": None,
    "decoder": None,
    "pad_id": 0,
    "eos_id": 1,
    "format": 1,
    # The tokens the model chooses from; None means all of them
    "answer_tokens": None,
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
        print(f"[Eigen] Loading pure-ONNX model from {MODEL_REPO}...")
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
        state["format"] = int(cfg.get("eigen_format", 1))
        state["answer_tokens"] = cfg.get("answer_tokens")
        state["tokenizer"] = Tokenizer.from_file(tok_path)
        state["encoder"] = make_session(enc_path)
        state["decoder"] = make_session(dec_path)
        state["ready"] = True
        print("[Eigen] Pure-ONNX sessions ready.")
    else:
        print("[Eigen] MODEL_REPO not set; running in uninitialized mode.")
    yield
    state["encoder"] = None
    state["decoder"] = None
    state["tokenizer"] = None
    state["ready"] = False


app = FastAPI(title="Eigen", lifespan=lifespan)


class TranslateRequest(BaseModel):
    prompt: str


class TranslateResponse(BaseModel):
    equations: List[str]
    summary: str
    latency_ms: float
    rejected: bool = False


def greedy_generate(prompt: str, max_new_tokens: int = 128) -> str:
    tokenizer: Tokenizer = state["tokenizer"]
    encoder: ort.InferenceSession = state["encoder"]
    decoder: ort.InferenceSession = state["decoder"]
    eos_id: int = state["eos_id"]

    encoded = tokenizer.encode(prompt)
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
        if state["answer_tokens"]:
            next_token = state["answer_tokens"][next_token]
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


ALLOWED_MATH_TOKENS = {
    "x", "y", "r", "t", "theta", "dy", "dx", "dt",
    "sin", "cos", "tan", "csc", "sec", "cot",
    "asin", "acos", "atan", "sinh", "cosh", "tanh",
    "exp", "ln", "log", "log10", "log2", "sqrt", "cbrt",
    "abs", "floor", "ceil", "sign", "sgn",
    "pi", "e", "tau", "phi",
    "vec", "field", "a", "b", "c", "k", "m", "n",
}

MATH_KEYWORDS_RE = re.compile(
    r"\b("
    r"sin|cos|tan|csc|sec|cot|asin|acos|atan|sinh|cosh|tanh|"
    r"exp|exponential|ln|log|logarithm|logarithmic|sqrt|root|cbrt|abs|absolute|"
    r"parabola|quadratic|cubic|quartic|polynomial|linear|line|slope|intercept|"
    r"circle|ellipse|hyperbola|conic|cardioid|lemniscate|lissajous|rose|petal|spiral|heart|infinity|"
    r"sine|cosine|tangent|wave|harmonic|oscillator|damped|decay|envelope|fourier|square\s+wave|"
    r"gaussian|bell\s+curve|normal\s+distribution|sigmoid|logistic|reciprocal|asymptote|"
    r"polar|implicit|explicit|parametric|curve|function|equation|formula|"
    r"derivative|integral|extremum|extrema|maximum|minimum|vertex|roots?|"
    r"vector|field|direction|phase|portrait|pendulum|ode|differential|attractor|"
    r"van\s+der\s+pol|lotka|volterra|predator|prey|saddle|center|spiral|focus|node|"
    r"radius|amplitude|frequency|period|phase\s+shift|shifted|scaled|reflected|"
    r"graph|plot"
    r")\b",
    re.IGNORECASE,
)

MATH_SYNTAX_RE = re.compile(r"(=|\^|\d\s*[\+\-\*/]\s*\d|[\+\-\*/]\s*[xyrθπ]|[xyr]\s*[\^2-9]|dy/dx|vec\s*\(|theta)", re.IGNORECASE)


def is_math_prompt(prompt: str) -> bool:
    p = prompt.strip()
    if not p:
        return False
    # Direct math expressions/symbols pass immediately
    if MATH_SYNTAX_RE.search(p):
        return True
    # Otherwise require at least one math domain keyword
    # Avoid passing generic prose that only contains "plot" (e.g. "plot of a movie")
    matches = [m.group(0).lower() for m in MATH_KEYWORDS_RE.finditer(p)]
    if not matches:
        return False
    if all(m in {"plot", "graph", "line", "wave", "heart", "root", "normal", "center", "focus", "node"} for m in matches):
        # Require a second math cue or variable when only ambiguous English words appear
        if not re.search(r"\b(x|y|r|theta|f\(x\)|equation|curve|function|math|radius|degree|petal)\b|\d", p, re.IGNORECASE):
            return False
    return True


def is_valid_equation(expr: str) -> bool:
    s = expr.strip()
    if not s or len(s) > 180:
        return False
    # Allow standard ASCII math characters only
    if not re.fullmatch(r"[a-zA-Z0-9\s+\-*/^().,'=\[\]]+", s):
        return False
    # Balanced parentheses
    depth = 0
    for ch in s:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth < 0:
                return False
    if depth != 0:
        return False
    # Ensure every identifier token is a known math function, constant, or variable
    for token in re.findall(r"[a-zA-Z]+", s):
        if token.lower() not in ALLOWED_MATH_TOKENS:
            return False
    return True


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
    eqs = [
        eq
        for eq in (sanitize_equation(str(e)) for e in parsed.get("equations", []) if str(e).strip())
        if is_valid_equation(eq)
    ]
    summary = str(parsed.get("summary", "")).strip() or "Drawn by Eigen."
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

    # Gate 1: Reject off-topic non-math prompts before spending CPU on greedy decoding
    if not is_math_prompt(prompt):
        return TranslateResponse(
            equations=[],
            summary="I can only plot mathematical equations, curves, and vector fields.",
            latency_ms=0.0,
            rejected=True,
        )

    t0 = time.perf_counter()
    modern = state["format"] >= 2
    raw = greedy_generate(to_model(prompt) if modern else PREFIX + prompt)
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    if modern:
        answers = from_model(raw)
        eqs = [eq for eq in answers if is_valid_equation(eq)]
        # One broken equation means the sentence was not understood, so none are shown
        if not eqs or len(eqs) < len(answers):
            return TranslateResponse(equations=[], summary="Could not derive a valid equation.", latency_ms=latency_ms, rejected=True)
        return TranslateResponse(equations=eqs, summary="Drawn by Eigen.", latency_ms=latency_ms)

    try:
        eqs, summary = parse_model_output(raw)
        if not eqs:
            return TranslateResponse(
                equations=[],
                summary="Could not derive a valid equation. Try describing a curve or formula.",
                latency_ms=latency_ms,
                rejected=True,
            )
        return TranslateResponse(equations=eqs, summary=summary, latency_ms=latency_ms)
    except Exception:
        cleaned = sanitize_equation(raw)
        if cleaned and is_valid_equation(cleaned):
            return TranslateResponse(
                equations=[cleaned],
                summary="Drawn by Eigen.",
                latency_ms=latency_ms,
            )
        raise HTTPException(status_code=422, detail=f"Unparseable model output: {raw}")
