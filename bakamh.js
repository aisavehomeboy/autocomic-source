/** @type {import('./_venera_.js')} */
class Bakamh extends ComicSource {
    name = "巴卡漫画"

    key = "bakamh"

    version = "1.0.0"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/bakamh.js"

    static defaultBaseUrl = "https://miwumh.com"

    get baseUrl() {
        let domain = this.loadSetting("domain");
        if (typeof domain === "string" && domain.trim()) {
            let trimmed = domain.trim().replace(/\/+$/, "");
            if (!/^https?:\/\//i.test(trimmed)) {
                trimmed = "https://" + trimmed;
            }
            return trimmed;
        }
        return Bakamh.defaultBaseUrl;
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

    extractComicId(href) {
        const path = this.extractPath(href).replace(/\/+$/, "");
        const parts = path.split("/").filter(Boolean);
        if (parts.length >= 2 && (parts[0] === "manhwa" || parts[0] === "manga")) {
            return parts[1].toLowerCase();
        }
        return path.toLowerCase();
    }

    getSrcSetImage(srcset) {
        if (!srcset) return "";
        let bestUrl = "";
        let bestScore = -1;
        const candidates = String(srcset).split(",");
        for (const item of candidates) {
            const parts = item.trim().split(/\s+/);
            if (!parts[0] || !/^https?:\/\//i.test(parts[0])) continue;
            let score = 0;
            if (parts[1]) {
                const m = parts[1].match(/^(\d+(?:\.\d+)?)[wx]$/);
                if (m) score = parseFloat(m[1]);
            }
            if (score > bestScore) {
                bestScore = score;
                bestUrl = parts[0];
            }
        }
        return bestUrl;
    }

    imageFromElement(el) {
        if (!el) return "";
        const attrs = el.attributes || {};
        const candidates = [
            attrs["data-src"],
            attrs["data-lazy-src"],
            attrs["data-lzl-src"],
            attrs["data-cfsrc"],
            attrs["data-manga-src"],
            attrs["srcset"] ? this.getSrcSetImage(attrs["srcset"]) : "",
            attrs["src"],
        ];
        for (const c of candidates) {
            if (c && String(c).trim()) {
                return this.resolveUrl(c);
            }
        }
        return "";
    }

    async fetchHtml(url) {
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return new HtmlDocument(res.body);
    }

    parseArchive(doc) {
        const items = doc.querySelectorAll("article.mkjp-sr__item");
        const fallbackItems = items.length > 0 ? items : doc.querySelectorAll("div.page-item-detail, .manga__item, .c-tabs-item__content");
        const comics = [];
        for (const item of fallbackItems) {
            const link = item.querySelector(".mkjp-sr__title a") || item.querySelector(".post-title a");
            if (!link) continue;
            const href = link.attributes["href"];
            if (!href) continue;
            const id = this.extractComicId(href);
            const title = link.text.trim();
            const img = item.querySelector("img");
            const cover = this.imageFromElement(img);
            comics.push(new Comic({ id, title, cover }));
        }
        const hasNext = Boolean(doc.querySelector("div.nav-previous, a.nextpostslink, #navigation-ajax"));
        return { comics, hasNext };
    }

    mapSortValue(val) {
        if (val === "newmanga") return "new-manga";
        return val || "";
    }

    mapStatusValue(val) {
        if (val === "ongoing") return "on-going";
        if (val === "onhold") return "on-hold";
        return val || "";
    }

    async loadArchivePage(page, order, path = "/manhwa/", query = "") {
        let url = `${this.baseUrl}${path}`;
        if (page > 1) {
            url = url.replace(/\/+$/, "") + `/page/${page}/`;
        }
        const params = [];
        if (order) params.push(`m_orderby=${encodeURIComponent(order)}`);
        if (query) params.push(`s=${encodeURIComponent(query)}`);
        if (params.length > 0) {
            url += `?${params.join("&")}`;
        }
        const doc = await this.fetchHtml(url);
        try {
            const { comics, hasNext } = this.parseArchive(doc);
            return {
                comics,
                maxPage: hasNext ? page + 1 : page,
            };
        } finally {
            doc.dispose();
        }
    }

    evpBytesToKey(passwordBytes, saltBytes) {
        const pass = new Uint8Array(passwordBytes);
        const salt = new Uint8Array(saltBytes);
        const chunks = [];
        let total = 0;
        let prev = new Uint8Array(0);
        while (total < 48) {
            const input = new Uint8Array(prev.length + pass.length + salt.length);
            input.set(prev, 0);
            input.set(pass, prev.length);
            input.set(salt, prev.length + pass.length);
            prev = new Uint8Array(Convert.md5(input.buffer));
            chunks.push(prev);
            total += prev.length;
        }
        const out = new Uint8Array(48);
        let offset = 0;
        for (const chunk of chunks) {
            const len = Math.min(chunk.length, 48 - offset);
            out.set(chunk.subarray(0, len), offset);
            offset += len;
        }
        return {
            key: out.slice(0, 32).buffer,
            iv: out.slice(32, 48).buffer,
        };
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

    hexToBytes(hex) {
        const clean = hex.trim();
        const out = new Uint8Array(clean.length / 2);
        for (let i = 0; i < out.length; i++) {
            out[i] = parseInt(clean.substr(i * 2, 2), 16);
        }
        return out.buffer;
    }

    explore = [
        {
            title: "热门漫画",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.loadArchivePage(page, "views");
            },
        },
        {
            title: "最新更新",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.loadArchivePage(page, "latest");
            },
        },
    ]

    category = {
        title: "巴卡漫画",
        parts: [
            {
                name: "排序",
                type: "fixed",
                categories: [
                    { label: "浏览最多", target: { page: "category", attributes: { category: "浏览最多", param: "sort:views" } } },
                    { label: "最近更新", target: { page: "category", attributes: { category: "最近更新", param: "sort:latest" } } },
                    { label: "评分最高", target: { page: "category", attributes: { category: "评分最高", param: "sort:rating" } } },
                    { label: "新上架", target: { page: "category", attributes: { category: "新上架", param: "sort:new-manga" } } },
                ],
            },
            {
                name: "分类",
                type: "dynamic",
                loader: async () => {
                    const doc = await this.fetchHtml(`${this.baseUrl}/?s=&post_type=wp-manga`);
                    try {
                        const inputs = doc.querySelectorAll("input[name='genre[]']");
                        const items = [];
                        for (const input of inputs) {
                            const slug = input.attributes["value"];
                            const labelEl = input.nextElementSibling;
                            const label = labelEl ? labelEl.text.trim() : slug;
                            if (slug && label) {
                                items.push({
                                    label,
                                    target: {
                                        page: "category",
                                        attributes: {
                                            category: label,
                                            param: `genre:${slug}`,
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
            const sort = this.mapSortValue(options && options[0]);
            if (param && param.startsWith("sort:")) {
                const sortKey = param.slice("sort:".length);
                return await this.loadArchivePage(page, sortKey);
            }
            const slug = param && param.startsWith("genre:") ? param.slice("genre:".length) : (param || "");
            if (slug) {
                return await this.loadArchivePage(page, sort, `/genre/${slug}/`);
            }
            return await this.loadArchivePage(page, sort);
        },
        optionList: [
            {
                label: "排序",
                options: [
                    "latest-最近更新",
                    "views-浏览最多",
                    "rating-评分",
                    "newmanga-新上架",
                ],
            },
        ],
    }

    search = {
        load: async (keyword, options, page) => {
            const sort = this.mapSortValue(options && options[0]);
            const status = this.mapStatusValue(options && options[1]);
            const q = (keyword || "").trim();
            let url = `${this.baseUrl}/`;
            if (page > 1) {
                url += `page/${page}/`;
            }
            const params = [
                `s=${encodeURIComponent(q)}`,
                "post_type=wp-manga",
            ];
            if (status) params.push(`status[]=${encodeURIComponent(status)}`);
            if (sort) params.push(`m_orderby=${encodeURIComponent(sort)}`);
            url += `?${params.join("&")}`;

            const doc = await this.fetchHtml(url);
            try {
                const { comics, hasNext } = this.parseArchive(doc);
                return {
                    comics,
                    maxPage: hasNext ? page + 1 : page,
                };
            } finally {
                doc.dispose();
            }
        },
        optionList: [
            {
                label: "排序",
                options: [
                    "-相关性",
                    "latest-最近更新",
                    "rating-评分",
                    "views-浏览最多",
                    "newmanga-新上架",
                ],
            },
            {
                label: "状态",
                options: [
                    "-全部",
                    "ongoing-连载中",
                    "end-完结",
                    "canceled-停刊",
                    "onhold-休刊",
                    "upcoming-即将推出",
                ],
            },
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const cleanId = String(id).trim().toLowerCase();
            const path = cleanId.startsWith("/") ? cleanId : `/manhwa/${cleanId}/`;
            const url = `${this.baseUrl}${path}`;
            const doc = await this.fetchHtml(url);
            try {
                const titleEl = doc.querySelector("h1.mkjp-mh__title") || doc.querySelector("div.post-title h1, div.post-title h3, #manga-title > h1");
                const title = titleEl ? titleEl.text.trim() : cleanId;
                const altEl = doc.querySelector(".mkjp-mh__alt");
                const altText = altEl ? altEl.text.trim() : "";

                const coverEl = doc.querySelector(".mkjp-mh__cover img") || doc.querySelector("div.summary_image img");
                const cover = this.imageFromElement(coverEl);

                const authors = doc.querySelectorAll(".mkjp-mh__by a, div.author-content > a, div.manga-authors > a")
                    .map((el) => el.text.trim())
                    .filter((t) => t && !/updating|atualizando/i.test(t));

                const statusEl = doc.querySelector(".mkjp-mh__badge") || doc.querySelector("div.summary-content");
                const statusText = statusEl ? statusEl.text.trim() : "";

                const genres = doc.querySelectorAll(".mkjp-mh__genres a, div.genres-content a")
                    .map((el) => el.text.trim())
                    .filter(Boolean);
                const tagsList = doc.querySelectorAll("div.tags-content a")
                    .map((el) => el.text.trim())
                    .filter(Boolean);

                const descEl = doc.querySelector(".mkjp-summary__text") || doc.querySelector("div.description-summary div.summary__content");
                let description = "";
                if (descEl) {
                    const pEls = descEl.querySelectorAll("p");
                    if (pEls.length > 0) {
                        description = pEls.map((p) => p.text.trim()).filter(Boolean).join("\n\n");
                    } else {
                        description = descEl.text.trim();
                    }
                }
                if (altText && altText !== title && !/updating/i.test(altText)) {
                    description = (description ? description + "\n\n" : "") + `别名：${altText}`;
                }

                const chaptersList = [];
                const chapItems = doc.querySelectorAll("ul.version-chap > li");
                const fallbackItems = chapItems.length > 0 ? chapItems : doc.querySelectorAll("li.wp-manga-chapter");
                for (const li of fallbackItems) {
                    const links = li.querySelectorAll("a");
                    let chosen = null;
                    for (const a of links) {
                        if (!a.querySelector("img")) {
                            chosen = a;
                            break;
                        }
                    }
                    if (!chosen) continue;
                    const href = (chosen.attributes["href"] || "").trim();
                    if (!href || href.startsWith("#") || href.startsWith("javascript:")) continue;
                    const chapPath = this.extractPath(href);
                    const chapTitle = chosen.text.trim();
                    if (chapPath) {
                        chaptersList.push([chapPath, chapTitle || chapPath]);
                    }
                }
                chaptersList.reverse();
                const chapters = new Map(chaptersList);

                const tags = {};
                if (authors.length > 0) tags["作者"] = authors;
                if (statusText) tags["状态"] = [statusText];
                const mergedGenres = [...new Set([...genres, ...tagsList])];
                if (mergedGenres.length > 0) tags["分类"] = mergedGenres;

                return new ComicDetails({
                    title,
                    subtitle: authors.join(", ") || undefined,
                    cover,
                    description,
                    tags,
                    chapters,
                    url,
                });
            } finally {
                doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            let chapterUrl = this.resolveUrl(epId);
            let doc = await this.fetchHtml(chapterUrl);
            try {
                if (doc.querySelector("#single-pager")) {
                    doc.dispose();
                    const sep = chapterUrl.includes("?") ? "&" : "?";
                    chapterUrl = `${chapterUrl}${sep}style=list`;
                    doc = await this.fetchHtml(chapterUrl);
                }

                const lockTitle = doc.querySelector(".mkjp-ea-lock__title");
                if (lockTitle) {
                    const needsLogin = Boolean(doc.querySelector(".mkjp-ea-lock [data-target='#form-login']"));
                    throw needsLogin ? "需在 WebView 中登录，账号有封禁风险" : lockTitle.text.trim();
                }
                const warning = doc.querySelector(".mkjp-tool-warning");
                if (warning) {
                    throw warning.text.trim();
                }

                const protector = doc.querySelector("#chapter-protector-data");
                if (protector) {
                    const srcAttr = protector.attributes["src"] || "";
                    let scriptText = protector.innerHTML || protector.text || "";
                    if (srcAttr.startsWith("data:text/javascript;base64,")) {
                        const b64 = srcAttr.slice(srcAttr.indexOf(",") + 1);
                        scriptText = Convert.decodeUtf8(Convert.decodeBase64(b64));
                    }
                    const nonceMatch = scriptText.match(/wpmangaprotectornonce='([^']*)'/);
                    const dataMatch = scriptText.match(/chapter_data='([^']*)'/);
                    if (!nonceMatch || !dataMatch) {
                        throw "无法解析加密章节数据";
                    }
                    const password = nonceMatch[1];
                    const encryptedJson = dataMatch[1].replace(/\\\//g, "/");
                    const parsedData = JSON.parse(encryptedJson);
                    const saltBuf = this.hexToBytes(parsedData.s);
                    const passBuf = Convert.encodeUtf8(password);
                    const { key, iv } = this.evpBytesToKey(passBuf, saltBuf);
                    const cipherBuf = Convert.decodeBase64(parsedData.ct);
                    const decryptedRaw = Convert.decryptAesCbc(cipherBuf, key, iv);
                    if (!decryptedRaw) {
                        throw "章节内容解密失败";
                    }
                    const unpadded = this.stripPkcs7Padding(decryptedRaw);
                    const decodedStr = Convert.decodeUtf8(unpadded);
                    let inner = JSON.parse(decodedStr);
                    if (typeof inner === "string") {
                        inner = JSON.parse(inner);
                    }
                    if (!Array.isArray(inner)) {
                        throw "解密后的图片列表格式无效";
                    }
                    return { images: inner.map((u) => this.resolveUrl(u)) };
                }

                const images = [];
                const seen = new Set();
                const containers = doc.querySelectorAll("div.page-break, li.blocks-gallery-item, .reading-content .text-left");
                for (const el of containers) {
                    if (el.classNames && el.classNames.includes("text-left") && el.querySelector(".blocks-gallery-item")) {
                        continue;
                    }
                    const img = el.querySelector("img");
                    const imgUrl = this.imageFromElement(img);
                    if (imgUrl && !seen.has(imgUrl)) {
                        seen.add(imgUrl);
                        images.push(imgUrl);
                    }
                }
                if (images.length === 0 && doc.querySelector(".content-blocked.login-required")) {
                    throw "此章节需要登录账号后才能阅读";
                }
                return { images };
            } finally {
                doc.dispose();
            }
        },

        onImageLoad: (url, comicId, epId) => {
            return {
                headers: {
                    ...this.headers,
                    "Referer": epId ? this.resolveUrl(epId) : `${this.baseUrl}/`,
                },
            };
        },

        onThumbnailLoad: (url) => {
            return {
                headers: this.headers,
            };
        },

        link: {
            domains: ["miwumh.com"],
            linkToId: (url) => {
                const m = String(url).match(/\/manhwa\/([^/?#]+)/i);
                return m ? m[1].toLowerCase() : null;
            },
        },
    }

    settings = {
        domain: {
            title: "站点域名",
            type: "input",
            default: Bakamh.defaultBaseUrl,
        },
    }
}
