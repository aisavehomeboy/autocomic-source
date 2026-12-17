/** @type {import('./_venera_.js')} */
class ManwaManhua extends ComicSource {
    name = "漫蛙漫画"

    key = "manwamanhua"

    version = "1.0.0"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/manwamanhua.js"

    static defaultBaseUrl = "https://www.manwacs.cc"
    static defaultRelay = "https://proxy.corsfix.com/?"
    static fallbackRelays = [
        "https://proxy.corsfix.com/?",
        "https://api.allorigins.win/raw?url=",
    ]
    static ADDRESS_PAGE = "https://mwmw.cc/"
    static IMAGE_KEY = "0B6666A0-BB59-1381-B746-a0E4C9AC"
    static SEARCH_PAGE_SIZE = 20
    static CATE_PAGE_SIZE = 36
    static IMAGE_PAGE_SIZE = 100
    static AREAS = { 2: "韩漫", 3: "日漫", 4: "国漫", 5: "台漫" }

    get baseUrl() {
        const custom = this.loadSetting("domain");
        if (typeof custom === "string" && custom.trim()) {
            let trimmed = custom.trim().replace(/\/+$/, "");
            if (!/^https?:\/\//i.test(trimmed)) {
                trimmed = "https://" + trimmed;
            }
            return trimmed;
        }
        const discovered = this.loadData("discovered_domain");
        if (typeof discovered === "string" && discovered) {
            return discovered;
        }
        return ManwaManhua.defaultBaseUrl;
    }

    get isWeb() {
        try {
            return APP.platform === "web";
        } catch (_) {
            return false;
        }
    }

    get webRelay() {
        try {
            const relay = this.loadSetting("webRelay");
            if (relay === undefined || relay === null) return ManwaManhua.defaultRelay;
            return String(relay).trim();
        } catch (_) {
            return ManwaManhua.defaultRelay;
        }
    }

    _relayTarget(relay, url) {
        if (!relay) return url;
        if (/[?&](url|quest|target|q)=$/.test(relay)) {
            return relay + encodeURIComponent(url);
        }
        return relay + url;
    }

    async _sendRequest(method, url, headers, body = null) {
        if (!this.isWeb) {
            return await Network.sendRequest(method, url, headers, body);
        }
        const relays = [];
        const configured = this.webRelay;
        if (configured) {
            relays.push(configured);
            for (const relay of ManwaManhua.fallbackRelays) {
                if (!relays.includes(relay)) relays.push(relay);
            }
        }
        let lastError = null;
        for (const relay of relays) {
            try {
                const res = await Network.sendRequest(method, this._relayTarget(relay, url), headers, body);
                if (res.status >= 200 && res.status < 400 && res.body) {
                    return res;
                }
                lastError = `HTTP ${res.status}`;
            } catch (e) {
                lastError = String(e);
            }
        }
        if (relays.length === 0) {
            return await Network.sendRequest(method, url, headers, body);
        }
        throw `Failed to load ${url} (Web): ${lastError || "network error"}`;
    }

    get headers() {
        const typeId = this.loadSetting("typeId") || "0";
        return {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Referer": `${this.baseUrl}/`,
            "Cookie": `typeId=${typeId}`,
        };
    }

