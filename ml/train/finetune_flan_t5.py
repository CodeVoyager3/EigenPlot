"""
Trains Eigen and writes the files the server needs.

  python ml/train/generate_dataset.py --count 60000 --out ml/train/dataset.jsonl
  python ml/train/finetune_flan_t5.py --data ml/train/dataset.jsonl --out ml/artifacts/eigen

Needs torch, transformers, onnx, onnxruntime and tokenizers. Runs on a free Colab GPU; a CPU
works too, only slower. ml/train/eigen_colab.ipynb does all of this with one click.
"""

import argparse
import inspect
import json
import math
import random
import re
import shutil
import sys
import time
from pathlib import Path

import numpy as np
import torch
from tokenizers import Tokenizer
from transformers import T5ForConditionalGeneration

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "render-service"))
from eigen_text import from_model  # noqa: E402

PAD, EOS = 0, 1
MAX_IN, MAX_OUT = 96, 96


def load(path, tokenizer):
    rows = [json.loads(line) for line in Path(path).read_text(encoding="utf-8").splitlines()]
    data = []
    for row in rows:
        source, target = tokenizer.encode(row["input"]).ids, tokenizer.encode(row["target"]).ids
        if len(source) <= MAX_IN and len(target) <= MAX_OUT:
            data.append((source, target, row))
    return data


def batches(data, size, rng):
    """Sentences of similar length together, so little time is spent on padding."""
    order = sorted(range(len(data)), key=lambda i: len(data[i][1]) + len(data[i][0]) / 2 + rng.random() * 4)
    groups = [order[i:i + size] for i in range(0, len(order), size)]
    rng.shuffle(groups)
    return groups


def pad(lists, value):
    width = max(map(len, lists))
    return torch.tensor([row + [value] * (width - len(row)) for row in lists])


def answer_tokens(data, tokenizer):
    """
    The few hundred tokens an equation can contain, out of 32,000. Scoring only these makes
    Eigen smaller and quicker, and he cannot wander off into other words.
    """
    used = {PAD, EOS}.union(*(target for _, target, _ in data))
    numbers = {i for token, i in tokenizer.get_vocab().items() if re.fullmatch(r"▁?[0-9.]+", token)}
    return sorted(used | numbers)


def keep_only(model, tokens):
    """Replaces the output layer with one that knows only these tokens."""
    small = torch.nn.Linear(model.config.d_model, len(tokens), bias=False)
    small.weight.data = model.lm_head.weight.data[tokens].clone()
    model.lm_head = small
    model.answer_tokens = tokens


@torch.no_grad()
def write(model, sources, device):
    """Greedy answers for a batch, as token numbers."""
    ids = pad(sources, PAD).to(device)
    mask = (ids != PAD).long()
    read = model.encoder(input_ids=ids, attention_mask=mask).last_hidden_state
    known = torch.tensor(model.answer_tokens, device=device)
    out = torch.zeros(len(sources), 1, dtype=torch.long, device=device)
    done = torch.zeros(len(sources), dtype=torch.bool, device=device)
    for _ in range(MAX_OUT):
        hidden = model.decoder(input_ids=out, encoder_hidden_states=read, encoder_attention_mask=mask, use_cache=False).last_hidden_state[:, -1]
        token = known[model.lm_head(hidden * output_scale(model)).argmax(-1)].masked_fill(done, PAD)
        out = torch.cat([out, token[:, None]], 1)
        done |= token == EOS
        if done.all():
            break
    return out[:, 1:].tolist()


def exam(rows, tokenizer, ask):
    """Share of sentences where every equation comes out exactly as expected, and the misses."""
    misses = []
    for start in range(0, len(rows), 64):
        chunk = sorted(rows[start:start + 64], key=lambda r: len(r[0]))
        for (_, _, row), tokens in zip(chunk, ask([source for source, _, _ in chunk])):
            got = from_model(tokenizer.decode(tokens))
            if got != row["equations"]:
                misses.append((row["prompt"], row["equations"], got))
    return 1 - len(misses) / len(rows), misses


