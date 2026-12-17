class DongmanManhua extends ComicSource {
  name = "咚漫漫画";
  key = "dongmanmanhua";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/dongmanmanhua.js";
  recommendedPlatforms = ["android", "desktop", "cli"];
  webNote = "图床 Tengine CDN 校验防盗链 Referer（Web 端触发 403），推荐使用 Android、桌面端或 CLI 阅读。";

  static BASE_URL = "https://www.dongmanmanhua.cn";
  static DAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

  resolveUrl(base, raw) {
    if (!raw) return "";
    const str = String(raw).trim();
    if (!str) return "";
    if (/^https?:\/\//i.test(str)) return str;
    if (str.startsWith("//")) return "https:" + str;
    const match = /^(https?:\/\/[^/]+)/i.exec(base);
    const origin = match ? match[1] : DongmanManhua.BASE_URL;
    if (str.startsWith("/")) return origin + str;
    const dir = base.replace(/[?#].*$/, "").replace(/\/[^/]*$/, "/");
    return dir + str;
  }

  stripDomain(url) {
    const abs = this.resolveUrl(DongmanManhua.BASE_URL, url);
    return abs.replace(/^https?:\/\/[^/]+/i, "") || "/";
  }

  async getHtml(url) {
    const target = this.resolveUrl(DongmanManhua.BASE_URL, url);
    const res = await Network.get(target, {
      Referer: `${DongmanManhua.BASE_URL}/`,
    });
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    return String(res.body || "");
  }

  getOwnText(el) {
    if (!el) return "";
    let out = "";
    for (const node of el.nodes) {
      if (node.type === "text") {
        out += node.text;
      }
    }
    return out.trim();
  }

  parseMangaAnchor(anchor) {
    const href = String(anchor.attributes["href"] || "").trim();
    const subj = anchor.querySelector("p.subj");
    if (!href || !subj) return null;
    const img = anchor.querySelector("img");
    return new Comic({
      id: this.stripDomain(href),
      title: String(subj.text || "").trim(),
      cover: img ? this.resolveUrl(DongmanManhua.BASE_URL, img.attributes["src"]) : "",
    });
  }

  explore = [
    {
      title: "咚漫人气",
      type: "multiPageComicList",
      load: async (page) => {
        const html = await this.getHtml(`${DongmanManhua.BASE_URL}/dailySchedule`);
        const doc = new HtmlDocument(html);
        try {
          const comics = [];
          const seen = new Set();
          for (const a of doc.querySelectorAll("div#dailyList .daily_section li a, div.daily_lst.comp li a")) {
            const comic = this.parseMangaAnchor(a);
            if (!comic || seen.has(comic.id)) continue;
            seen.add(comic.id);
            comics.push(comic);
          }
          return {
            comics,
            maxPage: 1,
          };
        } finally {
          doc.dispose();
        }
      },
    },
    {
      title: "今日更新",
      type: "multiPageComicList",
      load: async (page) => {
        const html = await this.getHtml(
          `${DongmanManhua.BASE_URL}/dailySchedule?sortOrder=UPDATE&webtoonCompleteType=ONGOING`
        );
        const shanghaiNow = new Date(Date.now() + 8 * 3600 * 1000);
        const day = DongmanManhua.DAYS[shanghaiNow.getUTCDay()];
        const doc = new HtmlDocument(html);
        try {
          const comics = [];
          const seen = new Set();
          for (const a of doc.querySelectorAll(`div#dailyList > div._list_${day} li > a`)) {
            const comic = this.parseMangaAnchor(a);
            if (!comic || seen.has(comic.id)) continue;
            seen.add(comic.id);
            comics.push(comic);
          }
          return {
            comics,
            maxPage: 1,
          };
        } finally {
          doc.dispose();
        }
      },
    },
  ];

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const q = encodeURIComponent(String(keyword || ""));
      const url =
        p > 1
          ? `${DongmanManhua.BASE_URL}/search?keyword=${q}&page=${p}`
          : `${DongmanManhua.BASE_URL}/search?keyword=${q}`;
      const html = await this.getHtml(url);
      const doc = new HtmlDocument(html);
      try {
        const comics = [];
        for (const ul of doc.querySelectorAll("#content > div.card_wrap.search ul")) {
          if (String(ul.id || "") === "filterLayer") continue;
          for (const a of ul.querySelectorAll("li a")) {
            const comic = this.parseMangaAnchor(a);
            if (comic) comics.push(comic);
          }
        }
        const hasNext =
          doc.querySelector("div.more_area") != null ||
          doc.querySelector("div.paginate a[onclick] + a") != null;
        return {
          comics,
          maxPage: hasNext ? p + 1 : p,
        };
      } finally {
        doc.dispose();
      }
    },
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const pageUrl = this.resolveUrl(DongmanManhua.BASE_URL, id);
      const firstHtml = await this.getHtml(pageUrl);

      let title = "";
      let cover = "";
      let description = "";
      let authors = [];
      let genres = [];
      let statusText = "";
      const collectedChapters = [];
      let nextUrl = null;
      let firstDate = "";

      const firstDoc = new HtmlDocument(firstHtml);
      try {
        const titleEl = firstDoc.querySelector("h1.subj, h3.subj");
        title = titleEl ? String(titleEl.text || "").trim() : "";

        const detailEl = firstDoc.querySelector(".detail_header .info");
        const infoEl = firstDoc.querySelector("#_asideDetail");

        if (detailEl) {
          const authorEls = detailEl.querySelectorAll(".author");
          const a1 = authorEls[0] ? this.getOwnText(authorEls[0]) : "";
          const a2 = authorEls[1] ? this.getOwnText(authorEls[1]) : "";
          const fallbackArea = detailEl.querySelector(".author_area");
          const fallbackAuthor = fallbackArea ? this.getOwnText(fallbackArea) : "";
          const authorSet = new Set([a1, a2, !a1 && !a2 ? fallbackAuthor : ""].filter(Boolean));
          authors = Array.from(authorSet);

          for (const g of detailEl.querySelectorAll(".genre")) {
            for (const part of String(g.text || "").split(" ")) {
              const trimmed = part.trim();
              if (trimmed) genres.push(trimmed);
            }
          }
        }

        if (infoEl) {
          const summaryEl = infoEl.querySelector("p.summary");
          description = summaryEl ? String(summaryEl.text || "").trim() : "";
          const dayInfoEl = infoEl.querySelector("p.day_info");
          const dayText = dayInfoEl ? String(dayInfoEl.text || "") : "";
          if (dayText.includes("更新")) statusText = "连载中";
          else if (dayText.includes("完结")) statusText = "已完结";
        }

        const detailBody = firstDoc.querySelector("#content > div.cont_box > div.detail_body");
        const bodyStyle = detailBody ? String(detailBody.attributes["style"] || "") : "";
        const bgMatch = /url\(['"]?([^'")]+)/.exec(bodyStyle);
        if (bgMatch) {
          cover = this.resolveUrl(pageUrl, bgMatch[1]);
        } else {
          for (const img of firstDoc.querySelectorAll(
            "#content > div.cont_box > div.detail_header > span.thmb img"
          )) {
            if (String(img.attributes["alt"] || "") !== "Representative image") {
              cover = this.resolveUrl(pageUrl, img.attributes["src"]);
              break;
            }
          }
        }

        const extractChapters = (doc, basePageUrl) => {
          for (const li of doc.querySelectorAll("ul#_listUl li")) {
            const a = li.querySelector("a");
            const nameSpan = li.querySelector("span.subj span");
            if (!a || !nameSpan) continue;
            const epPath = this.stripDomain(this.resolveUrl(basePageUrl, a.attributes["href"] || ""));
            const epName = String(nameSpan.text || "").trim();
            const dateEl = li.querySelector("span.date");
            if (!firstDate && dateEl) firstDate = String(dateEl.text || "").trim();
            collectedChapters.push({ id: epPath, name: epName });
          }
          const nextLink = doc.querySelector("div.paginate a[onclick] + a");
          return nextLink ? this.resolveUrl(basePageUrl, nextLink.attributes["href"] || "") : null;
        };

        nextUrl = extractChapters(firstDoc, pageUrl);
      } finally {
        firstDoc.dispose();
      }

      const visited = new Set([pageUrl]);
      while (nextUrl && !visited.has(nextUrl)) {
        visited.add(nextUrl);
        const nextHtml = await this.getHtml(nextUrl);
        const nextDoc = new HtmlDocument(nextHtml);
        try {
          for (const li of nextDoc.querySelectorAll("ul#_listUl li")) {
            const a = li.querySelector("a");
            const nameSpan = li.querySelector("span.subj span");
            if (!a || !nameSpan) continue;
            const epPath = this.stripDomain(this.resolveUrl(nextUrl, a.attributes["href"] || ""));
            const epName = String(nameSpan.text || "").trim();
            collectedChapters.push({ id: epPath, name: epName });
          }
          const nextLink = nextDoc.querySelector("div.paginate a[onclick] + a");
          nextUrl = nextLink ? this.resolveUrl(nextUrl, nextLink.attributes["href"] || "") : null;
        } finally {
          nextDoc.dispose();
        }
      }

      collectedChapters.reverse();
      const chapters = new Map();
      for (const ch of collectedChapters) {
        if (!chapters.has(ch.id)) {
          chapters.set(ch.id, ch.name);
        }
      }

      const tags = {};
      if (authors.length > 0) tags["作者"] = authors;
      if (statusText) tags["状态"] = [statusText];
      if (genres.length > 0) tags["标签"] = genres;

      return new ComicDetails({
        title,
        cover,
        description,
        tags,
        chapters,
        updateTime: firstDate,
        url: pageUrl,
      });
    },

    loadEp: async (comicId, epId) => {
      const epUrl = this.resolveUrl(DongmanManhua.BASE_URL, epId);
      const html = await this.getHtml(epUrl);
      const doc = new HtmlDocument(html);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("div#_imageList > img")) {
          const src = this.resolveUrl(epUrl, img.attributes["data-url"] || img.attributes["src"] || "");
          if (src) images.push(src);
        }
        return { images };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          Referer: `${DongmanManhua.BASE_URL}/`,
        },
      };
    },

    link: {
      domains: ["www.dongmanmanhua.cn"],
      linkToId: (url) => {
        const match = /^https?:\/\/www\.dongmanmanhua\.cn(\/[^/]+\/[^/]+\/list\?.*title_no=\d+.*)$/i.exec(url);
        return match ? match[1] : null;
      },
    },
  };
}
