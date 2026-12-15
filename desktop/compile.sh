#!/bin/sh
set -eu
cd "$(dirname "$0")"
Z=${ZIG:-zig}
for arch in aarch64 x86_64; do
$Z cc -target $arch-macos -Os -s launch.c -o $arch
done
$Z cc -target x86_64-windows-gnu -Os -s -Wl,--subsystem,windows launch.c -lshell32 -luser32 -o HaintPDF.exe
python3 universal.py
file x86_64 aarch64 HaintPDF.exe