def ask_exported(folder):
    """The finished files, used one sentence at a time as the server does."""
    import onnxruntime as ort

    encoder, decoder = (ort.InferenceSession(str(folder / f"{n}_model_quantized.onnx"), providers=["CPUExecutionProvider"]) for n in ("encoder", "decoder"))
    known = json.loads((folder / "config.json").read_text())["answer_tokens"]

    def ask(sources):
        for source in sources:
            ids = np.array([source])
            mask = np.ones_like(ids)
            read = encoder.run(None, {"input_ids": ids, "attention_mask": mask})[0]
            out = [PAD]
            while out[-1] != EOS and len(out) <= MAX_OUT:
                scores = decoder.run(None, {"input_ids": np.array([out]), "encoder_hidden_states": read, "encoder_attention_mask": mask})[0]
                out.append(known[int(scores[0, -1].argmax())])
            yield out[1:]

    return ask


def output_scale(model):
    """T5 scales its output only when it shares one table for reading and writing. Version 5 of transformers renamed the setting."""
    scaled = getattr(model.config, "scale_decoder_outputs", model.config.tie_word_embeddings)
    return model.model_dim ** -0.5 if scaled else 1.0


def loss_of(model, ids, labels, position):
    """`position` maps a token to its place among the answer tokens."""
    mask = (ids != PAD).long()
    read = model.encoder(input_ids=ids, attention_mask=mask).last_hidden_state
    hidden = model.decoder(
        input_ids=model._shift_right(labels), encoder_hidden_states=read, encoder_attention_mask=mask, use_cache=False
    ).last_hidden_state
    hidden = hidden * output_scale(model)
    real = labels != -100
    return torch.nn.functional.cross_entropy(model.lm_head(hidden[real]).float(), position[labels[real]])


