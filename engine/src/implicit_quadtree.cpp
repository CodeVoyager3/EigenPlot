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

// Finds the zero crossing along a cell edge. On a ~3 px edge the first linear guess
// is usually exact to a few hundredths of a pixel, so it is refined only when the
// residual says it is not (the caller guarantees v1 and v2 have opposite signs).
Point2D refine_edge_crossing(
    const std::vector<Instruction>& bc,
    const double* params,
    double x1, double y1, double v1,
    double x2, double y2, double v2
) {
    const double range = std::fabs(v2 - v1);
    double t1 = 0.0, t2 = 1.0;
    double t = 0.5;
    for (int iter = 0; iter < 4; ++iter) {
        const double denom = v2 - v1;
        t = std::fabs(denom) > 1e-300 ? t1 - v1 * (t2 - t1) / denom : 0.5 * (t1 + t2);
        const double v = eval_scalar(bc, x1 + t * (x2 - x1), y1 + t * (y2 - y1), params);
        if (!std::isfinite(v) || std::fabs(v) <= 0.02 * range) break;
        if ((v > 0.0) == (v1 > 0.0)) {
            t1 = t;
            v1 = v;
        } else {
            t2 = t;
            v2 = v;
        }
    }
    return {x1 + t * (x2 - x1), y1 + t * (y2 - y1)};
}

// Only these operations can produce a sign flip that is a pole rather than a curve.
bool can_have_pole(const std::vector<Instruction>& bc) {
    for (const auto& inst : bc) {
        if (inst.op == OpCode::OP_DIV || inst.op == OpCode::OP_POW || inst.op == OpCode::OP_TAN ||
            inst.op == OpCode::OP_LN || inst.op == OpCode::OP_LOG10) {
            return true;
        }
    }
    return false;
}

void emit_cell_segments(
    const std::vector<Instruction>& bc,
    const Viewport& vp,
    const double* params,
    double x0, double y0,
    double x1, double y1,
    double v00, double v10, double v11, double v01,
    bool check_poles,
    std::vector<float>& out_segments
) {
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
    if (check_poles &&
        eval_interval(bc, Interval::range(x0, x1), Interval::range(y0, y1), params).touches_pole) {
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

// Cells per side of the sampled grid that replaces the last two quadtree levels.
constexpr int kLeafGrid = 4;

// Marches a kLeafGrid x kLeafGrid block. Neighbouring cells share corner values,
// so this costs 25 evaluations instead of 64 plus an interval test per cell.
void march_block(
    const std::vector<Instruction>& bc,
    const Viewport& vp,
    const double* params,
    double x0, double y0,
    double x1, double y1,
    bool check_poles,
    std::vector<float>& out_segments
) {
    constexpr int kSide = kLeafGrid + 1;
    double xs[kSide], ys[kSide], v[kSide][kSide];
    for (int i = 0; i < kSide; ++i) {
        const double t = static_cast<double>(i) / kLeafGrid;
        xs[i] = x0 + t * (x1 - x0);
        ys[i] = y0 + t * (y1 - y0);
    }
    for (int i = 0; i < kSide; ++i) {
        for (int j = 0; j < kSide; ++j) {
            v[i][j] = eval_scalar(bc, xs[i], ys[j], params);
        }
    }
    for (int i = 0; i < kLeafGrid; ++i) {
        for (int j = 0; j < kLeafGrid; ++j) {
            emit_cell_segments(bc, vp, params, xs[i], ys[j], xs[i + 1], ys[j + 1],
                               v[i][j], v[i + 1][j], v[i + 1][j + 1], v[i][j + 1], check_poles, out_segments);
        }
    }
}

void quadtree_visit(
    const std::vector<Instruction>& bc,
    const Viewport& vp,
    const double* params,
    double x0, double y0,
    double x1, double y1,
    int depth,
    bool check_poles,
    std::vector<float>& out_segments
) {
    Interval iv = eval_interval(bc, Interval::range(x0, x1), Interval::range(y0, y1), params);
    if (!iv.valid) return;

    // Interval Pruning: if 0 is strictly outside [iv.lo, iv.hi], the implicit curve F(x,y)=0 cannot pass through this quadrant
    if (!iv.contains_zero() && !iv.touches_pole) {
        return;
    }

    if (depth <= 0) {
        march_block(bc, vp, params, x0, y0, x1, y1, check_poles, out_segments);
        return;
    }

    double xm = 0.5 * (x0 + x1);
    double ym = 0.5 * (y0 + y1);

    quadtree_visit(bc, vp, params, x0, y0, xm, ym, depth - 1, check_poles, out_segments);
    quadtree_visit(bc, vp, params, xm, y0, x1, ym, depth - 1, check_poles, out_segments);
    quadtree_visit(bc, vp, params, x0, ym, xm, y1, depth - 1, check_poles, out_segments);
    quadtree_visit(bc, vp, params, xm, ym, x1, y1, depth - 1, check_poles, out_segments);
}

} // namespace

void sample_implicit_quadtree(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<float>& out_segments
) {
    // Divide screen into macro-blocks (~48x48 px each), then 2 pruning levels
    // (~12 px) and a 4x4 sampled block, giving ~3x3 px marching cells
    const int coarse_cols = std::max(16, static_cast<int>(vp.width_px / 48.0f));
    const int coarse_rows = std::max(16, static_cast<int>(vp.height_px / 48.0f));
    const int max_depth = 2;
    const bool check_poles = can_have_pole(eq.bytecode);

    const double dx = (vp.x_max - vp.x_min) / coarse_cols;
    const double dy = (vp.y_max - vp.y_min) / coarse_rows;

    for (int i = 0; i < coarse_cols; ++i) {
        double x0 = vp.x_min + i * dx;
        double x1 = x0 + dx;
        for (int j = 0; j < coarse_rows; ++j) {
            double y0 = vp.y_min + j * dy;
            double y1 = y0 + dy;
            quadtree_visit(eq.bytecode, vp, params, x0, y0, x1, y1, max_depth, check_poles, out_segments);
        }
    }
}

} // namespace eigenplot
