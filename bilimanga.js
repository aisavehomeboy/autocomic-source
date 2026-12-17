/** @type {import('./_venera_.js')} */

class BiliManga extends ComicSource {
  name = "嗶哩漫畫";
  key = "bilimanga";
  version = "1.0.1";
  minAppVersion = "1.6.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/bilimanga.js";
  recommendedPlatforms = ["android", "desktop", "cli"];
  webNote = "Web 端无法覆盖桌面浏览器 User-Agent，站点会拦截电脑端阅读，推荐使用 Android、桌面端或 CLI。";

  static BASE_URL = "https://www.bilimanga.net";
  static MOBILE_UA =
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

  init() {
    Network.setCookies(BiliManga.BASE_URL, [
      new Cookie({ name: "night", value: "1", domain: "www.bilimanga.net" }),
    ]);
  }

  settings = {
    popularDisplay: {
      title: "熱門漫畫顯示內容",
      type: "select",
      options: [
        { value: "/top/monthvisit/%d.html", text: "月點擊榜" },
        { value: "/top/weekvisit/%d.html", text: "周點擊榜" },
        { value: "/top/monthvote/%d.html", text: "月推薦榜" },
        { value: "/top/weekvote/%d.html", text: "周推薦榜" },
        { value: "/top/monthflower/%d.html", text: "月鮮花榜" },
        { value: "/top/weekflower/%d.html", text: "周鮮花榜" },
        { value: "/top/monthegg/%d.html", text: "月雞蛋榜" },
        { value: "/top/weekegg/%d.html", text: "周雞蛋榜" },
        { value: "/top/postdate/%d.html", text: "最新入庫" },
        { value: "/top/goodnum/%d.html", text: "收藏榜" },
        { value: "/top/newhot/%d.html", text: "新書榜" },
      ],
      default: "/top/weekvisit/%d.html",
    },
  };

  _docHeaders(referer = `${BiliManga.BASE_URL}/`) {
    return {
      "User-Agent": BiliManga.MOBILE_UA,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9,zh-TW;q=0.8,en;q=0.7",
      "Upgrade-Insecure-Requests": "1",
      Referer: referer,
      Cookie: "night=1",
    };
  }

  _absUrl(raw) {
    if (!raw) return "";
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    if (raw.startsWith("//")) return "https:" + raw;
    if (raw.startsWith("/")) return BiliManga.BASE_URL + raw;
    return `${BiliManga.BASE_URL}/${raw}`;
  }

