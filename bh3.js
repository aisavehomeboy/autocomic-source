class Bh3 extends ComicSource {
  name = "《崩坏3》IP站";
  key = "bh3";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/bh3.js";

  static BASE_URL = "https://comic.bh3.com";

  resolveUrl(base, raw) {
    if (!raw) return "";
    const str = String(raw).trim();
    if (!str) return "";
    if (/^https?:\/\//i.test(str)) return str;
    if (str.startsWith("//")) return "https:" + str;
    if (str.startsWith("/")) return Bh3.BASE_URL + str;
    const dir = base.replace(/[?#].*$/, "").replace(/\/[^/]*$/, "/");
    return dir + str;
  }

  normalizeBookId(id) {
    const str = String(id || "").trim();
    const match = /\/book\/(\d+)/.exec(str);
    return match ? match[1] : str.replace(/^\/+|\/+$/g, "");
  }

  async getWithTransientRetry(url, headers = {}) {
    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await Network.get(url, headers);
        if (attempt === 0 && (res.status === 502 || res.status === 503 || res.status === 504)) {
          continue;
        }
        return res;
      } catch (err) {
        lastError = err;
        if (attempt === 1) throw err;
      }
    }
    throw lastError;
  }

  async fetchBookList() {
    const res = await this.getWithTransientRetry(`${Bh3.BASE_URL}/book`, {
      Referer: `${Bh3.BASE_URL}/`,
    });
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    const doc = new HtmlDocument(String(res.body || ""));
    try {
      const comics = [];
      const seen = new Set();
      for (const el of doc.querySelectorAll("a[href*=book]")) {
        const container = el.querySelector("div.container");
        const bookId = container ? String(container.attributes["id"] || "").trim() : "";
        if (!bookId || seen.has(bookId)) continue;
        seen.add(bookId);
        const titleEl = el.querySelector("div.container-title");
        const imgEl = el.querySelector("img");
        comics.push(
          new Comic({
            id: bookId,
            title: titleEl ? String(titleEl.text || "").trim() : "",
            cover: imgEl ? this.resolveUrl(Bh3.BASE_URL, imgEl.attributes["src"]) : "",
          })
        );
      }
      return comics;
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "《崩坏3》漫画",
      type: "multiPageComicList",
      load: async (page) => {
        const comics = await this.fetchBookList();
        return {
          comics,
          maxPage: 1,
        };
      },
    },
  ];

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim().toLowerCase();
      const all = await this.fetchBookList();
      const comics = q
        ? all.filter((c) => String(c.title || "").toLowerCase().includes(q))
        : all;
      return {
        comics,
        maxPage: 1,
      };
    },
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const bookId = this.normalizeBookId(id);
      const bookUrl = `${Bh3.BASE_URL}/book/${bookId}`;
      const [pageRes, chRes] = await Promise.all([
        this.getWithTransientRetry(bookUrl, { Referer: `${Bh3.BASE_URL}/` }),
        this.getWithTransientRetry(`${bookUrl}/get_chapter`, { Referer: bookUrl }),
      ]);
      if (pageRes.status !== 200) {
        throw `Invalid status code: ${pageRes.status}`;
      }
      if (chRes.status !== 200) {
        throw `Invalid status code: ${chRes.status}`;
      }

      let title = "";
      let cover = "";
      let description = "";
      const doc = new HtmlDocument(String(pageRes.body || ""));
      try {
        const titleEl = doc.querySelector("div.title");
        title = titleEl ? String(titleEl.text || "").trim() : "";
        const coverEl = doc.querySelector("img.cover");
        cover = coverEl ? this.resolveUrl(bookUrl, coverEl.attributes["src"]) : "";
        const descEl = doc.querySelector("div.detail_info1");
        description = descEl ? String(descEl.text || "").trim() : "";
      } finally {
        doc.dispose();
      }

      const chapterList = JSON.parse(String(chRes.body || "[]"));
      const chapters = new Map();
      let updateTime = "";
      for (const ch of Array.isArray(chapterList) ? chapterList : []) {
        const key = `${ch.bookid}/${ch.chapterid}`;
        chapters.set(key, ch.title || key);
        if (ch.timestamp) updateTime = String(ch.timestamp);
      }

      return new ComicDetails({
        title,
        cover,
        description,
        chapters,
        updateTime,
        url: bookUrl,
      });
    },

    loadEp: async (comicId, epId) => {
      const epPath = String(epId || "").replace(/^\/+|\/+$/g, "");
      const chapterUrl = epPath.startsWith("book/")
        ? `${Bh3.BASE_URL}/${epPath}`
        : `${Bh3.BASE_URL}/book/${epPath}`;
      const res = await this.getWithTransientRetry(chapterUrl, {
        Referer: `${Bh3.BASE_URL}/`,
      });
      if (res.status !== 200) {
        throw `Invalid status code: ${res.status}`;
      }
      const doc = new HtmlDocument(String(res.body || ""));
      try {
        const images = [];
        for (const el of doc.querySelectorAll("img.lazy.comic_img")) {
          const src = this.resolveUrl(
            chapterUrl,
            el.attributes["data-original"] || el.attributes["src"] || ""
          );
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
          Referer: `${Bh3.BASE_URL}/`,
        },
      };
    },

    link: {
      domains: ["comic.bh3.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/comic\.bh3\.com\/book\/(\d+)/i.exec(url);
        return match ? match[1] : null;
      },
    },
  };
}
