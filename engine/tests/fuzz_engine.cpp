// libFuzzer target: any expression string must compile, sample and analyse
// without memory errors or undefined behaviour. Run with ./engine/test.sh fuzz
#include <cstddef>
#include <cstdint>
#include <string>

extern "C" {
void engine_init();
int engine_compile_equation(int, const char*);
int engine_sample_equation(int, double, double, double, double, float, float);
int engine_compute_features(int, double, double, double, double, float, float);
int engine_compute_intersections(int, int, double, double, double, double, float, float);
}

extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
    const std::string expr(reinterpret_cast<const char*>(data), size);
    engine_init();
    engine_compile_equation(2, "x");
    if (engine_compile_equation(1, expr.c_str()) == 0) return 0;

    engine_sample_equation(1, -10, 10, -10, 10, 320, 240);
    engine_compute_features(1, -10, 10, -10, 10, 320, 240);
    engine_compute_intersections(1, 2, -10, 10, -10, 10, 320, 240);
    return 0;
}
