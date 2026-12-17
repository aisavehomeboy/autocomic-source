class Acgn extends ComicSource {
  name = "ACGN";
  key = "acgn";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/acgn.js";

  static BASE_URL = "https://comic.acgn.cc";
  static BASE_HOST = "comic.acgn.cc";
  static CSE_CX = "008124722090293425135:k7bx4juliog";
  static CSE_CALLBACK = "google.search.cse.api1";

  init() {
    this._cseConfig = null;
  }

  resolveUrl(base, raw) {
    if (!raw) return "";
    const str = String(raw).trim();
    if (!str) return "";
    if (/^https?:\/\//i.test(str)) return str;
    if (str.startsWith("//")) return "https:" + str;
    const match = /^(https?:\/\/[^/]+)/i.exec(base);
    const origin = match ? match[1] : Acgn.BASE_URL;
    if (str.startsWith("/")) return origin + str;
    const dir = base.replace(/[?#].*$/, "").replace(/\/[^/]*$/, "/");
    return dir + str;
  }

  extractPageId(href, prefix) {
    if (!href) return null;
    const clean = String(href).split(/[?#]/)[0];
    const seg = clean.split("/").filter(Boolean).pop() || "";
    if (seg.startsWith(prefix) && seg.endsWith(".htm")) {
      return seg.slice(prefix.length, -4);
    }
    return null;
  }

  async getHtml(url, headers) {
    const res = await Network.get(url, {
      Referer: `${Acgn.BASE_URL}/`,
      ...(headers || {}),
    });
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    return String(res.body || "");
  }

  async fetchCseConfig(searchPage) {
    if (this._cseConfig) return this._cseConfig;
    const url = `https://cse.google.com/cse.js?cx=${encodeURIComponent(Acgn.CSE_CX)}`;
    const script = await this.getHtml(url, { Referer: searchPage });
    const tokenMatch = /"cse_token":\s*"([^"]+)"/.exec(script);
    const libMatch = /"cselibVersion":\s*"([^"]+)"/.exec(script);
    const expMatch = /"exp":\s*(\[[^\]]*\])/.exec(script);
    if (!tokenMatch || !libMatch || !expMatch) {
      throw "Failed to parse Google CSE config";
    }
    const config = {
      token: tokenMatch[1],
      libVersion: libMatch[1],
      exp: JSON.parse(expMatch[1]).join(","),
    };
    this._cseConfig = config;
    return config;
  }

  explore = [
    {
      title: "ACGN 熱門",
      type: "multiPageComicList",
      load: async (page) => {
        const html = await this.getHtml(Acgn.BASE_URL);
        const doc = new HtmlDocument(html);
        try {
          const comics = [];
          for (const el of doc.querySelectorAll(".tabs-panel li")) {
            const link = el.querySelector("div > a");
            if (!link) continue;
            const slug = this.extractPageId(link.attributes["href"], "manhua-");
            if (!slug) continue;
            const img = el.querySelector("img");
            comics.push(
              new Comic({
                id: slug,
                title: String(link.attributes["title"] || link.text || "").trim(),
                cover: img ? this.resolveUrl(Acgn.BASE_URL, img.attributes["src"]) : "",
              })
            );
          }
          return {
            comics,
            maxPage: 1,
          };
        } finally {
          doc.dispose();
        }
      },
    },
  ];

  category = {
    title: "ACGN",
    parts: [
      {
        name: "分類",
        type: "dynamic",
        loader: async () => {
          const html = await this.getHtml(Acgn.BASE_URL);
          const doc = new HtmlDocument(html);
          try {
            const seen = new Set();
            const items = [];
            for (const link of doc.querySelectorAll('#hd a[href^="/cate-"], #hd a[href^="cate-"]')) {
              const href = String(link.attributes["href"] || "");
              const seg = href.split(/[?#]/)[0].split("/").filter(Boolean).pop() || "";
              if (!seg || seen.has(seg)) continue;
              seen.add(seg);
              const label = String(link.attributes["title"] || link.text || "")
                .replace(/漫畫$/, "")
                .trim();
              if (!label) continue;
              items.push({
                label,
                target: {
                  page: "category",
                  attributes: {
                    category: label,
                    param: seg,
                  },
                },
              });
            }
            return items;
          } finally {
            doc.dispose();
          }
        },
      },
      {
        name: "字母",
        type: "fixed",
        categories: [
          "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
          "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "0-9",
        ],
        itemType: "category",
        categoryParams: [
          "pinyin-a.htm", "pinyin-b.htm", "pinyin-c.htm", "pinyin-d.htm", "pinyin-e.htm",
          "pinyin-f.htm", "pinyin-g.htm", "pinyin-h.htm", "pinyin-i.htm", "pinyin-j.htm",
          "pinyin-k.htm", "pinyin-l.htm", "pinyin-m.htm", "pinyin-n.htm", "pinyin-o.htm",
          "pinyin-p.htm", "pinyin-q.htm", "pinyin-r.htm", "pinyin-s.htm", "pinyin-t.htm",
          "pinyin-u.htm", "pinyin-v.htm", "pinyin-w.htm", "pinyin-x.htm", "pinyin-y.htm",
          "pinyin-z.htm", "pinyin-0-9.htm",
        ],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Number(page || 1);
      const path = param || "pinyin-a.htm";
      const html = await this.getHtml(`${Acgn.BASE_URL}/${path}?page=${p}`);
      const doc = new HtmlDocument(html);
      try {
        const comics = [];
        for (const el of doc.querySelectorAll("#display .content_block")) {
          const link = el.querySelector(".list_r h2 a");
          if (!link) continue;
          const slug = this.extractPageId(link.attributes["href"], "manhua-");
          if (!slug) continue;
          const img = el.querySelector("img.thumb");
          comics.push(
            new Comic({
              id: slug,
              title: String(link.attributes["title"] || link.text || "").trim(),
              cover: img ? this.resolveUrl(Acgn.BASE_URL, img.attributes["src"]) : "",
            })
          );
        }
        const hasNext = doc.querySelector(".pager a[rel=next]") != null;
        return {
          comics,
          maxPage: hasNext ? p + 1 : p,
        };
      } finally {
        doc.dispose();
      }
    },
    optionList: [],
  };

  search = {
    loadNext: async (keyword, options, next) => {
      const query = String(keyword || "").trim();
      const searchPage = `${Acgn.BASE_URL}/searchcse?q=${encodeURIComponent(query)}`;
      const config = await this.fetchCseConfig(searchPage);
      let start = next != null ? parseInt(String(next), 10) : 0;
      if (!Number.isFinite(start) || start < 0) start = 0;

      while (true) {
        const params = [
          "rsz=filtered_cse",
          "num=20",
          "hl=zh-TW",
          "source=gcsc",
          ...(start > 0 ? [`start=${start}`] : []),
          `cselibv=${encodeURIComponent(config.libVersion)}`,
          `cx=${encodeURIComponent(Acgn.CSE_CX)}`,
          `q=${encodeURIComponent(query)}`,
          "safe=off",
          `cse_tok=${encodeURIComponent(config.token)}`,
          "sort=",
          `exp=${encodeURIComponent(config.exp)}`,
          `callback=${encodeURIComponent(Acgn.CSE_CALLBACK)}`,
          `rurl=${encodeURIComponent(searchPage)}`,
        ].join("&");
        const body = await this.getHtml(`https://cse.google.com/cse/element/v1?${params}`, {
          Referer: searchPage,
        });
        const prefix = `${Acgn.CSE_CALLBACK}(`;
        const pIdx = body.indexOf(prefix);
        const endIdx = body.lastIndexOf(")");
        if (pIdx === -1 || endIdx <= pIdx) {
          throw "Invalid Google CSE response";
        }
        const result = JSON.parse(body.slice(pIdx + prefix.length, endIdx));
        if (result.error) {
          this._cseConfig = null;
          throw "Google search refused the request, search again";
        }

        const comics = [];
        const seen = new Set();
        for (const item of result.results || []) {
          const unescapedUrl = String(item.unescapedUrl || "");
          const hostMatch = /^https?:\/\/([^/]+)/i.exec(unescapedUrl);
          if (!hostMatch || hostMatch[1].toLowerCase() !== Acgn.BASE_HOST) continue;
          const slug = this.extractPageId(unescapedUrl, "manhua-");
          if (!slug || seen.has(slug)) continue;
          const metatags = item.richSnippet && item.richSnippet.metatags;
          const ogTitle = metatags && metatags.ogTitle ? String(metatags.ogTitle) : "";
          const titleMatch = /《([^》]+)》/.exec(ogTitle);
          if (!titleMatch) continue;
          seen.add(slug);
          comics.push(
            new Comic({
              id: slug,
              title: titleMatch[1],
              cover: (metatags && metatags.ogImage) || "",
            })
          );
        }

        const pages = (result.cursor && result.cursor.pages) || [];
        let nextStart = null;
        for (const p of pages) {
          const s = parseInt(String(p.start), 10);
          if (Number.isFinite(s) && s > start) {
            nextStart = s;
            break;
          }
        }

        if (comics.length > 0 || nextStart === null) {
          return {
            comics,
            next: nextStart !== null ? String(nextStart) : null,
          };
        }
        start = nextStart;
      }
    },
    optionList: [],
  };

  getOwnText(el) {
    let out = "";
    for (const node of el.nodes) {
      if (node.type === "text") {
        out += node.text;
      }
    }
    return out.trim();
  }

  comic = {
    loadInfo: async (id) => {
      const slug = this.extractPageId(id, "manhua-") || String(id).replace(/^\/+|\/+$/g, "");
      const pageUrl = `${Acgn.BASE_URL}/manhua-${slug}.htm`;
      const html = await this.getHtml(pageUrl);
      const doc = new HtmlDocument(html);
      try {
        let titleEl = null;
        for (const a of doc.querySelectorAll(".list_navbox h3 a")) {
          if (String(a.attributes["href"] || "").includes("/manhua-")) {
            titleEl = a;
            break;
          }
        }
        if (!titleEl) {
          throw "This series was removed from the site";
        }
        const title = String(titleEl.text || "").trim();

        const fieldSpan = (label) => {
          for (const li of doc.querySelectorAll(".load01_r li.mss")) {
            if (this.getOwnText(li).startsWith(label)) {
              return li.querySelector("span");
            }
          }
          return null;
        };

        const authorSpan = fieldSpan("漫畫作者");
        const authors = authorSpan
          ? authorSpan
              .querySelectorAll("a")
              .map((a) => String(a.text || "").trim())
              .filter(Boolean)
          : [];

        const statusSpan = fieldSpan("漫畫狀態");
        const statusText = statusSpan ? String(statusSpan.text || "").trim() : "";

        const tagSet = new Set();
        const typeSpan = fieldSpan("漫畫類型");
        if (typeSpan) {
          const t = String(typeSpan.text || "").trim();
          if (t) tagSet.add(t);
        }
        const catSpan = fieldSpan("漫畫分類");
        if (catSpan) {
          for (const a of catSpan.querySelectorAll("a")) {
            const t = String(a.text || "").trim();
            if (t) tagSet.add(t);
          }
        }
        const labelSpan = fieldSpan("漫畫標籤");
        if (labelSpan) {
          for (const t of String(labelSpan.text || "").split(",")) {
            const trimmed = t.trim();
            if (trimmed) tagSet.add(trimmed);
          }
        }

        const ddList = doc.querySelectorAll(".gameshows dd");
        const descEl = ddList.length > 0 ? ddList[ddList.length - 1] : null;
        let description = descEl ? String(descEl.text || "").replace(/^[\u3000]+/, "") : "";
        if (description.startsWith(`${title}漫畫`)) {
          description = description.slice(`${title}漫畫`.length);
        }
        description = description.replace(/^[ ，]+/, "").trim();

        const coverEl = doc.querySelector(".gameshows img");
        const cover = coverEl ? this.resolveUrl(pageUrl, coverEl.attributes["src"]) : "";

        const latestSpan = fieldSpan("最新收錄");
        const dateMatch = latestSpan ? /\d{4}-\d{2}-\d{2}/.exec(String(latestSpan.text || "")) : null;
        const updateTime = dateMatch ? dateMatch[0] : "";

        const chapterEntries = [];
        for (const link of doc.querySelectorAll("#comic_chapter li a")) {
          const chId = this.extractPageId(link.attributes["href"], "view-");
          if (!chId) continue;
          chapterEntries.push({
            id: chId,
            num: Number(chId),
            name: String(link.text || "").trim() || chId,
          });
        }
        chapterEntries.sort((a, b) => a.num - b.num);
        const chapters = new Map();
        for (const ch of chapterEntries) {
          chapters.set(ch.id, ch.name);
        }

        const recommend = [];
        for (const link of doc.querySelectorAll(".danji li a")) {
          const href = String(link.attributes["href"] || "");
          if (!href.includes("/manhua-")) continue;
          const recSlug = this.extractPageId(href, "manhua-");
          if (!recSlug) continue;
          const img = link.querySelector("img");
          recommend.push(
            new Comic({
              id: recSlug,
              title: String(link.attributes["title"] || link.text || "").trim(),
              cover: img ? this.resolveUrl(pageUrl, img.attributes["src"]) : "",
            })
          );
        }

        const tags = {};
        if (authors.length > 0) tags["作者"] = authors;
        if (statusText) tags["狀態"] = [statusText];
        if (tagSet.size > 0) tags["標籤"] = Array.from(tagSet);

        return new ComicDetails({
          title,
          cover,
          description,
          tags,
          chapters,
          recommend,
          updateTime,
          url: pageUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const chId = this.extractPageId(epId, "view-") || String(epId);
      const chapterUrl = `${Acgn.BASE_URL}/view-${chId}.htm`;
      const html = await this.getHtml(chapterUrl);
      const doc = new HtmlDocument(html);
      try {
        const images = [];
        for (const el of doc.querySelectorAll("#pic_list .pic[_src]")) {
          const src = this.resolveUrl(chapterUrl, el.attributes["_src"]);
          if (src) images.push(src);
        }
        return { images };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          Referer: `${Acgn.BASE_URL}/`,
        },
      };
    },

    link: {
      domains: [Acgn.BASE_HOST],
      linkToId: (url) => {
        const match = /^https?:\/\/comic\.acgn\.cc\/manhua-([^/.]+)\.htm/i.exec(url);
        return match ? match[1] : null;
      },
    },
  };
}
