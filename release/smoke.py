"""Offline smoke check on a fresh emulator with the final signed APK."""
from pathlib import Path
import re
import sys
import subprocess
from time import sleep
import xml.etree.ElementTree as ET

def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=30)

shots = Path("shots")
shots.mkdir(exist_ok=True)

def screen(name):
    sleep(2)
    (shots/f"{name}.png").write_bytes(adb("exec-out","screencap","-p"))
    assert adb("shell","pidof","id.formlab.mobile").strip()

def read_tree():
    adb("shell","uiautomator","dump","/sdcard/view.xml")
    xml = adb("exec-out","cat","/sdcard/view.xml")
    (shots/"tree.xml").write_bytes(xml)
    root = ET.fromstring(xml)
    if any(el.get("text","").startswith("Pixel Launcher isn") for el in root.iter("node")):
        wait = root.find(".//node[@resource-id='android:id/aerr_wait']")
        if wait is not None:
            x,y,x2,y2 = map(int,re.findall("[0-9]+",wait.get("bounds")))
            adb("shell","input","tap",str((x+x2)//2),str((y+y2)//2))
        else:
            adb("shell","input","keyevent","KEYCODE_BACK")
        sleep(2)
        return None
    return root

def require_text(label):
    # Launcher dialogs occasionally obscure the emulator. Never accept a
    # screenshot or stale dump as proof of a successful data migration.
    for _ in range(8):
        try:
            root=read_tree()
            if root is not None and any(label in n.get("text","") for n in root.iter("node")):
                return
        except (ET.ParseError,subprocess.SubprocessError):
            pass
        sleep(1)
    screen("missing-text")
    raise AssertionError("Expected text: "+label)

def tap(label):
    for _ in range(9):
        try:
            root=read_tree()
            if root is None:
                continue
            for el in root.iter("node"):
                if label in (el.get("text"),el.get("content-desc")):
                    x,y,x2,y2 = map(int,re.findall("[0-9]+",el.get("bounds")))
                    if (x2==x or y2==y) and label=="Mulai latihan":
                        break
                    if x2>x and y2>y:
                        adb("shell","input","tap",str((x+x2)//2),str((y+y2)//2))
                        return
        except (ET.ParseError,subprocess.SubprocessError):
            pass
        if label=="Mulai latihan":
            if b"mInputShown=true" in adb("shell","dumpsys","input_method"):
                adb("shell","input","keyevent","KEYCODE_BACK")
                sleep(1)
            adb("shell","input","swipe","550","1075","550","310","430")
            screen("scrolled")
        if label=="Lihat laporan":
            adb("shell","input","swipe","480","1900","480","1270","500")
            screen("summary")
        sleep(1)
    screen("failure")
    raise RuntimeError("Control not found: "+label)

def training():
    tap("Program")
    screen("program")
    tap("Atur program")
    screen("schedule")
    tap("Simpan program")
    sleep(1)
    tap("Progres")
    screen("progress")
    tap("7 hari")
    sleep(1)
    tap("Studio")
    sleep(1)

if adb("shell","getprop","ro.build.version.sdk").strip()==b"26":
    adb("root")
    adb("wait-for-device")
    adb("shell","svc","wifi","disable")
    adb("shell","svc","data","disable")
    adb("unroot")
    adb("wait-for-device")
    adb("install","-g",sys.argv[1])
    adb("shell","am","start","-W","-n","id.formlab.mobile/id.formlab.app.MainActivity")
    sleep(10)
    screen("studio")
    training()
    tap("Mulai kamera")
    screen("setup")
    if b"mInputShown=true" in adb("shell","dumpsys","input_method"):
        adb("shell","input","keyevent","KEYCODE_BACK")
        sleep(1)
    adb("shell","input","swipe","550","1075","550","310","430")
    screen("ready")
    tap("Mulai latihan")
    tap("Setuju dan lanjut")
    sleep(12)
    screen("camera")
    tap("Selesai")
    sleep(3)
    tap("Riwayat")
    screen("history")
    print("Android 8.0 signed release offline camera and history OK")
    raise SystemExit(0)

adb("install","-g","prior.apk")
adb("shell","am","start","-W","-n","id.formlab.mobile/id.formlab.app.MainActivity")
sleep(9)
tap("Simpan")
sleep(3)
tap("Riwayat")
screen("prior")
adb("shell","am","force-stop","id.formlab.mobile")
adb("install","-r","-g",sys.argv[1])
adb("shell","svc","wifi","disable")
adb("shell","svc","data","disable")
adb("shell","am","start","-W","-n","id.formlab.mobile/id.formlab.app.MainActivity")
sleep(7)
screen("studio")
training()
tap("Riwayat")
require_text("19 rep · A")
screen("upgraded")
tap("Studio")
sleep(1)
tap("Mulai kamera")
sleep(1)
screen("setup")
tap("Mulai latihan")
tap("Batal")
tap("Mulai latihan")
tap("Setuju dan lanjut")
sleep(10)
screen("camera")
tap("Selesai")
sleep(2)
screen("review")
tap("Riwayat")
screen("history")
tap("Video contoh")
sleep(2)
tap("Profil")
screen("profile")
tap("Tutup")
tap("Panduan")
screen("guide")
tap("Tutup")
sleep(2)
adb("shell","input","swipe","540","1830","540","970","500")
screen("summary")
tap("Lihat laporan")
require_text("Analisis set")
screen("report")
tap("Tutup")
sleep(2)
adb("shell","input","swipe","540","1790","540","810","400")
screen("reps")
print("Signed APK offline start, CameraX, stop and history OK")
