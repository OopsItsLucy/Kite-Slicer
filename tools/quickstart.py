"""Bilingual release handout. From the repository root use Python, reportlab and pypdf."""
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pathlib import Path
from pypdf import PdfReader
import sys
dest=Path(sys.argv[1] if len(sys.argv)>1 else 'dist/Kite-Slicer-Quick-Start.pdf')
dest.parent.mkdir(exist_ok=True,parents=True)
W,H=A4
for a,b in [('R','regular'),('B','semibold'),('H','extrabold')]:
 pdfmetrics.registerFont(TTFont(a,str(Path('assets/fonts')/('inter_'+b+'.ttf'))))
p=Canvas(str(dest),pagesize=A4,pageCompression=1,invariant=1)
p.setAuthor('Kite Slicer contributors')
p.setTitle('Kite Slicer 0.22.3 | Schnellstart / Quick start')
p.setSubject('Windows x64 and macOS | Install, select a printer, slice and export')
dark='#131F2C';ink='#162331';text='#344657';muted='#586878';teal='#00695F';mint='#59E4C9';thin='#D6E4E7'
site='https://github.com/OopsItsLucy/Kite-Slicer/'
get=site+'releases/download/v0.22.3/Kite-Slicer-'
def width(s,face,n):return pdfmetrics.stringWidth(s,face,n)
def tx(x,y,s,face='R',n=10,c=ink,right=False,cap=None):
 w=width(s,face,n)
 if right:x-=w
 assert 0<=x and x+w<W+0.1 and y<H,(s,x+w)
 if cap: assert w<cap,(s,w,cap)
 p.setFont(face,n);p.setFillColor(HexColor(c));p.drawString(x,H-y,s)
 return w
def rect(x,y,w,h,c):p.setFillColor(HexColor(c));p.rect(x,H-y-h,w,h,stroke=0,fill=1)
def line(y,x=39,w=W-78):rect(x,y,w,.67,thin)
def link(x,y,label,url,face='B',size=10):
 w=tx(x,y,label,face,size,teal)
 rect(x,y+3,w,.55,teal)
 p.linkURL(url,(x,H-y-5,x+w,H-y+size),relative=0,thickness=0)
 return w
def para(x,y,content,w,sz=10.4,lead=14.85,limit=4,c=text):
 lines=[];row=''
 for group in ['3 GB','438 MB','551 MB','558 MB','G-Code speichern','Save G-code','S1 Max','0,20 mm','0.20 mm','Platte slicen','Start print','Druck starten','0,4 mm','0.4 mm','Standard preset']:
  content=content.replace(group,group.replace(' ','\u00a0'))
 for term in content.split(' '):
  n=(row+' '+term).strip()
  if width(n,'R',sz)>w and row:lines.append(row);row=term
  else:row=n
 if row:lines.append(row)
 assert len(lines)<=limit,(content,len(lines),limit)
 for j,row in enumerate(lines):tx(x,y+j*lead,row,'R',sz,c)
 return y+lead*(len(lines)-1)
def part(y,num,title):
 tx(39,y,str(num).zfill(2),'H',10.6,teal)
 tx(76,y,title,'H',14.2)
