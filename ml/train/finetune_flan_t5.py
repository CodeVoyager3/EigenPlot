"""
Fine-tune google/flan-t5-small (80M params) on EigenPlot's natural-language -> math JSON dataset
and export a quantized INT8 ONNX model (~80 MB) optimized for Render Free Tier (512 MB RAM).

Designed to run on a free Google Colab T4 GPU in ~10-15 minutes:
  pip install torch transformers datasets accelerate optimum[onnxruntime] onnxruntime
  python ml/train/generate_dataset.py --count 4000 --out ml/train/dataset.jsonl
  python ml/train/finetune_flan_t5.py --data ml/train/dataset.jsonl --out ml/artifacts/flan-t5-eigenplot-onnx
"""

import argparse
from pathlib import Path
from datasets import load_dataset
from transformers import (
    AutoModelForSeq2SeqLM,
    AutoTokenizer,
    DataCollatorForSeq2Seq,
    Seq2SeqTrainer,
    Seq2SeqTrainingArguments,
)
from optimum.onnxruntime import ORTModelForSeq2SeqLM, ORTQuantizer  # type: ignore[import-not-found]
from optimum.onnxruntime.configuration import AutoQuantizationConfig  # type: ignore[import-not-found]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-model", type=str, default="google/flan-t5-small")
    parser.add_argument("--data", type=str, default="ml/train/dataset.jsonl")
    parser.add_argument("--epochs", type=int, default=6)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--out", type=str, default="ml/artifacts/flan-t5-eigenplot-onnx")
    args = parser.parse_args()

    out_dir = Path(args.out)
    pt_dir = out_dir.parent / "flan-t5-eigenplot-pt"
    fp32_onnx_dir = out_dir.parent / "flan-t5-eigenplot-onnx-fp32"

    dataset = load_dataset("json", data_files=args.data, split="train")
    split = dataset.train_test_split(test_size=0.05, seed=42)

    tokenizer = AutoTokenizer.from_pretrained(args.base_model)
    model = AutoModelForSeq2SeqLM.from_pretrained(args.base_model)

    def preprocess(batch):
        inputs = tokenizer(batch["input"], max_length=96, truncation=True)
        targets = tokenizer(text_target=batch["target"], max_length=160, truncation=True)
        inputs["labels"] = targets["input_ids"]
        return inputs

    tokenized = split.map(preprocess, batched=True, remove_columns=["input", "target"])

    training_args = Seq2SeqTrainingArguments(
        output_dir=str(pt_dir),
        eval_strategy="epoch",
        save_strategy="epoch",
        learning_rate=args.lr,
        per_device_train_batch_size=args.batch_size,
        per_device_eval_batch_size=args.batch_size,
        num_train_epochs=args.epochs,
        weight_decay=0.01,
        fp16=True,
        logging_steps=50,
        load_best_model_at_end=True,
        save_total_limit=1,
        report_to="none",
    )

    trainer = Seq2SeqTrainer(
        model=model,
        args=training_args,
        train_dataset=tokenized["train"],
        eval_dataset=tokenized["test"],
        tokenizer=tokenizer,
        data_collator=DataCollatorForSeq2Seq(tokenizer=tokenizer, model=model),
    )

    print("1/3 Fine-tuning Flan-T5-Small...")
    trainer.train()
    trainer.save_model(str(pt_dir))
    tokenizer.save_pretrained(str(pt_dir))

    print("2/3 Exporting to ONNX...")
    ort_model = ORTModelForSeq2SeqLM.from_pretrained(str(pt_dir), export=True)
    ort_model.save_pretrained(str(fp32_onnx_dir))
    tokenizer.save_pretrained(str(fp32_onnx_dir))

    print("3/3 Applying dynamic INT8 quantization (~80 MB total)...")
    out_dir.mkdir(parents=True, exist_ok=True)
    qconfig = AutoQuantizationConfig.avx2(is_static=False, per_channel=False)
    for onnx_file in sorted(fp32_onnx_dir.glob("*.onnx")):
        quantizer = ORTQuantizer.from_pretrained(str(fp32_onnx_dir), file_name=onnx_file.name)
        quantizer.quantize(save_dir=str(out_dir), quantization_config=qconfig)

    # Copy tokenizer & config files alongside quantized ONNX graphs
    tokenizer.save_pretrained(str(out_dir))
    for cfg in ["config.json", "generation_config.json"]:
        src = fp32_onnx_dir / cfg
        if src.exists():
            (out_dir / cfg).write_bytes(src.read_bytes())

    print(f"Done! Quantized ONNX model saved to: {out_dir}")
    print("Upload this folder to Hugging Face Hub and set MODEL_REPO on Render.")


if __name__ == "__main__":
    main()
