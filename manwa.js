/** @type {import('./_venera_.js')} */
class Manwa extends ComicSource {
    name = "漫蛙"

    key = "manwa"

    version = "1.0.1"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/manwa.js"

    recommendedPlatforms = ["android", "desktop", "cli"]

    webNote = "漫蛙全站及镜像在部分网络出口下会被 stgw 网关 302 重定向至 Google，且章节图片需 AES-CBC 解密并校验 Referer；推荐使用 Android、桌面端或 CLI 配合可用网络节点访问。"

    static defaultBaseUrl = "https://manwa.me"
    static MIRROR_DISCOVERY_URL = "https://fuwbp.cc/mw666"
    static FALLBACK_MIRRORS = [
        "https://manwauv.cc",
        "https://manwaur.cc",
        "https://manwaut.cc",
        "https://manwauw.cc",
    ]
    static IMAGE_AES_KEY = "my2ecret782ecret"

    _cachedImgHost = ""

    get baseUrl() {
        let domain = this.loadSetting("domain");
        if (typeof domain === "string" && domain.trim()) {
            let trimmed = domain.trim().replace(/\/+$/, "");
            if (!/^https?:\/\//i.test(trimmed)) {
                trimmed = "https://" + trimmed;
            }
            return trimmed;
        }
        const discovered = this.loadData("discovered_domain");
        if (typeof discovered === "string" && discovered) {
            return discovered;
        }
        return Manwa.defaultBaseUrl;
    }

    get imageHostParam() {
        return this.loadSetting("imageHost") || "";
    }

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

    _isGoogleRedirectHtml(body) {
        if (!body) return false;
        const s = String(body);
        return (
            s.includes("<title>Google</title>") ||
            s.includes("consent.google.com") ||
            (s.includes("schema.org/WebPage") && s.toLowerCase().includes("google"))
        );
    }

    _isGoogleRedirectResponse(res) {
        if (!res) return false;
        const finalUrl = String(res.finalUrl || res.url || "").toLowerCase();
        if (/^https?:\/\/([^/]+\.)?google\.[a-z.]+(\/|$|\?)/i.test(finalUrl)) {
            return true;
        }
        const headers = res.headers || {};
        for (const k of Object.keys(headers)) {
            if (String(k).toLowerCase() === "location") {
                const loc = String(headers[k] || "").toLowerCase();
                if (/google\.[a-z.]+/i.test(loc)) return true;
            }
        }
        return this._isGoogleRedirectHtml(res.body);
    }

    async _request(url, extraHeaders) {
        const headers = extraHeaders ? { ...this.headers, ...extraHeaders } : this.headers;
        let res;
        try {
            res = await Network.get(url, headers);
        } catch (err) {
            if (String(err || "").toLowerCase().includes("google")) {
                throw "当前网络出口被腾讯网关重定向至 Google，请更换代理/网络节点或在源设置尝试刷新镜像域名";
            }
            throw err;
        }
        if (this._isGoogleRedirectResponse(res)) {
            throw "当前网络出口被腾讯网关重定向至 Google，请更换代理/网络节点或在源设置尝试刷新镜像域名";
        }
        if (res.status >= 300 && res.status < 400) {
            throw `当前网络出口可能被网关重定向（HTTP ${res.status}），请更换代理/网络节点或在源设置尝试刷新镜像域名`;
        }
        if (res.status !== 200) {
            throw `HTTP ${res.status} 请求失败 (${url})`;
        }
        return res;
    }

    async fetchHtml(url) {
        const res = await this._request(url);
        return new HtmlDocument(res.body);
    }

    async fetchJson(url) {
        const res = await this._request(url, {
            "X-Requested-With": "XMLHttpRequest",
        });
        try {
            return JSON.parse(res.body);
        } catch (_) {
            throw "站点返回了非 JSON 数据（可能被网关重定向或拦截），请更换代理/网络节点或在源设置尝试刷新镜像域名";
        }
    }

