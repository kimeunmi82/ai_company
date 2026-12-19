#!/bin/sh
set -eu
umask 077
mkdir -p .local
if [ ! -x .local/agenda-reader ] || [ worker/calendar-reader.m -nt .local/agenda-reader ] || [ worker/calendar-info.plist -nt .local/agenda-reader ]; then
 tmp=".local/agenda-reader.$$"
 trap 'rm -f "$tmp"' EXIT
 clang -fobjc-arc -fblocks -framework Foundation -framework EventKit -Wl,-sectcreate,__TEXT,__info_plist,worker/calendar-info.plist worker/calendar-reader.m -o "$tmp"
 mv "$tmp" .local/agenda-reader
fi
