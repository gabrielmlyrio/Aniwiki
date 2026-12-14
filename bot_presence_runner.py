import asyncio
import os
import signal

import discord


TOKEN = (os.environ.get("ANIME_FORGE_BOT_TOKEN") or "").strip()

if not TOKEN:
    raise RuntimeError("ANIME_FORGE_BOT_TOKEN nao informado")

intents = discord.Intents.none()
client = discord.Client(intents=intents)


@client.event
async def on_ready():
    activity = discord.Game(name="AniWiki")
    await client.change_presence(status=discord.Status.online, activity=activity)
    print(f"[bot_presence] conectado como {client.user} ({client.user.id})", flush=True)


def _handle_signal(*_args):
    loop = asyncio.get_event_loop()
    if loop.is_running():
        loop.create_task(client.close())


signal.signal(signal.SIGTERM, _handle_signal)
signal.signal(signal.SIGINT, _handle_signal)

client.run(TOKEN)
