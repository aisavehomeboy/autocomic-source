/** @type {import('./_venera_.js')} */

const JCOMIC_BASE = "https://jcomic.net";
const JCOMIC_REFERER = JCOMIC_BASE + "/";
const JCOMIC_HEADERS = {
  "referer": JCOMIC_REFERER,
  "cookie": "jcomic_access=verified_user",
};

function trimTitle(raw) {
  if (!raw) return "";
  const idx = raw.lastIndexOf(" (");
  if (idx > 0) return raw.slice(0, idx).trim();
  return raw.trim();
}

function parseIdFromHref(href) {
  if (!href) return null;
  try {
    const u = href.split("?")[0];
    const parts = u.split("/").filter(Boolean);
    if (parts.length >= 2) {
      return decodeURIComponent(parts[1]);
    }
    return decodeURIComponent(parts[parts.length - 1]);
  } catch {
    return null;
  }
}

function parseEpIdFromHref(href) {
  if (!href) return null;
  const u = href.split("?")[0];
  const parts = u.split("/").filter(Boolean);
  if (parts.length >= 3) {
    return decodeURIComponent(parts[2]);
  }
  return null;
}

function decodeTrapUrl(locked) {
  const trimmed = String(locked || "").trim();
  if (!trimmed) return "";
  const withoutPrefix = trimmed.startsWith("JCOMIC_TRAP_")
    ? trimmed.slice("JCOMIC_TRAP_".length)
    : trimmed;
  const reversed = withoutPrefix.split("").reverse().join("");
  const padded = reversed + "=".repeat((4 - (reversed.length % 4)) % 4);
  return Convert.decodeUtf8(Convert.decodeBase64(padded));
}

function resolveImageUrl(src) {
  if (!src) return "";
  const val = String(src).trim();
  if (val.startsWith("//")) return "https:" + val;
  if (val.startsWith("/")) return JCOMIC_BASE + val;
  return val;
}

function extractChipTexts(container, selector) {
  const buttons = container.querySelectorAll(`${selector} button`);
  const source = buttons.length ? buttons : container.querySelectorAll(selector);
  const seen = new Set();
  const values = [];
  for (const el of source) {
    const text = (el.text || "").trim();
    if (text && !seen.has(text)) {
      seen.add(text);
      values.push(text);
    }
  }
  return values;
}

function extractNextFPages(html) {
  const images = [];
  const source = String(html || "");
  if (!source) return images;

  const pushRe = /self\.__next_f\.push\(\[1,"((?:\\.|[^"\\])*)"\]\)/g;
  let match;
  while ((match = pushRe.exec(source)) !== null) {
    let chunk;
    try {
      chunk = JSON.parse(`"${match[1]}"`);
    } catch {
      continue;
    }
    const pagesKeyIdx = chunk.indexOf('"pages":[');
    if (pagesKeyIdx === -1) continue;

    const arrStart = pagesKeyIdx + '"pages":'.length;
    let depth = 0;
    let inStr = false;
    let escaped = false;
    let arrEnd = -1;
    for (let i = arrStart; i < chunk.length; i++) {
      const ch = chunk[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\" && inStr) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (inStr) continue;
      if (ch === "[") depth++;
      else if (ch === "]") {
        depth--;
        if (depth === 0) {
          arrEnd = i + 1;
          break;
        }
      }
    }
    if (arrEnd === -1) continue;

    let pages;
    try {
      pages = JSON.parse(chunk.slice(arrStart, arrEnd));
    } catch {
      continue;
    }
    if (!Array.isArray(pages) || pages.length === 0) continue;

    const sorted = pages.slice().sort((a, b) => {
      const na = typeof a?.number === "number" ? a.number : 0;
      const nb = typeof b?.number === "number" ? b.number : 0;
      return na - nb;
    });
    for (const item of sorted) {
      let rawUrl = "";
      if (typeof item === "string") {
        rawUrl = item;
      } else if (item && typeof item === "object") {
        const imgObj = item.image;
        if (typeof imgObj === "string") {
          rawUrl = imgObj;
        } else if (imgObj && typeof imgObj === "object") {
          rawUrl = imgObj.url || imgObj.src || imgObj.fallback || "";
        }
        if (!rawUrl) {
          rawUrl = item.url || item.src || item.fallback || "";
        }
      }
      const resolved = resolveImageUrl(rawUrl);
      if (resolved) images.push(resolved);
    }
    if (images.length > 0) return images;
  }
  return images;
}

