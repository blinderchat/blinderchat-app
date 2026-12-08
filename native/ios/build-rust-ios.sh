#!/bin/bash
# Compila el módulo de cifrado (Rust) para iPhone y simulador y crea
# native/ios/BlinderE2eeCore.xcframework, que usa el pod BlinderNative.
set -euo pipefail
cd "$(dirname "$0")"
IOS_DIR="$(pwd)"
CRATE="$IOS_DIR/../e2ee"

if ! command -v cargo >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
fi
source "$HOME/.cargo/env" 2>/dev/null || true
rustup target add aarch64-apple-ios aarch64-apple-ios-sim

export IPHONEOS_DEPLOYMENT_TARGET=13.0
cd "$CRATE"
cargo build --release --locked --lib --target aarch64-apple-ios
cargo build --release --locked --lib --target aarch64-apple-ios-sim

LIB=libblinderchat_e2ee_native.a
rm -rf "$IOS_DIR/BlinderE2eeCore.xcframework"
xcodebuild -create-xcframework \
  -library "target/aarch64-apple-ios/release/$LIB" \
  -library "target/aarch64-apple-ios-sim/release/$LIB" \
  -output "$IOS_DIR/BlinderE2eeCore.xcframework"
ls -la "$IOS_DIR/BlinderE2eeCore.xcframework"
