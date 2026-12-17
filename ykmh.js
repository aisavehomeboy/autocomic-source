/** @type {import('./_venera_.js')} */
class YKMHSource extends ComicSource {
    name = "优酷漫画"
    key = "ykmh"
    version = "1.0.1"
    minAppVersion = "1.4.0"
    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/ykmh.js"

    _imageHost = null

    get baseUrl() {
        return "https://www.ykmh.net";
    }

    get mobileUrl() {
        return "https://m.ykmh.net";
    }

    get desktopHeaders() {
        return {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
            "Referer": this.baseUrl + "/"
        };
    }

    get mobileHeaders() {
        return {
            "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
            "Referer": this.mobileUrl + "/"
        };
    }

    resolveUrl(url, origin = this.baseUrl) {
        if (!url) return "";
        const val = String(url).trim();
        if (val.startsWith("//")) return "https:" + val;
        if (val.startsWith("/")) return origin + val;
        return val;
    }

    parseListItems(doc) {
        const comics = [];
        const items = doc.querySelectorAll("#contList > li, li.list-comic");
        for (const item of items) {
            const link = item.querySelector("p > a, h3 > a, a.comic_img, a.image-link, a");
            const href = link && link.attributes ? link.attributes["href"] : "";
            if (!href) continue;

            const titleEl = item.querySelector("h3 > a, p > a") || link;
            const title = titleEl ? String(titleEl.text || (titleEl.attributes && titleEl.attributes["title"]) || "").trim() : "";
            const img = item.querySelector("img");
            const imgSrc = img && img.attributes ? (img.attributes["src"] || img.attributes["data-src"]) : "";
            const tipEl = item.querySelector(".tip p, .newPage");
            const authEl = item.querySelector(".auth a");

            const tags = [];
            if (authEl && authEl.text) tags.push(String(authEl.text).trim());
            if (tipEl && tipEl.text) tags.push(String(tipEl.text).trim());

            if (title) {
                comics.push(new Comic({
                    id: href,
                    title: title,
                    cover: this.resolveUrl(imgSrc),
                    tags: tags.filter(Boolean),
                    description: tipEl ? String(tipEl.text || "").trim() : ""
                }));
            }
        }
        return comics;
    }

    parseMaxPage(doc, currentPage) {
        let maxPage = currentPage;
        const lastLink = doc.querySelector("ul.pagination li.last a, li.last a");
        if (lastLink && lastLink.attributes) {
            const dataPage = parseInt(String(lastLink.attributes["data-page"] || ""), 10);
            const href = String(lastLink.attributes["href"] || "");
            const hrefNumMatch = /\/(\d+)\/?$/.exec(href) || /[?&]page=(\d+)/.exec(href);
            if (hrefNumMatch) {
                const n = parseInt(hrefNumMatch[1], 10);
                if (!isNaN(n) && n > maxPage) maxPage = n;
            } else if (!isNaN(dataPage) && dataPage + 1 > maxPage) {
                maxPage = dataPage + 1;
            }
        }
        for (const a of doc.querySelectorAll("ul.pagination a")) {
            const n = parseInt(String(a.text || "").trim(), 10);
            if (!isNaN(n) && n > maxPage) maxPage = n;
        }
        if (maxPage === currentPage && doc.querySelector("ul.pagination > li.next:not(.disabled)") !== null) {
            maxPage = currentPage + 1;
        }
        return maxPage;
    }

