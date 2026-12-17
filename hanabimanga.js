/** @type {import('./_venera_.js')} */
class HanabiManga extends ComicSource {
    name = "花火漫画"

    key = "hanabimanga"

    version = "1.0.0"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/hanabimanga.js"

    baseUrl = "https://uhkvqrxmcapgtpspglrp.moedot.net"
    homeUrl = "https://web.hanabimanga.com/zh-CN"

    static ANONYMOUS_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVoa3ZxcnhtY2FwZ3Rwc3BnbHJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM5NjgzMjksImV4cCI6MjA3OTU0NDMyOX0.uuHr888lp14ObW5eWowJrHPJGgQf3sF2l7NPmFN84g4"
    static COMIC_BODY = "id,title,summary,cover_url,release_date,is_finished,authors,region,latest_chapter_title,tags(id,name),categories(id,name)"
    static PAGE_SIZE = 20
    static MAX_PAGES_PER_REQUEST = 30
    static KEY_ID = "android-2050499-release-1"
    static NATIVE_SECRET = "8c7856eb875e0a5150f61bda309f21c78c855590b132186a2216dda5d2949727"
    static CERT_FINGERPRINT = "13a8c9fbdaf19115f39b48dc0f3a7c99568ebb0c91ba1a71218c76f53f7877a8"
    static STATIC_TICKET_KEY = "bbbd0365d81d8dafda24f7f8d0c16974eaad26faf3610152af92f4571f6dcf45"

    signedClientDisabled = false

    get baseHeaders() {
        return {
            "apikey": HanabiManga.ANONYMOUS_TOKEN,
            "Content-Type": "application/json",
        };
    }

    hexToBytes(hex) {
        const clean = hex.trim();
        const out = new Uint8Array(clean.length / 2);
        for (let i = 0; i < out.length; i++) {
            out[i] = parseInt(clean.substr(i * 2, 2), 16);
        }
        return out;
    }

    get signingKey() {
        const secretBytes = this.hexToBytes(HanabiManga.NATIVE_SECRET).buffer;
        const msg = Convert.encodeUtf8(`xfmanga/reader/v2|${HanabiManga.CERT_FINGERPRINT}`);
        return Convert.hmac(secretBytes, msg, "sha256");
    }

