#!/usr/bin/env bash
# usage: par-test.sh <tree> <outdir> <jobs> <glob...>   One node process per test file, largest known duration first.
set -u
tree=$1; out=$2; jobs=$3; shift 3
mkdir -p "$out"; rm -f "$out"/*.log "$out"/times.tsv
export out
cd "$tree" || exit 2
ls "$@" | while read -r f; do
  t=$(awk -F'\t' -v f="$f" '$3==f{print $1}' "$(dirname "$0")/known.tsv" 2>/dev/null | tail -1); echo "${t:-0} $f"
done | sort -rn | cut -d' ' -f2 | xargs -P "$jobs" -I{} bash -c '
  f={}; l="$out/$(echo $f | tr / _).log"; a=$(date +%s%N)
  node --test --test-reporter=spec "$f" > "$l" 2>&1; c=$?
  printf "%d\t%d\t%s\n" $(( ($(date +%s%N)-a)/1000000 )) $c "$f" >> "$out/times.tsv"'
echo "files $(wc -l < $out/times.tsv) failed $(awk -F'\t' '$2!=0' $out/times.tsv | wc -l)"
awk -F'\t' '$2!=0{print "FAIL "$3}' $out/times.tsv
