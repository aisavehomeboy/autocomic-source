/** @type {import('./_venera_.js')} */

const SITE_ORIGIN = "https://mycomic.com";
const CDN_URL = "https://biccam.com";
const REFERER = "https://mycomic.com/";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const headers = {
    "User-Agent": UA,
    "Referer": REFERER,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
    "Accept-Language": "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
    "Accept-Encoding": "gzip, deflate, br",
    "Connection": "keep-alive",
    "Upgrade-Insecure-Requests": "1",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-User": "?1",
    "Sec-Ch-Ua": '"Chromium";v="131", "Not_A Brand";v="24"',
    "Sec-Ch-Ua-Mobile": "?0",
    "Sec-Ch-Ua-Platform": '"Windows"',
};

/**
 * Check if the response is a Cloudflare challenge page
 * @param {number} status
 * @param {string} body
 * @returns {boolean}
 */
function isCloudflareChallenge(status, body) {
    if (status === 403 || status === 503) {
        if (body && (body.indexOf("challenge-platform") !== -1 ||
            body.indexOf("cf-browser-verification") !== -1 ||
            body.indexOf("Just a moment") !== -1 ||
            body.indexOf("__cf_chl_") !== -1)) {
            return true;
        }
        return true;
    }
    if (body && body.indexOf("challenge-platform") !== -1) {
        return true;
    }
    return false;
}

/**
 * Wrapper for Network.get that detects Cloudflare challenges
 * and throws a user-friendly error guiding them to login
 * @param {string} url
 * @returns {Promise<{status: number, headers: object, body: string}>}
 */
async function fetchWithCFCheck(url) {
    const resp = await Network.get(url, headers);
    if (isCloudflareChallenge(resp.status, resp.body)) {
        throw "Cloudflare 验证拦截：请在漫画源设置中点击「登录」，通过内置浏览器完成一次 Cloudflare 验证后即可正常使用。";
    }
    return resp;
}

/**
 * Extract meta tag content from raw HTML
 * @param {string} html
 * @param {string} name - meta name or property (e.g. "description", "og:title")
 * @returns {string|null}
 */
function getMetaContent(html, name) {
    // pattern 1: <meta name="x" content="y"> or <meta property="x" content="y">
    let m = new RegExp(
        "<meta[^>]*?(?:name|property)=['\"]" + escapeRegex(name) + "['\"][^>]*?content=['\"]([^'\"]*)['\"]",
        "i"
    ).exec(html);
    if (m) return m[1];
    // pattern 2: <meta content="y" name="x"> or <meta content="y" property="x">
    m = new RegExp(
        "<meta[^>]*?content=['\"]([^'\"]*)['\"][^>]*?(?:name|property)=['\"]" + escapeRegex(name) + "['\"]",
        "i"
    ).exec(html);
    if (m) return m[1];
    return null;
}

function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parse comic list from an HtmlDocument
 * Finds all <a> links to /cn/comics/{id} that contain an <img> with a CDN cover
 * @param {HtmlDocument} doc
 * @returns {Comic[]}
 */
function parseComicList(doc) {
    const comics = [];
    const seen = new Set();

    // Primary: keiyoushi selector `div.grid > div.group` (supports both /comics/ and /cn/comics/)
    const groups = doc.querySelectorAll("div.grid > div.group");
    for (const el of groups) {
        const a = el.querySelector("a");
        if (!a) continue;
        const href = a.attributes["href"] || "";
        const match = /\/(?:cn\/)?comics\/(\d+)/.exec(href);
        if (!match) continue;
        const id = match[1];
        if (seen.has(id)) continue;

        const img = el.querySelector("img");
        if (!img) continue;
        const cover = img.attributes["data-src"] || img.attributes["src"] || "";
        const title = (img.attributes["alt"] || "").trim() || id;
        const chapterDiv = el.querySelector("div.truncate");
        const description = chapterDiv ? chapterDiv.text.trim() : "";

        seen.add(id);
        comics.push(
            new Comic({
                id: id,
                title: title,
                cover: cover,
                description: description,
            })
        );
    }

    if (comics.length > 0) return comics;

    // Fallback: anchor scan
    const links = doc.querySelectorAll("a[href*='/comics/']");
    links.forEach((a) => {
        const href = a.attributes["href"] || "";
        const match = /\/(?:cn\/)?comics\/(\d+)/.exec(href);
        if (!match) return;
        const id = match[1];
        if (seen.has(id)) return;

        const img = a.querySelector("img");
        if (!img) return;

        let cover = img.attributes["data-src"] || img.attributes["src"] || "";
        if (!cover) return;

        const title = (img.attributes["alt"] || "").trim() || id;

        let description = "";
        const chapterDiv = a.querySelector("div.truncate");
        if (chapterDiv) {
            description = chapterDiv.text.trim();
        }

        seen.add(id);
        comics.push(
            new Comic({
                id: id,
                title: title,
                cover: cover,
                description: description,
            })
        );
    });

    return comics;
}

