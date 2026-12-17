/** @type {import('./_venera_.js')} */
class Qimanwu extends ComicSource {
  name = "奇漫屋";
  key = "qimanwu";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/qimanwu.js";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static pcUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0";
  static searchIntervalMs = 1500;
  static paramsAesKey = "9S8$vJnU2ANeSRoF";

  baseUrl = "https://www.qimanwu.app";
  _lastSearchTime = 0;

  settings = {
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: Qimanwu.defaultRelay,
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
      if (relay === undefined || relay === null) return Qimanwu.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return Qimanwu.defaultRelay;
    }
  }

  _relayTarget(relay, url) {
    if (!relay) return url;
    if (/[?&](url|quest|target|q)=$/.test(relay)) {
      return relay + encodeURIComponent(url);
    }
    return relay + url;
  }

  async _get(url, headers = {}, allow404 = false) {
    const target = /^https?:\/\//i.test(url) ? url : this.baseUrl + (url.startsWith("/") ? url : "/" + url);
    const reqHeaders = { "User-Agent": Qimanwu.pcUA, ...headers };
    if (!this.isWeb) {
      const res = await Network.get(target, reqHeaders);
      if (allow404 && res.status === 404) return res;
      if (res.status < 200 || res.status >= 400) {
        throw `Invalid status code: ${res.status}`;
      }
      return res;
    }

    const relays = [];
    const configured = this.webRelay;
    if (configured) {
      relays.push(configured);
      for (const relay of Qimanwu.fallbackRelays) {
        if (!relays.includes(relay)) relays.push(relay);
      }
    }
    let lastError = null;
    for (const relay of relays) {
      try {
        const res = await Network.get(this._relayTarget(relay, target), reqHeaders);
        if (allow404 && res.status === 404 && res.body) return res;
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
      if (allow404 && res.status === 404) return res;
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

  _decodeBase64(str) {
    let clean = String(str || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    const rem = clean.length % 4;
    if (rem === 2) clean += "==";
    else if (rem === 3) clean += "=";
    return Convert.decodeBase64(clean);
  }

  _decryptParams(literal) {
    const jsonSafe = String(literal).replace(/\\([\s\S])|"/g, (_, esc) => {
      if (!esc) return '\\"';
      if (esc === "'") return "'";
      return "\\" + esc;
    });
    const params = JSON.parse('"' + jsonSafe + '"');
    const raw = new Uint8Array(this._decodeBase64(params));
    if (raw.length <= 16) {
      throw "Invalid encrypted params payload";
    }
    const iv = raw.slice(0, 16).buffer;
    const ciphertext = raw.slice(16).buffer;
    const key = Convert.encodeUtf8(Qimanwu.paramsAesKey);
    const decrypted = new Uint8Array(Convert.decryptAesCbc(ciphertext, key, iv));
    const pad = decrypted[decrypted.length - 1];
    const unpadded =
      pad >= 1 && pad <= 16 && pad <= decrypted.length
        ? decrypted.slice(0, decrypted.length - pad)
        : decrypted;
    const jsonText = Convert.decodeUtf8(unpadded.buffer);
    return JSON.parse(jsonText);
  }

  _toAuthor(str) {
    const s = String(str || "").trim();
    if (!s || s === "☪") return "";
    return s;
  }

  _parseCard(el) {
    const link = el.querySelector(".title a");
    if (!link) return null;
    const id = this._stripOrigin(link.attributes["href"]);
    const title = String(link.text || "").trim();
    if (!id || !title) return null;
    const img = el.querySelector("img");
    const cover = img ? this._resolveUrl(this.baseUrl, img.attributes["src"] || img.attributes["data-src"]) : "";

    let author = "";
    let tags = [];
    for (const line of el.querySelectorAll(".line")) {
      if (line.querySelector(".logo_1")) {
        const spans = line.querySelectorAll("span");
        if (spans.length > 0) {
          author = this._toAuthor(spans[spans.length - 1].text);
        }
      } else if (line.querySelector(".logo_2")) {
        tags = line
          .querySelectorAll("a")
          .map((a) => String(a.text || "").trim())
          .filter(Boolean);
      }
    }

    return new Comic({
      id: id,
      title: title,
      subTitle: author,
      cover: cover,
      tags: tags,
    });
  }

  _parseListing(html, page) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      for (const el of doc.querySelectorAll(".searchResult .list > .item, .bookList_2 > .item")) {
        const card = this._parseCard(el);
        if (card) comics.push(card);
      }
      const nextBtn = doc.querySelector('.divpage a.next[href^="/"], .pager a.next[href^="/"]');
      const hasNext = nextBtn !== null;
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
    title: "奇漫屋",
    parts: [
      {
        name: "标签",
        type: "dynamic",
        loader: async () => {
          const res = await this._get(`${this.baseUrl}/category`);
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
            for (const a of doc.querySelectorAll('.indexForm a[href*="/tags/"]')) {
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
        options: ["order/hits-热门人气", "order/addtime-更新时间", "order/score-评分"],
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
      const waitMs = this._lastSearchTime + Qimanwu.searchIntervalMs - now;
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      let res;
      try {
        res = await this._get(`${this.baseUrl}/search?key=${encodeURIComponent(q)}&page=${current}`);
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
      const res = await this._get(`${this.baseUrl}${path}`, {}, true);
      const doc = new HtmlDocument(res.body);

      try {
        if (res.status === 404) {
          const msg = doc.querySelector(".message")?.text;
          throw msg ? String(msg).trim() : "漫画已下架 (404)";
        }

        const info = doc.querySelector(".comicInfo");
        if (!info) throw "Comic details not found";

        const titleEl = info.querySelector("p.title");
        const title = titleEl ? this._ownText(titleEl) || String(titleEl.text || "").trim() : "";
        const coverEl = info.querySelector(".cover img");
        const cover = coverEl ? this._resolveUrl(this.baseUrl, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

        const fields = {};
        for (const sp of info.querySelectorAll(".info span.l, .info span.s")) {
          const own = this._ownText(sp);
          const idx = own.indexOf("：");
          if (idx !== -1) {
            const label = own.slice(0, idx).replace(/\s+/g, "");
            fields[label] = { el: sp, val: own.slice(idx + 1).trim() };
          }
        }

        const author = fields["作者"] ? this._toAuthor(fields["作者"].val) : "";
        const genres = fields["类别"]
          ? fields["类别"].el
              .querySelectorAll("a")
              .map((a) => String(a.text || "").trim())
              .filter(Boolean)
          : [];
        const rawStatus = fields["状态"] ? fields["状态"].val : "";
        const status =
          rawStatus === "连载" || rawStatus === "连载中"
            ? "连载中"
            : rawStatus === "完结" || rawStatus === "已完结"
              ? "已完结"
              : rawStatus;

        const descEl = info.querySelector("p.content");
        const description = descEl ? String(descEl.text || "").trim() : "";

        const chapters = new Map();
        for (const a of doc.querySelectorAll('#chapterList a[href*="/chapter/"]')) {
          const chId = this._stripOrigin(a.attributes["href"]);
          const chName = String(a.text || "").trim();
          if (chId) {
            chapters.set(chId, chName || chId);
          }
        }

        const updatedEl = doc.querySelector("#chapterList .topBar .fr");
        let updateTime = "";
        if (updatedEl) {
          const txt = String(updatedEl.text || "").trim();
          const idx = txt.indexOf("：");
          updateTime = idx !== -1 ? txt.slice(idx + 1).trim() : txt;
        }

        const recommend = [];
        for (const item of doc.querySelectorAll(".otherMore .item")) {
          const card = this._parseCard(item);
          if (card && card.id !== path) {
            recommend.push(card);
          }
        }

        return new ComicDetails({
          title: title,
          cover: cover,
          description: description,
          tags: {
            作者: author ? [author] : [],
            状态: status ? [status] : [],
            类别: genres,
          },
          chapters: chapters,
          recommend: recommend,
          updateTime: updateTime || undefined,
          url: `${this.baseUrl}${path}`,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const path = String(epId).startsWith("/") ? String(epId) : "/" + String(epId);
      const res = await this._get(`${this.baseUrl}${path}`);
      const match = /params\s*=\s*'([^']+)'/.exec(String(res.body || ""));
      if (!match) {
        throw "Encrypted chapter params not found";
      }
      const data = this._decryptParams(match[1]);
      const images = (Array.isArray(data.images) ? data.images : [])
        .map((img) => this._resolveUrl(this.baseUrl, img))
        .filter(Boolean);
      if (images.length === 0) throw "No images found";
      return { images: images };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          "User-Agent": Qimanwu.pcUA,
          Referer: `${this.baseUrl}/`,
        },
      };
    },

    onThumbnailLoad: (url) => {
      return {
        headers: {
          "User-Agent": Qimanwu.pcUA,
          Referer: `${this.baseUrl}/`,
        },
      };
    },

    link: {
      domains: ["www.qimanwu.app", "m.qimanwu.app", "qimanwu.app"],
      linkToId: (url) => {
        const path = String(url || "").replace(/^https?:\/\/[^\/]+/i, "").split("?")[0];
        const parts = path.split("/").filter(Boolean);
        if (parts[0] === "comic" && parts[1]) {
          return `/comic/${parts[1]}`;
        }
        return null;
      },
    },
  };
}
