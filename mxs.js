/** @type {import('./_venera_.js')} */
class MXS extends ComicSource {
    // 漫画源基本信息
    name = "漫小肆";
    key = "mxs";
    version = "1.0.1";
    minAppVersion = "1.5.0";
    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/mxs.js";

    // 漫画源设置项
    settings = {
        domains: {
            title: "选择域名",
            type: "select",
            options: [
                { value: "https://www.jjmhw2.top", text: "jjmhw2.top" },
                { value: "https://www.jjmh.top", text: "jjmh.top" },
                { value: "https://mxs13.cc", text: "mxs13.cc" },
                { value: "https://www.mxshm.top", text: "mxshm.top" },
                { value: "https://www.jjmhw1.top", text: "jjmhw1.top" },
                { value: "https://www.jjmh.cc", text: "jjmh.cc" },
                { value: "https://www.wzd1.cc", text: "wzd1.cc" },
                { value: "https://www.wzdhm1.cc", text: "wzdhm1.cc" },
                { value: "https://www.ikanwzd.cc", text: "ikanwzd.cc" }
            ],
            default: "https://www.jjmhw2.top"
        },

        domainCheck: {
            title: "检测当前域名",
            type: "callback",
            buttonText: "检测",
            callback: () => {
                const currentDomain = this.baseUrl;
                const startTime = Date.now();
                let isCompleted = false;

                const loadingId = UI.showLoading(() => {
                    UI.showMessage("检测已取消");
                    isCompleted = true;
                });

                setTimeout(() => {
                    if (!isCompleted) {
                        UI.cancelLoading(loadingId);
                        UI.showMessage("❌ 连接超时，可能需要 🚀");
                        isCompleted = true;
                    }
                }, 10000);

                Network.get(currentDomain, this.headers).then(() => {
                    if (isCompleted) return;
                    const delay = Date.now() - startTime;
                    UI.cancelLoading(loadingId);
                    UI.showMessage(`✅ 连接正常，延迟: ${delay}ms`);
                    isCompleted = true;
                }).catch(() => {
                    if (isCompleted) return;
                    UI.cancelLoading(loadingId);
                    UI.showMessage("❌ 连接失败，可能需要 🚀");
                    isCompleted = true;
                });
            }
        }
    };

    get baseUrl() {
        return String(this.loadSetting("domains") || "https://www.jjmhw2.top").trim().replace(/\/+$/, "");
    }

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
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

    extractCover(item, id) {
        const coverEl = item.querySelector(".mh-cover");
        const style = coverEl && coverEl.attributes ? coverEl.attributes["style"] : "";
        if (style && style.includes("url(")) {
            const match = /url\(\s*['"]?([^'")]+)['"]?\s*\)/.exec(style);
            if (match && match[1]) {
                return this.resolveUrl(match[1]);
            }
        }
        const img = item.querySelector("img");
        const imgSrc = img && img.attributes ? (img.attributes["data-original"] || img.attributes["src"]) : "";
        if (imgSrc) return this.resolveUrl(imgSrc);
        return `${this.baseUrl}/static/upload/book/${id}/cover.jpg`;
    }

    // 解析普通漫画列表
    parseComicList(items) {
        const comics = [];

        for (const item of items) {
            const linkElem = item.querySelector("a[href*='/book/']");
            const href = linkElem && linkElem.attributes ? linkElem.attributes["href"] : "";
            const id = href ? href.split("/").filter(Boolean).pop() : "";

            const titleElem = item.querySelector(".title a") || item.querySelector("h2.title a") || linkElem;
            const title = titleElem ? String(titleElem.text || "").trim() : "";
            const authorElem = item.querySelector("span a");
            const author = authorElem ? String(authorElem.text || "").trim() : "";

            const chapterElem = item.querySelector(".chapter");
            const zlElem = item.querySelector(".zl");
            const description = chapterElem
                ? String(chapterElem.text || "").replace(/^更新/, "").replace(/\s+/g, " ").trim()
                : (zlElem ? String(zlElem.text || "").trim() : "");

            if (id && title) {
                comics.push(new Comic({
                    id: id,
                    title: title,
                    subTitle: author,
                    cover: this.extractCover(item, id),
                    description: description
                }));
            }
        }

        return comics;
    }