function parseRankComics(doc) {
    const tableLinks = doc.querySelectorAll("table > tbody > tr > td:nth-child(2) a");
    if (tableLinks.length > 0) {
        const comics = [];
        const seen = new Set();
        for (const a of tableLinks) {
            const href = a.attributes["href"] || "";
            const match = /\/(?:cn\/)?comics\/(\d+)/.exec(href);
            if (!match) continue;
            const id = match[1];
            if (seen.has(id)) continue;
            seen.add(id);
            comics.push(
                new Comic({
                    id: id,
                    title: a.text.trim() || id,
                    cover: `${CDN_URL}/comics/${id}.jpg`,
                })
            );
        }
        if (comics.length > 0) return comics;
    }
    return parseComicList(doc);
}

/**
 * Extract max page number from pagination links in raw HTML
 * @param {string} html
 * @returns {number}
 */
function parseMaxPage(html) {
    const pageMatches = html.match(/(?:href="[^"]*page=)(\d+)/g);
    if (!pageMatches) return 1;
    let max = 1;
    pageMatches.forEach((m) => {
        const n = parseInt(m.replace(/.*page=/, ""), 10);
        if (!isNaN(n) && n > max) max = n;
    });
    return max;
}

function buildComicsUrl(baseUrl, page, sort, q, filterType, filterValue) {
    const params = [];
    if (q) params.push("q=" + encodeURIComponent(q));
    if (sort) params.push("sort=" + sort);
    if (filterType && filterValue) {
        params.push("filter[" + filterType + "]=" + filterValue);
    }
    if (page && page > 1) params.push("page=" + page);
    const query = params.join("&");
    return baseUrl + "/comics" + (query ? "?" + query : "");
}

class MyComic extends ComicSource {
    name = "MYCOMIC";

    key = "mycomic";

    version = "1.1.1";

    minAppVersion = "1.4.6";

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/mycomic.js";

    get requestBaseUrl() {
        const lang = this.loadSetting("language");
        if (lang === "hant") return SITE_ORIGIN;
        return `${SITE_ORIGIN}/cn`;
    }

    init() {
        // Check if cf_clearance cookie exists; if not, the user may need to "login"
        const cookies = Network.getCookies("https://mycomic.com");
        let hasCfClearance = false;
        if (cookies && cookies.length > 0) {
            for (let i = 0; i < cookies.length; i++) {
                if (cookies[i].name === "cf_clearance") {
                    hasCfClearance = true;
                    break;
                }
            }
        }
        if (!hasCfClearance) {
            console.log("[MyComic] No cf_clearance cookie found. User may need to login.");
        }
    }

    // ==================== Account (Cloudflare bypass) ====================

