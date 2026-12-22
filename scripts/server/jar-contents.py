"""jar 안의 앱 코드·라이브러리 지문과 DB 변경 파일 이름. 맥과 서버에서 같은 것을 돌려 견줌
파일 전체의 해시는 빌드한 시각이 섞여 같은 코드도 달라짐
"""
import hashlib
import sys
import zipfile

CLASSES = "BOOT-INF/classes/"
LIBS = "BOOT-INF/lib/"

with zipfile.ZipFile(sys.argv[1]) as jar:
    files = [f for f in jar.infolist() if f.filename.startswith((CLASSES, LIBS)) and not f.is_dir()]

lines = sorted(f"{f.filename} {f.CRC if f.filename.startswith(CLASSES) else ''}" for f in files)
print(hashlib.sha256("\n".join(lines).encode()).hexdigest())
for name in sorted(f.filename for f in files if "/db/migration/" in f.filename):
    print(name.rsplit("/", 1)[1])
