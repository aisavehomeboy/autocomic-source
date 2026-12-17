/** @type {import('./_venera_.js')} */
class DogeManga extends ComicSource {
  name = "漫畫狗";
  key = "dogemanga";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/dogemanga.js";

  settings = {
    domains: {
      title: "主域名",
      type: "input",
      default: "dogemanga.com",
    },
  };

  _categoryCursors = new Map();

  get baseUrl() {
    let domain = "dogemanga.com";
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) domain = String(val).trim();
    } catch (_) {}
    if (!/^https?:\/\//i.test(domain)) domain = "https://" + domain;
    return domain.replace(/\/+$/, "");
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

  parseCardsDto(json) {
    const cards = Array.isArray(json && json.manga_cards) ? json.manga_cards : [];
    const html = cards.join("");
    const comics = [];
    if (html) {
      const doc = new HtmlDocument(html);
      try {
        for (const card of doc.querySelectorAll(".site-card[data-manga-id]")) {
          const id = String(card.attributes["data-manga-id"] || "").trim();
          const titleEl = card.querySelector(".site-card__manga-title");
          const title = titleEl ? String(titleEl.text || "").trim() : "";
          if (!id || !title) continue;
          const img = card.querySelector("img.card-img-top") || card.querySelector("img");
          const cover = img ? this.resolveUrl(img.attributes["src"]) : "";
          comics.push(
            new Comic({
              id: id,
              title: title,
              cover: cover,
            })
          );
        }
      } finally {
        doc.dispose();
      }
    }
    return {
      comics: comics,
      next: json && json.next ? String(json.next) : null,
    };
  }

  async fetchCards(url) {
    const res = await Network.get(this.resolveUrl(url), {
      ...this.headers,
      Accept: "application/json, text/javascript, */*; q=0.01",
      "X-Requested-With": "XMLHttpRequest",
    });
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const json = JSON.parse(res.body);
    return this.parseCardsDto(json);
  }

  explore = [
    {
      title: "热门漫画",
      type: "multiPageComicList",
      loadNext: async (next) => {
        const target = next ? next : `${this.baseUrl}/_search`;
        return await this.fetchCards(target);
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      loadNext: async (next) => {
        const target = next ? next : `${this.baseUrl}/_search?s=1`;
        return await this.fetchCards(target);
      },
    },
  ];

  category = {
    title: "漫畫狗",
    parts: [
      {
        name: "浏览",
        type: "fixed",
        categories: ["热门漫画", "最新更新"],
        itemType: "category",
        categoryParams: ["popular", "latest"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Math.max(1, Number(page || 1));
      let sortKey = options && options[0] ? options[0] : "popular";
      if (param === "popular" || param === "latest") {
        sortKey = param;
      }
      const firstUrl =
        sortKey === "latest" ? `${this.baseUrl}/_search?s=1` : `${this.baseUrl}/_search`;

      let urls = this._categoryCursors.get(sortKey);
      if (p === 1 || !urls) {
        urls = [firstUrl];
        this._categoryCursors.set(sortKey, urls);
      }
      while (urls.length < p) {
        const prevUrl = urls[urls.length - 1];
        const prevData = await this.fetchCards(prevUrl);
        if (!prevData.next) {
          return { comics: [], maxPage: urls.length };
        }
        urls.push(prevData.next);
      }
      const targetUrl = urls[p - 1];
      const data = await this.fetchCards(targetUrl);
      if (data.next && urls.length === p) {
        urls.push(data.next);
      }
      return {
        comics: data.comics,
        maxPage: data.next ? p + 1 : p,
      };
    },
    optionList: [
      {
        label: "排序",
        options: ["popular-热门", "latest-最新"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Math.max(1, Number(page || 1));
      const q = String(keyword || "").trim();
      let url = `${this.baseUrl}/_search?q=${encodeURIComponent(q)}`;
      if (p > 1) {
        url += `&o=${(p - 1) * 24}`;
      }
      const data = await this.fetchCards(url);
      return {
        comics: data.comics,
        maxPage: data.next ? p + 1 : p,
      };
    },
    optionList: [],
    enableTagsSuggestions: false,
  };

  comic = {
    loadInfo: async (id) => {
      const comicId = String(id || "")
        .replace(/^https?:\/\/[^/]+/i, "")
        .replace(/^\/?m\//, "")
        .split(/[?#]/)[0];
      const pageUrl = `${this.baseUrl}/m/${comicId}?l=en`;
      const res = await Network.get(pageUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const card = doc.querySelector(".site-main-content > .site-card") || doc;
        const titleEl = card.querySelector(".site-card__manga-title");
        const title = titleEl ? String(titleEl.text || "").trim() : comicId;
        const authors = card
          .querySelectorAll("h4 a")
          .map((a) => String(a.text || "").trim())
          .filter(Boolean);
        const descEl = card.querySelector(".site-card__brief");
        const description = descEl ? String(descEl.text || "").trim() : "";
        const coverEl = card.querySelector("img.site-manga__cover-image");
        const cover = coverEl ? this.resolveUrl(coverEl.attributes["src"]) : "";
        const smallEl = card.querySelector("small");
        const infoText = smallEl ? String(smallEl.text || "") : "";
        let status = "";
        if (infoText.includes("status: Ongoing")) status = "连载中";
        else if (infoText.includes("status: Finished")) status = "已完结";

        const chapters = new Map();
        for (const link of doc.querySelectorAll("#site-manga__tab-pane-all .site-manga-thumbnail__link")) {
          const href = String(link.attributes["href"] || "").split(/[?#]/)[0];
          const epId = href.split("/").filter(Boolean).pop();
          if (!epId) continue;
          const span = link.querySelector("span.text-center") || link;
          const name = String(span.text || "").trim() || epId;
          chapters.set(`/p/${epId}`, name);
        }

        const tags = {};
        if (authors.length > 0) tags["作者"] = authors;
        if (status) tags["状态"] = [status];

        return new ComicDetails({
          title: title,
          subTitle: authors.join(", "),
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          url: `${this.baseUrl}/m/${comicId}`,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const clean = String(epId || "");
      const path = clean.startsWith("/") ? clean : `/p/${clean}`;
      const res = await Network.get(this.resolveUrl(path), this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("img.site-reader__image[data-page-image-url]")) {
          const src = this.resolveUrl(img.attributes["data-page-image-url"]);
          if (src) images.push(src);
        }
        return { images: images };
      } finally {
        doc.dispose();
      }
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

    link: {
      domains: ["dogemanga.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/[^/]+\/m\/([^/?#]+)/i.exec(String(url || ""));
        return match ? match[1] : null;
      },
    },
  };
}
