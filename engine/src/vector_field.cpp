#include "engine.hpp"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace eigenplot {

namespace {

struct Vec2 {
    double vx;
    double vy;
};

inline Vec2 evaluate_field(
    const CompiledEquation& eq,
    double x,
    double y,
    const double* params
) {
    if (eq.type == EquationType::EQ_SLOPE_FIELD) {
        double slope = eval_scalar(eq.bytecode, x, y, params);
        return {1.0, slope};
    }
    double px = eval_scalar(eq.bytecode, x, y, params);
    double qy = eval_scalar(eq.bytecode_q, x, y, params);
    return {px, qy};
}

// Dormand-Prince RK45 adaptive step integrator
bool rk45_step(
    const CompiledEquation& eq,
    const double* params,
    double& x,
    double& y,
    double& h,
    double h_min,
    double h_max,
    double tol
) {
    // Dormand-Prince 5(4) Butcher tableau constants
    constexpr double a21 = 1.0 / 5.0;
    constexpr double a31 = 3.0 / 40.0, a32 = 9.0 / 40.0;
    constexpr double a41 = 44.0 / 45.0, a42 = -56.0 / 15.0, a43 = 32.0 / 9.0;
    constexpr double a51 = 19372.0 / 6561.0, a52 = -25360.0 / 2187.0, a53 = 64448.0 / 6561.0, a54 = -212.0 / 729.0;
    constexpr double a61 = 9017.0 / 3168.0, a62 = -355.0 / 33.0, a63 = 46732.0 / 5247.0, a64 = 49.0 / 176.0, a65 = -5103.0 / 18656.0;

    // 5th-order solution weights
    constexpr double b1 = 35.0 / 384.0, b3 = 500.0 / 1113.0, b4 = 125.0 / 192.0, b5 = -2187.0 / 6784.0, b6 = 11.0 / 84.0;
    // Error difference weights (b - b_hat)
    constexpr double e1 = 71.0 / 57600.0, e3 = -71.0 / 16695.0, e4 = 71.0 / 1920.0, e5 = -17253.0 / 339200.0, e6 = 22.0 / 525.0, e7 = -1.0 / 40.0;

    for (int attempt = 0; attempt < 6; ++attempt) {
        Vec2 f1 = evaluate_field(eq, x, y, params);
        if (!std::isfinite(f1.vx) || !std::isfinite(f1.vy)) return false;

        // Normalize field speed so RK45 arc-length steps smoothly across stiff singularities
        double mag1 = std::hypot(f1.vx, f1.vy);
        if (mag1 < 1e-10) return false;
        double inv_m1 = 1.0 / mag1;
        f1.vx *= inv_m1;
        f1.vy *= inv_m1;

        auto unit_eval = [&](double tx, double ty) -> Vec2 {
            Vec2 v = evaluate_field(eq, tx, ty, params);
            double m = std::hypot(v.vx, v.vy);
            if (!std::isfinite(m) || m < 1e-12) return {0.0, 0.0};
            return {v.vx / m, v.vy / m};
        };

        Vec2 f2 = unit_eval(x + h * a21 * f1.vx, y + h * a21 * f1.vy);
        Vec2 f3 = unit_eval(
            x + h * (a31 * f1.vx + a32 * f2.vx),
            y + h * (a31 * f1.vy + a32 * f2.vy)
        );
        Vec2 f4 = unit_eval(
            x + h * (a41 * f1.vx + a42 * f2.vx + a43 * f3.vx),
            y + h * (a41 * f1.vy + a42 * f2.vy + a43 * f3.vy)
        );
        Vec2 f5 = unit_eval(
            x + h * (a51 * f1.vx + a52 * f2.vx + a53 * f3.vx + a54 * f4.vx),
            y + h * (a51 * f1.vy + a52 * f2.vy + a53 * f3.vy + a54 * f4.vy)
        );
        Vec2 f6 = unit_eval(
            x + h * (a61 * f1.vx + a62 * f2.vx + a63 * f3.vx + a64 * f4.vx + a65 * f5.vx),
            y + h * (a61 * f1.vy + a62 * f2.vy + a63 * f3.vy + a64 * f4.vy + a65 * f5.vy)
        );

        double next_x = x + h * (b1 * f1.vx + b3 * f3.vx + b4 * f4.vx + b5 * f5.vx + b6 * f6.vx);
        double next_y = y + h * (b1 * f1.vy + b3 * f3.vy + b4 * f4.vy + b5 * f5.vy + b6 * f6.vy);
        if (!std::isfinite(next_x) || !std::isfinite(next_y)) return false;

        Vec2 f7 = unit_eval(next_x, next_y);
        double err_x = std::fabs(h) * (e1 * f1.vx + e3 * f3.vx + e4 * f4.vx + e5 * f5.vx + e6 * f6.vx + e7 * f7.vx);
        double err_y = std::fabs(h) * (e1 * f1.vy + e3 * f3.vy + e4 * f4.vy + e5 * f5.vy + e6 * f6.vy + e7 * f7.vy);
        double err = std::hypot(err_x, err_y);

        if (err <= tol || std::fabs(h) <= h_min * 1.05) {
            x = next_x;
            y = next_y;
            double factor = (err > 1e-14) ? std::clamp(0.9 * std::pow(tol / err, 0.2), 0.5, 2.0) : 1.5;
            double sgn = (h >= 0.0) ? 1.0 : -1.0;
            h = sgn * std::clamp(std::fabs(h) * factor, h_min, h_max);
            return true;
        }

        double shrink = std::clamp(0.85 * std::pow(tol / err, 0.25), 0.2, 0.7);
        double sgn = (h >= 0.0) ? 1.0 : -1.0;
        h = sgn * std::max(h_min, std::fabs(h) * shrink);
    }
    return false;
}

} // namespace