    account = {
        // Method 1: WebView login - opens mycomic.com in a real browser engine
        // The browser will automatically solve Cloudflare's JS challenge,
        // and the resulting cf_clearance cookie will be stored for Network requests.
        loginWithWebview: {
            url: "https://mycomic.com/cn",
            checkStatus: (url, title) => {
                // Cloudflare challenge page has title "Just a moment..." or similar
                // After the challenge is passed, the real site loads
                if (!url || !title) return false;
                if (title.indexOf("moment") !== -1) return false;
                if (title.indexOf("Cloudflare") !== -1) return false;
                if (title.indexOf("challenge") !== -1) return false;
                // Success: we're on the actual mycomic.com page
                if (url.indexOf("mycomic.com") !== -1) return true;
                return false;
            },
            onLoginSuccess: () => {
                // Cookies from WebView should be synced with Network API automatically.
                // Log for debugging.
                const cookies = Network.getCookies("https://mycomic.com");
                console.log("[MyComic] Login success. Cookies: " + (cookies ? cookies.length : 0));
            },
        },

        // Method 2: Manual cookie input - user can paste cf_clearance value
        // obtained from their browser's dev tools
        loginWithCookies: {
            fields: ["cf_clearance"],
            validate: async (values) => {
                if (!values || !values[0]) return false;
                // Set the cf_clearance cookie
                Network.setCookies("https://mycomic.com", [
                    new Cookie({
                        name: "cf_clearance",
                        value: values[0],
                        domain: ".mycomic.com",
                    }),
                ]);
                // Validate by trying to fetch the homepage
                try {
                    const resp = await Network.get(
                        "https://mycomic.com/cn",
                        headers
                    );
                    return resp.status === 200 &&
                        !isCloudflareChallenge(resp.status, resp.body);
                } catch (e) {
                    return false;
                }
            },
        },

        logout: () => {
            Network.deleteCookies("https://mycomic.com");
        },

        registerWebsite: null,
    };

    // ==================== Explore ====================

    explore = [
        {
            title: "最新上架",
            type: "multiPageComicList",
            load: async (page) => {
                if (!page) page = 1;
                const url = buildComicsUrl(this.requestBaseUrl, page, "-id");
                const resp = await fetchWithCFCheck(url);
                if (resp.status !== 200) throw "HTTP " + resp.status;
                const doc = new HtmlDocument(resp.body);
                try {
                    const comics = parseComicList(doc);
                    const maxPage = parseMaxPage(resp.body);
                    return { comics, maxPage };
                } finally {
                    doc.dispose();
                }
            },
        },
        {
            title: "最近更新",
            type: "multiPageComicList",
            load: async (page) => {
                if (!page) page = 1;
                const url = buildComicsUrl(this.requestBaseUrl, page, "-update");
                const resp = await fetchWithCFCheck(url);
                if (resp.status !== 200) throw "HTTP " + resp.status;
                const doc = new HtmlDocument(resp.body);
                try {
                    const comics = parseComicList(doc);
                    const maxPage = parseMaxPage(resp.body);
                    return { comics, maxPage };
                } finally {
                    doc.dispose();
                }
            },
        },
        {
            title: "最高人气",
            type: "multiPageComicList",
            load: async (page) => {
                if (!page) page = 1;
                const url = buildComicsUrl(this.requestBaseUrl, page, "-views");
                const resp = await fetchWithCFCheck(url);
                if (resp.status !== 200) throw "HTTP " + resp.status;
                const doc = new HtmlDocument(resp.body);
                try {
                    const comics = parseComicList(doc);
                    const maxPage = parseMaxPage(resp.body);
                    return { comics, maxPage };
                } finally {
                    doc.dispose();
                }
            },
        },
    ];

    // ==================== Category ====================