function parseComicCard(card) {
  try {
    const link = card.querySelector('a[href^="/eps/"], a[href^="/page/"]');
    if (!link) return null;
    const href = link.attributes["href"];
    const id = parseIdFromHref(href);
    if (!id) return null;

    const img = card.querySelector("img.comic-thumb") || card.querySelector("img");
    const cover = img && img.attributes
      ? resolveImageUrl(img.attributes["data-src"] || img.attributes["src"])
      : "";

    const titleEl = card.querySelector("p.comic-title, h2.comic-title, h3.comic-title");
    const rawTitle = titleEl ? titleEl.text.trim() : id;
    const title = trimTitle(rawTitle);

    const authors = extractChipTexts(card, 'a[href^="/author/"]');
    const subTitle = authors.join(" ");
    const tags = extractChipTexts(card, 'a[href^="/cat/"]');

    const dateEl = card.querySelector("p.comic-date");
    const description = dateEl ? dateEl.text.trim() : "";

    return new Comic({
      id,
      title,
      subTitle,
      cover,
      tags,
      language: "zh-Hant",
      description,
    });
  } catch (e) {
    return null;
  }
}

function parseMaxPage(doc, currentPage = 1) {
  const pag = doc.querySelector("nav.pagination") || doc.querySelector("ul.pagination");
  if (!pag) return currentPage > 1 ? currentPage : 1;
  let max = currentPage > 1 ? currentPage : 1;
  for (const a of pag.querySelectorAll("a")) {
    const t = (a.text || "").trim();
    const n = parseInt(t, 10);
    if (!Number.isNaN(n) && String(n) === t && n > max) max = n;
  }
  const hasNext = Boolean(
    pag.querySelector('a[rel="next"]') ||
    pag.querySelector("li.active")?.nextElementSibling
  );
  if (hasNext && max <= currentPage) {
    max = currentPage + 1;
  }
  return max;
}

function parseComicList(doc) {
  const cards = doc.querySelectorAll(
    'article.comic-card, div.row.col-lg-4.col-md-6.col-xs-12, div.row.col-md-6.col-xs-12'
  );
  const result = [];
  for (const card of cards) {
    const c = parseComicCard(card);
    if (c) result.push(c);
  }
  return result;
}

class JComic extends ComicSource {
  name = "jcomic.net";
  key = "jcomic";

  version = "1.0.2";
  minAppVersion = "1.4.6";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/jcomic.js";

  currentComic = null;

  _buildUrl(path) {
    if (path.startsWith("http://") || path.startsWith("https://")) return path;
    if (!path.startsWith("/")) path = "/" + path;
    return JCOMIC_BASE + path;
  }

  init() {}

  explore = [
    {
      title: "JComic",
      type: "multiPageComicList",
      load: async (page) => {
        const currentPage = Number(page || 1);
        const cat = "最近更新";
        const encoded = encodeURIComponent(cat);
        const path = currentPage === 1 ? `/cat/${encoded}` : `/cat/${encoded}/${currentPage}`;
        const url = this._buildUrl(path);

        const resp = await Network.get(url, JCOMIC_HEADERS);
        if (resp.status !== 200) throw new Error(resp.status);

        const doc = new HtmlDocument(resp.body);
        try {
          const comics = parseComicList(doc);
          const maxPage = parseMaxPage(doc, currentPage);
          return { comics, maxPage };
        } finally {
          doc.dispose();
        }
      },
    },
  ];

