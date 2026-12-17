/** @type {import('./_venera_.js')} */
class Bakamh extends ComicSource {
    name = "巴卡漫画"

    key = "bakamh"

    version = "1.0.1"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/bakamh.js"

    static defaultBaseUrl = "https://miwumh.com"

    _fallbackCookieHeader = ""

    _readSetting(key, fallback) {
        try {
            const value = this.loadSetting(key);
            return value === undefined || value === null ? fallback : value;
        } catch (e) {
            return fallback;
        }
    }

    get isWeb() {
        try {
            return APP.platform === "web";
        } catch (e) {
            return false;
        }
    }

    get baseUrl() {
        let domain = this._readSetting("domain", "");
        if (typeof domain === "string" && domain.trim()) {
            let trimmed = domain.trim().replace(/\/+$/, "");
            if (!/^https?:\/\//i.test(trimmed)) {
                trimmed = "https://" + trimmed;
            }
            return trimmed;
        }
        return Bakamh.defaultBaseUrl;
    }

    get cookieDomain() {
        const host = this.baseUrl.replace(/^https?:\/\//i, "").split("/")[0].split(":")[0].toLowerCase();
        return host.startsWith("www.") ? `.${host.slice(4)}` : host;
    }

    _parseCookiePairs(rawCookie) {
        if (!rawCookie) return [];
        let raw = String(rawCookie).trim();
        if (!raw) return [];
        if (/^cookie\s*:/i.test(raw)) {
            raw = raw.replace(/^cookie\s*:/i, "").trim();
        }
        const skipAttrs = {
            path: true,
            domain: true,
            expires: true,
            "max-age": true,
            samesite: true,
            secure: true,
            httponly: true,
        };
        const byName = new Map();
        for (const part of raw.split(/[;\r\n]+/)) {
            const seg = part.trim();
            if (!seg) continue;
            const eqIdx = seg.indexOf("=");
            if (eqIdx <= 0) continue;
            const name = seg.slice(0, eqIdx).trim();
            const value = seg.slice(eqIdx + 1).trim();
            if (!name || skipAttrs[name.toLowerCase()]) continue;
            byName.set(name, value);
        }
        const pairs = [];
        for (const [name, value] of byName.entries()) {
            pairs.push({ name, value });
        }
        return pairs;
    }

    _setCookiesOnStore(pairs) {
        if (!Array.isArray(pairs) || pairs.length === 0) {
            this._fallbackCookieHeader = "";
            return true;
        }
        const domain = this.cookieDomain;
        const cookies = pairs.map((item) => new Cookie({ name: item.name, value: item.value, domain }));
        try {
            Network.setCookies(this.baseUrl, cookies);
            this._fallbackCookieHeader = "";
            return true;
        } catch (e) {
            this._fallbackCookieHeader = pairs.map((item) => `${item.name}=${item.value}`).join("; ");
            return false;
        }
    }

    _syncConfiguredCookies(force = false) {
        const settingCookie = String(this._readSetting("cookie", "") || "").trim();
        const lastSettingCookie = this.loadData("_last_setting_cookie");
        const clearedCookieVal = this.loadData("_cleared_cookie_val");

        if (force) {
            const target = settingCookie || String(this.loadData("_active_cookie") || "").trim();
            this.deleteData("_cleared_cookie_val");
            this.saveData("_last_setting_cookie", settingCookie);
            if (target) {
                const pairs = this._parseCookiePairs(target);
                if (pairs.length > 0) {
                    this.saveData("_active_cookie", target);
                    this._setCookiesOnStore(pairs);
                    return pairs.length;
                }
            }
            return 0;
        }

        if (lastSettingCookie === undefined) {
            this.saveData("_last_setting_cookie", settingCookie);
            if (settingCookie && settingCookie !== clearedCookieVal) {
                const pairs = this._parseCookiePairs(settingCookie);
                if (pairs.length > 0) {
                    this.saveData("_active_cookie", settingCookie);
                    this._setCookiesOnStore(pairs);
                    return pairs.length;
                }
            }
        } else if (settingCookie !== lastSettingCookie) {
            this.saveData("_last_setting_cookie", settingCookie);
            this.deleteData("_cleared_cookie_val");
            if (settingCookie) {
                const pairs = this._parseCookiePairs(settingCookie);
                if (pairs.length > 0) {
                    this.saveData("_active_cookie", settingCookie);
                    this._setCookiesOnStore(pairs);
                    return pairs.length;
                }
            } else {
                this.deleteData("_active_cookie");
                this._fallbackCookieHeader = "";
                try {
                    Network.deleteCookies(this.baseUrl);
                } catch (e) {}
                return 0;
            }
        }

        const activeCookie = String(this.loadData("_active_cookie") || "").trim();
        if (activeCookie) {
            const pairs = this._parseCookiePairs(activeCookie);
            if (pairs.length > 0) {
                this._setCookiesOnStore(pairs);
                return pairs.length;
            }
        }
        return 0;
    }

    init() {
        this._syncConfiguredCookies();
    }

    get headers() {
        this._syncConfiguredCookies();
        const h = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Referer": `${this.baseUrl}/`,
        };
        if (this._fallbackCookieHeader) {
            h.Cookie = this._fallbackCookieHeader;
        }
        return h;
    }

