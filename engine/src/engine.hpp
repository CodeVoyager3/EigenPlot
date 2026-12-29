#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace eigenplot {

// Size of every evaluator's value stack. The compiler rejects deeper expressions.
inline constexpr int kMaxStackDepth = 64;

enum class OpCode : uint8_t {
    OP_PUSH_CONST = 0,
    OP_PUSH_X,
    OP_PUSH_Y,
    OP_PUSH_T,
    OP_PUSH_PARAM, // a..z slider parameter index (0..25)
    OP_NEG,
    OP_ADD,
    OP_SUB,
    OP_MUL,
    OP_DIV,
    OP_POW,
    OP_SIN,
    OP_COS,
    OP_TAN,
    OP_ASIN,
    OP_ACOS,
    OP_ATAN,
    OP_SINH,
    OP_COSH,
    OP_TANH,
    OP_EXP,
    OP_LN,
    OP_LOG10,
    OP_SQRT,
    OP_CBRT,
    OP_ABS,
    OP_FLOOR,
    OP_CEIL,
    OP_SIGN
};

struct Instruction {
    OpCode op;
    uint8_t param_idx;
    double imm;
};

enum class EquationType : int {
    EQ_INVALID = 0,
    EQ_EXPLICIT_Y = 1,   // y = f(x) or bare f(x)
    EQ_IMPLICIT = 2,     // F(x, y) = 0
    EQ_POLAR = 3,        // r = f(theta)
    EQ_SLOPE_FIELD = 4,  // dy/dx = f(x, y) or y' = f(x, y)
    EQ_VECTOR_FIELD = 5  // vec(P(x, y), Q(x, y)) or [P(x, y), Q(x, y)]
};

struct Interval {
    double lo;
    double hi;
    bool valid;
    bool touches_pole; // True if division by zero or tan() pole occurs inside interval

    static Interval empty() { return {0.0, 0.0, false, false}; }
    static Interval point(double v) { return {v, v, true, false}; }
    static Interval range(double a, double b, bool pole = false) {
        return a <= b ? Interval{a, b, true, pole} : Interval{b, a, true, pole};
    }
    bool contains_zero() const {
        return valid && (lo <= 0.0 && hi >= 0.0);
    }
};

struct Dual {
    double val;
    double d;
};

struct Grad2D {
    double val;
    double dx;
    double dy;
};

struct CompiledEquation {
    int id = -1;
    EquationType type = EquationType::EQ_INVALID;
    std::string raw_expression;
    std::vector<Instruction> bytecode;   // Primary expression (or P(x, y) for 2D vector fields)
    std::vector<Instruction> bytecode_q; // Secondary expression Q(x, y) for 2D vector fields
    bool uses_x = false;
    bool uses_y = false;
    bool uses_t = false;
};

struct Viewport {
    double x_min;
    double x_max;
    double y_min;
    double y_max;
    float width_px;
    float height_px;

    inline float to_px_x(double x) const {
        return static_cast<float>(((x - x_min) / (x_max - x_min)) * width_px);
    }

    inline float to_px_y(double y) const {
        return static_cast<float>(height_px - ((y - y_min) / (y_max - y_min)) * height_px);
    }
};

// Feature point types: 0 = Root, 1 = Local Extremum, 2 = Y-Intercept, 3 = Curve Intersection
enum class FeatureType : int {
    ROOT = 0,
    EXTREMUM = 1,
    Y_INTERCEPT = 2,
    INTERSECTION = 3
};

// Parser (parser.cpp)
CompiledEquation compile_expression(int id, const std::string& expr_str);

// VM & 1D Adaptive / Calculus Solvers (vm.cpp)
double eval_scalar(const std::vector<Instruction>& bc, double x, double y, const double* params);
void eval_batch_x(
    const std::vector<Instruction>& bc,
    const float* x_in,
    float* y_out,
    size_t count,
    const double* params
);
Dual eval_dual_x(const std::vector<Instruction>& bc, double x, double y, const double* params);
Grad2D eval_grad_xy(const std::vector<Instruction>& bc, double x, double y, const double* params);
Interval eval_interval(
    const std::vector<Instruction>& bc,
    Interval x_iv,
    Interval y_iv,
    const double* params
);

void sample_explicit_curve(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<float>& out_segments
);

void sample_polar_curve(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<float>& out_segments
);

void find_curve_features(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<double>& out_features
);

void find_curve_intersections(
    const CompiledEquation& eq_a,
    const CompiledEquation& eq_b,
    const Viewport& vp,
    const double* params,
    std::vector<double>& out_features
);

// Implicit Quadtree Marching Squares Solver (implicit_quadtree.cpp)
void sample_implicit_quadtree(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<float>& out_segments
);

// RK45 ODE & Vector Field Streamline Solver (vector_field.cpp)
void sample_vector_field(
    const CompiledEquation& eq,
    const Viewport& vp,
    const double* params,
    std::vector<float>& out_segments
);

} // namespace eigenplot
