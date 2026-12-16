// deepsplay.js 0.6.1 for the local preview of this repository, made by
// dev/patch-lib.py from deepsplay's priv/lib/deepsplay.js. Do not edit; run
// the script again for a new deepsplay version. Deepsplay.state works without
// the deepsplay server, see the script.
(() => {
  var __defProp = Object.defineProperty;
  var __typeError = (msg) => {
    throw TypeError(msg);
  };
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
  var __accessCheck = (obj, member, msg) => member.has(obj) || __typeError("Cannot " + msg);
  var __privateGet = (obj, member, getter) => (__accessCheck(obj, member, "read from private field"), getter ? getter.call(obj) : member.get(obj));
  var __privateAdd = (obj, member, value) => member.has(obj) ? __typeError("Cannot add the same private member more than once") : member instanceof WeakSet ? member.add(obj) : member.set(obj, value);
  var __privateSet = (obj, member, value, setter) => (__accessCheck(obj, member, "write to private field"), setter ? setter.call(obj, value) : member.set(obj, value), value);

  // vendor/smol-toml/error.js
  function getLineColFromPtr(string, ptr) {
    let lines = string.slice(0, ptr).split(/\r?\n/);
    return [lines.length, lines.pop().length + 1];
  }
  function makeCodeBlock(string, line, column) {
    let lines = string.split(/\r?\n/);
    let codeblock = "";
    let numberLen = (Math.log10(line + 1) | 0) + 1;
    for (let i = line - 1; i <= line + 1; i++) {
      let l = lines[i - 1];
      if (!l)
        continue;
      codeblock += i.toString().padEnd(numberLen, " ");
      codeblock += ":  ";
      codeblock += l;
      codeblock += "\n";
      if (i === line) {
        codeblock += " ".repeat(numberLen + column + 2);
        codeblock += "^\n";
      }
    }
    return codeblock;
  }
  var TomlError = class _TomlError extends Error {
    constructor(message, options) {
      const [line, column] = getLineColFromPtr(options.toml, options.ptr);
      const codeblock = makeCodeBlock(options.toml, line, column);
      super(`Invalid TOML document: ${message}

${codeblock}`, options);
      __publicField(this, "line");
      __publicField(this, "column");
      __publicField(this, "codeblock");
      this.line = line;
      this.column = column;
      this.codeblock = codeblock;
    }
    /** @internal */
    static x(message, ctx, ptr) {
      throw new _TomlError(message, { toml: ctx.s, ptr: ptr ?? ctx.p });
    }
  };

  // vendor/smol-toml/primitive.js
  function parseString(ctx) {
    let startPtr = ctx.p;
    let c = ctx.s.charCodeAt(ctx.p++);
    let first = c;
    let isLiteral = c === 39;
    let isMultiline = c === ctx.s.charCodeAt(ctx.p) && c === ctx.s.charCodeAt(ctx.p + 1);
    if (isMultiline) {
      if ((c = ctx.s.charCodeAt(ctx.p += 2)) === 10)
        ctx.p++;
      else if (c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10)
        ctx.p += 2;
    }
    let parsed = "";
    let sliceStart = ctx.p;
    let state2 = 0;
    for (; ctx.p < ctx.s.length; ctx.p++) {
      c = ctx.s.charCodeAt(ctx.p);
      if (isMultiline && (c === 10 || c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10)) {
        state2 = state2 && 3;
      } else if (c < 32 && c !== 9 || c === 127) {
        TomlError.x("control characters are not allowed in strings", ctx);
      } else if ((!state2 || state2 === 3) && c === first && (!isMultiline || ctx.s.charCodeAt(ctx.p + 1) === first && ctx.s.charCodeAt(ctx.p + 2) === first)) {
        if (isMultiline) {
          if (ctx.s.charCodeAt(ctx.p + 3) === first)
            ctx.p++;
          if (ctx.s.charCodeAt(ctx.p + 3) === first)
            ctx.p++;
        }
        if (!state2) {
          let s = ctx.s.slice(sliceStart, ctx.p);
          parsed = parsed ? parsed + s : s;
        }
        ctx.p += isMultiline ? 3 : 1;
        return parsed;
      } else if (!state2) {
        if (!isLiteral && c === 92) {
          parsed += ctx.s.slice(sliceStart, sliceStart = ctx.p);
          state2 = 1;
        }
      } else if (state2 === 1) {
        if (c === 120 || c === 117 || c === 85) {
          let errPtr = ctx.p++ - 1;
          let value = 0;
          let len = c === 120 ? 2 : c === 117 ? 4 : 8;
          for (let j = 0; j < len; j++, ctx.p++) {
            let hex = ctx.s.charCodeAt(ctx.p);
            let digit = (
              /* 0-9 */
              hex >= 48 && hex <= 57 ? hex - 48 : (
                /* A-F */
                hex >= 65 && hex <= 70 ? hex - 65 + 10 : (
                  /* a-f */
                  hex >= 97 && hex <= 102 ? hex - 97 + 10 : -1
                )
              )
            );
            if (digit < 0)
              TomlError.x("invalid non-hex character in unicode escape", ctx);
            value = value << 4 | digit;
          }
          if (value < 0 || value > 1114111 || value >= 55296 && value <= 57343) {
            TomlError.x("invalid unicode escape", ctx, errPtr);
          }
          parsed += String.fromCodePoint(value);
          sliceStart = ctx.p--;
          state2 = 0;
        } else if (isMultiline && (c === 32 || c === 9)) {
          state2 = 2;
        } else {
          if (c === 98)
            parsed += "\b";
          else if (c === 116)
            parsed += "	";
          else if (c === 110)
            parsed += "\n";
          else if (c === 102)
            parsed += "\f";
          else if (c === 114)
            parsed += "\r";
          else if (c === 101)
            parsed += "\x1B";
          else if (c === 34)
            parsed += '"';
          else if (c === 92)
            parsed += "\\";
          else
            TomlError.x("unrecognised escape sequence", ctx);
          sliceStart = ctx.p + 1;
          state2 = 0;
        }
      } else if (c !== 32 && c !== 9) {
        if (state2 === 2)
          TomlError.x("invalid escape: only line-ending whitespace may be escaped", ctx, sliceStart);
        state2 = !isLiteral && c === 92 ? 1 : 0;
        sliceStart = ctx.p;
      }
    }
    TomlError.x("unfinished string", ctx, startPtr);
  }

  // vendor/smol-toml/date.js
  var DATE_TIME_RE = /^(\d{4}-\d{2}-\d{2})?[Tt ]?(?:(\d{2}):\d{2}(?::\d{2}(?:\.\d+)?)?)?(Z|z|[-+]\d{2}:\d{2})?$/i;
  var _hasDate, _hasTime, _offset;
  var _TomlDate = class _TomlDate extends Date {
    constructor(date, fasttype, unsafeDelim) {
      let hasDate = true;
      let hasTime = true;
      let offset = "Z";
      let c;
      if (typeof date === "string") {
        if (fasttype)
          prep: {
            if (fasttype < 3) {
              if (+date.slice(11, 13) > 23) {
                date = "";
                break prep;
              }
              if (fasttype === 2) {
                offset = null;
                date += "Z";
              } else if ((c = date.charCodeAt(date.length - 1)) !== 90 && c !== 122) {
                offset = date.slice(date.length - 6);
              }
              if (unsafeDelim)
                date = date.slice(0, 10) + "T" + date.slice(11);
            } else if (fasttype === 4) {
              date = +date.slice(0, 2) > 23 ? "" : `0000-01-01T${date}Z`;
            }
            hasDate = fasttype !== 4;
            hasTime = fasttype !== 3;
          }
        else {
          let match = date.match(DATE_TIME_RE);
          if (match) {
            if (!match[1]) {
              hasDate = false;
              date = `0000-01-01T${date}`;
            }
            hasTime = !!match[2];
            hasTime && date[10] === " " && (date = date.replace(" ", "T"));
            if (match[2] && +match[2] > 23) {
              date = "";
            } else {
              offset = match[3] || null;
              if (!offset && hasTime)
                date += "Z";
            }
          } else {
            date = "";
          }
        }
      }
      super(date);
      __privateAdd(this, _hasDate, false);
      __privateAdd(this, _hasTime, false);
      __privateAdd(this, _offset, null);
      if (!isNaN(this.getTime())) {
        __privateSet(this, _hasDate, hasDate);
        __privateSet(this, _hasTime, hasTime);
        __privateSet(this, _offset, offset);
      }
    }
    isDateTime() {
      return __privateGet(this, _hasDate) && __privateGet(this, _hasTime);
    }
    isLocal() {
      return !__privateGet(this, _hasDate) || !__privateGet(this, _hasTime) || !__privateGet(this, _offset);
    }
    isDate() {
      return __privateGet(this, _hasDate) && !__privateGet(this, _hasTime);
    }
    isTime() {
      return __privateGet(this, _hasTime) && !__privateGet(this, _hasDate);
    }
    isValid() {
      return __privateGet(this, _hasDate) || __privateGet(this, _hasTime);
    }
    toISOString() {
      let iso = super.toISOString();
      if (this.isDate())
        return iso.slice(0, 10);
      if (this.isTime())
        return iso.slice(11, 23);
      if (__privateGet(this, _offset) === null)
        return iso.slice(0, -1);
      if (__privateGet(this, _offset) === "Z" || __privateGet(this, _offset) === "z")
        return iso;
      let offset = +__privateGet(this, _offset).slice(1, 3) * 60 + +__privateGet(this, _offset).slice(4, 6);
      offset = __privateGet(this, _offset)[0] === "-" ? offset : -offset;
      let offsetDate = new Date(this.getTime() - offset * 6e4);
      return offsetDate.toISOString().slice(0, -1) + __privateGet(this, _offset);
    }
    static wrapAsOffsetDateTime(jsDate, offset = "Z") {
      let date = new _TomlDate(jsDate);
      __privateSet(date, _offset, offset);
      return date;
    }
    static wrapAsLocalDateTime(jsDate) {
      let date = new _TomlDate(jsDate);
      __privateSet(date, _offset, null);
      return date;
    }
    static wrapAsLocalDate(jsDate) {
      let date = new _TomlDate(jsDate);
      __privateSet(date, _hasTime, false);
      __privateSet(date, _offset, null);
      return date;
    }
    static wrapAsLocalTime(jsDate) {
      let date = new _TomlDate(jsDate);
      __privateSet(date, _hasDate, false);
      __privateSet(date, _offset, null);
      return date;
    }
  };
  _hasDate = new WeakMap();
  _hasTime = new WeakMap();
  _offset = new WeakMap();
  var TomlDate = _TomlDate;

  // vendor/smol-toml/extract.js
  function isDigit(char, base = 10) {
    return base === 16 ? char > 47 && char < 58 || char > 64 && char < 71 || char > 96 && char < 103 : char > 47 && char < 48 + base;
  }
  function isEndOfValue(char, delim) {
    return char === 32 || char === 9 || char === 10 || char === 13 || // Structure end or next value delimiter
    delim && (char === delim || char === 44) || // Comment
    char === 35;
  }
  function extractValue(ctx, end) {
    let errPtr = ctx.p;
    let c = ctx.s.charCodeAt(ctx.p);
    if (c === 91 || c === 123) {
      ctx.d-- || TomlError.x("document contains excessively nested structures. aborting.", ctx);
      let value = c === 91 ? parseArray(ctx) : parseInlineTable(ctx);
      ctx.d++;
      return value;
    }
    if (c === 34 || c === 39) {
      return parseString(ctx);
    }
    if (c === 116) {
      if (ctx.s.charCodeAt(++ctx.p) !== 114 || ctx.s.charCodeAt(++ctx.p) !== 117 || ctx.s.charCodeAt(++ctx.p) !== 101)
        TomlError.x("invalid value", ctx, errPtr);
      return ctx.p++, true;
    }
    if (c === 102) {
      if (ctx.s.charCodeAt(++ctx.p) !== 97 || ctx.s.charCodeAt(++ctx.p) !== 108 || ctx.s.charCodeAt(++ctx.p) !== 115 || ctx.s.charCodeAt(++ctx.p) !== 101)
        TomlError.x("invalid value", ctx, errPtr);
      return ctx.p++, false;
    }
    if (c === 43 || c === 45) {
      return parseNumber(ctx, ctx.p, ctx.s.charCodeAt(++ctx.p), 44 - c, end);
    }
    if (ctx.s.charCodeAt(ctx.p + 4) === 45 && ctx.s.charCodeAt(ctx.p + 7) === 45) {
      return parseDate(ctx, c, end);
    }
    if (ctx.s.charCodeAt(ctx.p + 2) === 58) {
      return parseTime(ctx, c, end);
    }
    return parseNumber(ctx, ctx.p, c, 0, end);
  }
  function parseNumber(ctx, startPtr, startChr, sign, endChr) {
    let c = startChr;
    let state2 = 0;
    let hasUnderscores = false;
    if (c === 105) {
      if (ctx.s.charCodeAt(++ctx.p) !== 110 || ctx.s.charCodeAt(++ctx.p) !== 102)
        TomlError.x("invalid value", ctx, startPtr);
      return ctx.p++, (sign || 1) / 0;
    }
    if (c === 110) {
      if (ctx.s.charCodeAt(++ctx.p) !== 97 || ctx.s.charCodeAt(++ctx.p) !== 110)
        TomlError.x("invalid value", ctx, startPtr);
      return ctx.p++, NaN;
    }
    if (c === 48) {
      if (++ctx.p >= ctx.s.length || isEndOfValue(c = ctx.s.charCodeAt(ctx.p), endChr))
        return ctx.bi === true ? 0n : 0;
      if (!sign) {
        if (c === 120)
          return parseIntegerBaseN(ctx, startPtr, 16, endChr);
        else if (c === 98)
          return parseIntegerBaseN(ctx, startPtr, 2, endChr);
        else if (c === 111)
          return parseIntegerBaseN(ctx, startPtr, 8, endChr);
      }
      if (c === 46)
        state2 = 2;
      else if (c === 101 || c === 69)
        state2 = 4;
      else
        TomlError.x("illegal leading zero", ctx, startPtr);
    } else if (!isDigit(c))
      TomlError.x("invalid value", ctx, startPtr);
    while (++ctx.p < ctx.s.length && (c = ctx.s.charCodeAt(ctx.p), !isEndOfValue(c, endChr))) {
      if (!state2)
        state2 = 1;
      if (c === 95) {
        if (!(state2 & 1))
          TomlError.x("illegal underscore", ctx);
        state2 += 11;
        hasUnderscores = true;
      } else if (state2 === 1 && c === 46)
        state2 = 2;
      else if ((state2 === 1 || state2 === 3) && (c === 101 || c === 69))
        state2 = 4;
      else if (state2 === 4 && (c === 43 || c === 45)) {
        state2 = 6;
      } else if (!isDigit(c))
        TomlError.x(`illegal character in numeric literal`, ctx);
      else if (state2 > 9)
        state2 -= 11;
      else if (!(state2 & 1))
        state2++;
    }
    if (!state2) {
      let val = (startChr - 48) * (sign || 1);
      return ctx.bi === true ? BigInt(val) : val;
    }
    if (!(state2 & 1))
      TomlError.x("unfinished numeric value", ctx, startPtr);
    let str = ctx.s.slice(startPtr, ctx.p);
    if (hasUnderscores)
      str = str.replaceAll("_", "");
    return state2 > 1 ? parseFloat(str) : parseInteger(ctx, str, 10, startPtr);
  }
  function parseIntegerBaseN(ctx, startPtr, base, endChr) {
    let c, underscore = 1;
    while (++ctx.p < ctx.s.length && (c = ctx.s.charCodeAt(ctx.p), !isEndOfValue(c, endChr))) {
      if (c === 95) {
        if (underscore & 1)
          TomlError.x("illegal underscore", ctx);
        underscore = 3;
      } else if (!isDigit(c, base))
        TomlError.x(`illegal character in numeric literal`, ctx);
      else if (underscore & 1)
        underscore--;
    }
    if (underscore & 1)
      TomlError.x("unfinished numeric value", ctx);
    let str = ctx.s.slice(startPtr + 2, ctx.p);
    if (underscore)
      str = str.replaceAll("_", "");
    return parseInteger(ctx, str, base, startPtr);
  }
  function parseInteger(ctx, str, base, startPtr) {
    if (ctx.bi !== true)
      int: {
        let val = parseInt(str, base);
        if (!Number.isSafeInteger(val)) {
          if (ctx.bi)
            break int;
          TomlError.x("integer value cannot be represented losslessly", ctx, startPtr);
        }
        return val;
      }
    return base === 10 ? BigInt(str) : BigInt((base === 2 ? "0b" : base === 8 ? "0o" : "0x") + str);
  }
  function parseDate(ctx, c, endChr) {
    let startPtr = ctx.p++, unsafeSeparator;
    if (!isDigit(c) || !isDigit(ctx.s.charCodeAt(ctx.p++)) || !isDigit(ctx.s.charCodeAt(ctx.p++)) || !isDigit(ctx.s.charCodeAt(ctx.p++))) {
      return parseNumber(ctx, ctx.p = startPtr, c, 0, endChr);
    }
    ctx.p += 5;
    if (!isDigit(ctx.s.charCodeAt(ctx.p++)))
      TomlError.x("invalid date-time: date part is malformed", ctx, startPtr);
    if (ctx.p >= ctx.s.length || ((c = ctx.s.charCodeAt(ctx.p)) !== 32 || (unsafeSeparator = true, !isDigit(ctx.s.charCodeAt(ctx.p + 1)))) && c !== 84 && c !== 116) {
      let t2 = ctx.s.slice(startPtr, ctx.p);
      return readDate(ctx, t2, 3, false, startPtr);
    }
    if (ctx.s.charCodeAt(ctx.p += 3) !== 58)
      TomlError.x("invalid date-time: time part is malformed", ctx, startPtr);
    if (ctx.s.charCodeAt(ctx.p += 3) === 58)
      ctx.p += 3;
    if (ctx.s.charCodeAt(ctx.p) === 46)
      while (isDigit(ctx.s.charCodeAt(++ctx.p)))
        ;
    if (c = ctx.s.charCodeAt(ctx.p)) {
      if (c === 90 || c === 122) {
        let t2 = ctx.s.slice(startPtr, ++ctx.p);
        return readDate(ctx, t2, 1, unsafeSeparator, startPtr, "[+00:00]");
      }
      if (c === 43 || c === 45) {
        let t2 = ctx.s.slice(startPtr, ctx.p += 6);
        return readDate(ctx, t2, 1, unsafeSeparator, startPtr, !ctx.ld && "[" + ctx.s.slice(ctx.p - 6, ctx.p) + "]");
      }
    }
    let t = ctx.s.slice(startPtr, ctx.p);
    return readDate(ctx, t, 2, unsafeSeparator, startPtr);
  }
  function parseTime(ctx, c, endChr) {
    let start = ctx.p;
    if (!isDigit(c) || !isDigit(ctx.s.charCodeAt(++ctx.p))) {
      return parseNumber(ctx, --ctx.p, c, 0, endChr);
    }
    if (ctx.s.charCodeAt(ctx.p += 4) === 58)
      ctx.p += 3;
    if (ctx.s.charCodeAt(ctx.p) === 46)
      while (isDigit(ctx.s.charCodeAt(++ctx.p)))
        ;
    let t = ctx.s.slice(start, ctx.p);
    return readDate(ctx, t, 4, false, start);
  }
  function readDate(ctx, str, type, unsafeDelim, errPtr, temporalSuffix) {
    if (ctx.ld) {
      let date = new TomlDate(str, type, unsafeDelim);
      if (!date.isValid())
        TomlError.x("invalid date", ctx, errPtr);
      return date;
    }
    try {
      if (temporalSuffix)
        str += temporalSuffix;
      switch (type) {
        case 1:
          return Temporal.ZonedDateTime.from(str);
        case 2:
          return Temporal.PlainDateTime.from(str);
        case 3:
          return Temporal.PlainDate.from(str);
        case 4:
          return Temporal.PlainTime.from(str);
      }
    } catch (e) {
      TomlError.x(e instanceof Error ? e.message : "" + e, ctx, errPtr);
    }
  }

  // vendor/smol-toml/util.js
  function skipComment(ctx) {
    for (; ctx.p < ctx.s.length; ctx.p++) {
      let c = ctx.s.charCodeAt(ctx.p);
      if (c === 10)
        break;
      if (c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10) {
        ctx.p++;
        break;
      }
      if (c < 32 && c !== 9 || c === 127) {
        TomlError.x("control characters are not allowed in comments", ctx);
      }
    }
  }
  function skipVoid(ctx, banNewLines, banComments) {
    let c;
    while (ctx.p < ctx.s.length) {
      while (ctx.p < ctx.s.length && ((c = ctx.s.charCodeAt(ctx.p)) === 32 || c === 9 || !banNewLines && (c === 10 || c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10)))
        ctx.p++;
      if (banComments || c !== 35)
        break;
      skipComment(ctx);
    }
  }

  // vendor/smol-toml/struct.js
  function parseKey(ctx, end = 61) {
    let startPtr;
    let state2 = 0;
    let parsed = [];
    let sliceStart;
    let c = ctx.s.charCodeAt(startPtr = ctx.p);
    do {
      if (c === end) {
        if (!state2)
          TomlError.x("unexpected end of key", ctx);
        if (state2 === 1)
          parsed.push(ctx.s.slice(sliceStart, ctx.p));
        return ctx.p++, parsed;
      } else if (c === 46) {
        if (!state2)
          TomlError.x("illegal empty bare key", ctx);
        if (state2 === 1)
          parsed.push(ctx.s.slice(sliceStart, ctx.p));
        state2 = 0;
      } else if (!state2 && (c === 34 || c === 39)) {
        if (c === ctx.s.charCodeAt(ctx.p + 1) && c === ctx.s.charCodeAt(ctx.p + 2))
          TomlError.x("illegal quoted key: multiline strings are not allowed", ctx);
        parsed.push(parseString(ctx));
        state2 = 2;
        ctx.p--;
      } else if (c === 32 || c === 9) {
        if (state2 === 1) {
          parsed.push(ctx.s.slice(sliceStart, ctx.p));
          state2 = 2;
        }
      } else if (state2 === 2 || c < 48 && c !== 45 || c > 57 && c < 65 || c > 90 && c < 97 && c !== 95 || c > 122) {
        TomlError.x("illegal character in key", ctx);
      } else if (!state2) {
        state2 = 1;
        sliceStart = ctx.p;
      }
    } while (c = ctx.s.charCodeAt(++ctx.p));
    TomlError.x("incomplete key-value: cannot find end of key", ctx, startPtr);
  }
  function parseInlineTable(ctx) {
    let startPtr = ctx.p++;
    let res = /* @__PURE__ */ Object.create(null);
    let seen = /* @__PURE__ */ new Set();
    let c;
    while (ctx.p < ctx.s.length) {
      skipVoid(ctx);
      if ((c = ctx.s.charCodeAt(ctx.p)) === 125) {
        ctx.p++;
        return res;
      }
      let k;
      let t = res;
      let hasOwn = false;
      let errPtr = ctx.p;
      let key = parseKey(ctx);
      for (let i = 0; i < key.length; i++) {
        if (i)
          t = hasOwn ? t[k] : t[k] = /* @__PURE__ */ Object.create(null);
        k = key[i];
        if ((hasOwn = Object.hasOwn(t, k)) && (typeof t[k] !== "object" || seen.has(t[k]))) {
          TomlError.x("trying to redefine an already defined value", ctx, errPtr);
        }
        let unsafe = k === "__proto__";
        if (ctx.uk && (unsafe || k === "constructor")) {
          t = ctx.uk !== 1 && TomlError.x("document contains an unsafe property", ctx, errPtr);
          break;
        }
        if (!hasOwn && unsafe) {
          Object.defineProperty(t, k, { enumerable: true, configurable: true, writable: true });
        }
      }
      if (hasOwn) {
        TomlError.x("trying to redefine an already defined value", ctx, errPtr);
      }
      skipVoid(ctx, true, true);
      let value = extractValue(
        ctx,
        125
        /* } */
      );
      if (t && typeof (t[k] = value) === "object")
        seen.add(value);
      skipVoid(ctx);
      if ((c = ctx.s.charCodeAt(ctx.p++)) === 125) {
        return res;
      }
      if (c !== 44)
        TomlError.x("expected comma or end of structure", ctx, ctx.p - 1);
    }
    TomlError.x("unfinished table", ctx, startPtr);
  }
  function parseArray(ctx) {
    let startPtr = ctx.p++;
    let res = [];
    let c;
    while (ctx.p < ctx.s.length) {
      skipVoid(ctx);
      if ((c = ctx.s.charCodeAt(ctx.p)) === 93) {
        ctx.p++;
        return res;
      }
      res.push(extractValue(
        ctx,
        93
        /* ] */
      ));
      skipVoid(ctx);
      if ((c = ctx.s.charCodeAt(ctx.p++)) === 93) {
        return res;
      }
      if (c !== 44)
        TomlError.x("expected comma or end of structure", ctx, ctx.p - 1);
    }
    TomlError.x("unfinished array", ctx, startPtr);
  }

  // vendor/smol-toml/parse.js
  function peekTable(ctx, key, table, meta, type) {
    let t = table;
    let m = meta;
    let k;
    let hasOwn = false;
    let state2;
    for (let i = 0; i < key.length; i++) {
      if (i) {
        t = hasOwn ? t[k] : t[k] = /* @__PURE__ */ Object.create(null);
        m = (state2 = m[k]).c;
        if (type === 0 && (state2.t === 1 || state2.t === 2)) {
          return null;
        }
        if (state2.t === 2) {
          let l = t.length - 1;
          t = t[l];
          m = m[l].c;
        }
      }
      k = key[i];
      if ((hasOwn = Object.hasOwn(t, k)) && m[k]?.t === 0 && m[k]?.d) {
        return null;
      }
      if (!hasOwn) {
        let unsafe = k === "__proto__";
        if (ctx.uk && (unsafe || k === "constructor"))
          return false;
        if (unsafe) {
          Object.defineProperty(t, k, { enumerable: true, configurable: true, writable: true });
          Object.defineProperty(m, k, { enumerable: true, configurable: true, writable: true });
        }
        m[k] = {
          t: i < key.length - 1 && type === 2 ? 3 : type,
          d: false,
          i: 0,
          c: /* @__PURE__ */ Object.create(null)
        };
      }
    }
    state2 = m[k];
    if (state2.t !== type && !(type === 1 && state2.t === 3)) {
      return null;
    }
    if (type === 2) {
      if (!state2.d) {
        state2.d = true;
        t[k] = [];
      }
      t[k].push(t = /* @__PURE__ */ Object.create(null));
      state2.c[state2.i++] = state2 = { t: 1, d: false, i: 0, c: /* @__PURE__ */ Object.create(null) };
    }
    if (state2.d) {
      return null;
    }
    state2.d = true;
    if (type === 1) {
      t = hasOwn ? t[k] : t[k] = /* @__PURE__ */ Object.create(null);
    } else if (type === 0 && hasOwn) {
      return null;
    }
    return [k, t, state2.c];
  }
  function validateTablePeek(ctx, peek, ptr) {
    if (peek === null || ctx.uk === 2)
      TomlError.x(peek === null ? "trying to redefine an already defined table or value" : "document contains an unsafe property", ctx, ptr);
  }
  function parse(toml, options = {}) {
    let ctx = {
      s: toml,
      p: 0,
      d: options.maxDepth ?? 1e3,
      bi: options.integersAsBigInt ?? false,
      ld: options.useLegacyDate ?? true,
      uk: options.unsafeKeyBehaviour === "throw" ? 2 : options.unsafeKeyBehaviour === "drop" ? 1 : 0
    };
    let res = /* @__PURE__ */ Object.create(null);
    let meta = /* @__PURE__ */ Object.create(null);
    let tmp;
    let skipping = false;
    let tbl = res;
    let m = meta;
    if (toml.charCodeAt(0) === 65279)
      ctx.p++;
    skipVoid(ctx);
    while (ctx.p < toml.length) {
      if (toml.charCodeAt(ctx.p) === 91) {
        let isTableArray = toml.charCodeAt(++ctx.p) === 91;
        tmp = ctx.p += +isTableArray;
        skipping = false;
        let k = parseKey(
          ctx,
          93
          /* ] */
        );
        if (isTableArray) {
          if (toml.charCodeAt(ctx.p) !== 93) {
            TomlError.x("expected end of table array declaration", ctx);
          }
          ctx.p++;
        }
        let p = peekTable(
          ctx,
          k,
          res,
          meta,
          isTableArray ? 2 : 1
          /* Type.EXPLICIT */
        );
        if (!p) {
          validateTablePeek(ctx, p, tmp);
          skipping = true;
        } else {
          m = p[2];
          tbl = p[1];
        }
      } else {
        tmp = ctx.p;
        let k = parseKey(ctx);
        let p = peekTable(
          ctx,
          k,
          tbl,
          m,
          0
          /* Type.DOTTED */
        );
        if (!p && !skipping)
          validateTablePeek(ctx, p, tmp);
        skipVoid(ctx, true, true);
        let v = extractValue(ctx, void 0);
        if (p && !skipping)
          p[1][p[0]] = v;
      }
      skipVoid(ctx, true);
      if (ctx.p < toml.length && (tmp = toml.charCodeAt(ctx.p)) !== 10 && (tmp !== 13 || toml.charCodeAt(ctx.p + 1) !== 10)) {
        TomlError.x("each key-value declaration must be followed by an end-of-line", ctx);
      }
      skipVoid(ctx);
    }
    return res;
  }

  // lib/deepsplay.js
  var VERSION = "0.6.1";
  var BLOCK_ID = "deepsplay-page";
  var UNITS = { ms: 1, s: 1e3, m: 6e4, h: 36e5 };
  var TRUE = ["true", "1", "yes", "on", ""];
  var FALSE = ["false", "0", "no", "off"];
  var warn = (...args) => console.warn("deepsplay.js:", ...args);
  function parseDuration(text) {
    const m = /^(\d+)(ms|s|m|h)$/.exec(text);
    if (!m) return void 0;
    const ms = Number(m[1]) * UNITS[m[2]];
    return ms > 0 ? ms : void 0;
  }
  function clamp(value, def) {
    if (def.min !== void 0 && value < def.min) return def.min;
    if (def.max !== void 0 && value > def.max) return def.max;
    return value;
  }
  function cast(def, raw) {
    switch (def.type) {
      case "string":
        return raw;
      case "int":
        return /^-?\d+$/.test(raw) ? clamp(parseInt(raw, 10), def) : void 0;
      case "number":
        return /^-?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(raw) ? clamp(Number(raw), def) : void 0;
      case "bool": {
        const v = raw.toLowerCase();
        if (TRUE.includes(v)) return true;
        if (FALSE.includes(v)) return false;
        return void 0;
      }
      case "duration": {
        const ms = parseDuration(raw);
        return ms === void 0 ? void 0 : clamp(ms, def);
      }
      case "color":
        return castColor(raw);
      case "enum":
        return def.values.includes(raw) ? raw : void 0;
    }
    return void 0;
  }
  function castColor(raw) {
    const hex = /^#?([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(raw);
    if (hex) return "#" + hex[1].toLowerCase();
    if (/^[a-zA-Z]+$/.test(raw)) return raw.toLowerCase();
    return void 0;
  }
  var isNumber = (v) => typeof v === "number" && Number.isFinite(v);
  function normalizeLimit(def, value, key, name) {
    if (value === void 0) return void 0;
    if (def.type === "duration" && typeof value === "string") {
      const ms = parseDuration(value);
      if (ms !== void 0) return ms;
    } else if (["int", "number", "duration"].includes(def.type) && isNumber(value)) {
      return value;
    }
    warn(`parameter "${name}": invalid ${key}, ignored`);
    return void 0;
  }
  function normalizeDefault(def, value, name) {
    if (value === void 0) return void 0;
    const text = typeof value === "boolean" || isNumber(value) ? String(value) : value;
    const result = typeof text === "string" ? cast(def, text) : void 0;
    if (result === void 0) warn(`parameter "${name}": invalid default, ignored`);
    return result;
  }
  function normalizeParams(table) {
    const defs = {};
    if (table === void 0) return defs;
    if (typeof table !== "object" || Array.isArray(table)) {
      warn("params must be a table");
      return defs;
    }
    for (const [name, raw] of Object.entries(table)) {
      if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
        warn(`parameter "${name}" must be a table`);
        continue;
      }
      const def = { type: raw.type };
      if (!["string", "int", "number", "bool", "duration", "color", "enum"].includes(def.type)) {
        warn(`parameter "${name}": unknown type ${JSON.stringify(raw.type)}`);
        continue;
      }
      if (def.type === "enum") {
        const ok = Array.isArray(raw.values) && raw.values.length > 0;
        if (!ok || !raw.values.every((v) => typeof v === "string")) {
          warn(`parameter "${name}": enum needs a list of values`);
          continue;
        }
        def.values = raw.values;
      }
      def.min = normalizeLimit(def, raw.min, "min", name);
      def.max = normalizeLimit(def, raw.max, "max", name);
      def.default = normalizeDefault(def, raw.default, name);
      defs[name] = def;
    }
    return defs;
  }
  function definitionsFrom(toml, where) {
    try {
      return normalizeParams(parse(toml).params);
    } catch (error) {
      warn(`${where}: invalid TOML (${error.message})`);
      return {};
    }
  }
  function read(defs, search) {
    const query = new URLSearchParams(search);
    const values = {};
    for (const [name, def] of Object.entries(defs)) {
      let value = query.has(name) ? cast(def, query.get(name)) : void 0;
      if (value === void 0) value = def.default;
      if (value !== void 0) values[name] = value;
    }
    return values;
  }
  var pageValues = null;
  var helpers = {};
  function pageBlock() {
    const block = document.getElementById(BLOCK_ID);
    return block && block.type === "application/toml" ? block.textContent : null;
  }
  function pageDefinitions() {
    const toml = pageBlock();
    return toml === null ? {} : definitionsFrom(toml, "page block");
  }
  var MAX_NAME = 200;
  var MAX_CREDITS = 500;
  var MAX_LICENSE = 100;
  var MAX_DETAILS = 5e3;
  function metaText(data, key, max, where) {
    const value = data[key];
    if (value === void 0) return null;
    if (typeof value !== "string") {
      warn(`${where}: ${key} must be a string`);
      return null;
    }
    const text = value.trim();
    if (text === "") return null;
    if ([...text].length > max) {
      warn(`${where}: ${key} must be at most ${max} characters`);
      return null;
    }
    return text;
  }
  function metaAuthors(value, where) {
    if (value === void 0) return [];
    const names = typeof value === "string" ? [value] : value;
    if (!Array.isArray(names) || !names.every((name) => typeof name === "string")) {
      warn(`${where}: author must be a string or a list of strings`);
      return [];
    }
    const kept = [];
    for (const name of names.map((name2) => name2.trim()).filter((name2) => name2 !== "")) {
      if ([...name].length <= MAX_NAME) kept.push(name);
      else warn(`${where}: author names must be at most ${MAX_NAME} characters`);
    }
    return kept;
  }
  function metadataFrom(toml, fallbackTitle, where) {
    let data = {};
    if (toml !== null) {
      try {
        data = parse(toml);
      } catch (error) {
        warn(`${where}: invalid TOML (${error.message})`);
      }
    }
    const title = typeof data.title === "string" ? data.title : fallbackTitle || null;
    const description = typeof data.description === "string" ? data.description : null;
    return Object.freeze({
      title,
      description,
      details: metaText(data, "details", MAX_DETAILS, where),
      authors: Object.freeze(metaAuthors(data.author, where)),
      credits: metaText(data, "credits", MAX_CREDITS, where),
      license: metaText(data, "license", MAX_LICENSE, where)
    });
  }
  var pageMeta = null;
  function page() {
    if (pageMeta === null) pageMeta = metadataFrom(pageBlock(), document.title, "page block");
    return pageMeta;
  }
  function params(helperName) {
    if (helperName !== void 0) {
      if (!(helperName in helpers)) warn(`helper "${helperName}" is not registered`);
      return helpers[helperName] || {};
    }
    if (pageValues === null) pageValues = read(pageDefinitions(), location.search);
    return pageValues;
  }
  function helper(name, toml) {
    if (name in helpers) warn(`helper "${name}" is registered twice; the first one counts`);
    else helpers[name] = read(definitionsFrom(toml, `helper "${name}"`), location.search);
    return helpers[name];
  }
  function configBase(what) {
    const match = /^\/c\/([^/]+)\//.exec(location.pathname);
    if (!match) throw new Error(`Deepsplay.${what}: the page is not served by deepsplay`);
    return `/c/${match[1]}`;
  }
  function api(upstream, path = "") {
    const rest = path === "" || path.startsWith("/") ? path : "/" + path;
    return `${configBase("api")}/api/${encodeURIComponent(upstream)}${rest}`;
  }
  // ---------- local preview (tinker display, dev/patch-lib.py) ----------
  // Replaces state, which needs the deepsplay server.

  var UPDATE_ATTEMPTS = 10;
  var STATE_PREFIX = "deepsplay-dev-state:";
  var STATE_VERSION = "deepsplay-dev-state-version";
  var STATE_KEY = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
  var MAX_VALUE = 64 * 1024;
  function stateError(status, method, key, message) {
    const error = new Error(`Deepsplay.state: ${method} ${key}: ${status} ${message}`);
    error.status = status;
    return error;
  }
  function stateStorageKey(method, key) {
    configBase("state");
    if (!STATE_KEY.test(key)) throw stateError(400, method, key, "invalid key");
    return STATE_PREFIX + key;
  }
  function stateRead(method, key) {
    const raw = localStorage.getItem(stateStorageKey(method, key));
    return raw === null ? null : JSON.parse(raw);
  }
  function stateCheck(method, key, entry, { ifVersion, onlyNew } = {}) {
    if (ifVersion !== void 0 && (entry === null || entry.version !== Number(ifVersion)))
      throw stateError(412, method, key, "version does not match");
    if (onlyNew && entry !== null) throw stateError(412, method, key, "key exists");
  }
  function stateWrite(method, key, value) {
    const text = JSON.stringify(value === void 0 ? null : value);
    if (new Blob([text]).size > MAX_VALUE) throw stateError(413, method, key, "value too large");
    const version = Number(localStorage.getItem(STATE_VERSION) || 0) + 1;
    localStorage.setItem(STATE_VERSION, String(version));
    localStorage.setItem(stateStorageKey(method, key), JSON.stringify({ value: JSON.parse(text), version }));
    return version;
  }
  var state = Object.freeze({
    async entry(key) {
      const entry = stateRead("GET", key);
      return entry === null ? null : { value: entry.value, version: entry.version };
    },
    async get(key) {
      const entry = await state.entry(key);
      return entry === null ? void 0 : entry.value;
    },
    async set(key, value, opts = {}) {
      stateCheck("PUT", key, stateRead("PUT", key), opts);
      return stateWrite("PUT", key, value);
    },
    async delete(key, opts = {}) {
      stateCheck("DELETE", key, stateRead("DELETE", key), opts);
      localStorage.removeItem(stateStorageKey("DELETE", key));
    },
    async increment(key, by = 1) {
      if (typeof by !== "number") throw stateError(400, "POST", key, 'body must be {"increment": <number>}');
      const entry = stateRead("POST", key);
      const old = entry === null ? 0 : entry.value;
      if (typeof old !== "number") throw stateError(409, "POST", key, "value is not a number");
      stateWrite("POST", key, old + by);
      return old + by;
    },
    async list(prefix = "") {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const name = localStorage.key(i);
        if (name.startsWith(STATE_PREFIX + prefix)) {
          const key = name.slice(STATE_PREFIX.length);
          keys.push({ key, version: JSON.parse(localStorage.getItem(name)).version });
        }
      }
      return keys.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    },
    async update(key, fn) {
      for (let attempt = 1; ; attempt++) {
        const entry = await state.entry(key);
        const value = fn(entry === null ? void 0 : entry.value);
        const opts = entry === null ? { onlyNew: true } : { ifVersion: entry.version };
        try {
          await state.set(key, value, opts);
          return value;
        } catch (error) {
          if (error.status !== 412 || attempt >= UPDATE_ATTEMPTS) throw error;
        }
      }
    }
  });
  function done() {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ deepsplay: "done" }, location.origin);
    }
  }
  window.Deepsplay = Object.freeze({ version: VERSION, params, helper, page, api, state, done });
  window.DeepsplayDev = Object.freeze({ parseToml: parse, cast, normalizeParams });
})();
/*!
 * Copyright (c) Squirrel Chat et al., All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice, this
 *    list of conditions and the following disclaimer.
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the
 *    documentation and/or other materials provided with the distribution.
 * 3. Neither the name of the copyright holder nor the names of its contributors
 *    may be used to endorse or promote products derived from this software without
 *    specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
 * FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
 * DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
 * SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
 * CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
 * OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
 * OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */
