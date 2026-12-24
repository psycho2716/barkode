"""Drives the passenger app on an emulator and saves a screenshot of every step.

Runs from a checkout of pierridotite/mobile-agent-testers (argv[1]): its screen.py takes each
screenshot and element tree and reports crashes. Edit the steps at the bottom
to test the screens a change touches. Usage: python3 journey.py <testers dir> <results dir>
"""
import base64
import io
import os
import re
import shlex
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image

TESTERS, OUT = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
APP = "ph.barkode.app"
step = 0
problems = []


def adb(*args):
    return subprocess.run(["adb", *args], capture_output=True, timeout=60).stdout.decode("utf-8", "replace")


def nodes():
    adb("shell", "uiautomator", "dump", "/data/local/tmp/j.xml")
    xml = adb("exec-out", "cat", "/data/local/tmp/j.xml")
    try:
        return list(ET.fromstring(xml[xml.index("<") :]).iter("node"))
    except (ValueError, ET.ParseError):
        return []


def find(pattern, field=False):
    for n in nodes():
        if field and not n.get("class", "").endswith("EditText"):
            continue
        for key in ("text", "content-desc", "hint"):
            if re.search(pattern, n.get(key) or ""):
                x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", n.get("bounds")))
                if x2 > x1 and y2 > y1:
                    return (x1 + x2) // 2, (y1 + y2) // 2
    return None


def wait(pattern, seconds=30, field=False, scroll=False):
    end = time.time() + seconds
    while True:
        at = find(pattern, field)
        if at or time.time() > end:
            return at
        if scroll:
            adb("shell", "input", "swipe", "540", "1500", "540", "700", "300")
        time.sleep(1)


def print_screen():
    """Artifacts can't be downloaded from everywhere the log can, so put a small screenshot in the log."""
    png = subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=60).stdout
    image = Image.open(io.BytesIO(png)).convert("RGB")
    image.thumbnail((360, 800))
    small = io.BytesIO()
    image.save(small, "JPEG", quality=50)
    print("screenshot-base64:", base64.b64encode(small.getvalue()).decode(), flush=True)


def shot(name):
    global step
    step += 1
    time.sleep(2)
    print(f"\n=== {step:02d} {name}", flush=True)
    done = subprocess.run(
        ["python3", str(TESTERS / "scripts/android/screen.py"), str(OUT), f"{step:02d}"],
        capture_output=True, text=True, timeout=120,
    )
    print(done.stdout + done.stderr, flush=True)
    print_screen()
    # a busy runner makes Google's own services and keyboard "not respond": not the app's errors
    errors = done.stdout.partition("ERRORS SINCE LAST SCREENSHOT:\n")[2].split("\n\n")[0].splitlines()
    if any(line.strip() and "ANR in com.google.android." not in line for line in errors):
        problems.append(f"step {step:02d} {name}: errors in logcat")


def diagnose():
    """What a screenshot would show, as text in the log: the widgets on screen and the app's own messages."""
    print("widgets:", sorted({n.get("class", "").split(".")[-1] for n in nodes()}))
    lines = adb("logcat", "-d", "ReactNativeJS:V", "ReactNative:W", "*:S").splitlines()
    print("app log:", *lines[-30:], sep="\n  ")
    # which requests reached the throwaway database (Kong's access log), without headers or query values
    log = subprocess.run("docker logs --since 4m supabase_kong_barkode 2>&1", shell=True, capture_output=True, text=True, timeout=60).stdout
    seen = [f"{m[0]} {m[1]} -> {m[2]}" for m in re.findall(r'"(GET|POST|HEAD|PATCH) (/[^ ?"]*)[^"]*" (\d{3})', log)]
    print("requests:", *seen[-40:], sep="\n  ")
    print_screen()


def fail(message):
    problems.append(message)
    diagnose()
    shot("failed here")
    finish()


def tap(pattern, **kw):
    at = wait(pattern, **kw)
    if not at:
        fail(f"not on screen: {pattern}")
    adb("shell", "input", "tap", str(at[0]), str(at[1]))
    time.sleep(1.5)


def see(pattern, name, seconds=45):
    if not wait(pattern, seconds):
        fail(f"{name}: expected {pattern}")
    shot(name)


def back_if_keyboard():
    if "mInputShown=true" in adb("shell", "dumpsys", "input_method"):
        adb("shell", "input", "keyevent", "KEYCODE_BACK")
        time.sleep(1)


def typed(text):
    """Is `text` in some field? A password shows as dots, and the birth date gains dashes."""
    for n in nodes():
        if n.get("class", "").endswith("EditText"):
            value = n.get("text") or ""
            if value.replace("-", "") == text.replace("-", "") or (n.get("password") == "true" and len(value) == len(text)):
                return True
    return False


def type_text(text):
    """A few characters at a time: in one go, a busy emulator loses the end of the text."""
    for i in range(0, len(text), 4):
        adb("shell", "input", "text", shlex.quote(text[i : i + 4].replace(" ", "%s")))
        time.sleep(0.4)


def fill(label, text):
    back_if_keyboard()
    at = wait(label, field=True, scroll=True)
    if not at:
        fail(f"not on screen: {label}")
    # a slow emulator drops keystrokes: check the field, and type again if some are missing
    for attempt in range(3):
        adb("shell", "input", "tap", str(at[0]), str(at[1]))
        time.sleep(1.5)
        # clear first: a field can come pre-filled (the first traveler gets the account holder's name)
        adb("shell", "input", "keyevent", "KEYCODE_MOVE_END", *["KEYCODE_DEL"] * 60)
        type_text(text)
        time.sleep(1)
        ok = typed(text)
        back_if_keyboard()
        if ok:
            return
        held = [n.get("text") for n in nodes() if n.get("class", "").endswith("EditText") and n.get("password") != "true"]
        print(f"retyping {label}: the fields hold {held}", flush=True)
    fail(f"could not type into {label}")


def finish():
    text = "\n".join(problems) or "No problems found by the script. Look at the screenshots."
    (OUT / "problems.txt").write_text(text + "\n")
    print("\n" + text)
    sys.exit(1 if problems else 0)


OUT.mkdir(parents=True, exist_ok=True)
adb("logcat", "-c")
adb("shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1")

see(r"^Sign in$", "sign-in", 90)
fill(r"^Email", os.environ["TEST_EMAIL"])
fill(r"^Password", os.environ["TEST_PASSWORD"])
tap(r"^Sign in$", scroll=True)
# the title and the button share the text: the button is the lower one, so try again if still here
if not wait(r"^Book a ferry$", 20):
    buttons = [n for n in nodes() if n.get("content-desc") == "Sign in" and n.get("clickable") == "true"]
    if buttons:
        x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", buttons[-1].get("bounds")))
        adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))
if not wait(r"^Book a ferry$", 60):
    # not fail(): that stops the run, and the restart below is the point
    problems.append("schedule after sign-in: still loading after 60 s")
    diagnose()
    shot("still loading after sign-in")
    # does a restart with the saved session load it? (tells a sign-in problem from a loading problem)
    adb("shell", "am", "force-stop", APP)
    adb("shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1")
see(r"^Book a ferry$", "schedule", 60)

if not find(r"Batangas City, Batangas"):
    tap(r"^Location:")
    shot("location chooser")
    tap(r"^Use my location$")
    if not wait(r"Batangas City, Batangas", 40):
        shot("GPS detection did not pick Batangas City")
        problems.append("the phone's location did not pick Batangas City")
        fill(r"^Search", "Batang")  # part of the name, so the tap cannot land on the box itself
        tap(r"^Batangas$")
        fill(r"^Search", "Batangas Cit")
        tap(r"^Batangas City$")
see(r"Batangas City, Batangas", "schedule for Batangas City")

tap(r"^Travelers$")
shot("travelers, empty")
tap(r"^Add a traveler$", scroll=True)
fill(r"^Full name", "Test Traveler")
fill(r"^Birth date", "19900115")
fill(r"^Address", "Batangas City")
fill(r"^Mobile number", "09171234567")
shot("traveler form filled")
tap(r"^Save$", scroll=True)
see(r"Test Traveler", "traveler saved")

tap(r"^Book$")
tap(r"seats left\. Reserve\.$", scroll=True)
see(r"Who is travelling", "reserve screen")
tap(r"^Test Traveler, not travelling$", scroll=True)
see(r"Test Traveler, travelling$", "traveler selected")
if not wait(r"^Reserve$", 20, scroll=True):
    fail("no Reserve button")
shot("total before reserving")
tap(r"^Reserve$")
see(r"Boarding pass", "reservation with QR code", 60)
if not wait(r"^Reservation QR code$", 15, scroll=True):
    problems.append("the reservation has no QR code on screen")
shot("QR code")

adb("shell", "input", "keyevent", "KEYCODE_BACK")
tap(r"^My trips$")
shot("my trips")
tap(r"^Profile$")
shot("profile")
finish()
