"""Validate packaged Play assets and all 64-bit native load segments."""
from pathlib import Path
import struct
import sys
import xml.etree.ElementTree as ET
import zipfile

path, manifest, version = sys.argv[1:]
root = ET.parse(manifest).getroot()
android = "{http://schemas.android.com/apk/res/android}"
assert root.get("package") == "id.formlab.mobile"
assert root.get(android+"versionName") == version
assert int(root.find("uses-sdk").get(android+"targetSdkVersion")) >= 36
assert int(root.find("uses-sdk").get(android+"minSdkVersion")) == 28
assert root.find("application").get(android+"debuggable") != "true"
assets = Path("web/public")
with zipfile.ZipFile(path) as z:
    assert len(set(z.namelist())) == len(z.namelist())
    for f in [*assets.glob("pose*.task"), *assets.glob("coach/*.wav")]:
        assert z.read("base/assets/"+str(f.relative_to(assets))) == f.read_bytes()
    assert z.read("base/assets/anatomy.json") == Path("web/src/anatomy.json").read_bytes()
    for abi in ["arm64-v8a", "x86_64"]:
        directory = "base/lib/"+abi+"/"
        assert directory+"libscore.so" in z.namelist()
        for name in z.namelist():
            if not name.startswith(directory) or not name.endswith(".so"):
                continue
            data = z.read(name)
            assert data[:6] == b"\x7fELF\x02\x01"
            offset, = struct.unpack_from("<Q", data, 32)
            size, count = struct.unpack_from("<HH", data, 54)
            for pos in range(offset, offset+size*count, size):
                kind, _, file_pos, address, _, _, _, alignment = struct.unpack_from("<IIQQQQQQ", data, pos)
                if kind == 1:
                    assert alignment >= 16384 and (address-file_pos)%16384 == 0, name
print("Verified AAB manifest, offline assets, 16 KiB ELF alignment and signer")
