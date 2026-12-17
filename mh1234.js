/** @type {import('./_venera_.js')} */
class MH1234 extends ComicSource {
    name = "漫画1234"

    key = "mh1234"

    version = "1.1.0"

    minAppVersion = "1.4.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/mh1234.js"

    settings = {
        domains: {
            title: "域名",
            type: "input",
            default: "m.wmh1234.com"
        }
    }

    get baseUrl() {
        let domain = String(this.loadSetting("domains") || "m.wmh1234.com").trim();
        if (!domain || domain === "amh1234.com" || domain === "b.amh1234.com") {
            domain = "m.wmh1234.com";
        }
        if (/^https?:\/\//i.test(domain)) {
            return domain.replace(/\/+$/, "");
        }
        return `https://${domain.replace(/\/+$/, "")}`;
    }

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
            "Referer": this.baseUrl + "/"
        };
    }

    resolveUrl(url) {
        if (!url) return "";
        const val = String(url).trim();
        if (val.startsWith("//")) return "https:" + val;
        if (val.startsWith("/")) return this.baseUrl + val;
        return val;
    }

    parseComicList(doc) {
        const comics = [];
        for (const card of doc.querySelectorAll(".comic-card")) {
            const link = card.querySelector("a.comic-card__link") || card.querySelector("a");
            const href = link && link.attributes ? link.attributes["href"] : "";
            const titleEl = card.querySelector(".comic-card__title");
            const title = titleEl ? String(titleEl.text || "").trim() : "";
            const img = card.querySelector("img.comic-card__image") || card.querySelector("img");
            const cover = img && img.attributes ? (img.attributes["data-src"] || img.attributes["src"] || "") : "";
            if (href && title) {
                comics.push(new Comic({
                    id: href,
                    title: title,
                    cover: this.resolveUrl(cover)
                }));
            }
        }
        return comics;
    }

    parseMaxPage(doc, currentPage) {
        let maxPage = currentPage;
        let hasNext = false;
        for (const a of doc.querySelectorAll(".pagination-wrapper a")) {
            const text = String(a.text || "").trim();
            if (text.includes("下一页") || text === ">") {
                hasNext = true;
            }
            const href = a.attributes ? String(a.attributes["href"] || "") : "";
            const pageMatch = /\/page\/(\d+)/.exec(href);
            if (pageMatch) {
                const n = parseInt(pageMatch[1], 10);
                if (!isNaN(n) && n > maxPage) maxPage = n;
            }
            const num = parseInt(text, 10);
            if (!isNaN(num) && num > maxPage) maxPage = num;
        }
        if (hasNext && maxPage <= currentPage) {
            maxPage = currentPage + 1;
        }
        return maxPage;
    }

    explore = [{
        title: "漫画1234",
        type: "multiPartPage",
        load: async () => {
            const [hitsRes, updateRes] = await Promise.all([
                Network.get(`${this.baseUrl}/category/order/hits`, this.headers),
                Network.get(`${this.baseUrl}/category/order/addtime`, this.headers),
            ]);
            const parts = [];
            if (hitsRes.status === 200) {
                const doc = new HtmlDocument(hitsRes.body);
                try {
                    const comics = this.parseComicList(doc);
                    if (comics.length > 0) {
                        parts.push({
                            title: "热门漫画",
                            comics: comics,
                            viewMore: {
                                page: "category",
                                attributes: { category: "热门漫画", param: "order/hits" }
                            }
                        });
                    }
                } finally {
                    doc.dispose();
                }
            }
            if (updateRes.status === 200) {
                const doc = new HtmlDocument(updateRes.body);
                try {
                    const comics = this.parseComicList(doc);
                    if (comics.length > 0) {
                        parts.push({
                            title: "最近更新",
                            comics: comics,
                            viewMore: {
                                page: "category",
                                attributes: { category: "最近更新", param: "order/addtime" }
                            }
                        });
                    }
                } finally {
                    doc.dispose();
                }
            }
            if (parts.length === 0) {
                throw `Invalid status code: hits=${hitsRes.status}, update=${updateRes.status}`;
            }
            return parts;
        }
    }]

    category = {
        title: "漫画1234",
        parts: [
            {
                name: "推荐",
                type: "fixed",
                categories: ["全部", "热门漫画", "最近更新"],
                itemType: "category",
                categoryParams: ["0", "order/hits", "order/addtime"],
            },
            {
                name: "题材",
                type: "dynamic",
                loader: async () => {
                    try {
                        const res = await Network.get(`${this.baseUrl}/category/`, this.headers);
                        if (res.status === 200) {
                            const doc = new HtmlDocument(res.body);
                            try {
                                const list = [];
                                for (const a of doc.querySelectorAll("a.filter-tag")) {
                                    const label = String(a.text || "").trim();
                                    const href = a.attributes ? String(a.attributes["href"] || "") : "";
                                    const id = href.split("/").filter(Boolean).pop() || "0";
                                    if (label) {
                                        list.push({
                                            label: label,
                                            target: {
                                                page: "category",
                                                attributes: {
                                                    category: label,
                                                    param: id,
                                                },
                                            },
                                        });
                                    }
                                }
                                if (list.length > 0) return list;
                            } finally {
                                doc.dispose();
                            }
                        }
                    } catch (_) {}
                    return [
                        { label: "全部", target: { page: "category", attributes: { category: "全部", param: "0" } } },
                    ];
                }
            }
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, params, options, page) => {
            const currentPage = Number(page || 1);
            let url;
            if (params && String(params).startsWith("order/")) {
                url = `${this.baseUrl}/category/${params}`;
            } else {
                const genre = params || "0";
                const status = (options && options[0]) || "0";
                const sort = (options && options[1]) || "id";
                url = `${this.baseUrl}/category/tags/${encodeURIComponent(genre)}/finish/${encodeURIComponent(status)}/order/${encodeURIComponent(sort)}`;
            }
            if (currentPage > 1) {
                url += `/page/${currentPage}`;
            }

            const res = await Network.get(url, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            const doc = new HtmlDocument(res.body);
            try {
                return {
                    comics: this.parseComicList(doc),
                    maxPage: this.parseMaxPage(doc, currentPage)
                };
            } finally {
                doc.dispose();
            }
        },
        optionLoader: async (category, params) => {
            if (params && String(params).startsWith("order/")) {
                return [];
            }
            return [
                {
                    label: "状态",
                    options: [
                        "0-全部",
                        "1-连载",
                        "2-完结",
                    ]
                },
                {
                    label: "排序",
                    options: [
                        "id-最新",
                        "hits-热门",
                        "addtime-更新",
                    ]
                },
            ];
        }
    }

    search = {
        load: async (keyword, options, page) => {
            const currentPage = Number(page || 1);
            let url = `${this.baseUrl}/search/${encodeURIComponent(keyword)}`;
            if (currentPage > 1) {
                url += `/page/${currentPage}`;
            }
            const res = await Network.get(url, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            const doc = new HtmlDocument(res.body);
            try {
                return {
                    comics: this.parseComicList(doc),
                    maxPage: this.parseMaxPage(doc, currentPage)
                };
            } finally {
                doc.dispose();
            }
        },
        optionList: [],
        enableTagsSuggestions: false,
    }

    comic = {
        onThumbnailLoad: () => ({
            headers: this.headers
        }),
        onImageLoad: () => ({
            headers: this.headers
        }),
        loadInfo: async (id) => {
            const path = String(id || "").startsWith("http")
                ? id
                : (String(id || "").startsWith("/") ? this.baseUrl + id : `${this.baseUrl}/comic/${id}.html`);
            const res = await Network.get(path, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            const doc = new HtmlDocument(res.body);
            try {
                const titleEl = doc.querySelector("#mintWorkTitle");
                const title = titleEl ? String(titleEl.text || "").trim() : "";

                const coverEl = doc.querySelector(".mint-work-cover img, .mint-hero img, .pic img, meta[property='og:image']");
                let cover = "";
                if (coverEl && coverEl.attributes) {
                    cover = coverEl.attributes["content"] || coverEl.attributes["data-src"] || coverEl.attributes["src"] || "";
                }
                cover = this.resolveUrl(cover);

                const info = doc.querySelectorAll(".mint-work-info p");
                const author = info[0] ? String(info[0].text || "").replace(/\s*著$/, "").trim() : "";

                let status = "";
                let genres = [];
                if (info[1]) {
                    const tagEl = info[1].querySelector(".mint-tag");
                    status = tagEl ? String(tagEl.text || "").trim() : "";
                    try {
                        const textNodes = info[1].nodes
                            .filter((n) => n.type === "text")
                            .map((n) => String(n.text || ""))
                            .join(" ");
                        genres = textNodes.split(/\s+/).map((s) => s.trim()).filter(Boolean);
                    } catch (_) {
                        genres = String(info[1].text || "").replace(status, "").split(/\s+/).map((s) => s.trim()).filter(Boolean);
                    }
                }

                const descEl = doc.querySelector("#mintIntroPanel > div") || doc.querySelector("#mintIntroPanel");
                const description = descEl ? String(descEl.text || "").trim() : "";

                const chapterEls = doc.querySelectorAll(".mint-chapter-grid a");
                const chapters = new Map();
                const validChapters = [];
                for (const el of chapterEls) {
                    let chTitle = "";
                    try {
                        chTitle = el.nodes.filter((n) => n.type === "text").map((n) => String(n.text || "")).join("").trim();
                    } catch (_) {}
                    if (!chTitle) chTitle = String(el.text || "").trim();
                    if (!chTitle || chTitle.includes("APP")) continue;
                    const href = el.attributes ? el.attributes["href"] : "";
                    if (!href) continue;
                    validChapters.push({ id: href, name: chTitle });
                }
                validChapters.reverse();
                for (const ch of validChapters) {
                    chapters.set(ch.id, ch.name);
                }

                const recommend = [];
                for (const section of doc.querySelectorAll(".mint-section")) {
                    const h2 = section.querySelector("h2");
                    if (!h2 || !String(h2.text || "").includes("喜欢这部的也在看")) continue;
                    for (const card of section.querySelectorAll(".mint-cover-card")) {
                        const h3 = card.querySelector("h3");
                        const recTitle = h3 ? String(h3.text || "").trim() : "";
                        const href = card.attributes ? card.attributes["href"] : "";
                        const img = card.querySelector("img");
                        const recCover = img && img.attributes ? (img.attributes["data-src"] || img.attributes["src"] || "") : "";
                        if (href && recTitle) {
                            recommend.push(new Comic({
                                id: href,
                                title: recTitle,
                                cover: this.resolveUrl(recCover)
                            }));
                        }
                    }
                }

                const tags = {
                    "作者": author ? [author] : [],
                    "标签": genres,
                };
                if (status) tags["状态"] = [status];

                return new ComicDetails({
                    title: title,
                    cover: cover,
                    description: description,
                    tags: tags,
                    chapters: chapters,
                    recommend: recommend,
                    url: path,
                });
            } finally {
                doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            let url;
            if (String(epId).startsWith("http")) {
                url = epId;
            } else if (String(epId).startsWith("/")) {
                url = this.baseUrl + epId;
            } else if (String(epId).includes("_")) {
                const ids = epId.split("_");
                url = `${this.baseUrl}/comic/${ids[0]}/${ids[1]}.html`;
            } else {
                url = `${this.baseUrl}/${epId}`;
            }

            let res = await Network.get(url, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }

            const redirectMatch = /replace\(["'](https:\/\/.*?)["']/.exec(String(res.body || "").slice(0, 10240));
            if (redirectMatch && redirectMatch[1]) {
                res = await Network.get(redirectMatch[1], this.headers);
                if (res.status !== 200) {
                    throw `Invalid status code: ${res.status}`;
                }
            }

            const doc = new HtmlDocument(res.body);
            try {
                const images = [];
                for (const img of doc.querySelectorAll("img.reader-image")) {
                    const attrs = img.attributes || {};
                    const src = attrs["data-src"] || attrs["src"];
                    if (src) images.push(this.resolveUrl(src));
                }
                if (images.length === 0) {
                    throw "本章中未找到图片";
                }
                return { images };
            } finally {
                doc.dispose();
            }
        },

        link: {
            domains: ["m.wmh1234.com", "wmh1234.com"],
            linkToId: (url) => {
                const match = /https?:\/\/[^/]+(\/comic\/[^?#]+)/.exec(String(url || ""));
                return match ? match[1] : null;
            }
        },

        enableTagsTranslate: false,
    }
}
