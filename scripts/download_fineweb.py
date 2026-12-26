"""Download shards of karpathy/fineweb-edu-100b-shuffle (ODC-By 1.0) into
$NANOCHAT_BASE_DIR/base_data/ so vendor/nanochat/nanochat/dataset.py uses
FineWeb-Edu instead of ClimbMix (whose upstream Nemotron-ClimbMix is CC BY-NC 4.0).

No edits to vendor/nanochat are required: list_parquet_files() automatically
falls back to $NANOCHAT_BASE_DIR/base_data/ when base_data_climbmix/ is absent.
"""

import argparse
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE_URL = "https://huggingface.co/datasets/karpathy/fineweb-edu-100b-shuffle/resolve/main"
VAL_SHARD_INDEX = 1822  # pinned last shard (1,823 total: 00000..01822)


def shard_name(idx: int) -> str:
    return f"shard_{idx:05d}.parquet"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def download_shard(idx: int, out_dir: Path, max_attempts: int = 5) -> dict:
    name = shard_name(idx)
    dest = out_dir / name
    url = f"{BASE_URL}/{name}"
    if dest.exists() and dest.stat().st_size > 0:
        print(f"[skip] {name} ({dest.stat().st_size / 1e6:.1f} MB)")
        return {"shard": name, "url": url, "bytes": dest.stat().st_size, "sha256": sha256_file(dest)}

    tmp = out_dir / f"{name}.tmp"
    for attempt in range(1, max_attempts + 1):
        try:
            print(f"[download] {name} (attempt {attempt}/{max_attempts}) ...")
            req = urllib.request.Request(url, headers={"User-Agent": "shipment-ai/0.1"})
            with urllib.request.urlopen(req, timeout=60) as resp, tmp.open("wb") as f:
                while True:
                    chunk = resp.read(1024 * 1024)
                    if not chunk:
                        break
                    f.write(chunk)
            os.replace(tmp, dest)
            size = dest.stat().st_size
            digest = sha256_file(dest)
            print(f"[ok] {name} ({size / 1e6:.1f} MB, sha256={digest[:16]}...)")
            return {"shard": name, "url": url, "bytes": size, "sha256": digest}
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            print(f"[warn] {name} attempt {attempt} failed: {exc}", file=sys.stderr)
            if tmp.exists():
                tmp.unlink(missing_ok=True)
            if attempt == max_attempts:
                raise
            time.sleep(2 ** attempt)
    raise RuntimeError(f"Unreachable: failed to download {name}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Download FineWeb-Edu 100B shuffle shards (ODC-By 1.0)")
    parser.add_argument("-n", "--num-train-shards", type=int, default=2, help="Number of train shards starting at 0")
    parser.add_argument("--out-dir", type=str, default="", help="Override target dir (default: $NANOCHAT_BASE_DIR/base_data)")
    args = parser.parse_args()

    if args.num_train_shards < 1 or args.num_train_shards >= VAL_SHARD_INDEX:
        raise ValueError(f"num-train-shards must be in [1, {VAL_SHARD_INDEX - 1}]")

    base_dir = os.environ.get("NANOCHAT_BASE_DIR") or str(Path.home() / ".cache" / "nanochat")
    out_dir = Path(args.out_dir) if args.out_dir else Path(base_dir) / "base_data"
    out_dir.mkdir(parents=True, exist_ok=True)

    # Guard against accidental ClimbMix fallback mismatch
    climbmix_dir = Path(base_dir) / "base_data_climbmix"
    if climbmix_dir.exists() and any(climbmix_dir.glob("*.parquet")):
        raise RuntimeError(f"Refusing to mix datasets: {climbmix_dir} contains ClimbMix parquet files.")

    ids = list(range(args.num_train_shards)) + [VAL_SHARD_INDEX]
    manifest = {
        "repo_id": "karpathy/fineweb-edu-100b-shuffle",
        "license": "ODC-By-1.0",
        "val_shard": shard_name(VAL_SHARD_INDEX),
        "shards": [],
    }
    for idx in ids:
        manifest["shards"].append(download_shard(idx, out_dir))

    manifest_path = out_dir / "manifest_fineweb_edu.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"[done] Wrote {manifest_path} ({len(manifest['shards'])} shards)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