def page(en):
 def t(a,b):return b if en else a
 code='EN' if en else 'DE'
 p.bookmarkPage(code);p.addOutlineEntry(t('Deutsch','English'),code)
 rect(0,0,W,149,dark)
 p.drawImage('assets/icon.png',36,H-53,width=29,height=29,mask='auto')
 tx(73,44,'Kite Slicer','H',14.8,'#FFFFFF')
 tx(173,43,'0.22.3','B',10,mint)
 tx(39,94,t('Dein erster Druck','Your first print'),'H',29,'#FFFFFF',cap=364)
 tx(40,119,t('Schnellstart für Windows und macOS','Quick start for Windows and macOS'),'R',11.4,'#D6E8EE')
 p.drawImage('assets/knot.png',363,H-146,width=200,height=143.75,mask='auto')
 part(181,1,t('Kite installieren','Install Kite'))
 link(76,204,'Windows x64  /  EXE',get+'Windows.exe',size=10.5)
 para(76,223,t('Setup ausführen und Kite Slicer über das Startmenü öffnen.','Run the installer. Open Kite Slicer from the Start menu.'),209,limit=2)
 link(310,204,'macOS 13+  /  DMG',get+'macOS.dmg',size=10.5)
 para(310,223,t('Die DMG öffnen und Kite Slicer in „Programme“ ziehen. Eine Datei für Apple-Chips und Intel.','Open the DMG and drag Kite Slicer to Applications. One file works on both Apple Silicon and Intel.'),W-350,limit=3)
 para(76,275,t('Windows kann einen unbekannten Herausgeber anzeigen. Die Apple-Beglaubigung steht aus. Das System kann die App blockieren. Lass die Schutzfunktionen eingeschaltet.','Windows may show an unknown publisher warning. The Mac app has no Apple notarization. Your system may block it. Keep your security protections enabled.'),W-116,9.25,12.4,3,muted)
 line(308)
 part(335,2,t('Einmalig einrichten','Complete setup'))
 para(76,355,t('Wähle „Herunterladen und starten“. Kite prüft die Rechenmodule und speichert sie lokal. Halte 3 GB frei. Der Download umfasst etwa 438 MB für Windows, 551 MB für Apple-Chips oder 558 MB für Intel-Macs. Danach kannst du offline slicen.','Choose “Download and start”. Kite verifies and stores its slicing components locally. Allow 3 GB of free space. Expect about 438 MB on Windows, 551 MB on Apple Silicon or 558 MB on Intel Macs. After setup you can slice offline.'),W-116,limit=4)
 para(76,416,t('Suche dein Modell und wähle die eingebaute Düse. Gib dem Drucker einen Namen. Stelle Sprache, Design und Bedienmodus ein. Die Netzwerkverbindung kannst du später ergänzen.','Find your model, select the installed nozzle and give your printer a name. Pick your language, theme and level of detail. You can connect a network printer later.'),W-116,limit=3)
 line(459)
 part(486,3,t('Modell prüfen und slicen','Check and slice your model'))
 para(76,506,t('Öffne eine STL- oder 3MF-Datei. Prüfe Abmessungen, Bauplatte und Material. Wähle „Platte slicen“ und sieh dir in der Vorschau die erste Schicht, Überhänge und Farbwechsel an.','Open an STL or 3MF file. Check its dimensions, build plate and material. Choose “Slice plate”, then review the first layer, overhangs and colour changes in Preview.'),W-116,limit=3)
 line(551)
 part(578,4,t('Datei übertragen und starten','Transfer the file and start printing'))
 rect(39,595,2.4,55,teal)
 tx(51,606,'Anycubic Kobra S1','B',10.4)
 tx(51,622,t('LAN oder USB','LAN or USB'),'R',9.4,muted)
 para(181,606,t('Wähle die eingebaute Düse und aktiviere den LAN-Modus. Verbinde den S1 über „Anycubic · LAN“ und prüfe die ACE-Plätze. Für USB wähle „G-Code speichern“. Der S1 Max hat ein eigenes Profil.','Choose the installed nozzle and enable LAN mode. Connect via “Anycubic · LAN” and check your ACE slots. For USB, choose “Save G-code”. The S1 Max has its own profile.'),W-221,9.85,13.4,4)
 rect(39,657,2.4,55,teal)
 tx(51,668,'Creality K1','B',10.4)
 tx(51,684,t('Lokales Netz','Local network'),'R',9.4,muted)
 para(181,668,t('Über „Status prüfen“ aktualisierst du die Anzeige im Druckdialog. Prüfe vor „Druck starten“ die freie Platte, Düse und CFS-Plätze. „Nur übertragen“ speichert die Datei ohne Start.','Use “Refresh status” in the print dialog. Check the clear plate, nozzle and CFS slots before choosing “Start print”. “Transfer only” saves the file without starting the printer.'),W-221,9.85,13.4,4)
 rect(0,726,W,69,'#EAF7F4')
 tx(39,749,t('Updates','Updates'),'H',11.8,teal)
 para(133,748,t('Klicke auf der Startseite auf die Versionsnummer. Wähle „Update laden und prüfen“ oder aktiviere den automatischen Download. Speichere deine Projekte und warte laufende Drucke ab. Bestätige dann die Installation.','Click the version number on Home. Choose “Download and verify” or enable automatic downloads. Save open projects and wait for active prints to finish before confirming installation.'),W-173,9.85,13.4,3)
 link(39,820,t('Druckerkatalog','Printer list'),site+'blob/main/docs/PRINTERS.md',size=9.6)
 link(158,820,t('Hilfe und Installation','Setup and help'),site+'blob/main/docs/INSTALL.md'+('' if en else '#kite-slicer-installieren'),size=9.6)
 link(313,820,t('Quellcode','Source code'),site+'tree/v0.22.3',size=9.6)
 tx(W-39,820,code+'    '+('02' if en else '01')+' / 02','B',9.2,muted,right=True)
 p.showPage()
page(False);page(True);p.save()
reader=PdfReader(dest)
for i,page in enumerate(reader.pages):
 text=' '.join(page.extract_text().split())
 assert 'Kobra S1' in text and '0.22.3' in text and ('Save G-code' if i else 'G-Code speichern') in text
 assert len(page['/Annots'])==5
 print(i+1,len(text),'characters, 5 links')
print('bytes',dest.stat().st_size)
