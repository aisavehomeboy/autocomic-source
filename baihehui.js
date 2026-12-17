/** @type {import('./_venera_.js')} */
class Baihehui extends ComicSource {
    // Note: The fields which are marked as [Optional] should be removed if not used

    // name of the source
    name = "百合会"

    // unique id of the source
    key = "baihehui"

    version = "1.0.2"

    minAppVersion = "1.4.0"

    // update url
    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/baihehui.js"

    recommendedPlatforms = ["android", "desktop", "cli"]

    webNote = "图床跳转与跨站策略触发浏览器 ORB 拦截，推荐使用 Android、桌面端或 CLI。"

    settings = {
        domains: {
            title: "主页源",
            type: "select",
            options: [
                { value: "yamibo.com" },
            ],
            default: "yamibo.com"
        },
    }

    get baseUrl() {
        return `https://www.${this.loadSetting('domains')}`;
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

    buildCoverUrl(id, styleOrSrc) {
        if (styleOrSrc) {
            const urlMatch = /url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(String(styleOrSrc));
            if (urlMatch && urlMatch[1]) {
                return this.resolveUrl(urlMatch[1]);
            }
            if (!String(styleOrSrc).includes("url(")) {
                return this.resolveUrl(styleOrSrc);
            }
        }
        const padded = String(id).padStart(3, "0");
        return `${this.baseUrl}/coverm/000/000/${padded}.jpg`;
    }

    parseListRows(html, keywordFilter) {
        let doc = new HtmlDocument(html);
        try {
            let lastPageEl = doc.querySelector('li.last > a');
            let maxPage = lastPageEl ? parseInt(lastPageEl.attributes['data-page'], 10) + 1 : 1;
            let hasLoginForm = doc.querySelector('#login-form') !== null;
            let comics = [];
            let kw = keywordFilter ? String(keywordFilter).trim().toLowerCase() : '';
            for (let row of doc.querySelectorAll('tr[data-key]')) {
                let link = row.querySelector('a');
                if (!link) continue;
                let href = link.attributes['href'] || '';
                let idMatch = href.match(/\/manga\/(\d+)$/);
                if (!idMatch) continue;
                let id = idMatch[1].padStart(3, '0');
                let title = link.text.trim();
                let tds = row.querySelectorAll('td');
                let author = tds[2] ? tds[2].text.trim() : '';
                if (kw && !title.toLowerCase().includes(kw) && !author.toLowerCase().includes(kw)) {
                    continue;
                }
                let lastTd = row.querySelector('td:last-child');
                let updateTime = lastTd ? lastTd.text.trim() : '';
                comics.push(new Comic({
                    id: id,
                    title: title,
                    subtitle: author || undefined,
                    cover: this.buildCoverUrl(id),
                    tags: [
                        tds[4] ? tds[4].text.trim() : '',
                        tds[5] ? tds[5].text.trim() : '',
                    ].filter(Boolean),
                    description: updateTime ? `更新于: ${updateTime}` : ''
                }));
            }
            return { comics, maxPage, hasLoginForm };
        } finally {
            doc.dispose();
        }
    }

    parseEpPage(html) {
        let doc = new HtmlDocument(html);
        try {
            let lastPageElement = doc.querySelector("li.last > a");
            let maxPage = lastPageElement
                ? parseInt(lastPageElement.attributes['data-page'], 10) + 1
                : 1;
            let imageElement = doc.querySelector("img#imgPic");
            let src = imageElement ? String(imageElement.attributes['src'] || '').trim() : '';
            return {
                maxPage: Number.isFinite(maxPage) && maxPage > 0 ? maxPage : 1,
                imageUrl: src ? this.resolveUrl(src) : '',
            };
        } finally {
            doc.dispose();
        }
    }

    account = {
        login: async (username, password) => {
            Network.deleteCookies("https://www.yamibo.com");
            // 1. GET 登录页，保存 PHPSESSID 和 _csrf-frontend
            let resGet = await Network.get("https://www.yamibo.com/user/login", {
                "User-Agent": "Mozilla/5.0"
            });
            if (resGet.status !== 200) throw "无法打开登录页";

            // 1.1 提取并保存 GET 返回的 Set-Cookie
            let sc1 = resGet.headers["set-cookie"] || resGet.headers["Set-Cookie"] || [];
            let initialCookies = [];
            for (let line of Array.isArray(sc1) ? sc1 : [sc1]) {
                let [pair] = line.split(";");
                let [name, value] = pair.split("=");
                name = name.trim(); value = value.trim();
                if (name === "PHPSESSID" || name === "_csrf-frontend") {
                    initialCookies.push(new Cookie({ name, value, domain: "www.yamibo.com" }));
                }
            }
            Network.setCookies("https://www.yamibo.com", initialCookies);

            // 2. 解析 CSRF token
            let doc = new HtmlDocument(resGet.body);
            let csrf = "";
            try {
                csrf = doc
                    .querySelector('meta[name="csrf-token"]')
                    .attributes.content;
            } finally {
                doc.dispose();
            }

            // 3. 构造编码后的表单
            let form = [
                `_csrf-frontend=${encodeURIComponent(csrf)}`,
                `LoginForm%5Busername%5D=${encodeURIComponent(username)}`,
                `LoginForm%5Bpassword%5D=${encodeURIComponent(password)}`,
                'LoginForm%5BrememberMe%5D=0',
                'LoginForm%5BrememberMe%5D=1',
                `login-button=${encodeURIComponent("登录")}`
            ].join("&");

            // 4. POST 登录（会自动带上刚才的 Cookie）
            let resPost = await Network.post(
                "https://www.yamibo.com/user/login",
                {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "Referer": "https://www.yamibo.com/user/login",
                    "User-Agent": "Mozilla/5.0"
                },
                form
            );
            if (resPost.status === 400) throw "登录失败";
            Network.deleteCookies("https://www.yamibo.com");

            // …account.login 中 POST 后提取 Cookie 部分…
            let raw = resPost.headers["set-cookie"] || resPost.headers["Set-Cookie"];
            if (!raw) throw "未收到任何 Cookie";

            // 1. 将单条字符串按“逗号+Cookie名=”拆分
            let parts = Array.isArray(raw)
                ? raw
                : raw.split(/,(?=\s*(?:PHPSESSID|_identity-frontend|_csrf-frontend)=)/);

            // 2. 提取目标 Cookie
            const names = ["PHPSESSID", "_identity-frontend", "_csrf-frontend"];
            let cookies = parts.map(line => {
                let [pair] = line.split(";");
                let [k, v] = pair.split("=");
                k = k.trim(); v = v.trim();
                if (names.includes(k)) return new Cookie({ name: k, value: v, domain: "www.yamibo.com" });
            }).filter(Boolean);

            // 3. 验证并保存
            if (cookies.length !== names.length) {
                throw "登录未返回完整 Cookie，实际：" + cookies.map(c => c.name).join(",");
            }
            Network.setCookies("https://www.yamibo.com", cookies);

            return true;
        },

        logout: () => {
            Network.deleteCookies("https://www.yamibo.com");
        },

        registerWebsite: "https://www.yamibo.com/user/signup"
    }


    static category_types = {
        "全部作品": "manga/list@a@?",
        "原创": "manga/list?q=4@a@&",
        "同人": "manga/list?q=6@a@&",
    }

    static article_types = {
        "翻页漫画": "search/type?type=3&tag=@b@翻页漫画",
        "条漫": "search/type?type=3&tag=@b@条漫",
        "四格": "search/type?type=3&tag=@b@四格",
        "绘本": "search/type?type=3&tag=@b@绘本",
        "杂志": "search/type?type=3&tag=@b@杂志",
        "合志": "search/type?type=3&tag=@b@合志",
    }

    static relate_types = {
        "编辑推荐": "manga/rcmds?type=3012@c@&",
        "最近更新": "manga/latest@c@?",
        "原创推荐": "manga/rcmds?type=3014@c@&",
        "同人推荐": "manga/rcmds?type=3015@c@&",
    }




// explore page list
explore = [
    {
        title: "百合会",
        type: "singlePageWithMultiPart",
        load: async (page) => {
                // 1. 拿到 HTML
                let res = await Network.get(`${this.baseUrl}/site/manga`, this.headers);
                if (res.status !== 200) {
                    throw `Invalid status code: ${res.status}`;
                }

                // 2. 解析文档
                let doc = new HtmlDocument(res.body);
                try {
                    const self = this;
                    // 3. 通用解析单元函数
                    function parseItem(el) {
                        let a = el.querySelector(".media-img") || el.querySelector("a.media-img");
                        let href = a.attributes.href;
                        let id = href.match(/\/manga\/(\d+)/)[1];
                        let style = a.attributes.style || "";
                        let cover = self.buildCoverUrl(id, style);
                        let title = el.querySelector("h3 a").text.trim();
                        return new Comic({ id, title, cover });
                    }

                    // 4. 抓「编辑推荐」
                    let editor = [];
                    let editorEls = doc.querySelectorAll(".recommend-list .media-cell.horizontal");
                    for (let el of editorEls) {
                        editor.push(parseItem(el));
                    }

                    // 5. 抓「最近更新」
                    let latest = [];
                    let latestTitle = doc.querySelectorAll("h2.module-title")
                        .find(e => e.text.includes("最近更新"));
                    if (latestTitle) {
                        let ul = latestTitle.nextElementSibling;
                        if (ul) {
                            let items = ul.querySelectorAll(".media-cell.vertical");
                            for (let el of items) latest.push(parseItem(el));
                        }
                    }

                    // 原创推荐
                    let original = [];
                    let originalTitle = doc.querySelectorAll("h2.module-title")
                        .find(e => e.text.includes("原创推荐"));
                    if (originalTitle) {
                        let ul = originalTitle.nextElementSibling;
                        if (ul) {
                            let items = ul.querySelectorAll(".media-cell.vertical");
                            for (let el of items) original.push(parseItem(el));
                        }
                    }

                    // 6. 抓「同人推荐」
                    let fan = [];
                    let fanTitle = doc.querySelectorAll("h2.module-title")
                        .find(e => e.text.includes("同人推荐"));
                    if (fanTitle) {
                        let ul = fanTitle.nextElementSibling;
                        if (ul) {
                            let items = ul.querySelectorAll(".media-cell.vertical");
                            for (let el of items) fan.push(parseItem(el));
                        }
                    }

                    return {
                        "编辑推荐": editor,
                        "最近更新": latest,
                        "原创推荐": original,
                        "同人推荐": fan
                    };
                } finally {
                    doc.dispose();
                }
            }
    }
];

    // categories
    category = {
        /// title of the category page, used to identify the page, it should be unique
        title: "百合会",
        parts: [
            {
                name: "分类",
                type: "fixed",
                categories: Object.keys(Baihehui.category_types),
                itemType: "category",
                categoryParams: Object.values(Baihehui.category_types),
            },
            {
                name: "作品类型（需要登陆）",
                type: "fixed",
                categories: Object.keys(Baihehui.article_types),
                itemType: "category",
                categoryParams: Object.values(Baihehui.article_types),
            },
            {
                name: "更多推荐",
                type: "fixed",
                categories: Object.keys(Baihehui.relate_types),
                itemType: "category",
                categoryParams: Object.values(Baihehui.relate_types),
            },
        ],
        // enable ranking page
        enableRankingPage: false,
    }

    /// category comic loading related
    categoryComics = {
        load: async (category, params, options, page) => {
            let param = params.split('@')[0];
            let type = params.split('@')[1];
            let type_options = params.split('@')[2];
            let url = ""
            if (type == "b") {
                url = `${this.baseUrl}/${param}${encodeURIComponent(type_options)}&sort=updated_at`;
                url += `&page=${page}&per-page=50`;
            } else {
                url = `${this.baseUrl}/${param}${type_options}sort=updated_at`;
                url += `&page=${page}&per-page=50`;
            }

            // 发起请求
            let res = await Network.get(url, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }


            // 解析 HTML
            let document = new HtmlDocument(res.body);
            try {
                // 获取最大页数
                let lastPageElement = document.querySelector('li.last > a');
                let maxPage = lastPageElement ? parseInt(lastPageElement.attributes['data-page'], 10) + 1 : 1;

                if (type == "a") {
                    let mangaList = [];
                    let rows = document.querySelectorAll('tr[data-key]');
                    rows.forEach(row => {
                        let link = row.querySelector('a');
                        if (!link) return;
                        let href = link.attributes['href'] || '';
                        let idMatch = href.match(/\/manga\/(\d+)$/);
                        if (!idMatch) return;
                        let id = idMatch[1].padStart(3, '0');
                        let title = link.text.trim();
                        let tds = row.querySelectorAll('td');
                        let tags = [
                            tds[4] ? tds[4].text.trim() : '',
                            tds[5] ? tds[5].text.trim() : '',
                        ].filter(Boolean);
                        let updateTime = tds[8] ? tds[8].text.trim() : '';

                        mangaList.push(new Comic({
                            id: id,
                            title: title,
                            cover: this.buildCoverUrl(id),
                            tags: tags,
                            description: updateTime ? `更新于: ${updateTime}` : ''
                        }));
                    });

                    return {
                        comics: mangaList,
                        maxPage: maxPage
                    };
                } else if (type == "b") {
                    let mangaList = [];
                    let rows = document.querySelectorAll('tr[data-key]');
                    rows.forEach(row => {
                        let link = row.querySelector('a');
                        if (!link) return;
                        let href = link.attributes['href'] || '';
                        let idMatch = href.match(/\/manga\/(\d+)$/);
                        if (!idMatch) return;
                        let id = idMatch[1].padStart(3, '0');
                        let title = link.text.trim();
                        let tds = row.querySelectorAll('td');
                        let tags = [
                            tds[3] ? tds[3].text.replace(/\[|\]/g, '').trim() : '',
                            tds[4] ? tds[4].text.trim() : '',
                        ].filter(Boolean);
                        let updateTime = tds[6] ? tds[6].text.trim() : '';

                        mangaList.push(new Comic({
                            id: id,
                            title: title,
                            cover: this.buildCoverUrl(id),
                            tags: tags,
                            description: updateTime
                        }));
                    });

                    return {
                        comics: mangaList,
                        maxPage: maxPage
                    };
                } else {
                    let mangaList = [];
                    let rows = document.querySelectorAll('tr[data-key]');
                    rows.forEach(row => {
                        let link = row.querySelector('a');
                        if (!link) return;
                        let href = link.attributes['href'] || '';
                        let idMatch = href.match(/\/manga\/(\d+)$/);
                        if (!idMatch) return;
                        let id = idMatch[1].padStart(3, '0');
                        let title = link.text.trim();
                        let lastTd = row.querySelector('td:last-child');
                        let updateTime = lastTd ? lastTd.text.trim() : '';

                        mangaList.push(new Comic({
                            id: id,
                            title: title,
                            cover: this.buildCoverUrl(id),
                            tags: [],
                            description: updateTime ? `更新于: ${updateTime}` : ''
                        }));
                    });

                    return {
                        comics: mangaList,
                        maxPage: maxPage
                    };
                }
            } finally {
                document.dispose();
            }
        }
    }

    /// search related
    search = {
        /**
         * load search result
         * @param keyword {string}
         * @param options {string[]} - options from optionList
         * @param page {number}
         * @returns {Promise<{comics: Comic[], maxPage: number}>}
         */
        load: async (keyword, options, page) => {
            const p = Math.max(1, Number(page || 1));
            const q = String(keyword || '').trim();
            let url = `${this.baseUrl}/search/manga?SearchForm%5Bkeyword%5D=${encodeURIComponent(q)}&page=${p}`;
            let res = await Network.get(url, {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/114.0"
            });

            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }

            let parsed = this.parseListRows(res.body, '');
            if (!parsed.hasLoginForm || parsed.comics.length > 0) {
                return {
                    comics: parsed.comics,
                    maxPage: parsed.maxPage
                };
            }

            // Unauthenticated /search/manga redirects to /user/login; scan public /manga/list pages instead
            if (p > 1) {
                return { comics: [], maxPage: 1 };
            }
            let firstRes = await Network.get(`${this.baseUrl}/manga/list?page=1&per-page=50`, this.headers);
            if (firstRes.status !== 200) {
                throw `Invalid status code: ${firstRes.status}`;
            }
            let firstParsed = this.parseListRows(firstRes.body, q);
            let allComics = firstParsed.comics.slice();
            let totalPages = Math.min(firstParsed.maxPage || 1, 10);
            if (totalPages > 1) {
                const searchBatchSize = 3;
                for (let start = 2; start <= totalPages; start += searchBatchSize) {
                    let pageUrls = [];
                    for (let i = start; i < start + searchBatchSize && i <= totalPages; i++) {
                        pageUrls.push(`${this.baseUrl}/manga/list?page=${i}&per-page=50`);
                    }
                    let restResponses = await Promise.all(
                        pageUrls.map((u) => Network.get(u, this.headers).catch(() => null))
                    );
                    for (let r of restResponses) {
                        if (!r || r.status !== 200) continue;
                        let pageParsed = this.parseListRows(r.body, q);
                        for (let c of pageParsed.comics) allComics.push(c);
                    }
                }
            }
            return {
                comics: allComics,
                maxPage: 1
            };
        },

        /**
         * load search result with next page token.
         * The field will be ignored if `load` function is implemented.
         * @param keyword {string}
         * @param options {(string)[]} - options from optionList
         * @param next {string | null}
         * @returns {Promise<{comics: Comic[], maxPage: number}>}
         */
        loadNext: async (keyword, options, next) => {

        },

        // provide options for search
        optionList: [],

        // enable tags suggestions
        enableTagsSuggestions: false,
    }

