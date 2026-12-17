/** @type {import('./_venera_.js')} */
class Manhuawu extends ComicSource {
  name = "漫画屋";
  key = "manhuawu";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/manhuawu.js";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static pcUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0";
  static searchIntervalMs = 1500;
  static requestTimeoutMs = 25000;
  static customBoards = [
    ["年度榜", "custom/hot"],
    ["本月榜", "custom/month"],
    ["本周榜", "custom/week"],
    ["今日榜", "custom/day"],
    ["上升榜", "custom/ascension"],
    ["评分榜", "custom/score"],
    ["收藏榜", "custom/fav"],
    ["最新更新", "custom/update"],
  ];

  baseUrl = "https://www.mhua5.com";
  _lastSearchTime = 0;

  settings = {
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: Manhuawu.defaultRelay,
    },
  };

  get isWeb() {
    try {
      return APP.platform === "web";
    } catch (e) {
      return false;
    }
  }

  get webRelay() {
    try {
      const relay = this.loadSetting("webRelay");
      if (relay === undefined || relay === null) return Manhuawu.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return Manhuawu.defaultRelay;
    }
  }

  _relayTarget(relay, url) {
    if (!relay) return url;
    if (/[?&](url|quest|target|q)=$/.test(relay)) {
      return relay + encodeURIComponent(url);
    }
    return relay + url;
  }

  async _get(url, headers = {}) {
    const target = /^https?:\/\//i.test(url) ? url : this.baseUrl + (url.startsWith("/") ? url : "/" + url);
    const reqHeaders = { "User-Agent": Manhuawu.pcUA, ...headers };
    const reqExtra = { timeoutMs: Manhuawu.requestTimeoutMs };
    if (!this.isWeb) {
      let res = await Network.get(target, reqHeaders, reqExtra);
      if (res.status >= 520 && res.status <= 524) {
        res = await Network.get(target, reqHeaders, reqExtra);
      }
      if (res.status < 200 || res.status >= 400) {
        throw `Invalid status code: ${res.status}`;
      }
      return res;
    }

    const relays = [];
    const configured = this.webRelay;
    if (configured) {
      relays.push(configured);
      for (const relay of Manhuawu.fallbackRelays) {
        if (!relays.includes(relay)) relays.push(relay);
      }
    }
    let lastError = null;
    for (const relay of relays) {
      try {
        const res = await Network.get(this._relayTarget(relay, target), reqHeaders, reqExtra);
        if (res.status >= 200 && res.status < 400 && res.body) {
          return res;
        }
        lastError = `HTTP ${res.status}`;
      } catch (e) {
        lastError = String(e);
      }
    }
    if (relays.length === 0) {
      const res = await Network.get(target, reqHeaders, reqExtra);
      if (res.status < 200 || res.status >= 400) {
        throw `Invalid status code: ${res.status}`;
      }
      return res;
    }
    throw `Failed to load ${target} (Web): ${lastError || "network error"}`;
  }

  _resolveUrl(base, rel) {
    if (!rel) return "";
    const s = String(rel).trim();
    if (!s) return "";
    if (s.startsWith("data:") || s.startsWith("blob:")) return s;
    if (s.startsWith("//")) return "https:" + s;
    if (/^https?:\/\//i.test(s)) return s;
    const m = /^(https?:\/\/[^\/]+)/i.exec(base || this.baseUrl);
    const origin = m ? m[1] : this.baseUrl;
    if (s.startsWith("/")) return origin + s;
    return origin + "/" + s;
  }

  _stripOrigin(url) {
    if (!url) return "";
    return String(url).trim().replace(/^https?:\/\/[^\/]+/i, "").replace(/^\/index\.php/, "");
  }

  _ownText(el) {
    if (!el) return "";
    return el.nodes
      .filter((n) => n.type === "text")
      .map((n) => n.text)
      .join("")
      .trim();
  }

  _parseListing(html, page) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      const seen = new Set();

      for (const item of doc.querySelectorAll(".common-comic-item")) {
        const titleBox = item.querySelector(".comic__title");
        const titleEl = titleBox ? titleBox.children[0] || titleBox.querySelector("a") : null;
        if (!titleEl) continue;
        const id = this._stripOrigin(titleEl.attributes["href"]);
        const title = this._ownText(titleEl) || String(titleEl.text || "").trim();
        const img = item.querySelector("img");
        const cover = img ? this._resolveUrl(this.baseUrl, img.attributes["data-original"] || img.attributes["src"]) : "";
        if (id && title && !seen.has(id)) {
          seen.add(id);
          comics.push(
            new Comic({
              id: id,
              title: title,
              cover: cover,
            })
          );
        }
      }

      if (comics.length === 0) {
        for (const item of doc.querySelectorAll(".top-list__box-item")) {
          const titleEl = item.querySelector(".comic__title a") || item.querySelector("p.comic__title > a");
          if (!titleEl) continue;
          const id = this._stripOrigin(titleEl.attributes["href"]);
          const title = this._ownText(titleEl) || String(titleEl.text || "").trim();
          const img = item.querySelector("img");
          const cover = img ? this._resolveUrl(this.baseUrl, img.attributes["data-original"] || img.attributes["src"]) : "";
          const authorEl = item.querySelector(".comic-author a");
          const author = authorEl ? String(authorEl.text || "").trim() : "";
          const featureEl = item.querySelector(".comic-feature");
          const description = featureEl ? String(featureEl.text || "").trim() : "";
          if (id && title && !seen.has(id)) {
            seen.add(id);
            comics.push(
              new Comic({
                id: id,
                title: title,
                subTitle: author,
                cover: cover,
                description: description,
              })
            );
          }
        }
      }

      const current = Math.max(1, Number(page || 1));
      const pager = doc.querySelector("#Pagination, .NewPages");
      let hasNext = false;
      if (pager) {
        const nextBtn = pager.querySelector("a.next");
        const onBtn = pager.querySelector("a.on");
        if (nextBtn) {
          const nextHref = String(nextBtn.attributes["href"] || "");
          const onHref = onBtn ? String(onBtn.attributes["href"] || "") : "";
          const nextNumMatch = /\/(\d+)\/?$/.exec(nextHref);
          const nextNum = nextNumMatch ? parseInt(nextNumMatch[1], 10) : 0;
          hasNext = Boolean(nextHref && nextHref !== onHref && (nextNum > current || nextNum === 0));
        } else {
          const buttons = pager.querySelectorAll("a");
          hasNext =
            buttons.length >= 2 &&
            buttons[buttons.length - 1].attributes["href"] !== buttons[buttons.length - 2].attributes["href"];
        }
      }

      return {
        comics: comics,
        maxPage: hasNext ? current + 1 : current,
      };
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "热门人气",
      type: "multiPageComicList",
      load: async (page) => {
        const current = Math.max(1, Number(page || 1));
        if (current > 1) {
          return { comics: [], maxPage: 1 };
        }
        const res = await this._get(`${this.baseUrl}/custom/hot`);
        return this._parseListing(res.body, 1);
      },
    },
    {
      title: "更新时间",
      type: "multiPageComicList",
      load: async (page) => {
        const current = Math.max(1, Number(page || 1));
        if (current > 1) {
          return { comics: [], maxPage: 1 };
        }
        const res = await this._get(`${this.baseUrl}/custom/update`);
        return this._parseListing(res.body, 1);
      },
    },
  ];

  category = {
    title: "漫画屋",
    parts: [
      {
        name: "榜单",
        type: "fixed",
        categories: Manhuawu.customBoards.map(([label]) => label),
        itemType: "category",
        categoryParams: Manhuawu.customBoards.map(([, path]) => path),
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const current = Math.max(1, Number(page || 1));
      if (current > 1) {
        return { comics: [], maxPage: 1 };
      }
      const path = param && /^custom\//.test(String(param)) ? String(param) : "custom/hot";
      const res = await this._get(`${this.baseUrl}/${path}`);
      return this._parseListing(res.body, 1);
    },
    optionList: [],
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      const current = Math.max(1, Number(page || 1));
      if (!q) {
        if (current > 1) {
          return { comics: [], maxPage: 1 };
        }
        const board = options && options[0] ? options[0] : "custom/hot";
        const res = await this._get(`${this.baseUrl}/${board}`);
        return this._parseListing(res.body, 1);
      }

      const now = Date.now();
      const waitMs = this._lastSearchTime + Manhuawu.searchIntervalMs - now;
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      let res;
      try {
        res = await this._get(`${this.baseUrl}/search/${encodeURIComponent(q)}/${current}`);
      } finally {
        this._lastSearchTime = Date.now();
      }

      const doc = new HtmlDocument(res.body);
      try {
        if (doc.getElementById("code-div")) {
          throw "搜索触发验证码，请稍后重试或在浏览器中完成验证";
        }
      } finally {
        doc.dispose();
      }
      return this._parseListing(res.body, current);
    },
    optionList: [
      {
        label: "榜单",
        options: Manhuawu.customBoards.map(([label, path]) => `${path}-${label}`),
      },
    ],
  };

  comic = {
    loadInfo: async (id) => {
      const path = String(id).startsWith("/") ? String(id) : "/" + String(id);
      const res = await this._get(`${this.baseUrl}${path}`);
      const doc = new HtmlDocument(res.body);

      try {
        const box = doc.querySelector(".de-info__box");
        if (!box) throw "Comic details not found";

        const titleEl = box.querySelector(".comic-title");
        const title = titleEl ? this._ownText(titleEl) || String(titleEl.text || "").trim() : "";
        const imgEl = box.querySelector(".de-info__cover img") || box.querySelector("img");
        const cover = imgEl
          ? this._resolveUrl(this.baseUrl, imgEl.attributes["data-original"] || imgEl.attributes["data-src"] || imgEl.attributes["src"])
          : "";
        const authorEl = box.querySelector(".name");
        const author = authorEl ? String(authorEl.text || "").trim() : "";
        const genres = box
          .querySelectorAll(".comic-status a")
          .map((a) => this._ownText(a) || String(a.text || "").trim())
          .filter(Boolean);
        const introEl = box.querySelector(".intro-total");
        const description = introEl ? String(introEl.text || "").trim() : "";

        const chapters = new Map();
        for (const li of doc.querySelectorAll(".chapter__list-box > li")) {
          const link = li.children[0] || li.querySelector("a");
          if (!link) continue;
          const chId = this._stripOrigin(link.attributes["href"]);
          const chName = String(link.text || "").trim();
          if (chId) {
            chapters.set(chId, chName || chId);
          }
        }

        return new ComicDetails({
          title: title,
          cover: cover,
          description: description,
          tags: {
            作者: author ? [author] : [],
            标签: genres,
          },
          chapters: chapters,
          url: `${this.baseUrl}${path}`,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const path = String(epId).startsWith("/") ? String(epId) : "/" + String(epId);
      const res = await this._get(`${this.baseUrl}${path}`);
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("img[data-original]")) {
          const src = this._resolveUrl(this.baseUrl, img.attributes["data-original"]);
          if (src) images.push(src);
        }
        if (images.length === 0) throw "No images found";
        return { images: images };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          "User-Agent": Manhuawu.pcUA,
        },
      };
    },
  };
}