  _toHalfWidthDigits(str) {
    return String(str || "").replace(/[\uFF10-\uFF19]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 65248)
    );
  }

  _extractMangaId(urlOrHref) {
    const m = /\/detail\/(\d+)\.html/.exec(String(urlOrHref || ""));
    return m ? m[1] : null;
  }

  _parseMangasPage(html, kind) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      const cards = doc.querySelectorAll(".book-layout");
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const href = card.attributes?.href || "";
        const id = this._extractMangaId(href);
        if (!id) continue;
        const img = card.querySelector("img");
        const cover = this._absUrl(img?.attributes?.["data-src"] || img?.attributes?.src || "");
        const title = img?.attributes?.alt || card.querySelector(".book-title")?.text?.trim() || "";
        const author = card.querySelector(".book-author")?.text?.trim() || "";
        comics.push(
          new Comic({
            id,
            title,
            subTitle: author,
            cover,
          })
        );
      }

      let maxPage = 1;
      if (kind === "filter") {
        const totalEl = doc.querySelector("#pagelink > .last");
        const total = totalEl ? parseInt(totalEl.text.trim(), 10) : NaN;
        if (!Number.isNaN(total) && total > 0) maxPage = total;
      } else if (kind === "search") {
        const spanText = doc.querySelector("#pagelink > span")?.text || "";
        const m = /第(\d+)\/(\d+)页/.exec(spanText);
        if (m) {
          maxPage = parseInt(m[2], 10) || 1;
        }
      } else {
        const currEl = doc.querySelector("#pagelink > strong");
        const curr = currEl ? parseInt(currEl.text.trim(), 10) : 1;
        maxPage = comics.length === 50 ? curr + 1 : curr;
      }

      return { comics, maxPage };
    } finally {
      doc.dispose();
    }
  }

  async _getHtml(pathOrUrl, referer = `${BiliManga.BASE_URL}/`) {
    const url = this._absUrl(pathOrUrl);
    const res = await Network.get(url, this._docHeaders(referer));
    if (res.status !== 200) {
      throw new Error(`HTTP ${res.status}`);
    }
    return res.body;
  }

  explore = [
    {
      title: "熱門漫畫",
      type: "multiPageComicList",
      load: async (page) => {
        const p = page || 1;
        const tpl = this.loadSetting("popularDisplay") || "/top/weekvisit/%d.html";
        const path = tpl.replace("%d", String(p));
        const html = await this._getHtml(path);
        return this._parseMangasPage(html, "top");
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        const p = page || 1;
        const html = await this._getHtml(`/top/lastupdate/${p}.html`);
        return this._parseMangasPage(html, "top");
      },
    },
  ];

  category = {
    title: "嗶哩漫畫",
    parts: [
      {
        name: "作品分類",
        type: "fixed",
        categories: [
          { label: "全部", target: { page: "category", attributes: { category: "全部", param: "type:0" } } },
          { label: "奇幻冒險", target: { page: "category", attributes: { category: "奇幻冒險", param: "type:1" } } },
          { label: "戰鬥熱血", target: { page: "category", attributes: { category: "戰鬥熱血", param: "type:2" } } },
          { label: "懸疑驚悚", target: { page: "category", attributes: { category: "懸疑驚悚", param: "type:3" } } },
          { label: "校園青春", target: { page: "category", attributes: { category: "校園青春", param: "type:4" } } },
          { label: "愛情浪漫", target: { page: "category", attributes: { category: "愛情浪漫", param: "type:5" } } },
          { label: "職場都市", target: { page: "category", attributes: { category: "職場都市", param: "type:6" } } },
          { label: "歷史文化", target: { page: "category", attributes: { category: "歷史文化", param: "type:7" } } },
          { label: "科幻未來", target: { page: "category", attributes: { category: "科幻未來", param: "type:8" } } },
          { label: "奇異幻想", target: { page: "category", attributes: { category: "奇異幻想", param: "type:9" } } },
          { label: "治癒溫馨", target: { page: "category", attributes: { category: "治癒溫馨", param: "type:10" } } },
          { label: "末日生存", target: { page: "category", attributes: { category: "末日生存", param: "type:11" } } },
          { label: "其他分類", target: { page: "category", attributes: { category: "其他分類", param: "type:12" } } },
        ],
      },
      {
        name: "作品地區",
        type: "fixed",
        categories: [
          { label: "日本", target: { page: "category", attributes: { category: "日本", param: "region:1" } } },
          { label: "韓國", target: { page: "category", attributes: { category: "韓國", param: "region:2" } } },
          { label: "港台", target: { page: "category", attributes: { category: "港台", param: "region:3" } } },
          { label: "歐美", target: { page: "category", attributes: { category: "歐美", param: "region:4" } } },
          { label: "大陸", target: { page: "category", attributes: { category: "大陸", param: "region:5" } } },
        ],
      },
      {
        name: "作品主題",
        type: "fixed",
        categories: [
          "奇幻", "冒險", "異世界", "龍傲天", "魔法", "仙俠", "戰爭", "熱血", "戰鬥", "競技",
          "懸疑", "驚悚", "獵奇", "神鬼", "偵探", "校園", "日常", "JK", "JC", "青梅竹馬",
          "妹妹", "大小姐", "女兒", "愛情", "耽美", "百合", "NTR", "後宮", "職場", "經營",
          "犯罪", "旅行", "群像", "女性視角", "歷史", "武俠", "東方", "勵志", "宅系", "科幻",
          "機戰", "遊戲", "異能", "腦洞", "病嬌", "人外", "復仇", "鬥智", "惡役", "間諜",
          "治癒", "歡樂", "萌系", "末日", "大逃殺", "音樂", "美食", "性轉", "偽娘", "穿越",
          "童話", "轉生", "黑暗", "溫馨", "超自然", "青春",
        ].map((name, idx) => ({
          label: name,
          target: { page: "category", attributes: { category: name, param: `theme:${idx + 1}` } },
        })),
      },
    ],
    enableRankingPage: true,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = page || 1;
      let sort = (options && options[0]) || "lastupdate";
      let status = (options && options[1]) || "0";
      let region = (options && options[2]) || "0";
      let theme = "0";
      let type = "0";
      let anime = "0";
      let time = "0";
      let novel = "0";
      let year = "0";
      let award = "0";

      if (param && param.includes(":")) {
        const [k, v] = param.split(":");
        if (k === "theme") theme = v;
        else if (k === "type") type = v;
        else if (k === "region") region = v;
        else if (k === "year") year = v;
        else if (k === "award") award = v;
        else if (k === "status") status = v;
        else if (k === "anime") anime = v;
        else if (k === "novel") novel = v;
        else if (k === "time") time = v;
      }

      const path = `/filter/${sort}_${theme}_${status}_${anime}_${region}_${type}_${time}_${novel}_${p}_0_${year}_${award}.html`;
      const html = await this._getHtml(path);
      return this._parseMangasPage(html, "filter");
    },
    optionList: [
      {
        label: "排序",
        options: [
          "lastupdate-最近更新",
          "monthvisit-月點擊",
          "weekvisit-周點擊",
          "monthvote-月推薦",
          "weekvote-周推薦",
          "monthflower-月鮮花",
          "weekflower-周鮮花",
          "words-字數",
          "goodnum-收藏數",
          "postdate-最新入庫",
        ],
      },
      {
        label: "狀態",
        options: ["0-不限", "1-連載", "2-完結"],
      },
      {
        label: "地區",
        options: ["0-不限", "1-日本", "2-韓國", "3-港台", "4-歐美", "5-大陸"],
      },
    ],
    ranking: {
      options: [
        "weekvisit-周點擊榜",
        "monthvisit-月點擊榜",
        "weekvote-周推薦榜",
        "monthvote-月推薦榜",
        "weekflower-周鮮花榜",
        "monthflower-月鮮花榜",
        "goodnum-收藏榜",
        "postdate-最新入庫",
        "newhot-新書榜",
      ],
      load: async (option, page) => {
        const p = page || 1;
        const key = option || "weekvisit";
        const html = await this._getHtml(`/top/${key}/${p}.html`);
        return this._parseMangasPage(html, "top");
      },
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const p = page || 1;
      const kw = String(keyword || "").trim();
      if (!kw) {
        const html = await this._getHtml(`/top/weekvisit/${p}.html`);
        return this._parseMangasPage(html, "top");
      }

      const searchUrl = `${BiliManga.BASE_URL}/search/${encodeURIComponent(kw)}_${p}.html`;
      let html = await this._getHtml(searchUrl);

      // Handle interactive user-assisted search verification if triggered
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!html.includes("checkcode.php")) break;
        const doc = new HtmlDocument(html);
        let form;
        let captchaImgSrc;
        let actionAttr;
        const hiddenFields = [];
        try {
          form = doc.querySelector("form");
          const img = form?.querySelector("img[src*=checkcode.php]");
          if (!form || !img) break;
          captchaImgSrc = this._absUrl(img.attributes?.src || "");
          actionAttr = form.attributes?.action || "";
          const inputs = form.querySelectorAll("input[type=hidden]");
          for (let i = 0; i < inputs.length; i++) {
            const name = inputs[i].attributes?.name;
            const val = inputs[i].attributes?.value ?? "";
            if (name) hiddenFields.push([name, val]);
          }
        } finally {
          doc.dispose();
        }
        if (!captchaImgSrc) break;

        const imgRes = await Network.fetchBytes("GET", captchaImgSrc, {
          "User-Agent": BiliManga.MOBILE_UA,
          Referer: searchUrl,
          Cookie: "night=1",
        });
        if (imgRes.status !== 200) {
          throw new Error(`無法加載搜尋驗證碼圖片 (HTTP ${imgRes.status})`);
        }
        const code = await UI.showInputDialog("請輸入搜尋驗證碼（4位）", null, imgRes.body);
        if (!code || !String(code).trim()) {
          throw new Error("搜尋需要驗證碼，已取消驗證");
        }
        const params = hiddenFields.map(
          ([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`
        );
        params.push(`search_code=${encodeURIComponent(String(code).trim())}`);
        const postUrl = actionAttr ? this._absUrl(actionAttr) : searchUrl;
        const postRes = await Network.post(
          postUrl,
          {
            ...this._docHeaders(searchUrl),
            "Content-Type": "application/x-www-form-urlencoded",
          },
          params.join("&")
        );
        if (postRes.status !== 200) {
          throw new Error(`驗證碼提交失敗 (HTTP ${postRes.status})`);
        }
        html = postRes.body;
      }

      if (html.includes("checkcode.php")) {
        throw new Error("搜尋驗證碼失敗，請重試");
      }

      // Check if search redirected straight to a comic detail page
      const ogUrlMatch = /<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i.exec(html);
      const directId = ogUrlMatch ? this._extractMangaId(ogUrlMatch[1]) : null;
      if (directId || (html.includes('class="book-cover"') && !html.includes('class="book-layout"'))) {
        const parsed = this._parseComicDetails(html, directId || "0");
        return {
          comics: [
            new Comic({
              id: parsed.resolvedId,
              title: parsed.details.title,
              subTitle: parsed.details.subTitle,
              cover: parsed.details.cover,
            }),
          ],
          maxPage: 1,
        };
      }

      return this._parseMangasPage(html, "search");
    },
  };

  _parseComicDetails(html, fallbackId) {
    const doc = new HtmlDocument(html);
    try {
      const warn = doc.querySelector(".aui-ver-form");
      if (warn) {
        throw new Error(warn.text.trim());
      }
      const title = doc.querySelector(".book-title")?.text?.trim() || "";
      const cover = this._absUrl(doc.querySelector(".book-cover")?.attributes?.src || "");
      const artist = doc.querySelector(".authorname")?.text?.trim() || "";
      const author = doc.querySelector(".illname")?.text?.trim() || artist;

      const metaEls = doc.querySelectorAll(".book-meta em");
      const mainMeta = [];
      const extraMeta = [];
      for (let i = 0; i < metaEls.length; i++) {
        const t = metaEls[i].text.trim();
        if (!t) continue;
        if (/收藏|推薦|連載中|已完結/.test(t)) mainMeta.push(t);
        else extraMeta.push(t);
      }

      const lastMain = mainMeta[mainMeta.length - 1] || "";
      const statusText =
        lastMain === "連載中" ? "連載中" : lastMain === "已完結" ? "已完結" : "未知";

      const tagList = [];
      const tagEls = doc.querySelectorAll(".tag-small");
      for (let i = 0; i < tagEls.length; i++) {
        const t = tagEls[i].text.trim();
        if (t && !tagList.includes(t)) tagList.push(t);
      }
      for (const ex of extraMeta) {
        if (!tagList.includes(ex)) tagList.push(ex);
      }

      const tags = new Map();
      if (author) tags.set("作者", [author]);
      if (artist && artist !== author) tags.set("畫師", [artist]);
      tags.set("狀態", [statusText]);
      if (tagList.length > 0) tags.set("標籤", tagList);

      const descParts = [];
      const notice = doc.querySelector(".notice")?.text?.trim();
      if (notice) descParts.push(`> ${notice}`);
      const summary = doc.querySelector("#bookSummary > content")?.text?.trim();
      if (summary) descParts.push(summary);
      const alias = doc.querySelector(".backupname")?.text?.trim();
      if (alias) descParts.push(`別名：${alias}`);

      const recommend = [];
      const friendContainers = doc.querySelectorAll("#book-friend-list-container");
      const lastFriend = friendContainers[friendContainers.length - 1];
      if (lastFriend) {
        const relCards = lastFriend.querySelectorAll(".module-slide-a");
        for (let i = 0; i < relCards.length; i++) {
          const rc = relCards[i];
          const relId = this._extractMangaId(rc.attributes?.href || "");
          if (!relId) continue;
          const relTitle = rc.querySelector(".module-slide-caption")?.text?.trim() || "";
          const relImg = rc.querySelector(".module-slide-img");
          const relCover = this._absUrl(relImg?.attributes?.["data-src"] || "");
          recommend.push(new Comic({ id: relId, title: relTitle, cover: relCover }));
        }
      }

      let resolvedId = fallbackId;
      const catalogLink = doc.querySelector("a[href*='/catalog']")?.attributes?.href || "";
      const catMatch = /\/read\/(\d+)\/catalog/.exec(catalogLink);
      if (catMatch) resolvedId = catMatch[1];

      return {
        resolvedId,
        details: new ComicDetails({
          title,
          subTitle: author,
          cover,
          description: descParts.join("\n\n"),
          tags,
          chapters: new Map(),
          recommend: recommend.length > 0 ? recommend : null,
          url: `${BiliManga.BASE_URL}/detail/${resolvedId}.html`,
        }),
      };
    } finally {
      doc.dispose();
    }
  }

  _parseCatalogChapters(catalogHtml, comicTitle) {
    const doc = new HtmlDocument(catalogHtml);
    try {
      const parseAnchors = (anchors) => {
        const items = [];
        for (let i = 0; i < anchors.length; i++) {
          const a = anchors[i];
          const name = this._toHalfWidthDigits(a.text.trim());
          const href = a.attributes?.href || "";
          items.push({ name, href });
        }
        const map = new Map();
        for (let i = 0; i < items.length; i++) {
          let href = items[i].href;
          if (!href || href === "javascript:cid(1)") {
            if (i === 0 && items[1]?.href) {
              href = `${items[1].href}#prev`;
            } else if (i > 0 && items[i - 1]?.href) {
              href = `${items[i - 1].href}#next`;
            } else {
              continue;
            }
          }
          map.set(href, items[i].name);
        }
        return map;
      };

      const volumes = doc.querySelectorAll(".catalog-volume");
      if (volumes.length === 0) {
        return parseAnchors(doc.querySelectorAll(".chapter-li-a"));
      }

      const grouped = new Map();
      for (let v = 0; v < volumes.length; v++) {
        const vol = volumes[v];
        const barText = vol.querySelector(".chapter-bar")?.text?.trim() || "";
        let volName = barText;
        if (comicTitle && barText.startsWith(comicTitle)) {
          volName = barText.slice(comicTitle.length).trim();
        }
        if (/^\d/.test(volName)) {
          volName = `Vol.${volName}`;
        } else {
          volName = this._toHalfWidthDigits(volName);
        }
        if (!volName) volName = `第${v + 1}卷`;
        const chMap = parseAnchors(vol.querySelectorAll(".chapter-li-a"));
        if (chMap.size > 0) {
          grouped.set(volName, chMap);
        }
      }
      return grouped;
    } finally {
      doc.dispose();
    }
  }

  comic = {
    loadInfo: async (id) => {
      const detailUrl = `${BiliManga.BASE_URL}/detail/${id}.html`;
      const catalogUrl = `${BiliManga.BASE_URL}/read/${id}/catalog`;
      const [detailHtml, catalogHtml] = await Promise.all([
        this._getHtml(detailUrl),
        this._getHtml(catalogUrl, detailUrl),
      ]);
      const parsed = this._parseComicDetails(detailHtml, id);
      parsed.details.chapters = this._parseCatalogChapters(catalogHtml, parsed.details.title);
      return parsed.details;
    },

    loadEp: async (comicId, epId) => {
      let targetUrl = epId;
      if (epId.endsWith("#prev") || epId.endsWith("#next")) {
        const isPrev = epId.endsWith("#prev");
        const neighborUrl = epId.slice(0, -5);
        const neighborHtml = await this._getHtml(neighborUrl, `${BiliManga.BASE_URL}/read/${comicId}/catalog`);
        const re = isPrev ? /url_previous:'([^']*)'/ : /url_next:'([^']*)'/;
        const match = re.exec(neighborHtml);
        if (!match || !match[1]) {
          throw new Error("章節鏈接錯誤");
        }
        targetUrl = match[1].replace(".", "_2.");
      }

      const chapterUrl = this._absUrl(targetUrl);
      const html = await this._getHtml(chapterUrl, `${BiliManga.BASE_URL}/read/${comicId}/catalog`);

      const doc = new HtmlDocument(html);
      let rawSrcs = [];
      let scriptUrls = [];
      try {
        const acontent = doc.querySelector("#acontentz");
        const imgs = doc.querySelectorAll("#acontentz img.imagecontent");
        if (imgs.length === 0) {
          const note = acontent?.text || "";
          if (note.includes("電腦端")) {
            throw new Error("不支持電腦端查看，請檢查移動端 UA 設置");
          }
          throw new Error(note ? "漫畫可能已下架或需要權限" : "章節鏈接錯誤");
        }
        for (let i = 0; i < imgs.length; i++) {
          const src = imgs[i].attributes?.["data-src"] || imgs[i].attributes?.src || "";
          if (src) rawSrcs.push(this._absUrl(src));
        }

        const scripts = doc.querySelectorAll("script[src]");
        for (let i = 0; i < scripts.length; i++) {
          const s = scripts[i].attributes?.src || "";
          if (
            s &&
            s.includes("bilimanga.net") &&
            s.endsWith(".js") &&
            !s.includes("jquery") &&
            !s.includes("lazysizes") &&
            !s.includes("readtools") &&
            !s.includes("common.js") &&
            !s.includes("zation.js") &&
            !s.includes("json2.js")
          ) {
            scriptUrls.push(this._absUrl(s));
          }
        }
      } finally {
        doc.dispose();
      }

      const chapIdMatch = /chapterid:\s*['"](\d+)['"]/.exec(html);
      const chapterId = chapIdMatch ? chapIdMatch[1] : "";

      // Execute JIEQI_READER_RULES in QuickJS using a minimal DOM shim
      for (const sUrl of scriptUrls) {
        const sRes = await Network.get(sUrl, {
          "User-Agent": BiliManga.MOBILE_UA,
          Referer: chapterUrl,
          Cookie: "night=1",
        });
        if (sRes.status !== 200) continue;
        const ruleMatch = /\/\* JIEQI_READER_RULES_BEGIN \*\/([\s\S]*?)\/\* JIEQI_READER_RULES_END \*\//.exec(
          sRes.body
        );
        if (!ruleMatch) continue;

        const restored = this._executeReaderRules(chapterId, rawSrcs, ruleMatch[1]);
        if (Array.isArray(restored) && restored.length === rawSrcs.length) {
          return { images: restored };
        }
        throw new Error("頁面順序讀取失敗，請重試");
      }

      return { images: rawSrcs };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        url,
        headers: {
          "User-Agent": BiliManga.MOBILE_UA,
          Referer: `${BiliManga.BASE_URL}/`,
          Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        },
      };
    },

    link: {
      domains: ["www.bilimanga.net", "bilimanga.net"],
      linkToId: (url) => {
        const m = /\/detail\/(\d+)\.html/.exec(url);
        return m ? m[1] : null;
      },
    },
  };

  _executeReaderRules(chapterId, srcs, ruleJs) {
    function ShimNode(tag, src, id) {
      this.tag = tag;
      this.attrs = {};
      if (src) this.attrs["data-src"] = src;
      if (id) this.attrs["id"] = id;
      this.children = [];
      this.parentNode = null;
    }
    ShimNode.prototype.setAttribute = function (k, v) {
      this.attrs[k] = String(v);
    };
    ShimNode.prototype.removeAttribute = function (k) {
      delete this.attrs[k];
    };
    ShimNode.prototype.cloneNode = function () {
      const c = new ShimNode(this.tag);
      c.attrs = Object.assign({}, this.attrs);
      return c;
    };
    Object.defineProperty(ShimNode.prototype, "nextSibling", {
      get: function () {
        if (!this.parentNode) return null;
        const idx = this.parentNode.children.indexOf(this);
        return idx >= 0 && idx + 1 < this.parentNode.children.length
          ? this.parentNode.children[idx + 1]
          : null;
      },
    });
    ShimNode.prototype.appendChild = function (ch) {
      ch.parentNode = this;
      this.children.push(ch);
      return ch;
    };
    ShimNode.prototype.insertBefore = function (newNode, refNode) {
      if (!refNode) return this.appendChild(newNode);
      const idx = this.children.indexOf(refNode);
      newNode.parentNode = this;
      if (idx === -1) this.children.push(newNode);
      else this.children.splice(idx, 0, newNode);
      return newNode;
    };
    ShimNode.prototype.replaceChild = function (newNode, oldNode) {
      const idx = this.children.indexOf(oldNode);
      if (idx !== -1) {
        newNode.parentNode = this;
        oldNode.parentNode = null;
        this.children[idx] = newNode;
      }
      return oldNode;
    };
    ShimNode.prototype.querySelectorAll = function (sel) {
      if (String(sel).includes("img.imagecontent")) {
        return this.children.filter((c) => c.tag === "img");
      }
      return [];
    };

    const container = new ShimNode("div");
    for (let i = 0; i < srcs.length; i++) {
      container.appendChild(new ShimNode("img", srcs[i], `p${i}`));
    }
    const head = new ShimNode("head");
    const fakeDocument = {
      head,
      querySelector: (sel) => (sel === "#acontentz" ? container : null),
      createComment: () => new ShimNode("comment"),
      createTextNode: () => new ShimNode("text"),
      createElement: (tag) => {
        const n = new ShimNode(tag);
        n.sheet = {
          cssRules: [],
          insertRule: function (r) {
            this.cssRules.push(r);
          },
        };
        return n;
      },
    };
    const fakeReadParams = { chapterid: String(chapterId) };
    const runner = new Function("document", "ReadParams", ruleJs);
    runner(fakeDocument, fakeReadParams);

    return container.children
      .filter((c) => c.tag === "img" && c.attrs.id && c.attrs.id.startsWith("p"))
      .map((c) => c.attrs["data-src"]);
  }
}
