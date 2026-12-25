#!/usr/bin/env bash
# Usage: ./engine/test.sh              unit tests under ASan + UBSan
#        ./engine/test.sh fuzz [secs]  libFuzzer run (needs clang)
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT="$(mktemp -d)"
trap 'rm -rf "${OUT}"' EXIT

SOURCES=("${DIR}"/src/{parser,vm,implicit_quadtree,vector_field}.cpp)
FLAGS=(-std=c++20 -g -O1 -I"${DIR}/src"
       -fsanitize=address,undefined,float-cast-overflow -fno-sanitize-recover=all)

if [[ "${1:-}" == "fuzz" ]]; then
  clang++ "${FLAGS[@]}" -fsanitize=fuzzer "${SOURCES[@]}" "${DIR}/src/wasm_api.cpp" \
    "${DIR}/tests/fuzz_engine.cpp" -o "${OUT}/fuzz"
  mkdir -p "${OUT}/corpus"
  "${OUT}/fuzz" -max_total_time="${2:-60}" -max_len=512 -timeout=10 \
    -dict="${DIR}/tests/fuzz.dict" -artifact_prefix="${DIR}/tests/" "${OUT}/corpus"
else
  "${CXX:-g++}" "${FLAGS[@]}" "${SOURCES[@]}" "${DIR}/tests/engine_test.cpp" -o "${OUT}/engine_test"
  "${OUT}/engine_test"
fi
