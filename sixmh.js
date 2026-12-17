/** @type {import('./_venera_.js')} */
class SixMH extends ComicSource {
  name = "六漫画";
  key = "sixmh";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/sixmh.js";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static pcUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0";
  static mobileUA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
  static searchIntervalMs = 1500;
  static paramsAesKey = "9S8$vJnU2ANeSRoF";

  baseUrl = "https://www.liumanhua.com";
  _lastSearchTime = 0;

  settings = {
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: SixMH.defaultRelay,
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
      if (relay === undefined || relay === null) return SixMH.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return SixMH.defaultRelay;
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
    const reqHeaders = { "User-Agent": SixMH.pcUA, ...headers };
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
      for (const relay of SixMH.fallbackRelays) {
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
    const key = Convert.encodeUtf8(SixMH.paramsAesKey);
    const decrypted = new Uint8Array(Convert.decryptAesCbc(ciphertext, key, iv));
    const pad = decrypted[decrypted.length - 1];
    const unpadded =
      pad >= 1 && pad <= 16 && pad <= decrypted.length
        ? decrypted.slice(0, decrypted.length - pad)
        : decrypted;
    const jsonText = Convert.decodeUtf8(unpadded.buffer);
    return JSON.parse(jsonText);
  }

  _parseListing(html, page) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      for (const ul of doc.querySelectorAll("div.cy_list_mh ul")) {
        const link = ul.querySelector("li.title > a");
        if (!link) continue;
        const id = this._stripOrigin(link.attributes["href"]);
        const title = String(link.text || "").trim();
        const img = ul.querySelector("img");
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

      const pager = doc.querySelector("#Pagination, .NewPages");
      const buttons = pager ? pager.querySelectorAll("a") : [];
      const hasNext =
        buttons.length >= 2 &&
        buttons[buttons.length - 1].attributes["href"] !== buttons[buttons.length - 2].attributes["href"];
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
    title: "六漫画",
    parts: [
      {
        name: "标签",
        type: "dynamic",
        loader: async () => {
          const res = await this._get(`${this.baseUrl}/category/`);
          const doc = new HtmlDocument(res.body);
          try {
            const box = doc.querySelector(".cate-selector, .cy_list_l, .ticai, .stui-screen__list");
            const items = [
              {
                label: "全部",
                target: {
                  page: "category",
                  attributes: { category: "全部", param: "" },
                },
              },
            ];
            if (box) {
              for (const a of box.querySelectorAll('a[href*="/tags/"]')) {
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
      const waitMs = this._lastSearchTime + SixMH.searchIntervalMs - now;
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      let res;
      try {
        res = await this._get(`${this.baseUrl}/search/${encodeURIComponent(q)}/${current}`, {
          "User-Agent": SixMH.mobileUA,
        });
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
        const info = doc.querySelector("div.cy_info");
        if (!info) throw "Comic details not found";

        const titleEl = info.querySelector("div.cy_title");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const coverEl = info.querySelector("div.cy_info_cover > a > img.pic");
        const cover = coverEl ? this._resolveUrl(this.baseUrl, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";
        const descEl = info.querySelector("div.cy_desc #comic-description");
        const description = descEl ? String(descEl.text || "").trim() : "";

        let author = "";
        let status = "";
        let genres = [];

        for (const sp of info.querySelectorAll("div.cy_xinxi span")) {
          const text = String(sp.text || "").trim();
          if (text.includes("作者")) {
            const a = sp.querySelector("a");
            author = a ? String(a.text || "").trim() : "";
          } else if (text.includes("状态")) {
            if (text.includes("连载")) status = "连载中";
            else if (text.includes("完结")) status = "已完结";
          } else if (text.includes("类别")) {
            genres = sp
              .querySelectorAll("a")
              .map((a) => String(a.text || "").trim())
              .filter(Boolean);
          }
        }

        // 页面章节列表默认倒序（最新在前），反转为正序（最早章节在前）
        const rawChapters = [];
        for (const li of doc.querySelectorAll("ul#mh-chapter-list-ol-0 li.chapter__item")) {
          const link = li.children[0] || li.querySelector("a");
          if (!link) continue;
          const chId = this._stripOrigin(link.attributes["href"]);
          const chName = String(link.text || "").trim();
          if (chId) {
            rawChapters.push({ id: chId, name: chName || chId });
          }
        }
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
            类别: genres,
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
          "User-Agent": SixMH.pcUA,
        },
      };
    },
  };
}
