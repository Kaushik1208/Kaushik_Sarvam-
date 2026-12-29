import hashlib, secrets, time, json, sqlite3
from fastapi import APIRouter, Header, HTTPException, Depends, Form, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from .family import connect
from .voice import sarvam_request

router=APIRouter(prefix='/chat')
with connect() as db:
    db.executescript("""
    CREATE TABLE IF NOT EXISTS people(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, salt BLOB, secret BLOB, seen INTEGER);
    CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY, person INTEGER, expiry INTEGER);
    CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY AUTOINCREMENT, sender INTEGER, recipient INTEGER, body TEXT, lang TEXT, sent INTEGER, mime TEXT, media BLOB);
    CREATE TABLE IF NOT EXISTS signals(id INTEGER PRIMARY KEY AUTOINCREMENT, sender INTEGER, recipient INTEGER, sent INTEGER, payload TEXT);
    CREATE TABLE IF NOT EXISTS versions(post INTEGER, target TEXT, body TEXT, PRIMARY KEY(post,target));
    """)
class Login(BaseModel):
    name:str=Field(min_length=1,max_length=32)
    password:str=Field(min_length=8,max_length=128)
    create_account:bool=Field(default=False,alias="register")

def digest(t):
    return hashlib.sha256(t.encode()).hexdigest()

def user(x_session:str=Header(default='')):
    with connect() as db:
        row=db.execute('SELECT person FROM sessions WHERE key=? AND expiry>?',(digest(x_session),time.time())).fetchone()
        if not row: raise HTTPException(401,'Please sign in again.')
        return row[0]

@router.post('/account')
def account(data:Login):
    name=data.name.strip()
    if not name: raise HTTPException(422,'Enter a name')
    with connect() as db:
        row=db.execute('SELECT * FROM people WHERE lower(name)=lower(?)',(name,)).fetchone()
        if data.create_account and row: raise HTTPException(409,'Name taken. Sign in or choose another.')
        salt=row['salt'] if row else secrets.token_bytes(16)
        key=hashlib.pbkdf2_hmac('sha256',data.password.encode(),salt,600000)
        if data.create_account:
            uid=db.execute('INSERT INTO people(name,salt,secret,seen) VALUES(?,?,?,?)',(name,salt,key,time.time())).lastrowid
        elif row and secrets.compare_digest(row['secret'],key): uid=row['id']
        else: raise HTTPException(401,'Check your name and password.')
        token=secrets.token_urlsafe(32)
        db.execute('INSERT INTO sessions VALUES(?,?,?)',(digest(token),uid,time.time()+86400*7))
        return dict(id=uid,name=name,token=token)

@router.post('/logout')
def logout(x_session:str=Header(default='')):
    with connect() as db: db.execute('DELETE FROM sessions WHERE key=?',(digest(x_session),))

@router.get('/sync')
def sync(after:int=0,signal:int=0,uid:int=Depends(user)):
    now=time.time()
    with connect() as db:
        db.execute('UPDATE people SET seen=? WHERE id=? AND seen<?',(now,uid,now-8))
        people=db.execute('SELECT id,name,seen FROM people ORDER BY name').fetchall()
        rows=db.execute('SELECT id,sender,recipient,body,lang,sent,mime FROM posts WHERE id>? AND (recipient=0 OR sender=? OR recipient=?) ORDER BY id LIMIT 200',(after,uid,uid)).fetchall()
        events=db.execute('SELECT id,sender,payload FROM signals WHERE recipient=? AND sent>? AND id>? ORDER BY id',(uid,now-50,signal)).fetchall()
        return dict(people=[dict(r) for r in people],messages=[dict(r) for r in rows],events=[dict(r) for r in events])

def check(db,to,uid):
    if to==uid or (to and not db.execute('SELECT id FROM people WHERE id=?',(to,)).fetchone()):
        raise HTTPException(400,'Choose a family member.')

@router.post('/send')
def send(to:int=Form(...),body:str=Form('',max_length=1000),lang:str=Form(...,max_length=10),file:UploadFile|None=None,uid:int=Depends(user)):
    mime=''; media=None
    if file:
        mime=(file.content_type or '').split(';')[0]
        if mime not in ['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','audio/wav','audio/mpeg','audio/x-m4a','audio/ogg']:
            raise HTTPException(422,'Use JPEG, PNG, WebP or an audio recording.')
        media=file.file.read(5242881)
        if len(media)>5242880: raise HTTPException(413,'Maximum attachment size is 5 MB.')
    if not body.strip() and not media: raise HTTPException(422,'Empty message.')
    with connect() as db:
        check(db,to,uid)
        return db.execute('INSERT INTO posts(sender,recipient,body,lang,sent,mime,media) VALUES(?,?,?,?,?,?,?)',(uid,to,body.strip(),lang,time.time(),mime,media)).lastrowid

def post(db,mid,uid):
    r=db.execute('SELECT * FROM posts WHERE id=? AND (recipient=0 OR sender=? OR recipient=?)',(mid,uid,uid)).fetchone()
    if not r: raise HTTPException(404,'Message unavailable.')
    return r

@router.get('/media/{mid}')
def media(mid:int,uid:int=Depends(user)):
    with connect() as db:
        r=post(db,mid,uid)
        return Response(r['media'],media_type=r['mime'],headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'})

@router.post('/translate/{mid}/{target}')
def translate(mid:int,target:str,uid:int=Depends(user)):
    if target not in {'en-IN','te-IN','hi-IN','ta-IN','kn-IN','ml-IN','mr-IN','bn-IN','gu-IN','pa-IN','od-IN'}:
        raise HTTPException(422,'Choose a supported language.')
    # Use a versioned cache key to ignore old incorrectly labelled translations.
    cache_target = 'auto-v2:' + target
    with connect() as db:
        r=post(db,mid,uid)
        existing=db.execute('SELECT body FROM versions WHERE post=? AND target=?',(mid,cache_target)).fetchone()
        if existing: return existing[0]
    text=r['body']
    if not text and r['mime'].startswith('audio/'):
        text=sarvam_request('/speech-to-text',files={'file':('voice.'+r['mime'].split('/')[-1],r['media'],r['mime'])},data={'model':'saaras:v4','language_code':'unknown','mode':'transcribe'}).get('transcript')
    if not text: raise HTTPException(422,'No speech or caption detected.')
    result=sarvam_request('/translate',json={'model':'mayura:v1','input':text,'source_language_code':'auto','target_language_code':target,'mode':'classic-colloquial'})
    translated=result.get('translated_text')
    if not translated: raise HTTPException(502,'No translation returned.')
    with connect() as db: db.execute('INSERT INTO versions VALUES(?,?,?) ON CONFLICT(post,target) DO UPDATE SET body=excluded.body',(mid,cache_target,translated))
    return translated

@router.post('/signal')
def signal(to:int,payload:dict,uid:int=Depends(user)):
    raw=json.dumps(payload)
    if not to or len(raw)>50000: raise HTTPException(422,'Invalid call.')
    with connect() as db:
        check(db,to,uid)
        db.execute('DELETE FROM signals WHERE sent<?',(time.time()-50,))
        db.execute('INSERT INTO signals(sender,recipient,sent,payload) VALUES(?,?,?,?)',(uid,to,time.time(),raw))
