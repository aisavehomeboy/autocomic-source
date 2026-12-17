class TencentComics extends ComicSource {
  name = "腾讯动漫";
  key = "tencentcomics";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/tencentcomics.js";
  recommendedPlatforms = ["android", "desktop", "cli"];
  webNote = "图床 manhua.acimg.cn 校验防盗链（Web 端触发 403），推荐使用 Android、桌面端或 CLI 阅读。";

  static MOBILE_URL = "https://m.ac.qq.com";
  static DESKTOP_URL = "https://ac.qq.com";
  static DESKTOP_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  static MOBILE_UA =
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

  async fetchDesktop(url) {
    const res = await Network.get(url, {
      "User-Agent": TencentComics.DESKTOP_UA,
      Referer: `${TencentComics.DESKTOP_URL}/`,
    });
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    return String(res.body || "");
  }

  async fetchMobile(url) {
    const res = await Network.get(url, {
      "User-Agent": TencentComics.MOBILE_UA,
      Referer: `${TencentComics.MOBILE_URL}/`,
    });
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    return String(res.body || "");
  }

  extractComicId(raw) {
    const str = String(raw || "").trim();
    const match = /(?:comicInfo|comic\/index)\/id\/(\d+)/i.exec(str);
    return match ? match[1] : str;
  }

  parseDesktopComicList(html, page) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      for (const el of doc.querySelectorAll("ul.ret-search-list.clearfix > li")) {
        const link = el.querySelector("div > a");
        if (!link) continue;
        const href = String(link.attributes["href"] || "");
        const id = this.extractComicId(href);
        if (!id) continue;
        const title = String(link.attributes["title"] || link.text || "").trim();
        const img = el.querySelector("div > a > img");
        const cover = img ? String(img.attributes["data-original"] || img.attributes["src"] || "").trim() : "";
        const authorEl = el.querySelector("div > p.ret-works-author");
        const descEl = el.querySelector("div > p.ret-works-decs");
        comics.push(
          new Comic({
            id,
            title,
            subTitle: authorEl ? String(authorEl.text || "").trim() : "",
            cover,
            description: descEl ? String(descEl.text || "").trim() : "",
          })
        );
      }
      return {
        comics,
        maxPage: comics.length === 12 ? page + 1 : page,
      };
    } finally {
      doc.dispose();
    }
  }

  decodeTencentData(rawStr, nonceStr) {
    const chars = String(rawStr).split("");
    const matches = String(nonceStr).match(/\d+[a-zA-Z]+/g) || [];
    let len = matches.length;
    while (len--) {
      const offset = parseInt(matches[len], 10) & 255;
      const noise = matches[len].replace(/\d+/g, "");
      chars.splice(offset, noise.length);
    }
    return chars.join("");
  }

  evalNonceExpr(nonceExpr) {
    const docProxy = new Proxy(function () {}, {
      get: function () {
        return docProxy;
      },
      apply: function () {
        return docProxy;
      },
    });
    const winStub = { document: docProxy };
    winStub.window = winStub;
    const runner = new Function("window", "document", `var _res = ${nonceExpr}\nreturn _res;`);
    return String(runner.call(winStub, winStub, docProxy) || "");
  }

  explore = [
    {
      title: "热门人气",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Number(page || 1);
        const html = await this.fetchDesktop(`${TencentComics.DESKTOP_URL}/Comic/all/search/hot/page/${p}`);
        return this.parseDesktopComicList(html, p);
      },
    },
    {
      title: "更新时间",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Number(page || 1);
        const html = await this.fetchDesktop(`${TencentComics.DESKTOP_URL}/Comic/all/search/time/page/${p}`);
        return this.parseDesktopComicList(html, p);
      },
    },
  ];

  category = {
    title: "腾讯动漫",
    parts: [
      {
        name: "标签",
        type: "fixed",
        categories: [
          "全部",
          "恋爱",
          "玄幻",
          "异能",
          "恐怖",
          "剧情",
          "科幻",
          "悬疑",
          "奇幻",
          "冒险",
          "犯罪",
          "动作",
          "日常",
          "竞技",
          "武侠",
          "历史",
          "战争",
        ],
        itemType: "category",
        categoryParams: [
          "",
          "105",
          "101",
          "103",
          "110",
          "106",
          "108",
          "112",
          "102",
          "104",
          "111",
          "109",
          "113",
          "114",
          "115",
          "116",
          "117",
        ],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Number(page || 1);
      const genre = param ? `theme/${param}/` : "";
      const popularity = (options && options[0]) || "hot/";
      const vip = (options && options[1]) || "";
      const status = (options && options[2]) || "";
      const html = await this.fetchDesktop(
        `${TencentComics.DESKTOP_URL}/Comic/all/${genre}${status}search/${popularity}${vip}page/${p}`
      );
      return this.parseDesktopComicList(html, p);
    },
    optionList: [
      {
        label: "排序",
        options: ["hot/-热门人气", "time/-更新时间"],
      },
      {
        label: "属性",
        options: ["-全部", "vip/2/-付费", "vip/1/-免费"],
      },
      {
        label: "进度",
        options: ["-全部", "finish/1/-连载中", "finish/2/-已完结"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const html = await this.fetchMobile(
        `${TencentComics.MOBILE_URL}/search/result?word=${encodeURIComponent(String(keyword || ""))}&page=${p}`
      );
      const doc = new HtmlDocument(html);
      try {
        const mobileItems = doc.querySelectorAll("ul > li.comic-item > a");
        if (mobileItems.length > 0) {
          const comics = [];
          for (const el of mobileItems) {
            const href = String(el.attributes["href"] || "");
            const id = this.extractComicId(href);
            if (!id) continue;
            const titleEl = el.querySelector("div > strong");
            const imgEl = el.querySelector("div > img");
            const descEl = el.querySelector("div > small.comic-desc");
            const tagEl = el.querySelector("div > small.comic-tag");
            const tags = tagEl
              ? String(tagEl.text || "")
                  .split(" ")
                  .map((t) => t.trim())
                  .filter(Boolean)
              : [];
            comics.push(
              new Comic({
                id,
                title: titleEl ? String(titleEl.text || "").trim() : "",
                cover: imgEl ? String(imgEl.attributes["src"] || "").trim() : "",
                description: descEl ? String(descEl.text || "").trim() : "",
                tags,
              })
            );
          }
          return {
            comics,
            maxPage: comics.length === 10 ? p + 1 : p,
          };
        }
      } finally {
        doc.dispose();
      }
      return this.parseDesktopComicList(html, p);
    },
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const comicId = this.extractComicId(id);
      const pageUrl = `${TencentComics.DESKTOP_URL}/Comic/comicInfo/id/${comicId}`;
      const html = await this.fetchDesktop(pageUrl);
      const doc = new HtmlDocument(html);
      try {
        const coverEl = doc.querySelector("div.works-cover.ui-left > a > img");
        const cover = coverEl ? String(coverEl.attributes["src"] || "").trim() : "";
        const titleEl = doc.querySelector(".works-intro-title > strong");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const descEl = doc.querySelector("p.works-intro-short");
        const description = descEl ? String(descEl.text || "").trim() : "";
        const authorEl = doc.querySelector("p.works-intro-digi > span > em");
        const author = authorEl ? String(authorEl.text || "").trim() : "";
        const statusEl = doc.querySelector("label.works-intro-status");
        const status = statusEl ? String(statusEl.text || "").trim() : "";

        const chapters = new Map();
        for (const el of doc.querySelectorAll(".chapter-page-all .works-chapter-item")) {
          const link = el.querySelector("a");
          if (!link) continue;
          const href = String(link.attributes["href"] || "").trim();
          if (!href) continue;
          const epPath = href.replace(/^https?:\/\/[^/]+/i, "");
          const locked = el.querySelector(".ui-icon-pay") != null;
          const chTitle = String(el.text || "").trim();
          chapters.set(epPath, (locked ? "🔒 " : "") + chTitle);
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (status) tags["状态"] = [status];

        return new ComicDetails({
          title,
          cover,
          description,
          tags,
          chapters,
          url: pageUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const path = String(epId || "").startsWith("/")
        ? String(epId)
        : `/ComicView/index/id/${this.extractComicId(comicId)}/cid/${epId}`;
      const html = await this.fetchDesktop(`${TencentComics.DESKTOP_URL}${path}`);

      const lastWinIdx = html.lastIndexOf("window[");
      if (lastWinIdx === -1) {
        throw "无法提取页面解密参数";
      }
      const afterWin = html.slice(lastWinIdx);
      const eqIdx = afterWin.indexOf("] = ");
      const endScriptIdx = afterWin.indexOf("</script>");
      if (eqIdx === -1 || endScriptIdx === -1) {
        throw "无法提取页面 nonce 表达式";
      }
      const nonceExpr = afterWin.slice(eqIdx + 4, endScriptIdx).trim();
      const nonce = this.evalNonceExpr(nonceExpr);

      const dataIdx = html.lastIndexOf("var DATA =");
      if (dataIdx === -1) {
        throw "无法提取页面漫画数据";
      }
      const afterData = html.slice(dataIdx + "var DATA =".length);
      const preloadIdx = afterData.indexOf("PRELOAD_NUM");
      const rawBlock = (preloadIdx !== -1 ? afterData.slice(0, preloadIdx) : afterData).trim();
      const raw = rawBlock.replace(/^'|',$/g, "");

      const b64 = this.decodeTencentData(raw, nonce);
      const decodedBytes = Convert.decodeBase64(b64);
      if (!decodedBytes) {
        throw "Failed to decode chapter payload";
      }
      const chapterData = JSON.parse(Convert.decodeUtf8(decodedBytes));
      if (!chapterData || !chapterData.chapter || !chapterData.chapter.canRead) {
        throw "[此章节为付费内容]";
      }
      return {
        images: (chapterData.picture || []).map((p) => p.url).filter(Boolean),
      };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          Referer: `${TencentComics.DESKTOP_URL}/`,
          "User-Agent": TencentComics.DESKTOP_UA,
        },
      };
    },

    link: {
      domains: ["ac.qq.com", "m.ac.qq.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/(?:m\.)?ac\.qq\.com\/(?:Comic\/comicInfo|comic\/index)\/id\/(\d+)/i.exec(url);
        return match ? match[1] : null;
      },
    },
  };
}
