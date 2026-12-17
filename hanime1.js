/** @type {import('./_venera_.js')} */
class Hanime1 extends ComicSource {
  name = "Hanime1.me";
  key = "hanime1";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/hanime1.js";

  settings = {
    domains: {
      title: "主域名",
      type: "input",
      default: "hanimeone.me",
    },
  };

  get baseUrl() {
    let domain = "hanimeone.me";
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) domain = String(val).trim();
    } catch (_) {}
    if (!/^https?:\/\//i.test(domain)) domain = "https://" + domain;
    return domain.replace(/\/+$/, "");
  }

  get comicHomepage() {
    return `${this.baseUrl}/comics`;
  }

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      Referer: this.baseUrl + "/",
    };
  }

  resolveUrl(url) {
    if (!url) return "";
    const s = String(url).trim();
    if (!s) return "";
    if (s.startsWith("//")) return "https:" + s;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith("/")) return this.baseUrl + s;
    return this.baseUrl + "/" + s;
  }

  toPath(url) {
    if (!url) return "";
    const s = String(url).trim();
    const match = /^https?:\/\/[^/]+(\/.*)$/i.exec(s);
    if (match) return match[1];
    return s.startsWith("/") ? s : "/" + s;
  }

  ownText(el) {
    if (!el) return "";
    try {
      return el.nodes
        .filter((n) => n.type === "text")
        .map((n) => n.text)
        .join("")
        .trim();
    } catch (_) {
      return String(el.text || "").trim();
    }
  }

  extraSrc(srcset) {
    if (!srcset) return "";
    return String(srcset).split(",")[0].trim().split(/\s+/)[0] || "";
  }

  comicDivToManga(el) {
    const link = el.querySelector("a");
    if (!link) return null;
    const href = link.attributes["href"];
    if (!href) return null;
    const titleEl = el.querySelector("div.comic-rows-videos-title");
    const img = el.querySelector("img");
    const coverSrc = img
      ? this.extraSrc(img.attributes["data-srcset"] || img.attributes["src"] || img.attributes["data-src"])
      : "";
    return new Comic({
      id: this.toPath(href),
      title: titleEl ? String(titleEl.text || "").trim() : "",
      cover: this.resolveUrl(coverSrc),
    });
  }

  collectSectionComics(doc, headingText) {
    const comics = [];
    let targetH3 = null;
    for (const h3 of doc.querySelectorAll("h3")) {
      if (this.ownText(h3).includes(headingText) || String(h3.text || "").includes(headingText)) {
        targetH3 = h3;
        break;
      }
    }
    if (!targetH3) return comics;

    let sibling = targetH3.nextElementSibling;
    while (sibling) {
      if (String(sibling.localName || "").toLowerCase() === "h3") break;
      if (Array.isArray(sibling.classNames) && sibling.classNames.includes("comic-rows-videos-div")) {
        const comic = this.comicDivToManga(sibling);
        if (comic) comics.push(comic);
      } else {
        for (const div of sibling.querySelectorAll("div.comic-rows-videos-div")) {
          const comic = this.comicDivToManga(div);
          if (comic) comics.push(comic);
        }
      }
      sibling = sibling.nextElementSibling;
    }
    return comics;
  }

  explore = [
    {
      title: "發燒漫畫",
      type: "multiPageComicList",
      load: async (page) => {
        const res = await Network.get(this.comicHomepage, this.headers);
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        const doc = new HtmlDocument(res.body);
        try {
          return {
            comics: this.collectSectionComics(doc, "發燒漫畫"),
            maxPage: 1,
          };
        } finally {
          doc.dispose();
        }
      },
    },
    {
      title: "最新上傳",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Math.max(1, Number(page || 1));
        const res = await Network.get(`${this.comicHomepage}?page=${p}`, this.headers);
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        const doc = new HtmlDocument(res.body);
        try {
          const comics = this.collectSectionComics(doc, "最新上傳");
          const hasNext = doc.querySelector("ul.pagination a[rel='next']") !== null;
          return {
            comics: comics,
            maxPage: hasNext ? p + 1 : p,
          };
        } finally {
          doc.dispose();
        }
      },
    },
  ];

  category = {
    title: "Hanime1.me",
    parts: [
      {
        name: "排序",
        type: "fixed",
        categories: ["最新", "熱門：本日", "熱門：本週", "熱門：所有"],
        itemType: "category",
        categoryParams: ["", "popular-today", "popular-week", "popular"],
      },
    ],
    enableRankingPage: false,
  };

  async searchComics(query, sort, page) {
    const p = Math.max(1, Number(page || 1));
    let url = `${this.comicHomepage}/search?query=${encodeURIComponent(query)}&page=${p}`;
    if (sort) url += `&sort=${encodeURIComponent(sort)}`;
    const res = await Network.get(url, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      const comics = [];
      const topRow = doc.querySelector("div#comics-search-tag-top-row");
      const container = topRow ? topRow.nextElementSibling : null;
      const items = container
        ? container.querySelectorAll("div.comic-rows-videos-div")
        : doc.querySelectorAll("div.comic-rows-videos-div");
      for (const div of items) {
        const comic = this.comicDivToManga(div);
        if (comic) comics.push(comic);
      }
      const hasNext = doc.querySelector("ul.pagination a[rel='next']") !== null;
      return {
        comics: comics,
        maxPage: hasNext ? p + 1 : p,
      };
    } finally {
      doc.dispose();
    }
  }

  categoryComics = {
    load: async (category, param, options, page) => {
      const sort = param || "";
      return await this.searchComics("", sort, page);
    },
    optionList: [],
  };

  search = {
    load: async (keyword, options, page) => {
      const sortMap = {
        all: "",
        today: "popular-today",
        week: "popular-week",
        popular: "popular",
      };
      const opt = options && options[0] ? options[0] : "all";
      const sort = sortMap[opt] !== undefined ? sortMap[opt] : "";
      return await this.searchComics(String(keyword || "").trim(), sort, page);
    },
    optionList: [
      {
        label: "排序",
        options: ["all-最新", "today-熱門：本日", "week-熱門：本週", "popular-熱門：所有"],
      },
    ],
    enableTagsSuggestions: false,
  };

  comic = {
    loadInfo: async (id) => {
      const path = this.toPath(id);
      const requestUrl = this.resolveUrl(path);
      const res = await Network.get(requestUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const h3 = doc.querySelector("h3.title.comics-metadata-top-row");
        const brief = h3 ? h3.parent : null;
        const title = h3 ? String(h3.text || "").trim() : "";

        let cover = "";
        const briefParent = brief ? brief.parent : null;
        const coverImg = briefParent ? briefParent.querySelector("div.col-md-4 img") : null;
        if (coverImg) {
          cover = this.resolveUrl(
            this.extraSrc(coverImg.attributes["data-srcset"] || coverImg.attributes["src"])
          );
        }

        const selectInfo = (label) => {
          if (!brief) return "";
          for (const el of brief.querySelectorAll("*")) {
            if (this.ownText(el).includes(label)) {
              return el
                .querySelectorAll("div.no-select")
                .map((d) => String(d.text || "").trim())
                .filter(Boolean)
                .join(", ");
            }
          }
          return "";
        };

        const author = selectInfo("作者：") || selectInfo("社團：");
        let genres = [];
        if (brief) {
          for (const el of brief.querySelectorAll("*")) {
            if (this.ownText(el).includes("分類：")) {
              genres = el
                .querySelectorAll("div.no-select")
                .map((d) => String(d.text || "").trim())
                .filter(Boolean);
              break;
            }
          }
        }

        const chapters = new Map();
        let relH3 = null;
        for (const el of doc.querySelectorAll("h3")) {
          if (this.ownText(el).includes("相關集數列表") || String(el.text || "").includes("相關集數列表")) {
            relH3 = el;
            break;
          }
        }
        if (relH3) {
          let sib = relH3.nextElementSibling;
          while (sib) {
            if (String(sib.localName || "").toLowerCase() === "h3") break;
            const divs =
              Array.isArray(sib.classNames) && sib.classNames.includes("comic-rows-videos-div")
                ? [sib]
                : sib.querySelectorAll("div.comic-rows-videos-div");
            for (const div of divs) {
              const link = div.querySelector("a");
              if (!link || !link.attributes["href"]) continue;
              const comicPath = this.toPath(link.attributes["href"]);
              const epTitleEl = div.querySelector("div.comic-rows-videos-title");
              const epTitle = epTitleEl ? String(epTitleEl.text || "").trim() : comicPath;
              const label = comicPath === path ? `當前：${epTitle}` : `關聯：${epTitle}`;
              chapters.set(`${comicPath}/1`, label);
            }
            sib = sib.nextElementSibling;
          }
        }
        if (chapters.size === 0) {
          chapters.set(`${path}/1`, "單章節");
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (genres.length > 0) tags["分類"] = genres;

        return new ComicDetails({
          title: title,
          subTitle: author,
          cover: cover,
          tags: tags,
          chapters: chapters,
          url: requestUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const epPath = this.toPath(epId || `${this.toPath(comicId)}/1`);
      const epUrl = this.resolveUrl(epPath);
      const res = await Network.get(epUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;

      let dataExtension = "";
      let dataPrefix = "";
      let pageSize = 0;

      const doc = new HtmlDocument(res.body);
      try {
        const currentImg = doc.querySelector("img#current-page-image");
        if (currentImg) {
          dataExtension = String(currentImg.attributes["data-extension"] || "");
          dataPrefix = String(currentImg.attributes["data-prefix"] || "");
        }
        const nav = doc.querySelector(".comic-show-content-nav");
        if (nav) {
          pageSize = parseInt(String(nav.attributes["data-pages"] || "0"), 10) || 0;
        }
      } finally {
        doc.dispose();
      }

      const lastSlash = epUrl.lastIndexOf("/");
      const comicUrl = lastSlash > 0 ? epUrl.slice(0, lastSlash) : epUrl;
      const comicPathPrefix = this.toPath(comicUrl) + "/";
      const extensions = {};
      try {
        const comicRes = await Network.get(comicUrl, this.headers);
        if (comicRes.status === 200) {
          const comicDoc = new HtmlDocument(comicRes.body);
          try {
            for (const img of comicDoc.querySelectorAll("a[href] img[data-srcset]")) {
              const parent = img.parent;
              if (!parent) continue;
              const href = this.toPath(parent.attributes["href"] || "");
              if (!href.startsWith(comicPathPrefix)) continue;
              const number = href.split("/").filter(Boolean).pop();
              const thumbSrc = this.extraSrc(img.attributes["data-srcset"]);
              const ext = thumbSrc.includes(".") ? thumbSrc.split(".").pop() : "";
              if (number && ext) extensions[number] = ext;
            }
          } finally {
            comicDoc.dispose();
          }
        }
      } catch (_) {}

      const images = [];
      for (let i = 0; i < pageSize; i++) {
        const number = String(i + 1);
        const ext = extensions[number] || dataExtension;
        images.push(`${dataPrefix}${number}.${ext}`);
      }
      return { images: images };
    },

    onImageLoad: (url, comicId, epId) => {
      return { headers: this.headers };
    },

    onThumbnailLoad: (url) => {
      return { headers: this.headers };
    },

    onClickTag: (namespace, tag) => {
      return {
        action: "search",
        keyword: tag,
      };
    },
  };
}
