import base64, hashlib, io, json, re, sys, tarfile
from pathlib import Path
release=Path(sys.argv[1])
raw=release.read_bytes()
p=json.loads(raw)
assert p['BTTPresetName']=='TouchBar Living'
assert len(p['BTTPresetContent'])==1
assert p['BTTPresetContent'][0]['BTTAppBundleIdentifier']=='BT.G'
assert b'/Users/' not in raw and b'Xs-MacBook' not in raw
parts=[]
for item in p['BTTPresetContent'][0]['BTTTriggers']:
    match=re.fullmatch(r'TouchBar Living · Install Bundled Resources (\d+)',item.get('BTTTriggerName',''))
    if match and (payload:=re.search(r'const payload="([+/=a-zA-Z0-9]+)";',item['BTTActionsToExecute'][0]['BTTRealJavaScriptString'])):
        parts.append((int(match[1]),payload[1]))
assert [i for i,_ in sorted(parts)]==list(range(30))
archive=base64.b64decode(''.join(data for _,data in sorted(parts)),validate=True)
with tarfile.open(fileobj=io.BytesIO(archive),mode='r:gz') as tar:
    members=tar.getmembers()
    nonart=[]
    for member in members:
        assert not member.name.startswith('/') and '..' not in Path(member.name).parts
        if member.islnk():
            assert member.name.endswith('.png') and member.linkname.endswith('.png') and '..' not in Path(member.linkname).parts
        else:
            assert member.isfile()
        if not member.name.endswith('.png'):
            data=tar.extractfile(member).read()
            data.decode()
            assert b'/Users/' not in data and b'Xs-MacBook' not in data
            nonart.append(member.name)
    assert len(members)==30778 and len(nonart)==16
print('1 standalone preset, 30 bundled parts, 30,762 PNG paths, 16 text files. No absolute home or machine paths. No compiled payload executable.')
print('Preset SHA256:',hashlib.sha256(raw).hexdigest())
print('Payload SHA256:',hashlib.sha256(archive).hexdigest())
