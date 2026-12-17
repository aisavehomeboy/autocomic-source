/** @type {import('./_venera_.js')} */
class Rumanhua extends ComicSource {
  name = "如漫画";
  key = "rumanhua";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/rumanhua.js";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static fallbackDesktopUrls = ["http://www.rumanhua2.com"];
  static mobileUA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
  static decryptKeys = [
    "smkhy258",
    "smkd95fv",
    "md496952",
    "cdcsdwq",
    "vbfsa256",
    "cawf151c",
    "cd56cvda",
    "8kihnt9",
    "dso15tlo",
    "5ko6plhy",
  ];

  baseUrl = "https://m.rumanhua.com";
  desktopUrl = "https://www.rumanhua.com";

  settings = {
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: Rumanhua.defaultRelay,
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
      if (relay === undefined || relay === null) return Rumanhua.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return Rumanhua.defaultRelay;
    }
  }

  _relayTarget(relay, url) {
    if (!relay) return url;
    if (/[?&](url|quest|target|q)=$/.test(relay)) {
      return relay + encodeURIComponent(url);
    }
    return relay + url;
  }

  async _sendNativePreservingPost(method, url, headers, body) {
    if (method !== "POST") {
      return await Network.sendRequest(method, url, headers, body);
    }
    let current = url;
    for (let hop = 0; hop < 4; hop++) {
      const res = await Network.sendRequest(method, current, headers, body, { followRedirects: false });
      const loc = res.headers && (res.headers["location"] || res.headers["Location"]);
      if (res.status >= 300 && res.status < 400 && loc) {
        current = this._resolveUrl(current, Array.isArray(loc) ? loc[0] : loc);
        continue;
      }
      return res;
    }
    return await Network.sendRequest(method, current, headers, body);
  }

  async _request(method, url, headers = {}, body = null) {
    const isAbs = /^https?:\/\//i.test(url);
    const relPath = isAbs
      ? (url.startsWith(this.desktopUrl) ? url.slice(this.desktopUrl.length) : null)
      : (url.startsWith("/") ? url : "/" + url);
    const targets = relPath !== null
      ? [
          this.desktopUrl + relPath,
          ...Rumanhua.fallbackDesktopUrls.map((base) => base + relPath),
        ]
      : [url];
    const reqHeaders = { "User-Agent": Rumanhua.mobileUA, ...headers };
    if (!this.isWeb) {
      let lastError = null;
      for (const target of targets) {
        try {
          const res = await this._sendNativePreservingPost(method, target, reqHeaders, body);
          if (res.status >= 200 && res.status < 400) {
            return res;
          }
          lastError = `Invalid status code: ${res.status}`;
        } catch (e) {
          lastError = String(e);
        }
      }
      throw lastError || `Failed to load ${targets[0]}`;
    }

    const relays = [];
    const configured = this.webRelay;
    if (configured) {
      relays.push(configured);
      for (const relay of Rumanhua.fallbackRelays) {
        if (!relays.includes(relay)) relays.push(relay);
      }
    }
    let lastError = null;
    for (const target of targets) {
      for (const relay of relays) {
        try {
          const res = await Network.sendRequest(method, this._relayTarget(relay, target), reqHeaders, body);
          if (res.status >= 200 && res.status < 400 && res.body) {
            return res;
          }
          lastError = `HTTP ${res.status}`;
        } catch (e) {
          lastError = String(e);
        }
      }
    }
    if (relays.length === 0) {
      const res = await Network.sendRequest(method, targets[0], reqHeaders, body);
      if (res.status < 200 || res.status >= 400) {
        throw `Invalid status code: ${res.status}`;
      }
      return res;
    }
    throw `Failed to load ${targets[0]} (Web): ${lastError || "network error"}`;
  }

  async _get(url, headers = {}) {
    return this._request("GET", url, headers, null);
  }

  async _postForm(url, formBody, headers = {}) {
    return this._request(
      "POST",
      url,
      { "Content-Type": "application/x-www-form-urlencoded", ...headers },
      formBody
    );
  }

  _resolveUrl(base, rel) {
    if (!rel) return "";
    const s = String(rel).trim();
    if (!s) return "";
    if (s.startsWith("data:") || s.startsWith("blob:")) return s;
    if (s.startsWith("//")) return "https:" + s;
    if (/^https?:\/\//i.test(s)) return s;
    const m = /^(https?:\/\/[^\/]+)/i.exec(base || this.desktopUrl);
    const origin = m ? m[1] : this.desktopUrl;
    if (s.startsWith("/")) return origin + s;
    return origin + "/" + s;
  }

  _ownText(el) {
    if (!el) return "";
    return el.nodes
      .filter((n) => n.type === "text")
      .map((n) => n.text)
      .join("")
      .trim();
  }

  _decodeBase64(str) {
    let clean = String(str || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    const rem = clean.length % 4;
    if (rem === 2) clean += "==";
    else if (rem === 3) clean += "=";
    return Convert.decodeBase64(clean);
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

  _decryptPages(cipherData, index) {
    const keyStr = Rumanhua.decryptKeys[index];
    if (!keyStr) throw `Unknown decrypt index: ${index}`;
    const keyBytes = new Uint8Array(Convert.encodeUtf8(keyStr));
    const bytes = new Uint8Array(this._decodeBase64(cipherData));
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = bytes[i] ^ keyBytes[i % keyBytes.length];
    }
    const innerBase64 = Convert.decodeUtf8(bytes.buffer);
    const jsonStr = Convert.decodeUtf8(this._decodeBase64(innerBase64));
    return JSON.parse(jsonStr);
  }

  _parseRanking(html) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      for (const el of doc.querySelectorAll(".likedata")) {
        const a = el.querySelector("a");
        const titleEl = el.querySelector(".le-t");
        if (!a || !titleEl) continue;
        const id = String(a.attributes["href"] || "").replace(/^https?:\/\/[^\/]+/i, "").replace(/^\/+|\/+$/g, "");
        const title = String(titleEl.text || "").trim();
        const authorEl = el.querySelector(".likeinfo > p");
        const author = authorEl ? String(authorEl.text || "").trim().replace(/^作者：/, "").trim() : "";
        const descEl = el.querySelector(".le-j");
        const description = descEl ? String(descEl.text || "").trim() : "";
        const img = el.querySelector("img");
        const cover = img ? this._resolveUrl(this.desktopUrl, img.attributes["data-src"] || img.attributes["src"]) : "";
        if (id && title) {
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
      return {
        comics: comics,
        maxPage: 1,
      };
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "精品榜",
      type: "multiPageComicList",
      load: async (page) => {
        const res = await this._get(`${this.desktopUrl}/rank/1`);
        return this._parseRanking(res.body);
      },
    },
    {
      title: "最近更新",
      type: "multiPageComicList",
      load: async (page) => {
        const res = await this._get(`${this.desktopUrl}/rank/5`);
        return this._parseRanking(res.body);
      },
    },
  ];

  category = {
    title: "如漫画",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: [
          "全部", "冒险", "热血", "都市", "玄幻", "悬疑", "耽美", "恋爱", "生活",
          "搞笑", "穿越", "修真", "后宫", "女主", "古风", "连载", "完结",
        ],
        itemType: "category",
        categoryParams: [
          "", "1", "2", "3", "4", "5", "6", "7", "8",
          "9", "10", "11", "12", "13", "14", "15", "16",
        ],
      },
    ],
    enableRankingPage: true,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const url = param
        ? `${this.desktopUrl}/sort/${encodeURIComponent(param)}`
        : `${this.desktopUrl}/rank/1`;
      const res = await this._get(url);
      return this._parseRanking(res.body);
    },
    optionList: [],
    ranking: {
      options: [
        "1-精品榜",
        "2-人气榜",
        "3-推荐榜",
        "4-黑马榜",
        "5-最近更新",
        "6-新漫画",
      ],
      load: async (option, page) => {
        const rankId = option || "1";
        const res = await this._get(`${this.desktopUrl}/rank/${encodeURIComponent(rankId)}`);
        return this._parseRanking(res.body);
      },
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      if (!q) {
        const res = await this._get(`${this.desktopUrl}/rank/1`);
        return this._parseRanking(res.body);
      }

      const res = await this._postForm(
        `${this.desktopUrl}/s`,
        `k=${encodeURIComponent(q.slice(0, 12))}`
      );
      const doc = new HtmlDocument(res.body);
      try {
        const comics = [];
        for (const el of doc.querySelectorAll(".item-data > div")) {
          const a = el.querySelector("a");
          const titleEl = el.querySelector(".e-title, .title");
          if (!a || !titleEl) continue;
          const id = String(a.attributes["href"] || "").replace(/^https?:\/\/[^\/]+/i, "").replace(/^\/+|\/+$/g, "");
          const title = String(titleEl.text || "").trim();
          const authorEl = el.querySelector(".tip");
          const author = authorEl ? String(authorEl.text || "").trim() : "";
          const img = el.querySelector("img");
          const cover = img ? this._resolveUrl(this.desktopUrl, img.attributes["data-src"] || img.attributes["src"]) : "";
          if (id && title) {
            comics.push(
              new Comic({
                id: id,
                title: title,
                subTitle: author,
                cover: cover,
              })
            );
          }
        }
        return {
          comics: comics,
          maxPage: 1,
        };
      } finally {
        doc.dispose();
      }
    },
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const mangaId = String(id).replace(/^\/+|\/+$/g, "");
      const res = await this._get(`${this.desktopUrl}/${mangaId}/`);
      const doc = new HtmlDocument(res.body);

      let title = "";
      let cover = "";
      let author = "";
      let genres = [];
      let status = "";
      let updateTime = "";
      let description = "";
      const rawChapters = [];
      let hasMore = false;

      try {
        const comicInfo = doc.querySelector(".comicInfo");
        if (!comicInfo) throw "Comic details not found";

        const img = comicInfo.querySelector("img");
        cover = img ? this._resolveUrl(this.desktopUrl, img.attributes["data-src"] || img.attributes["src"]) : "";

        const container = comicInfo.querySelector(".detinfo");
        if (!container) throw "Comic info container not found";

        const h1 = container.querySelector("h1");
        title = h1 ? String(h1.text || "").trim() : "";

        for (const sp of container.querySelectorAll("span")) {
          const text = this._ownText(sp);
          if (text.length < 4) continue;
          const prefix = text.slice(0, 4);
          const value = text.slice(4).trimStart();
          if (prefix === "作 者：") {
            author = value;
          } else if (prefix === "更新时间") {
            updateTime = value.replace(/^：/, "").trim();
          } else if (prefix === "标 签：") {
            genres = value.split(/\s+/).filter(Boolean);
          } else if (prefix === "状 态：") {
            status = value;
          }
        }

        const contentEl = container.querySelector(".content");
        description = contentEl ? String(contentEl.text || "").trim() : "";

        const chapBox = doc.querySelector(".chapterlistload");
        if (chapBox) {
          const ul = chapBox.children[0];
          if (ul) {
            for (const el of ul.children) {
              const link = el.attributes["href"] ? el : el.querySelector("a");
              if (!link) continue;
              const chId = String(link.attributes["href"] || "").replace(/^\/+|\.html$/gi, "");
              const chName = String(link.text || "").trim();
              if (chId) {
                rawChapters.push({ id: chId, name: chName || chId });
              }
            }
          }
          hasMore = chapBox.querySelector(".chaplist-more") !== null;
        }
      } finally {
        doc.dispose();
      }

      if (hasMore) {
        const moreRes = await this._postForm(
          `${this.desktopUrl}/morechapter`,
          `id=${encodeURIComponent(mangaId)}`,
          { Referer: `${this.desktopUrl}/${mangaId}/` }
        );
        const json = JSON.parse(moreRes.body);
        const moreList = Array.isArray(json.data) ? json.data : [];
        for (const ch of moreList) {
          if (ch && ch.chapterid) {
            rawChapters.push({
              id: `${mangaId}/${ch.chapterid}`,
              name: String(ch.chaptername || ch.chapterid).trim(),
            });
          }
        }
      }

      // 页面章节默认倒序（最新在前），反转为正序（最早章节在前）
      rawChapters.reverse();
      const chapters = new Map();
      for (const ch of rawChapters) {
        chapters.set(ch.id, ch.name);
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
        updateTime: updateTime || undefined,
        url: `${this.desktopUrl}/${mangaId}/`,
      });
    },

    loadEp: async (comicId, epId) => {
      const cleanEp = String(epId).replace(/^\/+|\.html$/gi, "");
      const res = await this._get(`${this.desktopUrl}/${cleanEp}.html`);
      const doc = new HtmlDocument(res.body);

      let indexStr = "";
      let packedScript = "";
      try {
        const reader = doc.querySelector(".readerContainer");
        indexStr = reader ? String(reader.attributes["data-id"] || "") : "";
        for (const s of doc.querySelectorAll("script")) {
          const txt = String(s.innerHTML || s.text || "");
          if (txt.includes("eval")) {
            packedScript = txt;
            break;
          }
        }
      } finally {
        doc.dispose();
      }

      if (!indexStr || !packedScript) {
        throw "Chapter reader data not found";
      }
      const index = parseInt(indexStr, 10);
      const unpacked = this._unpackJs(packedScript);
      const match = /var\s+__c0rst96\s*=\s*"([^"]+)"/.exec(unpacked);
      if (!match) {
        throw "Failed to extract encrypted chapter data";
      }
      const list = this._decryptPages(match[1], index);
      const images = (Array.isArray(list) ? list : [])
        .map((img) => this._resolveUrl(this.desktopUrl, img))
        .filter(Boolean);
      if (images.length === 0) throw "No images found";
      return { images: images };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          "User-Agent": Rumanhua.mobileUA,
          Referer: `${this.desktopUrl}/`,
        },
      };
    },

    link: {
      domains: ["m.rumanhua.com", "www.rumanhua.com", "m.rumanhua2.com", "www.rumanhua2.com"],
      linkToId: (url) => {
        const path = String(url || "").replace(/^https?:\/\/[^\/]+/i, "").split("?")[0];
        const seg = path.split("/").filter(Boolean)[0];
        if (seg && /^[A-Za-z]{7}$/.test(seg)) return seg;
        return null;
      },
    },
  };
}
