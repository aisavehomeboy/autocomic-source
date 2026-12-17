/** @type {import('./_venera_.js')} */
class BikaManhua extends ComicSource {
  name = "哔咔漫画 (unoriginal)";
  key = "bikamanhua";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/bikamanhua.js";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static pcUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0";
  static mobileUA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
  static pageSize = 30;
  static searchIntervalMs = 1500;

  baseUrl = "https://m.bikamanhua.com";
  _lastSearchTime = 0;

  settings = {
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: BikaManhua.defaultRelay,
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
      if (relay === undefined || relay === null) return BikaManhua.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return BikaManhua.defaultRelay;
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
    const reqHeaders = { "User-Agent": BikaManhua.mobileUA, ...headers };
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
      for (const relay of BikaManhua.fallbackRelays) {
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

  _unescapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)));
  }

  _parseApiComic(dto) {
    const cleanUrl = this._stripOrigin(dto.url || "");
    const statusText = dto.serialize ? String(dto.serialize).trim() : "";
    const tags = Array.isArray(dto.tags) ? dto.tags.map((t) => this._unescapeHtml(t)).filter(Boolean) : [];
    return new Comic({
      id: cleanUrl,
      title: this._unescapeHtml(dto.name || ""),
      subTitle: this._unescapeHtml(dto.author || ""),
      cover: this._resolveUrl(this.baseUrl, dto.pic || ""),
      tags: statusText ? [statusText, ...tags] : tags,
      description: this._unescapeHtml(dto.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    });
  }

  async _loadApiList(page, params) {
    const current = Math.max(1, Number(page || 1));
    const qs = [`page=${current}`, `size=${BikaManhua.pageSize}`];
    for (const [k, v] of params) {
      if (v !== undefined && v !== null && String(v) !== "") {
        qs.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
      }
    }
    const res = await this._get(`${this.baseUrl}/api/data/comic?${qs.join("&")}`);
    const json = JSON.parse(res.body);
    const list = Array.isArray(json.data) ? json.data : [];
    return {
      comics: list.map((item) => this._parseApiComic(item)),
      maxPage: list.length >= BikaManhua.pageSize ? current + 1 : current,
    };
  }

  explore = [
    {
      title: "热门人气",
      type: "multiPageComicList",
      load: async (page) => this._loadApiList(page, [["order", "hits"]]),
    },
    {
      title: "更新时间",
      type: "multiPageComicList",
      load: async (page) => this._loadApiList(page, [["order", "addtime"]]),
    },
  ];

  category = {
    title: "哔咔漫画 (unoriginal)",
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
            for (const a of doc.querySelectorAll('.cate-box a[href*="/tags/"]')) {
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
      const order = options && options[0] ? options[0] : "hits";
      const params = [["order", order]];
      if (param) {
        params.push(["type[tags]", param]);
      }
      return this._loadApiList(page, params);
    },
    optionList: [
      {
        label: "排序",
        options: ["hits-热门人气", "addtime-更新时间", "score-评分"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      const current = Math.max(1, Number(page || 1));
      if (!q) {
        const order = options && options[0] ? options[0] : "hits";
        return this._loadApiList(current, [["order", order]]);
      }

      const now = Date.now();
      const waitMs = this._lastSearchTime + BikaManhua.searchIntervalMs - now;
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      const searchUrl =
        current === 1
          ? `${this.baseUrl}/search?key=${encodeURIComponent(q)}`
          : `${this.baseUrl}/search/${encodeURIComponent(q)}/${current}`;
      let res;
      try {
        res = await this._get(searchUrl);
      } finally {
        this._lastSearchTime = Date.now();
      }

      if (res.body && res.body.includes("搜索繁忙")) {
        throw "搜索繁忙，请稍后再试";
      }

      const doc = new HtmlDocument(res.body);
      try {
        const comics = [];
        for (const link of doc.querySelectorAll(".cate-rows .item > a.main")) {
          const href = this._stripOrigin(link.attributes["href"]);
          const titleEl = link.querySelector(".title");
          const title = titleEl ? String(titleEl.text || "").trim() : "";
          const imgEl = link.querySelector("img");
          const cover = imgEl ? this._resolveUrl(this.baseUrl, imgEl.attributes["src"] || imgEl.attributes["data-src"]) : "";
          if (href && title) {
            comics.push(
              new Comic({
                id: href,
                title: title,
                cover: cover,
              })
            );
          }
        }

        let hasNext = false;
        for (const a of doc.querySelectorAll(".fetch-status a.page")) {
          if (String(a.text || "").trim() === "下一页") {
            const href = String(a.attributes["href"] || "");
            const nextNum = parseInt(href.split("/").filter(Boolean).pop() || "0", 10);
            if (nextNum > current) {
              hasNext = true;
            }
            break;
          }
        }

        return {
          comics: comics,
          maxPage: hasNext ? current + 1 : current,
        };
      } finally {
        doc.dispose();
      }
    },
    optionList: [
      {
        label: "排序",
        options: ["hits-热门人气", "addtime-更新时间", "score-评分"],
      },
    ],
  };

  comic = {
    loadInfo: async (id) => {
      const path = String(id).startsWith("/") ? String(id) : "/" + String(id);
      const res = await this._get(`${this.baseUrl}${path}`);
      const doc = new HtmlDocument(res.body);

      let title = "";
      let cover = "";
      let author = "";
      let tags = [];
      let description = "";
      let updateTime = "";
      const chapterEntries = [];

      try {
        const hero = doc.querySelector(".book-hero");
        if (!hero) {
          throw "Failed to parse comic details";
        }
        const titleEl = hero.querySelector(".title");
        title = titleEl ? String(titleEl.text || "").trim() : "";

        const bgImg = hero.querySelector("img.bg");
        cover = bgImg ? this._resolveUrl(this.baseUrl, bgImg.attributes["src"] || bgImg.attributes["data-src"]) : "";

        for (const item of hero.querySelectorAll(".tags .item")) {
          const parts = String(item.text || "").trim().split(/\s+/).filter(Boolean);
          for (const p of parts) {
            tags.push(p);
          }
        }

        const authorEl = doc.querySelector(".book-container__author");
        if (authorEl) {
          author = String(authorEl.text || "").trim().replace(/^作者：/, "").trim();
        }

        const descEl = doc.querySelector(".book-container__detail");
        if (descEl) {
          description = String(descEl.text || "").trim();
        }

        for (const link of doc.querySelectorAll(".episode-list .desc_item > a")) {
          const href = this._stripOrigin(link.attributes["href"]);
          const name = String(link.text || "").trim();
          if (href) {
            chapterEntries.push({
              id: href,
              chapId: href.split("-").slice(1).join("-").replace(/\.html$/, ""),
              name: name || href,
            });
          }
        }
      } finally {
        doc.dispose();
      }

      if (chapterEntries.length > 0) {
        try {
          const seriesId = chapterEntries[0].id.replace(/^\//, "").split("-")[0];
          if (seriesId) {
            const dateRes = await this._get(`${this.baseUrl}/api/data/chapter?mid=${encodeURIComponent(seriesId)}`);
            const dateJson = JSON.parse(dateRes.body);
            const dateList = Array.isArray(dateJson.data) ? dateJson.data : [];
            if (dateList.length > 0) {
              const last = dateList[dateList.length - 1];
              if (last && last.addtime) {
                updateTime = String(last.addtime).trim();
              }
            }
          }
        } catch (e) {
          // 日期接口失败不影响章节加载
        }
      }

      const chapters = new Map();
      for (const ch of chapterEntries) {
        chapters.set(ch.id, ch.name);
      }

      return new ComicDetails({
        title: title,
        cover: cover,
        description: description,
        tags: {
          作者: author ? [author] : [],
          标签: tags,
        },
        chapters: chapters,
        updateTime: updateTime || undefined,
        url: `${this.baseUrl}${path}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const path = String(epId).startsWith("/") ? String(epId) : "/" + String(epId);
      const res = await this._get(`${this.baseUrl}${path}`, {
        "User-Agent": BikaManhua.pcUA,
      });
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("img[data-original]")) {
          const src = this._resolveUrl(this.baseUrl, img.attributes["data-original"]);
          if (src) images.push(src);
        }
        if (images.length === 0) {
          for (const img of doc.querySelectorAll(".comic-list img")) {
            const src = this._resolveUrl(this.baseUrl, img.attributes["data-original"] || img.attributes["src"]);
            if (src) images.push(src);
          }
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
          "User-Agent": BikaManhua.pcUA,
        },
      };
    },

    link: {
      domains: ["m.bikamanhua.com", "www.bikamanhua.com"],
      linkToId: (url) => {
        const path = String(url || "").replace(/^https?:\/\/[^\/]+/i, "").split("?")[0];
        if (!path || path === "/" || path.endsWith(".html")) return null;
        return path;
      },
    },
  };
}
