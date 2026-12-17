/** @type {import('./_venera_.js')} */

class BilibiliManga extends ComicSource {
  name = "哔哩哔哩漫画";
  key = "bilibilimanga";
  version = "1.0.2";
  minAppVersion = "1.6.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/bilibilimanga.js";
  recommendedPlatforms = ["android", "desktop", "cli"];
  webNote = "Web 端无法透传哔哩哔哩漫画接口校验所需的 buvid Cookie（公共代理下触发 code 99 拦截），推荐使用 Android、桌面端或 CLI。";

  static BASE_URL = "https://manga.bilibili.com";
  static BUVI_URL = "https://api.bilibili.com/x/frontend/finger/spi";
  static DATA_SN = "1E74C20E5720FBF3BB351965D7A9DFC1";
  static PAGE_SIZE = 15;
  static DEFAULT_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36";

  // secp256r1 (P-256) domain parameters
  static P256_P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
  static P256_A = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffcn;
  static P256_B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;
  static P256_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
  static P256_GX = 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n;
  static P256_GY = 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n;

  static M2_B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  static M2_MAP = "ZBCDe0WGH1IJ9Kl3MNo2PQRstuVF+/=XY5Aab4cdEfghij6kLmnOpq7rSTU8vwxyz";
  static ULTRA_HASH_ALPHABET = Array.from("0123456789abcdef").map(
    (c) => "br5NH9CxpvJzmEt3OqoF7jgWMIZ2UnASfc8K6XaLYylT1eVBGh4sdQkDwRP0ui"[c.charCodeAt(0) % 62]
  );
  static ULTRA_TS_POS = [41, 37, 23, 29, 13, 19, 5, 47, 7, 11, 17];
  static ULTRA_EVEN_ALPHA = "UalVqQk8T7+5oJxC6MzIniWDrc3XERGN/wdLyp90mf2tHuvsgeSjZbBF1KAOPhY4";
  static ULTRA_ODD_ALPHA = "zI3XZb8T7+5opF1KJxUaBqQk90mf6MlVCEceSjAOPhY42RGN/wdLytHuvsgniWDr";

  _keyPair = null;
  _buvidPromise = null;

  account = {
    loginWithWebview: {
      url: "https://passport.bilibili.com/login",
      checkStatus: (url) => {
        return (
          url.startsWith("https://www.bilibili.com") ||
          url.startsWith("https://manga.bilibili.com") ||
          url.startsWith("https://account.bilibili.com")
        );
      },
      onLoginSuccess: () => {},
    },
    logout: () => {
      Network.deleteCookies(BilibiliManga.BASE_URL);
      Network.deleteCookies("https://bilibili.com");
    },
  };

  settings = {
    showLockedChapters: {
      title: "显示付费章节",
      type: "switch",
      default: false,
    },
    imageQuality: {
      title: "图片质量",
      type: "select",
      options: [
        { value: "@1100w.avif", text: "标准（1100px AVIF）" },
        { value: "", text: "原图（约 2000px，体积较大）" },
      ],
      default: "@1100w.avif",
    },
  };

  // ==================== P-256 ECDH (Pure BigInt) ====================

  _modP(a) {
    const r = a % BilibiliManga.P256_P;
    return r >= 0n ? r : r + BilibiliManga.P256_P;
  }

  _modInvP(a) {
    let t = 0n;
    let nt = 1n;
    let r = BilibiliManga.P256_P;
    let nr = this._modP(a);
    while (nr !== 0n) {
      const q = r / nr;
      const tmpT = nt;
      nt = t - q * nt;
      t = tmpT;
      const tmpR = nr;
      nr = r - q * nr;
      r = tmpR;
    }
    return t < 0n ? t + BilibiliManga.P256_P : t;
  }

  _ptDouble(p) {
    if (!p) return null;
    const [x1, y1, z1] = p;
    if (y1 === 0n) return null;
    const a = this._modP(x1 * x1);
    const b = this._modP(y1 * y1);
    const c = this._modP(b * b);
    const d = this._modP(2n * ((x1 + b) * (x1 + b) - a - c));
    const z2 = this._modP(z1 * z1);
    const e = this._modP(3n * a + BilibiliManga.P256_A * this._modP(z2 * z2));
    const x3 = this._modP(e * e - 2n * d);
    const y3 = this._modP(e * (d - x3) - 8n * c);
    return [x3, y3, this._modP(2n * y1 * z1)];
  }