class Encoder(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.encoder = model.encoder

    def forward(self, input_ids, attention_mask):
        return self.encoder(input_ids=input_ids, attention_mask=attention_mask, return_dict=True).last_hidden_state


class Decoder(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, input_ids, encoder_hidden_states, encoder_attention_mask):
        hidden = self.model.decoder(
            input_ids=input_ids, encoder_hidden_states=encoder_hidden_states,
            encoder_attention_mask=encoder_attention_mask, use_cache=False, return_dict=True,
        ).last_hidden_state
        return self.model.lm_head(hidden * output_scale(self.model))


def export(model, base, out):
    import onnx
    from onnxruntime.quantization import QuantType, quantize_dynamic

    out.mkdir(parents=True, exist_ok=True)
    model = model.cpu().eval()
    work = out / "fp32"
    work.mkdir(exist_ok=True)
    ids = torch.ones(1, 7, dtype=torch.long)
    hidden = torch.zeros(1, 7, model.config.d_model)
    text = {0: "batch", 1: "text"}
    # Newer PyTorch versions export differently unless told not to
    options = {"opset_version": 17}
    if "dynamo" in inspect.signature(torch.onnx.export).parameters:
        options["dynamo"] = False
    with torch.no_grad():
        torch.onnx.export(
            Encoder(model), (ids, ids), str(work / "encoder_model.onnx"), input_names=["input_ids", "attention_mask"],
            output_names=["last_hidden_state"], dynamic_axes={"input_ids": text, "attention_mask": text, "last_hidden_state": text}, **options,
        )
        torch.onnx.export(
            Decoder(model), (ids[:, :3], hidden, ids), str(work / "decoder_model.onnx"),
            input_names=["input_ids", "encoder_hidden_states", "encoder_attention_mask"], output_names=["logits"],
            dynamic_axes={"input_ids": {0: "batch", 1: "answer"}, "encoder_hidden_states": text, "encoder_attention_mask": text, "logits": {0: "batch", 1: "answer"}}, **options,
        )
    for name in ("encoder_model", "decoder_model"):
        # 8-bit numbers ruin these two layers of T5: with them, one answer in four changed
        nodes = onnx.load(work / f"{name}.onnx", load_external_data=False).graph.node
        fragile = [n.name for n in nodes if n.op_type == "MatMul" and ("/wo/" in n.name or "/lm_head/" in n.name)]
        assert len(fragile) >= model.config.num_layers, "The layers to protect were not found"
        quantize_dynamic(work / f"{name}.onnx", out / f"{name}_quantized.onnx", weight_type=QuantType.QInt8, per_channel=True, reduce_range=True, nodes_to_exclude=fragile)
    shutil.rmtree(work)

    config = json.loads(Path(base, "config.json").read_text())
    # Tells the server how to talk to this model; see eigen_text.py
    config["eigen_format"] = 2
    config["answer_tokens"] = model.answer_tokens
    (out / "config.json").write_text(json.dumps(config, indent=2))
    shutil.copy(Path(base, "tokenizer.json"), out / "tokenizer.json")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base-model", default="google/flan-t5-small", help="Hugging Face name or local folder")
    parser.add_argument("--data", default="ml/train/dataset.jsonl")
    parser.add_argument("--out", type=Path, default=Path("ml/artifacts/eigen"))
    parser.add_argument("--epochs", type=float, default=8)
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--lr", type=float, default=1e-3)
    args = parser.parse_args()

    base = Path(args.base_model)
    if not base.is_dir():
        from huggingface_hub import snapshot_download
        base = Path(snapshot_download(args.base_model, allow_patterns=["*.json", "*.safetensors"]))

    torch.manual_seed(0)
    rng = random.Random(0)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    tokenizer = Tokenizer.from_file(str(base / "tokenizer.json"))
    model = T5ForConditionalGeneration.from_pretrained(base).float()
    data = load(args.data, tokenizer)
    tokens = answer_tokens(data, tokenizer)
    keep_only(model, tokens)
    model.to(device)
    position = torch.zeros(model.config.vocab_size, dtype=torch.long, device=device)
    position[tokens] = torch.arange(len(tokens), device=device)
    rng.shuffle(data)
    held_out, data = data[:400], data[400:]
    print(f"{len(data)} sentences to learn, {len(held_out)} kept aside, {len(tokens)} answer tokens, on {device}")

    decay = [p for p in model.parameters() if p.ndim > 1]
    rest = [p for p in model.parameters() if p.ndim <= 1]
    optimizer = torch.optim.AdamW([{"params": decay, "weight_decay": 0.01}, {"params": rest, "weight_decay": 0}], lr=args.lr, fused=True)
    total = math.ceil(len(data) / args.batch_size * args.epochs)
    warm_up, step, losses, started = 200, 0, [], time.time()
    model.train()
    while step < total:
        for group in batches(data, args.batch_size, rng):
            if step >= total:
                break
            progress = max(0, (step - warm_up) / max(1, total - warm_up))
            for g in optimizer.param_groups:
                g["lr"] = args.lr * min((step + 1) / warm_up, 0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * progress)))
            ids = pad([data[i][0] for i in group], PAD).to(device)
            labels = pad([data[i][1] for i in group], -100).to(device)
            loss = loss_of(model, ids, labels, position)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            optimizer.zero_grad(set_to_none=True)
            losses.append(loss.item())
            step += 1
            if step % 200 == 0:
                spent = (time.time() - started) / 60
                print(f"step {step}/{total}  loss {np.mean(losses[-200:]):.4f}  {spent:.1f} min, about {spent / step * (total - step):.0f} left", flush=True)
            if step % 2000 == 0 and step < total:
                model.eval()
                print(f"  kept-aside sentences right: {exam(held_out[:128], tokenizer, lambda s: write(model, s, device))[0]:.1%}", flush=True)
                model.train()

    model.eval()
    share, misses = exam(held_out, tokenizer, lambda s: write(model, s, device))
    print(f"\nKept-aside sentences exactly right: {share:.1%}")
    for prompt, want, got in misses[:12]:
        print(f"  {prompt}\n      wanted {' | '.join(want) or 'nothing'}\n      got    {' | '.join(got) or 'nothing'}")
    export(model, base, args.out)
    size = sum(f.stat().st_size for f in args.out.glob("*")) / 1e6
    share, _ = exam(held_out[:200], tokenizer, ask_exported(args.out))
    print(f"\nSaved to {args.out} ({size:.0f} MB). The saved files get {share:.1%} of the first 200 right.")


if __name__ == "__main__":
    main()
