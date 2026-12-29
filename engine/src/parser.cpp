#include "engine.hpp"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

namespace eigenplot {

namespace {

enum class TokenType {
    NUMBER,
    IDENT,
    PLUS,
    MINUS,
    STAR,
    SLASH,
    CARET,
    LPAREN,
    RPAREN,
    UNARY_MINUS
};

struct Token {
    TokenType type;
    std::string text;
    double number_val = 0.0;
};

bool is_function_name(const std::string& s, OpCode& out_op) {
    if (s == "sin")   { out_op = OpCode::OP_SIN;   return true; }
    if (s == "cos")   { out_op = OpCode::OP_COS;   return true; }
    if (s == "tan")   { out_op = OpCode::OP_TAN;   return true; }
    if (s == "asin" || s == "arcsin") { out_op = OpCode::OP_ASIN; return true; }
    if (s == "acos" || s == "arccos") { out_op = OpCode::OP_ACOS; return true; }
    if (s == "atan" || s == "arctan") { out_op = OpCode::OP_ATAN; return true; }
    if (s == "sinh")  { out_op = OpCode::OP_SINH;  return true; }
    if (s == "cosh")  { out_op = OpCode::OP_COSH;  return true; }
    if (s == "tanh")  { out_op = OpCode::OP_TANH;  return true; }
    if (s == "exp")   { out_op = OpCode::OP_EXP;   return true; }
    if (s == "ln" || s == "log") { out_op = OpCode::OP_LN; return true; }
    if (s == "log10") { out_op = OpCode::OP_LOG10; return true; }
    if (s == "sqrt")  { out_op = OpCode::OP_SQRT;  return true; }
    if (s == "cbrt")  { out_op = OpCode::OP_CBRT;  return true; }
    if (s == "abs")   { out_op = OpCode::OP_ABS;   return true; }
    if (s == "floor") { out_op = OpCode::OP_FLOOR; return true; }
    if (s == "ceil")  { out_op = OpCode::OP_CEIL;  return true; }
    if (s == "sign" || s == "sgn") { out_op = OpCode::OP_SIGN; return true; }
    return false;
}

// Functions rewritten into existing opcodes, so no evaluator needs a new case.
bool is_derived_function(const std::string& s) {
    return s == "sec" || s == "csc" || s == "cot" || s == "log2";
}

void emit_derived_function(const std::string& s, std::vector<Instruction>& bc) {
    if (s == "sec" || s == "csc") { // 1/cos(u), 1/sin(u)
        bc.push_back({s == "sec" ? OpCode::OP_COS : OpCode::OP_SIN, 0, 0.0});
        bc.push_back({OpCode::OP_PUSH_CONST, 0, -1.0});
        bc.push_back({OpCode::OP_POW, 0, 0.0});
    } else if (s == "cot") { // tan(pi/2 - u): keeps roots finite, unlike 1/tan(u)
        bc.push_back({OpCode::OP_NEG, 0, 0.0});
        bc.push_back({OpCode::OP_PUSH_CONST, 0, 1.57079632679489661923});
        bc.push_back({OpCode::OP_ADD, 0, 0.0});
        bc.push_back({OpCode::OP_TAN, 0, 0.0});
    } else { // log2(u) = ln(u) / ln(2)
        bc.push_back({OpCode::OP_LN, 0, 0.0});
        bc.push_back({OpCode::OP_PUSH_CONST, 0, 1.44269504088896340736});
        bc.push_back({OpCode::OP_MUL, 0, 0.0});
    }
}

bool is_function_token(const std::string& s) {
    OpCode op;
    return is_function_name(s, op) || is_derived_function(s);
}

bool is_constant_name(const std::string& s) {
    return s == "pi" || s == "tau" || s == "phi" || s == "theta";
}

// Splits a run of letters into known names and one-letter variables:
// "xsin" -> x, sin and "pix" -> pi, x. Unknown words are rejected so that the
// caller can report them, instead of plotting "hello" as h*e*l*l*o.
bool split_identifier(const std::string& word, bool before_paren, std::vector<std::string>& out) {
    static const char* const kUnsupported[] = {
        "asinh", "acosh", "atanh", "asec", "acsc", "acot", "sech", "csch", "coth",
        "min", "max", "mod", "round", "gamma", "factorial", "nthroot"};
    for (const char* name : kUnsupported) {
        if (word == name) return false;
    }
    size_t i = 0;
    int run_of_letters = 0;
    int longest_run = 0;
    while (i < word.size()) {
        size_t match = 0;
        for (size_t len = std::min<size_t>(6, word.size() - i); len >= 2; --len) {
            const std::string part = word.substr(i, len);
            if (is_function_token(part) || is_constant_name(part)) {
                match = len;
                break;
            }
        }
        if (match == 0) {
            if (!std::isalpha(static_cast<unsigned char>(word[i]))) return false;
            out.push_back(word.substr(i, 1));
            longest_run = std::max(longest_run, ++run_of_letters);
            ++i;
        } else {
            out.push_back(word.substr(i, match));
            run_of_letters = 0;
            i += match;
        }
    }
    return longest_run < 4 && !(before_paren && run_of_letters >= 3);
}

std::string trim_copy(const std::string& str) {
    size_t first = 0;
    while (first < str.size() && std::isspace(static_cast<unsigned char>(str[first]))) {
        ++first;
    }
    size_t last = str.size();
    while (last > first && std::isspace(static_cast<unsigned char>(str[last - 1]))) {
        --last;
    }
    return str.substr(first, last - first);
}

std::string normalize_math_string(const std::string& raw) {
    std::string out;
    out.reserve(raw.size() * 2);
    for (size_t i = 0; i < raw.size();) {
        unsigned char c = static_cast<unsigned char>(raw[i]);
        if (c == 0xC2 && i + 1 < raw.size() && static_cast<unsigned char>(raw[i + 1]) == 0xB2) {
            out += "^2";
            i += 2;
        } else if (c == 0xC2 && i + 1 < raw.size() && static_cast<unsigned char>(raw[i + 1]) == 0xB3) {
            out += "^3";
            i += 2;
        } else if (c == 0xC2 && i + 1 < raw.size() && static_cast<unsigned char>(raw[i + 1]) == 0xB7) {
            out += "*";
            i += 2;
        } else if (c == 0xCF && i + 1 < raw.size() && static_cast<unsigned char>(raw[i + 1]) == 0x80) {
            out += "pi";
            i += 2;
        } else if (c == 0xCE && i + 1 < raw.size() && static_cast<unsigned char>(raw[i + 1]) == 0xB8) {
            out += "theta";
            i += 2;
        } else if (c == 0xE2 && i + 2 < raw.size() &&
                   static_cast<unsigned char>(raw[i + 1]) == 0x88 &&
                   static_cast<unsigned char>(raw[i + 2]) == 0x92) {
            out += "-";
            i += 3;
        } else {
            out.push_back(static_cast<char>(std::tolower(c)));
            ++i;
        }
    }
    return out;
}

bool needs_implicit_mul(const Token& prev, const Token& next) {
    bool prev_is_value = (prev.type == TokenType::NUMBER ||
                          prev.type == TokenType::RPAREN ||
                          prev.type == TokenType::IDENT);
    if (!prev_is_value) return false;

    if (prev.type == TokenType::IDENT && is_function_token(prev.text) &&
        next.type == TokenType::LPAREN) {
        return false;
    }

    bool next_starts_value = (next.type == TokenType::NUMBER ||
                              next.type == TokenType::IDENT ||
                              next.type == TokenType::LPAREN);
    return next_starts_value;
}

bool tokenize(const std::string& expr, std::vector<Token>& out_tokens) {
    std::vector<Token> raw_tokens;
    size_t i = 0;
    const size_t n = expr.size();

    while (i < n) {
        char c = expr[i];
        if (std::isspace(static_cast<unsigned char>(c))) {
            ++i;
            continue;
        }

        if (std::isdigit(static_cast<unsigned char>(c)) || c == '.') {
            char* end_ptr = nullptr;
            double val = std::strtod(expr.c_str() + i, &end_ptr);
            size_t consumed = static_cast<size_t>(end_ptr - (expr.c_str() + i));
            if (consumed == 0) return false;
            raw_tokens.push_back({TokenType::NUMBER, expr.substr(i, consumed), val});
            i += consumed;
            continue;
        }

        if (std::isalpha(static_cast<unsigned char>(c))) {
            size_t start = i;
            while (i < n && (std::isalnum(static_cast<unsigned char>(expr[i])) || expr[i] == '_')) {
                ++i;
            }
            std::string ident = expr.substr(start, i - start);

            size_t next = i;
            while (next < n && std::isspace(static_cast<unsigned char>(expr[next]))) ++next;
            const bool before_paren = next < n && expr[next] == '(';
            std::vector<std::string> parts;
            if (is_function_token(ident) || is_constant_name(ident) || ident.size() == 1) {
                parts.push_back(ident);
            } else if (!split_identifier(ident, before_paren, parts)) {
                return false;
            }
            for (const auto& part : parts) {
                raw_tokens.push_back({TokenType::IDENT, part, 0.0});
            }
            continue;
        }

        switch (c) {
            case '+': raw_tokens.push_back({TokenType::PLUS, "+", 0.0}); break;
            case '-': raw_tokens.push_back({TokenType::MINUS, "-", 0.0}); break;
            case '*': raw_tokens.push_back({TokenType::STAR, "*", 0.0}); break;
            case '/': raw_tokens.push_back({TokenType::SLASH, "/", 0.0}); break;
            case '^': raw_tokens.push_back({TokenType::CARET, "^", 0.0}); break;
            case '(':
            case '[':
            case '{': raw_tokens.push_back({TokenType::LPAREN, "(", 0.0}); break;
            case ')':
            case ']':
            case '}': raw_tokens.push_back({TokenType::RPAREN, ")", 0.0}); break;
            default:
                return false;
        }
        ++i;
    }

    if (raw_tokens.empty()) return false;

    for (size_t k = 0; k < raw_tokens.size(); ++k) {
        if (k > 0 && needs_implicit_mul(raw_tokens[k - 1], raw_tokens[k])) {
            out_tokens.push_back({TokenType::STAR, "*", 0.0});
        }

        Token tok = raw_tokens[k];
        bool is_unary_context = (out_tokens.empty() ||
                                 out_tokens.back().type == TokenType::LPAREN ||
                                 out_tokens.back().type == TokenType::PLUS ||
                                 out_tokens.back().type == TokenType::MINUS ||
                                 out_tokens.back().type == TokenType::STAR ||
                                 out_tokens.back().type == TokenType::SLASH ||
                                 out_tokens.back().type == TokenType::CARET ||
                                 out_tokens.back().type == TokenType::UNARY_MINUS);

        if (tok.type == TokenType::MINUS && is_unary_context) {
            tok.type = TokenType::UNARY_MINUS;
            out_tokens.push_back(tok);
        } else if (tok.type == TokenType::PLUS && is_unary_context) {
            continue;
        } else {
            out_tokens.push_back(tok);
        }
    }

    return !out_tokens.empty();
}

int precedence(const Token& t) {
    switch (t.type) {
        case TokenType::PLUS:
        case TokenType::MINUS:
            return 1;
        case TokenType::STAR:
        case TokenType::SLASH:
            return 2;
        case TokenType::UNARY_MINUS:
            return 3;
        case TokenType::CARET:
            return 4;
        default:
            return 0;
    }
}

bool is_right_associative(const Token& t) {
    return t.type == TokenType::CARET || t.type == TokenType::UNARY_MINUS;
}

bool emit_operator(const Token& op_tok, std::vector<Instruction>& bc) {
    switch (op_tok.type) {
        case TokenType::PLUS:
            bc.push_back({OpCode::OP_ADD, 0, 0.0});
            return true;
        case TokenType::MINUS:
            bc.push_back({OpCode::OP_SUB, 0, 0.0});
            return true;
        case TokenType::STAR:
            bc.push_back({OpCode::OP_MUL, 0, 0.0});
            return true;
        case TokenType::SLASH:
            bc.push_back({OpCode::OP_DIV, 0, 0.0});
            return true;
        case TokenType::CARET:
            bc.push_back({OpCode::OP_POW, 0, 0.0});
            return true;
        case TokenType::UNARY_MINUS:
            bc.push_back({OpCode::OP_NEG, 0, 0.0});
            return true;
        case TokenType::IDENT: {
            OpCode fn_op;
            if (is_function_name(op_tok.text, fn_op)) {
                bc.push_back({fn_op, 0, 0.0});
                return true;
            }
            if (is_derived_function(op_tok.text)) {
                emit_derived_function(op_tok.text, bc);
                return true;
            }
            return false;
        }
        default:
            return false;
    }
}

void fold_constants(std::vector<Instruction>& bc) {
    std::vector<Instruction> opt;
    opt.reserve(bc.size());

    for (const auto& inst : bc) {
        if (inst.op == OpCode::OP_NEG && !opt.empty() && opt.back().op == OpCode::OP_PUSH_CONST) {
            opt.back().imm = -opt.back().imm;
            continue;
        }

        if ((inst.op == OpCode::OP_ADD || inst.op == OpCode::OP_SUB ||
             inst.op == OpCode::OP_MUL || inst.op == OpCode::OP_DIV ||
             inst.op == OpCode::OP_POW) &&
            opt.size() >= 2 &&
            opt[opt.size() - 2].op == OpCode::OP_PUSH_CONST &&
            opt[opt.size() - 1].op == OpCode::OP_PUSH_CONST) {
            double a = opt[opt.size() - 2].imm;
            double b = opt[opt.size() - 1].imm;
            double r = 0.0;
            switch (inst.op) {
                case OpCode::OP_ADD: r = a + b; break;
                case OpCode::OP_SUB: r = a - b; break;
                case OpCode::OP_MUL: r = a * b; break;
                case OpCode::OP_DIV: r = a / b; break;
                case OpCode::OP_POW: r = std::pow(a, b); break;
                default: break;
            }
            opt.pop_back();
            opt.back().imm = r;
            continue;
        }

        opt.push_back(inst);
    }

    bc.swap(opt);
}

// The VM evaluators use fixed-size stacks and do no bounds checks of their own,
// so bytecode must be proven safe here: no underflow, never deeper than
// kMaxStackDepth, and exactly one result.
bool verify_stack(const std::vector<Instruction>& bc) {
    int depth = 0;
    for (const auto& inst : bc) {
        switch (inst.op) {
            case OpCode::OP_PUSH_CONST:
            case OpCode::OP_PUSH_X:
            case OpCode::OP_PUSH_Y:
            case OpCode::OP_PUSH_T:
            case OpCode::OP_PUSH_PARAM:
                if (++depth > kMaxStackDepth) return false;
                break;
            case OpCode::OP_ADD:
            case OpCode::OP_SUB:
            case OpCode::OP_MUL:
            case OpCode::OP_DIV:
            case OpCode::OP_POW:
                if (depth < 2) return false;
                --depth;
                break;
            default: // every other opcode is unary
                if (depth < 1) return false;
                break;
        }
    }
    return depth == 1;
}

bool compile_single_formula(
    const std::string& formula,
    std::vector<Instruction>& out_bc,
    bool& uses_x,
    bool& uses_y,
    bool& uses_t
) {
    std::vector<Token> tokens;
    if (!tokenize(formula, tokens)) {
        return false;
    }

    std::vector<Token> op_stack;
    std::vector<Instruction> bc;
    int expected_operands = 1;

    for (const auto& tok : tokens) {
        if (tok.type == TokenType::NUMBER) {
            bc.push_back({OpCode::OP_PUSH_CONST, 0, tok.number_val});
            expected_operands -= 1;
        } else if (tok.type == TokenType::IDENT) {
            if (is_function_token(tok.text)) {
                op_stack.push_back(tok);
            } else if (tok.text == "x") {
                bc.push_back({OpCode::OP_PUSH_X, 0, 0.0});
                uses_x = true;
                expected_operands -= 1;
            } else if (tok.text == "y") {
                bc.push_back({OpCode::OP_PUSH_Y, 0, 0.0});
                uses_y = true;
                expected_operands -= 1;
            } else if (tok.text == "theta" || tok.text == "t") {
                bc.push_back({OpCode::OP_PUSH_T, 0, 0.0});
                uses_t = true;
                expected_operands -= 1;
            } else if (tok.text == "pi") {
                bc.push_back({OpCode::OP_PUSH_CONST, 0, 3.14159265358979323846});
                expected_operands -= 1;
            } else if (tok.text == "tau") {
                bc.push_back({OpCode::OP_PUSH_CONST, 0, 6.28318530717958647692});
                expected_operands -= 1;
            } else if (tok.text == "e") {
                bc.push_back({OpCode::OP_PUSH_CONST, 0, 2.71828182845904523536});
                expected_operands -= 1;
            } else if (tok.text == "phi") {
                bc.push_back({OpCode::OP_PUSH_CONST, 0, 1.61803398874989484820});
                expected_operands -= 1;
            } else if (tok.text.size() == 1 && tok.text[0] >= 'a' && tok.text[0] <= 'z') {
                uint8_t idx = static_cast<uint8_t>(tok.text[0] - 'a');
                bc.push_back({OpCode::OP_PUSH_PARAM, idx, 0.0});
                expected_operands -= 1;
            } else {
                return false;
            }
        } else if (tok.type == TokenType::LPAREN) {
            op_stack.push_back(tok);
        } else if (tok.type == TokenType::RPAREN) {
            bool found_lparen = false;
            while (!op_stack.empty()) {
                Token top = op_stack.back();
                op_stack.pop_back();
                if (top.type == TokenType::LPAREN) {
                    found_lparen = true;
                    break;
                }
                if (!emit_operator(top, bc)) return false;
            }
            if (!found_lparen) return false;

            if (!op_stack.empty() && op_stack.back().type == TokenType::IDENT) {
                Token fn_tok = op_stack.back();
                op_stack.pop_back();
                if (!emit_operator(fn_tok, bc)) return false;
            }
        } else {
            if (tok.type != TokenType::UNARY_MINUS) {
                expected_operands += 1;
            }
            int p1 = precedence(tok);
            bool right_assoc = is_right_associative(tok);

            // A prefix minus has no left operand, so it must not pop anything.
            // Popping here turned 2^-x into "2 ^ x neg" and underflowed the VM stack.
            while (tok.type != TokenType::UNARY_MINUS && !op_stack.empty()) {
                const Token& top = op_stack.back();
                if (top.type == TokenType::LPAREN) break;

                bool top_is_func = (top.type == TokenType::IDENT && is_function_token(top.text));
                int p2 = precedence(top);

                if (top_is_func || p2 > p1 || (p2 == p1 && !right_assoc)) {
                    Token popped = op_stack.back();
                    op_stack.pop_back();
                    if (!emit_operator(popped, bc)) return false;
                } else {
                    break;
                }
            }
            op_stack.push_back(tok);
        }
    }

    while (!op_stack.empty()) {
        Token top = op_stack.back();
        op_stack.pop_back();
        if (top.type == TokenType::LPAREN || top.type == TokenType::RPAREN) {
            return false;
        }
        if (!emit_operator(top, bc)) return false;
    }

    if (expected_operands != 0 || bc.empty()) {
        return false;
    }

    fold_constants(bc);
    if (!verify_stack(bc)) {
        return false;
    }
    out_bc = std::move(bc);
    return true;
}

// Check if expression is a 2D vector field: "vec(P, Q)", "field(P, Q)", or "[P, Q]"
bool try_split_vector_field(const std::string& norm, std::string& out_p, std::string& out_q) {
    std::string inner;
    if (norm.rfind("vec(", 0) == 0 && norm.back() == ')') {
        inner = trim_copy(norm.substr(4, norm.size() - 5));
    } else if (norm.rfind("field(", 0) == 0 && norm.back() == ')') {
        inner = trim_copy(norm.substr(6, norm.size() - 7));
    } else if (norm.size() >= 5 && norm.front() == '[' && norm.back() == ']') {
        inner = trim_copy(norm.substr(1, norm.size() - 2));
    } else {
        return false;
    }

    int depth = 0;
    size_t comma_pos = std::string::npos;
    for (size_t i = 0; i < inner.size(); ++i) {
        char c = inner[i];
        if (c == '(' || c == '[' || c == '{') ++depth;
        else if (c == ')' || c == ']' || c == '}') --depth;
        else if (c == ',' && depth == 0) {
            if (comma_pos != std::string::npos) return false; // More than 2 components
            comma_pos = i;
        }
    }

    if (comma_pos == std::string::npos) return false;
    out_p = trim_copy(inner.substr(0, comma_pos));
    out_q = trim_copy(inner.substr(comma_pos + 1));
    return !out_p.empty() && !out_q.empty();
}

} // namespace

CompiledEquation compile_expression(int id, const std::string& expr_str) {
    CompiledEquation compiled;
    compiled.id = id;
    compiled.raw_expression = expr_str;

    std::string norm = trim_copy(normalize_math_string(expr_str));
    if (norm.empty()) {
        return compiled;
    }

    // 1. Check 2D vector field syntax: vec(P(x,y), Q(x,y)), field(P, Q), or [P, Q]
    std::string vec_p, vec_q;
    if (try_split_vector_field(norm, vec_p, vec_q)) {
        if (compile_single_formula(vec_p, compiled.bytecode, compiled.uses_x, compiled.uses_y, compiled.uses_t) &&
            compile_single_formula(vec_q, compiled.bytecode_q, compiled.uses_x, compiled.uses_y, compiled.uses_t)) {
            compiled.type = EquationType::EQ_VECTOR_FIELD;
        }
        return compiled;
    }

    EquationType target_type = EquationType::EQ_EXPLICIT_Y;
    std::string parse_target = norm;

    size_t eq_pos = norm.find('=');
    if (eq_pos != std::string::npos) {
        if (norm.find('=', eq_pos + 1) != std::string::npos) {
            return compiled;
        }
        std::string lhs = trim_copy(norm.substr(0, eq_pos));
        std::string rhs = trim_copy(norm.substr(eq_pos + 1));
        if (lhs.empty() || rhs.empty()) {
            return compiled;
        }

        if (lhs == "dy/dx" || lhs == "y'" || lhs == "dy/dt") {
            target_type = EquationType::EQ_SLOPE_FIELD;
            parse_target = rhs;
        } else if (lhs == "y" || lhs == "f(x)" || lhs == "g(x)" || lhs == "h(x)") {
            target_type = EquationType::EQ_EXPLICIT_Y;
            parse_target = rhs;
        } else if (lhs == "r" || lhs == "r(theta)") {
            target_type = EquationType::EQ_POLAR;
            parse_target = rhs;
        } else {
            target_type = EquationType::EQ_IMPLICIT;
            parse_target = "(" + lhs + ")-(" + rhs + ")";
        }
    }

    if (!compile_single_formula(
            parse_target,
            compiled.bytecode,
            compiled.uses_x,
            compiled.uses_y,
            compiled.uses_t
        )) {
        return compiled;
    }

    // If user wrote "y = x + y" (y on RHS too), promote to implicit F(x, y) = y - (RHS) = 0
    if (target_type == EquationType::EQ_EXPLICIT_Y && compiled.uses_y) {
        if (eq_pos != std::string::npos) {
            std::string lhs = trim_copy(norm.substr(0, eq_pos));
            std::string rhs = trim_copy(norm.substr(eq_pos + 1));
            std::string imp_formula = "(" + lhs + ")-(" + rhs + ")";
            compiled.bytecode.clear();
            if (!compile_single_formula(
                    imp_formula,
                    compiled.bytecode,
                    compiled.uses_x,
                    compiled.uses_y,
                    compiled.uses_t
                )) {
                return compiled;
            }
            target_type = EquationType::EQ_IMPLICIT;
        } else {
            target_type = EquationType::EQ_IMPLICIT;
        }
    }

    if (target_type == EquationType::EQ_EXPLICIT_Y && compiled.uses_t && !compiled.uses_x) {
        target_type = EquationType::EQ_POLAR;
    }

    compiled.type = target_type;
    return compiled;
}

} // namespace eigenplot