    // Pure-JS AES-256-GCM for short ASCII scramble ticket decryption
    decryptTicketAes256Gcm(ticketB64, nonceB64) {
        const ticket = new Uint8Array(Convert.decodeBase64(ticketB64));
        const nonce = new Uint8Array(Convert.decodeBase64(nonceB64));
        if (nonce.length !== 12) {
            throw `Invalid nonce length: ${nonce.length}`;
        }
        if (ticket.length < 17) {
            throw `Ticket too short: ${ticket.length}`;
        }
        const keyBytes = this.hexToBytes(HanabiManga.STATIC_TICKET_KEY);
        const ciphertext = ticket.subarray(0, ticket.length - 16);
        const tag = ticket.subarray(ticket.length - 16);

        const SBOX = new Uint8Array([
            0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
            0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
            0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
            0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
            0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
            0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
            0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
            0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
            0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
            0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
            0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
            0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
            0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
            0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
            0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
            0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16,
        ]);
        const RCON = [0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1b,0x36];

        function expandKey256(key) {
            const rk = new Uint8Array(240);
            rk.set(key);
            let bytesGen = 32;
            let rconIdx = 0;
            const t = new Uint8Array(4);
            while (bytesGen < 240) {
                t[0] = rk[bytesGen - 4];
                t[1] = rk[bytesGen - 3];
                t[2] = rk[bytesGen - 2];
                t[3] = rk[bytesGen - 1];
                if (bytesGen % 32 === 0) {
                    const tmp = t[0];
                    t[0] = SBOX[t[1]] ^ RCON[rconIdx++];
                    t[1] = SBOX[t[2]];
                    t[2] = SBOX[t[3]];
                    t[3] = SBOX[tmp];
                } else if (bytesGen % 32 === 16) {
                    t[0] = SBOX[t[0]];
                    t[1] = SBOX[t[1]];
                    t[2] = SBOX[t[2]];
                    t[3] = SBOX[t[3]];
                }
                for (let i = 0; i < 4; i++) {
                    rk[bytesGen] = rk[bytesGen - 32] ^ t[i];
                    bytesGen++;
                }
            }
            return rk;
        }

        function xtime(a) {
            return ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff;
        }

        function aesEncryptBlock(rk, input) {
            const s = new Uint8Array(input);
            for (let i = 0; i < 16; i++) s[i] ^= rk[i];
            for (let round = 1; round <= 14; round++) {
                for (let i = 0; i < 16; i++) s[i] = SBOX[s[i]];
                let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
                t = s[2]; s[2] = s[10]; s[10] = t;
                t = s[6]; s[6] = s[14]; s[14] = t;
                t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
                if (round < 14) {
                    for (let c = 0; c < 4; c++) {
                        const i = c * 4;
                        const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
                        const u = a0 ^ a1 ^ a2 ^ a3;
                        s[i]     = a0 ^ u ^ xtime(a0 ^ a1);
                        s[i + 1] = a1 ^ u ^ xtime(a1 ^ a2);
                        s[i + 2] = a2 ^ u ^ xtime(a2 ^ a3);
                        s[i + 3] = a3 ^ u ^ xtime(a3 ^ a0);
                    }
                }
                const rkOff = round * 16;
                for (let i = 0; i < 16; i++) s[i] ^= rk[rkOff + i];
            }
            return s;
        }

        function gfMul(x, y) {
            const z = new Uint8Array(16);
            const v = new Uint8Array(y);
            for (let i = 0; i < 16; i++) {
                const byte = x[i];
                for (let bit = 7; bit >= 0; bit--) {
                    if ((byte >> bit) & 1) {
                        for (let j = 0; j < 16; j++) z[j] ^= v[j];
                    }
                    const lsb = v[15] & 1;
                    for (let j = 15; j > 0; j--) {
                        v[j] = ((v[j] >> 1) | ((v[j - 1] & 1) << 7)) & 0xff;
                    }
                    v[0] = (v[0] >> 1) & 0xff;
                    if (lsb) v[0] ^= 0xe1;
                }
            }
            return z;
        }

        function ghash(H, ct) {
            let y = new Uint8Array(16);
            for (let off = 0; off < ct.length; off += 16) {
                const block = new Uint8Array(16);
                const len = Math.min(16, ct.length - off);
                block.set(ct.subarray(off, off + len));
                for (let i = 0; i < 16; i++) y[i] ^= block[i];
                y = gfMul(y, H);
            }
            const lenBlock = new Uint8Array(16);
            const bitLen = ct.length * 8;
            lenBlock[12] = (bitLen >>> 24) & 0xff;
            lenBlock[13] = (bitLen >>> 16) & 0xff;
            lenBlock[14] = (bitLen >>> 8) & 0xff;
            lenBlock[15] = bitLen & 0xff;
            for (let i = 0; i < 16; i++) y[i] ^= lenBlock[i];
            return gfMul(y, H);
        }

        const rk = expandKey256(keyBytes);
        const H = aesEncryptBlock(rk, new Uint8Array(16));
        const j0 = new Uint8Array(16);
        j0.set(nonce, 0);
        j0[15] = 1;

        const expectedTag = ghash(H, ciphertext);
        const mask0 = aesEncryptBlock(rk, j0);
        let diff = 0;
        for (let i = 0; i < 16; i++) {
            diff |= (expectedTag[i] ^ mask0[i] ^ tag[i]);
        }
        if (diff !== 0) {
            throw "AES-GCM authentication failed";
        }

        const plain = new Uint8Array(ciphertext.length);
        const ctr = new Uint8Array(j0);
        for (let off = 0; off < ciphertext.length; off += 16) {
            let c = ((ctr[12] << 24) | (ctr[13] << 16) | (ctr[14] << 8) | ctr[15]) >>> 0;
            c = (c + 1) >>> 0;
            ctr[12] = (c >>> 24) & 0xff;
            ctr[13] = (c >>> 16) & 0xff;
            ctr[14] = (c >>> 8) & 0xff;
            ctr[15] = c & 0xff;
            const keystream = aesEncryptBlock(rk, ctr);
            const len = Math.min(16, ciphertext.length - off);
            for (let i = 0; i < len; i++) {
                plain[off + i] = ciphertext[off + i] ^ keystream[i];
            }
        }

        let ascii = "";
        for (let i = 0; i < plain.length; i++) {
            ascii += String.fromCharCode(plain[i]);
        }
        return ascii;
    }

