/** @type {import('./_venera_.js')} */
class Miaoqu extends ComicSource {
  name = "喵趣漫画";
  key = "miaoqu";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/miaoqu.js";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static pcUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0";
  static mobileUA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
  static searchIntervalMs = 1500;
  static decryptKeys = [
    "8-bXd9iN",
    "8-RXyjry",
    "8-oYvwVy",
    "8-4ZY57U",
    "8-mbJpU7",
    "8-6MM2Ei",
    "8-54TiQr",
    "8-Ph5xx9",
    "8-bYgePR",
    "8-Z9A3bW",
  ];

  baseUrl = "https://www.miaoqumh.org";
  mobileUrl = "https://m.miaoqumh.org";
  _lastSearchTime = 0;

  settings = {
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: Miaoqu.defaultRelay,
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
      if (relay === undefined || relay === null) return Miaoqu.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return Miaoqu.defaultRelay;
    }
  }

  _relayTarget(relay, url) {
    if (!relay) return url;
    if (/[?&](url|quest|target|q)=$/.test(relay)) {
      return relay + encodeURIComponent(url);
    }
    return relay + url;
  }

  async _get(url, headers = {}, allowErrorStatus = false) {
    const target = /^https?:\/\//i.test(url) ? url : this.baseUrl + (url.startsWith("/") ? url : "/" + url);
    const reqHeaders = { "User-Agent": Miaoqu.pcUA, ...headers };
    if (!this.isWeb) {
      const res = await Network.get(target, reqHeaders);
      if (!allowErrorStatus && (res.status < 200 || res.status >= 400)) {
        throw `Invalid status code: ${res.status}`;
      }
      return res;
    }

    const relays = [];
    const configured = this.webRelay;
    if (configured) {
      relays.push(configured);
      for (const relay of Miaoqu.fallbackRelays) {
        if (!relays.includes(relay)) relays.push(relay);
      }
    }
    let lastError = null;
    for (const relay of relays) {
      try {
        const res = await Network.get(this._relayTarget(relay, target), reqHeaders);
        if (allowErrorStatus ? Boolean(res.body) : res.status >= 200 && res.status < 400 && res.body) {
          return res;
        }
        lastError = `HTTP ${res.status}`;
      } catch (e) {
        lastError = String(e);
      }
    }
    if (relays.length === 0) {
      const res = await Network.get(target, reqHeaders);
      if (!allowErrorStatus && (res.status < 200 || res.status >= 400)) {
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

  _parseListing(html, page) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      const wrap = doc.getElementById("mangawrap");
      if (wrap) {
        for (const el of wrap.children) {
          const link = el.children[0];
          if (!link) continue;
          const style = String(link.attributes["style"] || "");
          const bgMatch = /background:\s*url\(([^)]+)\)/i.exec(style);
          const rawCover = bgMatch ? bgMatch[1].replace(/^['"]|['"]$/g, "") : "";
          const id = this._stripOrigin(link.attributes["href"]);
          const nameEl = el.querySelector(".manga-name");
          const title = nameEl ? String(nameEl.text || "").trim() : "";
          const authorEl = el.querySelector(".manga-author");
          const author = authorEl ? String(authorEl.text || "").trim() : "";
          if (id && title) {
            comics.push(
              new Comic({
                id: id,
                title: title,
                subTitle: author,
                cover: this._resolveUrl(this.baseUrl, rawCover),
              })
            );
          }
        }
      }

      const nextBtn = doc.getElementById("next");
      const nextHref = nextBtn ? String(nextBtn.attributes["href"] || "") : "";
      const nextSeg = nextHref.split("/").filter(Boolean).pop() || "";
      const current = Math.max(1, Number(page || 1));
      const hasNext = Boolean(nextHref && nextSeg !== String(current));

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
    title: "喵趣漫画",
    parts: [
      {
        name: "标签",
        type: "dynamic",
        loader: async () => {
          const res = await this._get(`${this.mobileUrl}/category/`, {
            "User-Agent": Miaoqu.mobileUA,
          });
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
      const waitMs = this._lastSearchTime + Miaoqu.searchIntervalMs - now;
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      let res;
      try {
        res = await this._get(`${this.baseUrl}/search/${encodeURIComponent(q)}/${current}`, {}, true);
      } finally {
        this._lastSearchTime = Date.now();
      }
      if (res.status === 404) {
        throw "服务器错误，无法搜索";
      }
      if (res.status < 200 || res.status >= 400) {
        throw `Invalid status code: ${res.status}`;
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
      const res = await this._get(`${this.mobileUrl}${path}`, {
        "User-Agent": Miaoqu.mobileUA,
      });
      const doc = new HtmlDocument(res.body);

      try {
        const textEl = doc.querySelector(".text");
        const description = textEl ? String(textEl.text || "").trim() : "";
        const infobox = doc.querySelector(".infobox");
        if (!infobox) throw "Comic details not found";

        const titleEl = infobox.querySelector(".title");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const imgEl = infobox.querySelector("img");
        const cover = imgEl ? this._resolveUrl(this.mobileUrl, imgEl.attributes["src"] || imgEl.attributes["data-src"]) : "";

        let author = "";
        let genres = [];
        let updateTime = "";

        for (const el of infobox.querySelectorAll(".tage")) {
          const t = String(el.text || "").trim();
          if (t.startsWith("作者：")) {
            author = t.slice(3).trim();
          } else if (t.startsWith("类型：")) {
            genres = el
              .querySelectorAll("a")
              .map((a) => String(a.text || "").trim())
              .filter(Boolean);
          } else if (t.startsWith("更新于")) {
            updateTime = t;
          }
        }

        const chapters = new Map();
        for (const li of doc.querySelectorAll("ul.list > li")) {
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
          updateTime: updateTime || undefined,
          url: `${this.mobileUrl}${path}`,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const path = String(epId).startsWith("/") ? String(epId) : "/" + String(epId);
      const res = await this._get(`${this.baseUrl}${path}`, {}, true);
      const body = String(res.body || "");

      const dataMatch = /var DATA='([^']*)'/.exec(body);
      if (!dataMatch) {
        throw `Failed to extract chapter image data (status=${res.status})`;
      }

      const cidStr = path.split("/").filter(Boolean).pop().replace(/\.html$/i, "");
      const cid = parseInt(cidStr, 10);
      if (!Number.isFinite(cid)) {
        throw `Illegal cid: ${cidStr}`;
      }

      const keyStr = Miaoqu.decryptKeys[cid % 10];
      const keyBytes = new Uint8Array(Convert.encodeUtf8(keyStr));
      const bytes = new Uint8Array(this._decodeBase64(dataMatch[1]));
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = bytes[i] ^ keyBytes[i & 7];
      }
      const innerBase64 = Convert.decodeUtf8(bytes.buffer);
      const decryptedJson = Convert.decodeUtf8(this._decodeBase64(innerBase64));
      const list = JSON.parse(decryptedJson);
      const images = (Array.isArray(list) ? list : [])
        .map((item) => this._resolveUrl(this.baseUrl, item && item.url ? item.url : ""))
        .filter(Boolean);
      if (images.length === 0) throw "No images found";
      return { images: images };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          "User-Agent": Miaoqu.pcUA,
        },
      };
    },
  };
}