    _isCloudflareChallenge(status, body, headers) {
        const cfMitigated = headers && (headers["cf-mitigated"] || headers["CF-Mitigated"]);
        if (cfMitigated && String(cfMitigated).toLowerCase().includes("challenge")) {
            return true;
        }
        const text = String(body || "");
        if (status === 403 || status === 503) {
            if (
                text.includes("_cf_chl_opt") ||
                text.includes("challenge-platform") ||
                text.includes("cf-browser-verification") ||
                text.includes("Just a moment") ||
                text.includes("请完成验证") ||
                text.includes("Turnstile")
            ) {
                return true;
            }
            return status === 403;
        }
        return text.includes("_cf_chl_opt") || text.includes("challenge-platform/h/");
    }

    get account() {
        return {
            loginWithWebview: {
                url: `${this.baseUrl}/`,
                checkStatus: (url, title) => {
                    const t = String(title || "");
                    if (!url || /验证|Cloudflare|moment|challenge/i.test(t)) return false;
                    return /\/(?:my-account|user|profile|member)(?:\/|$|\?)/i.test(String(url));
                },
                onLoginSuccess: () => {
                    this.deleteData("_cleared_cookie_val");
                    this.deleteData("_active_cookie");
                    this.saveData("_last_setting_cookie", String(this._readSetting("cookie", "") || "").trim());
                },
            },
            loginWithCookies: {
                fields: ["Cookie（账号有封禁风险，建议仅使用小号或 Cookie；格式：name1=val1; name2=val2）"],
                validate: async (values) => {
                    const raw = Array.isArray(values) ? String(values[0] || "").trim() : "";
                    const pairs = this._parseCookiePairs(raw);
                    if (pairs.length === 0) return false;
                    this._setCookiesOnStore(pairs);
                    try {
                        const res = await Network.get(`${this.baseUrl}/`, {
                            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                            "Referer": `${this.baseUrl}/`,
                            "cache-time": "no",
                            ...(this._fallbackCookieHeader ? { Cookie: this._fallbackCookieHeader } : {}),
                        });
                        if (res.status === 200 && !this._isCloudflareChallenge(res.status, res.body, res.headers)) {
                            this.deleteData("_cleared_cookie_val");
                            this.saveData("_last_setting_cookie", String(this._readSetting("cookie", "") || "").trim());
                            this.saveData("_active_cookie", raw);
                            return true;
                        }
                    } catch (e) {}
                    this._fallbackCookieHeader = "";
                    try {
                        Network.deleteCookies(this.baseUrl);
                    } catch (e) {}
                    return false;
                },
            },
            logout: () => {
                const settingCookie = String(this._readSetting("cookie", "") || "").trim();
                this.saveData("_cleared_cookie_val", settingCookie);
                this.saveData("_last_setting_cookie", settingCookie);
                this.deleteData("_active_cookie");
                this._fallbackCookieHeader = "";
                try {
                    Network.deleteCookies(this.baseUrl);
                } catch (e) {}
            },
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

    async fetchHtml(url, extraHeaders) {
        const reqHeaders = extraHeaders ? { ...this.headers, ...extraHeaders } : this.headers;
        const res = await Network.get(url, reqHeaders);
        if (this._isCloudflareChallenge(res.status, res.body, res.headers)) {
            if (this.isWeb) {
                throw "Cloudflare 验证拦截（HTTP 403）：Web 端受浏览器同源与 Cookie 限制无法完成 Turnstile 校验，请改用 Android / 桌面端点击「CF Verify」或「WebView Login」过盾，或在设置「站点域名」填入可穿透代理域名。";
            }
            throw "Cloudflare 验证拦截（HTTP 403）：请点击「CF Verify」或「WebView Login」完成验证后再试（账号有封禁风险，建议仅使用小号或 Cookie）。";
        }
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
            let doc = await this.fetchHtml(chapterUrl, { "cache-time": "no" });
            try {
                if (doc.querySelector("#single-pager")) {
                    doc.dispose();
                    const sep = chapterUrl.includes("?") ? "&" : "?";
                    chapterUrl = `${chapterUrl}${sep}style=list`;
                    doc = await this.fetchHtml(chapterUrl, { "cache-time": "no" });
                }

                const lockTitle = doc.querySelector(".mkjp-ea-lock__title");
                if (lockTitle) {
                    const needsLogin = Boolean(doc.querySelector(".mkjp-ea-lock [data-target='#form-login']"));
                    throw needsLogin
                        ? "此章节需要登录后阅读（账号有封禁风险，建议仅使用小号或 Cookie）：请前往漫画源设置使用 WebView Login、Cookie 登录或配置登录 Cookie"
                        : lockTitle.text.trim();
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
                    throw "此章节需要登录账号后才能阅读（账号有封禁风险，建议仅使用小号或 Cookie）：请在漫画源设置中登录或配置 Cookie";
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
        cookie: {
            title: "登录 Cookie（账号有封禁风险，建议仅使用小号或 Cookie；格式：name1=val1; name2=val2，可含 cf_clearance）",
            type: "input",
            default: "",
        },
        applyCookieAction: {
            title: "同步并验证 Cookie（账号有封禁风险，建议仅使用小号或 Cookie）",
            type: "callback",
            buttonText: "同步/验证 Cookie",
            callback: async () => {
                const raw = String(this._readSetting("cookie", "") || "").trim();
                let existingCookies = [];
                try {
                    existingCookies = (await Network.getCookies(this.baseUrl)) || [];
                } catch (e) {}
                if (!raw && existingCookies.length === 0 && !this.loadData("_active_cookie")) {
                    UI.showMessage("未检测到 Cookie。账号有封禁风险，建议仅使用小号或 Cookie，或在账号管理中使用 WebView Login。");
                    return;
                }
                if (raw) {
                    const pairs = this._parseCookiePairs(raw);
                    if (pairs.length === 0) {
                        UI.showMessage("Cookie 格式无效，请输入 name=value; ... 格式");
                        return;
                    }
                    this._syncConfiguredCookies(true);
                } else {
                    this._syncConfiguredCookies(true);
                }
                if (this.isWeb) {
                    UI.showMessage("已保存 Cookie 配置（Web 端受 CORS 与 Turnstile 限制可能返回 403，建议改用 Android / 桌面端）");
                    return;
                }
                try {
                    const res = await Network.get(`${this.baseUrl}/`, { ...this.headers, "cache-time": "no" });
                    if (this._isCloudflareChallenge(res.status, res.body, res.headers)) {
                        UI.showMessage("Cookie 已同步，但当前仍被 Cloudflare 403 拦截；请附带对应 UA 的 cf_clearance 或使用「CF Verify / WebView Login」");
                    } else if (res.status === 200) {
                        UI.showMessage("Cookie 已同步且站点访问正常（HTTP 200）");
                    } else {
                        UI.showMessage(`Cookie 已同步，站点返回 HTTP ${res.status}`);
                    }
                } catch (e) {
                    UI.showMessage(`同步后检测失败：${e && e.message ? e.message : String(e)}`);
                }
            },
        },
        logoutAction: {
            title: "退出登录/清除 Cookie",
            type: "callback",
            buttonText: "退出登录/清除 Cookie",
            callback: () => {
                this.account.logout();
                UI.showMessage("已退出登录并清除巴卡漫画本地 Cookie");
            },
        },
        webNote: {
            title: "Web 端与风险说明（账号有封禁风险，建议仅使用小号或 Cookie；Web 端遇 Cloudflare 403 请改用桌面/Android 端）",
            type: "callback",
            buttonText: "查看 Web/风控说明",
            callback: () => {
                UI.showMessage(
                    "1. 上游风险提示：账号有封禁风险，建议仅使用小号或 Cookie。\n" +
                    "2. Android / 桌面端如遇 Cloudflare 403，请使用「CF Verify」或「WebView Login」完成 Turnstile 验证并登录。\n" +
                    "3. Web 端受浏览器同源与 Cookie 策略限制，无法完成 Cloudflare Turnstile 403 验证或透传手动 Cookie，遇 403 请改用桌面/Android 端或填写自建穿透反代域名。"
                );
            },
        },
    }
}