void sample_vector_field(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<float>& out_segments
) {
    const double x_span = vp.x_max - vp.x_min;
    const double y_span = vp.y_max - vp.y_min;
    if (x_span <= 0.0 || y_span <= 0.0) return;

    // 1. Quiver Grid anchored to world-space lattice coordinates (no sliding on pan/zoom)
    const double target_spacing_px = 68.0;
    const double raw_step = (y_span * target_spacing_px) / std::max(1.0, static_cast<double>(vp.height_px));
    const double mag = std::pow(10.0, std::floor(std::log10(std::max(raw_step, 1e-12))));
    const double norm = raw_step / mag;
    const double grid_step = (norm >= 5.0) ? (mag * 5.0) : (norm >= 2.0 ? mag * 2.0 : mag);

    const double start_x = std::floor(vp.x_min / grid_step) * grid_step;
    const double end_x = std::ceil(vp.x_max / grid_step) * grid_step;
    const double start_y = std::floor(vp.y_min / grid_step) * grid_step;
    const double end_y = std::ceil(vp.y_max / grid_step) * grid_step;
    const float cell_px = static_cast<float>(std::min((grid_step / x_span) * vp.width_px, (grid_step / y_span) * vp.height_px));

    for (double x = start_x; x <= end_x + grid_step * 0.25; x += grid_step) {
        for (double y = start_y; y <= end_y + grid_step * 0.25; y += grid_step) {
            Vec2 v = evaluate_field(eq, x, y, params);
            if (!std::isfinite(v.vx) || !std::isfinite(v.vy)) continue;

            // Convert math velocity vector to screen-space pixel vector
            double spx = (v.vx / x_span) * vp.width_px;
            double spy = -(v.vy / y_span) * vp.height_px;
            double screen_mag = std::hypot(spx, spy);
            if (screen_mag < 1e-9) continue;

            double ux = spx / screen_mag;
            double uy = spy / screen_mag;

            double raw_mag = std::hypot(v.vx, v.vy);
            float arrow_len = cell_px * static_cast<float>(0.35 + 0.35 * std::tanh(raw_mag * 0.4));

            float cx = vp.to_px_x(x);
            float cy = vp.to_px_y(y);
            float x0 = cx - 0.5f * arrow_len * static_cast<float>(ux);
            float y0 = cy - 0.5f * arrow_len * static_cast<float>(uy);
            float x1 = cx + 0.5f * arrow_len * static_cast<float>(ux);
            float y1 = cy + 0.5f * arrow_len * static_cast<float>(uy);

            // Arrow shaft
            out_segments.push_back(x0);
            out_segments.push_back(y0);
            out_segments.push_back(x1);
            out_segments.push_back(y1);

            // Arrowhead wings (rotated +/- 152 degrees from tip)
            float head_len = arrow_len * 0.28f;
            constexpr double cos_a = -0.88294759285;
            constexpr double sin_a = 0.46947156278;

            float wx1 = x1 + head_len * static_cast<float>(ux * cos_a - uy * sin_a);
            float wy1 = y1 + head_len * static_cast<float>(ux * sin_a + uy * cos_a);
            float wx2 = x1 + head_len * static_cast<float>(ux * cos_a + uy * sin_a);
            float wy2 = y1 + head_len * static_cast<float>(-ux * sin_a + uy * cos_a);

            out_segments.push_back(x1);
            out_segments.push_back(y1);
            out_segments.push_back(wx1);
            out_segments.push_back(wy1);

            out_segments.push_back(x1);
            out_segments.push_back(y1);
            out_segments.push_back(wx2);
            out_segments.push_back(wy2);
        }
    }

    // 2. Adaptive Dormand-Prince RK45 Phase-Portrait Streamlines
    const int occ_cols = 48;
    const int occ_rows = 36;
    std::vector<uint8_t> occupied(occ_cols * occ_rows, 0);

    auto cell_index = [&](double x, double y) -> int {
        int c = static_cast<int>(((x - vp.x_min) / x_span) * occ_cols);
        int r = static_cast<int>(((y - vp.y_min) / y_span) * occ_rows);
        if (c < 0 || c >= occ_cols || r < 0 || r >= occ_rows) return -1;
        return r * occ_cols + c;
    };

    const double base_step = std::min(x_span, y_span) * 0.012;
    const double h_min = base_step * 0.15;
    const double h_max = base_step * 2.5;
    const double tol = base_step * 1e-3;

    const int seed_cols = 6;
    const int seed_rows = 5;
    for (int sc = 0; sc < seed_cols; ++sc) {
        for (int sr = 0; sr < seed_rows; ++sr) {
            double seed_x = vp.x_min + (sc + 0.5) * (x_span / seed_cols);
            double seed_y = vp.y_min + (sr + 0.5) * (y_span / seed_rows);

            int seed_idx = cell_index(seed_x, seed_y);
            if (seed_idx < 0 || occupied[seed_idx] >= 2) continue;

            // Integrate forward (+1) and backward (-1) from seed
            for (int dir : {1, -1}) {
                double x = seed_x;
                double y = seed_y;
                double h = dir * base_step;
                int prev_cell = seed_idx;

                for (int step = 0; step < 90; ++step) {
                    double prev_x = x;
                    double prev_y = y;
                    if (!rk45_step(eq, params, x, y, h, h_min, h_max, tol)) {
                        break;
                    }
                    if (x < vp.x_min || x > vp.x_max || y < vp.y_min || y > vp.y_max) {
                        break;
                    }

                    int curr_cell = cell_index(x, y);
                    if (curr_cell < 0) break;
                    if (curr_cell != prev_cell) {
                        if (occupied[curr_cell] >= 2) break;
                        occupied[curr_cell] += 1;
                        prev_cell = curr_cell;
                    }

                    out_segments.push_back(vp.to_px_x(prev_x));
                    out_segments.push_back(vp.to_px_y(prev_y));
                    out_segments.push_back(vp.to_px_x(x));
                    out_segments.push_back(vp.to_px_y(y));
                }
            }
        }
    }
}

} // namespace eigenplot
