"""Run from the project root after building. Uses an isolated database."""
import os,tempfile
from unittest.mock import patch
from pathlib import Path
from fastapi.testclient import TestClient
from backend.main import app
from backend.routes import family
with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ,DEMO_PASSWORD='test',SARVAM_API_KEY='fixture'):
    family.DB_PATH=Path(folder)/'test.db'
    family.init_db()
    c=TestClient(app)
    assert c.get('/family/members').status_code==401
    c.auth=('judge','test')
    assert c.get('/').status_code==200
    member=c.post('/family/members',json={'name':'Ammamma','relationship':'Grandmother'}).json()['id']
    path=f'/family/members/{member}/memories'
    assert c.post(path,json={'story':'We used a brass cup.'}).status_code==200
    mid=c.get(path).json()[0]['id']
    with patch('backend.routes.stories.sarvam_request',side_effect=[{'choices':[{'message':{'content':'Whose cup was it?'}}]},{'answers':{'review':{'choice':'Grounded'}}},{'text':'Hello','transcript':'Um hello'},{'job_id':'job1'}]):
        assert c.post(f'/stories/{mid}/next').json()['review']=='Grounded'
        assert c.post('/stories/dictate',files={'file':('a.wav',b'fixture','audio/wav')}).json()['text']=='Hello'
        with patch('backend.routes.stories.requests.get') as get,patch('backend.routes.stories.time.sleep'):
            get.return_value.json.side_effect=[{'status':'completed'},{'documents':[{'pages':[{'blocks':[{'text':'Dear Amma'}]}]}]}]
            assert c.post('/stories/letter',files={'file':('a.pdf',b'fixture','application/pdf')}).json()['text']=='Dear Amma'
    assert c.delete(f'/stories/{mid}').status_code==200
    assert c.get(path).json()==[]
    print('PASS: authentication, profiles, memories, follow-up, review, dictation, extraction, deletion. Provider calls mocked.')