    unescapeHtml(str) {
        if (!str) return "";
        const named = {
            amp: "&",
            lt: "<",
            gt: ">",
            quot: '"',
            apos: "'",
            nbsp: " ",
        };
        return String(str).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, entity) => {
            if (entity[0] === "#") {
                const code = entity[1] === "x" || entity[1] === "X"
                    ? parseInt(entity.slice(2), 16)
                    : parseInt(entity.slice(1), 10);
                return Number.isFinite(code) ? String.fromCodePoint(code) : m;
            }
            return named[entity] !== undefined ? named[entity] : m;
        });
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

    toAuthors(raw) {
        if (!raw) return "";
        return this.unescapeHtml(raw)
            .split(/[,，]/)
            .map((s) => s.trim())
            .filter(Boolean)
            .join(", ");
    }

    toTagList(raw) {
        if (!raw) return [];
        return this.unescapeHtml(raw)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
    }

    parseListingComic(id, title, cover, author, tagsStr) {
        return new Comic({
            id: String(id),
            title: this.unescapeHtml(title),
            subTitle: this.toAuthors(author),
            cover: this.resolveUrl(cover),
            tags: this.toTagList(tagsStr),
        });
    }

    async fetchJson(url, refererPath = "/") {
        const res = await this._sendRequest("GET", url, {
            ...this.headers,
            "X-Requested-With": "XMLHttpRequest",
            "Referer": `${this.baseUrl}${refererPath}`,
        });
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return JSON.parse(res.body);
    }

    async postJson(url, refererPath, bodyObj) {
        const res = await this._sendRequest(
            "POST",
            url,
            {
                ...this.headers,
                "X-Requested-With": "XMLHttpRequest",
                "Referer": `${this.baseUrl}${refererPath}`,
                "Content-Type": "application/json",
            },
            JSON.stringify(bodyObj)
        );
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return JSON.parse(res.body);
    }

    async fetchHtml(url) {
        const res = await this._sendRequest("GET", url, this.headers);
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return new HtmlDocument(res.body);
    }

    async refreshLiveDomain(showMessage) {
        const res = await this._sendRequest("GET", ManwaManhua.ADDRESS_PAGE, {
            "User-Agent": this.headers["User-Agent"],
        });
        if (res.status !== 200) {
            if (showMessage) UI.showMessage(`获取发布页失败: HTTP ${res.status}`);
            return null;
        }
        const re = /"(aHR0c[A-Za-z0-9+/=]+)"/g;
        const candidates = [];
        const seen = new Set();
        let m;
        while ((m = re.exec(res.body)) !== null) {
            try {
                const decoded = Convert.decodeUtf8(Convert.decodeBase64(m[1])).trim().replace(/\/+$/, "");
                if (decoded && !seen.has(decoded)) {
                    seen.add(decoded);
                    candidates.push(decoded);
                }
            } catch (_) {
                // ignore
            }
        }
        for (const candidate of candidates) {
            try {
                const checkRes = await this._sendRequest("GET", `${candidate}/check`, {
                    "User-Agent": this.headers["User-Agent"],
                    "Referer": ManwaManhua.ADDRESS_PAGE,
                });
                if (checkRes.status === 200 && checkRes.body && checkRes.body.includes("mw")) {
                    this.saveData("discovered_domain", candidate);
                    if (showMessage) UI.showMessage(`已更新可用域名：${candidate}`);
                    return candidate;
                }
            } catch (_) {
                // try next
            }
        }
        if (showMessage) UI.showMessage("未找到可用镜像域名");
        return null;
    }

    mapStatusOption(val) {
        if (val === "all" || val == null || val === "") return -1;
        return parseInt(val, 10);
    }

    async loadCatePage(page, sort, status = -1, day = 0, level = 0, areaId = 0, tagSlug = "") {
        const path = tagSlug ? `/api/cate/${encodeURIComponent(tagSlug)}` : "/api/cate";
        const res = await this.postJson(`${this.baseUrl}${path}`, "/cate/", {
            page: { page, pageSize: ManwaManhua.CATE_PAGE_SIZE },
            sort,
            comic: { status, day, level, areaId },
        });
        const data = res.data || {};
        const list = Array.isArray(data.list) ? data.list : [];
        const total = Number(data.total || 0);
        return {
            comics: list.map((item) => {
                const id = String(item.url || "").split("/").pop();
                return this.parseListingComic(id, item.title, item.pic, item.author, item.tags);
            }),
            maxPage: page * ManwaManhua.CATE_PAGE_SIZE < total ? page + 1 : page,
        };
    }

    explore = [
        {
            title: "热门漫画",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.loadCatePage(page, 3);
            },
        },
        {
            title: "最新更新",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.loadCatePage(page, 0);
            },
        },
    ]

    category = {
        title: "漫蛙漫画",
        parts: [
            {
                name: "地区",
                type: "fixed",
                categories: [
                    { label: "全部", target: { page: "category", attributes: { category: "全部", param: "area:0" } } },
                    { label: "韩国", target: { page: "category", attributes: { category: "韩国", param: "area:2" } } },
                    { label: "日漫", target: { page: "category", attributes: { category: "日漫", param: "area:3" } } },
                    { label: "国漫", target: { page: "category", attributes: { category: "国漫", param: "area:4" } } },
                    { label: "台漫", target: { page: "category", attributes: { category: "台漫", param: "area:5" } } },
                    { label: "其他", target: { page: "category", attributes: { category: "其他", param: "area:6" } } },
                ],
            },
            {
                name: "等级",
                type: "fixed",
                categories: [
                    { label: "普通", target: { page: "category", attributes: { category: "普通", param: "level:1" } } },
                    { label: "VIP無码", target: { page: "category", attributes: { category: "VIP無码", param: "level:2" } } },
                ],
            },
            {
                name: "标签",
                type: "dynamic",
                loader: async () => {
                    const doc = await this.fetchHtml(`${this.baseUrl}/cate/`);
                    try {
                        const items = [];
                        for (const a of doc.querySelectorAll(".ctag a")) {
                            const href = a.attributes["href"] || "";
                            const val = a.attributes["data-value"] || "";
                            if (!href.startsWith("/cate/") || !val) continue;
                            const slug = href.replace(/\/+$/, "").split("/").pop();
                            const label = a.text.trim();
                            if (label && slug) {
                                items.push({
                                    label,
                                    target: {
                                        page: "category",
                                        attributes: {
                                            category: label,
                                            param: `tag:${slug}`,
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
            const sort = parseInt((options && options[0]) || "0", 10);
            const status = this.mapStatusOption(options && options[1]);
            const day = parseInt((options && options[2]) || "0", 10);
            let areaId = 0;
            let level = 0;
            let tagSlug = "";
            if (param) {
                if (param.startsWith("area:")) areaId = parseInt(param.slice(5), 10) || 0;
                else if (param.startsWith("level:")) level = parseInt(param.slice(6), 10) || 0;
                else if (param.startsWith("tag:")) tagSlug = param.slice(4);
            }
            return await this.loadCatePage(page, sort, status, day, level, areaId, tagSlug);
        },
        optionList: [
            {
                label: "排序",
                options: ["0-更新", "1-新作", "3-热门"],
            },
            {
                label: "状态",
                options: ["all-全部", "0-连载中", "1-已完结"],
            },
            {
                label: "更新日",
                options: ["0-全部", "1-周一", "2-周二", "3-周三", "4-周四", "5-周五", "6-周六", "7-周日"],
            },
        ],
    }

    search = {
        load: async (keyword, options, page) => {
            const q = (keyword || "").trim();
            if (q) {
                const field = (options && options[0]) || "keyword";
                const url = `${this.baseUrl}/api/search?type=mh&page=${page}&pageSize=${ManwaManhua.SEARCH_PAGE_SIZE}&${encodeURIComponent(field)}=${encodeURIComponent(q)}`;
                const res = await this.fetchJson(url, "/search/");
                const data = res.data || {};
                const list = Array.isArray(data.list) ? data.list : [];
                const total = Number(data.total || 0);
                return {
                    comics: list.map((item) => this.parseListingComic(
                        item.id,
                        item.title,
                        item.cover || item.pic,
                        item.author,
                        item.tags
                    )),
                    maxPage: page * ManwaManhua.SEARCH_PAGE_SIZE < total ? page + 1 : page,
                };
            }
            const sort = parseInt((options && options[1]) || "3", 10);
            const status = this.mapStatusOption(options && options[2]);
            const areaId = parseInt((options && options[3]) || "0", 10);
            const level = parseInt((options && options[4]) || "0", 10);
            const day = parseInt((options && options[5]) || "0", 10);
            return await this.loadCatePage(page, sort, status, day, level, areaId, "");
        },
        optionList: [
            { label: "搜索范围", options: ["keyword-标题", "author-作者", "tags-标签"] },
            { label: "排序", options: ["3-热门", "0-更新", "1-新作"] },
            { label: "状态", options: ["all-全部", "0-连载中", "1-已完结"] },
            { label: "地区", options: ["0-全部", "2-韩国", "3-日漫", "4-国漫", "5-台漫", "6-其他", "1-未分类"] },
            { label: "等级", options: ["0-全部", "1-普通", "2-VIP無码"] },
            { label: "更新日", options: ["0-全部", "1-周一", "2-周二", "3-周三", "4-周四", "5-周五", "6-周六", "7-周日"] },
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const [detailRes, chapRes, recRes] = await Promise.all([
                this.fetchJson(`${this.baseUrl}/api/comic/${id}`, `/comic/${id}`),
                this.fetchJson(`${this.baseUrl}/api/comic/${id}/chapters`, `/comic/${id}`),
                this.fetchJson(`${this.baseUrl}/api/comic/${id}/recommends`, `/comic/${id}`).catch(() => []),
            ]);

            const d = detailRes.data || {};
            const title = this.unescapeHtml(d.title || "");
            const cover = this.resolveUrl(d.cover);
            const authorStr = this.toAuthors(d.author);
            const tagList = this.toTagList(d.tags);
            const areaTag = d.areaId != null ? ManwaManhua.AREAS[d.areaId] : null;
            const mergedTags = areaTag && !tagList.includes(areaTag) ? [areaTag, ...tagList] : tagList;
            const statusText = d.status === 1 ? "连载中" : (d.status === 0 ? "已完结" : "");

            let description = this.unescapeHtml(d.intro || "").replace(/\r\n/g, "\n").trim();
            if (d.alias) {
                const aliases = this.unescapeHtml(d.alias).split("、").map((s) => s.trim()).filter(Boolean);
                if (aliases.length > 0) {
                    description = (description ? description + "\n\n" : "") + `别名：${aliases.join("、")}`;
                }
            }

            let rawChapters = (chapRes.data && Array.isArray(chapRes.data.list)) ? chapRes.data.list.slice() : [];
            rawChapters.sort((a, b) => {
                if ((a.sortId || 0) !== (b.sortId || 0)) {
                    return (a.sortId || 0) - (b.sortId || 0);
                }
                return (a.id || 0) - (b.id || 0);
            });

            if (this.loadSetting("dedupeTaiwan")) {
                const nonTaiwanNames = new Set();
                for (const ch of rawChapters) {
                    const name = this.unescapeHtml(ch.title || "");
                    if (!name.includes("台版")) {
                        nonTaiwanNames.add(name);
                        nonTaiwanNames.add(name.replace(/\s*[(（][^)）]*[)）]$/, ""));
                    }
                }
                rawChapters = rawChapters.filter((ch) => {
                    const name = this.unescapeHtml(ch.title || "");
                    if (!name.includes("台版")) return true;
                    const stripped = name.replace(/\s*[(（][^)）]*台版[^)）]*[)）]/, "");
                    return !nonTaiwanNames.has(stripped);
                });
            }

            const chapters = new Map();
            for (const ch of rawChapters) {
                chapters.set(`/comic/${ch.comicId}/${ch.id}`, this.unescapeHtml(ch.title || ""));
            }

            const recommend = Array.isArray(recRes)
                ? recRes.map((r) => this.parseListingComic(r.id, r.title, r.cover || r.pic, r.author, r.tags))
                : [];

            const tags = {};
            if (authorStr) tags["作者"] = authorStr.split(", ");
            if (statusText) tags["状态"] = [statusText];
            if (mergedTags.length > 0) tags["标签"] = mergedTags;

            return new ComicDetails({
                title,
                subtitle: authorStr || undefined,
                cover,
                description,
                tags,
                chapters,
                recommend,
                url: `${this.baseUrl}/comic/${id}`,
            });
        },

        loadEp: async (comicId, epId) => {
            const chapSeg = String(epId).split("/").filter(Boolean).pop();
            const fetchImagePage = async (p) => {
                const url = `${this.baseUrl}/api/comic/image/${encodeURIComponent(chapSeg)}?page=${p}&page_size=${ManwaManhua.IMAGE_PAGE_SIZE}&image_source=`;
                const res = await this.fetchJson(url, epId);
                return res.data || {};
            };
            const first = await fetchImagePage(1);
            const totalPages = (first.pagination && first.pagination.total_pages) ? Number(first.pagination.total_pages) : 1;
            const pagesData = [first];
            if (totalPages > 1) {
                const restPromises = [];
                for (let p = 2; p <= totalPages; p++) {
                    restPromises.push(fetchImagePage(p));
                }
                const rest = await Promise.all(restPromises);
                for (const r of rest) pagesData.push(r);
            }
            const images = [];
            for (const data of pagesData) {
                if (!Array.isArray(data.images)) continue;
                for (const img of data.images) {
                    if (img && img.width !== -1 && img.url) {
                        images.push(this.resolveUrl(img.url));
                    }
                }
            }
            return { images };
        },

        onImageLoad: (url, comicId, epId) => {
            const pathMatch = String(url).match(/^https?:\/\/[^/]+([^?#]*)/i);
            const pathStr = pathMatch ? pathMatch[1] : String(url);
            if (pathStr.startsWith("/en_images/")) {
                return {
                    headers: this.headers,
                    onResponse: (buffer) => {
                        const bytes = new Uint8Array(buffer);
                        if (bytes.length <= 16) {
                            throw "加密图片数据长度不足";
                        }
                        const iv = bytes.slice(0, 16).buffer;
                        const ciphertext = bytes.slice(16).buffer;
                        const key = Convert.encodeUtf8(ManwaManhua.IMAGE_KEY);
                        const decrypted = Convert.decryptAesCbc(ciphertext, key, iv);
                        if (!decrypted) {
                            throw "漫蛙漫画图片 AES-CBC 解密失败";
                        }
                        return this.stripPkcs7Padding(decrypted);
                    },
                };
            }
            return { headers: this.headers };
        },

        onThumbnailLoad: (url) => {
            return { headers: this.headers };
        },

        link: {
            domains: [
                "www.manwacs.cc", "manwacs.cc", "manwamm.cc", "manwawz.cc", "manwahh.cc",
                "manwadz.cc", "manwads.cc", "manwabb.cc", "manwacn.cc", "manwarr.cc",
                "manwaxu.cc", "manwayy.cc", "manwazz.cc", "mwmwbu.cc", "mwmwff.cc",
            ],
            linkToId: (url) => {
                const m = String(url).match(/\/comic\/(\d+)/i);
                return m ? m[1] : null;
            },
        },
    }

    settings = {
        domain: {
            title: "自定义域名（留空使用自动发现或默认域名）",
            type: "input",
            default: "",
        },
        webRelay: {
            title: "Web CORS Relay",
            type: "input",
            validator: String.raw`^(|https?:\/\/\S+)$`,
            default: ManwaManhua.defaultRelay,
        },
        refreshDomain: {
            title: "从发布页检测可用域名",
            type: "callback",
            buttonText: "检测更新",
            callback: () => this.refreshLiveDomain(true),
        },
        typeId: {
            title: "内容频道",
            type: "select",
            options: [
                { value: "0", text: "全部" },
                { value: "1", text: "一般向" },
                { value: "2", text: "BL向" },
                { value: "3", text: "TL向" },
                { value: "5", text: "GL向" },
                { value: "4", text: "禁漫" },
            ],
            default: "0",
        },
        dedupeTaiwan: {
            title: "隐藏重复的台版章节",
            type: "switch",
            default: false,
        },
    }
}