    // 解析热门漫画列表
    parseHotComicList(items) {
        const comics = [];

        for (const item of items) {
            const linkElem = item.querySelector(".cover a[href*='/book/']") || item.querySelector("a[href*='/book/']");
            const href = linkElem && linkElem.attributes ? linkElem.attributes["href"] : "";
            const id = href ? href.split("/").filter(Boolean).pop() : "";

            const titleElem = item.querySelector(".info .title a") || item.querySelector(".title a");
            const title = titleElem ? String(titleElem.text || "").trim() : "";
            const authorElem = item.querySelector(".info .desc");
            const author = authorElem ? String(authorElem.text || "").trim() : "";
            const clickElem = item.querySelector(".info .subtitle span a");
            const clickCount = clickElem ? String(clickElem.text || "").trim() : "";

            const tags = [];
            for (const tagElem of item.querySelectorAll(".info .tag a")) {
                if (tagElem.text) tags.push(String(tagElem.text).trim());
            }

            if (id && title) {
                comics.push(new Comic({
                    id: id,
                    title: title,
                    subTitle: author,
                    cover: this.extractCover(item, id),
                    tags: tags,
                    description: clickCount ? `热度: 🔥${clickCount}` : ""
                }));
            }
        }

        return comics;
    }

    // 解析评论列表
    parseCommentList(items) {
        const comments = [];

        for (const item of items) {
            const titleEl = item.querySelector(".title");
            const contentEl = item.querySelector(".content");
            const bottomEl = item.querySelector(".bottom");
            const imgEl = item.querySelector(".cover img");
            const userName = titleEl ? String(titleEl.text || "").trim() : "";
            const content = contentEl ? String(contentEl.text || "").trim() : "";
            const timeMatch = bottomEl ? String(bottomEl.text || "").match(/\d{4}-\d{2}-\d{2}/) : null;
            const avatar = imgEl && imgEl.attributes ? imgEl.attributes["src"] : "";

            if (userName && content) {
                comments.push(new Comment({
                    userName: userName,
                    avatar: avatar ? this.resolveUrl(avatar) : "",
                    content: content,
                    time: timeMatch ? timeMatch[0].trim() : ""
                }));
            }
        }

        return comments;
    }

