#!/usr/bin/env python3
"""Send private local progress records for a command that you explicitly run."""
import argparse
import json
import os
import re
import selectors
import subprocess
import sys
import tempfile
import time
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "Living Data"
CATALOG = json.loads((ROOT / "living-catalog.json").read_text())
LABELS = dict(download="Download", finder="File transfer", brew="Homebrew", docker="Docker",
              ollama="Ollama", git="Git", pip="Python packages", npm="npm", zip="Archive",
              video="Video conversion", convert="File conversion", heic="HEIC conversion", compile="Compilation")
NOTICE_KEYS = ("plug", "unplug", "full", "low", "bt", "btoff", "drive", "eject",
               "network", "offline", "online", "shot", "download", "unlock", "display")


def clock():
    return int(time.time() * 1000)


def install_record(path, record):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    handle, draft = tempfile.mkstemp(dir=path.parent, prefix=".new-")
    try:
        with os.fdopen(handle, "w") as stream:
            json.dump(record, stream, ensure_ascii=False)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(draft, path)
    finally:
        Path(draft).unlink(missing_ok=True)


def clear_stale_task_records(current):
    old = time.time() - 300
    for path in current.iterdir():
        if re.fullmatch(r"[0-9a-f]{32}\.json", path.name):
            try:
                if path.lstat().st_mtime < old:
                    path.unlink(missing_ok=True)
            except FileNotFoundError:
                continue


def observe(kind, line):
    """Return real progress for a supported stage and discard its original output."""
    line = re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", line)
    if kind == "git":
        match = re.search(r"(Receiving objects|Resolving deltas|Counting objects|Compressing objects|Writing objects):\s*(\d{1,3})%", line)
        if match:
            detail = match[1].replace(" objects", "")
            return min(100, int(match[2])), detail
    if kind == "ollama":
        match = re.search(r"pulling\s+[0-9a-f]{6,}\s*:\s*(\d{1,3})%", line)
        if match:
            return min(100, int(match[1])), "Current layer"
    if kind == "docker":
        match = re.search(r"(Downloading|Extracting).*?([\d.]+)\s*(kB|KB|MB|GB|B)\s*/\s*([\d.]+)\s*(kB|KB|MB|GB|B)", line)
        if match:
            units = {"B": 1, "KB": 1e3, "MB": 1e6, "GB": 1e9}
            first = float(match[2]) * units[match[3].upper()]
            total = float(match[4]) * units[match[5].upper()]
            if total > 0:
                return min(100, 100 * first / total), match[1] + " layer"
    if kind == "download":
        match = re.fullmatch(r"\s*(\d{1,3})(?:\.\d+)?%\s*", line)
        if match and int(match[1]) <= 100:
            return int(match[1]), ""
    return None


def run_task(kind, command, sample=False):
    start = clock()
    identifier = uuid.uuid4().hex
    record = dict(id=identifier, kind=kind, title=LABELS[kind], status="active", started=start)
    folder = DATA / "Tasks"
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    clear_stale_task_records(folder)
    path = folder / (identifier + ".json")
    last_write = 0
    code = 1

    def publish(force=False):
        nonlocal last_write
        now = clock()
        if force or now - last_write >= 2200:
            record["at"] = now
            try:
                install_record(path, record)
            except OSError as error:
                if last_write == 0:
                    print(f"Touch Bar progress unavailable: {error.strerror}", file=sys.stderr)
            last_write = now

    publish(True)
    try:
        if sample:
            for i in range(13):
                record.update(percent=round(i / 12 * 100), detail="Test progress")
                publish(True)
                time.sleep(0.55)
            code = 0
        else:
            # Only this explicitly launched command's stderr is examined. Its stdout and stdin stay attached.
            with subprocess.Popen(command, stderr=subprocess.PIPE) as child, selectors.DefaultSelector() as watcher:
                watcher.register(child.stderr, selectors.EVENT_READ)
                trailing = b""
                while watcher.get_map():
                    publish()
                    for key, event in watcher.select(timeout=0.5):
                        chunk = os.read(key.fd, 16384)
                        if not chunk:
                            watcher.unregister(key.fileobj)
                            continue
                        sys.stderr.buffer.write(chunk)
                        sys.stderr.buffer.flush()
                        lines = re.split(rb"[\r\n]+", trailing + chunk)
                        trailing = lines.pop()[-4096:]
                        for line in lines:
                            result = observe(kind, line.decode(errors="replace"))
                            if result:
                                record.update(percent=result[0], detail=result[1])
                code = child.wait()
    except KeyboardInterrupt:
        code = 130
    except FileNotFoundError:
        print("Command could not be started", file=sys.stderr)
        code = 127
    finally:
        record.pop("percent", None)
        record.pop("detail", None)
        record.update(status="success" if code == 0 else "cancel" if code in (130, -2, -15) else "failure",
                      exit=code)
        publish(True)
    return code if code >= 0 else 128 - code


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="mode", required=True)
    run = sub.add_parser("run")
    run.add_argument("kind", choices=LABELS)
    run.add_argument("command", nargs=argparse.REMAINDER)
    sample = sub.add_parser("sample")
    sample.add_argument("kind", choices=LABELS)
    preview = sub.add_parser("preview")
    preview.add_argument("kind", choices=("egg", "notice"))
    preview.add_argument("item")
    options = parser.parse_args()
    if options.mode == "preview":
        keys = [row[0] for row in CATALOG["rare"]] + CATALOG["seasonal"] if options.kind == "egg" else NOTICE_KEYS
        if options.item == "list":
            print("\n".join(keys))
            return 0
        if options.item not in keys:
            parser.error("unknown preview ID. Use the list option to see IDs.")
        install_record(DATA / "preview.json",
                       dict(id=uuid.uuid4().hex, kind=options.kind, item=options.item, at=clock()))
        return 0
    if options.mode == "sample":
        return run_task(options.kind, [], sample=True)
    command = options.command
    if command and command[0] == "--":
        command = command[1:]
    if not command:
        parser.error("supply the command to run after --")
    return run_task(options.kind, command)


if __name__ == "__main__":
    sys.exit(main())