  category = {
    title: "jcomic.net",
    parts: [
      {
        name: "分類",
        type: "fixed",
        categories: [
          "最近更新",
          "隨機",
          "全彩",
          "長篇",
          "單行本",
          "同人",
          "短篇",
          "Cosplay",
          "歐美",
          "WEBTOON",
          "圓神領域",
          "碧藍幻想",
          "CG雜圖",
          "英語 ENG",
          "生肉",
          "純愛",
          "百合花園",
          "耽美花園",
          "偽娘哲學",
          "後宮閃光",
          "扶他樂園",
          "姐姐系",
          "妹妹系",
          "SM",
          "性轉換",
          "足の恋",
          "重口地帶",
          "人妻",
          "NTR",
          "強暴",
          "非人類",
          "艦隊收藏",
          "Love Live",
          "SAO 刀劍神域",
          "Fate",
          "東方",
          "禁書目錄",
        ],
        itemType: "category",
        categoryParams: [
          "最近更新",
          "隨機",
          "全彩",
          "長篇",
          "單行本",
          "同人",
          "短篇",
          "Cosplay",
          "歐美",
          "WEBTOON",
          "圓神領域",
          "碧藍幻想",
          "CG雜圖",
          "英語 ENG",
          "生肉",
          "純愛",
          "百合花園",
          "耽美花園",
          "偽娘哲學",
          "後宮閃光",
          "扶他樂園",
          "姐姐系",
          "妹妹系",
          "SM",
          "性轉換",
          "足の恋",
          "重口地帶",
          "人妻",
          "NTR",
          "強暴",
          "非人類",
          "艦隊收藏",
          "Love Live",
          "SAO 刀劍神域",
          "Fate",
          "東方",
          "禁書目錄",
        ],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const currentPage = Number(page || 1);
      const encoded = encodeURIComponent(param || "最近更新");
      const path = currentPage === 1 ? `/cat/${encoded}` : `/cat/${encoded}/${currentPage}`;
      const url = this._buildUrl(path);

      const resp = await Network.get(url, JCOMIC_HEADERS);
      if (resp.status !== 200) throw new Error(resp.status);

      const doc = new HtmlDocument(resp.body);
      try {
        const comics = parseComicList(doc);
        const maxPage = parseMaxPage(doc, currentPage);
        return { comics, maxPage };
      } finally {
        doc.dispose();
      }
    },
    optionList: [],
    ranking: null,
  };

  search = {
    load: async (keyword, options, page) => {
      const currentPage = Number(page || 1);
      const kw = (keyword || "").trim();
      if (!kw) {
        return { comics: [], maxPage: 1 };
      }
      const mode = (options && options[0]) || "search";
      const encoded = encodeURIComponent(kw);
      const path = currentPage === 1 ? `/${mode}/${encoded}` : `/${mode}/${encoded}/${currentPage}`;
      const url = this._buildUrl(path);

      const resp = await Network.get(url, JCOMIC_HEADERS);
      if (resp.status !== 200) throw new Error(resp.status);

      const doc = new HtmlDocument(resp.body);
      try {
        const comics = parseComicList(doc);
        const maxPage = parseMaxPage(doc, currentPage);
        return { comics, maxPage };
      } finally {
        doc.dispose();
      }
    },
    optionList: [
      {
        type: "select",
        options: [
          "search-默认",
          "author-作者",
          "cat-分类",
        ],
        label: "搜索类型",
        default: null,
      },
    ],
    enableTagsSuggestions: false,
  };

  comic = {
    loadInfo: async (id) => {
      const encodedId = encodeURIComponent(id);
      const epsUrl = this._buildUrl(`/eps/${encodedId}`);
      let resp = await Network.get(epsUrl, JCOMIC_HEADERS);
      let isPageFallback = false;
      if (resp.status !== 200) {
        const pageUrl = this._buildUrl(`/page/${encodedId}`);
        resp = await Network.get(pageUrl, JCOMIC_HEADERS);
        isPageFallback = true;
      }
      if (resp.status !== 200) throw new Error(resp.status);

      const doc = new HtmlDocument(resp.body);
      try {
        const infoBlock =
          doc.querySelector("section.comic-card.eps-info") ||
          doc.querySelector("section.eps-info") ||
          doc.querySelector("div.row.col-md-6.col-xs-12") ||
          doc.querySelector("main");
        if (!infoBlock) {
          throw new Error("failed to parse comic info");
        }

        const titleEl = infoBlock.querySelector("h1.comic-title, p.comic-title, h1.list-title, h1");
        const rawTitle = titleEl ? titleEl.text.trim() : id;
        const title = trimTitle(rawTitle);
        let totalPages = 1;
        const pageMatch = /\((\d+)\)/.exec(rawTitle);
        if (pageMatch) {
          totalPages = parseInt(pageMatch[1], 10) || 1;
        }

        const img = infoBlock.querySelector("img.comic-thumb") || infoBlock.querySelector("img");
        const cover = img && img.attributes
          ? resolveImageUrl(img.attributes["data-src"] || img.attributes["src"])
          : "";

        const authors = extractChipTexts(infoBlock, 'a[href^="/author/"]');
        const categories = extractChipTexts(infoBlock, 'a[href^="/cat/"]');

        const dateEls = Array.from(infoBlock.querySelectorAll("p.comic-date"));
        let uploadTime = "";
        for (const dEl of dateEls) {
          const text = (dEl.text || "").trim();
          if (/\d{4}-\d{2}-\d{2}/.test(text)) {
            uploadTime = text;
            break;
          }
          if (!uploadTime && text) uploadTime = text;
        }

        const eps = [];
        if (!isPageFallback) {
          const epSection = doc.querySelector("section.eps-list") || doc;
          const allPageLinks = epSection.querySelectorAll('a[href^="/page/"]');
          const seenEps = new Set();
          for (const a of allPageLinks) {
            const href = a.attributes["href"];
            const linkComicId = parseIdFromHref(href);
            if (linkComicId === id) {
              const epId = parseEpIdFromHref(href);
              if (epId && !seenEps.has(epId)) {
                seenEps.add(epId);
                let text = (a.text || "").trim();
                if (!text) {
                  const btn = a.querySelector("button");
                  if (btn) text = (btn.text || "").trim();
                }
                eps.push({
                  id: epId,
                  title: text || `第${epId}話`,
                });
              }
            }
          }
        }

        const tags = new Map();
        if (authors.length) tags.set("authors", authors);
        if (categories.length) tags.set("categories", categories);

        const chapters = new Map();
        if (eps.length > 0) {
          for (const ep of eps) {
            chapters.set(ep.id, ep.title);
          }
        } else {
          chapters.set("", "单章节");
        }

        this.currentComic = {
          id,
          title,
          cover,
          authors,
          categories,
          eps,
        };

        return new ComicDetails({
          title,
          cover,
          tags,
          chapters,
          maxPage: totalPages,
          thumbnails: cover ? [cover] : [],
          uploadTime,
          url: epsUrl,
          recommend: undefined,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const encodedComicId = encodeURIComponent(comicId);
      let path = `/page/${encodedComicId}`;
      if (epId) {
        path += "/" + encodeURIComponent(epId);
      }
      const url = JCOMIC_BASE + path;

      const resp = await Network.get(url, JCOMIC_HEADERS);
      if (resp.status !== 200) throw new Error(resp.status);

      const nextImages = extractNextFPages(resp.body);
      if (nextImages.length > 0) {
        return { images: nextImages };
      }

      const doc = new HtmlDocument(resp.body);
      try {
        const readerImgs = doc.querySelectorAll("div.reader-pages img");
        const imgs = readerImgs.length ? readerImgs : doc.querySelectorAll("img.comic-thumb");
        const images = [];
        for (const img of imgs) {
          const attrs = img.attributes || {};
          const locked = attrs["data-locked"];
          if (locked) {
            const decoded = decodeTrapUrl(locked);
            if (decoded) images.push(resolveImageUrl(decoded));
          } else {
            const raw = attrs["data-src"] || attrs["src"];
            if (raw) images.push(resolveImageUrl(raw));
          }
        }
        return { images };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: (url) => {
      return {
        url,
        headers: JCOMIC_HEADERS,
      };
    },

    onThumbnailLoad: (url) => {
      return {
        url,
        headers: JCOMIC_HEADERS,
      };
    },

    onClickTag: (namespace, tag) => {
      return {
        page: "category",
        attributes: {
          category: "分類",
          param: tag,
        },
      };
    },

    link: {
      domains: ["jcomic.net"],
      linkToId: (url) => {
        const reg = /https?:\/\/jcomic\.net\/(?:eps|page)\/([^\/?#]+)(?:\/[^\/?#]+)?/;
        const m = reg.exec(url);
        if (!m) throw new Error("Invalid jcomic url");
        return decodeURIComponent(m[1]);
      },
    },
  };
}
