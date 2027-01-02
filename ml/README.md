# Eigen

**Eigen** is EigenPlot's own small language model. It turns English sentences into equations. It is `google/flan-t5-small`, fine-tuned on sentences generated for this project.

This folder contains the complete pipeline to train, quantize and host it (~80 MB, ONNX INT8) on **Render Free Tier (512 MB RAM)**.

## Architecture

1. **Built-in translator (`lib/math-language.ts`)**: runs in the browser and answers most prompts without a network call. The model below is asked only when it is not sure.
2. **Eigen (`EIGENPLOT_MODEL_URL`)**: fine-tuned and quantized to **ONNX INT8 (~80 MB weights, ~180 MB RAM)**, running on Render's free plan with FastAPI and `onnxruntime`.
3. **Groq (`GROQ_API_KEY`)**: asked as well when Eigen has not answered within 0.9 s, for example while Render is waking up.

---

## Step 1: Train

[![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/CodeVoyager3/EigenPlot/blob/main/ml/train/eigen_colab.ipynb)

The notebook does everything on a free GPU: it makes the sentences, trains, runs the [exam](#compare-eigen-with-the-backup-model) and uploads the model to your Hugging Face account. To do it on your own computer:

```bash
python ml/train/generate_dataset.py --count 120000 --out ml/train/dataset.jsonl
node ml/train/check_dataset.mjs ml/train/dataset.jsonl
pip install torch transformers tokenizers onnx onnxruntime
python ml/train/finetune_flan_t5.py --data ml/train/dataset.jsonl --out ml/artifacts/eigen
```

## Step 2: Know the training data

[`generate_dataset.py`](train/generate_dataset.py) writes as many different sentences as you ask for. It starts from a meaning, such as a circle with a centre and an area, and picks one of many ways to say it.

- **Eigen copies, the server calculates.** For "circle with circumference 8 pi" he writes `x**2 + y**2 = (8/2)**2`. [`eigen_text.py`](render-service/eigen_text.py) turns that into `x^2 + y^2 = 16`. Small models copy well and calculate badly.
- **Powers are written `**`.** His alphabet has no `^`, so the earlier version turned `2^x` into `2x` without noticing.
- **Some sentences have no answer**, such as "graph of sales last month", so he learns to say nothing.
- **The exam stays out.** Sentences close to `tests/models.cases.mjs` are thrown away. Do not copy its sentences into the generator.

`check_dataset.mjs` draws every answer with the real engine and compares it with the app's built-in translator.

## Step 3: Deploy to Render Free Tier

1. Create a new **Web Service** on [Render](https://render.com) pointing to this repo with **Root Directory** set to `ml/render-service` (Docker runtime, Free plan).
2. Set environment variables on Render:
   - `MODEL_REPO=your-username/eigen`
   - `MODEL_API_KEY=<generate a random secret>`
3. Copy your Render service URL (e.g. `https://eigenplot-math-translator.onrender.com`).

## Step 4: Connect EigenPlot (`.env` / Vercel)

```env
EIGENPLOT_MODEL_URL="https://eigenplot-math-translator.onrender.com"
EIGENPLOT_MODEL_API_KEY="<same secret as Render>"
```

## Compare Eigen with the backup model

```bash
node --env-file=.env scripts/compare-models.mjs
```

This asks Eigen and Groq the same 58 sentences from [`tests/models.cases.mjs`](../tests/models.cases.mjs) and checks which graphs are right. The built-in translator cannot read any of them, so they are the kind of sentence that really reaches a model. They are not in the training data. Keep it that way, or the score stops meaning anything.

It reports right answers, wrong graphs, missing answers and answer times for each model, and for both together as the app uses them. A wrong graph is worse than no answer, because nobody is told about it.

With only one of the two set up, only that one is tested. To test a copy on another host, set `EIGENPLOT_MODEL_URL` to its address.

## Step 5 (Optional): Supabase Prompt Cache

The app does not use this cache yet; the script is a starting point.

Run `ml/supabase/prompt_cache.sql` in your Supabase SQL Editor to enable `pg_trgm` fuzzy + `pgvector` semantic caching.
