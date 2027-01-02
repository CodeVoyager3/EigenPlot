# Eigen

**Eigen** is EigenPlot's own small language model. It turns English sentences into equations. It is `google/flan-t5-small`, fine-tuned on sentences generated for this project.

This folder contains the complete pipeline to train, quantize and host it (~80 MB, ONNX INT8) on **Render Free Tier (512 MB RAM)**.

## Architecture

1. **Built-in translator (`lib/math-language.ts`)**: runs in the browser and answers most prompts without a network call. The model below is asked only when it is not sure.
2. **Eigen (`EIGENPLOT_MODEL_URL`)**: fine-tuned and quantized to **ONNX INT8 (~80 MB weights, ~180 MB RAM)**, running on Render's free plan with FastAPI and `onnxruntime`.
3. **Groq (`GROQ_API_KEY`)**: asked as well when Eigen has not answered within 0.9 s, for example while Render is waking up.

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

## Step 5 (Optional): Supabase Prompt Cache

The app does not use this cache yet; the script is a starting point.

Run `ml/supabase/prompt_cache.sql` in your Supabase SQL Editor to enable `pg_trgm` fuzzy + `pgvector` semantic caching.
