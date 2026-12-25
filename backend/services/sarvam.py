import os
import requests
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("SARVAM_API_KEY")
API_URL = "https://api.sarvam.ai/v2/chat/completions"


def generate_conversation(member, language, interests, last_call):

    if not API_KEY:
        raise ValueError("SARVAM_API_KEY is missing")

    prompt = f"""
    Family member: {member}
    Preferred language: {language}
    Interests: {interests}
    Last conversation: {last_call}

    Generate 3 personalized conversation starters
    that encourage meaningful family conversations.

    Include:
    1. A warm opening question
    2. A question about family memories
    3. A meaningful follow-up question

    Write the suggestions in {language}.
    Keep them natural, respectful and personal.
    Avoid guilt or emotional pressure.
    """

    headers = {
        "api-subscription-key": API_KEY,
        "Content-Type": "application/json"
    }

    payload = {
        "model": "sarvam-105b-conversations",
        "messages": [
            {
                "role": "system",
                "content": (
                    "You are Roots & Rings, an AI assistant "
                    "that helps strengthen real family relationships."
                )
            },
            {
                "role": "user",
                "content": prompt
            }
        ],
        "temperature": 0.7,
        "max_tokens": 600
    }

    response = requests.post(
        API_URL,
        headers=headers,
        json=payload,
        timeout=60
    )

    response.raise_for_status()

    return response.json()["choices"][0]["message"]["content"]