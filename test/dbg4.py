import asyncio, json
from playwright.async_api import async_playwright
INIT = open('init.js').read()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        pg = await (await b.new_context()).new_page()
        await pg.add_init_script(INIT)
        await pg.goto("http://127.0.0.1:8898/index.html#/home", wait_until="load")
        await pg.wait_for_timeout(600)
        r = await pg.evaluate("""async () => {
          const s = API.byId('mangadex');
          const b1 = await s.browse({type:'manhwa'});
          const out = [];
          for (const it of b1.items.slice(0,4)) {
            try {
              const d = await s.detail(it.id);
              let pages = 0, first = '';
              if (d.chapters.length) { const pp = await s.pages(d.chapters[0].id, it.id, {}); pages = pp.length; first = pp[0]||''; }
              out.push({t: it.title, caps: d.chapters.length, pages, first: first.slice(0,80), desc: (d.manga.desc||'').length, rating: d.manga.rating});
            } catch(e) { out.push({t: it.title, err: String(e)}); }
          }
          return out;
        }""")
        print(json.dumps(r, indent=1, ensure_ascii=False))
        await b.close()
asyncio.run(main())
