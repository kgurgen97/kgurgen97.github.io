"""Builds index.html, hy/index.html, ru/index.html and sitemap.xml.

To change wording, edit text/en.json, text/hy.json or text/ru.json and run:
    python3 _build/build.py
Layout is in page.html, style.css and site.js. Publications come from ORCID: visitors get the current list from
site.js, and each build writes the list of that moment into the pages for search engines.
"""
import datetime, html, json, pathlib, re, urllib.request

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent
SITE = "https://gurgenkarapetyan.is-a.dev/"
ORCID = "0009-0005-5509-2576"
SCHOLAR = "https://scholar.google.com/citations?user=DuHngykAAAAJ"
NOW = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()  # Google wants a full date and time here
TODAY = NOW[:10]
LANGS = {  # code: (path, name, Open Graph locale). English is the default: it is the page at the root
    "en": ("", "English", "en_US"),
    "hy": ("hy/", "Հայերեն", "hy_AM"),
    "ru": ("ru/", "Русский", "ru_RU"),
}
STRIPES = '<path fill="{}" d="M0 0h60v20H0z"/><path fill="{}" d="M0 20h60v20H0z"/><path fill="{}" d="M0 40h60v20H0z"/>'
FLAGS = {  # drawn here because Windows has no flag emoji
    "en": '<path fill="#012169" d="M0 0h60v60H0z"/><path stroke="#fff" stroke-width="13" d="m0 0 60 60M60 0 0 60"/>'
          '<path stroke="#c8102e" stroke-width="5" d="m0 0 60 60M60 0 0 60"/><path stroke="#fff" stroke-width="21" d="M30 0v60M0 30h60"/>'
          '<path stroke="#c8102e" stroke-width="12" d="M30 0v60M0 30h60"/>',
    "hy": STRIPES.format("#d90012", "#0033a0", "#f2a800"),
    "ru": STRIPES.format("#fff", "#0039a6", "#d52b1e"),
}
WORK_TYPES = ["preprint", "book-chapter", "book", "conference-paper", "conference-abstract",
              "conference-poster", "dissertation-thesis", "data-set", "report", "software"]
TEXT = {code: json.loads((HERE / "text" / f"{code}.json").read_text("utf-8")) for code in LANGS}
esc = html.escape


def orcid_works():
    """Public works, newest first. Same rules as publications() in site.js."""
    ask = urllib.request.Request(f"https://pub.orcid.org/v3.0/{ORCID}/works", headers={"Accept": "application/json"})
    with urllib.request.urlopen(ask, timeout=30) as answer:
        groups = json.load(answer)["group"]
    works = []
    for versions in (sorted(g["work-summary"], key=lambda v: -int(v["display-index"])) for g in groups):
        pick = lambda get: next(filter(None, map(get, versions)), "")
        ids = lambda v: (v["external-ids"] or {}).get("external-id") or []
        date = pick(lambda v: v["publication-date"]) or {}
        part = lambda k: (date.get(k) or {}).get("value") or ""
        doi = pick(lambda v: next((e["external-id-value"] for e in ids(v) if e["external-id-type"] == "doi" and e["external-id-relationship"] == "self"), ""))
        url = pick(lambda v: (v["url"] or {}).get("value", ""))
        works.append({
            "title": re.sub(r"</?[a-zA-Z][^>]*>", "", versions[0]["title"]["title"]["value"]),
            "href": "https://doi.org/" + re.sub(r"^https?://(dx\.)?doi\.org/", "", doi) if doi
                    else url if re.match("https?:", url) else f"https://orcid.org/{ORCID}",
            "type": versions[0]["type"], "venue": pick(lambda v: (v["journal-title"] or {}).get("value")), "year": part("year"),
            "when": [part(k).zfill(4) for k in ("year", "month", "day")],
        })
    return sorted(works, key=lambda w: w["when"], reverse=True)


WORKS = orcid_works()


def paper(work, types):
    about = ", ".join(filter(None, [types.get(work["type"]), work["venue"], work["year"]]))
    return f'        <li><a href="{esc(work["href"])}">{esc(work["title"])}</a><p>{esc(about)}</p></li>'


def pills(items):
    return '<ul class="pills">' + "".join(f"<li>{esc(i)}</li>" for i in items) + "</ul>"


def card(t, key, art, wait):
    return f'''      <article class="card reveal" style="--wait:{wait}s">
        <div class="art" data-art="{art}"></div>
        <div class="card-text">
          <h3>{esc(t[key + "_title"])}</h3>
          <p>{esc(t[key + "_text"])}</p>
          {pills(t[key + "_pills"])}
        </div>
      </article>'''


def row(when, role, *rest):
    place = f"<b>{esc(rest[0])}</b> " if len(rest) == 2 else ""
    return f'''      <li class="row reveal">
        <p class="when">{esc(when)}</p>
        <div><h3>{esc(role)}</h3><p>{place}{esc(rest[-1])}</p></div>
      </li>'''


def group(title, items):
    return f'''        <div class="group">
          <h3>{esc(title)}</h3>
          {pills(items)}
        </div>'''


def tile(title, note, href, me=' rel="me"'):
    return f'        <a class="tile"{me} href="{esc(href)}"><b>{esc(title)}</b><span>{esc(note)}</span></a>'


