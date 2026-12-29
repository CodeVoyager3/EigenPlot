#include "engine.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <vector>

#ifdef __wasm_simd128__
#include <wasm_simd128.h>
#endif

namespace eigenplot {

namespace {

constexpr double kPi = 3.14159265358979323846;
constexpr double kTwoPi = 6.28318530717958647692;

Interval iv_add(const Interval& a, const Interval& b) {
    if (!a.valid || !b.valid) return Interval::empty();
    return {a.lo + b.lo, a.hi + b.hi, true, a.touches_pole || b.touches_pole};
}

Interval iv_sub(const Interval& a, const Interval& b) {
    if (!a.valid || !b.valid) return Interval::empty();
    return {a.lo - b.hi, a.hi - b.lo, true, a.touches_pole || b.touches_pole};
}

Interval iv_mul(const Interval& a, const Interval& b) {
    if (!a.valid || !b.valid) return Interval::empty();
    double p1 = a.lo * b.lo;
    double p2 = a.lo * b.hi;
    double p3 = a.hi * b.lo;
    double p4 = a.hi * b.hi;
    if (std::isnan(p1) || std::isnan(p2) || std::isnan(p3) || std::isnan(p4)) {
        // 0 * inf: nothing can be ruled out, and a NaN bound would prune visible cells
        return {-std::numeric_limits<double>::infinity(),
                std::numeric_limits<double>::infinity(),
                true,
                a.touches_pole || b.touches_pole};
    }
    double lo = std::min({p1, p2, p3, p4});
    double hi = std::max({p1, p2, p3, p4});
    return {lo, hi, true, a.touches_pole || b.touches_pole};
}

Interval iv_div(const Interval& a, const Interval& b) {
    if (!a.valid || !b.valid) return Interval::empty();
    if (b.lo <= 0.0 && b.hi >= 0.0) {
        // Denominator crosses zero -> vertical asymptote / pole inside interval
        return {-std::numeric_limits<double>::infinity(),
                std::numeric_limits<double>::infinity(),
                true,
                true};
    }
    Interval inv_b = {1.0 / b.hi, 1.0 / b.lo, true, b.touches_pole};
    return iv_mul(a, inv_b);
}

Interval iv_sin(const Interval& a) {
    if (!a.valid) return Interval::empty();
    if (a.hi - a.lo >= kTwoPi) {
        return {-1.0, 1.0, true, a.touches_pole};
    }
    double s_lo = std::sin(a.lo);
    double s_hi = std::sin(a.hi);
    double lo = std::min(s_lo, s_hi);
    double hi = std::max(s_lo, s_hi);

    // Check if pi/2 + 2*k*pi (peak = +1) lies in [a.lo, a.hi]
    double k_max = std::ceil((a.lo - 0.5 * kPi) / kTwoPi);
    if (0.5 * kPi + k_max * kTwoPi <= a.hi) hi = 1.0;

    // Check if -pi/2 + 2*k*pi (trough = -1) lies in [a.lo, a.hi]
    double k_min = std::ceil((a.lo + 0.5 * kPi) / kTwoPi);
    if (-0.5 * kPi + k_min * kTwoPi <= a.hi) lo = -1.0;

    return {lo, hi, true, a.touches_pole};
}

Interval iv_cos(const Interval& a) {
    if (!a.valid) return Interval::empty();
    return iv_sin({a.lo + 0.5 * kPi, a.hi + 0.5 * kPi, true, a.touches_pole});
}

Interval iv_tan(const Interval& a) {
    if (!a.valid) return Interval::empty();
    // Check if a pole pi/2 + k*pi lies inside [a.lo, a.hi]
    double k = std::ceil((a.lo - 0.5 * kPi) / kPi);
    if (0.5 * kPi + k * kPi <= a.hi) {
        return {-std::numeric_limits<double>::infinity(),
                std::numeric_limits<double>::infinity(),
                true,
                true};
    }
    return Interval::range(std::tan(a.lo), std::tan(a.hi), a.touches_pole);
}

// Squares and cubes dominate real formulas and are far cheaper than std::pow.
inline double fast_pow(double a, double b) {
    if (b == 2.0) return a * a;
    if (b == 3.0) return a * a * a;
    return std::pow(a, b);
}

Interval iv_pow(const Interval& base, const Interval& exp_iv) {
    if (!base.valid || !exp_iv.valid) return Interval::empty();
    bool pole = base.touches_pole || exp_iv.touches_pole;

    // Fast path for constant integer exponents (e.g. x^2, x^3, x^-1)
    // The magnitude limit keeps the int conversion defined (x^1e309 is infinite).
    if (exp_iv.lo == exp_iv.hi && std::floor(exp_iv.lo) == exp_iv.lo &&
        std::fabs(exp_iv.lo) <= 1e6) {
        int n = static_cast<int>(exp_iv.lo);
        if (n == 0) return {1.0, 1.0, true, pole};
        if (n == 1) return base;
        if (n == 2) {
            double p1 = base.lo * base.lo;
            double p2 = base.hi * base.hi;
            if (base.lo <= 0.0 && base.hi >= 0.0) {
                return {0.0, std::max(p1, p2), true, pole};
            }
            return Interval::range(p1, p2, pole);
        }
        if (n > 0) {
            double p1 = fast_pow(base.lo, n);
            double p2 = fast_pow(base.hi, n);
            if (n % 2 == 0 && base.lo <= 0.0 && base.hi >= 0.0) {
                return {0.0, std::max(p1, p2), true, pole};
            }
            return Interval::range(p1, p2, pole);
        }
        if (n < 0) {
            Interval pos_pow = iv_pow(base, Interval::point(-n));
            return iv_div(Interval::point(1.0), pos_pow);
        }
    }

    if (base.hi < 0.0) return Interval::empty();
    double clamped_lo = std::max(0.0, base.lo);
    double v1 = std::pow(clamped_lo, exp_iv.lo);
    double v2 = std::pow(clamped_lo, exp_iv.hi);
    double v3 = std::pow(base.hi, exp_iv.lo);
    double v4 = std::pow(base.hi, exp_iv.hi);
    return {std::min({v1, v2, v3, v4}), std::max({v1, v2, v3, v4}), true, pole};
}

} // namespace

double eval_scalar(const std::vector<Instruction>& bc, double x, double y, const double* params) {
    double stack[kMaxStackDepth];
    int sp = 0;

    for (const auto& inst : bc) {
        switch (inst.op) {
            case OpCode::OP_PUSH_CONST: stack[sp++] = inst.imm; break;
            case OpCode::OP_PUSH_X:     stack[sp++] = x; break;
            case OpCode::OP_PUSH_Y:     stack[sp++] = y; break;
            case OpCode::OP_PUSH_T:     stack[sp++] = x; break;
            case OpCode::OP_PUSH_PARAM: stack[sp++] = params ? params[inst.param_idx] : 1.0; break;
            case OpCode::OP_NEG:        stack[sp - 1] = -stack[sp - 1]; break;
            case OpCode::OP_ADD:        --sp; stack[sp - 1] += stack[sp]; break;
            case OpCode::OP_SUB:        --sp; stack[sp - 1] -= stack[sp]; break;
            case OpCode::OP_MUL:        --sp; stack[sp - 1] *= stack[sp]; break;
            case OpCode::OP_DIV:        --sp; stack[sp - 1] /= stack[sp]; break;
            case OpCode::OP_POW:        --sp; stack[sp - 1] = fast_pow(stack[sp - 1], stack[sp]); break;
            case OpCode::OP_SIN:        stack[sp - 1] = std::sin(stack[sp - 1]); break;
            case OpCode::OP_COS:        stack[sp - 1] = std::cos(stack[sp - 1]); break;
            case OpCode::OP_TAN:        stack[sp - 1] = std::tan(stack[sp - 1]); break;
            case OpCode::OP_ASIN:       stack[sp - 1] = std::asin(stack[sp - 1]); break;
            case OpCode::OP_ACOS:       stack[sp - 1] = std::acos(stack[sp - 1]); break;
            case OpCode::OP_ATAN:       stack[sp - 1] = std::atan(stack[sp - 1]); break;
            case OpCode::OP_SINH:       stack[sp - 1] = std::sinh(stack[sp - 1]); break;
            case OpCode::OP_COSH:       stack[sp - 1] = std::cosh(stack[sp - 1]); break;
            case OpCode::OP_TANH:       stack[sp - 1] = std::tanh(stack[sp - 1]); break;
            case OpCode::OP_EXP:        stack[sp - 1] = std::exp(stack[sp - 1]); break;
            case OpCode::OP_LN:         stack[sp - 1] = std::log(stack[sp - 1]); break;
            case OpCode::OP_LOG10:      stack[sp - 1] = std::log10(stack[sp - 1]); break;
            case OpCode::OP_SQRT:       stack[sp - 1] = std::sqrt(stack[sp - 1]); break;
            case OpCode::OP_CBRT:       stack[sp - 1] = std::cbrt(stack[sp - 1]); break;
            case OpCode::OP_ABS:        stack[sp - 1] = std::fabs(stack[sp - 1]); break;
            case OpCode::OP_FLOOR:      stack[sp - 1] = std::floor(stack[sp - 1]); break;
            case OpCode::OP_CEIL:       stack[sp - 1] = std::ceil(stack[sp - 1]); break;
            case OpCode::OP_SIGN: {
                double v = stack[sp - 1];
                stack[sp - 1] = (v > 0.0) ? 1.0 : ((v < 0.0) ? -1.0 : 0.0);
                break;
            }
        }
    }
    return sp > 0 ? stack[0] : std::numeric_limits<double>::quiet_NaN();
}

void eval_batch_x(
    const std::vector<Instruction>& bc,
    const float* x_in,
    float* y_out,
    size_t count,
    const double* params
) {
    size_t i = 0;
#ifdef __wasm_simd128__
    for (; i + 4 <= count; i += 4) {
        v128_t stack[kMaxStackDepth];
        int sp = 0;
        v128_t vx = wasm_v128_load(x_in + i);

        for (const auto& inst : bc) {
            switch (inst.op) {
                case OpCode::OP_PUSH_CONST:
                    stack[sp++] = wasm_f32x4_splat(static_cast<float>(inst.imm));
                    break;
                case OpCode::OP_PUSH_X:
                case OpCode::OP_PUSH_T:
                    stack[sp++] = vx;
                    break;
                case OpCode::OP_PUSH_Y:
                    stack[sp++] = wasm_f32x4_splat(0.0f);
                    break;
                case OpCode::OP_PUSH_PARAM:
                    stack[sp++] = wasm_f32x4_splat(static_cast<float>(params ? params[inst.param_idx] : 1.0));
                    break;
                case OpCode::OP_NEG:
                    stack[sp - 1] = wasm_f32x4_neg(stack[sp - 1]);
                    break;
                case OpCode::OP_ADD:
                    --sp;
                    stack[sp - 1] = wasm_f32x4_add(stack[sp - 1], stack[sp]);
                    break;
                case OpCode::OP_SUB:
                    --sp;
                    stack[sp - 1] = wasm_f32x4_sub(stack[sp - 1], stack[sp]);
                    break;
                case OpCode::OP_MUL:
                    --sp;
                    stack[sp - 1] = wasm_f32x4_mul(stack[sp - 1], stack[sp]);
                    break;
                case OpCode::OP_DIV:
                    --sp;
                    stack[sp - 1] = wasm_f32x4_div(stack[sp - 1], stack[sp]);
                    break;
                case OpCode::OP_SQRT:
                    stack[sp - 1] = wasm_f32x4_sqrt(stack[sp - 1]);
                    break;
                case OpCode::OP_ABS:
                    stack[sp - 1] = wasm_f32x4_abs(stack[sp - 1]);
                    break;
                case OpCode::OP_FLOOR:
                    stack[sp - 1] = wasm_f32x4_floor(stack[sp - 1]);
                    break;
                case OpCode::OP_CEIL:
                    stack[sp - 1] = wasm_f32x4_ceil(stack[sp - 1]);
                    break;
                default: {
                    alignas(16) float lanes_a[4];
                    wasm_v128_store(lanes_a, stack[sp - 1]);
                    if (inst.op == OpCode::OP_POW) {
                        --sp;
                        alignas(16) float lanes_base[4];
                        wasm_v128_store(lanes_base, stack[sp - 1]);
                        for (int k = 0; k < 4; ++k) {
                            lanes_base[k] = std::pow(lanes_base[k], lanes_a[k]);
                        }
                        stack[sp - 1] = wasm_v128_load(lanes_base);
                    } else {
                        for (int k = 0; k < 4; ++k) {
                            float v = lanes_a[k];
                            switch (inst.op) {
                                case OpCode::OP_SIN:   v = std::sin(v); break;
                                case OpCode::OP_COS:   v = std::cos(v); break;
                                case OpCode::OP_TAN:   v = std::tan(v); break;
                                case OpCode::OP_ASIN:  v = std::asin(v); break;
                                case OpCode::OP_ACOS:  v = std::acos(v); break;
                                case OpCode::OP_ATAN:  v = std::atan(v); break;
                                case OpCode::OP_SINH:  v = std::sinh(v); break;
                                case OpCode::OP_COSH:  v = std::cosh(v); break;
                                case OpCode::OP_TANH:  v = std::tanh(v); break;
                                case OpCode::OP_EXP:   v = std::exp(v); break;
                                case OpCode::OP_LN:    v = std::log(v); break;
                                case OpCode::OP_LOG10: v = std::log10(v); break;
                                case OpCode::OP_CBRT:  v = std::cbrt(v); break;
                                case OpCode::OP_SIGN:  v = (v > 0.0f) ? 1.0f : ((v < 0.0f) ? -1.0f : 0.0f); break;
                                default: break;
                            }
                            lanes_a[k] = v;
                        }
                        stack[sp - 1] = wasm_v128_load(lanes_a);
                    }
                    break;
                }
            }
        }
        wasm_v128_store(y_out + i, stack[0]);
    }
#endif
    for (; i < count; ++i) {
        y_out[i] = static_cast<float>(eval_scalar(bc, x_in[i], 0.0, params));
    }
}

Dual eval_dual_x(const std::vector<Instruction>& bc, double x, double y, const double* params) {
    Dual stack[kMaxStackDepth];
    int sp = 0;

    for (const auto& inst : bc) {
        switch (inst.op) {
            case OpCode::OP_PUSH_CONST: stack[sp++] = {inst.imm, 0.0}; break;
            case OpCode::OP_PUSH_X:
            case OpCode::OP_PUSH_T:     stack[sp++] = {x, 1.0}; break;
            case OpCode::OP_PUSH_Y:     stack[sp++] = {y, 0.0}; break;
            case OpCode::OP_PUSH_PARAM: stack[sp++] = {params ? params[inst.param_idx] : 1.0, 0.0}; break;
            case OpCode::OP_NEG:        stack[sp - 1] = {-stack[sp - 1].val, -stack[sp - 1].d}; break;
            case OpCode::OP_ADD:
                --sp;
                stack[sp - 1] = {stack[sp - 1].val + stack[sp].val, stack[sp - 1].d + stack[sp].d};
                break;
            case OpCode::OP_SUB:
                --sp;
                stack[sp - 1] = {stack[sp - 1].val - stack[sp].val, stack[sp - 1].d - stack[sp].d};
                break;
            case OpCode::OP_MUL: {
                --sp;
                Dual a = stack[sp - 1], b = stack[sp];
                stack[sp - 1] = {a.val * b.val, a.d * b.val + a.val * b.d};
                break;
            }
            case OpCode::OP_DIV: {
                --sp;
                Dual a = stack[sp - 1], b = stack[sp];
                stack[sp - 1] = {a.val / b.val, (a.d * b.val - a.val * b.d) / (b.val * b.val)};
                break;
            }
            case OpCode::OP_POW: {
                --sp;
                Dual a = stack[sp - 1], b = stack[sp];
                double p = std::pow(a.val, b.val);
                double dp = (b.d == 0.0)
                    ? (b.val * std::pow(a.val, b.val - 1.0) * a.d)
                    : (p * (b.d * std::log(a.val) + b.val * a.d / a.val));
                stack[sp - 1] = {p, dp};
                break;
            }
            case OpCode::OP_SIN: {
                Dual a = stack[sp - 1];
                stack[sp - 1] = {std::sin(a.val), std::cos(a.val) * a.d};
                break;
            }
            case OpCode::OP_COS: {
                Dual a = stack[sp - 1];
                stack[sp - 1] = {std::cos(a.val), -std::sin(a.val) * a.d};
                break;
            }
            case OpCode::OP_TAN: {
                Dual a = stack[sp - 1];
                double c = std::cos(a.val);
                stack[sp - 1] = {std::tan(a.val), a.d / (c * c)};
                break;
            }
            case OpCode::OP_EXP: {
                Dual a = stack[sp - 1];
                double ev = std::exp(a.val);
                stack[sp - 1] = {ev, ev * a.d};
                break;
            }
            case OpCode::OP_LN: {
                Dual a = stack[sp - 1];
                stack[sp - 1] = {std::log(a.val), a.d / a.val};
                break;
            }
            case OpCode::OP_LOG10: {
                Dual a = stack[sp - 1];
                stack[sp - 1] = {std::log10(a.val), a.d / (a.val * std::log(10.0))};
                break;
            }
            case OpCode::OP_SQRT: {
                Dual a = stack[sp - 1];
                double s = std::sqrt(a.val);
                stack[sp - 1] = {s, a.d / (2.0 * s)};
                break;
            }
            case OpCode::OP_CBRT: {
                Dual a = stack[sp - 1];
                double c = std::cbrt(a.val);
                stack[sp - 1] = {c, a.d / (3.0 * c * c)};
                break;
            }
            case OpCode::OP_ABS: {
                Dual a = stack[sp - 1];
                double sgn = (a.val >= 0.0) ? 1.0 : -1.0;
                stack[sp - 1] = {std::fabs(a.val), sgn * a.d};
                break;
            }
            default: {
                double v = eval_scalar(bc, x, y, params);
                double h = 1e-7;
                double vp = eval_scalar(bc, x + h, y, params);
                return {v, (vp - v) / h};
            }
        }
    }
    return sp > 0 ? stack[0] : Dual{0.0, 0.0};
}

Grad2D eval_grad_xy(const std::vector<Instruction>& bc, double x, double y, const double* params) {
    Grad2D stack[kMaxStackDepth];
    int sp = 0;

    for (const auto& inst : bc) {
        switch (inst.op) {
            case OpCode::OP_PUSH_CONST: stack[sp++] = {inst.imm, 0.0, 0.0}; break;
            case OpCode::OP_PUSH_X:
            case OpCode::OP_PUSH_T:     stack[sp++] = {x, 1.0, 0.0}; break;
            case OpCode::OP_PUSH_Y:     stack[sp++] = {y, 0.0, 1.0}; break;
            case OpCode::OP_PUSH_PARAM: stack[sp++] = {params ? params[inst.param_idx] : 1.0, 0.0, 0.0}; break;
            case OpCode::OP_NEG: {
                auto& a = stack[sp - 1];
                a = {-a.val, -a.dx, -a.dy};
                break;
            }
            case OpCode::OP_ADD: {
                --sp;
                auto a = stack[sp - 1], b = stack[sp];
                stack[sp - 1] = {a.val + b.val, a.dx + b.dx, a.dy + b.dy};
                break;
            }
            case OpCode::OP_SUB: {
                --sp;
                auto a = stack[sp - 1], b = stack[sp];
                stack[sp - 1] = {a.val - b.val, a.dx - b.dx, a.dy - b.dy};
                break;
            }
            case OpCode::OP_MUL: {
                --sp;
                auto a = stack[sp - 1], b = stack[sp];
                stack[sp - 1] = {
                    a.val * b.val,
                    a.dx * b.val + a.val * b.dx,
                    a.dy * b.val + a.val * b.dy
                };
                break;
            }
            case OpCode::OP_DIV: {
                --sp;
                auto a = stack[sp - 1], b = stack[sp];
                double inv_b2 = 1.0 / (b.val * b.val);
                stack[sp - 1] = {
                    a.val / b.val,
                    (a.dx * b.val - a.val * b.dx) * inv_b2,
                    (a.dy * b.val - a.val * b.dy) * inv_b2
                };
                break;
            }
            case OpCode::OP_POW: {
                --sp;
                auto a = stack[sp - 1], b = stack[sp];
                double p = std::pow(a.val, b.val);
                if (b.dx == 0.0 && b.dy == 0.0) {
                    double factor = b.val * std::pow(a.val, b.val - 1.0);
                    stack[sp - 1] = {p, factor * a.dx, factor * a.dy};
                } else {
                    double ln_a = std::log(a.val);
                    double b_over_a = b.val / a.val;
                    stack[sp - 1] = {
                        p,
                        p * (b.dx * ln_a + b_over_a * a.dx),
                        p * (b.dy * ln_a + b_over_a * a.dy)
                    };
                }
                break;
            }
            case OpCode::OP_SIN: {
                auto a = stack[sp - 1];
                double c = std::cos(a.val);
                stack[sp - 1] = {std::sin(a.val), c * a.dx, c * a.dy};
                break;
            }
            case OpCode::OP_COS: {
                auto a = stack[sp - 1];
                double s = -std::sin(a.val);
                stack[sp - 1] = {std::cos(a.val), s * a.dx, s * a.dy};
                break;
            }
            case OpCode::OP_EXP: {
                auto a = stack[sp - 1];
                double ev = std::exp(a.val);
                stack[sp - 1] = {ev, ev * a.dx, ev * a.dy};
                break;
            }
            case OpCode::OP_LN: {
                auto a = stack[sp - 1];
                stack[sp - 1] = {std::log(a.val), a.dx / a.val, a.dy / a.val};
                break;
            }
            case OpCode::OP_SQRT: {
                auto a = stack[sp - 1];
                double s = std::sqrt(a.val);
                stack[sp - 1] = {s, a.dx / (2.0 * s), a.dy / (2.0 * s)};
                break;
            }
            case OpCode::OP_ABS: {
                auto a = stack[sp - 1];
                double sgn = (a.val >= 0.0) ? 1.0 : -1.0;
                stack[sp - 1] = {std::fabs(a.val), sgn * a.dx, sgn * a.dy};
                break;
            }
            default: {
                double v = eval_scalar(bc, x, y, params);
                double h = 1e-6;
                double vx = (eval_scalar(bc, x + h, y, params) - v) / h;
                double vy = (eval_scalar(bc, x, y + h, params) - v) / h;
                return {v, vx, vy};
            }
        }
    }
    return sp > 0 ? stack[0] : Grad2D{0.0, 0.0, 0.0};
}

Interval eval_interval(
    const std::vector<Instruction>& bc,
    Interval x_iv,
    Interval y_iv,
    const double* params
) {
    Interval stack[kMaxStackDepth];
    int sp = 0;

    for (const auto& inst : bc) {
        switch (inst.op) {
            case OpCode::OP_PUSH_CONST:
                stack[sp++] = Interval::point(inst.imm);
                break;
            case OpCode::OP_PUSH_X:
            case OpCode::OP_PUSH_T:
                stack[sp++] = x_iv;
                break;
            case OpCode::OP_PUSH_Y:
                stack[sp++] = y_iv;
                break;
            case OpCode::OP_PUSH_PARAM:
                stack[sp++] = Interval::point(params ? params[inst.param_idx] : 1.0);
                break;
            case OpCode::OP_NEG: {
                auto a = stack[sp - 1];
                stack[sp - 1] = {-a.hi, -a.lo, a.valid, a.touches_pole};
                break;
            }
            case OpCode::OP_ADD:
                --sp;
                stack[sp - 1] = iv_add(stack[sp - 1], stack[sp]);
                break;
            case OpCode::OP_SUB:
                --sp;
                stack[sp - 1] = iv_sub(stack[sp - 1], stack[sp]);
                break;
            case OpCode::OP_MUL:
                --sp;
                stack[sp - 1] = iv_mul(stack[sp - 1], stack[sp]);
                break;
            case OpCode::OP_DIV:
                --sp;
                stack[sp - 1] = iv_div(stack[sp - 1], stack[sp]);
                break;
            case OpCode::OP_POW:
                --sp;
                stack[sp - 1] = iv_pow(stack[sp - 1], stack[sp]);
                break;
            case OpCode::OP_SIN:
                stack[sp - 1] = iv_sin(stack[sp - 1]);
                break;
            case OpCode::OP_COS:
                stack[sp - 1] = iv_cos(stack[sp - 1]);
                break;
            case OpCode::OP_TAN:
                stack[sp - 1] = iv_tan(stack[sp - 1]);
                break;
            case OpCode::OP_EXP: {
                auto a = stack[sp - 1];
                stack[sp - 1] = a.valid ? Interval{std::exp(a.lo), std::exp(a.hi), true, a.touches_pole}
                                        : Interval::empty();
                break;
            }
            case OpCode::OP_LN: {
                auto a = stack[sp - 1];
                if (!a.valid || a.hi <= 0.0) {
                    stack[sp - 1] = Interval::empty();
                } else {
                    bool pole = a.touches_pole || (a.lo <= 0.0);
                    double lo = (a.lo <= 0.0) ? -std::numeric_limits<double>::infinity() : std::log(a.lo);
                    stack[sp - 1] = {lo, std::log(a.hi), true, pole};
                }
                break;
            }
            case OpCode::OP_LOG10: {
                auto a = stack[sp - 1];
                if (!a.valid || a.hi <= 0.0) {
                    stack[sp - 1] = Interval::empty();
                } else {
                    double lo = (a.lo <= 0.0) ? -std::numeric_limits<double>::infinity() : std::log10(a.lo);
                    stack[sp - 1] = {lo, std::log10(a.hi), true, a.touches_pole || a.lo <= 0.0};
                }
                break;
            }
            case OpCode::OP_ATAN:
            case OpCode::OP_SINH:
            case OpCode::OP_TANH:
            case OpCode::OP_CBRT: {
                auto a = stack[sp - 1];
                if (a.valid) {
                    auto f = [&](double v) {
                        return inst.op == OpCode::OP_ATAN ? std::atan(v)
                             : inst.op == OpCode::OP_SINH ? std::sinh(v)
                             : inst.op == OpCode::OP_TANH ? std::tanh(v)
                                                          : std::cbrt(v);
                    };
                    stack[sp - 1] = {f(a.lo), f(a.hi), true, a.touches_pole};
                }
                break;
            }
            case OpCode::OP_SQRT: {
                auto a = stack[sp - 1];
                if (!a.valid || a.hi < 0.0) {
                    stack[sp - 1] = Interval::empty();
                } else {
                    stack[sp - 1] = {std::sqrt(std::max(0.0, a.lo)), std::sqrt(a.hi), true, a.touches_pole};
                }
                break;
            }
            case OpCode::OP_ABS: {
                auto a = stack[sp - 1];
                if (!a.valid) {
                    stack[sp - 1] = Interval::empty();
                } else if (a.lo <= 0.0 && a.hi >= 0.0) {
                    stack[sp - 1] = {0.0, std::max(-a.lo, a.hi), true, a.touches_pole};
                } else {
                    stack[sp - 1] = Interval::range(std::fabs(a.lo), std::fabs(a.hi), a.touches_pole);
                }
                break;
            }
            default: {
                auto a = stack[sp - 1];
                if (!a.valid) {
                    stack[sp - 1] = Interval::empty();
                } else {
                    stack[sp - 1] = {-std::numeric_limits<double>::infinity(),
                                     std::numeric_limits<double>::infinity(),
                                     true,
                                     a.touches_pole};
                }
                break;
            }
        }
    }
    return sp > 0 ? stack[0] : Interval::empty();
}

namespace {

void adaptive_subdivide_1d(
    const std::vector<Instruction>& bc,
    const Viewport& vp,
    const double* params,
    double x0, double y0,
    double x1, double y1,
    int depth,
    std::vector<float>& out_segments
) {
    bool fin0 = std::isfinite(y0);
    bool fin1 = std::isfinite(y1);

    if (!fin0 && !fin1) return;

    float px0 = vp.to_px_x(x0);
    float py0 = vp.to_px_y(y0);
    float px1 = vp.to_px_x(x1);
    float py1 = vp.to_px_y(y1);

    double xm = 0.5 * (x0 + x1);
    double ym = eval_scalar(bc, xm, 0.0, params);
    bool finm = std::isfinite(ym);

    float d_py = std::fabs(py1 - py0);
    float mid_err = finm ? std::fabs(vp.to_px_y(ym) - 0.5f * (py0 + py1)) : 9999.0f;

    if (depth > 0 && (!fin0 || !fin1 || !finm || mid_err > 0.75f || d_py > vp.height_px * 0.25f)) {
        Interval iv = eval_interval(bc, Interval::range(x0, x1), Interval::point(0.0), params);
        if (iv.valid && !iv.touches_pole && (iv.hi < vp.y_min || iv.lo > vp.y_max)) {
            return;
        }
        adaptive_subdivide_1d(bc, vp, params, x0, y0, xm, ym, depth - 1, out_segments);
        adaptive_subdivide_1d(bc, vp, params, xm, ym, x1, y1, depth - 1, out_segments);
        return;
    }

    if (!fin0 || !fin1) return;

    if (d_py > vp.height_px * 0.4f) {
        Interval iv = eval_interval(bc, Interval::range(x0, x1), Interval::point(0.0), params);
        if (iv.touches_pole || (y0 * y1 < 0.0 && d_py > vp.height_px * 0.85f)) {
            return;
        }
    }

    if ((py0 < -vp.height_px && py1 < -vp.height_px) ||
        (py0 > 2.0f * vp.height_px && py1 > 2.0f * vp.height_px)) {
        return;
    }

    out_segments.push_back(px0);
    out_segments.push_back(py0);
    out_segments.push_back(px1);
    out_segments.push_back(py1);
}

template <typename Func>
bool brent_solve(
    Func&& func,
    double a, double b,
    double fa, double fb,
    double tol,
    double& out_root
) {
    if (fa * fb > 0.0) return false;
    if (std::fabs(fa) < std::fabs(fb)) {
        std::swap(a, b);
        std::swap(fa, fb);
    }
    double c = a;
    double fc = fa;
    bool mflag = true;
    double d = 0.0;

    for (int iter = 0; iter < 48; ++iter) {
        if (std::fabs(fb) < 1e-13 || std::fabs(b - a) < tol) {
            out_root = b;
            return true;
        }
        double s = 0.0;
        if (fa != fc && fb != fc) {
            s = (a * fb * fc) / ((fa - fb) * (fa - fc)) +
                (b * fa * fc) / ((fb - fa) * (fb - fc)) +
                (c * fa * fb) / ((fc - fa) * (fc - fb));
        } else {
            s = b - fb * (b - a) / (fb - fa);
        }

        double cond1_lo = (3.0 * a + b) * 0.25;
        double cond1_hi = b;
        if (cond1_lo > cond1_hi) std::swap(cond1_lo, cond1_hi);

        if (!(s >= cond1_lo && s <= cond1_hi) ||
            (mflag && std::fabs(s - b) >= 0.5 * std::fabs(b - c)) ||
            (!mflag && std::fabs(s - b) >= 0.5 * std::fabs(c - d))) {
            s = 0.5 * (a + b);
            mflag = true;
        } else {
            mflag = false;
        }

        double fs = func(s);
        if (!std::isfinite(fs)) return false;
        d = c;
        c = b;
        fc = fb;

        if (fa * fs < 0.0) {
            b = s;
            fb = fs;
        } else {
            a = s;
            fa = fs;
        }
        if (std::fabs(fa) < std::fabs(fb)) {
            std::swap(a, b);
            std::swap(fa, fb);
        }
    }
    out_root = b;
    return true;
}

void push_unique_feature(
    std::vector<double>& out_features,
    double px, double py,
    double math_x, double math_y,
    FeatureType type,
    double dedup_tol
) {
    double type_f = static_cast<double>(type);
    for (size_t i = 0; i + 4 < out_features.size(); i += 5) {
        if (out_features[i + 4] == type_f &&
            std::fabs(out_features[i + 2] - math_x) < dedup_tol) {
            return;
        }
    }
    out_features.push_back(px);
    out_features.push_back(py);
    out_features.push_back(math_x);
    out_features.push_back(math_y);
    out_features.push_back(type_f);
}

} // namespace

void sample_explicit_curve(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<float>& out_segments
) {
    const int coarse_steps = std::max(128, static_cast<int>(vp.width_px / 5.0f));
    const double dx = (vp.x_max - vp.x_min) / coarse_steps;

    double x0 = vp.x_min;
    double y0 = eval_scalar(eq.bytecode, x0, 0.0, params);
    for (int i = 1; i <= coarse_steps; ++i) {
        const double x1 = vp.x_min + i * dx;
        const double y1 = eval_scalar(eq.bytecode, x1, 0.0, params);
        adaptive_subdivide_1d(eq.bytecode, vp, params, x0, y0, x1, y1, 5, out_segments);
        x0 = x1;
        y0 = y1;
    }
}

namespace {

struct PolarPoint {
    double theta;
    double x; // device pixels, kept in double so deep zooms do not jitter
    double y;
    bool finite;
};

PolarPoint polar_point(const CompiledEquation& eq, const Viewport& vp, const double* params, double theta) {
    const double r = eval_scalar(eq.bytecode, theta, 0.0, params);
    const double x = (r * std::cos(theta) - vp.x_min) / (vp.x_max - vp.x_min) * vp.width_px;
    const double y = vp.height_px - (r * std::sin(theta) - vp.y_min) / (vp.y_max - vp.y_min) * vp.height_px;
    return {theta, x, y, std::isfinite(x) && std::isfinite(y)};
}

// Splits an arc until it is flat to half a pixel, so petals stay round at any zoom.
void polar_subdivide(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    const PolarPoint& a,
    const PolarPoint& b,
    int depth,
    std::vector<float>& out_segments
) {
    if (!a.finite && !b.finite) return;
    const PolarPoint m = polar_point(eq, vp, params, 0.5 * (a.theta + b.theta));
    if (a.finite && b.finite && m.finite) {
        const double pad = std::hypot(b.x - a.x, b.y - a.y) + std::hypot(m.x - a.x, m.y - a.y);
        const bool off_screen =
            std::max({a.x, m.x, b.x}) + pad < 0.0 || std::min({a.x, m.x, b.x}) - pad > vp.width_px ||
            std::max({a.y, m.y, b.y}) + pad < 0.0 || std::min({a.y, m.y, b.y}) - pad > vp.height_px;
        if (off_screen) return;
        const double err = std::hypot(m.x - 0.5 * (a.x + b.x), m.y - 0.5 * (a.y + b.y));
        if (err <= 0.35 || depth <= 0) {
            if (std::hypot(b.x - a.x, b.y - a.y) > 4.0 * (vp.width_px + vp.height_px)) return; // asymptote
            for (const PolarPoint* p : {&a, &m, &b}) {
                if (p == &m) {
                    out_segments.push_back(static_cast<float>(m.x));
                    out_segments.push_back(static_cast<float>(m.y));
                }
                out_segments.push_back(static_cast<float>(p->x));
                out_segments.push_back(static_cast<float>(p->y));
            }
            return;
        }
    } else if (depth <= 0) {
        return;
    }
    polar_subdivide(eq, vp, params, a, m, depth - 1, out_segments);
    polar_subdivide(eq, vp, params, m, b, depth - 1, out_segments);
}

// One full period when r repeats every 2*pi or 4*pi; otherwise (spirals) six turns.
double polar_range(const CompiledEquation& eq, const double* params) {
    for (int turns : {1, 2}) {
        bool repeats = true;
        for (int i = 0; i < 7 && repeats; ++i) {
            const double t = 0.37 + i * 0.83;
            const double r0 = eval_scalar(eq.bytecode, t, 0.0, params);
            const double r1 = eval_scalar(eq.bytecode, t + turns * kTwoPi, 0.0, params);
            if (std::isfinite(r0) != std::isfinite(r1) ||
                (std::isfinite(r0) && std::fabs(r0 - r1) > 1e-7 * (1.0 + std::fabs(r0)))) {
                repeats = false;
            }
        }
        if (repeats) return turns * kTwoPi;
    }
    return 6.0 * kTwoPi;
}

} // namespace

void sample_polar_curve(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<float>& out_segments
) {
    const double theta_max = polar_range(eq, params);
    const int steps = static_cast<int>(theta_max / kTwoPi * 180.0);

    PolarPoint prev = polar_point(eq, vp, params, 0.0);
    for (int i = 1; i <= steps; ++i) {
        const PolarPoint next = polar_point(eq, vp, params, theta_max * i / steps);
        polar_subdivide(eq, vp, params, prev, next, 12, out_segments);
        prev = next;
    }
}

void find_curve_features(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<double>& out_features
) {
    if (eq.type != EquationType::EQ_EXPLICIT_Y) return;
    const double dedup_tol = (vp.x_max - vp.x_min) * 1e-4;

    if (vp.x_min <= 0.0 && vp.x_max >= 0.0) {
        double y0 = eval_scalar(eq.bytecode, 0.0, 0.0, params);
        if (std::isfinite(y0) && y0 >= vp.y_min && y0 <= vp.y_max) {
            push_unique_feature(
                out_features,
                vp.to_px_x(0.0),
                vp.to_px_y(y0),
                0.0,
                static_cast<float>(y0),
                FeatureType::Y_INTERCEPT,
                dedup_tol
            );
        }
    }

    const int samples = 320;
    const double dx = (vp.x_max - vp.x_min) / samples;
    const double tol = dx * 1e-7;

    double prev_x = vp.x_min;
    Dual prev_d = eval_dual_x(eq.bytecode, prev_x, 0.0, params);

    for (int i = 1; i <= samples; ++i) {
        double curr_x = vp.x_min + i * dx;
        Dual curr_d = eval_dual_x(eq.bytecode, curr_x, 0.0, params);

        if (std::isfinite(prev_d.val) && std::isfinite(curr_d.val)) {
            if (prev_d.val * curr_d.val <= 0.0) {
                Interval iv = eval_interval(eq.bytecode, Interval::range(prev_x, curr_x), Interval::point(0.0), params);
                if (!iv.touches_pole) {
                    double root_x = 0.0;
                    auto f = [&](double x) { return eval_scalar(eq.bytecode, x, 0.0, params); };
                    if (brent_solve(f, prev_x, curr_x, prev_d.val, curr_d.val, tol, root_x)) {
                        double root_y = f(root_x);
                        if (std::fabs(root_y) < 1e-4) {
                            push_unique_feature(
                                out_features,
                                vp.to_px_x(root_x),
                                vp.to_px_y(0.0),
                                root_x,
                                0.0,
                                FeatureType::ROOT,
                                dedup_tol
                            );
                        }
                    }
                }
            }

            if (std::isfinite(prev_d.d) && std::isfinite(curr_d.d) &&
                prev_d.d * curr_d.d <= 0.0 &&
                (std::fabs(prev_d.d) > 1e-9 || std::fabs(curr_d.d) > 1e-9)) {
                Interval iv = eval_interval(eq.bytecode, Interval::range(prev_x, curr_x), Interval::point(0.0), params);
                if (!iv.touches_pole) {
                    double ext_x = 0.0;
                    auto df = [&](double x) { return eval_dual_x(eq.bytecode, x, 0.0, params).d; };
                    if (brent_solve(df, prev_x, curr_x, prev_d.d, curr_d.d, tol, ext_x)) {
                        Dual ext_eval = eval_dual_x(eq.bytecode, ext_x, 0.0, params);
                        // At a kink (|x|) the slope jumps past zero, so compare neighbours instead
                        const double nudge = dx * 1e-3;
                        const double left = eval_scalar(eq.bytecode, ext_x - nudge, 0.0, params) - ext_eval.val;
                        const double right = eval_scalar(eq.bytecode, ext_x + nudge, 0.0, params) - ext_eval.val;
                        const double max_step = 2.0 * nudge * (std::fabs(prev_d.d) + std::fabs(curr_d.d));
                        const bool kink = left * right > 0.0 && std::fabs(left) < max_step &&
                                          std::fabs(right) < max_step;
                        if ((std::fabs(ext_eval.d) < 1e-3 || kink) &&
                            ext_eval.val >= vp.y_min && ext_eval.val <= vp.y_max) {
                            push_unique_feature(
                                out_features,
                                vp.to_px_x(ext_x),
                                vp.to_px_y(ext_eval.val),
                                ext_x,
                                ext_eval.val,
                                FeatureType::EXTREMUM,
                                dedup_tol
                            );
                        }
                    }
                }
            }
        }

        prev_x = curr_x;
        prev_d = curr_d;
    }
}

void find_curve_intersections(
    const CompiledEquation& eq_a,
    const CompiledEquation& eq_b,
    const Viewport& vp,
    const double* params,
    std::vector<double>& out_features
) {
    if (eq_a.type != EquationType::EQ_EXPLICIT_Y || eq_b.type != EquationType::EQ_EXPLICIT_Y) {
        return;
    }

    const int samples = 320;
    const double dx = (vp.x_max - vp.x_min) / samples;
    const double tol = dx * 1e-7;
    const double dedup_tol = (vp.x_max - vp.x_min) * 1e-4;

    auto diff_fn = [&](double x) {
        return eval_scalar(eq_a.bytecode, x, 0.0, params) -
               eval_scalar(eq_b.bytecode, x, 0.0, params);
    };

    double prev_x = vp.x_min;
    double prev_diff = diff_fn(prev_x);

    for (int i = 1; i <= samples; ++i) {
        double curr_x = vp.x_min + i * dx;
        double curr_diff = diff_fn(curr_x);

        if (std::isfinite(prev_diff) && std::isfinite(curr_diff) && prev_diff * curr_diff <= 0.0) {
            Interval iv_a = eval_interval(eq_a.bytecode, Interval::range(prev_x, curr_x), Interval::point(0.0), params);
            Interval iv_b = eval_interval(eq_b.bytecode, Interval::range(prev_x, curr_x), Interval::point(0.0), params);
            if (!iv_a.touches_pole && !iv_b.touches_pole) {
                double ix = 0.0;
                if (brent_solve(diff_fn, prev_x, curr_x, prev_diff, curr_diff, tol, ix)) {
                    double iy = eval_scalar(eq_a.bytecode, ix, 0.0, params);
                    double iy_b = eval_scalar(eq_b.bytecode, ix, 0.0, params);
                    if (std::isfinite(iy) && std::fabs(iy - iy_b) < 1e-3 &&
                        iy >= vp.y_min && iy <= vp.y_max) {
                        push_unique_feature(
                            out_features,
                            vp.to_px_x(ix),
                            vp.to_px_y(iy),
                            ix,
                            iy,
                            FeatureType::INTERSECTION,
                            dedup_tol
                        );
                    }
                }
            }
        }

        prev_x = curr_x;
        prev_diff = curr_diff;
    }
}

} // namespace eigenplot
