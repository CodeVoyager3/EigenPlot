// Native regression tests for the parser, VM and samplers.
// Run with ./engine/test.sh (builds with AddressSanitizer and UBSan).
#include "engine.hpp"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <string>
#include <vector>

using namespace eigenplot;

namespace {

int g_failures = 0;
double g_params[26];

void fail(const std::string& expr, const char* why) {
    std::printf("FAIL  %s: %s\n", expr.c_str(), why);
    ++g_failures;
}

// Checks every evaluator, since each one walks the bytecode separately.
void expect_value(const std::string& expr, double x, double want) {
    const CompiledEquation eq = compile_expression(1, expr);
    if (eq.type == EquationType::EQ_INVALID) return fail(expr, "rejected");

    const auto close = [want](double got) { return std::fabs(got - want) < 1e-6; };
    if (!close(eval_scalar(eq.bytecode, x, 0.0, g_params))) fail(expr, "wrong scalar value");
    if (!close(eval_dual_x(eq.bytecode, x, 0.0, g_params).val)) fail(expr, "wrong dual value");
    if (!close(eval_grad_xy(eq.bytecode, x, 0.0, g_params).val)) fail(expr, "wrong gradient value");

    const Interval iv = eval_interval(
        eq.bytecode, Interval::point(x), Interval::point(0.0), g_params);
    if (!iv.valid || iv.lo > want + 1e-6 || iv.hi < want - 1e-6) {
        fail(expr, "interval does not contain the value");
    }
}

void expect_type(const std::string& expr, EquationType want) {
    if (compile_expression(1, expr).type != want) fail(expr, "unexpected equation type");
}

// "x+(x+(...(x)...))" needs depth + 1 stack slots.
std::string nested(int depth) {
    std::string e = "x";
    for (int i = 0; i < depth; ++i) e = "x+(" + e + ")";
    return e;
}

void expect_samples(const std::string& expr) {
    const CompiledEquation eq = compile_expression(1, expr);
    const Viewport vp{-10.0, 10.0, -10.0, 10.0, 800.0f, 600.0f};
    std::vector<float> out;
    switch (eq.type) {
        case EquationType::EQ_EXPLICIT_Y: sample_explicit_curve(eq, vp, g_params, out); break;
        case EquationType::EQ_IMPLICIT:   sample_implicit_quadtree(eq, vp, g_params, out); break;
        case EquationType::EQ_POLAR:      sample_polar_curve(eq, vp, g_params, out); break;
        case EquationType::EQ_SLOPE_FIELD:
        case EquationType::EQ_VECTOR_FIELD: sample_vector_field(eq, vp, g_params, out); break;
        default: return fail(expr, "rejected");
    }
    if (out.empty() || out.size() % 4 != 0) fail(expr, "no complete line segments");
}

} // namespace

