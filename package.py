from pathlib import Path
import json,zipfile,base64,re
D=Path('ko4smx-haintpdf');A=D/'assets';dl=A/'downloads'
lic=(A/'licenses.txt').read_text()
out=Path('dist')
out.mkdir(exist_ok=True)
web=(D/'editor.html').read_text()
h=re.sub('<section class="downloads".*?</section>','',web,flags=re.S)
h=h.replace("script-src 'self'; worker-src 'self'","script-src 'unsafe-inline' blob:; worker-src blob:").replace('PDF editor</small>','Offline PDF editor</small>')
h=re.sub('<link rel="stylesheet".*?>',lambda m:'<style>'+(A/'folio.css').read_text()+'</style>',h)
def script(n):return (A/n).read_text().replace('</script','<\\/script')
def b64(n):return base64.b64encode((A/n).read_bytes()).decode()
js="""const moduleURL=s=>URL.createObjectURL(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],{type:'text/javascript'}));
const pdf=await import(moduleURL('%s'));
pdf.GlobalWorkerOptions.workerSrc=moduleURL('%s');
"""%(b64('pdf.js'),b64('pdf.worker.js'))+script('folio.js').split('\n',2)[2]
h=h.split('<script src=')[0]+'<script>'+script('pdf-lib.js')+'\n</script><script>'+script('signkit.js')+'\n</script><script type="module">'+js+'\n</script></body></html>\n<!--'+lic.replace('--','- -')+'-->'

(out/'HaintPDF.html').write_text(h)
for system in ['Mac','Windows','Universal']:
    path=dl/f'HaintPDF-{system}.zip'
    with zipfile.ZipFile(path,'w',zipfile.ZIP_DEFLATED) as z:
        z.write('desktop/'+system+'.txt','ReadMe.txt')
        if system=='Mac':
            for f in Path('desktop/HaintPDF.app').rglob('*'):
                if f.is_file() and f.name!='HaintPDF.html':
                    z.write(f,f.relative_to('desktop'))
            z.writestr('HaintPDF.app/Contents/Resources/HaintPDF.html',h)
        else:
            if system=='Windows':
                z.write('desktop/HaintPDF.exe','HaintPDF.exe')
            z.writestr('HaintPDF.html',h)
    with zipfile.ZipFile(path) as z:
        assert z.testzip() is None
with zipfile.ZipFile(out/'ko4smx-haintpdf.zip','w',zipfile.ZIP_DEFLATED) as z:
    for f in [D/'editor.html',D/'ko4smx-haintpdf.php',A/'licenses.txt',A/'folio.css',*A.glob('*.js'),*dl.glob('HaintPDF-*.zip')]:
        z.write(f)
