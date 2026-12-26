#!/usr/bin/env python3
"""Read-only APK manifest audit. Does not verify signing or authorize publication."""
import hashlib
import json
import struct
import sys
import zipfile
from pathlib import Path

path = Path(sys.argv[1] if len(sys.argv) > 1 else 'mobile/artifacts/quarantine/garciloga-1.2.0.apk')
raw = path.read_bytes()
with zipfile.ZipFile(path) as archive:
    data = archive.read('AndroidManifest.xml')
strings, fields, pos = [], {}, 8

def length(offset, utf8):
    value = data[offset] if utf8 else struct.unpack_from('<H', data, offset)[0]
    offset += 1 if utf8 else 2
    mask = 128 if utf8 else 32768
    if value & mask:
        following = data[offset] if utf8 else struct.unpack_from('<H', data, offset)[0]
        offset += 1 if utf8 else 2
        value = ((value & (mask-1)) << (8 if utf8 else 16)) | following
    return value, offset

while pos < len(data):
    kind, header, size = struct.unpack_from('<HHI', data, pos)
    if size < 8 or pos + size > len(data):
        raise ValueError('INVALID_MANIFEST_CHUNK')
    if kind == 1:
        count, _, flags, start, _ = struct.unpack_from('<IIIII', data, pos+8)
        utf8 = bool(flags & 256)
        for i in range(count):
            offset = pos + start + struct.unpack_from('<I', data, pos+header+4*i)[0]
            count_bytes, offset = length(offset, utf8)
            if utf8:
                count_bytes, offset = length(offset, True)
            else:
                count_bytes *= 2
            strings.append(data[offset:offset+count_bytes].decode('utf8' if utf8 else 'utf-16le'))
    elif kind == 0x102:
        _, name, attr_start, attr_size, attr_count = struct.unpack_from('<IIHHH', data, pos+16)
        for i in range(attr_count):
            at = pos+16+attr_start+i*attr_size
            _, key, _, _, _, value_type, value = struct.unpack_from('<IIIHBBI', data, at)
            key = strings[key]
            if key in ('minSdkVersion', 'targetSdkVersion', 'versionName', 'debuggable'):
                if key in fields:
                    raise ValueError('DUPLICATE_MANIFEST_FIELD')
                fields[key] = strings[value] if value_type == 3 else value
    pos += size
if not all(key in fields for key in ('minSdkVersion', 'targetSdkVersion', 'versionName')):
    raise ValueError('INCOMPLETE_MANIFEST')
debuggable = bool(fields.get('debuggable', 0))
print(json.dumps({'artifact': str(path), 'sha256': hashlib.sha256(raw).hexdigest(),
    'sizeBytes': len(raw), 'manifest': fields, 'debuggable': debuggable,
    'distributionAllowed': False, 'signatureVerification': 'NOT_RUN',
    'reason': 'DEBUG_ARTIFACT_QUARANTINED' if debuggable else 'HUMAN_APPROVAL_AND_SIGNING_VERIFICATION_REQUIRED'}, indent=2))