    /// single comic related
    comic = {
        /**
         * load comic info
         * @param id {string}
         * @returns {Promise<ComicDetails>}
         */
        loadInfo: async (id) => {
            let detailUrl = `${this.baseUrl}/manga/${id}`;
            let res = await Network.get(detailUrl, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }

            let document = new HtmlDocument(res.body);
            try {
                let titleEl = document.querySelector("h3.col-md-12");
                let title = titleEl ? titleEl.text.trim() : "";

                let coverEl = document.querySelector("div.col-md-3 img.img-responsive");
                let cover = this.buildCoverUrl(id, coverEl ? coverEl.attributes["src"] : "");

                let author = "";
                let updateTime = "";
                document.querySelectorAll("p").forEach(p => {
                    let t = p.text.trim();
                    if (t.startsWith("作者")) {
                        author = t.replace(/^作者[:：\s]*/, "").trim();
                    } else if (t.startsWith("更新时间")) {
                        updateTime = t.replace(/^更新时间[:：\s]*/, "").trim();
                    }
                });

                let tags = [];
                document.querySelectorAll("a.label.label-ntype, a.label.label-tag").forEach(tag => {
                    let txt = tag.text.trim();
                    if (txt && !tags.includes(txt)) tags.push(txt);
                });

                let descEl =
                    document.querySelector("#w0-collapse1 div.panel-body") ||
                    document.querySelector("div.panel-collapse > div.panel-body");
                let description = descEl ? descEl.text.trim() : "";

                let chapters = new Map();
                document.querySelectorAll("div[data-key]").forEach(chapter => {
                    let chapterKey = chapter.attributes['data-key'];
                    let a = chapter.querySelector("a");
                    if (chapterKey && a) {
                        chapters.set(chapterKey, a.text.trim());
                    }
                });

                let tagMap = {};
                if (author) tagMap["作者"] = [author];
                if (updateTime) tagMap["更新"] = [updateTime];
                if (tags.length > 0) tagMap["标签"] = tags;

                return new ComicDetails({
                    title: title,
                    subtitle: author || undefined,
                    cover: cover,
                    description: description,
                    tags: tagMap,
                    chapters: chapters,
                    updateTime: updateTime || undefined,
                    url: detailUrl
                });
            } finally {
                document.dispose();
            }
        },
        loadComments: async (comicId, subId, page, replyTo) => {
            let url = `${this.baseUrl}/manga/${comicId}?dp-1-page=${page}`;
            let res = await Network.get(url, {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/114.0"
            });

            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }

            let document = new HtmlDocument(res.body);
            try {
                let panelEl = document.querySelector("div.panel-body");
                let totalCommentsMatch = panelEl ? panelEl.text.match(/共(\d+)篇/) : null;
                let totalComments = totalCommentsMatch ? parseInt(totalCommentsMatch[1], 10) : 0;

                let comments = [];
                document.querySelectorAll("div.post.row").forEach(post => {
                    let userName = post.querySelector("span.cmt-username > a").text.trim();
                    let avatar = this.resolveUrl(post.querySelector("a > img.cmt-avatar").attributes['src']);
                    let content = post.querySelector("div.row > p").text.trim();
                    let time = post.querySelector("span.description").text.replace("在 ", "").trim();
                    let replyCountMatch = post.querySelector("a.btn.btn-sm").text.match(/(\d+) 条回复/);
                    let replyCount = replyCountMatch ? parseInt(replyCountMatch[1], 10) : 0;
                    let id = post.querySelector("button.btn_reply").attributes['pid'];

                    comments.push({
                        userName: userName,
                        avatar: avatar,
                        content: content,
                        time: time,
                        replyCount: replyCount,
                        id: id
                    });
                });

                let maxPageElement = document.querySelector("li.last > a");
                let maxPage = maxPageElement ? parseInt(maxPageElement.attributes['data-page'], 10) + 1 : 1;

                return {
                    comments: comments,
                    totalComments: totalComments,
                    maxPage: maxPage
                };
            } finally {
                document.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            let baseUrl = `${this.baseUrl}/manga/view-chapter?id=${epId}`;
            let epHeaders = {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/114.0",
                "Referer": `${this.baseUrl}/manga/${comicId}`
            };
            let firstRes = await Network.get(`${baseUrl}&page=1`, epHeaders);
            if (firstRes.status !== 200) {
                throw `Invalid status code: ${firstRes.status}`;
            }

            let first = this.parseEpPage(firstRes.body);
            if (!first.imageUrl) {
                throw `Image not found on page 1.`;
            }

            let maxPage = first.maxPage;
            let images = [first.imageUrl];
            if (maxPage > 1) {
                const batchSize = 3;
                for (let start = 2; start <= maxPage; start += batchSize) {
                    let pageNums = [];
                    for (let p = start; p < start + batchSize && p <= maxPage; p++) {
                        pageNums.push(p);
                    }
                    let responses = await Promise.all(
                        pageNums.map((p) => Network.get(`${baseUrl}&page=${p}`, epHeaders))
                    );
                    for (let i = 0; i < responses.length; i++) {
                        let pageRes = responses[i];
                        let page = pageNums[i];
                        if (pageRes.status !== 200) {
                            throw `Invalid status code on page ${page}: ${pageRes.status}`;
                        }
                        let parsed = this.parseEpPage(pageRes.body);
                        if (!parsed.imageUrl) {
                            throw `Image not found on page ${page}.`;
                        }
                        images.push(parsed.imageUrl);
                    }
                }
            }

            return {
                images: images,
                maxPage: maxPage
            };
        },

        onImageLoad: (url, comicId, epId) => {
            return { headers: this.headers };
        },

        onThumbnailLoad: (url) => {
            return { headers: this.headers };
        },

        // enable tags translate
        enableTagsTranslate: false,
    }
}