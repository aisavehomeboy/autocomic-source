/** @type {import('./_venera_.js')} */
class ManhuaManga extends ComicSource {
  name = "漫画manga";
  key = "manhuamanga";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/manhuamanga.js";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static pcUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0";
  static searchIntervalMs = 1500;

  baseUrl = "https://www.mh03.com";
  _lastSearchTime = 0;

  settings = {
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: ManhuaManga.defaultRelay,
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
      if (relay === undefined || relay === null) return ManhuaManga.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return ManhuaManga.defaultRelay;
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
    const reqHeaders = { "User-Agent": ManhuaManga.pcUA, ...headers };
    if (!this.isWeb) {
      const res = await Network.get(target, reqHeaders);
      if (res.status < 200 || res.status >= 400) {
        throw `Invalid status code: ${res.status}`;
      }
      return res;
    }

    const relays = [];
    const configured = this.webRelay;
    if (configured) {
      relays.push(configured);
      for (const relay of ManhuaManga.fallbackRelays) {
        if (!relays.includes(relay)) relays.push(relay);
      }
    }
    let lastError = null;
    for (const relay of relays) {
      try {
        const res = await Network.get(this._relayTarget(relay, target), reqHeaders);
        if (res.status >= 200 && res.status < 400 && res.body) {
          return res;
        }
        lastError = `HTTP ${res.status}`;
      } catch (e) {
        lastError = String(e);
      }
    }
    if (relays.length === 0) {
      const res = await Network.get(target, reqHeaders);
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

  _parseListing(html, page) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      for (const item of doc.querySelectorAll(".comic-list .comic-item")) {
        const link = item.querySelector("h3 a");
        if (!link) continue;
        const id = this._stripOrigin(link.attributes["href"]);
        const title = String(link.text || "").trim();
        const img = item.querySelector("img");
        const cover = img ? this._resolveUrl(this.baseUrl, img.attributes["src"] || img.attributes["data-src"]) : "";
        if (id && title) {
          comics.push(
            new Comic({
              id: id,
              title: title,
              cover: cover,
            })
          );
        }
      }

      const pagination = doc.querySelector(".pagination");
      const nextHref = pagination?.querySelector("a.next")?.attributes["href"];
      const onHref = pagination?.querySelector("a.on")?.attributes["href"];
      const hasNext = Boolean(nextHref && nextHref !== onHref);
      const current = Math.max(1, Number(page || 1));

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
        const res = await this._get(`${this.baseUrl}/category/order/hits/page/${current}`);
        return this._parseListing(res.body, current);
      },
    },
    {
      title: "更新时间",
      type: "multiPageComicList",
      load: async (page) => {
        const current = Math.max(1, Number(page || 1));
        const res = await this._get(`${this.baseUrl}/category/order/addtime/page/${current}`);
        return this._parseListing(res.body, current);
      },
    },
  ];

  category = {
    title: "漫画manga",
    parts: [
      {
        name: "标签",
        type: "dynamic",
        loader: async () => {
          const res = await this._get(`${this.baseUrl}/category/`);
          const doc = new HtmlDocument(res.body);
          try {
            const items = [
              {
                label: "全部",
                target: {
                  page: "category",
                  attributes: { category: "全部", param: "" },
                },
              },
            ];
            for (const a of doc.querySelectorAll('.filter-options a[href*="/tags/"]')) {
              const label = String(a.text || "").trim();
              const href = String(a.attributes["href"] || "");
              const tagId = href.split("/").filter(Boolean).pop() || "";
              if (label && tagId) {
                items.push({
                  label: label,
                  target: {
                    page: "category",
                    attributes: { category: label, param: tagId },
                  },
                });
              }
            }
            return items;
          } finally {
            doc.dispose();
          }
        },
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const current = Math.max(1, Number(page || 1));
      const finish = options && options[0] ? options[0] : "";
      const order = options && options[1] ? options[1] : "order/hits";
      const segs = ["category"];
      if (param) segs.push(`tags/${param}`);
      if (finish) segs.push(finish);
      if (order) segs.push(order);
      segs.push("page", String(current));
      const res = await this._get(`${this.baseUrl}/${segs.join("/")}`);
      return this._parseListing(res.body, current);
    },
    optionList: [
      {
        label: "进度",
        options: ["-全部", "finish/1-连载", "finish/2-完结"],
      },
      {
        label: "排序",
        options: ["order/hits-热门人气", "order/addtime-更新时间"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      const current = Math.max(1, Number(page || 1));
      if (!q) {
        const res = await this._get(`${this.baseUrl}/category/order/hits/page/${current}`);
        return this._parseListing(res.body, current);
      }

      const now = Date.now();
      const waitMs = this._lastSearchTime + ManhuaManga.searchIntervalMs - now;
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
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const path = String(id).startsWith("/") ? String(id) : "/" + String(id);
      const res = await this._get(`${this.baseUrl}${path}`);
      const doc = new HtmlDocument(res.body);

      try {
        const info = doc.querySelector(".comic-main-info");
        if (!info) throw "Comic details not found";

        const h1 = info.querySelector("h1");
        const title = h1 ? String(h1.text || "").trim().replace(/^《|》$/g, "") : "";
        const coverEl = doc.querySelector(".comic-cover-large img");
        const cover = coverEl ? this._resolveUrl(this.baseUrl, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

        const stats = info.querySelectorAll(".stat-item span").map((s) => String(s.text || "").trim());
        const tagsList = info.querySelectorAll(".comic-tags .tag").map((t) => String(t.text || "").trim());

        let author = "";
        let rating = "";
        for (const s of stats) {
          if (s.includes("作者：")) {
            author = s.slice(s.indexOf("作者：") + 3).trim();
          } else if (s.includes("评分：")) {
            rating = s.slice(s.indexOf("评分：") + 3).trim();
          }
        }

        const genres = tagsList[0] ? tagsList[0].split(/\s+/).filter(Boolean) : [];
        const rawStatus = tagsList[1] || "";
        const status =
          rawStatus === "连载" || rawStatus === "连载中"
            ? "连载中"
            : rawStatus === "完结" || rawStatus === "已完结"
              ? "已完结"
              : rawStatus;

        const descEl = doc.querySelector(".comic-description p");
        const description = descEl ? String(descEl.text || "").trim() : "";

        const chapters = new Map();
        for (const item of doc.querySelectorAll("#chapter-list .chapter-item")) {
          const link = item.querySelector("a") || item.children[0];
          if (!link) continue;
          const chId = this._stripOrigin(link.attributes["href"]);
          const chName = String(link.text || "").trim();
          if (chId) {
            chapters.set(chId, chName || chId);
          }
        }

        const starsNum = parseFloat(rating);
        return new ComicDetails({
          title: title,
          cover: cover,
          description: description,
          tags: {
            作者: author ? [author] : [],
            状态: status ? [status] : [],
            标签: genres,
          },
          chapters: chapters,
          stars: Number.isFinite(starsNum) ? Math.min(5, Math.max(0, starsNum / 2)) : undefined,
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
        for (const img of doc.querySelectorAll("img[data-src]")) {
          const src = this._resolveUrl(this.baseUrl, img.attributes["data-src"]);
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
          "User-Agent": ManhuaManga.pcUA,
        },
      };
    },

    onThumbnailLoad: (url) => {
      return {
        headers: {
          "User-Agent": ManhuaManga.pcUA,
          Referer: `${this.baseUrl}/`,
        },
      };
    },

    link: {
      domains: ["www.mh03.com", "mh03.com"],
      linkToId: (url) => {
        const path = String(url || "").replace(/^https?:\/\/[^\/]+/i, "").split("?")[0];
        if (path.startsWith("/comic_")) return path;
        return null;
      },
    },
  };
}
