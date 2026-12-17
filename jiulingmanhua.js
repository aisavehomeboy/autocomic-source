/** @type {import('./_venera_.js')} */
class JiulingManhua extends ComicSource {
  name = "90漫画网";
  key = "jiulingmanhua";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/jiulingmanhua.js";
  recommendedPlatforms = ["android", "desktop", "cli"];
  webNote = "图床下发 Cross-Origin-Resource-Policy: same-origin，Web 端无法跨域展示图片，推荐使用 Android、桌面端或 CLI。";

  static defaultRelay = "https://proxy.corsfix.com/?";
  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];
  static mobileUA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

  baseUrl = "https://www.90mh.cc";
  mobileUrl = "https://m.90mh.cc";
  _filterGroups = null;

  settings = {
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: JiulingManhua.defaultRelay,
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
      if (relay === undefined || relay === null) return JiulingManhua.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return JiulingManhua.defaultRelay;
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
    const reqHeaders = { "User-Agent": JiulingManhua.mobileUA, ...headers };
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
      for (const relay of JiulingManhua.fallbackRelays) {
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

  _findInfoDD(doc, label) {
    for (const dl of doc.querySelectorAll("dl.pic_zi")) {
      const dt = dl.querySelector("dt");
      if (dt && String(dt.text || "").includes(label)) {
        return dl.querySelector("dd");
      }
    }
    return null;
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
    title: "90漫画网",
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
        const titleEl = doc.querySelector(".view-sub h1.title");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const coverEl = doc.querySelector("#Cover mip-img, #Cover img");
        const cover = coverEl ? this._resolveUrl(this.mobileUrl, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

        const authorDD = this._findInfoDD(doc, "作者");
        const author = authorDD ? String(authorDD.text || "").trim() : "";

        const typeDD = this._findInfoDD(doc, "类别");
        const areaDD = this._findInfoDD(doc, "地区");
        const themeDD = this._findInfoDD(doc, "主题");
        const genres = [
          typeDD ? String(typeDD.text || "").trim() : "",
          areaDD ? String(areaDD.text || "").trim() : "",
          ...(themeDD
            ? themeDD.querySelectorAll("a").map((a) => String(a.text || "").trim().replace(/^#/, ""))
            : []),
        ].filter(Boolean);

        const statusDD = this._findInfoDD(doc, "状态");
        const status = statusDD ? String(statusDD.text || "").trim() : "";

        const aliasDD = this._findInfoDD(doc, "别名");
        const altTitles = aliasDD
          ? [...new Set(String(aliasDD.text || "").split(",").map((s) => s.trim()).filter((s) => s && s !== title))]
          : [];

        const descEl = doc.querySelector("p.txtDesc");
        let description = descEl ? String(descEl.text || "").trim().replace(/^简介：/, "").trim() : "";
        if (altTitles.length > 0) {
          description = `别名：${altTitles.join("、")}\n\n${description}`.trim();
        }

        const updateDD = this._findInfoDD(doc, "更新于");
        const updateTime = updateDD ? String(updateDD.text || "").trim() : "";

        const chapters = new Map();
        for (const ul of doc.querySelectorAll("ul.Drama")) {
          for (const a of ul.querySelectorAll("li > a")) {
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
            标签: [...new Set(genres)],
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
      const chapterUrl = `${this.mobileUrl}${path}`;
      const res = await this._get(chapterUrl);
      const doc = new HtmlDocument(res.body);

      try {
        const totalEl = doc.getElementById("k_total");
        const count = totalEl ? parseInt(String(totalEl.text || "").trim(), 10) : 0;
        const imgEl = doc.querySelector("#chapter-image img");
        const page1Img = imgEl
          ? this._resolveUrl(this.mobileUrl, imgEl.attributes["src"] || imgEl.attributes["data-src"])
          : "";

        if (!page1Img) throw "No images found";
        const images = [page1Img];

        if (count > 1) {
          const lastSlash = path.lastIndexOf("/");
          const baseDir = lastSlash >= 0 ? path.slice(0, lastSlash + 1) : "/";
          const slug = path.slice(lastSlash + 1).replace(/\.html$/i, "");
          for (let n = 2; n <= count; n++) {
            images.push(`${this.mobileUrl}${baseDir}${slug}-${n}.html`);
          }
        }

        return { images: images };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: async (url, comicId, epId) => {
      const headers = {
        "User-Agent": JiulingManhua.mobileUA,
        Referer: `${this.mobileUrl}/`,
      };
      if (String(url).startsWith(this.mobileUrl) && /-\d+\.html$/i.test(String(url))) {
        const res = await this._get(String(url));
        const doc = new HtmlDocument(res.body);
        try {
          const imgEl = doc.querySelector("#chapter-image img");
          const realUrl = imgEl
            ? this._resolveUrl(this.mobileUrl, imgEl.attributes["src"] || imgEl.attributes["data-src"])
            : "";
          if (!realUrl) throw "Page image not found";
          return {
            url: realUrl,
            headers: headers,
          };
        } finally {
          doc.dispose();
        }
      }
      return { headers: headers };
    },

    link: {
      domains: ["www.90mh.cc", "m.90mh.cc"],
      linkToId: (url) => {
        const path = String(url || "").replace(/^https?:\/\/[^\/]+/i, "").split("?")[0];
        const parts = path.split("/").filter(Boolean);
        if (parts[0] === "manhua" && parts[1]) {
          return `/manhua/${parts[1]}/`;
        }
        return null;
      },
    },
  };
}
