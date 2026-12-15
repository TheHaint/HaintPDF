from playwright.sync_api import sync_playwright
import pathlib,subprocess,sys,os,re,fitz
from pathlib import Path
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
 p=b.new_page();p.set_default_timeout(7000)
 p.on('pageerror',lambda e:print('ERR',str(e)[:160]))
 p.on('console',lambda m: print(m.text[:120]) if m.type=='error' else None)
 p.on('dialog',lambda d:(print(d.message),d.dismiss()))
 p.on('request',lambda r: print("Unexpected",r.url[:70]) if r.method!='GET' or not r.url.startswith(('http://127.0.0.1','blob:','file:','data:')) else None)
 if len(sys.argv)>1:
  p.context.set_offline(True);p.goto(Path(sys.argv[1]).resolve().as_uri())
 else:p.goto(os.environ['TEST_URL'])
 def click(s):p.click('#'+s)
 def process():
  click('proceed');p.wait_for_selector("#leave:enabled",timeout=18000);print('notice',p.inner_text('#notice') if p.locator('#digital').is_visible() else 'closed')
 def dl(button,file):
  with p.expect_download(timeout=9000) as d:click(button)
  d.value.save_as('private/'+file)
 def verify(file):
  path='private/'+file
  msg=subprocess.check_output(['pdfsig','-nocert',path],text=True)
  print([s for s in msg.splitlines() if 'Validation:' in s or 'Common Name' in s]);assert 'Signature is Valid' in msg and 'Total document signed' in msg and 'SHA-256' in msg
  data=Path(path).read_bytes()
  _,n,k,m=map(int,re.search(rb'/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)',data).groups())
  assert k+m==len(data)
  Path('private/doc').write_bytes(data[:n]+data[k:])
  Path('private/cms').write_bytes(bytes.fromhex(data[n+1:k-1].decode()))
  cmd='openssl cms -verify -binary -inform DER -in private/cms -content private/doc -noverify -out /dev/null'.split()
  subprocess.run(cmd,check=True)
  with open('private/doc','ab') as f:f.write(b'!')
  assert subprocess.run(cmd,stderr=subprocess.DEVNULL).returncode!=0
 p.set_input_files('#file','in.pdf');click('next');click('type');p.click('#layer',position=dict(x=90,y=100));p.fill('#entry','Approved');click('apply')
 click('digitalSign');p.select_option('#source','new');p.fill('#person','Offline Test');password='sample-local-123456'
 for sel in ['#pwd','#again']:p.fill(sel,password)
 process();dl('getId','new.p12');p.fill('#reason','Approved');dl('proceed','first.pdf');verify('first.pdf')
 assert 'Approved' in fitz.open('private/first.pdf')[1].get_text()
 p.set_input_files('#file','private/first.pdf');p.wait_for_selector('#digitalSign:disabled');assert p.is_disabled('#save')
 for n,secret in [('external.pfx','sample'),('ec.p12','sample'),('new.p12',password)]:
  click('fresh');click('digitalSign');p.set_input_files('#identity','private/'+n);p.fill('#pwd','wrong');process();assert 'unlock' in p.inner_text('#notice')
  p.fill('#pwd',secret);process();assert p.is_visible('#review');dl('proceed',n+'.pdf');verify(n+'.pdf')
