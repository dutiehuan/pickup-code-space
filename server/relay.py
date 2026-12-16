import json,os,secrets,sqlite3,time
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlparse,parse_qs
BASE=os.path.dirname(os.path.abspath(__file__))
TOK=os.path.join(BASE,'token.txt')
if not os.path.exists(TOK):
    open(TOK,'w').write(secrets.token_urlsafe(32)); os.chmod(TOK,0o600)
TOKEN=open(TOK).read().strip()
DB=os.path.join(BASE,'pickup.db')
def db():
    c=sqlite3.connect(DB); c.row_factory=sqlite3.Row
    c.execute("CREATE TABLE IF NOT EXISTS codes(id INTEGER PRIMARY KEY AUTOINCREMENT,code TEXT,station TEXT,raw TEXT,created_at INTEGER,picked INTEGER DEFAULT 0,picked_at INTEGER)")
    return c
class H(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*a): pass
    def sendj(self,obj,code=200):
        b=json.dumps(obj,ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type','application/json; charset=utf-8'); self.send_header('Content-Length',str(len(b))); self.send_header('Cache-Control','no-store'); self.send_header('Connection','keep-alive'); self.end_headers(); self.wfile.write(b)
    def auth(self):
        a=self.headers.get('Authorization','')
        if a=='Bearer '+TOKEN: return True
        p=urlparse(self.path).path
        def tok(f):
            try: return open(os.path.join(BASE,f)).read().strip()
            except: return ''
        if p=='/pickup/add' and a=='Bearer '+tok('add_token.txt'): return True
        if p in ('/pickup/picklatest','/pickup/picklist','/pickup/pick','/pickup/unpick') and a=='Bearer '+tok('pick_token.txt'): return True
        return False
    def do_POST(self):
        if not self.auth(): return self.sendj({'error':'unauthorized'},401)
        n=int(self.headers.get('Content-Length',0)); body=self.rfile.read(n)
        try: data=json.loads(body or b'{}')
        except: data={}
        p=urlparse(self.path).path
        c=db()
        if p=='/pickup/add':
            code=str(data.get('code','')).strip(); station=str(data.get('station','')).strip(); raw=str(data.get('raw','')).strip()
            if '验证码' in raw and not any(k in raw for k in ['取件','包裹','快递','驿站','提货','代收']):
                return self.sendj(200,{'ok':True,'skipped':'verification'})
            if raw and not any(k in raw for k in ['取件','包裹','快递','驿站','提货','代收']):
                return self.sendj(200,{'ok':True,'skipped':'not-pickup'})
            if raw and (not code or len(code)>20):
                import re; m=re.search(r'(\d{1,2}-\d{1,2}-\d{3,5})',raw) or re.search(r'取件码[:：]?\s*([0-9A-Za-z-]{4,12})',raw) or re.search(r'(?<![0-9])([0-9]{4,8})(?![0-9])',raw); code=m.group(1) if m else ''
            if not code: return self.sendj({'error':'no code'},400)
            dup=c.execute("SELECT id FROM codes WHERE code=? AND picked=0 AND created_at>?",(code,int(time.time())-86400*3)).fetchone()
            if dup: return self.sendj({'ok':True,'dup':True,'id':dup['id']})
            cur=c.execute("INSERT INTO codes(code,station,raw,created_at) VALUES(?,?,?,?)",(code,station,raw,int(time.time()))); c.commit()
            return self.sendj({'ok':True,'id':cur.lastrowid,'code':code})
        if p=='/pickup/pick':
            i=int(data.get('id',0)); c.execute("UPDATE codes SET picked=1,picked_at=? WHERE id=?",(int(time.time()),i)); c.commit(); return self.sendj({'ok':True})
        if p=='/pickup/unpick':
            i=int(data.get('id',0)); c.execute("UPDATE codes SET picked=0,picked_at=NULL WHERE id=?",(i,)); c.commit(); return self.sendj({'ok':True})
        if p=='/pickup/picklatest':
            r=c.execute("SELECT id,code FROM codes WHERE picked=0 ORDER BY created_at DESC LIMIT 1").fetchone()
            if r: c.execute("UPDATE codes SET picked=1,picked_at=? WHERE id=?",(int(time.time()),r['id'])); c.commit(); return self.sendj({'ok':True,'code':r['code']})
            return self.sendj({'ok':True,'code':None})
        if p=='/pickup/picklist':
            rows=[dict(r) for r in c.execute("SELECT id,code,station FROM codes WHERE picked=0 ORDER BY created_at DESC")]
            return self.sendj({'ok':True,'items':rows})
        if p=='/pickup/delete':
            i=int(data.get('id',0)); c.execute("DELETE FROM codes WHERE id=?",(i,)); c.commit(); return self.sendj({'ok':True})
        return self.sendj({'error':'not found'},404)
    def do_GET(self):
        if not self.auth(): return self.sendj({'error':'unauthorized'},401)
        p=urlparse(self.path).path
        if p=='/pickup/list':
            c=db(); rows=[dict(r) for r in c.execute("SELECT * FROM codes ORDER BY picked ASC,created_at DESC LIMIT 300")]
            return self.sendj({'ok':True,'items':rows,'unpicked':sum(1 for r in rows if not r['picked'])})
        return self.sendj({'error':'not found'},404)
ThreadingHTTPServer(('127.0.0.1',3104),H).serve_forever()
