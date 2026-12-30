import asyncio
import json
import requests
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8898/index.html#/home"
INIT = open("/home/ubuntu/manga_app/test/init.js", encoding="utf-8").read()
REF = {
    "imagizer.imageshack.com": "https://manhwaweb.com/",
    "img1mw.xyz": "https://manhwaweb.com/",
    "img2mw.xyz": "https://manhwaweb.com/",
    "uploads.manhwaweb.com": "https://manhwaweb.com/",
    "cdn.readdetectiveconan.com": "https://mangapill.com/",
    "uploads.mangadex.org": "https://mangadex.org/",
    "mangadex.network": "https://mangadex.org/",
    "s4.anilist.co": "https://anilist.co/",
    "img.anili.st": "https://anilist.co/",
}

VERIFIED_FIXTURES = {
    # Título probado en la auditoría: tiene capítulos en español y páginas activas.
    "mangadex": "dc07afaa-643a-4bf4-a9d0-b21ecc101736",
}


def check_image(url, source):
    if not url:
        return {"status": "no-url"}
    host = requests.utils.urlparse(url).hostname or ""
    ref = next((v for k, v in REF.items() if host == k or host.endswith("." + k)), None)
    headers = {"User-Agent": "KawaiiManga/1.0 (Android; +https://kawaiimanga.app)" if source == "mangadex" else
               "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36"}
    if ref:
        headers["Referer"] = ref
    try:
        with requests.get(url, headers=headers, timeout=25, stream=True) as r:
            return {"status": r.status_code, "content_type": r.headers.get("content-type", ""), "host": host}
    except Exception as e:
        return {"status": "error", "error": str(e), "host": host}


async def main():
    errors = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path="/usr/bin/chromium",
                                          args=["--no-sandbox", "--disable-dev-shm-usage"])
        page = await browser.new_page(ignore_https_errors=True)
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.add_init_script(INIT)
        await page.goto(BASE, wait_until="load")
        payload = await page.evaluate("""async (verifiedFixtures) => {
          const out=[];
          for (const p of API.SOURCES) {
            const row={id:p.id,name:p.name,metaOnly:!!p.metaOnly};
            try { row.genres=(p.genres()||[]).length; } catch(e) { row.genreError=String(e); }
            try { const h=await p.home(); row.homeRows=(h.rows||[]).map(x=>({title:x.title,count:(x.items||[]).length})); row.homeItems=(h.hero||[]).length; } catch(e) { row.homeError=String(e); }
            try { const b=await p.browse({type:'todos',genre:'',order:'popular',page:0}); row._page0=(b.items||[]).map(x=>x.src+':'+x.id); row.browseCount=(b.items||[]).length; row.hasMore=!!b.hasMore; row.browseFirst=b.items&&b.items[0]?{id:b.items[0].id,title:b.items[0].title,cover:b.items[0].cover}:null; } catch(e) { row.browseError=String(e); }
            try { const next=await p.browse({type:'todos',genre:'',order:'popular',page:1}); const ids=new Set(row._page0||[]); row.secondPageCount=(next.items||[]).length; row.secondPageHasMore=!!next.hasMore; row.secondPageOverlap=(next.items||[]).filter(x=>ids.has(x.src+':'+x.id)).length; } catch(e) { row.secondPageError=String(e); }
            delete row._page0;
            try { const s=await p.search('Solo Leveling',0); row.searchCount=(s.items||[]).length; row.searchFirst=s.items&&s.items[0]?{id:s.items[0].id,title:s.items[0].title,cover:s.items[0].cover}:null; } catch(e) { row.searchError=String(e); }
            if (!p.metaOnly) {
              const sample=(row.searchFirst&&row.searchFirst.id)?row.searchFirst:row.browseFirst;
              const detailId=verifiedFixtures[p.id]||(sample&&sample.id);
              if (detailId) {
                try {
                  const d=await p.detail(detailId); row.detailId=detailId; row.detailTitle=d.manga&&d.manga.title; row.chapterCount=(d.chapters||[]).length;
                  const c=(d.chapters||[])[0];
                  if(c) { row.firstChapter={id:c.id,label:c.label}; try { const imgs=await p.pages(c.id,detailId,{},c); row.firstChapter.pages=imgs.length; row.firstChapter.samplePage=imgs[0]||''; } catch(e) { row.firstChapter.error=String(e); } }
                  row.detailCover=(d.manga&&d.manga.cover)||sample.cover||'';
                } catch(e) { row.detailError=String(e); }
              }
            } else {
              try { const sample=row.searchFirst||row.browseFirst; const d=await p.detail(sample.id); row.metaDetailTitle=d.manga&&d.manga.title; row.metaChapterCount=(d.chapters||[]).length; } catch(e) { row.metaDetailError=String(e); }
              row.readerSupported=false;
            }
            out.push(row);
          }
          return out;
        }""", VERIFIED_FIXTURES)
        await browser.close()

    for row in payload:
        row["sampleCoverCheck"] = check_image(row.get("detailCover") or (row.get("browseFirst") or {}).get("cover"), row["id"])
        if row.get("firstChapter", {}).get("samplePage"):
            row["samplePageCheck"] = check_image(row["firstChapter"]["samplePage"], row["id"])
    result = {"providers": payload, "pageErrors": errors}
    path = "/home/ubuntu/manga_app/test/provider-runtime-results.json"
    with open(path, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    print("Saved:", path)


asyncio.run(main())
