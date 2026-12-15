import struct
from pathlib import Path
app=Path('HaintPDF.app/Contents')
fat=bytearray(struct.pack('>II',0xcafebabe,2)+bytes(40))
for i,name in enumerate(['x86_64','aarch64']):
 data=Path(name).read_bytes()
 magic,cpu,sub,typ,n=struct.unpack_from('<5I',data)
 assert magic==0xfeedfacf and typ==2
 off=32; cmds=[]
 for j in range(n):
  cmd,size=struct.unpack_from('<II',data,off);cmds.append(cmd);off+=size
 print(name,cpu,sub,'adhoc signature present',29 in cmds)
 fat+=bytes(-len(fat)%16384)
 struct.pack_into('>5I',fat,8+20*i,cpu,sub,len(fat),len(data),14)
 fat+=data
exe=app/'MacOS/HaintPDF'
exe.write_bytes(fat);exe.chmod(0o755)