    async refreshLiveDomain(showMessage) {
        let candidates = Manwa.FALLBACK_MIRRORS.slice();
        try {
            const res = await Network.get(Manwa.MIRROR_DISCOVERY_URL, {
                "User-Agent": this.headers["User-Agent"],
            });
            if (res.status === 200 && res.body) {
                const m = /['"](WyJodHRw[A-Za-z0-9+/=]+)['"]/.exec(res.body);
                if (m) {
                    const decoded = Convert.decodeUtf8(Convert.decodeBase64(m[1]));
                    const parsed = JSON.parse(decoded);
                    if (Array.isArray(parsed)) {
                        const discovered = parsed
                            .map((u) => String(u || "").trim().replace(/\/+$/, ""))
                            .filter(Boolean);
                        if (discovered.length > 0) {
                            const merged = [...discovered];
                            for (const fb of Manwa.FALLBACK_MIRRORS) {
                                if (!merged.includes(fb)) merged.push(fb);
                            }
                            candidates = merged;
                        }
                    }
                }
            }
        } catch (_) {
            // keep static fallback mirrors
        }
        for (const candidate of candidates) {
            try {
                const checkRes = await Network.get(`${candidate}/rank`, this.headers);
                if (checkRes.status === 200 && checkRes.body && !this._isGoogleRedirectResponse(checkRes)) {
                    this.saveData("discovered_domain", candidate);
                    if (showMessage) UI.showMessage(`已更新可用域名：${candidate}`);
                    return candidate;
                }
            } catch (_) {
                // try next
            }
        }
        if (showMessage) UI.showMessage("当前网络出口被腾讯网关重定向至 Google，或镜像均无法直连，请更换代理/网络节点后重试");
        return null;
    }

    hasNextPagination(doc) {
        const items = doc.querySelectorAll("ul.pagination2 > li");
        if (items.length === 0) return false;
        return items[items.length - 1].text.trim() === "下一页";
    }

    parseBookList(doc, page) {
        const comics = [];
        for (const li of doc.querySelectorAll("ul.manga-list-2 > li")) {
            const titleEl = li.querySelector("p.manga-list-2-title");
            const linkEl = li.querySelector("a");
            if (!titleEl || !linkEl) continue;
            const img = li.querySelector("img");
            const cover = img ? this.resolveUrl(img.attributes["src"] || img.attributes["data-original"]) : "";
            comics.push(new Comic({
                id: this.extractPath(linkEl.attributes["href"]),
                title: titleEl.text.trim(),
                cover,
            }));
        }
        return {
            comics,
            maxPage: this.hasNextPagination(doc) ? page + 1 : page,
        };
    }

    parseSearchList(doc, page) {
        const comics = [];
        for (const li of doc.querySelectorAll("ul.book-list > li")) {
            const titleEl = li.querySelector("p.book-list-info-title");
            const linkEl = li.querySelector("a");
            if (!titleEl || !linkEl) continue;
            const img = li.querySelector("img");
            const cover = img ? this.resolveUrl(img.attributes["data-original"] || img.attributes["src"]) : "";
            comics.push(new Comic({
                id: this.extractPath(linkEl.attributes["href"]),
                title: titleEl.text.trim(),
                cover,
            }));
        }
        return {
            comics,
            maxPage: this.hasNextPagination(doc) ? page + 1 : page,
        };
    }

    mapNegativeVal(val) {
        if (val === "neg1") return "-1";
        return val || "";
    }

    saveImageHosts(doc) {
        const hosts = [];
        for (const a of doc.querySelectorAll(".img-hosts > a")) {
            const name = a.text.trim();
            const param = a.attributes["href"] || "";
            if (name) hosts.push({ name, param });
        }
        if (hosts.length > 0) {
            this.saveData("image_hosts", [{ name: "None", param: "" }, ...hosts]);
        }
    }

    explore = [
        {
            title: "排行榜",
            type: "multiPageComicList",
            load: async (page) => {
                if (page > 1) return { comics: [], maxPage: 1 };
                const doc = await this.fetchHtml(`${this.baseUrl}/rank`);
                try {
                    const comics = [];
                    for (const el of doc.querySelectorAll("#rankList_2 > a")) {
                        const title = el.attributes["title"] || el.text.trim();
                        const href = el.attributes["href"];
                        if (!href) continue;
                        const img = el.querySelector("img");
                        const cover = img ? this.resolveUrl(img.attributes["data-original"] || img.attributes["src"]) : "";
                        comics.push(new Comic({
                            id: this.extractPath(href),
                            title,
                            cover,
                        }));
                    }
                    return { comics, maxPage: 1 };
                } finally {
                    doc.dispose();
                }
            },
        },
        {
            title: "最新更新",
            type: "multiPageComicList",
            load: async (page) => {
                const offset = (page - 1) * 15;
                const data = await this.fetchJson(`${this.baseUrl}/getUpdate?page=${offset}&date=`);
                if (!this._cachedImgHost) {
                    const doc = await this.fetchHtml(`${this.baseUrl}/update${this.imageHostParam}`);
                    try {
                        const imgEl = doc.querySelector(".manga-list-2-cover-img");
                        const rawSrc = imgEl ? (imgEl.attributes[":src"] || "") : "";
                        if (rawSrc.length > 1) {
                            const afterDrop = rawSrc.slice(1);
                            const q = afterDrop.indexOf("'");
                            this._cachedImgHost = q !== -1 ? afterDrop.slice(0, q) : "";
                        }
                    } finally {
                        doc.dispose();
                    }
                }
                const books = Array.isArray(data.books) ? data.books : [];
                const total = Number(data.total || 0);
                const comics = books.map((b) => new Comic({
                    id: `/book/${b.id}`,
                    title: b.book_name || "",
                    cover: this._cachedImgHost + (b.cover_url || ""),
                }));
                return {
                    comics,
                    maxPage: total > offset + 15 ? page + 1 : page,
                };
            },
        },
    ]

    category = {
        title: "漫蛙",
        parts: [
            {
                name: "状态",
                type: "fixed",
                categories: [
                    { label: "全部", target: { page: "category", attributes: { category: "全部", param: "end:" } } },
                    { label: "连载中", target: { page: "category", attributes: { category: "连载中", param: "end:2" } } },
                    { label: "完结", target: { page: "category", attributes: { category: "完结", param: "end:1" } } },
                ],
            },
            {
                name: "类型",
                type: "fixed",
                categories: [
                    { label: "一般向", target: { page: "category", attributes: { category: "一般向", param: "gender:2" } } },
                    { label: "BL向", target: { page: "category", attributes: { category: "BL向", param: "gender:0" } } },
                    { label: "禁漫", target: { page: "category", attributes: { category: "禁漫", param: "gender:1" } } },
                    { label: "TL向", target: { page: "category", attributes: { category: "TL向", param: "gender:3" } } },
                    { label: "GL向", target: { page: "category", attributes: { category: "GL向", param: "gender:4" } } },
                ],
            },
            {
                name: "地区",
                type: "fixed",
                categories: [
                    { label: "韩国", target: { page: "category", attributes: { category: "韩国", param: "area:2" } } },
                    { label: "日漫", target: { page: "category", attributes: { category: "日漫", param: "area:3" } } },
                    { label: "国漫", target: { page: "category", attributes: { category: "国漫", param: "area:4" } } },
                    { label: "台漫", target: { page: "category", attributes: { category: "台漫", param: "area:5" } } },
                    { label: "其他", target: { page: "category", attributes: { category: "其他", param: "area:6" } } },
                ],
            },
            {
                name: "标签",
                type: "dynamic",
                loader: async () => {
                    const doc = await this.fetchHtml(`${this.baseUrl}/booklist`);
                    try {
                        const items = [];
                        for (const a of doc.querySelectorAll("div.manga-filter-row.tags > a")) {
                            const label = a.text.trim();
                            const val = a.attributes["data-val"] || "";
                            if (label && val) {
                                items.push({
                                    label,
                                    target: {
                                        page: "category",
                                        attributes: {
                                            category: label,
                                            param: `tag:${val}`,
                                        },
                                    },
                                });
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
            let end = "";
            let gender = "-1";
            let area = "";
            let tag = "";
            if (param) {
                if (param.startsWith("end:")) end = param.slice(4);
                else if (param.startsWith("gender:")) gender = param.slice(7);
                else if (param.startsWith("area:")) area = param.slice(5);
                else if (param.startsWith("tag:")) tag = param.slice(4);
            }
            const sort = this.mapNegativeVal((options && options[0]) || "neg1");
            const optEnd = (options && options[1]) || "";
            if (!end && optEnd) end = optEnd;

            const query = [
                `end=${encodeURIComponent(end)}`,
                `gender=${encodeURIComponent(gender)}`,
                `area=${encodeURIComponent(area)}`,
                `sort=${encodeURIComponent(sort)}`,
                `tag=${encodeURIComponent(tag)}`,
                page > 1 ? `page=${page}` : "",
            ].filter(Boolean).join("&");

            const doc = await this.fetchHtml(`${this.baseUrl}/booklist?${query}`);
            try {
                return this.parseBookList(doc, page);
            } finally {
                doc.dispose();
            }
        },
        optionList: [
            {
                label: "排序",
                options: ["neg1-最新", "0-最旧", "1-收藏", "2-新漫"],
            },
            {
                label: "状态",
                options: ["-全部", "2-连载中", "1-完结"],
            },
        ],
    }

    search = {
        load: async (keyword, options, page) => {
            const q = (keyword || "").trim();
            if (q && !q.includes("-")) {
                let url = `${this.baseUrl}/search?keyword=${encodeURIComponent(q)}`;
                if (page > 1) url += `&page=${page}`;
                const doc = await this.fetchHtml(url);
                try {
                    return this.parseSearchList(doc, page);
                } finally {
                    doc.dispose();
                }
            }
            const end = (options && options[0]) || "";
            const gender = this.mapNegativeVal((options && options[1]) || "neg1");
            const area = (options && options[2]) || "";
            const sort = this.mapNegativeVal((options && options[3]) || "neg1");
            const query = [
                `end=${encodeURIComponent(end)}`,
                `gender=${encodeURIComponent(gender)}`,
                `area=${encodeURIComponent(area)}`,
                `sort=${encodeURIComponent(sort)}`,
                page > 1 ? `page=${page}` : "",
            ].filter(Boolean).join("&");
            const doc = await this.fetchHtml(`${this.baseUrl}/booklist?${query}`);
            try {
                return this.parseBookList(doc, page);
            } finally {
                doc.dispose();
            }
        },
        optionList: [
            { label: "状态", options: ["-全部", "2-连载中", "1-完结"] },
            { label: "类型", options: ["neg1-全部", "2-一般向", "0-BL向", "1-禁漫", "3-TL向", "4-GL向"] },
            { label: "地区", options: ["-全部", "2-韩国", "3-日漫", "4-国漫", "5-台漫", "6-其他", "1-未分类"] },
            { label: "排序", options: ["neg1-最新", "0-最旧", "1-收藏", "2-新漫"] },
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const path = String(id).startsWith("/") ? id : `/book/${id}`;
            const url = `${this.baseUrl}${path}`;
            const doc = await this.fetchHtml(url);
            try {
                const titleEl = doc.querySelector(".detail-main-info-title");
                const title = titleEl ? titleEl.text.trim() : "";

                const coverEl = doc.querySelector("div.detail-main-cover > img");
                const cover = coverEl ? this.resolveUrl(coverEl.attributes["data-original"] || coverEl.attributes["src"]) : "";

                const authorEls = doc.querySelectorAll("p.detail-main-info-author > span.detail-main-info-value > a");
                const authors = authorEls.map((a) => a.text.trim()).filter(Boolean);

                let statusText = "";
                for (const p of doc.querySelectorAll("p.detail-main-info-author")) {
                    if (p.text.includes("更新状态")) {
                        const valEl = p.querySelector("span.detail-main-info-value");
                        statusText = valEl ? valEl.text.trim() : "";
                        break;
                    }
                }

                const genres = doc.querySelectorAll("div.detail-main-info-class > a.info-tag")
                    .map((el) => el.text.trim())
                    .filter(Boolean);

                const descEl = doc.querySelector("#detail > p.detail-desc");
                const description = descEl ? descEl.text.trim() : "";

                const chapters = new Map();
                for (const a of doc.querySelectorAll("ul#detail-list-select > li > a")) {
                    const href = a.attributes["href"];
                    if (href) {
                        chapters.set(this.extractPath(href), a.text.trim());
                    }
                }

                const updateEl = doc.querySelector(".detail-list-title-3");
                const updateTime = updateEl ? updateEl.text.split("更新")[0].trim() : undefined;

                const tags = {};
                if (authors.length > 0) tags["作者"] = authors;
                if (statusText) tags["状态"] = [statusText];
                if (genres.length > 0) tags["标签"] = genres;

                return new ComicDetails({
                    title,
                    subtitle: authors.join(", ") || undefined,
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
            let nextUrl = `${this.baseUrl}${epId}${this.imageHostParam}`;
            const images = [];
            while (nextUrl) {
                const doc = await this.fetchHtml(nextUrl);
                try {
                    this.saveImageHosts(doc);
                    for (const img of doc.querySelectorAll("#cp_img > div.img-content > img")) {
                        const src = img.attributes["data-r-src"] || img.attributes["src"];
                        if (src) images.push(this.resolveUrl(src));
                    }
                    let foundNext = null;
                    for (const a of doc.querySelectorAll(".chapter-page-nav a")) {
                        if (a.text.trim() === "下一页") {
                            const href = (a.attributes["href"] || "").trim();
                            if (href) foundNext = this.resolveUrl(href);
                            break;
                        }
                    }
                    nextUrl = foundNext && foundNext !== nextUrl ? foundNext : null;
                } finally {
                    doc.dispose();
                }
            }
            return { images };
        },

        onImageLoad: (url, comicId, epId) => {
            if (String(url).endsWith("?v=20220724")) {
                return {
                    headers: this.headers,
                    onResponse: (buffer) => {
                        // Manwa uses AES-128-CBC with key == iv == "my2ecret782ecret" and NoPadding
                        const key = Convert.encodeUtf8(Manwa.IMAGE_AES_KEY);
                        const decrypted = Convert.decryptAesCbc(buffer, key, key);
                        if (!decrypted) {
                            throw "漫蛙图片 AES-CBC 解密失败";
                        }
                        return decrypted;
                    },
                };
            }
            return { headers: this.headers };
        },

        onThumbnailLoad: (url) => {
            return { headers: this.headers };
        },

        link: {
            domains: ["manwa.me", "manwauv.cc", "manwaur.cc", "manwaut.cc", "manwauw.cc"],
            linkToId: (url) => {
                const m = String(url).match(/(\/book\/\d+)/i);
                return m ? m[1] : null;
            },
        },
    }

    settings = {
        domain: {
            title: "站点域名",
            type: "input",
            default: Manwa.defaultBaseUrl,
        },
        refreshDomain: {
            title: "检测可用镜像域名",
            type: "callback",
            buttonText: "检测更新",
            callback: () => this.refreshLiveDomain(true),
        },
        imageHost: {
            title: "图源参数",
            type: "input",
            default: "",
        },
        selectImageHost: {
            title: "选择已发现的图源",
            type: "callback",
            buttonText: "选择",
            callback: async () => {
                const hosts = this.loadData("image_hosts");
                if (!Array.isArray(hosts) || hosts.length === 0) {
                    UI.showMessage("请先打开任意章节以获取图源列表");
                    return;
                }
                const idx = await UI.showSelectDialog("选择图源", hosts.map((h) => `${h.name} (${h.param || "默认"})`));
                if (idx != null && hosts[idx]) {
                    UI.showMessage(`请将图源参数设置为：${hosts[idx].param || "(留空)"}`);
                }
            },
        },
    }
}
