# EigenPlot Small Math Translator (`Flan-T5-Small` ONNX INT8 → Render Free Tier)

This folder contains the complete pipeline to train, quantize, and host a tiny (~80 MB) English-to-EigenPlot math equation model on **Render Free Tier (512 MB RAM)** with a **Supabase** prompt cache.

## Architecture

1. **Tier 1 — Self-Hosted Small Model (`EIGENPLOT_MODEL_URL`)**: Fine-tuned `google/flan-t5-small` (80M params) quantized to **ONNX INT8 (~80 MB weights, ~180 MB RAM)** running on Render Free Tier via FastAPI + `onnxruntime`.
2. **Tier 2 — Groq Fallback (`GROQ_API_KEY`)**: Instant fallback if Render is sleeping/cold-starting (>4.5s timeout) or not yet deployed.
3. **Tier 3 — Built-in Deterministic Fallback**: Always works offline with 0 dependencies.

---

## Step 1: Generate the Synthetic Training Dataset

```bash
python ml/train/generate_dataset.py --count 4000 --out ml/train/dataset.jsonl
```

## Step 2: Fine-Tune & Quantize to ONNX INT8 (Free Google Colab T4)

```bash
pip install torch transformers datasets accelerate optimum[onnxruntime] onnxruntime
python ml/train/finetune_flan_t5.py --data ml/train/dataset.jsonl --out ml/artifacts/flan-t5-eigenplot-onnx
```

Upload `ml/artifacts/flan-t5-eigenplot-onnx` to a Hugging Face model repo (e.g. `your-username/flan-t5-eigenplot-onnx`).

## Step 3: Deploy to Render Free Tier

1. Create a new **Web Service** on [Render](https://render.com) pointing to this repo with **Root Directory** set to `ml/render-service` (Docker runtime, Free plan).
2. Set environment variables on Render:
   - `MODEL_REPO=your-username/flan-t5-eigenplot-onnx`
   - `MODEL_API_KEY=<generate a random secret>`
3. Copy your Render service URL (e.g. `https://eigenplot-math-translator.onrender.com`).

## Step 4: Connect EigenPlot (`.env` / Vercel)

```env
EIGENPLOT_MODEL_URL="https://eigenplot-math-translator.onrender.com"
EIGENPLOT_MODEL_API_KEY="<same secret as Render>"
```

## Step 5 (Optional): Enable Supabase Prompt Cache

Run `ml/supabase/prompt_cache.sql` in your Supabase SQL Editor to enable `pg_trgm` fuzzy + `pgvector` semantic caching.
