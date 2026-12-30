import asyncio, json
from playwright.async_api import async_playwright

INIT = open("/home/ubuntu/manga_app/test/init.js").read()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        pg = await (await b.new_context()).new_page()
        await pg.add_init_script(INIT)
        await pg.goto("http://127.0.0.1:8898/index.html#/home", wait_until="load")
        await pg.wait_for_timeout(600)
        r = await pg.evaluate("""async () => {
          const out = {};
          for (const s of API.SOURCES) {
            const o = {name: s.name};
            try { const h = await s.home(); o.home = h.rows.map(r=>r.title+':'+r.items.length).join(' | '); o.hero = h.hero.length; }
            catch(e){ o.homeErr = String(e); }
            try { const b1 = await s.browse({page:0}); o.browse = b1.items.length; o.sample = b1.items[0] ? b1.items[0].title + ' :: ' + b1.items[0].cover.slice(0,60) : 'none'; }
            catch(e){ o.browseErr = String(e); }
            try { const s1 = await s.search('solo leveling',0); o.search = s1.items.length; }
            catch(e){ o.searchErr = String(e); }
            if (!s.metaOnly) {
              try {
                const g = await s.browse({genre: s.genres()[0].id, page:0});
                o.genre = s.genres()[0].name + '=' + g.items.length;
              } catch(e){ o.genreErr = String(e); }
              try {
                const b2 = await s.browse({page:0});
                const it = b2.items[0];
                const d = await s.detail(it.id);
                o.detail = d.manga.title + ' / cap ' + d.chapters.length;
                if (d.chapters.length) {
                  const ch = d.chapters[0];
                  const pages = await s.pages(ch.id, it.id, {});
                  o.pages = pages.length + ' :: ' + (pages[0]||'').slice(0,70);
                }
              } catch(e){ o.detailErr = String(e); }
            } else {
              try { const d = await s.detail('86399'); o.detail = d.manga.title; } catch(e){ o.detailErr = String(e); }
            }
            out[s.id] = o;
          }
          return out;
        }""")
        print(json.dumps(r, indent=1, ensure_ascii=False)[:4000])
        await b.close()

asyncio.run(main())
