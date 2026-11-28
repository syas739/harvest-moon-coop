import os, sys, json, struct, hashlib
src, out = sys.argv[1], sys.argv[2]
files, blobs, off = {}, [], 0
def add(rel_dir, node):
    global off
    for name in sorted(os.listdir(os.path.join(src, rel_dir))):
        p = os.path.join(src, rel_dir, name)
        if os.path.isdir(p):
            node[name] = {'files': {}}; add(os.path.join(rel_dir, name), node[name]['files'])
        else:
            d = open(p, 'rb').read()
            h = hashlib.sha256(d).hexdigest()
            blocks = [hashlib.sha256(d[i:i+4194304]).hexdigest() for i in range(0, max(len(d),1), 4194304)]
            node[name] = {'size': len(d), 'integrity': {'algorithm': 'SHA256', 'hash': h, 'blockSize': 4194304, 'blocks': blocks}, 'offset': str(off)}
            blobs.append(d); off += len(d)
add('', files)
hj = json.dumps({'files': files}, separators=(',', ':')).encode()
pad = (4 - len(hj) % 4) % 4
payload = struct.pack('<I', len(hj)) + hj + b'\0' * pad
header = struct.pack('<I', len(payload)) + payload
data = struct.pack('<II', 4, len(header)) + header + b''.join(blobs)
open(out, 'wb').write(data)
print('asar', out, len(data))
