#include "engine.hpp"

#include <algorithm>
#include <cmath>
#include <vector>

namespace eigenplot {

namespace {

struct Point2D {
    double x;
    double y;
};

// Interpolate zero-crossing along a cell edge and refine with 2 steps of 1D Newton-Raphson
Point2D refine_edge_crossing(
    const std::vector<Instruction>& bc,
    const double* params,
    double x1, double y1, double v1,
    double x2, double y2, double v2
) {
    double t = 0.5;
    double denom = v2 - v1;
    if (std::fabs(denom) > 1e-12) {
        t = std::clamp(-v1 / denom, 0.0, 1.0);
    }

    double x = x1 + t * (x2 - x1);
    double y = y1 + t * (y2 - y1);

    // 2 iterations of directional Newton-Raphson along the edge vector (dx, dy)
    double edx = x2 - x1;
    double edy = y2 - y1;
    for (int iter = 0; iter < 2; ++iter) {
        Grad2D g = eval_grad_xy(bc, x, y, params);
        if (!std::isfinite(g.val)) break;
        double d_dt = g.dx * edx + g.dy * edy;
        if (std::fabs(d_dt) < 1e-12) break;
        double next_t = t - g.val / d_dt;
        if (next_t < 0.0 || next_t > 1.0) break;
        t = next_t;
        x = x1 + t * edx;
        y = y1 + t * edy;
    }

    return {x, y};
}

void emit_cell_segments(
    const std::vector<Instruction>& bc,
    const Viewport& vp,
    const double* params,
    double x0, double y0,
    double x1, double y1,
    std::vector<float>& out_segments
) {
    double v00 = eval_scalar(bc, x0, y0, params);
    double v10 = eval_scalar(bc, x1, y0, params);
    double v11 = eval_scalar(bc, x1, y1, params);
    double v01 = eval_scalar(bc, x0, y1, params);

    if (!std::isfinite(v00) || !std::isfinite(v10) || !std::isfinite(v11) || !std::isfinite(v01)) {
        return;
    }

    int mask = 0;
    if (v00 > 0.0) mask |= 1;
    if (v10 > 0.0) mask |= 2;
    if (v11 > 0.0) mask |= 4;
    if (v01 > 0.0) mask |= 8;

    if (mask == 0 || mask == 15) {
        return;
    }

    // Verify cell does not straddle a singularity/pole (e.g., 1/(x-y) = 0 false zero crossing)
    Interval cell_iv = eval_interval(bc, Interval::range(x0, x1), Interval::range(y0, y1), params);
    if (cell_iv.touches_pole) {
        return;
    }

    auto p_bottom = [&]() { return refine_edge_crossing(bc, params, x0, y0, v00, x1, y0, v10); };
    auto p_right  = [&]() { return refine_edge_crossing(bc, params, x1, y0, v10, x1, y1, v11); };
    auto p_top    = [&]() { return refine_edge_crossing(bc, params, x0, y1, v01, x1, y1, v11); };
    auto p_left   = [&]() { return refine_edge_crossing(bc, params, x0, y0, v00, x0, y1, v01); };

    auto push_seg = [&](const Point2D& a, const Point2D& b) {
        out_segments.push_back(vp.to_px_x(a.x));
        out_segments.push_back(vp.to_px_y(a.y));
        out_segments.push_back(vp.to_px_x(b.x));
        out_segments.push_back(vp.to_px_y(b.y));
    };

    switch (mask) {
        case 1:
        case 14:
            push_seg(p_left(), p_bottom());
            break;
        case 2:
        case 13:
            push_seg(p_bottom(), p_right());
            break;
        case 3:
        case 12:
            push_seg(p_left(), p_right());
            break;
        case 4:
        case 11:
            push_seg(p_right(), p_top());
            break;
        case 6:
        case 9:
            push_seg(p_bottom(), p_top());
            break;
        case 7:
        case 8:
            push_seg(p_left(), p_top());
            break;
        case 5:
        case 10: {
            // Saddle disambiguation using center value
            double vc = eval_scalar(bc, 0.5 * (x0 + x1), 0.5 * (y0 + y1), params);
            bool center_pos = (vc > 0.0);
            if ((mask == 5 && center_pos) || (mask == 10 && !center_pos)) {
                push_seg(p_left(), p_top());
                push_seg(p_bottom(), p_right());
            } else {
                push_seg(p_left(), p_bottom());
                push_seg(p_right(), p_top());
            }
            break;
        }
        default:
            break;
    }
}

void quadtree_visit(
    const std::vector<Instruction>& bc,
    const Viewport& vp,
    const double* params,
    double x0, double y0,
    double x1, double y1,
    int depth,
    std::vector<float>& out_segments
) {
    Interval iv = eval_interval(bc, Interval::range(x0, x1), Interval::range(y0, y1), params);
    if (!iv.valid) return;

    // Interval Pruning: if 0 is strictly outside [iv.lo, iv.hi], the implicit curve F(x,y)=0 cannot pass through this quadrant
    if (!iv.contains_zero() && !iv.touches_pole) {
        return;
    }

    if (depth <= 0) {
        emit_cell_segments(bc, vp, params, x0, y0, x1, y1, out_segments);
        return;
    }

    double xm = 0.5 * (x0 + x1);
    double ym = 0.5 * (y0 + y1);

    quadtree_visit(bc, vp, params, x0, y0, xm, ym, depth - 1, out_segments);
    quadtree_visit(bc, vp, params, xm, y0, x1, ym, depth - 1, out_segments);
    quadtree_visit(bc, vp, params, x0, ym, xm, y1, depth - 1, out_segments);
    quadtree_visit(bc, vp, params, xm, ym, x1, y1, depth - 1, out_segments);
}

} // namespace

void sample_implicit_quadtree(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<float>& out_segments
) {
    // Divide screen into macro-blocks (~48x48 px each), then subdivide 4 levels down to ~3x3 px leaves
    const int coarse_cols = std::max(16, static_cast<int>(vp.width_px / 48.0f));
    const int coarse_rows = std::max(16, static_cast<int>(vp.height_px / 48.0f));
    const int max_depth = 4;

    const double dx = (vp.x_max - vp.x_min) / coarse_cols;
    const double dy = (vp.y_max - vp.y_min) / coarse_rows;

    for (int i = 0; i < coarse_cols; ++i) {
        double x0 = vp.x_min + i * dx;
        double x1 = x0 + dx;
        for (int j = 0; j < coarse_rows; ++j) {
            double y0 = vp.y_min + j * dy;
            double y1 = y0 + dy;
            quadtree_visit(eq.bytecode, vp, params, x0, y0, x1, y1, max_depth, out_segments);
        }
    }
}

} // namespace eigenplot