  _ptAdd(p1, p2) {
    if (!p1) return p2;
    if (!p2) return p1;
    const [x1, y1, z1] = p1;
    const [x2, y2, z2] = p2;
    const z1z1 = this._modP(z1 * z1);
    const z2z2 = this._modP(z2 * z2);
    const u1 = this._modP(x1 * z2z2);
    const u2 = this._modP(x2 * z1z1);
    const s1 = this._modP(y1 * z2 * z2z2);
    const s2 = this._modP(y2 * z1 * z1z1);
    if (u1 === u2) {
      return s1 === s2 ? this._ptDouble(p1) : null;
    }
    const h = this._modP(u2 - u1);
    const i = this._modP(4n * h * h);
    const j = this._modP(h * i);
    const r = this._modP(2n * (s2 - s1));
    const v = this._modP(u1 * i);
    const x3 = this._modP(r * r - j - 2n * v);
    const y3 = this._modP(r * (v - x3) - 2n * s1 * j);
    const z3 = this._modP(((z1 + z2) * (z1 + z2) - z1z1 - z2z2) * h);
    return [x3, y3, z3];
  }

  _scalarMul(k, pt) {
    let r = null;
    let addend = pt;
    let scalar = k;
    while (scalar > 0n) {
      if (scalar & 1n) {
        r = this._ptAdd(r, addend);
      }
      addend = this._ptDouble(addend);
      scalar >>= 1n;
    }
    return r;
  }

  _toAffine(p) {
    const zi = this._modInvP(p[2]);
    const zi2 = this._modP(zi * zi);
    return [this._modP(p[0] * zi2), this._modP(p[1] * this._modP(zi2 * zi))];
  }

  _bigTo32(v) {
    const hex = v.toString(16).padStart(64, "0");
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  _bytesToBig(bytes) {
    let h = "0x";
    for (let i = 0; i < bytes.length; i++) {
      h += bytes[i].toString(16).padStart(2, "0");
    }
    return BigInt(h);
  }

  _getKeyPair() {
    if (this._keyPair) return this._keyPair;
    const privBytes = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      privBytes[i] = randomInt(0, 256);
    }
    const privBig = (this._bytesToBig(privBytes) % (BilibiliManga.P256_N - 1n)) + 1n;
    const [pubX, pubY] = this._toAffine(
      this._scalarMul(privBig, [BilibiliManga.P256_GX, BilibiliManga.P256_GY, 1n])
    );
    const rawPub = new Uint8Array(65);
    rawPub[0] = 4;
    rawPub.set(this._bigTo32(pubX), 1);
    rawPub.set(this._bigTo32(pubY), 33);
    const m1 = Convert.encodeBase64(rawPub.buffer);
    this._keyPair = { privBig, m1 };
    return this._keyPair;
  }

  _computeSharedSecret(serverRawKey, privBig) {
    if (serverRawKey.length !== 65 || serverRawKey[0] !== 4) {
      throw new Error("Invalid P-256 server public key");
    }
    const sx = this._bytesToBig(serverRawKey.subarray(1, 33));
    const sy = this._bytesToBig(serverRawKey.subarray(33, 65));
    const lhs = this._modP(sy * sy);
    const rhs = this._modP(sx * sx * sx + BilibiliManga.P256_A * sx + BilibiliManga.P256_B);
    if (lhs !== rhs) {
      throw new Error("Invalid P-256 server public key: point not on curve");
    }
    const [sharedX] = this._toAffine(this._scalarMul(privBig, [sx, sy, 1n]));
    return this._bigTo32(sharedX);
  }

  // ==================== UltraSign & M2 ====================

  _ultraHash(inputBytes) {
    let a = 0xdeadbeef | 0;
    let b = 0x12345678 | 0;
    let c = 0xabcdef01 | 0;
    let d = 0xfeedcafe | 0;
    const padLen = (Math.floor((inputBytes.length + 9) / 64) + 1) * 64;
    const padded = new Uint8Array(padLen);
    padded.set(inputBytes);
    padded[inputBytes.length] = 0x80;
    const bits = BigInt(inputBytes.length) * 8n;
    for (let i = 0; i < 8; i++) {
      padded[padLen - 8 + i] = Number((bits >> BigInt(8 * i)) & 0xffn);
    }
    const rotl = (v, n) => (v << n) | (v >>> (32 - n));
    for (let off = 0; off < padLen; off += 4) {
      const w =
        padded[off] | (padded[off + 1] << 8) | (padded[off + 2] << 16) | (padded[off + 3] << 24);
      const t1 = (((b & a) | (~b & d)) + c + w) | 0;
      const t2 = (w + b + (t1 ^ a ^ d)) | 0;
      const t3 = (a + w + ((t2 & t1) | (~t2 & d))) | 0;
      d = rotl((w + d + (t2 ^ t1 ^ t3)) | 0, 11);
      a = rotl(t3, 3);
      c = rotl(t1, 5);
      b = rotl(t2, 7);
    }
    let out = "";
    const words = [c, b, a, d];
    for (let wi = 0; wi < words.length; wi++) {
      const word = words[wi];
      for (let s = 28; s >= 0; s -= 4) {
        out += BilibiliManga.ULTRA_HASH_ALPHABET[(word >>> s) & 15];
      }
    }
    return out;
  }

