/** @type {import('./_venera_.js')} */
class MH18 extends ComicSource {
  name = "18漫画"

  key = "mh18"

  version = "1.0.1"

  minAppVersion = "1.4.0"

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/mh18.js"

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "18mh.org"
    }
  }

  get baseUrl() {
    const domain = String(this.loadSetting("domains") || "18mh.org").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    return `https://${domain || "18mh.org"}`;
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:144.0) Gecko/20100101 Firefox/144.0",
      "Referer": this.baseUrl + "/"
    };
  }

  resolveCover(src) {
    if (!src) return "";
    let val = String(src).trim();
    const urlMatch = /[?&]url=([^&]+)/.exec(val);
    if (urlMatch) {
      try {
        val = decodeURIComponent(urlMatch[1]);
      } catch (_) {}
    }
    if (val.startsWith("//")) return "https:" + val;
    if (val.startsWith("/")) return this.baseUrl + val;
    return val;
  }

  parseComics(doc) {
    const result = [];
    if (!doc) return result;
    for (const item of doc.querySelectorAll(".pb-2")) {
      const link = item.querySelector("a");
      const titleEl = item.querySelector("h3");
      const img = item.querySelector("img");
      const href = link && link.attributes ? link.attributes["href"] : "";
      const imgSrc = img && img.attributes ? (img.attributes["src"] || img.attributes["data-src"]) : "";
      if (href && titleEl) {
        result.push(new Comic({
          id: href,
          title: String(titleEl.text || "").trim(),
          cover: this.resolveCover(imgSrc)
        }));
      }
    }
    return result;
  }

  parseMaxPage(document, currentPage) {
    let maxPage = 0;
    try {
      for (const btn of document.querySelectorAll("button.text-small")) {
        const n = parseInt(String(btn.text || "").replace(/\s+/g, ""), 10);
        if (!isNaN(n) && n > maxPage) maxPage = n;
      }
    } catch (_) {}
    if (maxPage > 0) return maxPage;

    const hasNext = document.querySelector('a[aria-label="下一頁"] button') !== null
      || document.querySelector('a[aria-label="NEXT"] button') !== null;
    return hasNext ? currentPage + 1 : currentPage;
  }

  extractOwnText(el) {
    if (!el) return "";
    try {
      const nodes = el.nodes;
      if (Array.isArray(nodes) && nodes.length > 0) {
        const text = nodes
          .filter((n) => n.type === "text")
          .map((n) => String(n.text || ""))
          .join("")
          .trim();
        if (text) return text;
      }
    } catch (_) {}
    return String(el.text || "").trim().split("   ")[0].trim();
  }

  explore = [
    {
      title: this.name,
      type: "multiPartPage",
      load: async () => {
        const res = await Network.get(this.baseUrl, this.headers);
        if (res.status !== 200) {
          throw `Invalid status code: ${res.status}`;
        }
        const document = new HtmlDocument(res.body);
        try {
          const result = [{ title: "近期更新", comics: [], viewMore: { page: "category", attributes: { category: "近期更新", param: "/newss" } } }];
          const slider = document.querySelector(".pb-unit-md");
          if (slider) {
            for (const item of slider.querySelectorAll(".slicarda")) {
              const href = item.attributes ? item.attributes["href"] : "";
              const titleEl = item.querySelector("h3");
              const imgEl = item.querySelector("img");
              const imgSrc = imgEl && imgEl.attributes ? (imgEl.attributes["src"] || imgEl.attributes["data-src"]) : "";
              if (href && titleEl) {
                result[0].comics.push(new Comic({
                  id: href,
                  title: String(titleEl.text || "").trim(),
                  cover: this.resolveCover(imgSrc)
                }));
              }
            }
          }
          const cardlists = document.querySelectorAll(".cardlist");
          const hometitles = document.querySelectorAll(".hometitle");
          const count = Math.min(hometitles.length, cardlists.length);
          for (let i = 0; i < count; i++) {
            const h2 = hometitles[i].querySelector("h2");
            const sectionTitle = h2 ? String(h2.text || "").trim() : "";
            const param = hometitles[i].attributes ? hometitles[i].attributes["href"] : "";
            if (!sectionTitle) continue;
            result.push({
              title: sectionTitle,
              comics: this.parseComics(cardlists[i]),
              viewMore: param ? {
                page: "category",
                attributes: {
                  category: sectionTitle,
                  param: param
                },
              } : null
            });
          }
          return result.filter((part) => part.comics.length > 0);
        } finally {
          document.dispose();
        }
      }
    }
  ]

  category = {
    title: this.name,
    parts: [
      {
        name: "类型",
        type: "fixed",
        categories: [
          "全部",
          "人气推荐",
          "近期更新",
          "韓漫",
          "真人寫真",
          "日漫",
          "AI寫真",
          "熱門漫畫"
        ],
        itemType: "category",
        categoryParams: [
          "/manga",
          "/hots",
          "/newss",
          "/manga-genre/hanman",
          "/manga-genre/zhenrenxiezhen",
          "/manga-genre/riman",
          "/manga-genre/aixiezhen",
          "/manga-genre/hots"
        ],
      },
      {
        name: "标签",
        type: "fixed",
        categories: [
          "多人", "慾望", "正妹", "同居", "女學生", "劇情", "偷情", "校园", "逆襲", "办公室",
          "誘惑", "反转", "熟女", "人妻", "初戀", "少妇", "刺激", "女大学生", "治疗", "超能力",
          "浪漫校园", "戏剧", "学姐", "大学生", "泳衣", "暧昧", "写真", "女神", "大尺度", "纯情警察"
        ],
        itemType: "category",
        categoryParams: [
          "/manga-tag/duoren", "/manga-tag/yuwang", "/manga-tag/zhengmei", "/manga-tag/tongju",
          "/manga-tag/nxuesheng", "/manga-tag/juqing", "/manga-tag/touqing", "/manga-tag/xiaoyuan",
          "/manga-tag/nixi", "/manga-tag/bangongshi", "/manga-tag/youhuo", "/manga-tag/fanzhuan",
          "/manga-tag/shun", "/manga-tag/renqi", "/manga-tag/chulian", "/manga-tag/shaofu",
          "/manga-tag/ciji", "/manga-tag/ndaxuesheng", "/manga-tag/zhiliao", "/manga-tag/chaonengli",
          "/manga-tag/langmanxiaoyuan", "/manga-tag/xiju", "/manga-tag/xuejie", "/manga-tag/daxuesheng",
          "/manga-tag/yongyi", "/manga-tag/aimei", "/manga-tag/xiezhen", "/manga-tag/nshen",
          "/manga-tag/dachidu", "/manga-tag/chunqingjingcha"
        ],
      }
    ],
    enableRankingPage: false,
  }

  categoryComics = {
    load: async (category, params, options, page) => {
      const currentPage = Number(page || 1);
      const path = params || "/manga";
      const res = await Network.get(`${this.baseUrl}${path}/page/${currentPage}`, this.headers);
      if (res.status !== 200) {
        throw `Invalid status code: ${res.status}`;
      }
      const document = new HtmlDocument(res.body);
      try {
        return {
          comics: this.parseComics(document),
          maxPage: this.parseMaxPage(document, currentPage)
        };
      } finally {
        document.dispose();
      }
    }
  }

  search = {
    load: async (keyword, options, page) => {
      const currentPage = Number(page || 1);
      const res = await Network.get(`${this.baseUrl}/s/${encodeURIComponent(keyword)}?page=${currentPage}`, this.headers);
      if (res.status !== 200) {
        throw `Invalid status code: ${res.status}`;
      }
      const document = new HtmlDocument(res.body);
      try {
        return {
          comics: this.parseComics(document),
          maxPage: this.parseMaxPage(document, currentPage)
        };
      } finally {
        document.dispose();
      }
    },
    enableTagsSuggestions: false,
  }

  comic = {
    onThumbnailLoad: () => {
      return {
        headers: this.headers
      };
    },
    onImageLoad: () => {
      return {
        headers: this.headers
      };
    },
    loadInfo: async (id) => {
      let targetUrl = String(id || "");
      if (!targetUrl.startsWith("http")) {
        targetUrl = this.baseUrl + (targetUrl.startsWith("/") ? targetUrl : `/manga/${targetUrl}`);
      }
      const res = await Network.get(targetUrl, this.headers);
      if (res.status !== 200) {
        throw `Invalid status code: ${res.status}`;
      }
      const document = new HtmlDocument(res.body);

      let title = "";
      let cover = "";
      let description = "";
      const tags = { "作者": [], "类型": [], "标签": [], "状态": [] };
      let mangaId = null;
      const recommend = [];

      try {
        const titleEl = document.querySelector("h1.text-xl") || document.querySelector(".text-xl");
        title = this.extractOwnText(titleEl);
        if (titleEl) {
          const statusEl = titleEl.children[0];
          const statusText = statusEl ? String(statusEl.text || "").trim() : "";
          if (statusText) tags["状态"].push(statusText);
        }

        const coverEl = document.querySelector(".object-cover");
        const coverSrc = (coverEl && coverEl.attributes && (coverEl.attributes["src"] || coverEl.attributes["data-src"])) || "";
        cover = this.resolveCover(coverSrc);

        const descEl = document.querySelector("p.text-medium");
        description = descEl ? String(descEl.text || "").trim() : "";

        const infos = document.querySelectorAll("div.py-1");
        if (infos[0]) {
          for (const author of infos[0].querySelectorAll("a > span")) {
            let authorName = String(author.text || "").trim();
            if (authorName.endsWith(",")) authorName = authorName.slice(0, -1).trim();
            if (authorName) tags["作者"].push(authorName);
          }
        }
        if (infos[1]) {
          for (const category of infos[1].querySelectorAll("a > span")) {
            let categoryName = String(category.text || "").trim();
            if (categoryName.endsWith(",")) categoryName = categoryName.slice(0, -1).trim();
            if (categoryName) tags["类型"].push(categoryName);
          }
        }
        if (infos[2]) {
          for (const tag of infos[2].querySelectorAll("a")) {
            const tagText = String(tag.text || "").replace(/\s+/g, "").replace("#", "");
            if (tagText) tags["标签"].push(tagText);
          }
        }

        const mangaEl = document.querySelector("#mangachapters");
        mangaId = mangaEl && mangaEl.attributes ? mangaEl.attributes["data-mid"] : null;
        if (!mangaId) {
          throw "无法获取漫画ID";
        }

        for (const item of document.querySelectorAll("div.cardlist > div.pb-2")) {
          const recLink = item.querySelector("a");
          const recTitle = item.querySelector("h3");
          const recImg = item.querySelector("img");
          const recHref = recLink && recLink.attributes ? recLink.attributes["href"] : "";
          const recSrc = recImg && recImg.attributes ? (recImg.attributes["src"] || recImg.attributes["data-src"]) : "";
          if (recHref && recTitle) {
            recommend.push(new Comic({
              id: recHref,
              title: String(recTitle.text || "").trim(),
              cover: this.resolveCover(recSrc)
            }));
          }
        }
      } finally {
        document.dispose();
      }

      const chapterRes = await Network.get(`${this.baseUrl}/manga/get?mid=${mangaId}&mode=all&t=${Date.now()}`, this.headers);
      if (chapterRes.status !== 200) {
        throw `Invalid status code: ${chapterRes.status}`;
      }
      const chapterDoc = new HtmlDocument(chapterRes.body);
      const chapters = new Map();
      try {
        for (const ch of chapterDoc.querySelectorAll(".chapteritem")) {
          const info = ch.querySelector("a");
          if (!info || !info.attributes) continue;
          const ms = info.attributes["data-ms"] || mangaId;
          const cs = info.attributes["data-cs"];
          if (!cs) continue;
          const titleEl = ch.querySelector(".chaptertitle");
          const chTitle = (titleEl && titleEl.text ? String(titleEl.text) : String(info.attributes["data-ct"] || info.text || "")).trim();
          chapters.set(`${ms}@${cs}`, chTitle);
        }
      } finally {
        chapterDoc.dispose();
      }

      return new ComicDetails({
        title: title,
        cover: cover,
        description: description,
        tags: tags,
        chapters: chapters,
        recommend: recommend,
        url: targetUrl,
      });
    },

    loadEp: async (comicId, epId) => {
      if (!epId || (!epId.includes("@") && !epId.includes("/"))) {
        throw "无效的章节ID";
      }
      const ids = epId.includes("@") ? epId.split("@") : epId.split("/");
      const res = await Network.get(`${this.baseUrl}/chapter/getcontent?m=${ids[0]}&c=${ids[1]}`, this.headers);
      if (res.status !== 200) {
        throw `Invalid status code: ${res.status}`;
      }
      const document = new HtmlDocument(res.body);
      try {
        const container = document.querySelector("#chapcontent");
        const imgNodes = container ? container.querySelectorAll("img") : document.querySelectorAll("#chapcontent img");
        const images = [];
        for (const img of imgNodes) {
          const attrs = img.attributes || {};
          const src = attrs["data-src"] || attrs["src"];
          if (!src) continue;
          images.push(this.resolveCover(src));
        }
        return { images };
      } finally {
        document.dispose();
      }
    },

    link: {
      domains: ["18mh.org"],
      linkToId: (url) => {
        const match = /\/manga\/([^\/?#]+)/.exec(String(url || ""));
        return match ? `/manga/${match[1]}` : null;
      }
    },

    enableTagsTranslate: false,
  }
}