int main() {
    for (double& p : g_params) p = 1.0;

    // Regression: a minus after ^ used to underflow the VM stack.
    expect_value("2^-x", 2.0, 0.25);
    expect_value("e^-x", 2.0, std::exp(-2.0));
    expect_value("x^-2", 2.0, 0.25);
    expect_value("2^-x*3", 2.0, 0.75);
    expect_value("2^-x^2", 2.0, 0.0625);
    expect_value("3-x^-1", 2.0, 2.5);

    // Precedence that must not change.
    expect_value("-x^2", 2.0, -4.0);
    expect_value("--x", 2.0, 2.0);
    expect_value("x*-3", 2.0, -6.0);
    expect_value("2^3^2", 0.0, 512.0);
    expect_value("-sin(x)^2", 1.0, -std::sin(1.0) * std::sin(1.0));
    expect_value("2x+1", 2.0, 5.0);

    // Names run together split into known functions, constants and variables.
    expect_value("xsin(x)", 2.0, 2.0 * std::sin(2.0));
    expect_value("2pix", 2.0, 4.0 * 3.14159265358979323846);
    expect_value("3xcos(x)", 1.0, 3.0 * std::cos(1.0));

    // Reciprocal trig and log2 used to plot as products of letters (s*e*c*x).
    expect_value("sec(x)", 1.0, 1.0 / std::cos(1.0));
    expect_value("csc(x)", 1.0, 1.0 / std::sin(1.0));
    expect_value("cot(x)", 1.0, 1.0 / std::tan(1.0));
    expect_value("log2(x)", 8.0, 3.0);

    // Words the engine does not know are errors, not silent letter products.
    for (const char* bad : {"hello", "y = asinh(x)", "max(x)", "foo(x)"}) {
        expect_type(bad, EquationType::EQ_INVALID);
    }

    // Stack depth limit.
    expect_type(nested(kMaxStackDepth - 1), EquationType::EQ_EXPLICIT_Y);
    expect_type(nested(kMaxStackDepth), EquationType::EQ_INVALID);
    expect_type(nested(500), EquationType::EQ_INVALID);

    // Malformed input must be rejected, not compiled.
    for (const char* bad : {"", "x+", "*x", "()", "sin()", "sin+x", "x=y=1", "(x"}) {
        expect_type(bad, EquationType::EQ_INVALID);
    }

    // Regression: huge exponents overflowed an int conversion in interval pow.
    for (const char* e : {"x^1e309", "x^-1e309", "x^999999999999"}) {
        const CompiledEquation eq = compile_expression(1, e);
        eval_interval(eq.bytecode, Interval::range(1.0, 2.0), Interval::point(0.0), g_params);
    }

    // Each grammar still classifies and draws.
    expect_type("y = sin(x)", EquationType::EQ_EXPLICIT_Y);
    expect_type("x^2 + y^2 = 16", EquationType::EQ_IMPLICIT);
    expect_type("r = 3*cos(4*theta)", EquationType::EQ_POLAR);
    expect_type("dy/dx = x - y", EquationType::EQ_SLOPE_FIELD);
    expect_type("vec(-y, x)", EquationType::EQ_VECTOR_FIELD);
    for (const char* e : {"y = e^-x", "x^2 + y^2 = 16", "r = 3*cos(4*theta)",
                          "dy/dx = x - y", "vec(-y, x)"}) {
        expect_samples(e);
    }

    // A polar curve stays smooth when zoomed far in (it was a fixed 1000-gon).
    {
        const CompiledEquation eq = compile_expression(1, "r = 5");
        const Viewport vp{4.99, 5.01, -0.01, 0.01, 1000.0f, 1000.0f};
        std::vector<float> out;
        sample_polar_curve(eq, vp, g_params, out);
        double worst = 0.0;
        for (size_t i = 0; i + 3 < out.size(); i += 4) {
            const double mx = 0.5 * (out[i] + out[i + 2]) / 1000.0 * 0.02 + 4.99;
            const double my = (1.0 - 0.5 * (out[i + 1] + out[i + 3]) / 1000.0) * 0.02 - 0.01;
            worst = std::max(worst, std::fabs(std::hypot(mx, my) - 5.0) / 0.02 * 1000.0);
        }
        if (out.empty() || worst > 0.5) fail("r = 5", "polar curve is more than half a pixel off");
    }

    // The corner of |x| is a minimum, and coordinates keep double precision.
    {
        std::vector<double> features;
        find_curve_features(compile_expression(1, "abs(x-1.23456789012)"),
                            Viewport{-10.0, 10.0, -10.0, 10.0, 800.0f, 600.0f}, g_params, features);
        bool found = false;
        for (size_t i = 0; i + 4 < features.size(); i += 5) {
            if (features[i + 4] == 1.0 && std::fabs(features[i + 2] - 1.23456789012) < 1e-6) found = true;
        }
        if (!found) fail("abs(x-1.23456789012)", "corner minimum not found");
    }

    // 0 * inf inside interval arithmetic must not prune visible cells.
    expect_samples("x*asin(y/10) = 0.5");

    if (g_failures == 0) std::printf("All engine tests passed.\n");
    return g_failures == 0 ? 0 : 1;
}