  _ultraKeystream(len) {
    const s = new Int32Array(256);
    for (let i = 0; i < 256; i++) s[i] = i;
    const k = [1, 3, 7];
    let j = 0;
    for (let i = 0; i < 256; i++) {
      j = (j + k[i % 3] + s[i]) & 255;
      const sw = s[j];
      s[j] = s[i];
      s[i] = sw ^ i;
    }
    const out = new Uint8Array(len);
    let i = 0;
    j = 0;
    for (let x = 0; x < len; x++) {
      i = (i + 1) & 255;
      j = (j + s[i]) & 255;
      const sw = s[i];
      s[i] = s[j];
      s[j] = sw;
      out[x] = s[(s[i] + s[j] + 1) & 255];
    }
    return out;
  }

  _ultraMaskBody(bodyBytes, alphabet) {
    const padding = (3 - (bodyBytes.length % 3)) % 3;
    const ks = this._ultraKeystream(bodyBytes.length);
    const bytes = new Uint8Array(bodyBytes.length + padding);
    for (let i = 0; i < bodyBytes.length; i++) {
      bytes[i] = bodyBytes[i] ^ ks[i];
    }
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const g = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      for (let s = 18; s >= 0; s -= 6) {
        out += alphabet[(g >>> s) & 63];
      }
    }
    return out + "=".repeat(padding);
  }

  _ultraSign(body, ts) {
    const tsBig = BigInt(ts);
    const qh = this._ultraHash(
      new Uint8Array(Convert.encodeUtf8("a810devicepcnov27platformweb" + tsBig.toString(16)))
    );
    const bh = this._ultraHash(
      new Uint8Array(Convert.encodeUtf8(body + (tsBig >> 7n).toString(2)))
    );
    const alpha =
      tsBig % 2n === 0n ? BilibiliManga.ULTRA_EVEN_ALPHA : BilibiliManga.ULTRA_ODD_ALPHA;
    const bodyBytes = new Uint8Array(Convert.encodeUtf8(body));
    const mbh = this._ultraHash(
      new Uint8Array(Convert.encodeUtf8(this._ultraMaskBody(bodyBytes, alpha)))
    );
    const tsByte = (shift) => Number((tsBig >> BigInt(shift)) & 0xffn);
    const seed = new Uint8Array([
      1, tsByte(23), 0, 0, 0, 2, bh.charCodeAt(11), 0, 0, 5, 0, 0, tsByte(24),
      7, tsByte(15), 7, 2, mbh.charCodeAt(19), qh.charCodeAt(23), tsByte(8),
      1, 1, 0, 6, 5, 0, 4, bh.charCodeAt(7), tsByte(31),
    ]);
    const s1 = new Uint8Array(seed.length + 2);
    s1.set(seed);
    s1[seed.length] = qh.charCodeAt(7);
    s1[seed.length + 1] = bh.charCodeAt(29);
    const s2 = new Uint8Array(seed.length + 1);
    s2.set(seed);
    s2[seed.length] = mbh.charCodeAt(31);
    const first = this._ultraHash(s1);
    const second = this._ultraHash(s2);
    const chars = (first.slice(0, 24) + second.slice(0, 24)).split("");
    const tsHex = tsBig.toString(16).padStart(11, "0");
    for (let i = 0; i < BilibiliManga.ULTRA_TS_POS.length; i++) {
      chars[BilibiliManga.ULTRA_TS_POS[i]] = tsHex[i];
    }
    return chars.join("");
  }

  _getM2() {
    let seed = this.loadData("m2Seed");
    if (typeof seed !== "number") {
      seed = randomInt(1, 0x7fffffff);
      this.saveData("m2Seed", seed);
    }
    // Deterministic seeded PRNG matching M2.kt
    let st = seed >>> 0;
    const nextInt = (max) => {
      st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
      return st % max;
    };
    const screens = [
      [1920, 1080],
      [1536, 864],
      [1366, 768],
      [2560, 1440],
      [1440, 900],
      [1280, 720],
    ];
    const [w, h] = screens[nextInt(screens.length)];
    const bars = 80 + nextInt(50);
    const mems = ["4", "8", "8", "8"];
    const cores = ["4", "8", "8", "12", "16"];
    const fields = [
      BilibiliManga.DEFAULT_UA,
      "zh-CN,zh,en-US,en",
      `x${w}y${h}c24p24`,
      mems[nextInt(mems.length)],
      cores[nextInt(cores.length)],
      "Google Inc.",
      "Win32",
      "#",
      "#",
      "Asia/Shanghai",
      nextInt(100) < 20 ? "true" : "false",
      "false",
      "#",
      `${w}x${h - bars}`,
      "false",
      "#",
      "#",
      "2",
      "0",
      "0",
      "0",
    ];
    const fp = JSON.stringify({
      bilibili_0: 1,
      bilibili_16: "Error|at g|at encodeM2Sync|at Object.generate",
      bilibili_17: fields.join("|"),
      bilibili_18:
        "C.de.1|C.ga.1|C.pa.1|C.ca.1|H.cm.1|H.tb.1|H.tL.1|H.tn.1|H.gt.1|O.tp.1|O.tb.1|O.cm.1|O.gt.1|O.de.1|O.ga.1|O.pa.1|O.ca.1|W.rs.1|W.gr.1|W.gn.1|W2.rs.1|W2.gr.1|W2.gn.1|U.cL.1|U.rL.1|w.Bb.1|H.ss.1|H.sg.1",
      bilibili_19: "r|v",
    });
    const b64 = Convert.encodeBase64(Convert.encodeUtf8(fp));
    let out = "";
    for (let i = 0; i < b64.length; i++) {
      const ch = b64[i];
      out += ch === "=" ? "z" : BilibiliManga.M2_MAP[BilibiliManga.M2_B64.indexOf(ch)];
    }
    return out;
  }

  _decryptBytesData(b64, buvid3, idField) {
    const buvidRaw = new Uint8Array(Convert.encodeUtf8(buvid3));
    const buvidFiltered = [];
    for (let i = 0; i < buvidRaw.length && buvidFiltered.length < 18; i += 2) {
      buvidFiltered.push(buvidRaw[i]);
    }
    const idRaw = new Uint8Array(Convert.encodeUtf8(String(idField)));
    const idTail = idRaw.slice(Math.max(0, idRaw.length - 3));
    const webBytes = new Uint8Array(Convert.encodeUtf8("web"));
    const key = new Uint8Array(24);
    key.fill(0x3d); // '='
    key.set(buvidFiltered, 0);
    key.set(webBytes, buvidFiltered.length);
    key.set(idTail, buvidFiltered.length + webBytes.length);
    const iv = key.slice(0, 16);
    const ctBuf = Convert.decodeBase64(b64);
    const decryptedRaw = Convert.decryptAesCbc(ctBuf, key.buffer, iv.buffer);
    if (!decryptedRaw) {
      throw new Error("Failed to decrypt Bilibili bytesData");
    }
    const padded = new Uint8Array(decryptedRaw);
    const padLen = padded[padded.length - 1];
    const unpadded =
      padLen >= 1 && padLen <= 16 && padLen <= padded.length
        ? padded.subarray(0, padded.length - padLen)
        : padded;
    const jsonStr = Convert.decodeUtf8(unpadded.buffer.slice(unpadded.byteOffset, unpadded.byteOffset + unpadded.byteLength));
    return JSON.parse(jsonStr);
  }

  // ==================== Network Helpers ====================

  async _ensureBuvid() {
    const cached3 = this.loadData("buvid3");
    const cached4 = this.loadData("buvid4");
    if (typeof cached3 === "string" && cached3.length > 0) {
      return { buvid3: cached3, buvid4: typeof cached4 === "string" ? cached4 : "" };
    }
    if (!this._buvidPromise) {
      this._buvidPromise = (async () => {
        const res = await Network.get(BilibiliManga.BUVI_URL, {
          "User-Agent": BilibiliManga.DEFAULT_UA,
          Referer: `${BilibiliManga.BASE_URL}/`,
        });
        if (res.status !== 200) {
          throw new Error(`Failed to fetch buvid: HTTP ${res.status}`);
        }
        const json = JSON.parse(res.body);
        const b3 = json?.data?.b_3;
        const b4 = json?.data?.b_4 || "";
        if (!b3) throw new Error("Missing buvid3 in spi response");
        this.saveData("buvid3", b3);
        this.saveData("buvid4", b4);
        Network.setCookies(BilibiliManga.BASE_URL, [
          new Cookie({ name: "buvid3", value: b3, domain: "manga.bilibili.com" }),
          new Cookie({ name: "buvid4", value: b4, domain: "manga.bilibili.com" }),
        ]);
        return { buvid3: b3, buvid4: b4 };
      })().finally(() => {
        this._buvidPromise = null;
      });
    }
    return await this._buvidPromise;
  }

  async _twirp(method, bodyObj, fromPath, idField = null) {
    const { buvid3, buvid4 } = await this._ensureBuvid();
    const body = JSON.stringify(bodyObj);
    let url = `${BilibiliManga.BASE_URL}/twirp/comic.v1.Comic/${method}?device=pc&platform=web`;
    if (idField !== null) {
      url += `&ultra_sign=${this._ultraSign(body, Date.now())}`;
    }
    url += "&nov=27&a=810";

    const headers = {
      "User-Agent": BilibiliManga.DEFAULT_UA,
      Referer: fromPath.startsWith("http") ? fromPath : `${BilibiliManga.BASE_URL}${fromPath}`,
      Origin: BilibiliManga.BASE_URL,
      "Content-Type": "application/json",
      Cookie: `buvid3=${buvid3}; buvid4=${buvid4}`,
    };
    if (idField !== null) {
      headers["x-bili-data-sn"] = BilibiliManga.DATA_SN;
    }

    const res = await Network.post(url, headers, body);
    if (res.status !== 200) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = JSON.parse(res.body);
    if (json.code !== 0) {
      if (json.code === 99) {
        throw new Error(
          `${json.msg || "请求失败"}（哔哩哔哩漫画接口校验 buvid Cookie，Web 端公共代理无法透传 Cookie 时会触发 code 99，推荐使用 Android、桌面端或 CLI）`
        );
      }
      throw new Error(json.msg || `Bilibili API error ${json.code}`);
    }
    if (json.bytesData) {
      return this._decryptBytesData(json.bytesData, buvid3, idField);
    }
    return json.data;
  }

  _stripHtmlTags(str) {
    return String(str || "").replace(/<[^>]+>/g, "").trim();
  }

  _parseClassPageItem(item) {
    return new Comic({
      id: String(item.season_id),
      title: item.title || "",
      subTitle: Array.isArray(item.author) ? item.author.join(" / ") : "",
      cover: (item.vertical_cover || "") + "@450w.webp",
      tags: Array.isArray(item.styles) ? item.styles : [],
    });
  }

  async _loadClassPage(page, order, styleId = -1, areaId = -1, isFinish = -1, specialTag = 0, isFree = -1) {
    const items = await this._twirp(
      "ClassPage",
      {
        style_id: styleId,
        area_id: areaId,
        is_finish: isFinish,
        order: order,
        special_tag: specialTag,
        page_num: page,
        page_size: BilibiliManga.PAGE_SIZE,
        is_free: isFree,
        m2: this._getM2(),
      },
      "/classify",
      String(styleId)
    );
    const list = Array.isArray(items) ? items : [];
    const comics = list.map((item) => this._parseClassPageItem(item));
    return {
      comics,
      maxPage: comics.length > 0 ? page + 1 : page,
    };
  }

  // ==================== Explore / Category / Search ====================

  explore = [
    {
      title: "热门",
      type: "multiPageComicList",
      load: async (page) => {
        return await this._loadClassPage(page || 1, 0);
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        return await this._loadClassPage(page || 1, 1);
      },
    },
  ];

  category = {
    title: "哔哩哔哩漫画",
    parts: [
      {
        name: "题材",
        type: "fixed",
        categories: [
          { label: "全部", target: { page: "category", attributes: { category: "全部", param: "style:-1" } } },
          { label: "热血", target: { page: "category", attributes: { category: "热血", param: "style:999" } } },
          { label: "古风", target: { page: "category", attributes: { category: "古风", param: "style:997" } } },
          { label: "玄幻", target: { page: "category", attributes: { category: "玄幻", param: "style:1016" } } },
          { label: "奇幻", target: { page: "category", attributes: { category: "奇幻", param: "style:998" } } },
          { label: "悬疑", target: { page: "category", attributes: { category: "悬疑", param: "style:1023" } } },
          { label: "都市", target: { page: "category", attributes: { category: "都市", param: "style:1002" } } },
          { label: "历史", target: { page: "category", attributes: { category: "历史", param: "style:1096" } } },
          { label: "武侠仙侠", target: { page: "category", attributes: { category: "武侠仙侠", param: "style:1092" } } },
          { label: "游戏竞技", target: { page: "category", attributes: { category: "游戏竞技", param: "style:1088" } } },
          { label: "悬疑灵异", target: { page: "category", attributes: { category: "悬疑灵异", param: "style:1081" } } },
          { label: "架空", target: { page: "category", attributes: { category: "架空", param: "style:1063" } } },
          { label: "青春", target: { page: "category", attributes: { category: "青春", param: "style:1060" } } },
          { label: "西幻", target: { page: "category", attributes: { category: "西幻", param: "style:1054" } } },
          { label: "现代", target: { page: "category", attributes: { category: "现代", param: "style:1048" } } },
          { label: "正能量", target: { page: "category", attributes: { category: "正能量", param: "style:1028" } } },
          { label: "科幻", target: { page: "category", attributes: { category: "科幻", param: "style:1015" } } },
        ],
      },
      {
        name: "地区",
        type: "fixed",
        categories: [
          { label: "大陆", target: { page: "category", attributes: { category: "大陆", param: "area:1" } } },
          { label: "日本", target: { page: "category", attributes: { category: "日本", param: "area:2" } } },
          { label: "韩国", target: { page: "category", attributes: { category: "韩国", param: "area:6" } } },
          { label: "其他", target: { page: "category", attributes: { category: "其他", param: "area:5" } } },
        ],
      },
      {
        name: "进度与收费",
        type: "fixed",
        categories: [
          { label: "连载", target: { page: "category", attributes: { category: "连载", param: "finish:0" } } },
          { label: "完结", target: { page: "category", attributes: { category: "完结", param: "finish:1" } } },
          { label: "免费", target: { page: "category", attributes: { category: "免费", param: "free:1" } } },
          { label: "付费", target: { page: "category", attributes: { category: "付费", param: "free:2" } } },
          { label: "等就免费", target: { page: "category", attributes: { category: "等就免费", param: "free:3" } } },
          { label: "番剧原作", target: { page: "category", attributes: { category: "番剧原作", param: "special:2" } } },
          { label: "漫画人", target: { page: "category", attributes: { category: "漫画人", param: "special:3" } } },
        ],
      },
    ],
    enableRankingPage: true,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      let styleId = -1;
      let areaId = -1;
      let isFinish = -1;
      let isFree = -1;
      let specialTag = 0;

      if (param && param.includes(":")) {
        const [k, v] = param.split(":");
        const num = Number(v);
        if (k === "style") styleId = num;
        else if (k === "area") areaId = num;
        else if (k === "finish") isFinish = num;
        else if (k === "free") isFree = num;
        else if (k === "special") specialTag = num;
      }

      const order = options && options[0] != null ? Number(options[0]) : 0;
      const areaOpt = options && options[1] != null ? Number(options[1]) : -1;
      const finishOpt = options && options[2] != null ? Number(options[2]) : -1;
      const freeOpt = options && options[3] != null ? Number(options[3]) : -1;

      if (areaOpt !== -1) areaId = areaOpt;
      if (finishOpt !== -1) isFinish = finishOpt;
      if (freeOpt !== -1) isFree = freeOpt;

      return await this._loadClassPage(page || 1, order, styleId, areaId, isFinish, specialTag, isFree);
    },
    optionList: [
      {
        label: "排序",
        options: ["0-人气推荐", "1-更新时间", "3-上架时间"],
      },
      {
        label: "地区",
        options: ["-1-全部", "1-大陆", "2-日本", "6-韩国", "5-其他"],
      },
      {
        label: "进度",
        options: ["-1-全部", "0-连载", "1-完结"],
      },
      {
        label: "收费",
        options: ["-1-全部", "1-免费", "2-付费", "3-等就免费"],
      },
    ],
    ranking: {
      options: ["0-人气推荐", "1-更新时间", "3-上架时间"],
      load: async (option, page) => {
        return await this._loadClassPage(page || 1, Number(option || 0));
      },
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const p = page || 1;
      const kw = String(keyword || "").trim();
      if (!kw) {
        return await this._loadClassPage(p, 0);
      }
      const from = `/search?keyword=${encodeURIComponent(kw)}`;
      const result = await this._twirp(
        "Search",
        { key_word: kw, page_num: p, page_size: BilibiliManga.PAGE_SIZE },
        from
      );
      const list = Array.isArray(result?.list) ? result.list : [];
      const totalNum = Number(result?.total_num || 0);
      const comics = list.map((item) => {
        const title =
          item.real_title && item.real_title.trim().length > 0
            ? item.real_title
            : this._stripHtmlTags(item.title);
        return new Comic({
          id: String(item.id),
          title: title,
          subTitle: Array.isArray(item.author_name) ? item.author_name.join(" / ") : "",
          cover: (item.vertical_cover || "") + "@450w.webp",
          tags: Array.isArray(item.styles) ? item.styles : [],
        });
      });
      return {
        comics,
        maxPage: p * BilibiliManga.PAGE_SIZE < totalNum ? p + 1 : Math.max(p, 1),
      };
    },
  };

  // ==================== Comic Details & Chapters ====================

  comic = {
    loadInfo: async (id) => {
      const comicId = Number(String(id).replace(/^mc/i, ""));
      const comic = await this._twirp(
        "ComicDetail",
        { comic_id: comicId },
        `/detail/mc${comicId}`,
        String(comicId)
      );

      const showLocked = Boolean(this.loadSetting("showLockedChapters"));
      const rawEps = Array.isArray(comic.ep_list) ? comic.ep_list : [];
      const chapters = new Map();
      // API returns episodes newest-first; reverse so reading order is oldest-first.
      for (let i = rawEps.length - 1; i >= 0; i--) {
        const ep = rawEps[i];
        const isPaywalled = Boolean(ep.is_locked) && !ep.is_in_free;
        if (!showLocked && isPaywalled) continue;
        const short = String(ep.short_title || "").trim();
        const epTitle = String(ep.title || "").trim();
        const label = /^(?:\d+|[０-９]+)$/.test(short) ? `第${short}话` : short;
        let name = isPaywalled ? "🔒 " : "";
        if (!epTitle || epTitle === short) {
          name += label;
        } else if (epTitle.startsWith(label)) {
          name += epTitle;
        } else {
          name += `${label} ${epTitle}`;
        }
        chapters.set(String(ep.id), name.trim());
      }

      const tags = new Map();
      const authors = Array.isArray(comic.author_name) ? comic.author_name.filter(Boolean) : [];
      if (authors.length > 0) tags.set("作者", authors);
      tags.set("状态", [comic.is_finish === 1 ? "已完结" : "连载中"]);
      const genreSet = new Set();
      if (Array.isArray(comic.styles)) {
        comic.styles.forEach((s) => s && genreSet.add(s));
      }
      if (Array.isArray(comic.story_elems)) {
        comic.story_elems.forEach((e) => e?.name && genreSet.add(e.name));
      }
      if (genreSet.size > 0) tags.set("标签", Array.from(genreSet));

      const descParts = [];
      if (comic.is_finish !== 1 && comic.renewal_time) descParts.push(comic.renewal_time);
      if (comic.introduction) descParts.push(comic.introduction);
      if (comic.classic_lines) descParts.push(comic.classic_lines);
      if (Array.isArray(comic.comic_alias) && comic.comic_alias.length > 0) {
        descParts.push(`别名：${comic.comic_alias.join("、")}`);
      }

      const recommend = [];
      if (Array.isArray(comic.series_info?.comics)) {
        for (const sc of comic.series_info.comics) {
          if (sc.comic_id && sc.comic_id !== comic.id) {
            recommend.push(
              new Comic({
                id: String(sc.comic_id),
                title: sc.title || "",
                cover: "",
              })
            );
          }
        }
      }

      return new ComicDetails({
        title: comic.title || "",
        subTitle: authors.join(" / "),
        cover: (comic.vertical_cover || "") + "@450w.webp",
        description: descParts.join("\n\n"),
        tags,
        chapters,
        recommend: recommend.length > 0 ? recommend : null,
        url: `${BilibiliManga.BASE_URL}/detail/mc${comic.id}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const epNum = Number(epId);
      const data = await this._twirp(
        "GetImageIndex",
        { ep_id: epNum, m2: this._getM2() },
        `/mc${comicId}/${epNum}`,
        String(epNum)
      );
      const imgs = Array.isArray(data?.images) ? data.images : [];
      return {
        images: imgs.map((img) => {
          const p = String(img?.path || "");
          return p.startsWith("/") ? `https://manga.hdslb.com${p}` : p;
        }),
      };
    },

    onImageLoad: async (imageKey, comicId, epId) => {
      const imagePath = String(imageKey || "").replace(/^https?:\/\/manga\.hdslb\.com(?=\/)/, "");
      const quality = this.loadSetting("imageQuality") ?? "@1100w.avif";
      const { privBig, m1 } = this._getKeyPair();
      const urls = JSON.stringify([`${imagePath}${quality}`]);
      const tokens = await this._twirp(
        "ImageToken",
        { urls, m1 },
        `/mc${comicId}/${epId}`,
        urls
      );
      const token = Array.isArray(tokens) ? tokens[0] : null;
      if (!token?.complete_url) {
        throw new Error("ImageToken returned empty complete_url");
      }

      const sep = token.complete_url.includes("?") ? "&" : "?";
      const finalUrl = `${token.complete_url}${sep}code=DanmakuInfo`;

      const cpxMatch = /[?&]cpx=([^&]+)/.exec(finalUrl);
      const tsMatch = /[?&]ts=([^&]+)/.exec(finalUrl);

      if (!cpxMatch) {
        return {
          url: finalUrl,
          headers: {
            "User-Agent": BilibiliManga.DEFAULT_UA,
            Referer: `${BilibiliManga.BASE_URL}/`,
          },
        };
      }

      const cpxB64 = decodeURIComponent(cpxMatch[1]);
      const tsVal = tsMatch ? parseInt(tsMatch[1], 16) : 0;

      return {
        url: finalUrl,
        headers: {
          "User-Agent": BilibiliManga.DEFAULT_UA,
          Referer: `${BilibiliManga.BASE_URL}/`,
        },
        onResponse: (buffer) => {
          const enc = new Uint8Array(buffer);
          const MARKER_COUNT = 69;
          const imageLength = enc.length - 1 - MARKER_COUNT;
          if (imageLength <= MARKER_COUNT) {
            throw new Error("Encrypted Bilibili image too short");
          }
          const modeByte = enc[0];
          const MODES = {
            3: { kind: "ctr", ivOff: 25, encLen: 25600 },
            6: { kind: "cbc", ivOff: 33, encLen: 21520 },
            7: { kind: "ctr", ivOff: 25, encLen: 25600 },
            8: { kind: "ctr", ivOff: 31, encLen: 25600 },
          };
          const mode = MODES[modeByte];
          if (!mode) {
            throw new Error(`Unknown Bilibili image mode: ${modeByte}`);
          }

          // Marker positions via 32-bit LCG (Numerical Recipes)
          let state = BigInt(tsVal - imageLength - MARKER_COUNT) & 0xffffffffn;
          const posSet = new Set();
          while (posSet.size < MARKER_COUNT) {
            state = (state * 1664525n + 1013904223n) & 0xffffffffn;
            posSet.add(Math.floor((Number(state) / 4294967296.0) * imageLength));
          }
          const markers = Array.from(posSet).sort((a, b) => a - b);

          const serverKey = new Uint8Array(65);
          for (let i = 0; i < 65; i++) {
            serverKey[i] = enc[1 + markers[4 + i]];
          }

          const stripped = new Uint8Array(imageLength);
          let src = 0;
          let dst = 0;
          for (let i = 0; i < markers.length; i++) {
            const m = markers[i];
            const len = m - src;
            if (len > 0) {
              stripped.set(enc.subarray(1 + src, 1 + m), dst);
              dst += len;
            }
            src = m + 1;
          }
          if (1 + src < enc.length) {
            stripped.set(enc.subarray(1 + src), dst);
          }

          const secret = this._computeSharedSecret(serverKey, privBig);
          const cpxBytes = new Uint8Array(Convert.decodeBase64(cpxB64));
          const iv = cpxBytes.subarray(mode.ivOff, mode.ivOff + 16);
          const headLen = Math.min(mode.encLen, imageLength);
          const head = stripped.subarray(0, headLen);

          let plainHead;
          if (mode.kind === "ctr") {
            const numBlocks = Math.ceil(headLen / 16);
            const ctrBlocks = new Uint8Array(numBlocks * 16);
            const counter = iv.slice();
            for (let b = 0; b < numBlocks; b++) {
              ctrBlocks.set(counter, b * 16);
              for (let k = 15; k >= 0; k--) {
                counter[k] = (counter[k] + 1) & 0xff;
                if (counter[k] !== 0) break;
              }
            }
            const ksBuf = Convert.encryptAesEcb(ctrBlocks.buffer, secret.buffer);
            if (!ksBuf) throw new Error("AES-CTR keystream failed");
            const ks = new Uint8Array(ksBuf);
            plainHead = new Uint8Array(headLen);
            for (let i = 0; i < headLen; i++) {
              plainHead[i] = head[i] ^ ks[i];
            }
          } else {
            const rawBuf = Convert.decryptAesCbc(
              head.buffer.slice(head.byteOffset, head.byteOffset + head.byteLength),
              secret.buffer,
              iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength)
            );
            if (!rawBuf) throw new Error("AES-CBC image head decrypt failed");
            const raw = new Uint8Array(rawBuf);
            const pad = raw[raw.length - 1];
            plainHead =
              pad >= 1 && pad <= 16 && pad <= raw.length
                ? raw.subarray(0, raw.length - pad)
                : raw;
          }

          const tailLen = imageLength - headLen;
          const out = new Uint8Array(plainHead.length + tailLen);
          out.set(plainHead, 0);
          if (tailLen > 0) {
            out.set(stripped.subarray(headLen), plainHead.length);
          }
          return out.buffer;
        },
      };
    },

    link: {
      domains: ["manga.bilibili.com"],
      linkToId: (url) => {
        const m = /\/mc(\d+)/i.exec(url);
        return m ? m[1] : null;
      },
    },
  };
}
