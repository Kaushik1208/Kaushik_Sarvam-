from backend.main import app
from backend.routes import chat, voice
def fake(endpoint, **kwargs):
    if endpoint == '/translate':
        target=kwargs['json']['target_language_code']
        return {'translated_text': 'ఎలా ఉన్నావు?' if target == 'te-IN' else 'How are you?'}
    if endpoint == '/speech-to-text': return {'transcript': 'Hello'}
    raise RuntimeError(endpoint)
chat.sarvam_request=fake
voice.sarvam_request=fake