    category = {
        title: "MYCOMIC",
        parts: [
            {
                name: "作品类型",
                type: "fixed",
                categories: [
                    "魔幻", "魔法", "热血", "冒险", "悬疑", "侦探", "爱情",
                    "校园", "搞笑", "四格", "科幻", "神鬼", "舞蹈", "音乐",
                    "百合", "后宫", "机战", "格斗", "恐怖", "萌系", "武侠",
                    "社会", "历史", "耽美", "励志", "职场", "生活", "治愈",
                    "伪娘", "黑道", "战争", "竞技", "体育", "美食", "腐女",
                    "宅男", "推理", "杂志",
                ],
                itemType: "category",
                categoryParams: [
                    "tag:mohuan", "tag:mofa", "tag:rexue", "tag:maoxian",
                    "tag:xuanyi", "tag:zhentan", "tag:aiqing", "tag:xiaoyuan",
                    "tag:gaoxiao", "tag:sige", "tag:kehuan", "tag:shengui",
                    "tag:wudao", "tag:yinyue", "tag:baihe", "tag:hougong",
                    "tag:jizhan", "tag:gedou", "tag:kongbu", "tag:mengxi",
                    "tag:wuxia", "tag:shehui", "tag:lishi", "tag:danmei",
                    "tag:lizhi", "tag:zhichang", "tag:shenghuo", "tag:zhiyu",
                    "tag:weiniang", "tag:heidao", "tag:zhanzheng", "tag:jingji",
                    "tag:tiyu", "tag:meishi", "tag:funv", "tag:zhainan",
                    "tag:tuili", "tag:zazhi",
                ],
            },
            {
                name: "作品地区",
                type: "fixed",
                categories: ["日本", "港台", "欧美", "内地", "韩国", "其他"],
                itemType: "category",
                categoryParams: [
                    "country:japan", "country:hongkong", "country:europe",
                    "country:china", "country:korea", "country:other",
                ],
            },
            {
                name: "适合受众",
                type: "fixed",
                categories: ["少女", "少年", "青年", "儿童", "通用"],
                itemType: "category",
                categoryParams: [
                    "audience:shaonv", "audience:shaonian", "audience:qingnian",
                    "audience:ertong", "audience:tongyong",
                ],
            },
            {
                name: "出品年份",
                type: "fixed",
                categories: [
                    "2026", "2025", "2024", "2023", "2022", "2021",
                    "2020", "2019", "2018", "2017", "2016", "2015",
                    "2014", "2013", "2012", "2011", "2010",
                    "00年代", "90年代", "80年代", "70年代或更早",
                ],
                itemType: "category",
                categoryParams: [
                    "year:2026", "year:2025", "year:2024", "year:2023",
                    "year:2022", "year:2021", "year:2020", "year:2019",
                    "year:2018", "year:2017", "year:2016", "year:2015",
                    "year:2014", "year:2013", "year:2012", "year:2011",
                    "year:2010", "year:200x", "year:199x", "year:198x",
                    "year:197x",
                ],
            },
            {
                name: "目前进度",
                type: "fixed",
                categories: ["连载中", "已完结"],
                itemType: "category",
                categoryParams: ["end:0", "end:1"],
            },
        ],
        enableRankingPage: true,
    };

    // ==================== Category Comics ====================

    categoryComics = {
        load: async (category, param, options, page) => {
            if (!page) page = 1;

            // Parse filter type and value from param (format: "type:value")
            let filterType = null;
            let filterValue = null;
            let sort = "-id";

            if (param) {
                const parts = param.split(":");
                if (parts.length >= 2) {
                    filterType = parts[0];
                    filterValue = parts.slice(1).join(":");
                }
            }

            // Get sort option
            if (options && options.length > 0 && options[0]) {
                sort = options[0];
            }

            const url = buildComicsUrl(this.requestBaseUrl, page, sort, null, filterType, filterValue);
            const resp = await fetchWithCFCheck(url);
            if (resp.status !== 200) throw "HTTP " + resp.status;

            const doc = new HtmlDocument(resp.body);
            try {
                const comics = parseComicList(doc);
                const maxPage = parseMaxPage(resp.body);
                return { comics, maxPage };
            } finally {
                doc.dispose();
            }
        },

        optionList: [
            {
                options: [
                    "-id-最新上架",
                    "-update-最近更新",
                    "-views-最高人气",
                ],
            },
        ],

        ranking: {
            options: [
                "-日排行",
                "-week-週排行",
                "-month-月排行",
                "-views-历史排行",
            ],
            load: async (option, page) => {
                if (!page) page = 1;
                const sort = option || "";
                const params = [];
                if (sort) params.push("sort=" + sort);
                if (page > 1) params.push("page=" + page);
                const url =
                    this.requestBaseUrl +
                    "/rank" +
                    (params.length ? "?" + params.join("&") : "");
                const resp = await fetchWithCFCheck(url);
                if (resp.status !== 200) throw "HTTP " + resp.status;

                const doc = new HtmlDocument(resp.body);
                try {
                    const comics = parseRankComics(doc);
                    const maxPage = doc.querySelector("table > tbody > tr") ? 1 : parseMaxPage(resp.body);
                    return { comics, maxPage };
                } finally {
                    doc.dispose();
                }
            },
        },
    };

    // ==================== Search ====================

    search = {
        load: async (keyword, options, page) => {
            if (!page) page = 1;
            const kw = (keyword || "").trim();
            if (!kw) return { comics: [], maxPage: 1 };

            let sort = null;
            if (options && options.length > 0 && options[0]) {
                sort = options[0];
            }

            const url = buildComicsUrl(this.requestBaseUrl, page, sort, kw);
            const resp = await fetchWithCFCheck(url);
            if (resp.status !== 200) throw "HTTP " + resp.status;

            const doc = new HtmlDocument(resp.body);
            try {
                const comics = parseComicList(doc);
                const maxPage = parseMaxPage(resp.body);
                return { comics, maxPage };
            } finally {
                doc.dispose();
            }
        },

        optionList: [
            {
                type: "select",
                options: [
                    "-id-最新上架",
                    "-update-最近更新",
                    "-views-最高人气",
                ],
                label: "排序",
                default: null,
            },
        ],

        enableTagsSuggestions: false,
    };