def person(code, t):
    profile = {
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        "url": SITE + LANGS[code][0],
        "name": t["page_title"],
        "inLanguage": code,
        "dateModified": NOW,
        "mainEntity": {
            "@type": "Person",
            "@id": SITE + "#person",
            "name": t["name"],
            "alternateName": [o["name"] for c, o in TEXT.items() if c != code],
            "description": t["ld_description"],
            "url": SITE,
            "email": "mailto:karagurgen23@gmail.com",
            "jobTitle": t["ld_jobs"],
            "worksFor": {"@type": "ResearchOrganization", "name": t["ld_org"], "url": "https://sczhe.sci.am/"},
            "address": {"@type": "PostalAddress", "addressLocality": t["ld_city"], "addressCountry": "AM"},
            "knowsAbout": t["ld_topics"],
            "funding": {
                "@type": "Grant",
                "identifier": "25AA-4A009",
                "funder": {"@type": "Organization", "name": t["ld_funder"], "url": "https://www.hesc.am/"},
            },
            "sameAs": [
                "https://github.com/kgurgen97", SCHOLAR, f"https://orcid.org/{ORCID}",
                "https://www.linkedin.com/in/gurgen-karapetyan-172612274/", "https://t.me/CATGCCTAT",
                "https://sczhe.sci.am/gurgen-karapetyan/",
            ],
        },
    }
    website = {  # Google takes the name of the site from the home page
        "@context": "https://schema.org",
        "@type": "WebSite",
        "@id": SITE + "#website",
        "url": SITE,
        "name": TEXT["en"]["name"],
        "alternateName": [TEXT["hy"]["name"], TEXT["ru"]["name"]],
    }
    return json.dumps([website, profile] if code == "en" else profile, ensure_ascii=False, indent=1)


def flag(code, current):
    path, name, _ = LANGS[code]
    here = ' aria-current="true"' if current else ""
    return (f'<a href="/{path}" lang="{code}" hreflang="{code}" aria-label="{name}" title="{name}"{here}>'
            f'<svg viewBox="0 0 60 60" aria-hidden="true">{FLAGS[code]}</svg></a>')


def alternates(tag):
    links = [(c, SITE + p) for c, (p, _, _) in LANGS.items()] + [("x-default", SITE)]
    return [f'<{tag} rel="alternate" hreflang="{c}" href="{u}"' for c, u in links]


def page(code):
    t = TEXT[code]
    path, _, locale = LANGS[code]
    link = lambda href, text: f'<a href="{esc(href)}">{text}</a>'
    words = {"loading": t["pubs_loading"], "failed": t["pubs_failed"], "more": t["pubs_more"],
             "types": dict(zip(WORK_TYPES, t["work_types"]))}
    values = {k: esc(v) for k, v in t.items() if isinstance(v, str)} | {
        "lang": code, "locale": locale, "url": SITE + path, "site": SITE, "orcid": ORCID, "scholar_url": esc(SCHOLAR),
        "share": "share.jpg" if code == "en" else f"share-{code}.jpg",
        "alternates": "\n".join(a + ">" for a in alternates("link")),
        "ld": person(code, t).replace("</", "<\\/"),
        "langs": "".join(flag(c, c == code) for c in LANGS),
        "cards": "\n".join([card(t, "micro", "microscope", 0), card(t, "mol", "gel", .1), card(t, "bio", "reads", .2)]),
        "rows": "\n".join(row(*t[k]) for k in ("exp1", "exp2", "exp3")),
        "fund_rows": row(*t["fund1"]),
        "tools": "\n".join([
            group(t["tools_groups"][0], ["Python", "Bash", "SQL", "Git", "Linux", "Jupyter", "AWS"]),
            group(t["tools_groups"][1], ["pandas", "NumPy"] + t["tools_data_pills"]),
            group(t["tools_groups"][2], t["tools_bio_pills"] + ["IGV"]),
        ]),
        "pubs": esc(t["pubs_intro"]).replace("{orcid}", link(f"https://orcid.org/{ORCID}", "ORCID")).replace("{scholar}", link(SCHOLAR, "Google Scholar")),
        "words": esc(json.dumps(words, ensure_ascii=False)),
        "papers": "\n".join(paper(w, words["types"]) for w in WORKS),
        "tiles": "\n".join([
            tile(t["contact_email"], "karagurgen23@gmail.com", "mailto:karagurgen23@gmail.com", ""),
            tile("Telegram", "@CATGCCTAT", "https://t.me/CATGCCTAT"),
            tile("LinkedIn", "gurgen-karapetyan", "https://www.linkedin.com/in/gurgen-karapetyan-172612274/"),
            tile("GitHub", "kgurgen97", "https://github.com/kgurgen97"),
            tile("Google Scholar", t["contact_scholar"], SCHOLAR),
            tile("ORCID", ORCID, f"https://orcid.org/{ORCID}"),
        ]),
        "names": ", ".join([esc(t["name"])] + [f'<span lang="{c}">{esc(o["name"])}</span>' for c, o in TEXT.items() if c != code]),
    }
    return re.sub(r"\{\{(\w+)\}\}", lambda m: values[m[1]], (HERE / "page.html").read_text("utf-8"))


for code, (path, _, _) in LANGS.items():
    assert TEXT[code].keys() == TEXT["en"].keys(), f"{code}.json and en.json have different keys"
    assert len(TEXT[code]["work_types"]) == len(WORK_TYPES), f"{code}.json: work_types"
    (ROOT / path).mkdir(exist_ok=True)
    (ROOT / path / "index.html").write_text(page(code), "utf-8")

same = "\n".join("    " + a + "/>" for a in alternates("xhtml:link"))
urls = "\n".join(f"  <url>\n    <loc>{SITE}{p}</loc>\n    <lastmod>{TODAY}</lastmod>\n{same}\n  </url>" for p, _, _ in LANGS.values())
(ROOT / "sitemap.xml").write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
{urls}
</urlset>
''', "utf-8")
print("Built:", ", ".join("/" + p for p, _, _ in LANGS.values()))
