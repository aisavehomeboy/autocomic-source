/** @type {import('./_venera_.js')} */
class JiuerManhua extends ComicSource {
  name = "92漫画";
  key = "jiuermanhua";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/jiuermanhua.js";
  recommendedPlatforms = ["android", "desktop", "cli"];
  webNote = "图床在浏览器跨站加载易超时或中止，推荐使用 Android、桌面端或 CLI 阅读。";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static mobileUA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

  baseUrl = "http://www.92mh.com";
  mobileUrl = "http://h5.92mh.com";
  _imageHost = null;
  _filterGroups = null;

  settings = {
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: JiuerManhua.defaultRelay,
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
      if (relay === undefined || relay === null) return JiuerManhua.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return JiuerManhua.defaultRelay;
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
    const reqHeaders = { "User-Agent": JiuerManhua.mobileUA, ...headers };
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
      for (const relay of JiuerManhua.fallbackRelays) {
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
    if (s.startsWith("//")) return "http:" + s;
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

  _parseListing(html, page) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      for (const el of doc.querySelectorAll("#contList > li, li.list-comic")) {
        const titleEl = el.querySelector("p > a, h3 > a");
        if (!titleEl) continue;
        const id = this._stripOrigin(titleEl.attributes["href"]);
        const title = String(titleEl.text || "").trim();
        const img = el.querySelector("img");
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

      const nextLi = doc.querySelector("ul.pagination > li.next");
      const hasNext = Boolean(nextLi && !nextLi.classNames.includes("disabled"));
      const current = Math.max(1, Number(page || 1));

      return {
        comics: comics,
        maxPage: hasNext ? current + 1 : current,
      };
    } finally {
      doc.dispose();
    }
  }

  async _ensureFilterGroups() {
    if (this._filterGroups) return this._filterGroups;
    const res = await this._get(`${this.baseUrl}/list/`);
    const doc = new HtmlDocument(res.body);
    try {
      const groups = [];
      const nav = doc.querySelector(".filter-nav");
      if (nav) {
        for (const child of nav.children) {
          const labelEl = child.querySelector("label");
          if (!labelEl) continue;
          const groupName = String(labelEl.text || "").trim();
          const entries = [];
          for (const a of child.querySelectorAll("a")) {
            const label = String(a.text || "").trim();
            const href = String(a.attributes["href"] || "");
            const uriPart = href.replace(/^\/list\//, "").replace(/\/$/, "");
            if (label) {
              entries.push({ label: label, uriPart: uriPart });
            }
          }
          if (entries.length > 0) {
            groups.push({ name: groupName, entries: entries });
          }
        }
      }
      this._filterGroups = groups;
      return groups;
    } finally {
      doc.dispose();
    }
  }

  async _getImageHost() {
    if (this._imageHost !== null) return this._imageHost;
    const res = await this._get(`${this.baseUrl}/js/config.js`);
    const m = /resHost:.+?"?domain"?:\["(.+?)"/.exec(String(res.body || ""));
    this._imageHost = m ? m[1] : "";
    return this._imageHost;
  }

  _substringBetween(text, left, right, state) {
    const leftIdx = text.indexOf(left, state.pos);
    if (leftIdx === -1) return "";
    const start = leftIdx + left.length;
    const rightIdx = text.indexOf(right, start);
    if (rightIdx === -1) return "";
    state.pos = rightIdx + right.length;
    return text.slice(start, rightIdx);
  }

  explore = [
    {
      title: "热门人气",
      type: "multiPageComicList",
      load: async (page) => {
        const current = Math.max(1, Number(page || 1));
        const res = await this._get(`${this.baseUrl}/list/click/?page=${current}`);
        return this._parseListing(res.body, current);
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        const current = Math.max(1, Number(page || 1));
        const res = await this._get(`${this.baseUrl}/list/update/?page=${current}`);
        return this._parseListing(res.body, current);
      },
    },
  ];

  category = {
    title: "92漫画",
    parts: [
      {
        name: "分类",
        type: "dynamic",
        loader: async () => {
          const groups = await this._ensureFilterGroups();
          const primary = groups[0];
          if (!primary) {
            return [
              {
                label: "全部",
                target: {
                  page: "category",
                  attributes: { category: "全部", param: "" },
                },
              },
            ];
          }
          return primary.entries.map((entry) => ({
            label: entry.label,
            target: {
              page: "category",
              attributes: { category: entry.label, param: entry.uriPart },
            },
          }));
        },
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const current = Math.max(1, Number(page || 1));
      const opts = Array.isArray(options) ? [...options] : [];
      const sort = opts.length > 0 && opts[opts.length - 1] ? opts.pop() : "click/";
      const segs = [];
      if (param) segs.push(param);
      for (const o of opts) {
        if (o) segs.push(o);
      }
      const listPath = segs.length > 0 ? `/list/${segs.join("-")}-/${sort}` : `/list/${sort}`;
      const res = await this._get(`${this.baseUrl}${listPath}?page=${current}`);
      return this._parseListing(res.body, current);
    },
    optionLoader: async (category, param) => {
      const groups = await this._ensureFilterGroups();
      const optionGroups = [];
      for (let i = 1; i < groups.length; i++) {
        optionGroups.push({
          label: groups[i].name,
          options: groups[i].entries.map((e) => `${e.uriPart}-${e.label}`),
        });
      }
      optionGroups.push({
        label: "排序方式",
        options: [
          "click/-按点击排序",
          "-click/-按点击排序(逆序)",
          "update/-按更新排序",
          "-update/-按更新排序(逆序)",
          "post/-按发布排序",
          "-post/-按发布排序(逆序)",
        ],
      });
      return optionGroups;
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      const current = Math.max(1, Number(page || 1));
      const url = q
        ? `${this.baseUrl}/search/?keywords=${encodeURIComponent(q)}&page=${current}`
        : `${this.baseUrl}/list/click/?page=${current}`;
      const res = await this._get(url);
      return this._parseListing(res.body, current);
    },
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const path = String(id).startsWith("/") ? String(id) : "/" + String(id);
      const res = await this._get(`${this.mobileUrl}${path}`);
      const doc = new HtmlDocument(res.body);

      try {
        const titleEl = doc.getElementById("comicName");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const coverEl = doc.querySelector("#Cover img");
        const cover = coverEl ? this._resolveUrl(this.mobileUrl, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

        let author = "";
        const links = [];
        for (const item of doc.querySelectorAll(".Introduct_Sub .txtItme")) {
          if (item.querySelector(".icon01")) {
            author = String(item.text || "").trim();
          }
          if (item.querySelector(".icon02")) {
            for (const a of item.querySelectorAll("a")) {
              const t = String(a.text || "").trim().replace(/^#/, "");
              if (t) links.push(t);
            }
          }
        }

        let status = "";
        if (links.includes("连载中")) status = "连载中";
        else if (links.includes("已完结")) status = "已完结";
        const genres = [...new Set(links.filter((t) => t !== "连载中" && t !== "已完结"))];

        const descEl = doc.querySelector("#full-des") || doc.querySelector("#simple-des");
        const description = descEl ? String(descEl.text || "").trim().replace(/^介绍:/, "").trim() : "";

        const dateEl = doc.querySelector(".date");
        let updateTime = "";
        if (dateEl) {
          const textNodes = dateEl.nodes.filter((n) => n.type === "text");
          if (textNodes.length > 0) {
            updateTime = String(textNodes[textNodes.length - 1].text || "").trim();
          } else {
            updateTime = String(dateEl.text || "").trim();
          }
        }

        const chapters = new Map();
        for (const section of doc.querySelectorAll(".chapter-body")) {
          for (const a of section.querySelectorAll("li > a")) {
            const chId = this._stripOrigin(a.attributes["href"]);
            const firstChild = a.children[0];
            const chName = firstChild ? String(firstChild.text || "").trim() : String(a.text || "").trim();
            if (chId) {
              chapters.set(chId, chName || chId);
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
          updateTime: updateTime || undefined,
          url: `${this.mobileUrl}${path}`,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const path = String(epId).startsWith("/") ? String(epId) : "/" + String(epId);
      const [imageHost, res] = await Promise.all([
        this._getImageHost(),
        this._get(`${this.baseUrl}${path}`),
      ]);

      const doc = new HtmlDocument(res.body);
      let scriptText = "";
      try {
        const scriptEl = doc.querySelector("body > script");
        scriptText = scriptEl ? String(scriptEl.innerHTML || scriptEl.text || "") : "";
        if (!scriptText.includes("chapterImages")) {
          for (const s of doc.querySelectorAll("script")) {
            const txt = String(s.innerHTML || s.text || "");
            if (txt.includes("chapterImages")) {
              scriptText = txt;
              break;
            }
          }
        }
      } finally {
        doc.dispose();
      }

      if (!scriptText) throw "Chapter script not found";
      const state = { pos: 0 };
      const rawImages = this._substringBetween(scriptText, "chapterImages = ", ";", state);
      if (rawImages.length <= 2) throw "No images found";
      const chapterPath = this._substringBetween(scriptText, 'chapterPath = "', '";', state);

      let list = [];
      if (rawImages.length > 4) {
        try {
          list = JSON.parse(rawImages);
        } catch (e) {
          list = rawImages.slice(2, rawImages.length - 2).replace(/\\\//g, "/").split('","');
        }
      }

      const images = list
        .map((img) => {
          const s = String(img || "").trim();
          if (!s) return "";
          if (/^https?:\/\//i.test(s)) return s;
          if (s.startsWith("/")) return `${imageHost}${s}`;
          return `${imageHost}/${chapterPath}${s}`;
        })
        .filter(Boolean);

      if (images.length === 0) throw "No images found";
      return { images: images };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          "User-Agent": JiuerManhua.mobileUA,
          Referer: `${this.baseUrl}/`,
        },
      };
    },
  };
}
