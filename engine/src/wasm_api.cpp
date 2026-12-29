#include "engine.hpp"

#include <limits>
#include <string>
#include <unordered_map>
#include <vector>

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#else
#define EMSCRIPTEN_KEEPALIVE
#endif

namespace {

std::unordered_map<int, eigenplot::CompiledEquation> g_equations;
std::vector<float> g_vertex_buffer;
std::vector<double> g_feature_buffer;
double g_params[26] = {
    1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0,
    1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0
};

} // namespace

extern "C" {

EMSCRIPTEN_KEEPALIVE
void engine_init() {
    g_equations.clear();
    g_vertex_buffer.reserve(65536);
    g_feature_buffer.reserve(4096);
    for (int i = 0; i < 26; ++i) {
        g_params[i] = 1.0;
    }
}

EMSCRIPTEN_KEEPALIVE
void engine_set_param(int param_idx, double value) {
    if (param_idx >= 0 && param_idx < 26) {
        g_params[param_idx] = value;
    }
}

EMSCRIPTEN_KEEPALIVE
int engine_compile_equation(int eq_id, const char* expr_cstr) {
    if (!expr_cstr) {
        g_equations.erase(eq_id);
        return 0;
    }
    std::string expr(expr_cstr);
    auto compiled = eigenplot::compile_expression(eq_id, expr);
    if (compiled.type == eigenplot::EquationType::EQ_INVALID) {
        g_equations.erase(eq_id);
        return 0;
    }
    int type_code = static_cast<int>(compiled.type);
    g_equations[eq_id] = std::move(compiled);
    return type_code;
}

EMSCRIPTEN_KEEPALIVE
void engine_remove_equation(int eq_id) {
    g_equations.erase(eq_id);
}

EMSCRIPTEN_KEEPALIVE
int engine_sample_equation(
    int eq_id,
    double x_min,
    double x_max,
    double y_min,
    double y_max,
    float width_px,
    float height_px
) {
    g_vertex_buffer.clear();
    auto it = g_equations.find(eq_id);
    if (it == g_equations.end()) {
        return 0;
    }

    eigenplot::Viewport vp{x_min, x_max, y_min, y_max, width_px, height_px};
    const auto& eq = it->second;

    switch (eq.type) {
        case eigenplot::EquationType::EQ_EXPLICIT_Y:
            eigenplot::sample_explicit_curve(eq, vp, g_params, g_vertex_buffer);
            break;
        case eigenplot::EquationType::EQ_IMPLICIT:
            eigenplot::sample_implicit_quadtree(eq, vp, g_params, g_vertex_buffer);
            break;
        case eigenplot::EquationType::EQ_POLAR:
            eigenplot::sample_polar_curve(eq, vp, g_params, g_vertex_buffer);
            break;
        case eigenplot::EquationType::EQ_SLOPE_FIELD:
        case eigenplot::EquationType::EQ_VECTOR_FIELD:
            eigenplot::sample_vector_field(eq, vp, g_params, g_vertex_buffer);
            break;
        default:
            break;
    }

    return static_cast<int>(g_vertex_buffer.size());
}

// Value of a compiled formula at (x, y), used to trace a curve under the cursor.
EMSCRIPTEN_KEEPALIVE
double engine_eval(int eq_id, double x, double y) {
    auto it = g_equations.find(eq_id);
    if (it == g_equations.end()) return std::numeric_limits<double>::quiet_NaN();
    return eigenplot::eval_scalar(it->second.bytecode, x, y, g_params);
}

EMSCRIPTEN_KEEPALIVE
const float* engine_get_vertex_buffer_ptr() {
    return g_vertex_buffer.data();
}

EMSCRIPTEN_KEEPALIVE
int engine_compute_features(
    int eq_id,
    double x_min,
    double x_max,
    double y_min,
    double y_max,
    float width_px,
    float height_px
) {
    g_feature_buffer.clear();
    auto it = g_equations.find(eq_id);
    if (it == g_equations.end()) {
        return 0;
    }

    eigenplot::Viewport vp{x_min, x_max, y_min, y_max, width_px, height_px};
    eigenplot::find_curve_features(it->second, vp, g_params, g_feature_buffer);
    return static_cast<int>(g_feature_buffer.size());
}

EMSCRIPTEN_KEEPALIVE
int engine_compute_intersections(
    int eq_id_a,
    int eq_id_b,
    double x_min,
    double x_max,
    double y_min,
    double y_max,
    float width_px,
    float height_px
) {
    g_feature_buffer.clear();
    auto it_a = g_equations.find(eq_id_a);
    auto it_b = g_equations.find(eq_id_b);
    if (it_a == g_equations.end() || it_b == g_equations.end()) {
        return 0;
    }

    eigenplot::Viewport vp{x_min, x_max, y_min, y_max, width_px, height_px};
    eigenplot::find_curve_intersections(it_a->second, it_b->second, vp, g_params, g_feature_buffer);
    return static_cast<int>(g_feature_buffer.size());
}

EMSCRIPTEN_KEEPALIVE
const double* engine_get_feature_buffer_ptr() {
    return g_feature_buffer.data();
}

} // extern "C"