    computeScrambleDestFromSource(seedAsciiHex, tileCount) {
        const keyBytes = new Uint8Array(Convert.sha256(Convert.encodeUtf8(seedAsciiHex)));
        const base = new Uint32Array(16);
        base[0] = 0x61707865;
        base[1] = 0x3320646e;
        base[2] = 0x79622d32;
        base[3] = 0x6b206574;
        for (let i = 0; i < 8; i++) {
            const off = i * 4;
            base[4 + i] = (
                keyBytes[off] |
                (keyBytes[off + 1] << 8) |
                (keyBytes[off + 2] << 16) |
                (keyBytes[off + 3] << 24)
            ) >>> 0;
        }
        let counterLo = 0;
        let counterHi = 0;
        const block = new Uint32Array(16);
        let blockPos = 16;

        function rotl32(v, n) {
            return ((v << n) | (v >>> (32 - n))) >>> 0;
        }
        function qr(s, a, b, c, d) {
            s[a] = (s[a] + s[b]) >>> 0; s[d] = rotl32(s[d] ^ s[a], 16);
            s[c] = (s[c] + s[d]) >>> 0; s[b] = rotl32(s[b] ^ s[c], 12);
            s[a] = (s[a] + s[b]) >>> 0; s[d] = rotl32(s[d] ^ s[a], 8);
            s[c] = (s[c] + s[d]) >>> 0; s[b] = rotl32(s[b] ^ s[c], 7);
        }
        function nextUInt32() {
            if (blockPos === 16) {
                const state = new Uint32Array(base);
                state[12] = counterLo >>> 0;
                state[13] = counterHi >>> 0;
                const x = new Uint32Array(state);
                for (let r = 0; r < 4; r++) {
                    qr(x, 0, 4, 8, 12);
                    qr(x, 1, 5, 9, 13);
                    qr(x, 2, 6, 10, 14);
                    qr(x, 3, 7, 11, 15);
                    qr(x, 0, 5, 10, 15);
                    qr(x, 1, 6, 11, 12);
                    qr(x, 2, 7, 8, 13);
                    qr(x, 3, 4, 9, 14);
                }
                for (let i = 0; i < 16; i++) {
                    block[i] = (x[i] + state[i]) >>> 0;
                }
                counterLo = (counterLo + 1) >>> 0;
                if (counterLo === 0) counterHi = (counterHi + 1) >>> 0;
                blockPos = 0;
            }
            return block[blockPos++];
        }

        const arr = new Array(tileCount);
        for (let i = 0; i < tileCount; i++) arr[i] = i;
        for (let len = tileCount; len >= 2; len--) {
            const j = nextUInt32() % len;
            const i = len - 1;
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        const d2s = new Array(tileCount);
        for (let source = 0; source < tileCount; source++) {
            d2s[arr[source]] = source;
        }
        return d2s;
    }

    saveTokens(json) {
        this.saveData("auth_tokens", {
            access_token: json.access_token,
            refresh_token: json.refresh_token,
            expires_at: Number(json.expires_at || 0) * 1000,
        });
    }

    clearTokens() {
        this.deleteData("auth_tokens");
    }

    async loginWithCredentials(email, password) {
        const res = await Network.post(
            `${this.baseUrl}/auth/v1/token?grant_type=password`,
            this.baseHeaders,
            JSON.stringify({ email, password, gotrue_meta_security: {} })
        );
        if (res.status === 400) {
            throw "登录失败，邮箱或密码错误";
        }
        if (res.status < 200 || res.status >= 300) {
            throw `登录失败 (HTTP ${res.status})`;
        }
        const json = JSON.parse(res.body);
        this.saveTokens(json);
        return json.access_token;
    }

    async getToken() {
        const saved = this.loadData("auth_tokens");
        const now = Date.now();
        if (saved && saved.access_token && saved.expires_at && saved.expires_at > now + 30000) {
            return saved.access_token;
        }
        if (saved && saved.refresh_token) {
            const res = await Network.post(
                `${this.baseUrl}/auth/v1/token?grant_type=refresh_token`,
                this.baseHeaders,
                JSON.stringify({ refresh_token: saved.refresh_token })
            );
            if (res.status >= 200 && res.status < 300) {
                const json = JSON.parse(res.body);
                this.saveTokens(json);
                return json.access_token;
            }
        }
        const creds = this.loadData("auth_credentials");
        if (creds && creds.email && creds.password) {
            return await this.loginWithCredentials(creds.email, creds.password);
        }
        return HanabiManga.ANONYMOUS_TOKEN;
    }

    regionName(region) {
        switch (region) {
            case "jp": return "日漫";
            case "kr": return "韩漫";
            case "us": return "美漫";
            default: return null;
        }
    }

    parseComic(c) {
        const tags = [];
        if (Array.isArray(c.tags)) {
            for (const t of c.tags) {
                if (t && t.name) tags.push(t.name);
            }
        }
        if (c.categories && c.categories.name) tags.push(c.categories.name);
        const reg = this.regionName(c.region);
        if (reg) tags.push(reg);
        return new Comic({
            id: String(c.id),
            title: c.title || "",
            subTitle: Array.isArray(c.authors) ? c.authors.join("，") : "",
            cover: c.cover_url || "",
            tags,
            description: (c.summary || "").trim(),
        });
    }

    async fetchRest(url) {
        const res = await Network.get(url, this.baseHeaders);
        if (res.status < 200 || res.status >= 300) {
            throw `Invalid status code: ${res.status}`;
        }
        return JSON.parse(res.body);
    }

    async postRest(url, bodyObj) {
        const res = await Network.post(url, this.baseHeaders, JSON.stringify(bodyObj));
        if (res.status < 200 || res.status >= 300) {
            throw `Invalid status code: ${res.status}`;
        }
        return JSON.parse(res.body);
    }

    account = {
        login: async (account, pwd) => {
            const email = (account || "").trim();
            if (!email || !pwd) throw "邮箱和密码不能为空";
            this.saveData("auth_credentials", { email, password: pwd });
            await this.loginWithCredentials(email, pwd);
            return "ok";
        },
        logout: () => {
            this.deleteData("auth_credentials");
            this.clearTokens();
        },
    }

    explore = [
        {
            title: "热门漫画",
            type: "multiPageComicList",
            load: async (page) => {
                const order = this.loadSetting("popularOrder") || "popularity_daily.desc.nullslast";
                const offset = (page - 1) * HanabiManga.PAGE_SIZE;
                const url = `${this.baseUrl}/rest/v1/comics?select=${encodeURIComponent(HanabiManga.COMIC_BODY)}&order=${encodeURIComponent(order)}&offset=${offset}&limit=${HanabiManga.PAGE_SIZE}`;
                const list = await this.fetchRest(url);
                return {
                    comics: list.map((c) => this.parseComic(c)),
                    maxPage: list.length === HanabiManga.PAGE_SIZE ? page + 1 : page,
                };
            },
        },
        {
            title: "最新更新",
            type: "multiPageComicList",
            load: async (page) => {
                const offset = (page - 1) * HanabiManga.PAGE_SIZE;
                const url = `${this.baseUrl}/rest/v1/comics?select=${encodeURIComponent(HanabiManga.COMIC_BODY)}&order=updated_at.desc.nullslast&offset=${offset}&limit=${HanabiManga.PAGE_SIZE}`;
                const list = await this.fetchRest(url);
                return {
                    comics: list.map((c) => this.parseComic(c)),
                    maxPage: list.length === HanabiManga.PAGE_SIZE ? page + 1 : page,
                };
            },
        },
    ]

    static CATEGORY_LIST = [
        ["全部", ""], ["推理", "1"], ["后宫", "2"], ["科幻", "3"], ["百合", "4"],
        ["恐怖", "5"], ["恋爱", "6"], ["音乐", "7"], ["校园", "8"], ["穿越", "9"],
        ["战斗", "10"], ["运动", "11"], ["武侠", "12"], ["奇幻", "13"], ["惊悚", "14"],
        ["搞笑", "15"], ["日常", "16"], ["悬疑", "17"], ["冒险", "18"], ["历史", "19"],
        ["乙女", "20"], ["美食", "21"], ["职场", "22"], ["玄幻", "23"], ["机战", "24"],
        ["魔幻", "26"], ["伪娘", "27"],
    ]

    category = {
        title: "花火漫画",
        parts: [
            {
                name: "分类",
                type: "fixed",
                categories: HanabiManga.CATEGORY_LIST.map(([label, val]) => ({
                    label,
                    target: { page: "category", attributes: { category: label, param: `cat:${val}` } },
                })),
            },
            {
                name: "分区",
                type: "fixed",
                categories: [
                    { label: "日漫", target: { page: "category", attributes: { category: "日漫", param: "region:jp" } } },
                    { label: "韩漫", target: { page: "category", attributes: { category: "韩漫", param: "region:kr" } } },
                    { label: "美漫", target: { page: "category", attributes: { category: "美漫", param: "region:us" } } },
                    { label: "其他", target: { page: "category", attributes: { category: "其他", param: "region:others" } } },
                ],
            },
            {
                name: "状态",
                type: "fixed",
                categories: [
                    { label: "连载中", target: { page: "category", attributes: { category: "连载中", param: "status:false" } } },
                    { label: "已完结", target: { page: "category", attributes: { category: "已完结", param: "status:true" } } },
                ],
            },
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const sort = (options && options[0]) || "id.asc.nullslast";
            const regionOpt = (options && options[1]) || "";
            const statusOpt = (options && options[2]) || "";

            const offset = (page - 1) * HanabiManga.PAGE_SIZE;
            let url = `${this.baseUrl}/rest/v1/comics?select=${encodeURIComponent(HanabiManga.COMIC_BODY)}&order=${encodeURIComponent(sort)}&offset=${offset}&limit=${HanabiManga.PAGE_SIZE}`;

            let catId = "";
            let region = regionOpt;
            let finished = statusOpt;
            if (param) {
                if (param.startsWith("cat:")) catId = param.slice(4);
                else if (param.startsWith("region:")) region = param.slice(7);
                else if (param.startsWith("status:")) finished = param.slice(7);
            }
            if (catId) url += `&category_id=eq.${encodeURIComponent(catId)}`;
            if (region) url += `&region=eq.${encodeURIComponent(region)}`;
            if (finished) url += `&is_finished=eq.${encodeURIComponent(finished)}`;

            const list = await this.fetchRest(url);
            return {
                comics: list.map((c) => this.parseComic(c)),
                maxPage: list.length === HanabiManga.PAGE_SIZE ? page + 1 : page,
            };
        },
        optionList: [
            {
                label: "排序",
                options: [
                    "id.asc.nullslast-默认",
                    "rating_average.desc.nullslast-评分最高",
                    "updated_at.desc.nullslast-最近更新",
                    "created_at.desc.nullslast-最新上架",
                ],
            },
            {
                label: "分区",
                options: ["-全部", "jp-日漫", "kr-韩漫", "us-美漫", "others-其他"],
            },
            {
                label: "状态",
                options: ["-全部", "false-连载中", "true-已完结"],
            },
        ],
    }

    search = {
        load: async (keyword, options, page) => {
            const q = (keyword || "").trim();
            let list;
            if (q) {
                list = await this.postRest(`${this.baseUrl}/rest/v1/rpc/search_comics_pgroonga`, {
                    search_term: q,
                    items_per_page: String(HanabiManga.PAGE_SIZE),
                    page_number: String(page),
                });
            } else {
                const catId = (options && options[0]) || "";
                const sort = (options && options[1]) || "id.asc.nullslast";
                const region = (options && options[2]) || "";
                const finished = (options && options[3]) || "";
                const offset = (page - 1) * HanabiManga.PAGE_SIZE;
                let url = `${this.baseUrl}/rest/v1/comics?select=${encodeURIComponent(HanabiManga.COMIC_BODY)}&order=${encodeURIComponent(sort)}&offset=${offset}&limit=${HanabiManga.PAGE_SIZE}`;
                if (catId) url += `&category_id=eq.${encodeURIComponent(catId)}`;
                if (region) url += `&region=eq.${encodeURIComponent(region)}`;
                if (finished) url += `&is_finished=eq.${encodeURIComponent(finished)}`;
                list = await this.fetchRest(url);
            }
            return {
                comics: list.map((c) => this.parseComic(c)),
                maxPage: list.length === HanabiManga.PAGE_SIZE ? page + 1 : page,
            };
        },
        optionList: [
            {
                label: "分类",
                options: HanabiManga.CATEGORY_LIST.map(([label, val]) => `${val}-${label}`),
            },
            {
                label: "排序",
                options: [
                    "id.asc.nullslast-默认",
                    "rating_average.desc.nullslast-评分最高",
                    "updated_at.desc.nullslast-最近更新",
                    "created_at.desc.nullslast-最新上架",
                ],
            },
            {
                label: "分区",
                options: ["-全部", "jp-日漫", "kr-韩漫", "us-美漫", "others-其他"],
            },
            {
                label: "状态",
                options: ["-全部", "false-连载中", "true-已完结"],
            },
        ],
        enableTagsSuggestions: false,
    }

    async postImageUrlOnce(ep, bodyObj) {
        const token = await this.getToken();
        return await Network.post(
            `${this.baseUrl}/functions/v1/${ep}-image-url`,
            {
                ...this.baseHeaders,
                "Authorization": `Bearer ${token}`,
            },
            JSON.stringify(bodyObj)
        );
    }

    async postImageUrl(ep, bodyObj) {
        const res = await this.postImageUrlOnce(ep, bodyObj);
        if (res.status !== 401) return res;
        this.clearTokens();
        return await this.postImageUrlOnce(ep, bodyObj);
    }

    parseError(res) {
        let json = null;
        try {
            json = JSON.parse(res.body);
        } catch (_) {
            json = null;
        }
        const code = json && json.code ? String(json.code) : null;
        let message;
        if (code === "ANON_QUOTA_EXCEEDED") message = "请先在账号设置中登录";
        else if (code === "FREE_QUOTA_EXCEEDED") message = "今日超分额度已用完";
        else if (code === "TOO_MANY_PAGES") message = "单次请求页数超出限制";
        else message = (json && (json.message || json.error)) || `请求失败 (HTTP ${res.status})`;
        return { code, message };
    }

    formatPagesResult(data) {
        const fragment = data.scrambleInfo
            ? `#${data.scrambleInfo.ticket}|${data.scrambleInfo.nonce}|${data.scrambleInfo.cols}|${data.scrambleInfo.rows}`
            : "";
        return (data.urls || []).map((p) => String(p.url) + fragment);
    }

    comic = {
        loadInfo: async (id) => {
            const select = `${HanabiManga.COMIC_BODY},chapters(id,idx,title,image_count,category,updated_at)`;
            const url = `${this.baseUrl}/rest/v1/comics?id=eq.${encodeURIComponent(id)}&select=${encodeURIComponent(select)}`;
            const rows = await this.fetchRest(url);
            if (!Array.isArray(rows) || rows.length === 0) {
                throw "未找到该漫画";
            }
            const c = rows[0];
            const authors = Array.isArray(c.authors) ? c.authors : [];
            const tagNames = Array.isArray(c.tags) ? c.tags.map((t) => t.name).filter(Boolean) : [];
            const catName = c.categories && c.categories.name ? c.categories.name : "";
            const region = this.regionName(c.region);
            const statusText = c.is_finished === true ? "已完结" : (c.is_finished === false ? "连载中" : "");

            const tags = {};
            if (authors.length > 0) tags["作者"] = authors;
            if (statusText) tags["状态"] = [statusText];
            if (catName) tags["分类"] = [catName];
            if (region) tags["分区"] = [region];
            if (tagNames.length > 0) tags["标签"] = tagNames;

            const rawChapters = Array.isArray(c.chapters) ? c.chapters.slice() : [];
            rawChapters.sort((a, b) => {
                const ca = a.category === "volume" ? 1 : 0;
                const cb = b.category === "volume" ? 1 : 0;
                if (ca !== cb) return ca - cb;
                return (a.idx || 0) - (b.idx || 0);
            });

            const chapters = new Map();
            for (const ch of rawChapters) {
                const prefix = ch.category === "volume" ? "[单行本] " : (ch.category === "special" ? "[特典番外] " : "");
                chapters.set(`ch:${ch.id}:${ch.image_count || 0}`, `${prefix}${ch.title}`);
            }

            let recommend = [];
            if (c.categories && c.categories.id != null) {
                try {
                    const recRows = await this.postRest(`${this.baseUrl}/rest/v1/rpc/get_random_comics`, {
                        p_limit: 9,
                        p_category_id: c.categories.id,
                        p_exclude_comic_id: String(id),
                    });
                    recommend = recRows.map((r) => this.parseComic(r));
                } catch (_) {
                    recommend = [];
                }
            }

            return new ComicDetails({
                title: c.title || "",
                subtitle: authors.join("，") || undefined,
                cover: c.cover_url || "",
                description: (c.summary || "").trim(),
                tags,
                chapters,
                recommend,
                url: `${this.homeUrl}/comic/${id}`,
            });
        },

        loadEp: async (comicId, epId) => {
            const parts = String(epId).split(":");
            const chapterId = parts[0] === "ch" ? parts[1] : parts[0];
            let pageCount = parts[0] === "ch" ? parseInt(parts[2] || "0", 10) : 0;
            if (!pageCount) {
                const rows = await this.fetchRest(
                    `${this.baseUrl}/rest/v1/chapters?id=eq.${encodeURIComponent(chapterId)}&select=image_count`
                );
                if (Array.isArray(rows) && rows[0]) {
                    pageCount = Number(rows[0].image_count || 0);
                }
            }
            if (pageCount <= 0) return { images: [] };

            const ep = this.loadSetting("aiSr") ? "hd" : "sd";
            const pages = [];
            for (let i = 1; i <= pageCount; i++) {
                pages.push(String(i).padStart(3, "0"));
            }

            if (!this.signedClientDisabled) {
                const timestamp = Math.floor(Date.now() / 1000);
                const canonical = `v2|scope=reader|ep=${ep}|key_id=${HanabiManga.KEY_ID}|comic_id=${comicId}|chapter_id=${chapterId}|pages=${pages.join(",")}|timestamp=${timestamp}`;
                const signature = Convert.hmacString(this.signingKey, Convert.encodeUtf8(canonical), "sha256");
                const res = await this.postImageUrl(ep, {
                    comic_id: Number(comicId),
                    chapter_id: chapterId,
                    pages,
                    timestamp,
                    signature,
                    key_id: HanabiManga.KEY_ID,
                });
                if (res.status === 401) {
                    throw "请先在账号设置中登录";
                }
                if (res.status >= 200 && res.status < 300) {
                    return { images: this.formatPagesResult(JSON.parse(res.body)) };
                }
                const err = this.parseError(res);
                if (err.code !== "CLIENT_SIGNATURE_RETIRED" && err.code !== "CLIENT_VERIFY_FAILED") {
                    throw err.message;
                }
                this.signedClientDisabled = true;
            }

            const allImages = [];
            for (let i = 0; i < pages.length; i += HanabiManga.MAX_PAGES_PER_REQUEST) {
                const chunk = pages.slice(i, i + HanabiManga.MAX_PAGES_PER_REQUEST);
                const res = await this.postImageUrl(ep, {
                    comic_id: Number(comicId),
                    chapter_id: chapterId,
                    pages: chunk,
                });
                if (res.status === 401) {
                    throw "请先在账号设置中登录";
                }
                if (res.status < 200 || res.status >= 300) {
                    throw this.parseError(res).message;
                }
                const imgs = this.formatPagesResult(JSON.parse(res.body));
                for (const img of imgs) allImages.push(img);
            }
            return { images: allImages };
        },

        onImageLoad: (url, comicId, epId) => {
            const hashIdx = url.indexOf("#");
            const cleanUrl = hashIdx !== -1 ? url.slice(0, hashIdx) : url;
            const fragment = hashIdx !== -1 ? url.slice(hashIdx + 1) : "";
            if (!fragment) {
                return { url: cleanUrl };
            }
            const parts = fragment.split("|");
            if (parts.length !== 4) {
                throw `Invalid scramble fragment: ${fragment}`;
            }
            const ticket = parts[0];
            const nonce = parts[1];
            const cols = parseInt(parts[2], 10);
            const rows = parseInt(parts[3], 10);
            if (!cols || !rows || cols <= 0 || rows <= 0) {
                throw `Invalid cols/rows: ${parts[2]}/${parts[3]}`;
            }
            const seed = this.decryptTicketAes256Gcm(ticket, nonce);
            const perm = this.computeScrambleDestFromSource(seed, cols * rows);
            return {
                url: cleanUrl,
                modifyImage: `
                    function modifyImage(image) {
                        var perm = ${JSON.stringify(perm)};
                        var cols = ${cols};
                        var rows = ${rows};
                        var w = image.width;
                        var h = image.height;
                        var out = Image.empty(w, h);
                        function tileRect(index) {
                            var col = index % cols;
                            var row = Math.floor(index / cols);
                            var x0 = Math.floor(col * w / cols);
                            var x1 = Math.floor((col + 1) * w / cols);
                            var y0 = Math.floor(row * h / rows);
                            var y1 = Math.floor((row + 1) * h / rows);
                            return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
                        }
                        for (var dest = 0; dest < perm.length; dest++) {
                            var source = perm[dest];
                            var st = tileRect(source);
                            var dt = tileRect(dest);
                            var copyW = st.w < dt.w ? st.w : dt.w;
                            var copyH = st.h < dt.h ? st.h : dt.h;
                            if (copyW > 0 && copyH > 0) {
                                out.fillImageRangeAt(dt.x, dt.y, image, st.x, st.y, copyW, copyH);
                            }
                        }
                        return out;
                    }
                `,
            };
        },

        onThumbnailLoad: (url) => {
            return {};
        },

        link: {
            domains: ["web.hanabimanga.com"],
            linkToId: (url) => {
                const m = String(url).match(/\/comic\/(\d+)/i);
                return m ? m[1] : null;
            },
        },
    }

    settings = {
        popularOrder: {
            title: "热门漫画显示",
            type: "select",
            options: [
                { value: "popularity_daily.desc.nullslast", text: "日榜" },
                { value: "popularity_weekly.desc.nullslast", text: "周榜" },
                { value: "popularity_monthly.desc.nullslast", text: "月榜" },
                { value: "rating_average.desc.nullslast", text: "评分" },
                { value: "rating_count.desc.nullslast", text: "人气" },
            ],
            default: "popularity_daily.desc.nullslast",
        },
        aiSr: {
            title: "AI 超分辨率",
            type: "switch",
            default: false,
        },
    }
}
