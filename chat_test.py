from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import app
from backend.routes import family
import os
with TemporaryDirectory() as d,patch.dict(os.environ,DEMO_PASSWORD=''):
    import importlib
    from backend.routes import chat
    family.DB_PATH=Path(d)/'test.db'
    family.init_db()
    importlib.reload(chat)
    c=TestClient(app)
    def account(name):
        r=c.post('/chat/account',json={'name':name,'password':'fictional','register':True}).json()
        return {'X-Session':r['token']}
    a,b,x=map(account,['A','B','X'])
    assert c.get('/chat/sync').status_code==401
    mid=c.post('/chat/send',headers=a,data={'to':2,'lang':'te-IN','body':'హలో'},files={'file':('test.png',b'test','image/png')}).json()
    assert c.get('/chat/sync',headers=b).json()['messages'][0]['id']==mid
    assert not c.get('/chat/sync',headers=x).json()['messages']
    assert c.get('/chat/media/1',headers=x).status_code==404
    assert c.get('/chat/media/1',headers=b).content==b'test'
    assert c.post('/chat/translate/1/en-IN',headers=x).status_code==404
    with patch('backend.routes.chat.sarvam_request',return_value={'translated_text':'hello'}) as service:
        for _ in range(2):assert c.post('/chat/translate/1/en-IN',headers=b).json()=='hello'
        assert service.call_count==1
        assert service.call_args.kwargs['json']['source_language_code']=='auto'
    # Old bug: English message labelled Telugu and target Telugu.
    wrong=c.post('/chat/send',headers=a,data={'to':2,'lang':'te-IN','body':'How are you?'}).json()
    with family.connect() as db:
        db.execute('INSERT INTO versions VALUES(?,?,?)',(wrong,'te-IN','How are you?'))
    with patch('backend.routes.chat.sarvam_request',return_value={'translated_text':'ఎలా ఉన్నావు?'}) as service:
        for _ in range(2):
            assert c.post(f'/chat/translate/{wrong}/te-IN',headers=b).json()=='ఎలా ఉన్నావు?'
        assert service.call_count==1
        assert service.call_args.kwargs['json']['source_language_code']=='auto'
    c.post('/chat/send',headers=b,data={'to':0,'lang':'en-IN','body':'hello room'})
    assert c.get('/chat/sync',headers=x).json()['messages'][0]['body']=='hello room'
    c.post('/chat/logout',headers=x)
    assert c.get('/chat/sync',headers=x).status_code==401
    print('Chat tests passed (translation mocked)')
