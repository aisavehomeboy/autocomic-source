/** @type {import('./_venera_.js')} */
class TibiuComics extends ComicSource {
  name = "TIBIU漫画";
  key = "tibiucomics";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/tibiucomics.js";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static pcUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0";
  static mobileUA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
  static pageSize = 30;

  baseUrl = "https://comic.tibiu.net";

  settings = {
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: TibiuComics.defaultRelay,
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
      if (relay === undefined || relay === null) return TibiuComics.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return TibiuComics.defaultRelay;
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
    const reqHeaders = { "User-Agent": TibiuComics.mobileUA, ...headers };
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
      for (const relay of TibiuComics.fallbackRelays) {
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

  _cleanDescription(raw) {
    return this._unescapeHtml(raw || "")
      .replace(/"br \/"/g, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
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
      description: this._cleanDescription(dto.content || ""),
    });
  }

  async _loadApiList(page, params) {
    const current = Math.max(1, Number(page || 1));
    const qs = [`page=${current}`, `size=${TibiuComics.pageSize}`];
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
      maxPage: list.length >= TibiuComics.pageSize ? current + 1 : current,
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
    title: "TIBIU漫画",
    parts: [
      {
        name: "进度",
        type: "fixed",
        categories: ["全部", "连载", "完结"],
        itemType: "category",
        categoryParams: ["", "连载", "完结"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const order = options && options[0] ? options[0] : "hits";
      const params = [["order", order]];
      if (param) {
        params.push(["serialize", param]);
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
      const serialize = options && options[0] ? options[0] : "";
      const order = options && options[1] ? options[1] : "hits";
      const params = [["order", order]];
      if (q) {
        params.push(["key", q]);
      }
      if (serialize) {
        params.push(["serialize", serialize]);
      }
      return this._loadApiList(page, params);
    },
    optionList: [
      {
        label: "进度",
        options: ["-全部", "连载-连载", "完结-完结"],
      },
      {
        label: "排序",
        options: ["hits-热门人气", "addtime-更新时间", "score-评分"],
      },
    ],
  };

  comic = {
    loadInfo: async (id) => {
      const path = String(id).startsWith("/") ? String(id) : "/" + String(id);
      const cid = path.split("/").filter(Boolean).pop();
      if (!cid) throw "Invalid comic id";

      const infoRes = await this._get(`${this.baseUrl}/index.php/api/data/comicinfo?cid=${encodeURIComponent(cid)}`);
      const infoJson = JSON.parse(infoRes.body);
      const comicName = infoJson?.data?.name ? this._unescapeHtml(infoJson.data.name) : "";
      if (!comicName) throw "Comic not found";

      const searchRes = await this._get(`${this.baseUrl}/api/data/comic?key=${encodeURIComponent(comicName)}`);
      const searchJson = JSON.parse(searchRes.body);
      const candidates = Array.isArray(searchJson.data) ? searchJson.data : [];
      const dto =
        candidates.find((item) => this._stripOrigin(item.url || "") === path || String(item.id) === String(cid)) ||
        candidates[0];
      if (!dto) throw "Comic details not found";

      const chapRes = await this._get(`${this.baseUrl}/api/comic/chapter?mid=${encodeURIComponent(dto.id || cid)}`);
      const chapJson = JSON.parse(chapRes.body);
      const chapList = Array.isArray(chapJson.data) ? chapJson.data : [];

      const chapters = new Map();
      let updateTime = dto.addtime ? String(dto.addtime).trim() : "";
      for (const ch of chapList) {
        const link = this._stripOrigin(ch.link || "");
        const chName = this._unescapeHtml(ch.name || link);
        if (link) {
          chapters.set(link, chName);
        }
        if (ch.addtime) {
          updateTime = String(ch.addtime).trim();
        }
      }

      const tags = Array.isArray(dto.tags) ? dto.tags.map((t) => this._unescapeHtml(t)).filter(Boolean) : [];
      const status = dto.serialize ? String(dto.serialize).trim() : "";
      const author = dto.author ? this._unescapeHtml(dto.author) : "";

      return new ComicDetails({
        title: this._unescapeHtml(dto.name || comicName),
        cover: this._resolveUrl(this.baseUrl, dto.pic || ""),
        description: this._cleanDescription(dto.content || ""),
        tags: {
          作者: author ? [author] : [],
          状态: status ? [status] : [],
          标签: tags,
        },
        chapters: chapters,
        updateTime: updateTime || undefined,
        url: `${this.baseUrl}${path}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const path = String(epId).startsWith("/") ? String(epId) : "/" + String(epId);
      const chapId = path.split("/").filter(Boolean).pop();
      if (!chapId) throw "Invalid chapter id";

      const res = await this._get(`${this.baseUrl}/index.php/api/data/pic?cid=${encodeURIComponent(chapId)}`, {
        Referer: `${this.baseUrl}${path}`,
      });
      const json = JSON.parse(res.body);
      if (json.code !== 1) {
        throw json.msg || "该章节需要会员或购买";
      }
      const pics = Array.isArray(json.data) ? [...json.data] : [];
      pics.sort((a, b) => Number(a.xid || 0) - Number(b.xid || 0));
      const images = pics.map((p) => this._resolveUrl(this.baseUrl, p.img)).filter(Boolean);
      if (images.length === 0) throw "No images found";
      return { images: images };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          "User-Agent": TibiuComics.pcUA,
        },
      };
    },

    link: {
      domains: ["comic.tibiu.net"],
      linkToId: (url) => {
        const path = String(url || "").replace(/^https?:\/\/[^\/]+/i, "").split("?")[0];
        const parts = path.split("/").filter(Boolean);
        if (parts.length >= 2 && (parts[0] === "comic" || parts[0] === "chapter")) {
          return `/comic/${parts[1]}`;
        }
        return null;
      },
    },
  };
}