    async getImageHost() {
        if (this._imageHost !== null) return this._imageHost;
        try {
            const res = await Network.get(`${this.baseUrl}/js/config.js`, this.desktopHeaders);
            if (res.status === 200 && res.body) {
                const match = /resHost:.+?"?domain"?:\["([^"]+)"/.exec(String(res.body));
                if (match && match[1]) {
                    this._imageHost = match[1].replace(/\/+$/, "");
                    return this._imageHost;
                }
            }
        } catch (_) {}
        this._imageHost = "";
        return this._imageHost;
    }

    explore = [
        {
            title: "优酷漫画",
            type: "multiPartPage",
            load: async () => {
                const [clickRes, updateRes] = await Promise.all([
                    Network.get(`${this.baseUrl}/list/click/?page=1`, this.desktopHeaders),
                    Network.get(`${this.baseUrl}/list/update/?page=1`, this.desktopHeaders),
                ]);

                const parts = [];
                if (clickRes.status === 200) {
                    const doc = new HtmlDocument(clickRes.body);
                    try {
                        const comics = this.parseListItems(doc);
                        if (comics.length > 0) {
                            parts.push({
                                title: "热门推荐",
                                comics: comics,
                                viewMore: {
                                    page: "category",
                                    attributes: { category: "全部", param: "" }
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
                        const comics = this.parseListItems(doc);
                        if (comics.length > 0) {
                            parts.push({
                                title: "最新更新",
                                comics: comics,
                                viewMore: {
                                    page: "category",
                                    attributes: { category: "全部", param: "" }
                                }
                            });
                        }
                    } finally {
                        doc.dispose();
                    }
                }
                if (parts.length === 0) {
                    throw `Invalid status code: click=${clickRes.status}, update=${updateRes.status}`;
                }
                return parts;
            }
        }
    ]

    static category_param_dict = {
        "全部": "",
        "爱情": "aiqing",
        "剧情": "juqing",
        "欢乐向": "huanlexiang",
        "格斗": "gedou",
        "科幻": "kehuan",
        "伪娘": "weiniang",
        "节操": "jiecao",
        "恐怖": "kongbu",
        "悬疑": "xuanyi",
        "冒险": "maoxian",
        "校园": "xiaoyuan",
        "治愈": "zhiyu",
        "恋爱": "lianai",
        "奇幻": "qihuan",
        "热血": "rexue",
        "限制级": "xianzhiji",
        "魔法": "mofa",
        "后宫": "hougong",
        "魔幻": "mohuan",
        "轻小说": "qingxiaoshuo",
        "震撼": "zhenhan",
        "纯爱": "chunai",
        "少女": "shaonv",
        "战争": "zhanzheng",
        "武侠": "wuxia",
        "搞笑": "gaoxiao",
        "神鬼": "shengui",
        "竞技": "jingji",
        "幻想": "huanxiang",
        "神魔": "shenmo",
        "灵异": "lingyi",
        "百合": "baihe",
        "运动": "yundong",
        "体育": "tiyu",
        "惊悚": "jingsong",
        "日常": "richang",
        "绅士": "shenshi",
        "颜艺": "yanyi",
        "生活": "shenghuo",
        "四格": "sige",
        "萌系": "mengxi",
        "都市": "dushi",
        "同人": "tongren",
        "推理": "tuili",
        "耽美": "danmei",
        "卖肉": "mairou",
        "职场": "zhichang",
        "侦探": "zhentan",
        "战斗": "zhandou",
        "爆笑": "baoxiao",
        "总裁": "zongcai",
        "美食": "meishi",
        "性转换": "xingzhuanhuan",
        "励志": "lizhi",
        "西方魔幻": "xifangmohuan",
        "改编": "gaibian",
        "其他": "qita",
        "宅系": "zhaixi",
        "机战": "jizhan",
        "乙女": "yinv",
        "秀吉": "xiuji",
        "舰娘": "jianniang",
        "历史": "lishi",
        "猎奇": "lieqi",
        "社会": "shehui",
        "青春": "qingchun",
        "高清单行": "gaoqingdanxing",
        "东方": "dongfang",
        "橘味": "juwei",
        "音乐舞蹈": "yinyuewudao",
        "家庭": "jiating",
        "ゆり": "unknown",
        "彩虹": "caihong",
        "少年": "shaonian",
        "泡泡": "paopao",
        "宫斗": "gongdou",
        "动作": "dongzuo",
        "青年": "qingnian",
        "虐心": "nuexin",
        "泛爱": "fanai",
        "机甲": "jijia",
        "装逼": "zhuangbi",
        "#愛情": "aiqing2",
        "#長條": "zhangtiao",
        "#穿越": "chuanyue",
        "#生活": "shenghuo2",
        "TS": "TS",
        "#耽美": "danmei2",
        "#后宫": "hougong2",
        "#节操": "jiecao2",
        "#轻小说": "qingxiaoshuo2",
        "#奇幻": "qihuan2",
        "#悬疑": "xuanyi2",
        "#校园": "xiaoyuan2",
        "#爱情": "aiqing3",
        "#百合": "baihe2",
        "#长条": "changtiao",
        "#冒险": "maoxian2",
        "#搞笑": "gaoxiao2",
        "#欢乐向": "huanlexiang2",
        "#职场": "zhichang2",
        "#神鬼": "shengui2",
        "#生存": "shengcun",
        "#治愈": "zhiyu2",
        "#竞技": "jingji2",
        "#美食": "meishi2",
        "#其他": "qita2",
        "#机战": "jizhan2",
        "#战争": "zhanzheng2",
        "#科幻": "kehuan2",
        "#四格": "sige2",
        "#武侠": "wuxia2",
        "#重生": "zhongsheng",
        "#性转换": "xingzhuanhuan2",
        "#热血": "rexue2",
        "#伪娘": "weiniang2",
        "#异世界": "yishijie",
        "#萌系": "mengxi2",
        "#格斗": "gedou2",
        "#励志": "lizhi2",
        "#都市": "dushi2",
        "#惊悚": "jingsong2",
        "#侦探": "zhentan2",
        "#舰娘": "jianniang2",
        "#音乐舞蹈": "yinyuewudao2",
        "#TL": "TL",
        "#AA": "AA",
        "#转生": "zhuansheng",
        "#魔幻": "mohuan2",
        "---": "unknown2",
        "#彩色": "caise",
        "福瑞": "furui",
        "#FATE": "FATE",
        "西幻": "xihuan",
        "#C99": "C99",
        "#C101": "C101",
        "#历史": "lishi2",
        "#C102": "C102",
        "#无修正": "wuxiuzheng",
        "#C103": "C103",
        "#东方": "dongfang2",
        "栏目": "lanmu",
        "异世界": "yishijie2",
        "恶搞": "egao",
        "霸总": "bazong",
        "古风": "gufeng",
        "穿越": "chuanyue2",
        "玄幻": "xuanhuan",
        "日更": "rigeng",
        "吸血": "xixie",
        "萝莉": "luoli",
        "漫改": "mangai",
        "唯美": "weimei",
        "宅男腐女": "zhainanfunv",
        "老师": "laoshi",
        "诱惑": "youhuo",
        "杂志": "zazhi",
        "脑洞": "naodong",
        "#恐怖": "kongbu2",
        "#C105": "C105",
        "权谋": "quanmou",
        "大陆": "dalu",
        "日本": "riben",
        "香港": "hongkong",
        "台湾": "taiwan",
        "欧美": "oumei",
        "韩国": "hanguo",
        "其它": "qita3",
        "儿童漫画": "ertong",
        "少年漫画": "shaonian",
        "少女漫画": "shaonv",
        "青年漫画": "qingnian",
        "已完结": "wanjie",
        "连载中": "lianzai"
    }

    static comic_status = {
        "连载中": "ongoing",
        "已完结": "completed",
        "暂停": "paused",
        "完结": "completed",
        "连载": "ongoing",
        "休刊": "paused",
        "未知状态": "unknown"
    }

    category = {
        title: "优酷漫画",
        parts: [
            {
                name: "主题",
                type: "fixed",
                categories: Object.keys(YKMHSource.category_param_dict),
                itemType: "category",
                categoryParams: Object.values(YKMHSource.category_param_dict),
            }
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const currentPage = Number(page || 1);
            const sortKey = options && options[0] ? options[0].split("-")[0] : "update";
            const orderFlag = options && options[1] ? options[1].split("-")[0] : "0";
            const sort = (orderFlag === "0" ? "" : "-") + sortKey;
            const url = (param === "" || param === undefined)
                ? `${this.baseUrl}/list/${sort}/?page=${currentPage}`
                : `${this.baseUrl}/list/${param}-/${sort}/?page=${currentPage}`;

            let res = await Network.get(url, this.desktopHeaders);
            if (res.status !== 200 && param) {
                res = await Network.get(`${this.baseUrl}/list/${param}/${sort}/${currentPage}/`, this.desktopHeaders);
            }
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }

            const doc = new HtmlDocument(res.body);
            try {
                const comics = this.parseListItems(doc);
                const maxPage = this.parseMaxPage(doc, currentPage);
                return { comics, maxPage };
            } finally {
                doc.dispose();
            }
        },
        optionList: [
            {
                options: [
                    "update-更新时间",
                    "post-发布时间",
                    "click-点击量"
                ]
            },
            {
                options: [
                    "0-降序",
                    "1-升序"
                ]
            },
        ]
    }

    search = {
        load: async (keyword, options, page) => {
            const currentPage = Number(page || 1);
            const encodedKeyword = encodeURIComponent(keyword);
            const url = `${this.baseUrl}/search/?keywords=${encodedKeyword}&page=${currentPage}`;
            const res = await Network.get(url, this.desktopHeaders);
            if (res.status !== 200) {
                throw `Request Error: ${res.status}`;
            }

            const doc = new HtmlDocument(res.body);
            try {
                const comics = this.parseListItems(doc);
                const maxPage = this.parseMaxPage(doc, currentPage);
                return { comics, maxPage };
            } finally {
                doc.dispose();
            }
        },
        optionList: []
    }

    comic = {
        onThumbnailLoad: () => ({
            headers: this.desktopHeaders
        }),
        onImageLoad: () => ({
            headers: this.mobileHeaders
        }),
        loadInfo: async (id) => {
            if (!id || typeof id !== "string") {
                throw "ID不能为空";
            }
            let targetUrl = id;
            if (id.startsWith("https://www.ykmh.net/")) {
                targetUrl = id.replace("https://www.ykmh.net/", `${this.mobileUrl}/`);
            } else if (id.startsWith("http")) {
                targetUrl = id;
            } else if (id.startsWith("/")) {
                targetUrl = this.mobileUrl + id;
            } else {
                targetUrl = `${this.mobileUrl}/${id}`;
            }
            if (!targetUrl.endsWith("/")) {
                targetUrl += "/";
            }

            const res = await Network.get(targetUrl, this.mobileHeaders);
            if (res.status !== 200) {
                throw `请求失败，状态码: ${res.status}，URL: ${targetUrl}`;
            }

            const doc = new HtmlDocument(res.body);
            try {
                const titleEl = doc.querySelector("#comicName");
                const title = titleEl ? String(titleEl.text || "").trim() : "未知标题";

                const coverEl = doc.querySelector("#Cover mip-img, #Cover img, mip-img");
                const coverAttr = coverEl && coverEl.attributes ? (coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";
                const cover = coverAttr ? this.resolveUrl(coverAttr, this.mobileUrl) : `${this.mobileUrl}/images/default/cover.png`;

                let author = "未知作者";
                let status = "未知状态";
                const tags = [];
                let updateTime = "";

                for (const item of doc.querySelectorAll(".Introduct_Sub .txtItme, p.txtItme")) {
                    if (item.querySelector(".icon01")) {
                        const a = item.querySelector("a");
                        const text = a ? String(a.text || "").trim() : String(item.text || "").trim();
                        if (text) author = text;
                    } else if (item.querySelector(".icon02")) {
                        for (const a of item.querySelectorAll("a")) {
                            const tagText = String(a.text || "").replace(/^#/, "").trim();
                            if (!tagText) continue;
                            if (tagText === "连载中" || tagText === "已完结" || tagText === "完结" ||
                                tagText === "连载" || tagText === "暂停" || tagText === "休刊") {
                                status = tagText;
                            } else if (!tags.includes(tagText)) {
                                tags.push(tagText);
                            }
                        }
                    }
                    const dateEl = item.querySelector(".date");
                    if (dateEl && dateEl.text) {
                        updateTime = String(dateEl.text).trim();
                    }
                }

                const descEl = doc.querySelector("#full-des") || doc.querySelector("#simple-des") || doc.querySelector("#showmore-des");
                const description = descEl
                    ? String(descEl.text || "").replace(/^\s*介绍:\s*/, "").trim()
                    : "暂无描述";

                const groupedChapters = new Map();
                const allChaptersMap = new Map();
                for (const section of doc.querySelectorAll(".comic-chapters")) {
                    const titleNode = section.querySelector(".Title");
                    const groupTitle = titleNode ? String(titleNode.text || "").trim() : "连载列表";
                    const groupMap = new Map();
                    for (const link of section.querySelectorAll("ul li a")) {
                        const href = link.attributes ? link.attributes["href"] : "";
                        const span = link.querySelector("span");
                        const chTitle = (span ? String(span.text || "") : String(link.text || "")).trim();
                        if (!href || !chTitle) continue;
                        const chUrl = this.resolveUrl(href, this.mobileUrl);
                        groupMap.set(chUrl, chTitle);
                        const finalTitle = groupTitle !== "连载列表" ? `[${groupTitle}] ${chTitle}` : chTitle;
                        allChaptersMap.set(chUrl, finalTitle);
                    }
                    if (groupMap.size > 0) {
                        groupedChapters.set(groupTitle, groupMap);
                    }
                }

                if (allChaptersMap.size === 0) {
                    for (const link of doc.querySelectorAll(".chapter-body li > a")) {
                        const href = link.attributes ? link.attributes["href"] : "";
                        const span = link.querySelector("span");
                        const chTitle = (span ? String(span.text || "") : String(link.text || "")).trim();
                        if (!href || !chTitle) continue;
                        allChaptersMap.set(this.resolveUrl(href, this.mobileUrl), chTitle);
                    }
                }

                const chapters = groupedChapters.size > 1 ? groupedChapters : allChaptersMap;

                const recommend = [];
                for (const item of doc.querySelectorAll(".list-comic")) {
                    if (recommend.length >= 10) break;
                    const a = item.querySelector("a.ImgA, a");
                    const txtA = item.querySelector("a.txtA");
                    const img = item.querySelector("mip-img, img");
                    const recHref = a && a.attributes ? a.attributes["href"] : "";
                    const recSrc = img && img.attributes ? (img.attributes["src"] || img.attributes["data-src"]) : "";
                    const recTitle = txtA ? String(txtA.text || "").trim() : "";
                    if (recHref && recTitle) {
                        recommend.push(new Comic({
                            id: recHref,
                            title: recTitle,
                            cover: this.resolveUrl(recSrc, this.mobileUrl)
                        }));
                    }
                }

                const mappedStatus = YKMHSource.comic_status[status] || status;

                return new ComicDetails({
                    title: title,
                    cover: cover,
                    description: description,
                    updateTime: updateTime || undefined,
                    tags: {
                        "作者": [author],
                        "状态": [mappedStatus],
                        "标签": tags
                    },
                    chapters: chapters,
                    recommend: recommend,
                    url: targetUrl,
                });
            } finally {
                doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            if (!comicId || typeof comicId !== "string") {
                throw "漫画ID不能为空";
            }
            if (!epId || typeof epId !== "string") {
                throw "章节ID不能为空";
            }

            let chapterUrl = epId;
            if (!chapterUrl.startsWith("http")) {
                chapterUrl = this.mobileUrl + (chapterUrl.startsWith("/") ? chapterUrl : "/" + chapterUrl);
            } else if (chapterUrl.startsWith("https://www.ykmh.net/")) {
                chapterUrl = chapterUrl.replace("https://www.ykmh.net/", `${this.mobileUrl}/`);
            }

            const [res, imageHost] = await Promise.all([
                Network.get(chapterUrl, this.mobileHeaders),
                this.getImageHost()
            ]);
            if (res.status !== 200) {
                throw `请求章节失败，状态码: ${res.status}`;
            }

            const html = String(res.body || "");
            const images = [];
            const scriptMatch = /var\s+chapterImages\s*=\s*(\[[\s\S]*?\]);/.exec(html);
            const pathMatch = /var\s+chapterPath\s*=\s*"([^"]*)";/.exec(html);
            const chapterPath = pathMatch ? pathMatch[1] : "";

            if (scriptMatch) {
                try {
                    const imageList = JSON.parse(scriptMatch[1]);
                    for (const rawImg of imageList) {
                        const img = String(rawImg || "").replace(/\\\//g, "/");
                        if (!img) continue;
                        if (/^https?:\/\//i.test(img)) {
                            images.push(img);
                        } else if (img.startsWith("/")) {
                            images.push((imageHost || this.mobileUrl) + img);
                        } else {
                            const host = imageHost || this.mobileUrl;
                            images.push(`${host}/${chapterPath}${img}`);
                        }
                    }
                } catch (_) {}
            }

            if (images.length === 0) {
                const doc = new HtmlDocument(html);
                try {
                    for (const img of doc.querySelectorAll("mip-img, img")) {
                        const attrs = img.attributes || {};
                        const src = attrs["data-src"] || attrs["src"];
                        if (!src) continue;
                        if (/cover|avatar|logo|icon|banner/i.test(src)) continue;
                        images.push(this.resolveUrl(src, imageHost || this.mobileUrl));
                    }
                } finally {
                    doc.dispose();
                }
            }

            return { images };
        },

        onClickTag: (namespace, tag) => {
            if (namespace === "标签") {
                const param = YKMHSource.category_param_dict[tag];
                if (param !== undefined) {
                    return {
                        page: "category",
                        attributes: {
                            category: tag,
                            param: param,
                        }
                    };
                }
            }
            return {
                page: "search",
                attributes: {
                    keyword: tag
                }
            };
        },

        link: {
            domains: ["www.ykmh.net", "m.ykmh.net"],
            linkToId: (url) => {
                const match = /https?:\/\/(?:www|m)\.ykmh\.net(\/manhua\/[^?#]+)/.exec(String(url || ""));
                return match ? match[1] : null;
            }
        }
    }
}