    async fetchDocument(url) {
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) {
            throw `请求失败: ${res.status}`;
        }
        return new HtmlDocument(res.body);
    }

    // === 探索页面配置 ===
    explore = [
        {
            title: "漫小肆",
            type: "multiPartPage",
            load: async () => {
                const doc = await this.fetchDocument(this.baseUrl);
                try {
                    const updateSection = {
                        title: "最近更新",
                        comics: this.parseComicList(doc.querySelectorAll(".index-manga .mh-item")),
                        viewMore: {
                            page: "category",
                            attributes: { category: "最近更新" }
                        }
                    };

                    const hotSection = {
                        title: "热门漫画",
                        comics: this.parseHotComicList(doc.querySelectorAll(".index-original .index-original-list li")),
                        viewMore: {
                            page: "category",
                            attributes: { category: "排行榜" }
                        }
                    };

                    const endSection = {
                        title: "完结优选",
                        comics: this.parseComicList(doc.querySelectorAll(".box-body .mh-item")),
                        viewMore: {
                            page: "category",
                            attributes: { category: "全部漫画" }
                        }
                    };

                    return [updateSection, hotSection, endSection].filter((s) => s.comics.length > 0);
                } finally {
                    doc.dispose();
                }
            }
        }
    ];

    // === 分类页面配置 ===
    category = {
        title: "漫小肆",
        parts: [
            {
                name: "推荐",
                type: "fixed",
                categories: ["最近更新", "排行榜", "全部漫画"],
                itemType: "category"
            },
            {
                name: "题材",
                type: "fixed",
                categories: [
                    "都市", "校园", "青春", "性感", "长腿", "多人", "御姐", "巨乳",
                    "新婚", "媳妇", "暧昧", "清纯", "调教", "少妇", "风骚", "同居",
                    "淫乱", "好友", "女神", "诱惑", "偷情", "出轨", "正妹", "家教"
                ],
                itemType: "category"
            }
        ],
        enableRankingPage: false
    };

    // === 分类漫画加载配置 ===
    categoryComics = {
        load: async (category, param, options, page) => {
            const currentPage = Number(page || 1);
            let url;
            if (category === "最近更新") {
                url = `${this.baseUrl}/update?page=${currentPage}`;
            } else if (category === "排行榜") {
                url = `${this.baseUrl}/rank`;
            } else {
                const tag = (category && category !== "全部漫画") ? category : "全部";
                const area = (options && options[0]) || "-1";
                const end = (options && options[1]) || "-1";
                url = `${this.baseUrl}/booklist?tag=${encodeURIComponent(tag)}&area=${encodeURIComponent(area)}&end=${encodeURIComponent(end)}&page=${currentPage}`;
            }

            const doc = await this.fetchDocument(url);
            try {
                let comics = [];
                if (category === "排行榜") {
                    const selectedRank = (options && options[0]) || "total";
                    const rankMapping = {
                        "total": "总榜",
                        "new": "新书榜",
                        "popular": "人气榜",
                        "end": "完结榜",
                        "recommend": "推荐榜"
                    };

                    const rankLists = doc.querySelectorAll(".mh-list.col3.top-cat > li");
                    let targetList = null;
                    for (const list of rankLists) {
                        const titleElem = list.querySelector(".title");
                        if (titleElem && String(titleElem.text || "").trim().includes(rankMapping[selectedRank] || "")) {
                            targetList = list;
                            break;
                        }
                    }

                    if (!targetList && rankLists.length > 0) {
                        targetList = rankLists[0];
                    }
                    if (!targetList) {
                        throw "未找到对应的排行榜";
                    }

                    comics = this.parseComicList(targetList.querySelectorAll(".mh-item, .mh-itme-top"));
                    return { comics, maxPage: 1 };
                }

                const listItems = doc.querySelectorAll(".mh-list.col7 .mh-item");
                comics = this.parseComicList(listItems.length > 0 ? listItems : doc.querySelectorAll(".mh-item"));

                let maxPage = currentPage;
                const pageLinks = doc.querySelectorAll(".pagination a[href*='page=']");
                for (const link of pageLinks) {
                    const match = /page=(\d+)/.exec(String(link.attributes["href"] || ""));
                    if (match) {
                        const pageNum = parseInt(match[1], 10);
                        if (!isNaN(pageNum) && pageNum > maxPage) {
                            maxPage = pageNum;
                        }
                    }
                }
                if (maxPage === currentPage && doc.querySelector("a#nextPage") !== null) {
                    maxPage = currentPage + 1;
                }

                return { comics, maxPage };
            } finally {
                doc.dispose();
            }
        },

        optionLoader: async (category) => {
            if (category === "最近更新") {
                return [];
            } else if (category === "排行榜") {
                return [{
                    options: [
                        "total-总榜",
                        "new-新书榜",
                        "popular-人气榜",
                        "end-完结榜",
                        "recommend-推荐榜"
                    ]
                }];
            } else {
                return [
                    {
                        label: "地区",
                        options: [
                            "-1-全部",
                            "1-韩国",
                            "2-日本",
                            "3-台湾"
                        ]
                    },
                    {
                        label: "状态",
                        options: [
                            "-1-全部",
                            "0-连载",
                            "1-完结"
                        ]
                    }
                ];
            }
        }
    };

    // === 搜索功能配置 ===
    search = {
        load: async (keyword) => {
            const url = `${this.baseUrl}/search?keyword=${encodeURIComponent(keyword)}`;
            const doc = await this.fetchDocument(url);
            try {
                const comics = this.parseComicList(doc.querySelectorAll(".mh-item"));
                return {
                    comics: comics,
                    maxPage: 1
                };
            } finally {
                doc.dispose();
            }
        },
        enableTagsSuggestions: false
    };

    // === 漫画详情和阅读功能配置 ===
    comic = {
        loadInfo: async (id) => {
            const url = `${this.baseUrl}/book/${id}`;
            const doc = await this.fetchDocument(url);
            try {
                const titleEl = doc.querySelector(".banner_detail_form .info h1") || doc.querySelector(".info h1");
                const title = titleEl ? String(titleEl.text || "").trim() : "";

                const coverImg = doc.querySelector(".banner_detail_form .cover img") || doc.querySelector(".cover img");
                const coverAttr = coverImg && coverImg.attributes ? (coverImg.attributes["src"] || coverImg.attributes["data-original"]) : "";
                const cover = coverAttr ? this.resolveUrl(coverAttr) : `${this.baseUrl}/static/upload/book/${id}/cover.jpg`;

                let author = "";
                let subTitle = "";
                for (const elem of doc.querySelectorAll(".info .subtitle")) {
                    const text = String(elem.text || "");
                    if (text.includes("别名：")) subTitle = text.split("别名：").slice(1).join("别名：").trim();
                    if (text.includes("作者：")) author = text.split("作者：").slice(1).join("作者：").trim();
                }
                const authors = author ? author.split("&").map((a) => a.trim()).filter(Boolean) : [];

                let status = "";
                let area = "";
                let updateTime = "";
                let clickCount = "";
                for (const elem of doc.querySelectorAll(".info .tip span")) {
                    const text = String(elem.text || "");
                    if (text.includes("状态：")) {
                        const s = elem.querySelector("span");
                        status = s ? String(s.text || "").trim() : text.replace("状态：", "").trim();
                    }
                    if (text.includes("地区：")) {
                        const a = elem.querySelector("a");
                        area = a ? String(a.text || "").trim() : text.replace("地区：", "").trim();
                    }
                    if (text.includes("更新时间：")) updateTime = text.replace("更新时间：", "").trim();
                    if (text.includes("点击：")) clickCount = text.replace("点击：", "").trim();
                }

                const contentEl = doc.querySelector(".info .content");
                const description = contentEl ? String(contentEl.text || "").trim() : "";

                const tagList = [];
                for (const elem of doc.querySelectorAll(".info .tip a[href*='tag='], .info .tip a")) {
                    const href = elem.attributes ? String(elem.attributes["href"] || "") : "";
                    if (!href.includes("tag=") && !href.includes("booklist")) continue;
                    const tagName = String(elem.text || "").trim();
                    if (tagName && !tagList.includes(tagName)) tagList.push(tagName);
                }

                const chapters = new Map();
                for (const elem of doc.querySelectorAll("#detail-list-select li a")) {
                    const chapterUrl = elem.attributes ? elem.attributes["href"] : "";
                    const chapterTitle = String(elem.text || "").trim();
                    if (chapterUrl && chapterTitle) {
                        const chapterId = chapterUrl.split("/").filter(Boolean).pop();
                        if (chapterId) chapters.set(chapterId, chapterTitle);
                    }
                }

                const comments = this.parseCommentList(doc.querySelectorAll(".view-comment-main .postlist li.dashed"));
                const recommend = this.parseComicList(doc.querySelectorAll(".index-manga .mh-item"));

                const tagsObj = {
                    "作者": authors,
                    "题材": tagList,
                };
                if (area) tagsObj["地区"] = [area];
                if (status) tagsObj["状态"] = [status];
                if (clickCount) tagsObj["热度"] = [`🔥${clickCount}`];

                return new ComicDetails({
                    title: title,
                    subTitle: subTitle,
                    cover: cover,
                    description: description,
                    tags: tagsObj,
                    chapters: chapters,
                    recommend: recommend,
                    commentCount: comments.length,
                    updateTime: updateTime,
                    url: url,
                    comments: comments
                });
            } finally {
                doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            const url = `${this.baseUrl}/chapter/${epId}`;
            const doc = await this.fetchDocument(url);
            try {
                const images = [];
                const seen = new Set();
                let elems = doc.querySelectorAll(".comicpage img");
                if (elems.length === 0) {
                    elems = doc.querySelectorAll("img.lazy");
                }
                for (const img of elems) {
                    const attrs = img.attributes || {};
                    const raw = attrs["data-original"] || attrs["src"];
                    if (!raw) continue;
                    const resolved = this.resolveUrl(raw);
                    if (resolved && !seen.has(resolved)) {
                        seen.add(resolved);
                        images.push(resolved);
                    }
                }

                if (images.length === 0) {
                    throw "本章中未找到图片";
                }

                return { images };
            } finally {
                doc.dispose();
            }
        },

        onImageLoad: (url, comicId, epId) => {
            const fallbackUrl = String(url || "").replace(/^https?:\/\/[^/]+/, this.baseUrl);
            const config = {
                url: url,
                headers: {
                    ...this.headers,
                    "Referer": epId ? `${this.baseUrl}/chapter/${epId}` : `${this.baseUrl}/`
                }
            };
            if (fallbackUrl && fallbackUrl !== url) {
                config.onLoadFailed = () => ({
                    url: fallbackUrl,
                    headers: {
                        ...this.headers,
                        "Referer": epId ? `${this.baseUrl}/chapter/${epId}` : `${this.baseUrl}/`
                    }
                });
            }
            return config;
        },

        onThumbnailLoad: () => ({
            headers: this.headers
        }),

        loadComments: async (comicId) => {
            const url = `${this.baseUrl}/book/${comicId}`;
            const doc = await this.fetchDocument(url);
            try {
                const comments = this.parseCommentList(doc.querySelectorAll(".view-comment-main .postlist li.dashed"));
                return {
                    comments: comments,
                    maxPage: 1
                };
            } finally {
                doc.dispose();
            }
        },

        onClickTag: (namespace, tag) => {
            if (namespace === "作者") {
                return {
                    page: "search",
                    attributes: {
                        keyword: tag
                    }
                };
            }
            return {
                page: "category",
                attributes: {
                    category: tag
                }
            };
        },

        link: {
            domains: ["www.jjmhw2.top", "www.jjmh.top", "mxs13.cc", "www.mxshm.top"],
            linkToId: (url) => {
                const match = /\/book\/([^\/?#]+)/.exec(String(url || ""));
                return match ? match[1] : null;
            }
        },

        enableTagsTranslate: false
    };
}
