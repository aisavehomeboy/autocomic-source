/** @type {import('./_venera_.js')} */
class Dm5 extends ComicSource {
  name = "动漫屋";
  key = "dm5";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/dm5.js";
  recommendedPlatforms = ["android", "desktop", "cli"];
  webNote = "Web 端无法透传 chapterfun.ashx 所需的 Referer 请求头，推荐使用 Android、桌面端或 CLI 阅读。";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static pcUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

  settings = {
    domains: {
      title: "主域名",
      type: "select",
      options: [
        { value: "https://www.dm5.com", text: "www.dm5.com" },
        { value: "https://www.dm5.cn", text: "www.dm5.cn" },
      ],
      default: "https://www.dm5.com",
    },
    sortChapter: {
      title: "依照上传时间排序章节",
      type: "switch",
      default: false,
    },
    clearCookies: {
      title: "清除 Cookie",
      type: "callback",
      buttonText: "清除",
      callback: () => {
        try {
          Network.deleteCookies(this.baseUrl);
          this._ensureAdultCookie();
          UI.showMessage("已清除 Cookie");
        } catch (e) {
          UI.showMessage("清除失败: " + String(e));
        }
      },
    },
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: Dm5.defaultRelay,
    },
  };

  init() {
    this._ensureAdultCookie();
  }

  _setting(key, fallback) {
    try {
      const value = this.loadSetting(key);
      if (value === undefined || value === null) return fallback;
      return value;
    } catch (e) {
      return fallback;
    }
  }

  get baseUrl() {
    return String(this._setting("domains", "https://www.dm5.com"));
  }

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
      if (relay === undefined || relay === null) return Dm5.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return Dm5.defaultRelay;
    }
  }

  _ensureAdultCookie() {
    try {
      const host = this.baseUrl.replace(/^https?:\/\//i, "").split("/")[0];
      Network.setCookies(this.baseUrl, [
        new Cookie({ name: "isAdult", value: "1", domain: host }),
      ]);
    } catch (e) {
      // Ignore if cookie bridge unavailable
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
    const reqHeaders = {
      "User-Agent": Dm5.pcUA,
      "Accept-Language": "zh-TW",
      Cookie: "isAdult=1",
      ...headers,
    };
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
      for (const relay of Dm5.fallbackRelays) {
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
    return String(url).trim().replace(/^https?:\/\/[^\/]+/i, "");
  }

  _ownText(el) {
    if (!el) return "";
    return el.nodes
      .filter((n) => n.type === "text")
      .map((n) => n.text)
      .join("")
      .trim();
  }

  _extractCoverFromStyle(el) {
    if (!el) return "";
    const style = String(el.attributes["style"] || "");
    const m = /url\(([^)]+)\)/i.exec(style);
    if (!m) return "";
    return this._resolveUrl(this.baseUrl, m[1].replace(/^['"]|['"]$/g, ""));
  }

  _hasNextPage(doc) {
    for (const a of doc.querySelectorAll("div.page-pagination a")) {
      if (String(a.text || "").includes(">")) {
        return true;
      }
    }
    return false;
  }

  _unpackJs(script) {
    const match = /\}\('([\s\S]*)',\s*(\d+),\s*(\d+),\s*'([^']*)'\.split\('\|'\)/.exec(script);
    if (!match) return "";
    const data = match[1].replace(/\\'/g, '"');
    const radix = parseInt(match[2], 10) || 62;
    const dictionary = match[4].split("|");
    const size = dictionary.length;

    const parseRadix = (str) => {
      let result = 0;
      for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        let d;
        if (c >= 48 && c <= 57) d = c - 48;
        else if (c >= 97 && c <= 122) d = c - 87;
        else if (c >= 65 && c <= 90) d = c - 29;
        else return -1;
        if (d >= radix) return -1;
        result = result * radix + d;
      }
      return result;
    };

    return data.replace(/\w+/g, (key) => {
      const idx = parseRadix(key);
      if (idx < 0 || idx >= size) return key;
      return dictionary[idx] || key;
    });
  }

  _parseListPage(html, page) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      for (const item of doc.querySelectorAll("ul.mh-list > li > div.mh-item")) {
        const a = item.querySelector("h2.title > a");
        if (!a) continue;
        const id = this._stripOrigin(a.attributes["href"]);
        const title = String(a.text || "").trim();
        const cover = this._extractCoverFromStyle(item.querySelector("p.mh-cover"));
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
      const current = Math.max(1, Number(page || 1));
      const hasNext = this._hasNextPage(doc);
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
        const res = await this._get(`${this.baseUrl}/manhua-list-p${current}/`);
        return this._parseListPage(res.body, current);
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        const current = Math.max(1, Number(page || 1));
        const res = await this._get(`${this.baseUrl}/manhua-list-s2-p${current}/`);
        return this._parseListPage(res.body, current);
      },
    },
  ];

  category = {
    title: "动漫屋",
    parts: [
      {
        name: "排行",
        type: "fixed",
        categories: ["热门人气", "最近更新"],
        itemType: "category",
        categoryParams: ["", "s2"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const current = Math.max(1, Number(page || 1));
      const url =
        param === "s2"
          ? `${this.baseUrl}/manhua-list-s2-p${current}/`
          : `${this.baseUrl}/manhua-list-p${current}/`;
      const res = await this._get(url);
      return this._parseListPage(res.body, current);
    },
    optionList: [],
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      const current = Math.max(1, Number(page || 1));
      if (!q) {
        const res = await this._get(`${this.baseUrl}/manhua-list-p${current}/`);
        return this._parseListPage(res.body, current);
      }

      const res = await this._get(
        `${this.baseUrl}/search?title=${encodeURIComponent(q)}&language=1&page=${current}`
      );
      const doc = new HtmlDocument(res.body);
      try {
        const comics = [];
        for (const el of doc.querySelectorAll("ul.mh-list > li, div.banner_detail_form")) {
          const a = el.querySelector(".title > a");
          if (!a) continue;
          const id = this._stripOrigin(a.attributes["href"]);
          const title = String(a.text || "").trim();
          const img = el.querySelector("img");
          const cover = img
            ? this._resolveUrl(this.baseUrl, img.attributes["src"] || img.attributes["data-src"])
            : this._extractCoverFromStyle(el.querySelector("p.mh-cover"));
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
        const hasNext = this._hasNextPage(doc);
        return {
          comics: comics,
          maxPage: hasNext ? current + 1 : current,
        };
      } finally {
        doc.dispose();
      }
    },
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const path = String(id).startsWith("/") ? String(id) : "/" + String(id);
      const res = await this._get(`${this.baseUrl}${path}`);
      const doc = new HtmlDocument(res.body);

      try {
        const details = doc.querySelector("div.banner_detail_form");
        if (!details) throw "Comic details not found";

        const titleEl = details.querySelector("p.title");
        const title = titleEl ? this._ownText(titleEl) || String(titleEl.text || "").trim() : "";
        const imgEl = details.querySelector("img");
        const cover = imgEl ? this._resolveUrl(this.baseUrl, imgEl.attributes["src"] || imgEl.attributes["data-src"]) : "";
        const authorEl = details.querySelector("p.subtitle > a");
        const author = authorEl ? String(authorEl.text || "").trim() : "";
        const genres = details
          .querySelectorAll("p.tip a")
          .map((a) => String(a.text || "").trim())
          .filter(Boolean);

        const scoreEl = details.querySelector("p.title span.score");
        const scoreVal = scoreEl
          ? parseFloat(String(scoreEl.text || "").replace("分", "").trim())
          : NaN;

        const contentEl = details.querySelector("p.content");
        const contentSpan = contentEl ? contentEl.querySelector("span") : null;
        const description = contentEl
          ? (this._ownText(contentEl) + (contentSpan ? this._ownText(contentSpan) : "")).trim()
          : "";

        const statusEl = details.querySelector("p.tip > span > span");
        const status = statusEl ? String(statusEl.text || "").trim() : "";

        const warn = doc.querySelector(".warning-bar");
        if (warn) {
          throw String(warn.text || "").trim() || "无法查看此漫画";
        }

        const container = doc.getElementById("chapterlistload");
        if (!container) {
          throw "章节列表加载失败，可尝试清除 Cookie 后重试";
        }

        const groupTitles = doc
          .querySelectorAll(".detail-list-title > a.block")
          .map((a) => String(a.text || "").split("（")[0].trim());

        const orderEl = doc.querySelector("div.detail-list-title a.order");
        const isAscendingInHtml = Boolean(orderEl && String(orderEl.text || "").trim() === "正序");
        const sortByTime = Boolean(this._setting("sortChapter", false));

        const uls = container.children.filter((el) => el.localName === "ul");
        const groups = [];
        let latestDate = "";

        for (let i = 0; i < uls.length; i++) {
          const ul = uls[i];
          const list = [];
          for (const a of ul.querySelectorAll("li > a")) {
            const chId = this._stripOrigin(a.attributes["href"]);
            const pTitle = a.querySelector("p.title");
            let chName = pTitle ? String(pTitle.text || "").trim() : String(a.text || "").trim();
            if (a.querySelector(".detail-lock, .view-lock")) {
              chName = `🔒 ${chName}`;
            }
            const dateEl = a.querySelector("p.tip");
            const dateStr = dateEl ? String(dateEl.text || "").trim() : "";
            if (dateStr && (!latestDate || dateStr > latestDate)) {
              latestDate = dateStr;
            }
            if (chId) {
              list.push({ id: chId, name: chName || chId });
            }
          }

          if (sortByTime) {
            list.sort((a, b) => {
              const idA = parseInt((/(\d+)\/?$/.exec(a.id) || [])[1] || "0", 10);
              const idB = parseInt((/(\d+)\/?$/.exec(b.id) || [])[1] || "0", 10);
              return idA - idB;
            });
          } else if (!isAscendingInHtml) {
            list.reverse();
          }

          if (list.length > 0) {
            groups.push({
              title: groupTitles[i] || `分组 ${i + 1}`,
              items: list,
            });
          }
        }

        let chapters;
        if (groups.length > 1) {
          chapters = new Map();
          for (const g of groups) {
            const m = new Map();
            for (const ch of g.items) {
              m.set(ch.id, ch.name);
            }
            chapters.set(g.title, m);
          }
        } else {
          chapters = new Map();
          if (groups.length === 1) {
            for (const ch of groups[0].items) {
              chapters.set(ch.id, ch.name);
            }
          }
        }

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
          stars: Number.isFinite(scoreVal) ? Math.min(5, Math.max(0, scoreVal / 2)) : undefined,
          updateTime: latestDate || undefined,
          url: `${this.baseUrl}${path}`,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const path = String(epId).startsWith("/") ? String(epId) : "/" + String(epId);
      const chapterUrl = `${this.baseUrl}${path}`;
      const res = await this._get(chapterUrl);
      const body = String(res.body || "");
      const doc = new HtmlDocument(body);

      try {
        let scriptText = "";
        for (const s of doc.querySelectorAll("script")) {
          const txt = String(s.innerHTML || s.text || "");
          if (txt.includes("DM5_MID")) {
            scriptText = txt;
            break;
          }
        }
        if (!scriptText) {
          throw "Required DM5 script not found";
        }
        if (!scriptText.includes("DM5_VIEWSIGN_DT")) {
          const payMsg = doc.querySelector("div.view-pay-form p.subtitle")?.text;
          throw payMsg ? String(payMsg).trim() : "Required viewsign data missing from script";
        }

        const directImgs = doc.querySelectorAll("div#barChapter > img.load-src");
        if (directImgs.length > 0) {
          const images = directImgs
            .map((img) => this._resolveUrl(chapterUrl, img.attributes["data-src"]))
            .filter(Boolean);
          if (images.length === 0) throw "No images found";
          return { images: images };
        }

        const cid = (/var\s+DM5_CID\s*=\s*([^;]+);/.exec(scriptText) || [])[1]?.trim() || "";
        const mid = (/var\s+DM5_MID\s*=\s*([^;]+);/.exec(scriptText) || [])[1]?.trim() || "";
        const dt = (/var\s+DM5_VIEWSIGN_DT\s*=\s*"([^"]*)";/.exec(scriptText) || [])[1] || "";
        const sign = (/var\s+DM5_VIEWSIGN\s*=\s*"([^"]*)";/.exec(scriptText) || [])[1] || "";
        const countStr = (/var\s+DM5_IMAGE_COUNT\s*=\s*(\d+)\s*;/.exec(scriptText) || [])[1] || "0";
        const imageCount = parseInt(countStr, 10);

        if (!cid || !imageCount) throw "No images found";

        const chapBase = chapterUrl.replace(/\/+$/, "");
        const images = [];
        for (let p = 1; p <= imageCount; p++) {
          const qs =
            `cid=${encodeURIComponent(cid)}` +
            `&page=${p}` +
            `&key=` +
            `&language=1` +
            `&gtk=6` +
            `&_cid=${encodeURIComponent(cid)}` +
            `&_mid=${encodeURIComponent(mid)}` +
            `&_dt=${encodeURIComponent(dt)}` +
            `&_sign=${encodeURIComponent(sign)}`;
          images.push(`${chapBase}/chapterfun.ashx?${qs}`);
        }
        return { images: images };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: async (url, comicId, epId) => {
      const target = String(url || "");
      const path = epId ? (String(epId).startsWith("/") ? String(epId) : "/" + String(epId)) : "/";
      const referer = target.includes("chapterfun.ashx")
        ? target.split("chapterfun.ashx")[0]
        : `${this.baseUrl}${path}`;

      if (target.includes("chapterfun.ashx")) {
        const res = await this._get(target, { Referer: referer });
        const unpacked = this._unpackJs(String(res.body || ""));
        if (!unpacked) throw "Failed to unpack chapterfun response";

        const pixMatch = /var\s+pix\s*=\s*"([^"]*)"/.exec(unpacked);
        const pvalueMatch = /var\s+pvalue\s*=\s*\["([^"]*)"/.exec(unpacked);
        const queryMatch = /pix\s*\+\s*pvalue\[i\]\s*\+\s*"([^"]*)"/.exec(unpacked);
        const pix = pixMatch ? pixMatch[1] : "";
        const pvalue = pvalueMatch ? pvalueMatch[1] : "";
        const query = queryMatch ? queryMatch[1] : "";
        const imageUrl = this._resolveUrl(referer, pix + pvalue + query);
        if (!imageUrl) throw "Failed to resolve image URL";
        return {
          url: imageUrl,
          headers: {
            "User-Agent": Dm5.pcUA,
            Referer: referer,
          },
        };
      }

      return {
        headers: {
          "User-Agent": Dm5.pcUA,
          Referer: referer,
        },
      };
    },

    link: {
      domains: ["www.dm5.com", "www.dm5.cn", "m.dm5.com"],
      linkToId: (url) => {
        const path = String(url || "").replace(/^https?:\/\/[^\/]+/i, "").split("?")[0];
        if (/^\/manhua-[^\/]+\/?$/.test(path)) return path;
        return null;
      },
    },
  };
}
