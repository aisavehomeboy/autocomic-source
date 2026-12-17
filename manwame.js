/** @type {import('./_venera_.js')} */
class Manwame extends ComicSource {
    name = "Manwame"

    key = "manwame"

    version = "1.0.1"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/manwame.js"

    recommendedPlatforms = ["android", "desktop", "cli"]

    webNote = "图床触发浏览器跨站 ORB 拦截，推荐使用 Android、桌面端或 CLI 阅读。"

    baseUrl = "https://manwame.com"

    static PARAMS_KEY = "5V&RoR%Jf@pJPydF"

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Referer": `${this.baseUrl}/`,
        };
    }

    resolveUrl(raw) {
        if (!raw) return "";
        const s = String(raw).trim();
        if (!s) return "";
        if (/^https?:\/\//i.test(s)) return s;
        if (s.startsWith("//")) return "https:" + s;
        if (s.startsWith("/")) return this.baseUrl + s;
        return `${this.baseUrl}/${s}`;
    }

    extractPath(raw) {
        if (!raw) return "";
        const s = String(raw).trim();
        const m = s.match(/^https?:\/\/[^/]+(\/.*)$/i);
        return m ? m[1] : (s.startsWith("/") ? s : "/" + s);
    }

    stripPkcs7Padding(buf) {
        const bytes = new Uint8Array(buf);
        if (bytes.length === 0) return bytes.buffer;
        const pad = bytes[bytes.length - 1];
        if (pad >= 1 && pad <= 16 && pad <= bytes.length) {
            let valid = true;
            for (let i = bytes.length - pad; i < bytes.length; i++) {
                if (bytes[i] !== pad) {
                    valid = false;
                    break;
                }
            }
            if (valid) {
                return bytes.slice(0, bytes.length - pad).buffer;
            }
        }
        return bytes.buffer;
    }

    parseListingDto(item) {
        const genres = Array.isArray(item.theme_array)
            ? item.theme_array.map((t) => t && t.name).filter(Boolean)
            : [];
        const statusStr = item.state === 1 ? "连载中" : (item.state === 2 ? "已完结" : "");
        if (statusStr) genres.unshift(statusStr);
        return new Comic({
            id: this.extractPath(item.url),
            title: item.name || "",
            subTitle: item.author && item.author !== "未知" ? item.author : "",
            cover: item.image ? this.resolveUrl(item.image) : "",
            tags: genres,
        });
    }

    async fetchJson(url) {
        const res = await Network.get(url, {
            ...this.headers,
            "X-Requested-With": "XMLHttpRequest",
        });
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return JSON.parse(res.body);
    }

    async fetchHtml(url) {
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return new HtmlDocument(res.body);
    }

    async loadCategoryListing(page, area = "", theme = "", state = "", order = "views") {
        if (order && order.startsWith("ranking/type")) {
            if (page > 1) return { comics: [], maxPage: 1 };
            const doc = await this.fetchHtml(`${this.baseUrl}/${order}`);
            try {
                const comics = [];
                const seen = new Set();
                for (const el of doc.querySelectorAll(".rank-line .manga-line")) {
                    const link = el.querySelector("h3 a");
                    if (!link) continue;
                    const id = this.extractPath(link.attributes["href"]);
                    if (!id || seen.has(id)) continue;
                    seen.add(id);
                    const img = el.querySelector("img");
                    comics.push(new Comic({
                        id,
                        title: link.text.trim(),
                        cover: img ? this.resolveUrl(img.attributes["src"]) : "",
                    }));
                }
                return { comics, maxPage: 1 };
            } finally {
                doc.dispose();
            }
        }

        const segs = ["category"];
        if (area) { segs.push("area", encodeURIComponent(area)); }
        if (theme) { segs.push("theme", encodeURIComponent(theme)); }
        if (state) { segs.push("state", encodeURIComponent(state)); }
        if (order) { segs.push("order", encodeURIComponent(order)); }
        segs.push("page", String(page));

        const listing = await this.fetchJson(`${this.baseUrl}/${segs.join("/")}?format=json`);
        const rows = Array.isArray(listing.rows) ? listing.rows : [];
        return {
            comics: rows.map((r) => this.parseListingDto(r)),
            maxPage: listing.has_more ? page + 1 : page,
        };
    }

    explore = [
        {
            title: "热门人气",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.loadCategoryListing(page, "", "", "", "views");
            },
        },
        {
            title: "更新时间",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.loadCategoryListing(page, "", "", "", "update");
            },
        },
    ]

    category = {
        title: "Manwame",
        parts: [
            {
                name: "排行榜",
                type: "fixed",
                categories: [
                    { label: "今日排行", target: { page: "category", attributes: { category: "今日排行", param: "rank:ranking/type/today" } } },
                    { label: "本周排行", target: { page: "category", attributes: { category: "本周排行", param: "rank:ranking/type/week" } } },
                    { label: "本月排行", target: { page: "category", attributes: { category: "本月排行", param: "rank:ranking/type/month" } } },
                    { label: "收藏排行", target: { page: "category", attributes: { category: "收藏排行", param: "rank:ranking/type/collects" } } },
                ],
            },
            {
                name: "地区",
                type: "fixed",
                categories: [
                    { label: "全部", target: { page: "category", attributes: { category: "全部", param: "area:" } } },
                    { label: "国内", target: { page: "category", attributes: { category: "国内", param: "area:guonei" } } },
                    { label: "日本", target: { page: "category", attributes: { category: "日本", param: "area:riben" } } },
                    { label: "韩国", target: { page: "category", attributes: { category: "韩国", param: "area:hanguo" } } },
                ],
            },
            {
                name: "进度",
                type: "fixed",
                categories: [
                    { label: "连载", target: { page: "category", attributes: { category: "连载", param: "state:lianzai" } } },
                    { label: "完结", target: { page: "category", attributes: { category: "完结", param: "state:wanjie" } } },
                ],
            },
            {
                name: "题材",
                type: "dynamic",
                loader: async () => {
                    const doc = await this.fetchHtml(`${this.baseUrl}/category`);
                    try {
                        const items = [];
                        for (const line of doc.querySelectorAll(".filter-line")) {
                            const labelSpan = line.children[0];
                            if (!labelSpan || !labelSpan.text.includes("题材")) continue;
                            for (const a of line.querySelectorAll("a")) {
                                const href = a.attributes["href"] || "";
                                if (!href.includes("/theme/")) continue;
                                const slug = href.replace(/\/+$/, "").split("/").pop();
                                const label = a.text.trim();
                                if (label && slug) {
                                    items.push({
                                        label,
                                        target: {
                                            page: "category",
                                            attributes: {
                                                category: label,
                                                param: `theme:${slug}`,
                                            },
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
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            if (param && param.startsWith("rank:")) {
                return await this.loadCategoryListing(page, "", "", "", param.slice(5));
            }
            let area = "";
            let theme = "";
            let state = "";
            if (param) {
                if (param.startsWith("area:")) area = param.slice(5);
                else if (param.startsWith("theme:")) theme = param.slice(6);
                else if (param.startsWith("state:")) state = param.slice(6);
            }
            const order = (options && options[0]) || "views";
            const optState = (options && options[1]) || "";
            if (!state && optState) state = optState;
            return await this.loadCategoryListing(page, area, theme, state, order);
        },
        optionList: [
            {
                label: "排序",
                options: ["views-热门人气", "update-更新时间"],
            },
            {
                label: "进度",
                options: ["-全部", "lianzai-连载", "wanjie-完结"],
            },
        ],
    }

    search = {
        load: async (keyword, options, page) => {
            const q = (keyword || "").trim();
            if (q) {
                const listing = await this.fetchJson(
                    `${this.baseUrl}/search?q=${encodeURIComponent(q)}&format=json&page=${page}`
                );
                const rows = Array.isArray(listing.rows) ? listing.rows : [];
                return {
                    comics: rows.map((r) => this.parseListingDto(r)),
                    maxPage: listing.has_more ? page + 1 : page,
                };
            }
            const area = (options && options[0]) || "";
            const state = (options && options[1]) || "";
            const order = (options && options[2]) || "views";
            return await this.loadCategoryListing(page, area, "", state, order);
        },
        optionList: [
            { label: "地区", options: ["-全部", "guonei-国内", "riben-日本", "hanguo-韩国"] },
            { label: "进度", options: ["-全部", "lianzai-连载", "wanjie-完结"] },
            {
                label: "排序",
                options: [
                    "views-热门人气",
                    "update-更新时间",
                    "ranking/type/today-今日排行",
                    "ranking/type/week-本周排行",
                    "ranking/type/month-本月排行",
                    "ranking/type/collects-收藏排行",
                ],
            },
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const path = String(id).startsWith("/") ? id : `/book/${id}`;
            const url = `${this.baseUrl}${path}`;
            const doc = await this.fetchHtml(url);
            try {
                const profile = doc.querySelector(".comic-profile");
                if (!profile) {
                    throw "无法解析漫画详情页";
                }
                const titleEl = profile.querySelector("h1");
                const title = titleEl ? titleEl.text.trim() : "";
                const coverEl = profile.querySelector(".profile-cover img");
                const cover = coverEl ? this.resolveUrl(coverEl.attributes["src"]) : "";

                const infoField = (label) => {
                    for (const p of profile.querySelectorAll("p")) {
                        const t = p.text.trim();
                        if (t.startsWith(`${label}：`)) {
                            const v = t.slice(label.length + 1).trim();
                            return v || null;
                        }
                    }
                    return null;
                };

                const author = infoField("作者");
                const cleanAuthor = author && author !== "未知" ? author : null;
                const area = infoField("地区");
                const statusText = infoField("状态");
                const updateTime = infoField("更新") || undefined;

                const themeTags = doc.querySelectorAll(".tag-strip a").map((a) => a.text.trim()).filter(Boolean);
                const genres = area ? [area, ...themeTags] : themeTags;

                const descEl = doc.querySelector(".intro-text");
                const description = descEl ? descEl.text.trim() : "";

                const chapters = new Map();
                for (const a of doc.querySelectorAll("[data-chapter-list] a")) {
                    const href = a.attributes["href"];
                    if (href) {
                        chapters.set(this.extractPath(href), a.text.trim());
                    }
                }

                const tags = {};
                if (cleanAuthor) tags["作者"] = [cleanAuthor];
                if (statusText) tags["状态"] = [statusText];
                if (genres.length > 0) tags["题材"] = genres;

                return new ComicDetails({
                    title,
                    subtitle: cleanAuthor || undefined,
                    cover,
                    description,
                    tags,
                    chapters,
                    updateTime,
                    url,
                });
            } finally {
                doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            const url = this.resolveUrl(epId);
            const res = await Network.get(url, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            const m = res.body.match(/params\s*=\s*'([^']+)'/);
            if (!m) {
                throw "未找到加密章节参数";
            }
            const b64Str = JSON.parse(`"${m[1]}"`);
            const raw = new Uint8Array(Convert.decodeBase64(b64Str));
            if (raw.length <= 16) {
                throw "加密章节数据长度不足";
            }
            const iv = raw.slice(0, 16).buffer;
            const ct = raw.slice(16).buffer;
            const key = Convert.encodeUtf8(Manwame.PARAMS_KEY);
            const dec = Convert.decryptAesCbc(ct, key, iv);
            if (!dec) {
                throw "章节数据 AES-CBC 解密失败";
            }
            const unpadded = this.stripPkcs7Padding(dec);
            const data = JSON.parse(Convert.decodeUtf8(unpadded));
            const images = Array.isArray(data.chapter_images)
                ? data.chapter_images.map((u) => this.resolveUrl(u))
                : [];
            return { images };
        },

        onImageLoad: (url, comicId, epId) => {
            return { headers: this.headers };
        },

        onThumbnailLoad: (url) => {
            return { headers: this.headers };
        },

        link: {
            domains: ["manwame.com"],
            linkToId: (url) => {
                const m = String(url).match(/(\/book\/[^/?#]+)/i);
                return m ? m[1] : null;
            },
        },
    }
}
