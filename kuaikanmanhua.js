class Kuaikanmanhua extends ComicSource {
  name = "快看漫画";
  key = "kuaikanmanhua";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/kuaikanmanhua.js";

  static BASE_URL = "https://www.kuaikanmanhua.com";
  static API_URL = "https://api.kkmh.com";
  static DEFAULT_PAGE_SIZE = 10;

  async requestText(url) {
    const res = await Network.get(url, {
      Referer: `${Kuaikanmanhua.BASE_URL}/`,
    });
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    return String(res.body || "");
  }

  parseNuxt(doc, rawHtml) {
    let nuxtScript = null;
    for (const s of doc.querySelectorAll("script")) {
      const text = s.text || s.innerHTML || "";
      if (text.includes("__NUXT__")) {
        nuxtScript = text;
        break;
      }
    }
    if (!nuxtScript && rawHtml) {
      const match = /<script[^>]*>([\s\S]*?__NUXT__[\s\S]*?)<\/script>/i.exec(rawHtml);
      if (match) nuxtScript = match[1];
    }
    if (!nuxtScript) {
      throw "Failed to locate __NUXT__ payload";
    }
    const fn = new Function("var window = {};\n" + nuxtScript + "\nreturn window.__NUXT__;");
    return fn();
  }

  async getWebMangaList(listUrl, page) {
    const html = await this.requestText(listUrl);
    const doc = new HtmlDocument(html);
    try {
      const lis = doc.querySelectorAll("ul.pagination li");
      let maxPage = page;
      if (lis.length >= 2) {
        const lastLi = lis[lis.length - 1];
        const secondLastLi = lis[lis.length - 2];
        const lastDisabled = Array.isArray(lastLi.classNames) && lastLi.classNames.includes("disabled");
        const secondLastActive =
          (Array.isArray(secondLastLi.classNames) && secondLastLi.classNames.includes("active")) ||
          String((secondLastLi.querySelector("a") || {}).attributes?.["class"] || "").includes("active");
        const totalParsed = parseInt(String(secondLastLi.text || "").trim(), 10);
        if (Number.isFinite(totalParsed) && totalParsed >= page) {
          maxPage = totalParsed;
        } else if (!lastDisabled && !secondLastActive) {
          maxPage = page + 1;
        }
      }

      const nuxt = this.parseNuxt(doc, html);
      const dataList = (nuxt && nuxt.data && nuxt.data[0] && nuxt.data[0].dataList) || [];
      const comics = dataList.map((item) =>
        new Comic({
          id: String(item.id),
          title: item.title || "",
          cover: item.vertical_image_url || "",
        })
      );

      return {
        comics,
        maxPage,
      };
    } finally {
      doc.dispose();
    }
  }

  normalizeTopicId(id) {
    const raw = String(id || "").trim();
    const match = /\/(?:web\/topic|mobile)\/(\d+)/.exec(raw);
    return match ? match[1] : raw;
  }

  explore = [
    {
      title: "快看热门",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Number(page || 1);
        return this.getWebMangaList(
          `${Kuaikanmanhua.BASE_URL}/tag/0?region=1&pays=0&state=0&sort=2&page=${p}`,
          p
        );
      },
    },
    {
      title: "快看最新",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Number(page || 1);
        return this.getWebMangaList(
          `${Kuaikanmanhua.BASE_URL}/tag/0?region=1&pays=0&state=0&sort=3&page=${p}`,
          p
        );
      },
    },
  ];

  category = {
    title: "快看漫画",
    parts: [
      {
        name: "题材",
        type: "fixed",
        categories: [
          "全部",
          "恋爱",
          "古风",
          "穿越",
          "大女主",
          "青春",
          "非人类",
          "奇幻",
          "都市",
          "总裁",
          "强剧情",
          "玄幻",
          "系统",
          "悬疑",
          "末世",
          "热血",
          "萌系",
          "搞笑",
          "重生",
          "异能",
          "冒险",
          "武侠",
          "竞技",
          "正能量",
        ],
        itemType: "category",
        categoryParams: [
          "0",
          "20",
          "46",
          "80",
          "77",
          "47",
          "92",
          "22",
          "48",
          "52",
          "82",
          "63",
          "86",
          "65",
          "91",
          "67",
          "62",
          "71",
          "89",
          "68",
          "93",
          "85",
          "72",
          "54",
        ],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Number(page || 1);
      const genre = param || "0";
      const region = (options && options[0]) || "1";
      const pays = (options && options[1]) || "0";
      const status = (options && options[2]) || "0";
      const sort = (options && options[3]) || "1";
      return this.getWebMangaList(
        `${Kuaikanmanhua.BASE_URL}/tag/${genre}?region=${region}&pays=${pays}&state=${status}&sort=${sort}&page=${p}`,
        p
      );
    },
    optionList: [
      {
        label: "区域",
        options: ["1-全部", "2-国漫", "3-韩漫", "4-日漫"],
      },
      {
        label: "属性",
        options: ["0-全部", "1-免费", "2-付费", "3-VIP抢先看"],
      },
      {
        label: "进度",
        options: ["0-全部", "1-连载中", "2-已完结"],
      },
      {
        label: "排序",
        options: ["1-推荐", "2-最火热", "3-新上架"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const since = (p - 1) * Kuaikanmanhua.DEFAULT_PAGE_SIZE;
      const body = await this.requestText(
        `${Kuaikanmanhua.API_URL}/v1/search/topic?q=${encodeURIComponent(String(keyword || ""))}&since=${since}&size=${Kuaikanmanhua.DEFAULT_PAGE_SIZE}`
      );
      const json = JSON.parse(body);
      const data = json && json.data;
      if (!data) {
        return { comics: [], maxPage: p };
      }
      const comics = (data.hit || []).map(
        (r) =>
          new Comic({
            id: String(r.id),
            title: r.title || "",
            cover: r.vertical_image_url || "",
          })
      );
      return {
        comics,
        maxPage: typeof data.since === "number" && data.since >= 0 ? p + 1 : p,
      };
    },
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const topicId = this.normalizeTopicId(id);
      const topicUrl = `${Kuaikanmanhua.BASE_URL}/web/topic/${topicId}`;
      const html = await this.requestText(topicUrl);
      const doc = new HtmlDocument(html);
      try {
        const nuxt = this.parseNuxt(doc, html);
        const data = nuxt && nuxt.data && nuxt.data[0];
        if (!data || !data.topicInfo) {
          throw "Source did not return manga details";
        }
        const info = data.topicInfo;
        const comicList = Array.isArray(data.comics)
          ? data.comics
          : Array.isArray(data.comicList)
            ? data.comicList
            : [];
        const chapters = new Map();
        for (const ch of comicList) {
          if (!ch || ch.id == null) continue;
          chapters.set(String(ch.id), ch.title || String(ch.id));
        }

        const tags = {};
        const author = info.user && info.user.nickname ? String(info.user.nickname).trim() : "";
        if (author) {
          tags["作者"] = [author];
        }
        if (info.update_status) {
          tags["状态"] = [String(info.update_status)];
        }
        const rawTags =
          Array.isArray(info.category) && info.category.length > 0
            ? info.category
            : Array.isArray(info.tags)
              ? info.tags
              : [];
        if (rawTags.length > 0) {
          tags["标签"] = rawTags.map((c) => String(c)).filter(Boolean);
        }

        return new ComicDetails({
          title: info.title || "",
          subtitle: author || undefined,
          cover: info.vertical_image_url || info.cover_image_url || "",
          description: info.description || "",
          tags,
          chapters,
          url: topicUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const raw = String(epId || "").trim();
      const chMatch = /\/web\/comic\/(\d+)/.exec(raw);
      const chapterId = chMatch ? chMatch[1] : raw;
      const html = await this.requestText(`${Kuaikanmanhua.BASE_URL}/webs/comic-next/${chapterId}`);
      const doc = new HtmlDocument(html);
      try {
        const nuxt = this.parseNuxt(doc, html);
        const epData = nuxt && nuxt.data && nuxt.data[0];
        const comicImages =
          (epData &&
            epData.res &&
            epData.res.data &&
            epData.res.data.comic_info &&
            epData.res.data.comic_info.comic_images) ||
          (epData && epData.comicInfo && epData.comicInfo.comic_images) ||
          [];
        return {
          images: comicImages.map((img) => img.url1280 || img.url).filter(Boolean),
        };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          Referer: `${Kuaikanmanhua.BASE_URL}/`,
        },
      };
    },

    onThumbnailLoad: (url) => {
      return {
        headers: {
          Referer: `${Kuaikanmanhua.BASE_URL}/`,
        },
      };
    },

    link: {
      domains: ["www.kuaikanmanhua.com", "m.kuaikanmanhua.com", "kuaikanmanhua.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/(?:[^/]+\.)?kuaikanmanhua\.com\/(?:web\/topic|mobile)\/(\d+)/i.exec(url);
        return match ? match[1] : null;
      },
    },
  };
}
