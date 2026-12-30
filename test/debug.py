import asyncio, json
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8898"
INIT = open("/home/ubuntu/manga_app/test/init.js").read()

async def main():
    logs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        pg = await (await b.new_context(viewport={"width": 412, "height": 892})).new_page()
        pg.on("console", lambda m: logs.append(m.type + ":" + m.text))
        pg.on("pageerror", lambda e: logs.append("pageerror:" + str(e)))
        await pg.add_init_script(INIT)
        await pg.goto(BASE + "/index.html#/home", wait_until="load")
        await pg.wait_for_timeout(1500)
        res = await pg.evaluate("""async () => {
          const out = {};
          const prov = API.byId('mangadex');
          try { const h = await prov.home(); out.home = {hero: h.hero.length, rows: h.rows.map(r=>[r.title, r.items.length])}; }
          catch(e){ out.homeErr = String(e); }
          try { const b1 = await prov.browse({type:'manhwa'}); out.browse = b1.items.length; }
          catch(e){ out.browseErr = String(e); }
          try { const s = await prov.search('solo'); out.search = s.items.length; }
          catch(e){ out.searchErr = String(e); }
          try { const t = await API.mdTags(); out.tags = Object.keys(t).length; }
          catch(e){ out.tagsErr = String(e); }
          try { const r = await fetch('https://api.mangadex.org/manga?limit=1'); out.direct = r.status; } catch(e){ out.directErr = String(e); }
          return out;
        }""")
        print(json.dumps(res, indent=1))
        print("LOGS:", json.dumps(logs[-15:], indent=1))
        await b.close()

asyncio.run(main())