    // ==================== Comic Detail ====================

    comic = {
        loadInfo: async (id) => {
            const url = this.requestBaseUrl + "/comics/" + id;
            const resp = await fetchWithCFCheck(url);
            if (resp.status !== 200) throw "HTTP " + resp.status;

            const html = resp.body;
            const doc = new HtmlDocument(html);
            try {
                const detailCard = doc.querySelector("div[data-flux-card]");
                let title = detailCard?.querySelector("div[data-flux-heading]")?.text?.trim()
                    || getMetaContent(html, "og:title")
                    || id;
                title = title.replace(/\s*-\s*MYCOMIC.*$/, "").trim();

                const description = detailCard?.querySelector("div[x-show='show']")?.text?.trim()
                    || getMetaContent(html, "description")
                    || "";

                const author = detailCard?.querySelector("div[data-flux-badge] + div :first-child a")?.text?.trim()
                    || getMetaContent(html, "author")
                    || "";

                const cardImg = detailCard?.querySelector("img.object-cover");
                const cover = (cardImg && (cardImg.attributes["data-src"] || cardImg.attributes["src"]))
                    || getMetaContent(html, "og:image")
                    || (CDN_URL + "/comics/" + id + ".jpg");

                const statusText = detailCard?.querySelector("div[data-flux-badge]")?.text?.trim() || "";
                const updateTime = doc.querySelector("time[datetime]")?.text?.trim() || "";
                const keywords = getMetaContent(html, "keywords") || "";

                const tags = new Map();
                const tagNames = [];
                const cardGenres = detailCard ? detailCard.querySelectorAll("div[data-flux-badge] + div a") : [];
                const tagLinks = cardGenres.length > 0
                    ? cardGenres
                    : doc.querySelectorAll("a[href*='filter%5Btag%5D']");
                tagLinks.forEach((a) => {
                    const text = a.text.trim();
                    if (text && text !== author && !tagNames.includes(text)) {
                        tagNames.push(text);
                    }
                });
                if (tagNames.length) tags.set("类型", tagNames);
                if (statusText) tags.set("状态", [statusText]);
                if (author) tags.set("作者", [author]);

                const keywordList = keywords
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                const countryMap = {
                    日本: "日本", 内地: "内地", 內地: "內地", 韩国: "韩国", 韓國: "韓國",
                    欧美: "欧美", 歐美: "歐美", 港台: "港台", 港臺: "港台", 其他: "其他",
                };
                const audienceMap = {
                    少年: "少年", 少女: "少女", 青年: "青年", 儿童: "儿童", 兒童: "兒童", 通用: "通用",
                };
                const countries = [];
                const audiences = [];
                keywordList.forEach((kw) => {
                    if (countryMap[kw] && !countries.includes(countryMap[kw])) countries.push(countryMap[kw]);
                    if (audienceMap[kw] && !audiences.includes(audienceMap[kw])) audiences.push(audienceMap[kw]);
                });
                if (countries.length) tags.set("地区", countries);
                if (audiences.length) tags.set("受众", audiences);

                // Parse multi-group chapters from Alpine.js x-data blocks (MyComic.kt)
                const groupEls = doc.querySelectorAll("div[data-flux-card] + div div[x-data]");
                const groupMaps = new Map();
                for (const gEl of groupEls) {
                    const xData = gEl.attributes["x-data"] || "";
                    const chMatch = /chapters:\s*(\[\s*\{[\s\S]*?\}\s*\])/.exec(xData);
                    if (!chMatch) continue;
                    try {
                        const list = JSON.parse(chMatch[1]);
                        if (!Array.isArray(list) || list.length === 0) continue;
                        const labelEl = gEl.querySelector("div > div");
                        const groupTitle = (labelEl?.text?.trim()) || `分组${groupMaps.size + 1}`;
                        const chMap = new Map();
                        for (const ch of list) {
                            chMap.set(String(ch.id), ch.title);
                        }
                        groupMaps.set(groupTitle, chMap);
                    } catch (e) {}
                }

                let chapters;
                if (groupMaps.size > 1) {
                    chapters = groupMaps;
                } else if (groupMaps.size === 1) {
                    chapters = groupMaps.values().next().value;
                } else {
                    chapters = new Map();
                    const chapterRegex = /chapters:\s*(\[\s*\{[\s\S]*?\}\s*\])/g;
                    let m;
                    while ((m = chapterRegex.exec(html)) !== null) {
                        try {
                            const list = JSON.parse(m[1]);
                            list.forEach((ch) => chapters.set(String(ch.id), ch.title));
                        } catch (e) {}
                    }
                    if (chapters.size === 0) {
                        const chapterLinks = doc.querySelectorAll("a[href*='/chapters/']");
                        chapterLinks.forEach((a) => {
                            const href = a.attributes["href"] || "";
                            const cm = /\/(?:cn\/)?chapters\/(\d+)/.exec(href);
                            if (cm) {
                                const chTitle = a.text.trim();
                                if (chTitle && !chapters.has(cm[1])) {
                                    chapters.set(cm[1], chTitle);
                                }
                            }
                        });
                    }
                }

                return new ComicDetails({
                    title: title,
                    cover: cover,
                    description: description,
                    tags: tags,
                    chapters: chapters,
                    thumbnails: [cover],
                    url: url,
                    updateTime: updateTime || undefined,
                    uploader: author || undefined,
                });
            } finally {
                doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            if (!epId) {
                throw "No episode id";
            }
            const url = this.requestBaseUrl + "/chapters/" + epId;
            const resp = await fetchWithCFCheck(url);
            if (resp.status !== 200) throw "HTTP " + resp.status;

            const doc = new HtmlDocument(resp.body);
            try {
                const images = [];
                const xRefImgs = doc.querySelectorAll("img[x-ref]");
                if (xRefImgs.length > 0) {
                    xRefImgs.forEach((img) => {
                        const src = img.attributes["data-src"] || img.attributes["src"] || "";
                        if (src) images.push(src);
                    });
                }

                if (images.length === 0) {
                    const imgs = doc.querySelectorAll("img.page");
                    imgs.forEach((img) => {
                        const src = img.attributes["data-src"] || img.attributes["src"] || "";
                        if (src && src.indexOf("biccam.com/chapters/") !== -1) {
                            images.push(src);
                        }
                    });
                }

                if (images.length === 0) {
                    const allImgs = doc.querySelectorAll("img");
                    allImgs.forEach((img) => {
                        const src = img.attributes["data-src"] || img.attributes["src"] || "";
                        if (src && src.indexOf("biccam.com/chapters/") !== -1) {
                            images.push(src);
                        }
                    });
                }

                return { images: images };
            } finally {
                doc.dispose();
            }
        },

        onImageLoad: (url, comicId, epId) => {
            return {
                url: url,
                headers: {
                    "Referer": REFERER,
                    "User-Agent": UA,
                    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
                    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
                    "Sec-Fetch-Dest": "image",
                    "Sec-Fetch-Mode": "no-cors",
                    "Sec-Fetch-Site": "cross-site",
                },
            };
        },

        onThumbnailLoad: (url) => {
            return {
                url: url,
                headers: {
                    "Referer": REFERER,
                    "User-Agent": UA,
                    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
                    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
                    "Sec-Fetch-Dest": "image",
                    "Sec-Fetch-Mode": "no-cors",
                    "Sec-Fetch-Site": "cross-site",
                },
            };
        },

        onClickTag: (namespace, tag) => {
            return {
                page: "search",
                attributes: {
                    keyword: tag,
                },
            };
        },

        link: {
            domains: ["mycomic.com"],
            linkToId: (url) => {
                const m = /https?:\/\/(?:www\.)?mycomic\.com\/(?:cn\/)?comics\/(\d+)/.exec(
                    url
                );
                if (!m) return null;
                return m[1];
            },
        },
    };

    settings = {
        language: {
            title: "語言偏好",
            type: "select",
            options: [
                { value: "hans", text: "简体中文" },
                { value: "hant", text: "繁體中文" },
            ],
            default: "hans",
        },
    };
}
