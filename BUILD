load("@j2cl//build_defs:rules.bzl", "j2cl_application", "j2cl_library")
load("@rules_closure//closure:defs.bzl", "closure_js_library")

# Each variant is a SparseMap with the same API under variants/<name>/. Each gets its own bundle,
# compiled as Docs compiles kix_core: J2CL, then the Closure Compiler in ADVANCED mode to ES5,
# with J2CL's production defaults.
VARIANTS = [
    "original",
    "tailwalk",
    "jsmap",
    "dense",
]

j2cl_library(
    name = "js",
    srcs = glob(["java/sparsemap/js/*"]),
    deps = ["@j2cl//:jsinterop-annotations-j2cl"],
)

[j2cl_library(
    name = "sparsemap_" + v,
    srcs = ["variants/%s/sparsemap/SparseMap.java" % v],
    deps = [
        ":js",
        "@j2cl//:jsinterop-annotations-j2cl",
    ],
) for v in VARIANTS]

[j2cl_library(
    name = "bench_" + v,
    srcs = glob(["java/bench/*.java"]),
    deps = [
        ":js",
        ":sparsemap_" + v,
        "@j2cl//:jsinterop-annotations-j2cl",
    ],
) for v in VARIANTS]

[closure_js_library(
    name = "main_" + v,
    srcs = ["java/bench/main.js"],
    deps = [":bench_" + v],
) for v in VARIANTS]

# <variant>_pretty: the same compilation with readable names (node scripts/build.mjs --pretty).
[j2cl_application(
    name = v + suffix,
    closure_defines = {"bench.main.VARIANT": "'%s'" % v},
    entry_points = ["bench.main"],
    extra_production_args = [
        "--isolation_mode=IIFE",
        "--assume_function_wrapper",
    ] + extra,
    language = "ECMASCRIPT5",
    deps = [":main_" + v],
) for v in VARIANTS for (suffix, extra) in [
    ("", []),
    ("_pretty", [
        "--debug",
        "--formatting=PRETTY_PRINT",
    ]),
]]
