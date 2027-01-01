#!/usr/bin/env node
import { createRequire as __bcbCreateRequire } from 'node:module'; const require = __bcbCreateRequire(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/qrcode-terminal/vendor/QRCode/QRMode.js
var require_QRMode = __commonJS({
  "node_modules/qrcode-terminal/vendor/QRCode/QRMode.js"(exports, module) {
    module.exports = {
      MODE_NUMBER: 1 << 0,
      MODE_ALPHA_NUM: 1 << 1,
      MODE_8BIT_BYTE: 1 << 2,
      MODE_KANJI: 1 << 3
    };
  }
});

// node_modules/qrcode-terminal/vendor/QRCode/QR8bitByte.js
var require_QR8bitByte = __commonJS({
  "node_modules/qrcode-terminal/vendor/QRCode/QR8bitByte.js"(exports, module) {
    var QRMode = require_QRMode();
    function QR8bitByte(data) {
      this.mode = QRMode.MODE_8BIT_BYTE;
      this.data = data;
    }
    QR8bitByte.prototype = {
      getLength: function() {
        return this.data.length;
      },
      write: function(buffer) {
        for (var i = 0; i < this.data.length; i++) {
          buffer.put(this.data.charCodeAt(i), 8);
        }
      }
    };
    module.exports = QR8bitByte;
  }
});

// node_modules/qrcode-terminal/vendor/QRCode/QRMath.js
var require_QRMath = __commonJS({
  "node_modules/qrcode-terminal/vendor/QRCode/QRMath.js"(exports, module) {
    var QRMath = {
      glog: function(n) {
        if (n < 1) {
          throw new Error("glog(" + n + ")");
        }
        return QRMath.LOG_TABLE[n];
      },
      gexp: function(n) {
        while (n < 0) {
          n += 255;
        }
        while (n >= 256) {
          n -= 255;
        }
        return QRMath.EXP_TABLE[n];
      },
      EXP_TABLE: new Array(256),
      LOG_TABLE: new Array(256)
    };
    for (i = 0; i < 8; i++) {
      QRMath.EXP_TABLE[i] = 1 << i;
    }
    var i;
    for (i = 8; i < 256; i++) {
      QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4] ^ QRMath.EXP_TABLE[i - 5] ^ QRMath.EXP_TABLE[i - 6] ^ QRMath.EXP_TABLE[i - 8];
    }
    var i;
    for (i = 0; i < 255; i++) {
      QRMath.LOG_TABLE[QRMath.EXP_TABLE[i]] = i;
    }
    var i;
    module.exports = QRMath;
  }
});

// node_modules/qrcode-terminal/vendor/QRCode/QRPolynomial.js
var require_QRPolynomial = __commonJS({
  "node_modules/qrcode-terminal/vendor/QRCode/QRPolynomial.js"(exports, module) {
    var QRMath = require_QRMath();
    function QRPolynomial(num, shift) {
      if (num.length === void 0) {
        throw new Error(num.length + "/" + shift);
      }
      var offset = 0;
      while (offset < num.length && num[offset] === 0) {
        offset++;
      }
      this.num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i++) {
        this.num[i] = num[i + offset];
      }
    }
    QRPolynomial.prototype = {
      get: function(index) {
        return this.num[index];
      },
      getLength: function() {
        return this.num.length;
      },
      multiply: function(e) {
        var num = new Array(this.getLength() + e.getLength() - 1);
        for (var i = 0; i < this.getLength(); i++) {
          for (var j2 = 0; j2 < e.getLength(); j2++) {
            num[i + j2] ^= QRMath.gexp(QRMath.glog(this.get(i)) + QRMath.glog(e.get(j2)));
          }
        }
        return new QRPolynomial(num, 0);
      },
      mod: function(e) {
        if (this.getLength() - e.getLength() < 0) {
          return this;
        }
        var ratio = QRMath.glog(this.get(0)) - QRMath.glog(e.get(0));
        var num = new Array(this.getLength());
        for (var i = 0; i < this.getLength(); i++) {
          num[i] = this.get(i);
        }
        for (var x = 0; x < e.getLength(); x++) {
          num[x] ^= QRMath.gexp(QRMath.glog(e.get(x)) + ratio);
        }
        return new QRPolynomial(num, 0).mod(e);
      }
    };
    module.exports = QRPolynomial;
  }
});

// node_modules/qrcode-terminal/vendor/QRCode/QRMaskPattern.js
var require_QRMaskPattern = __commonJS({
  "node_modules/qrcode-terminal/vendor/QRCode/QRMaskPattern.js"(exports, module) {
    module.exports = {
      PATTERN000: 0,
      PATTERN001: 1,
      PATTERN010: 2,
      PATTERN011: 3,
      PATTERN100: 4,
      PATTERN101: 5,
      PATTERN110: 6,
      PATTERN111: 7
    };
  }
});

// node_modules/qrcode-terminal/vendor/QRCode/QRUtil.js
var require_QRUtil = __commonJS({
  "node_modules/qrcode-terminal/vendor/QRCode/QRUtil.js"(exports, module) {
    var QRMode = require_QRMode();
    var QRPolynomial = require_QRPolynomial();
    var QRMath = require_QRMath();
    var QRMaskPattern = require_QRMaskPattern();
    var QRUtil = {
      PATTERN_POSITION_TABLE: [
        [],
        [6, 18],
        [6, 22],
        [6, 26],
        [6, 30],
        [6, 34],
        [6, 22, 38],
        [6, 24, 42],
        [6, 26, 46],
        [6, 28, 50],
        [6, 30, 54],
        [6, 32, 58],
        [6, 34, 62],
        [6, 26, 46, 66],
        [6, 26, 48, 70],
        [6, 26, 50, 74],
        [6, 30, 54, 78],
        [6, 30, 56, 82],
        [6, 30, 58, 86],
        [6, 34, 62, 90],
        [6, 28, 50, 72, 94],
        [6, 26, 50, 74, 98],
        [6, 30, 54, 78, 102],
        [6, 28, 54, 80, 106],
        [6, 32, 58, 84, 110],
        [6, 30, 58, 86, 114],
        [6, 34, 62, 90, 118],
        [6, 26, 50, 74, 98, 122],
        [6, 30, 54, 78, 102, 126],
        [6, 26, 52, 78, 104, 130],
        [6, 30, 56, 82, 108, 134],
        [6, 34, 60, 86, 112, 138],
        [6, 30, 58, 86, 114, 142],
        [6, 34, 62, 90, 118, 146],
        [6, 30, 54, 78, 102, 126, 150],
        [6, 24, 50, 76, 102, 128, 154],
        [6, 28, 54, 80, 106, 132, 158],
        [6, 32, 58, 84, 110, 136, 162],
        [6, 26, 54, 82, 110, 138, 166],
        [6, 30, 58, 86, 114, 142, 170]
      ],
      G15: 1 << 10 | 1 << 8 | 1 << 5 | 1 << 4 | 1 << 2 | 1 << 1 | 1 << 0,
      G18: 1 << 12 | 1 << 11 | 1 << 10 | 1 << 9 | 1 << 8 | 1 << 5 | 1 << 2 | 1 << 0,
      G15_MASK: 1 << 14 | 1 << 12 | 1 << 10 | 1 << 4 | 1 << 1,
      getBCHTypeInfo: function(data) {
        var d = data << 10;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) >= 0) {
          d ^= QRUtil.G15 << QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15);
        }
        return (data << 10 | d) ^ QRUtil.G15_MASK;
      },
      getBCHTypeNumber: function(data) {
        var d = data << 12;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) >= 0) {
          d ^= QRUtil.G18 << QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18);
        }
        return data << 12 | d;
      },
      getBCHDigit: function(data) {
        var digit = 0;
        while (data !== 0) {
          digit++;
          data >>>= 1;
        }
        return digit;
      },
      getPatternPosition: function(typeNumber) {
        return QRUtil.PATTERN_POSITION_TABLE[typeNumber - 1];
      },
      getMask: function(maskPattern, i, j2) {
        switch (maskPattern) {
          case QRMaskPattern.PATTERN000:
            return (i + j2) % 2 === 0;
          case QRMaskPattern.PATTERN001:
            return i % 2 === 0;
          case QRMaskPattern.PATTERN010:
            return j2 % 3 === 0;
          case QRMaskPattern.PATTERN011:
            return (i + j2) % 3 === 0;
          case QRMaskPattern.PATTERN100:
            return (Math.floor(i / 2) + Math.floor(j2 / 3)) % 2 === 0;
          case QRMaskPattern.PATTERN101:
            return i * j2 % 2 + i * j2 % 3 === 0;
          case QRMaskPattern.PATTERN110:
            return (i * j2 % 2 + i * j2 % 3) % 2 === 0;
          case QRMaskPattern.PATTERN111:
            return (i * j2 % 3 + (i + j2) % 2) % 2 === 0;
          default:
            throw new Error("bad maskPattern:" + maskPattern);
        }
      },
      getErrorCorrectPolynomial: function(errorCorrectLength) {
        var a = new QRPolynomial([1], 0);
        for (var i = 0; i < errorCorrectLength; i++) {
          a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0));
        }
        return a;
      },
      getLengthInBits: function(mode, type) {
        if (1 <= type && type < 10) {
          switch (mode) {
            case QRMode.MODE_NUMBER:
              return 10;
            case QRMode.MODE_ALPHA_NUM:
              return 9;
            case QRMode.MODE_8BIT_BYTE:
              return 8;
            case QRMode.MODE_KANJI:
              return 8;
            default:
              throw new Error("mode:" + mode);
          }
        } else if (type < 27) {
          switch (mode) {
            case QRMode.MODE_NUMBER:
              return 12;
            case QRMode.MODE_ALPHA_NUM:
              return 11;
            case QRMode.MODE_8BIT_BYTE:
              return 16;
            case QRMode.MODE_KANJI:
              return 10;
            default:
              throw new Error("mode:" + mode);
          }
        } else if (type < 41) {
          switch (mode) {
            case QRMode.MODE_NUMBER:
              return 14;
            case QRMode.MODE_ALPHA_NUM:
              return 13;
            case QRMode.MODE_8BIT_BYTE:
              return 16;
            case QRMode.MODE_KANJI:
              return 12;
            default:
              throw new Error("mode:" + mode);
          }
        } else {
          throw new Error("type:" + type);
        }
      },
      getLostPoint: function(qrCode) {
        var moduleCount = qrCode.getModuleCount();
        var lostPoint = 0;
        var row = 0;
        var col = 0;
        for (row = 0; row < moduleCount; row++) {
          for (col = 0; col < moduleCount; col++) {
            var sameCount = 0;
            var dark = qrCode.isDark(row, col);
            for (var r = -1; r <= 1; r++) {
              if (row + r < 0 || moduleCount <= row + r) {
                continue;
              }
              for (var c = -1; c <= 1; c++) {
                if (col + c < 0 || moduleCount <= col + c) {
                  continue;
                }
                if (r === 0 && c === 0) {
                  continue;
                }
                if (dark === qrCode.isDark(row + r, col + c)) {
                  sameCount++;
                }
              }
            }
            if (sameCount > 5) {
              lostPoint += 3 + sameCount - 5;
            }
          }
        }
        for (row = 0; row < moduleCount - 1; row++) {
          for (col = 0; col < moduleCount - 1; col++) {
            var count = 0;
            if (qrCode.isDark(row, col)) count++;
            if (qrCode.isDark(row + 1, col)) count++;
            if (qrCode.isDark(row, col + 1)) count++;
            if (qrCode.isDark(row + 1, col + 1)) count++;
            if (count === 0 || count === 4) {
              lostPoint += 3;
            }
          }
        }
        for (row = 0; row < moduleCount; row++) {
          for (col = 0; col < moduleCount - 6; col++) {
            if (qrCode.isDark(row, col) && !qrCode.isDark(row, col + 1) && qrCode.isDark(row, col + 2) && qrCode.isDark(row, col + 3) && qrCode.isDark(row, col + 4) && !qrCode.isDark(row, col + 5) && qrCode.isDark(row, col + 6)) {
              lostPoint += 40;
            }
          }
        }
        for (col = 0; col < moduleCount; col++) {
          for (row = 0; row < moduleCount - 6; row++) {
            if (qrCode.isDark(row, col) && !qrCode.isDark(row + 1, col) && qrCode.isDark(row + 2, col) && qrCode.isDark(row + 3, col) && qrCode.isDark(row + 4, col) && !qrCode.isDark(row + 5, col) && qrCode.isDark(row + 6, col)) {
              lostPoint += 40;
            }
          }
        }
        var darkCount = 0;
        for (col = 0; col < moduleCount; col++) {
          for (row = 0; row < moduleCount; row++) {
            if (qrCode.isDark(row, col)) {
              darkCount++;
            }
          }
        }
        var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
        lostPoint += ratio * 10;
        return lostPoint;
      }
    };
    module.exports = QRUtil;
  }
});

// node_modules/qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js
var require_QRErrorCorrectLevel = __commonJS({
  "node_modules/qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js"(exports, module) {
    module.exports = {
      L: 1,
      M: 0,
      Q: 3,
      H: 2
    };
  }
});

// node_modules/qrcode-terminal/vendor/QRCode/QRRSBlock.js
var require_QRRSBlock = __commonJS({
  "node_modules/qrcode-terminal/vendor/QRCode/QRRSBlock.js"(exports, module) {
    var QRErrorCorrectLevel = require_QRErrorCorrectLevel();
    function QRRSBlock(totalCount, dataCount) {
      this.totalCount = totalCount;
      this.dataCount = dataCount;
    }
    QRRSBlock.RS_BLOCK_TABLE = [
      // L
      // M
      // Q
      // H
      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],
      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],
      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],
      // 4		
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],
      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],
      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],
      // 7		
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],
      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],
      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],
      // 10		
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],
      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],
      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],
      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],
      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],
      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12],
      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],
      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],
      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],
      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],
      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],
      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],
      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],
      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],
      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],
      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],
      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],
      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],
      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],
      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],
      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],
      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],
      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],
      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],
      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],
      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],
      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],
      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],
      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],
      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],
      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];
    QRRSBlock.getRSBlocks = function(typeNumber, errorCorrectLevel) {
      var rsBlock = QRRSBlock.getRsBlockTable(typeNumber, errorCorrectLevel);
      if (rsBlock === void 0) {
        throw new Error("bad rs block @ typeNumber:" + typeNumber + "/errorCorrectLevel:" + errorCorrectLevel);
      }
      var length = rsBlock.length / 3;
      var list = [];
      for (var i = 0; i < length; i++) {
        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];
        for (var j2 = 0; j2 < count; j2++) {
          list.push(new QRRSBlock(totalCount, dataCount));
        }
      }
      return list;
    };
    QRRSBlock.getRsBlockTable = function(typeNumber, errorCorrectLevel) {
      switch (errorCorrectLevel) {
        case QRErrorCorrectLevel.L:
          return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
        case QRErrorCorrectLevel.M:
          return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
        case QRErrorCorrectLevel.Q:
          return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
        case QRErrorCorrectLevel.H:
          return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
        default:
          return void 0;
      }
    };
    module.exports = QRRSBlock;
  }
});

// node_modules/qrcode-terminal/vendor/QRCode/QRBitBuffer.js
var require_QRBitBuffer = __commonJS({
  "node_modules/qrcode-terminal/vendor/QRCode/QRBitBuffer.js"(exports, module) {
    function QRBitBuffer() {
      this.buffer = [];
      this.length = 0;
    }
    QRBitBuffer.prototype = {
      get: function(index) {
        var bufIndex = Math.floor(index / 8);
        return (this.buffer[bufIndex] >>> 7 - index % 8 & 1) == 1;
      },
      put: function(num, length) {
        for (var i = 0; i < length; i++) {
          this.putBit((num >>> length - i - 1 & 1) == 1);
        }
      },
      getLengthInBits: function() {
        return this.length;
      },
      putBit: function(bit) {
        var bufIndex = Math.floor(this.length / 8);
        if (this.buffer.length <= bufIndex) {
          this.buffer.push(0);
        }
        if (bit) {
          this.buffer[bufIndex] |= 128 >>> this.length % 8;
        }
        this.length++;
      }
    };
    module.exports = QRBitBuffer;
  }
});

// node_modules/qrcode-terminal/vendor/QRCode/index.js
var require_QRCode = __commonJS({
  "node_modules/qrcode-terminal/vendor/QRCode/index.js"(exports, module) {
    var QR8bitByte = require_QR8bitByte();
    var QRUtil = require_QRUtil();
    var QRPolynomial = require_QRPolynomial();
    var QRRSBlock = require_QRRSBlock();
    var QRBitBuffer = require_QRBitBuffer();
    function QRCode(typeNumber, errorCorrectLevel) {
      this.typeNumber = typeNumber;
      this.errorCorrectLevel = errorCorrectLevel;
      this.modules = null;
      this.moduleCount = 0;
      this.dataCache = null;
      this.dataList = [];
    }
    QRCode.prototype = {
      addData: function(data) {
        var newData = new QR8bitByte(data);
        this.dataList.push(newData);
        this.dataCache = null;
      },
      isDark: function(row, col) {
        if (row < 0 || this.moduleCount <= row || col < 0 || this.moduleCount <= col) {
          throw new Error(row + "," + col);
        }
        return this.modules[row][col];
      },
      getModuleCount: function() {
        return this.moduleCount;
      },
      make: function() {
        if (this.typeNumber < 1) {
          var typeNumber = 1;
          for (typeNumber = 1; typeNumber < 40; typeNumber++) {
            var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, this.errorCorrectLevel);
            var buffer = new QRBitBuffer();
            var totalDataCount = 0;
            for (var i = 0; i < rsBlocks.length; i++) {
              totalDataCount += rsBlocks[i].dataCount;
            }
            for (var x = 0; x < this.dataList.length; x++) {
              var data = this.dataList[x];
              buffer.put(data.mode, 4);
              buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber));
              data.write(buffer);
            }
            if (buffer.getLengthInBits() <= totalDataCount * 8)
              break;
          }
          this.typeNumber = typeNumber;
        }
        this.makeImpl(false, this.getBestMaskPattern());
      },
      makeImpl: function(test, maskPattern) {
        this.moduleCount = this.typeNumber * 4 + 17;
        this.modules = new Array(this.moduleCount);
        for (var row = 0; row < this.moduleCount; row++) {
          this.modules[row] = new Array(this.moduleCount);
          for (var col = 0; col < this.moduleCount; col++) {
            this.modules[row][col] = null;
          }
        }
        this.setupPositionProbePattern(0, 0);
        this.setupPositionProbePattern(this.moduleCount - 7, 0);
        this.setupPositionProbePattern(0, this.moduleCount - 7);
        this.setupPositionAdjustPattern();
        this.setupTimingPattern();
        this.setupTypeInfo(test, maskPattern);
        if (this.typeNumber >= 7) {
          this.setupTypeNumber(test);
        }
        if (this.dataCache === null) {
          this.dataCache = QRCode.createData(this.typeNumber, this.errorCorrectLevel, this.dataList);
        }
        this.mapData(this.dataCache, maskPattern);
      },
      setupPositionProbePattern: function(row, col) {
        for (var r = -1; r <= 7; r++) {
          if (row + r <= -1 || this.moduleCount <= row + r) continue;
          for (var c = -1; c <= 7; c++) {
            if (col + c <= -1 || this.moduleCount <= col + c) continue;
            if (0 <= r && r <= 6 && (c === 0 || c === 6) || 0 <= c && c <= 6 && (r === 0 || r === 6) || 2 <= r && r <= 4 && 2 <= c && c <= 4) {
              this.modules[row + r][col + c] = true;
            } else {
              this.modules[row + r][col + c] = false;
            }
          }
        }
      },
      getBestMaskPattern: function() {
        var minLostPoint = 0;
        var pattern = 0;
        for (var i = 0; i < 8; i++) {
          this.makeImpl(true, i);
          var lostPoint = QRUtil.getLostPoint(this);
          if (i === 0 || minLostPoint > lostPoint) {
            minLostPoint = lostPoint;
            pattern = i;
          }
        }
        return pattern;
      },
      createMovieClip: function(target_mc, instance_name, depth) {
        var qr_mc = target_mc.createEmptyMovieClip(instance_name, depth);
        var cs = 1;
        this.make();
        for (var row = 0; row < this.modules.length; row++) {
          var y = row * cs;
          for (var col = 0; col < this.modules[row].length; col++) {
            var x = col * cs;
            var dark = this.modules[row][col];
            if (dark) {
              qr_mc.beginFill(0, 100);
              qr_mc.moveTo(x, y);
              qr_mc.lineTo(x + cs, y);
              qr_mc.lineTo(x + cs, y + cs);
              qr_mc.lineTo(x, y + cs);
              qr_mc.endFill();
            }
          }
        }
        return qr_mc;
      },
      setupTimingPattern: function() {
        for (var r = 8; r < this.moduleCount - 8; r++) {
          if (this.modules[r][6] !== null) {
            continue;
          }
          this.modules[r][6] = r % 2 === 0;
        }
        for (var c = 8; c < this.moduleCount - 8; c++) {
          if (this.modules[6][c] !== null) {
            continue;
          }
          this.modules[6][c] = c % 2 === 0;
        }
      },
      setupPositionAdjustPattern: function() {
        var pos = QRUtil.getPatternPosition(this.typeNumber);
        for (var i = 0; i < pos.length; i++) {
          for (var j2 = 0; j2 < pos.length; j2++) {
            var row = pos[i];
            var col = pos[j2];
            if (this.modules[row][col] !== null) {
              continue;
            }
            for (var r = -2; r <= 2; r++) {
              for (var c = -2; c <= 2; c++) {
                if (Math.abs(r) === 2 || Math.abs(c) === 2 || r === 0 && c === 0) {
                  this.modules[row + r][col + c] = true;
                } else {
                  this.modules[row + r][col + c] = false;
                }
              }
            }
          }
        }
      },
      setupTypeNumber: function(test) {
        var bits = QRUtil.getBCHTypeNumber(this.typeNumber);
        var mod;
        for (var i = 0; i < 18; i++) {
          mod = !test && (bits >> i & 1) === 1;
          this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = mod;
        }
        for (var x = 0; x < 18; x++) {
          mod = !test && (bits >> x & 1) === 1;
          this.modules[x % 3 + this.moduleCount - 8 - 3][Math.floor(x / 3)] = mod;
        }
      },
      setupTypeInfo: function(test, maskPattern) {
        var data = this.errorCorrectLevel << 3 | maskPattern;
        var bits = QRUtil.getBCHTypeInfo(data);
        var mod;
        for (var v = 0; v < 15; v++) {
          mod = !test && (bits >> v & 1) === 1;
          if (v < 6) {
            this.modules[v][8] = mod;
          } else if (v < 8) {
            this.modules[v + 1][8] = mod;
          } else {
            this.modules[this.moduleCount - 15 + v][8] = mod;
          }
        }
        for (var h = 0; h < 15; h++) {
          mod = !test && (bits >> h & 1) === 1;
          if (h < 8) {
            this.modules[8][this.moduleCount - h - 1] = mod;
          } else if (h < 9) {
            this.modules[8][15 - h - 1 + 1] = mod;
          } else {
            this.modules[8][15 - h - 1] = mod;
          }
        }
        this.modules[this.moduleCount - 8][8] = !test;
      },
      mapData: function(data, maskPattern) {
        var inc = -1;
        var row = this.moduleCount - 1;
        var bitIndex = 7;
        var byteIndex = 0;
        for (var col = this.moduleCount - 1; col > 0; col -= 2) {
          if (col === 6) col--;
          while (true) {
            for (var c = 0; c < 2; c++) {
              if (this.modules[row][col - c] === null) {
                var dark = false;
                if (byteIndex < data.length) {
                  dark = (data[byteIndex] >>> bitIndex & 1) === 1;
                }
                var mask = QRUtil.getMask(maskPattern, row, col - c);
                if (mask) {
                  dark = !dark;
                }
                this.modules[row][col - c] = dark;
                bitIndex--;
                if (bitIndex === -1) {
                  byteIndex++;
                  bitIndex = 7;
                }
              }
            }
            row += inc;
            if (row < 0 || this.moduleCount <= row) {
              row -= inc;
              inc = -inc;
              break;
            }
          }
        }
      }
    };
    QRCode.PAD0 = 236;
    QRCode.PAD1 = 17;
    QRCode.createData = function(typeNumber, errorCorrectLevel, dataList) {
      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectLevel);
      var buffer = new QRBitBuffer();
      for (var i = 0; i < dataList.length; i++) {
        var data = dataList[i];
        buffer.put(data.mode, 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber));
        data.write(buffer);
      }
      var totalDataCount = 0;
      for (var x = 0; x < rsBlocks.length; x++) {
        totalDataCount += rsBlocks[x].dataCount;
      }
      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw new Error("code length overflow. (" + buffer.getLengthInBits() + ">" + totalDataCount * 8 + ")");
      }
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }
      while (buffer.getLengthInBits() % 8 !== 0) {
        buffer.putBit(false);
      }
      while (true) {
        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(QRCode.PAD0, 8);
        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(QRCode.PAD1, 8);
      }
      return QRCode.createBytes(buffer, rsBlocks);
    };
    QRCode.createBytes = function(buffer, rsBlocks) {
      var offset = 0;
      var maxDcCount = 0;
      var maxEcCount = 0;
      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);
      for (var r = 0; r < rsBlocks.length; r++) {
        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;
        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);
        dcdata[r] = new Array(dcCount);
        for (var i = 0; i < dcdata[r].length; i++) {
          dcdata[r][i] = 255 & buffer.buffer[i + offset];
        }
        offset += dcCount;
        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);
        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var x = 0; x < ecdata[r].length; x++) {
          var modIndex = x + modPoly.getLength() - ecdata[r].length;
          ecdata[r][x] = modIndex >= 0 ? modPoly.get(modIndex) : 0;
        }
      }
      var totalCodeCount = 0;
      for (var y = 0; y < rsBlocks.length; y++) {
        totalCodeCount += rsBlocks[y].totalCount;
      }
      var data = new Array(totalCodeCount);
      var index = 0;
      for (var z = 0; z < maxDcCount; z++) {
        for (var s = 0; s < rsBlocks.length; s++) {
          if (z < dcdata[s].length) {
            data[index++] = dcdata[s][z];
          }
        }
      }
      for (var xx = 0; xx < maxEcCount; xx++) {
        for (var t = 0; t < rsBlocks.length; t++) {
          if (xx < ecdata[t].length) {
            data[index++] = ecdata[t][xx];
          }
        }
      }
      return data;
    };
    module.exports = QRCode;
  }
});

// node_modules/qrcode-terminal/lib/main.js
var require_main = __commonJS({
  "node_modules/qrcode-terminal/lib/main.js"(exports, module) {
    var QRCode = require_QRCode();
    var QRErrorCorrectLevel = require_QRErrorCorrectLevel();
    var black = "\x1B[40m  \x1B[0m";
    var white = "\x1B[47m  \x1B[0m";
    var toCell = function(isBlack) {
      return isBlack ? black : white;
    };
    var repeat = function(color) {
      return {
        times: function(count) {
          return new Array(count).join(color);
        }
      };
    };
    var fill = function(length, value) {
      var arr = new Array(length);
      for (var i = 0; i < length; i++) {
        arr[i] = value;
      }
      return arr;
    };
    module.exports = {
      error: QRErrorCorrectLevel.L,
      generate: function(input, opts, cb) {
        if (typeof opts === "function") {
          cb = opts;
          opts = {};
        }
        var qrcode = new QRCode(-1, this.error);
        qrcode.addData(input);
        qrcode.make();
        var output = "";
        if (opts && opts.small) {
          var BLACK = true, WHITE = false;
          var moduleCount = qrcode.getModuleCount();
          var moduleData = qrcode.modules.slice();
          var oddRow = moduleCount % 2 === 1;
          if (oddRow) {
            moduleData.push(fill(moduleCount, WHITE));
          }
          var platte = {
            WHITE_ALL: "\u2588",
            WHITE_BLACK: "\u2580",
            BLACK_WHITE: "\u2584",
            BLACK_ALL: " "
          };
          var borderTop = repeat(platte.BLACK_WHITE).times(moduleCount + 3);
          var borderBottom = repeat(platte.WHITE_BLACK).times(moduleCount + 3);
          output += borderTop + "\n";
          for (var row = 0; row < moduleCount; row += 2) {
            output += platte.WHITE_ALL;
            for (var col = 0; col < moduleCount; col++) {
              if (moduleData[row][col] === WHITE && moduleData[row + 1][col] === WHITE) {
                output += platte.WHITE_ALL;
              } else if (moduleData[row][col] === WHITE && moduleData[row + 1][col] === BLACK) {
                output += platte.WHITE_BLACK;
              } else if (moduleData[row][col] === BLACK && moduleData[row + 1][col] === WHITE) {
                output += platte.BLACK_WHITE;
              } else {
                output += platte.BLACK_ALL;
              }
            }
            output += platte.WHITE_ALL + "\n";
          }
          if (!oddRow) {
            output += borderBottom;
          }
        } else {
          var border = repeat(white).times(qrcode.getModuleCount() + 3);
          output += border + "\n";
          qrcode.modules.forEach(function(row2) {
            output += white;
            output += row2.map(toCell).join("");
            output += white + "\n";
          });
          output += border;
        }
        if (cb) cb(output);
        else console.log(output);
      },
      setErrorLevel: function(error) {
        this.error = QRErrorCorrectLevel[error] || this.error;
      }
    };
  }
});

// src/cli.ts
import { spawnSync } from "node:child_process";
import fs3 from "node:fs";
import os2 from "node:os";
import path3 from "node:path";
import readline from "node:readline/promises";

// src/client.ts
import fs2 from "node:fs";
import os from "node:os";
import path2 from "node:path";

// src/e2e.ts
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";

// src/safe-fetch.ts
var safe_fetch_exports = {};
__export(safe_fetch_exports, {
  SsrFBlockedError: () => SsrFBlockedError,
  fetchWithSsrFGuard: () => fetchWithSsrFGuard,
  isBlockedAddress: () => isBlockedAddress
});
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import { Readable } from "node:stream";
var blocked = new net.BlockList();
for (const [a, p] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4]
]) blocked.addSubnet(a, p, "ipv4");
for (const [a, p] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
  ["100::", 64],
  ["2001::", 32],
  ["2001:db8::", 32],
  ["2002::", 16]
]) blocked.addSubnet(a, p, "ipv6");
function isBlockedAddress(address) {
  const fam = net.isIP(address);
  if (fam === 4) return blocked.check(address, "ipv4");
  if (fam !== 6) return true;
  const lower = address.toLowerCase();
  const m = lower.match(/^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
  if (m) return blocked.check(m[1], "ipv4");
  const hex = lower.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const n = parseInt(hex[1], 16) << 16 | parseInt(hex[2], 16);
    return blocked.check([n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255].join("."), "ipv4");
  }
  if (lower.startsWith("::ffff:") || lower.startsWith("64:ff9b:")) return true;
  return blocked.check(address, "ipv6");
}
var SsrFBlockedError = class extends Error {
  name = "SsrFBlockedError";
};
function checkLink(u) {
  if (u.protocol !== "https:") throw new SsrFBlockedError("Only https links can be fetched");
  if (u.username || u.password) throw new SsrFBlockedError("Links with a user name or password can't be fetched");
  if (u.port && u.port !== "443") throw new SsrFBlockedError("Only links on the standard https port can be fetched");
}
var lookup = (host, opts, cb) => {
  dns.lookup(host, { ...opts, all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs?.length || addrs.some((a) => isBlockedAddress(a.address))) {
      return cb(Object.assign(new SsrFBlockedError(`Blocked link to a private or internal address (${host})`), { code: "EBLOCKED" }));
    }
    if (opts?.all) cb(null, addrs);
    else cb(null, addrs[0].address, addrs[0].family);
  });
};
function getOnce(u, signal) {
  return new Promise((resolve, reject) => {
    const req2 = https.get(u, { lookup, signal, headers: { "user-agent": "qwen-bluechatbox", accept: "*/*" } }, resolve);
    req2.on("error", reject);
  });
}
async function fetchWithSsrFGuard(p) {
  const signal = AbortSignal.any([AbortSignal.timeout(p.timeoutMs ?? 6e4), ...p.signal ? [p.signal] : []]);
  let u = new URL(p.url);
  for (let hop = 0; ; hop++) {
    checkLink(u);
    if (net.isIP(u.hostname.replace(/^\[|\]$/g, "")) && isBlockedAddress(u.hostname.replace(/^\[|\]$/g, ""))) {
      throw new SsrFBlockedError(`Blocked link to a private or internal address (${u.hostname})`);
    }
    const res = await getOnce(u, signal);
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.resume();
      if (hop >= (p.maxRedirects ?? 0)) throw new SsrFBlockedError("Too many redirects, or a redirect where none is allowed");
      u = new URL(res.headers.location, u);
      continue;
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(res.headers)) if (v !== void 0) headers.set(k, Array.isArray(v) ? v.join(", ") : String(v));
    const empty = status === 204 || status === 205 || status === 304;
    if (empty) res.resume();
    const response = new Response(empty ? null : Readable.toWeb(res), { status: status || 500, headers });
    return { response, finalUrl: u.toString(), release: async () => {
      res.destroy();
    } };
  }
}

// src/e2e.ts
var req = createRequire(import.meta.url);
var core;
var mls = () => core ??= req("../mls/bcb_mls.js");
var stateDir2 = () => path.join(stateDir(), "e2e");
var enc = new TextEncoder();
var dec = new TextDecoder();
var b64 = (u) => Buffer.from(u).toString("base64");
var unb64 = (s) => new Uint8Array(Buffer.from(s, "base64"));
var gid = (main2) => enc.encode(main2);
var keyOf = (id, msg) => `${id}:${crypto.createHash("sha256").update(msg).digest("base64url").slice(0, 16)}`;
var PLACEHOLDER = "\u{1F512} Encrypted message";
var MAX_PLAIN = 5e3;
var MAX_FILE = 20 * 1024 * 1024;
var fileLinks = /* @__PURE__ */ new Map();
var linkFor = (chat, a) => `https://bluechatbox.com/e2e-file/${chat}/${a.id}`;
function imageSize(b) {
  try {
    if (b.length > 24 && b.readUInt32BE(0) === 2303741511) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (b.length > 10 && b.toString("ascii", 0, 3) === "GIF") return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
    if (b.length > 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
      const f = b.toString("ascii", 12, 16);
      if (f === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
      if (f === "VP8 ") return { width: b.readUInt16LE(26) & 16383, height: b.readUInt16LE(28) & 16383 };
      if (f === "VP8L") {
        const v = b.readUInt32LE(21);
        return { width: 1 + (v & 16383), height: 1 + (v >> 14 & 16383) };
      }
    }
    if (b[0] === 255 && b[1] === 216) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 255) {
          i++;
          continue;
        }
        const m = b[i + 1], len = b.readUInt16BE(i + 2);
        if (m >= 192 && m <= 207 && m !== 196 && m !== 200 && m !== 204) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
        i += 2 + len;
      }
    }
  } catch {
  }
  return {};
}
function sniff(b) {
  if (b.length > 4 && b.readUInt32BE(0) === 2303741511) return "image/png";
  if (b[0] === 255 && b[1] === 216) return "image/jpeg";
  if (b.toString("ascii", 0, 3) === "GIF") return "image/gif";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (b.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  return void 0;
}
var kindOf = (mime) => mime.startsWith("image/") && mime !== "image/svg+xml" ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "voice" : "file";
async function readBounded(res, limit) {
  const tooLarge = () => Object.assign(new Error("too large"), { tooLarge: true });
  const len = Number(res.headers.get("content-length") || 0);
  if (len > limit) {
    try {
      await res.body?.cancel();
    } catch {
    }
    throw tooLarge();
  }
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      try {
        await reader.cancel();
      } catch {
      }
      throw tooLarge();
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}
var net2 = { guard: safe_fetch_exports };
async function guardedGet(url, limit, opts) {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("Only https links can be fetched");
  if (u.username || u.password) throw new Error("Links with a user name or password can't be fetched");
  if (u.port && u.port !== "443") throw new Error("Only links on the standard https port can be fetched");
  const { response, release } = await net2.guard.fetchWithSsrFGuard({
    url: u.toString(),
    requireHttps: true,
    maxRedirects: opts.redirects,
    timeoutMs: 6e4,
    signal: opts.signal,
    auditContext: "bluechatbox-e2e-file"
  });
  try {
    if (!response.ok) {
      try {
        await response.body?.cancel();
      } catch {
      }
      throw new Error(opts.failed(response.status));
    }
    const bytes = await readBounded(response, limit);
    return { bytes, mime: response.headers.get("content-type")?.split(";")[0].trim() ?? "" };
  } finally {
    try {
      await release();
    } catch {
    }
  }
}
var SENDS = /* @__PURE__ */ new Set(["send_message", "create_poll", "send_file", "edit_message", "new_chat", "set_chat_title", "report_scheduled_jobs", "report_commands"]);
function writeSecret(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true, mode: 448 });
  const tmp = `${p}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data, { mode: 384 });
  fs.renameSync(tmp, p);
}
var inRun = new AsyncLocalStorage();
var ACCEPT_OFF = "accept-off";
var HELD = "BlueChatBox says end-to-end encryption was turned off for this chat, but this computer hasn't received your signed confirmation, so nothing was sent unencrypted. Turn encryption off again from an up-to-date BlueChatBox app, or run: node ~/.qwen/extensions/bluechatbox/dist/cli.js accept-off";
var HeldError = class extends Error {
  constructor() {
    super(HELD);
  }
};
function readSaved() {
  try {
    return JSON.parse(fs.readFileSync(path.join(stateDir2(), "state.json"), "utf8"));
  } catch {
    return null;
  }
}
function acceptOffLocally() {
  writeSecret(path.join(stateDir2(), ACCEPT_OFF), (/* @__PURE__ */ new Date()).toISOString());
}
function savedOn(chat) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(stateDir2(), "state.json"), "utf8"))?.on?.[chat];
    return typeof v === "boolean" ? v : void 0;
  } catch {
    return void 0;
  }
}
var lockFile = () => path.join(stateDir2(), "lock");
function dropLock() {
  try {
    if (fs.readFileSync(lockFile(), "utf8") === String(process.pid)) fs.rmSync(lockFile());
  } catch {
  }
}
function takeLock() {
  const p = lockFile();
  fs.mkdirSync(stateDir2(), { recursive: true, mode: 448 });
  for (let i = 0; i < 2; i++) {
    try {
      fs.writeFileSync(p, String(process.pid), { flag: "wx", mode: 384 });
      process.once("exit", dropLock);
      return true;
    } catch {
      let pid = 0;
      try {
        pid = Number(fs.readFileSync(p, "utf8")) || 0;
      } catch {
      }
      if (pid === process.pid) return true;
      let alive = false;
      try {
        if (pid) {
          process.kill(pid, 0);
          alive = true;
        }
      } catch {
      }
      if (alive) return false;
      try {
        fs.rmSync(p);
      } catch {
      }
    }
  }
  return false;
}
function userIdFromToken(token) {
  const part = token.split(".")[1] ?? "";
  const sub = JSON.parse(Buffer.from(part, "base64url").toString("utf8"))?.sub;
  if (!sub) throw new Error("no user id in the access token");
  return String(sub);
}
var E2e = class _E2e {
  constructor(c, creds, log = {}) {
    this.c = c;
    this.creds = creds;
    this.log = log;
  }
  st;
  device = null;
  plain = /* @__PURE__ */ new Map();
  plainDirty = false;
  lostDevice;
  chain = Promise.resolve();
  states = /* @__PURE__ */ new Map();
  sentChat = /* @__PURE__ */ new Map();
  // our encrypted messages: id -> chat (for edits)
  synced = /* @__PURE__ */ new Map();
  lastRegister = 0;
  knownOn = /* @__PURE__ */ new Map();
  // last confirmed on/off per chat (also saved in state.json)
  lastOn;
  active = false;
  outside = false;
  // only guards sends, never encrypts (see guardedCall)
  stopped = false;
  onChange;
  onDevicesAdded;
  /** Call once when the channel starts. Turns encryption handling on if the owner's account has
   *  the feature; registers this install as a device so the owner can switch encryption on. */
  async start(signal) {
    hooks.call = (client, tool, args, sig) => this.call(client, tool, args, sig);
    hooks.e2eFile = (url, max, sig) => this.fileFor(url, max, sig);
    if (!this.creds.ownerChatId) return;
    if (await this.tryStart(signal) === "ready") return;
    (async () => {
      while (!signal?.aborted && !this.active && !this.stopped) {
        await new Promise((r) => setTimeout(r, this.retryMs));
        if (signal?.aborted || this.stopped) break;
        if (await this.tryStart(signal) === "ready") {
          try {
            this.onReady?.();
          } catch {
          }
        }
      }
    })();
  }
  retryMs = 6e4;
  onReady;
  async tryStart(signal) {
    let s;
    try {
      s = await this.state(this.creds.ownerChatId, true);
    } catch (e) {
      this.log.warn?.(`bluechatbox e2e: ${e?.message ?? e}`);
      return "later";
    }
    if (!s.available) return "later";
    if (!takeLock()) {
      this.log.warn?.("bluechatbox e2e: another Qwen Code process holds the encryption state; encrypted chats can't be sent to from this one");
      return "later";
    }
    try {
      await this.run(async () => {
        await this.load();
        await this.register();
        if (s.on && s.group_chat_id) await this.sync(s.group_chat_id, true, true);
      });
    } catch (e) {
      this.log.warn?.(`bluechatbox e2e: setup failed, trying again soon: ${e?.message ?? e}`);
      return "later";
    }
    this.active = true;
    this.log.info?.(`bluechatbox: end-to-end encryption ready (${s.on ? "on" : "off"} for your chat)`);
    this.tick(signal);
    return "ready";
  }
  tick(signal) {
    (async () => {
      let ticks = 0;
      while (!signal?.aborted && !this.stopped) {
        await new Promise((r) => setTimeout(r, 6e4));
        if (signal?.aborted || this.stopped) break;
        ticks++;
        try {
          const now = await this.state(this.creds.ownerChatId, true);
          await this.run(async () => {
            if (ticks % 10 === 0) await this.register();
            if (now.on && !now.held && now.group_chat_id) await this.sync(now.group_chat_id, true, true);
          });
        } catch (e) {
          this.log.warn?.(`bluechatbox e2e: ${e?.message ?? e}`);
        }
      }
    })();
  }
  /** The channel stops: save, let go of the state, and stop encrypting here. The guard stays, so sends to
   *  an encrypted chat keep being refused (notReady). */
  async release() {
    this.stopped = true;
    if (!this.active) return;
    this.active = false;
    await this.chain.catch(() => {
    });
    this.device = null;
    dropLock();
  }
  // ---- re-sending after the owner switches encryption on or off --------------------------------
  // On every switch the server marks the pair; the plugin then re-sends what's still live (its job
  // list and the cards of running tasks) in the new mode, and clears the mark (resync_done).
  /** Chats whose owner switched encryption since we last re-sent: [{chat_id, on, since}]. */
  async resyncPending() {
    const r = await this.e2e("resync_pending");
    return Array.isArray(r?.chats) ? r.chats : Array.isArray(r) ? r : [];
  }
  /** Fresh state for the pair and, when encryption is on, the new group joined. False while we
   *  aren't in the new group yet (the owner's app adds us); the caller tries again later. */
  async prepareResync() {
    this.states.clear();
    const s = await this.state(this.creds.ownerChatId, true);
    if (!s.on) return true;
    if (!s.group_chat_id) return false;
    return this.run(async () => {
      await this.load();
      return this.sync(s.group_chat_id, true, true);
    });
  }
  async resyncDone(chatId, since) {
    const r = await this.e2e("resync_done", { chat_id: chatId, ...since ? { since } : {} });
    return !!r?.cleared;
  }
  /** The chat of a message we sent, so a later edit can be encrypted even if the post went out plain. */
  noteChat(messageId, chatId) {
    if (messageId && chatId) this.sentChat.set(messageId, chatId);
  }
  // ---- state ---------------------------------------------------------------------------------
  /** Serialises everything that touches the MLS state, and saves it after each step. */
  run(fn) {
    const next = this.chain.then(async () => {
      try {
        return await inRun.run(true, fn);
      } finally {
        if (this.device) this.save();
      }
    });
    this.chain = next.catch(() => {
    });
    return next;
  }
  async load() {
    if (this.device) return;
    const userId = userIdFromToken(await this.c.token());
    const dir = stateDir2();
    let st = null;
    try {
      st = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
    } catch {
    }
    let snap = null;
    try {
      snap = new Uint8Array(fs.readFileSync(path.join(dir, "mls.bin")));
    } catch {
    }
    const { Device } = mls();
    if (st && st.user_id === userId && snap) {
      this.st = st;
      this.device = Device.restore(snap);
    } else {
      const old = this.creds.e2eDevice;
      this.lostDevice = old && old !== st?.device_id ? old : st?.device_id;
      this.st = { user_id: userId, device_id: crypto.randomUUID(), joined: {} };
      this.device = new Device(enc.encode(`${userId}/${this.st.device_id}`));
      this.creds.e2eDevice = this.st.device_id;
      saveCreds(this.creds);
      try {
        fs.rmSync(path.join(dir, "plain.json"));
      } catch {
      }
    }
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(dir, "plain.json"), "utf8"));
      for (const [k, v] of Object.entries(saved)) this.plain.set(k, v);
    } catch {
    }
  }
  save() {
    const dir = stateDir2();
    writeSecret(path.join(dir, "mls.bin"), this.device.export());
    writeSecret(path.join(dir, "state.json"), JSON.stringify(this.st));
    if (this.plainDirty) {
      const rows = [...this.plain.entries()].sort((a, b) => b[1].at - a[1].at).slice(0, MAX_PLAIN);
      this.plain = new Map(rows);
      writeSecret(path.join(dir, "plain.json"), JSON.stringify(Object.fromEntries(rows)));
      this.plainDirty = false;
    }
  }
  keep(key, p) {
    this.plain.set(key, p);
    this.plainDirty = true;
  }
  e2e(action, args = {}) {
    return this.c.callRaw("e2e", { action, ...args });
  }
  async state(chatId, fresh = false) {
    const hit = this.states.get(chatId);
    if (hit && !fresh && Date.now() - hit.at < 3e4) return hit.s;
    const s = await this.guardOff(chatId, await this.e2e("state", { chat_id: chatId }));
    this.states.set(chatId, { at: Date.now(), s });
    this.knownOn.set(chatId, !!s.on);
    if (this.st && (this.st.on ??= {})[chatId] !== !!s.on) {
      this.st.on[chatId] = !!s.on;
      if (this.device) void this.run(async () => {
      });
    }
    if (chatId === this.creds.ownerChatId && this.lastOn !== void 0 && this.lastOn !== s.on) {
      try {
        this.onChange?.(s.on);
      } catch {
      }
    }
    if (chatId === this.creds.ownerChatId) this.lastOn = s.on;
    return s;
  }
  /** This install keeps at least 5 unused key packages on the server (tops up to 20). */
  async register() {
    if (this.lostDevice) {
      try {
        await this.e2e("forget_device", { device_id: this.lostDevice });
      } catch {
      }
      this.lostDevice = void 0;
    }
    const r = await this.e2e("devices", { user_id: this.st.user_id });
    const unused = (r?.devices ?? []).find((x) => x.device_id === this.st.device_id)?.unused ?? 0;
    this.lastRegister = Date.now();
    if (unused >= 5) return;
    const packages = Array.from({ length: 20 - unused }, () => b64(this.device.keyPackage()));
    await this.e2e("publish_key_packages", {
      device_id: this.st.device_id,
      platform: "other",
      label: `Qwen Code on ${{ darwin: "Mac", win32: "Windows", linux: "Linux" }[process.platform] ?? "a computer"}`,
      packages,
      ...unused === 0 ? { last_resort: b64(this.device.keyPackage()) } : {}
    });
  }
  // ---- group ---------------------------------------------------------------------------------
  /** Brings the group up to date: joins from a waiting welcome and applies the commits we missed.
   *  False if we're not in it yet (the owner's app lets this install in). */
  async sync(main2, on, force = false) {
    const d = this.device, g = gid(main2), now = Date.now();
    const st = await this.state(main2).catch(() => null);
    if (st) {
      const gen = Number(st.generation ?? 0);
      this.st.gen ??= {};
      if ((this.st.gen[main2] ?? 0) !== gen) {
        if (d.hasGroup(g)) {
          d.deleteGroup(g);
          this.log.info?.("bluechatbox e2e: encryption was restarted; joining the new group");
        }
        delete this.st.joined[main2];
        this.synced.delete(main2);
        this.st.gen[main2] = gen;
      }
    }
    const last = this.synced.get(main2) ?? { commits: 0, roster: 0 };
    for (let attempt = 0; ; attempt++) {
      if (!await this.joinOrCreate(main2, on)) return false;
      if (force || attempt || now - last.commits > 3e3) {
        if (!await this.applyCommits(main2)) {
          if (attempt) return false;
          continue;
        }
        last.commits = now;
      }
      break;
    }
    const size = d.members(g).length, before = this.groupSize.get(main2);
    this.groupSize.set(main2, size);
    if ((on || st?.on) && before !== void 0 && size > before) {
      try {
        this.onDevicesAdded?.();
      } catch {
      }
    }
    this.synced.set(main2, last);
    return true;
  }
  // ---- only the owner turns encryption off ------------------------------------------------------
  // The server says whether a pair is encrypted, but a server that could just say "off" could read the
  // agent's next messages. So once this install has seen a pair encrypted, "off" counts only with the
  // owner's notice: an MLS message from one of their devices, in the pair's group, saying this
  // generation is turned off. Without it the pair is still treated as encrypted (held), and since the
  // server no longer takes encrypted posts, nothing is sent at all.
  groupSize = /* @__PURE__ */ new Map();
  // members last seen per group (to notice new devices)
  heldLogged = /* @__PURE__ */ new Set();
  badNotices = /* @__PURE__ */ new Set();
  needOf(main2) {
    const st = this.st ?? readSaved();
    const n = st?.need?.[main2];
    if (typeof n === "number") return n;
    return st?.on?.[main2] === true ? Number(st?.gen?.[main2] ?? 0) : void 0;
  }
  async guardOff(chatId, s) {
    if (!s?.group_chat_id && chatId !== this.creds.ownerChatId && !this.isPairChat(chatId)) return s;
    const main2 = String(s?.group_chat_id ?? this.creds.ownerChatId ?? chatId);
    if (s?.on) {
      if (this.st) {
        const gen = Number(s.generation ?? 0);
        if ((this.st.need ??= {})[main2] !== gen) {
          this.st.need[main2] = gen;
          if (this.device) void this.run(async () => {
          });
        }
      }
      this.heldLogged.delete(main2);
      return s;
    }
    const need = this.needOf(main2);
    if (need === void 0) return s;
    let ok = false;
    if (this.st && this.device) {
      try {
        ok = inRun.getStore() ? await this.acceptOff(main2, need, s) : await this.run(() => this.acceptOff(main2, need, s));
      } catch {
        ok = false;
      }
    }
    if (ok) {
      this.heldLogged.delete(main2);
      return s;
    }
    if (!this.heldLogged.has(main2)) {
      this.heldLogged.add(main2);
      this.log.warn?.("bluechatbox e2e: the server says encryption was turned off, but there's no signed confirmation from the owner's device; nothing will be sent unencrypted. Turn it off again from an up-to-date BlueChatBox app, or run: node ~/.qwen/extensions/bluechatbox/dist/cli.js accept-off");
    }
    return { ...s, on: true, held: true };
  }
  /** True once the pair may go back to plain: the owner's notice checks out, or the local command was run. */
  async acceptOff(main2, need, s) {
    const done = (how) => {
      delete this.st.need?.[main2];
      (this.st.on ??= {})[main2] = false;
      this.log.info?.(`bluechatbox e2e: encryption turned off (${how})`);
      return true;
    };
    const marker = path.join(stateDir2(), ACCEPT_OFF);
    if (fs.existsSync(marker)) {
      try {
        fs.unlinkSync(marker);
      } catch {
      }
      return done("accepted on this computer");
    }
    const n = s?.off_notice;
    if (!n?.msg || Number(n.generation ?? NaN) !== need) return false;
    const key = crypto.createHash("sha256").update(n.msg).digest("base64url");
    if (this.badNotices.has(key)) return false;
    const d = this.device, g = gid(main2);
    if (!d.hasGroup(g) || Number(this.st.gen?.[main2] ?? 0) !== need) return false;
    if (Number(n.epoch ?? 0) > Number(d.epoch(g))) await this.applyCommits(main2);
    let ok = false;
    try {
      const got = d.process(g, unb64(n.msg));
      const body = got.kind === "app" && got.plaintext ? JSON.parse(dec.decode(got.plaintext)) : null;
      ok = !!body && body.chat_id === main2 && Number(body.e2e_off?.generation ?? NaN) === need;
    } catch {
      ok = false;
    }
    if (!ok) {
      this.badNotices.add(key);
      return false;
    }
    return done("signed by the owner's device");
  }
  /** In the group: already, or joined from a waiting welcome. */
  async joinOrCreate(main2, on) {
    const d = this.device, g = gid(main2);
    if (!d.hasGroup(g)) {
      const r = await this.e2e("welcomes", { device_id: this.st.device_id });
      for (const w of Array.isArray(r) ? r : r?.welcomes ?? []) {
        if (w.group_chat_id !== main2) continue;
        try {
          d.join(unb64(w.welcome));
          this.st.joined[main2] = w.epoch + 1;
        } catch {
        }
        try {
          await this.e2e("ack_welcome", { id: w.id });
        } catch {
        }
      }
    }
    return d.hasGroup(g);
  }
  /** A group we created ourselves that another member's group won over (both started it at once,
   *  right after the owner switched encryption on): drop ours. True if dropped. */
  dropOwnGroup(main2) {
    const d = this.device, g = gid(main2);
    const freshOwn = this.st.joined[main2] === 0 && d.hasGroup(g) && Number(d.epoch(g)) === 0;
    if (!this.st.created?.[main2] && !freshOwn) return false;
    if (d.hasGroup(g)) d.deleteGroup(g);
    delete this.st.created?.[main2];
    delete this.st.joined[main2];
    this.log.info?.("bluechatbox e2e: the owner's app started the encrypted chat at the same time; joining theirs");
    return true;
  }
  /** Commits we missed, in order. False if our own group turned out not to be the real one (it was
   *  dropped; the caller joins from the welcome). */
  async applyCommits(main2) {
    const d = this.device, g = gid(main2);
    for (; ; ) {
      const r = await this.e2e("commits_since", { chat_id: main2, from_epoch: Number(d.epoch(g)) });
      const commits = Array.isArray(r) ? r : r?.commits ?? [];
      if (!commits.length) return true;
      for (const c of commits) {
        if (c.epoch !== Number(d.epoch(g))) continue;
        try {
          d.process(g, unb64(c.commit));
        } catch (e) {
          if (this.dropOwnGroup(main2)) return false;
          throw e;
        }
        delete this.st.created?.[main2];
      }
      if (commits.length < 500) return true;
    }
  }
  // ---- messages ------------------------------------------------------------------------------
  async encrypt(chatId, body) {
    const s = await this.state(chatId);
    if (!s.on || !s.group_chat_id) throw new Error("This chat isn't encrypted");
    const main2 = s.group_chat_id;
    return this.run(async () => {
      await this.load();
      if (!await this.sync(main2, true)) throw new Error("This agent hasn't been added to the encrypted chat yet: open the chat in BlueChatBox so your app can add it, then try again.");
      const g = gid(main2);
      const epoch = Number(this.device.epoch(g));
      const msg = b64(this.device.encrypt(g, enc.encode(JSON.stringify({ chat_id: chatId, ...body }))));
      return { epoch, msg };
    });
  }
  /** Every message object in a tool result that carries e2e gets its text back. */
  async decryptResult(r, chatHint) {
    const items = [];
    const walk = (x, chat) => {
      if (Array.isArray(x)) {
        for (const y of x) walk(y, chat);
        return;
      }
      if (!x || typeof x !== "object") return;
      const here = typeof x.chat_id === "string" ? x.chat_id : chat;
      if ((x.id || x.message_id) && typeof x.e2e?.msg === "string") {
        if (here) items.push({ o: x, chat: here });
        return;
      }
      for (const k of Object.keys(x)) walk(x[k], here);
    };
    walk(r, chatHint);
    if (!items.length) return;
    const need = [];
    for (const it of items) {
      const p = this.plain.get(keyOf(String(it.o.id ?? it.o.message_id), it.o.e2e.msg));
      if (p) this.show(it.o, p, it.chat);
      else need.push(it);
    }
    if (!need.length) return;
    need.sort((a, b) => (a.o.seq ?? 0) - (b.o.seq ?? 0));
    const byMain = /* @__PURE__ */ new Map();
    for (const it of need) {
      const s = await this.state(it.chat).catch(() => null);
      if (!s?.group_chat_id) {
        this.show(it.o, { chat_id: it.chat, text: null, failed: "unreadable", at: Date.now() }, it.chat);
        continue;
      }
      byMain.set(s.group_chat_id, [...byMain.get(s.group_chat_id) ?? [], it]);
    }
    await this.run(async () => {
      await this.load();
      for (const [main2, list] of byMain) {
        let hiccup = false;
        const inGroup = await this.sync(main2, false).catch(() => {
          hiccup = true;
          return false;
        });
        const g = gid(main2);
        for (const { o, chat } of list) {
          const id = String(o.id ?? o.message_id), key = keyOf(id, o.e2e.msg);
          const known = this.plain.get(key);
          if (known) {
            this.show(o, known, chat);
            continue;
          }
          let p;
          try {
            if (!inGroup) throw new Error("not in group");
            if (Number(o.e2e.epoch) > Number(this.device.epoch(g))) await this.sync(main2, false, true).catch((e) => {
              hiccup = true;
              throw e;
            });
            const got = this.device.process(g, unb64(o.e2e.msg));
            if (got.kind !== "app" || !got.plaintext) throw new Error(got.kind);
            const body = JSON.parse(dec.decode(got.plaintext));
            if (body.chat_id !== chat) throw new Error("wrong chat");
            const files = Array.isArray(o.e2e_files) ? o.e2e_files.map(String) : [];
            let atts = Array.isArray(body.attachments) ? body.attachments.filter((a) => a && files.includes(String(a.id)) && a.key && a.nonce && a.sha256) : [];
            if (!atts.length) {
              for (const [k, v] of this.plain) if (k.startsWith(`${id}:`) && v.chat_id === chat && v.attachments?.length) {
                atts = v.attachments;
                break;
              }
            }
            const extra = {};
            for (const k of ["location", "meeting_point", "contact"]) if (body[k] !== void 0) extra[k] = body[k];
            if (body.poll && Array.isArray(body.poll.options) && (!o.poll_e2e || Number(o.poll_e2e.options) === body.poll.options.length)) {
              extra.poll = { ...body.poll, ...o.poll_e2e?.multiple !== void 0 ? { multiple: !!o.poll_e2e.multiple } : {}, ...o.poll_e2e?.ends_at ? { ends_at: o.poll_e2e.ends_at } : {} };
            }
            p = {
              chat_id: chat,
              text: String(body.text ?? ""),
              reply_to: body.reply_to ?? null,
              ...body.buttons ? { buttons: body.buttons } : {},
              ...atts.length ? { attachments: atts } : {},
              ...Object.keys(extra).length ? { extra } : {},
              at: Date.now(),
              in: true
            };
          } catch {
            const joined = this.st.joined[main2];
            p = { chat_id: chat, text: null, at: Date.now(), failed: joined === void 0 || Number(o.e2e.epoch) < joined ? "before_device" : "unreadable" };
            if (hiccup) {
              p.failed = "unreadable";
              this.show(o, p, chat);
              continue;
            }
          }
          this.keep(key, p);
          this.show(o, p, chat);
        }
      }
    });
  }
  show(o, p, chat) {
    if (p.chat_id !== chat) p = { chat_id: chat, text: null, failed: "unreadable", at: Date.now() };
    o.content = p.text ?? (p.failed === "before_device" ? "\u{1F512} Sent before this agent was added to the encrypted chat" : PLACEHOLDER);
    for (const a of p.attachments ?? []) {
      const url = linkFor(p.chat_id, a);
      fileLinks.set(url, { chat: p.chat_id, a, mid: String(o.id ?? o.message_id ?? "") });
      const frag = a.width && a.height ? `#w=${a.width}&h=${a.height}` : "";
      const token = a.kind === "image" ? `![image](${url}${frag})` : `[file:${String(a.name ?? "file").replace(/[\]|]/g, "_")}|${Number(a.size ?? 0)}|${a.mime ?? ""}](${url}${frag})`;
      o.content = o.content ? `${o.content}
${token}` : token;
    }
    o.reply_to = p.reply_to ?? null;
    delete o.reply_to_id;
    if (o.payload && typeof o.payload === "object") delete o.payload.reply_to;
    if (p.buttons) o.buttons = p.buttons;
    else delete o.buttons;
    for (const k of ["location", "meeting_point", "contact", "poll"]) {
      if (p.extra?.[k] !== void 0) o[k] = p.extra[k];
      else delete o[k];
    }
    delete o.text;
    o.e2e_plain = p.text !== null;
    this.shown.add(o);
    if (p.text !== null) this.opened.add(o);
    if (p.own) this.ownRows.add(o);
    else this.ownRows.delete(o);
    if (p.in && !p.own && p.text !== null) this.inRows.add(o);
    else this.inRows.delete(o);
  }
  opened = /* @__PURE__ */ new WeakSet();
  ownRows = /* @__PURE__ */ new WeakSet();
  inRows = /* @__PURE__ */ new WeakSet();
  // rows decrypted here from someone else's message  // rows whose text is this agent's own (from its sent copy)   // rows whose content was decrypted here
  shown = /* @__PURE__ */ new WeakSet();
  // …or replaced by our own "can't read this" line
  /** An owner action (pause a scheduled job, stop a task, delete a chat…) that the owner's device sent
   *  encrypted in the pair's group. Returns the action when it is genuine, current and new; otherwise null.
   *  Checked: it decrypts as a message of this pair's group, names this pair, carries the current encryption
   *  generation, was made in the last 24 hours, and its id hasn't been carried out before (ids are kept on disk). */
  async openAction(blob) {
    const owner = this.creds.ownerChatId;
    if (!owner || !this.active || typeof blob?.msg !== "string") return null;
    const s = await this.state(owner).catch(() => null);
    const main2 = s?.group_chat_id;
    if (!s?.on || !main2) return null;
    return this.run(async () => {
      await this.load();
      try {
        if (!await this.sync(main2, false)) return null;
        const g = gid(main2);
        if (Number(blob.epoch) > Number(this.device.epoch(g))) await this.sync(main2, false, true);
        const got = this.device.process(g, unb64(blob.msg));
        if (got.kind !== "app" || !got.plaintext) return null;
        const body = JSON.parse(dec.decode(got.plaintext));
        const a = body?.action, now = Date.now();
        if (body?.chat_id !== main2 || !a || typeof a !== "object" || typeof a.kind !== "string") return null;
        if (typeof body.gen !== "number" || body.gen !== Number(s.generation ?? 0)) return null;
        if (typeof body.id !== "string" || !body.id || typeof body.at !== "number") return null;
        if (body.at < now - 864e5 || body.at > now + 6e5) return null;
        const seen = this.st.acts ??= {};
        for (const [k, v] of Object.entries(seen)) if (now - Number(v) > 1728e5) delete seen[k];
        if (seen[body.id]) return null;
        seen[body.id] = now;
        return a;
      } catch {
        return null;
      }
    });
  }
  /** Whether this row's text is this agent's own message (from the copy it kept when sending). */
  isOwn(m) {
    return !!m && typeof m === "object" && this.ownRows.has(m);
  }
  /** Whether this row's content was decrypted from the group. */
  wasOpened(m) {
    return !!m && typeof m === "object" && this.opened.has(m);
  }
  /** Whether a message in the owner's chats may be acted on. In an encrypted pair only a message that was
   *  decrypted from the group counts (or our own "can't read this" line in its place): a plain row there is
   *  the server's word, not the owner's, whenever it was written. */
  async inboundOk(m) {
    if (!m || typeof m !== "object" || !this.creds.ownerChatId) return true;
    if (this.ownRows.has(m)) return false;
    if (this.opened.has(m)) return this.inRows.has(m);
    if (this.shown.has(m)) return true;
    if (!await this.pairOn()) return true;
    return !await this.pairOn(true);
  }
  async sendEncrypted(c, args, signal) {
    const body = { text: String(args.content ?? ""), reply_to: args.reply_to ?? null };
    if (args.buttons?.length) body.buttons = args.buttons;
    if (args.task) body.task = args.task;
    const e = await this.encrypt(args.chat_id, body);
    const out = { chat_id: args.chat_id, e2e: { ...e, ...args.buttons?.length ? { buttons_meta: { count: args.buttons.length } } : {} } };
    for (const k of ["reply_to", "agent_name", "streaming"]) if (args[k] !== void 0) out[k] = args[k];
    const r = await c.callRaw("send_message", out, signal);
    const id = r?.message?.id ?? r?.message_id ?? r?.id;
    if (id) {
      this.sentChat.set(String(id), args.chat_id);
      await this.run(async () => {
        this.keep(keyOf(String(id), e.msg), { chat_id: args.chat_id, text: String(args.content ?? ""), reply_to: args.reply_to ?? null, at: Date.now(), own: true });
      });
    }
    return r;
  }
  async editEncrypted(c, chatId, args, signal) {
    const body = { text: String(args.content ?? "") };
    if (args.task) body.task = args.task;
    const e = await this.encrypt(chatId, body);
    const out = { message_id: args.message_id, e2e: e };
    for (const k of ["streaming", "streaming_done"]) if (args[k] !== void 0) out[k] = args[k];
    const r = await c.callRaw("edit_message", out, signal);
    await this.run(async () => {
      let attachments;
      for (const [k, v] of this.plain) if (k.startsWith(`${args.message_id}:`) && v.attachments?.length) {
        attachments = v.attachments;
        break;
      }
      this.keep(keyOf(String(args.message_id), e.msg), { chat_id: chatId, text: String(args.content ?? ""), ...attachments ? { attachments } : {}, at: Date.now(), own: true });
    });
    return r;
  }
  /** The decrypted bytes behind a stand-in file link; null for any other link. */
  async fileFor(url, maxBytes, signal) {
    const hit = fileLinks.get(url.split("#")[0]);
    if (!hit) return null;
    const { chat, a, mid } = hit;
    if ((a.size ?? 0) > maxBytes) throw Object.assign(new Error("too large"), { tooLarge: true });
    const r = a.view_once && mid ? await this.e2e("open_view_once", { message_id: mid }) : await this.e2e("file_url", { chat_id: chat, file_id: a.id });
    const { bytes: enc2 } = await guardedGet(String(r?.url ?? r), maxBytes + 16, { signal, redirects: 0, failed: (st) => `download ${st}` });
    if (crypto.createHash("sha256").update(enc2).digest("base64") !== a.sha256.replace(/\s+/g, "")) throw new Error("checksum mismatch");
    const d = crypto.createDecipheriv("aes-256-gcm", Buffer.from(a.key, "base64"), Buffer.from(a.nonce, "base64"));
    d.setAuthTag(enc2.subarray(enc2.length - 16));
    const bytes = Buffer.concat([d.update(enc2.subarray(0, enc2.length - 16)), d.final()]);
    return { bytes, mime: a.mime, name: a.name };
  }
  /** send_file to an encrypted chat: encrypt the file here, upload it, then send the message that carries its key. */
  async sendFileEncrypted(c, args, signal) {
    let bytes, name = String(args.filename ?? ""), mime = String(args.mime_type ?? "");
    if (args.data_base64) {
      bytes = Buffer.from(String(args.data_base64).replace(/^data:[^,]*,/, ""), "base64");
    } else {
      const u = new URL(String(args.url));
      if (u.protocol !== "https:") throw new Error("Only https links can be sent");
      const got = await guardedGet(u.toString(), MAX_FILE - 16, { signal, redirects: 3, failed: (st) => `Couldn't download the file (${st})` });
      bytes = got.bytes;
      if (!mime) mime = got.mime;
      if (!name) name = decodeURIComponent(u.pathname.split("/").pop() ?? "") || "file";
    }
    if (!bytes.length) throw new Error("The file is empty");
    if (bytes.length > MAX_FILE - 16) throw new Error(`File is ${(bytes.length / 1048576).toFixed(1)} MB; encrypted chats take up to 20 MB per file`);
    mime = sniff(bytes) ?? (mime || "application/octet-stream");
    const key = crypto.randomBytes(32), nonce = crypto.randomBytes(12);
    const ci = crypto.createCipheriv("aes-256-gcm", key, nonce);
    const sealed = Buffer.concat([ci.update(bytes), ci.final(), ci.getAuthTag()]);
    const up = await this.e2e("upload_file", { chat_id: args.chat_id, data_base64: sealed.toString("base64") });
    const id = String(up?.file_id ?? "");
    if (!id) throw new Error("Upload failed");
    const kind = kindOf(mime);
    const att = {
      id,
      kind,
      name: name || (kind === "image" ? "image" : "file"),
      mime,
      size: bytes.length,
      key: key.toString("base64"),
      nonce: nonce.toString("base64"),
      sha256: crypto.createHash("sha256").update(sealed).digest("base64"),
      ...kind === "image" ? imageSize(bytes) : {}
    };
    const text = String(args.caption ?? "");
    const e = await this.encrypt(args.chat_id, { text, reply_to: null, attachments: [att] });
    const r = await c.callRaw("send_message", { chat_id: args.chat_id, e2e: { ...e, files: [id] }, ...args.agent_name ? { agent_name: args.agent_name } : {} }, signal);
    const mid = r?.message?.id ?? r?.message_id ?? r?.id;
    if (mid) await this.run(async () => {
      this.keep(keyOf(String(mid), e.msg), { chat_id: args.chat_id, text, attachments: [att], at: Date.now(), own: true });
    });
    return r;
  }
  // ---- titles (side chats and scheduled jobs) --------------------------------------------------
  // Bound to the pair: the body's chat_id is the main chat. Kept by the SHA-256 of msg, since lists
  // with the same encrypted titles are read again and again.
  async encTitle(body, forChat) {
    const main2 = this.creds.ownerChatId;
    const bind = forChat ? { for: forChat, field: "title", gen: Number((await this.state(main2)).generation ?? 0), rev: Math.max(Date.now(), (this.st?.revs?.[`${forChat}:title`] ?? 0) + 1) } : void 0;
    const e = await this.encrypt(main2, { ...body, ...bind ?? {} });
    await this.run(async () => {
      this.keep(`t:${crypto.createHash("sha256").update(e.msg).digest("base64url")}`, { chat_id: main2, text: String(body.title ?? ""), at: Date.now(), ...bind ? { bind } : {} });
    });
    return e;
  }
  /** Encrypted side-chat titles and descriptions in a result (title_e2e / description_e2e) are opened in
   *  place: the plain text goes into title / description. */
  /** Titles and Instructions (chats and chat events). While the pair is encrypted, only the encrypted
   *  field counts: a plain title or description beside it, or instead of it, is dropped, so the server
   *  can't put words in the owner's mouth (a side chat's Instructions reach the agent as the owner's). */
  async decryptTitles(r, whole = false, dest) {
    const FIELDS = ["title", "description"];
    const items = [];
    const walk = (x) => {
      if (Array.isArray(x)) {
        for (const y of x) walk(y);
        return;
      }
      if (!x || typeof x !== "object") return;
      if (typeof x.title_e2e?.msg === "string") items.push({ o: x, field: "title", blob: x.title_e2e });
      if (typeof x.description_e2e?.msg === "string") items.push({ o: x, field: "description", blob: x.description_e2e });
      if (typeof x.image_e2e?.msg === "string" && typeof x.chat_id === "string") items.push({ o: x, field: "photo", blob: x.image_e2e });
      for (const k of Object.keys(x)) if (k !== "title_e2e" && k !== "description_e2e" && k !== "image_e2e") walk(x[k]);
    };
    walk(r);
    const carriers = [];
    const collect = (x) => {
      if (Array.isArray(x)) {
        for (const y of x) collect(y);
        return;
      }
      if (!x || typeof x !== "object") return;
      if (FIELDS.some((f) => typeof x[f] === "string" && x[f])) carriers.push(x);
      for (const k of Object.keys(x)) if (k !== "title_e2e" && k !== "description_e2e") collect(x[k]);
    };
    collect(whole ? r : [r?.chat_events, r?.chats]);
    const owner = this.creds.ownerChatId;
    if (!items.length && !carriers.length || !owner) return;
    const s = await this.state(owner).catch(() => null);
    const on = s ? !!s.on : (this.knownOn.get(owner) ?? this.st?.on?.[owner] ?? savedOn(owner)) === true;
    const main2 = s?.group_chat_id;
    const opened = /* @__PURE__ */ new Set();
    const tag = (o, f) => {
      let id = this.ids.get(o);
      if (!id) this.ids.set(o, id = ++this.idSeq);
      return `${id}:${f}`;
    };
    try {
      if (items.length) await this.run(async () => {
        await this.load();
        let synced = false;
        for (const it of items) {
          const key = `${it.field === "title" ? "t" : it.field === "photo" ? "p" : "d"}:${crypto.createHash("sha256").update(it.blob.msg).digest("base64url")}`;
          let p = this.plain.get(key);
          if (!p && main2) {
            try {
              if (!synced) {
                synced = true;
                await this.sync(main2, false);
              }
              const g = gid(main2);
              if (Number(it.blob.epoch) > Number(this.device.epoch(g))) await this.sync(main2, false, true);
              const got = this.device.process(g, unb64(it.blob.msg));
              const body = JSON.parse(dec.decode(got.plaintext));
              if (got.kind !== "app" || body.chat_id !== main2) throw new Error("not this pair's");
              const bind = {};
              if (typeof body.for === "string") bind.for = body.for;
              if (typeof body.field === "string") bind.field = body.field;
              if (typeof body.gen === "number") bind.gen = body.gen;
              if (typeof body.rev === "number") bind.rev = body.rev;
              bind.seen = Number(s?.generation ?? 0);
              p = { chat_id: main2, text: String(body[it.field] ?? ""), at: Date.now(), bind, ...it.field === "photo" ? { extra: { main: String(body.main ?? "") } } : {} };
            } catch {
              p = { chat_id: main2, text: null, failed: "unreadable", at: Date.now() };
            }
            this.keep(key, p);
          }
          const where = dest ?? (typeof it.o.chat_id === "string" ? it.o.chat_id : void 0), genNow = Number(s?.generation ?? 0);
          const ok = !!p && p.text !== null && this.boundTo(p, it.field, where, genNow);
          if (it.field === "photo") {
            if (on && ok && where && p.text && p.bind?.seen === genNow) {
              this.keepSide(where, genNow, { p: { photo: p.text, main: String(p.extra?.main ?? "") } });
              let f = this.okFields.get(it.o);
              if (!f) this.okFields.set(it.o, f = /* @__PURE__ */ new Set());
              f.add("photo");
            }
            continue;
          }
          if (on && ok && where && it.field === "description") this.keepSide(where, genNow, { d: p.text ? { text: p.text, rev: Number(p.bind?.rev ?? 0) } : null });
          if (on) {
            it.o[it.field] = ok ? p.text : "";
            opened.add(tag(it.o, it.field));
            if (ok) {
              let f = this.okFields.get(it.o);
              if (!f) this.okFields.set(it.o, f = /* @__PURE__ */ new Set());
              f.add(it.field);
            }
          } else if (ok && !it.o[it.field]) it.o[it.field] = p.text;
        }
      });
    } finally {
      if (on) {
        for (const it of items) if (!opened.has(tag(it.o, it.field))) it.o[it.field] = "";
        for (const o of carriers) for (const f of FIELDS) if (typeof o[f] === "string" && o[f] && !opened.has(tag(o, f))) o[f] = "";
      }
    }
  }
  /** Whether an opened title or description belongs where the server put it. Inside the encrypted body the
   *  owner's app says which side chat it is for, which field, which encryption generation, and a revision.
   *  Instructions must carry all of that (they reach the agent as the owner's standing instructions): one
   *  made for another side chat, or older than one already accepted, is refused. A title is checked against
   *  whatever it carries (titles from before this format carry nothing). */
  boundTo(p, field, chat, gen) {
    const b = p.bind ?? {};
    const strict = field === "description";
    if (b.field !== void 0 ? b.field !== field : strict) return false;
    if (b.for !== void 0 ? !chat || b.for !== chat : strict) return false;
    if (b.gen !== void 0 ? b.gen !== gen : strict) return false;
    if (b.rev === void 0) return !strict;
    if (!chat) return !strict;
    const key = `${chat}:${field}`, revs = this.st.revs ??= {};
    if (b.rev < (revs[key] ?? 0)) return false;
    revs[key] = b.rev;
    return true;
  }
  keepSide(chat, gen, patch) {
    const kept = this.st.kept ??= {}, cur = { ...kept[chat] ?? { gen } };
    cur.gen = gen;
    if (patch.d !== void 0) {
      if (patch.d) cur.d = patch.d;
      else delete cur.d;
    }
    if (patch.p !== void 0) {
      if (patch.p) cur.p = patch.p;
      else delete cur.p;
    }
    if (cur.d || cur.p) kept[chat] = cur;
    else delete kept[chat];
  }
  /** After the owner's device restarts encryption (a new generation): the side chats whose Instructions or
   *  picture are still there but can't be opened in the new group, with the copy this install last decrypted
   *  and checked, encrypted again for the new group. `chats` is the list as just read. The caller sends each
   *  with restore_side_chat and then calls restored(). Nothing is restored for a side chat whose Instructions
   *  or picture the owner has removed. */
  async restorable(chats) {
    const main2 = this.creds.ownerChatId;
    if (!main2 || !this.active) return [];
    const s = await this.state(main2).catch(() => null);
    if (!s?.on) return [];
    const gen = Number(s.generation ?? 0), out = [];
    for (const c of chats) {
      const chat = typeof c?.chat_id === "string" ? c.chat_id : "", k = chat ? this.st.kept?.[chat] : void 0;
      if (!k || c?.is_main || k.gen >= gen) continue;
      const item = { chat_id: chat };
      if (k.d && c.description_e2e && !this.verified(c, "description")) {
        const rev = Math.max(Date.now(), (this.st.revs?.[`${chat}:description`] ?? 0) + 1, k.d.rev + 1);
        const bind = { for: chat, field: "description", gen, rev };
        const e = await this.encrypt(main2, { description: k.d.text, ...bind, restored: true });
        await this.run(async () => {
          this.keep(`d:${crypto.createHash("sha256").update(e.msg).digest("base64url")}`, { chat_id: main2, text: k.d.text, at: Date.now(), bind: { ...bind, seen: gen } });
        });
        item.description_e2e = e;
      }
      if (k.p && c.image_e2e && !this.verified(c, "photo")) {
        const bind = { for: chat, field: "photo", gen, rev: Date.now() };
        const e = await this.encrypt(main2, { photo: k.p.photo, main: k.p.main, ...bind, restored: true });
        await this.run(async () => {
          this.keep(`p:${crypto.createHash("sha256").update(e.msg).digest("base64url")}`, { chat_id: main2, text: k.p.photo, at: Date.now(), bind: { ...bind, seen: gen }, extra: { main: k.p.main } });
        });
        item.image_e2e = e;
      }
      if (item.description_e2e || item.image_e2e) out.push(item);
    }
    return out;
  }
  /** Sends one hand-back (the server takes it only while it waits for this agent's re-send after a restart). */
  async sendRestore(item) {
    const v2 = (b) => ({ v: 2, epoch: Number(b.epoch), msg: String(b.msg) });
    await this.e2e("restore_side_chat", { chat_id: item.chat_id, ...item.description_e2e ? { description_e2e: v2(item.description_e2e) } : {}, ...item.image_e2e ? { image_e2e: v2(item.image_e2e) } : {} });
  }
  /** The newest title of a side chat that this install decrypted and checked at some point (it keeps them). */
  keptTitle(chat) {
    let best;
    for (const [k, v] of this.plain) if (k.startsWith("t:") && v.bind?.for === chat && v.text && (!best || v.at > best.at)) best = v;
    return best?.text ?? void 0;
  }
  /** A side chat's hand-back was accepted by the server: its kept copy now belongs to the current generation. */
  async restored(chat) {
    const s = await this.state(this.creds.ownerChatId).catch(() => null);
    if (!s) return;
    await this.run(async () => {
      const k = this.st.kept?.[chat];
      if (k) k.gen = Number(s.generation ?? 0);
    });
  }
  okFields = /* @__PURE__ */ new WeakMap();
  // objects whose title / description was decrypted and checked here
  /** Whether this object's title or description came out of the encryption and passed its checks here
   *  (as opposed to text the server sent, or anything fetched before encryption was set up). */
  verified(o, field) {
    return !!o && typeof o === "object" && !!this.okFields.get(o)?.has(field);
  }
  /** "on", "off", or "unknown" when the server can't be asked and this computer has never seen the pair's state. */
  async pairState() {
    const owner = this.creds.ownerChatId;
    if (!owner) return "off";
    try {
      return (await this.state(owner)).on ? "on" : "off";
    } catch {
      const v = this.knownOn.get(owner) ?? this.st?.on?.[owner] ?? savedOn(owner);
      return v === void 0 ? "unknown" : v ? "on" : "off";
    }
  }
  ids = /* @__PURE__ */ new WeakMap();
  idSeq = 0;
  /** Opens encrypted fields (title_e2e / description_e2e) of one object, e.g. a chat event's data. */
  async openFields(o, chat) {
    try {
      await this.decryptTitles(o, true, chat);
    } catch {
      for (const f of ["title", "description"]) if (typeof o?.[f] === "string") o[f] = "";
    }
  }
  /** For anything we're about to send: whether the chat is encrypted. A fresh answer if the server gives
   *  one, else the last one we had confirmed; with neither, nothing is sent (never plain on a guess). */
  async onForSend(chatId) {
    try {
      const s = await this.state(chatId, true);
      if (s.held) throw new HeldError();
      return !!s.on;
    } catch (e) {
      if (e instanceof HeldError) throw e;
      if ((this.knownOn.get(chatId) ?? this.st?.on?.[chatId]) === true) return true;
      throw new Error(`Couldn't check whether this chat is end-to-end encrypted, so nothing was sent. Try again in a moment. (${e?.message ?? e})`);
    }
  }
  /** Drop every remembered on/off (called on each switch event), so the next send asks the server. */
  forget() {
    this.states.clear();
  }
  /** Whether the pair is encrypted as far as this computer knows (a fresh answer when the server gives one;
   *  the server saying "off" without the owner's signed notice still counts as encrypted). */
  async pairOn(fresh = false) {
    const owner = this.creds.ownerChatId;
    if (!owner) return false;
    try {
      return !!(await this.state(owner, fresh)).on;
    } catch {
      return (this.knownOn.get(owner) ?? this.st?.on?.[owner] ?? savedOn(owner)) === true;
    }
  }
  /** For sends: a fresh answer every time (see onForSend); can't check → throws unless it was on. */
  async pairOnForSend() {
    if (!this.creds.ownerChatId) return false;
    return this.onForSend(this.creds.ownerChatId);
  }
  async newChatEncrypted(c, args, signal) {
    const { title, first_message, ...rest } = args;
    const out = { ...rest, title_e2e: await this.encTitle({ title: String(title ?? "") }) };
    const r = await c.callRaw("new_chat", out, signal);
    const id = String(r?.chat_id ?? "");
    if (id && first_message) {
      try {
        await this.sendEncrypted(c, { chat_id: id, content: String(first_message) }, signal);
      } catch (e) {
        this.log.warn?.(`bluechatbox e2e: first message of the new chat: ${e?.message ?? e}`);
      }
    }
    return r;
  }
  async jobsEncrypted(c, args, signal) {
    const jobs = [];
    for (const j2 of args.jobs ?? []) {
      const { title, schedule, ...rest } = j2;
      jobs.push({ ...rest, e2e: await this.encTitle({ job_id: j2.job_id, title: String(title ?? ""), schedule: schedule ?? null }) });
    }
    return c.callRaw("report_scheduled_jobs", { ...args, jobs }, signal);
  }
  /** The whole command list as one encrypted object: names of skills can say something about a person. */
  async commandsEncrypted(c, args, signal) {
    return c.callRaw("report_commands", { commands: [], e2e: await this.encTitle({ field: "commands", commands: args.commands ?? [] }) }, signal);
  }
  /** Plain first; while the pair is encrypted (or the server says so), the encrypted form. */
  async titled(c, tool, args, enc2, signal) {
    if (await this.pairOnForSend()) return enc2();
    try {
      return await c.callRaw(tool, args, signal);
    } catch (e) {
      if (!/end-to-end encrypted|must be too|encrypted/i.test(String(e?.message ?? e))) throw e;
      if (this.creds.ownerChatId) this.states.delete(this.creds.ownerChatId);
      return enc2();
    }
  }
  /** create_poll to an encrypted chat: the question and options go inside; the server sees only how many options there are. */
  async pollEncrypted(c, args, signal) {
    const options = (args.options ?? []).map(String).slice(0, 10);
    const multiple = !!args.multiple;
    const poll = { question: String(args.question ?? ""), options: options.map((t, i) => ({ id: i + 1, text: t })), multiple };
    const text = [`\u{1F4CA} ${poll.question}`, ...options.map((t) => `\u2022 ${t}`)].join("\n");
    const e = await this.encrypt(args.chat_id, { text, reply_to: null, poll });
    const r = await c.callRaw("send_message", {
      chat_id: args.chat_id,
      e2e: { ...e, poll: { options: options.length, multiple, ...args.ends_after ? { ends_after: args.ends_after } : {} } },
      ...args.agent_name ? { agent_name: args.agent_name } : {}
    }, signal);
    const mid = r?.message?.id ?? r?.message_id ?? r?.id;
    if (mid) {
      this.sentChat.set(String(mid), args.chat_id);
      await this.run(async () => {
        this.keep(keyOf(String(mid), e.msg), { chat_id: args.chat_id, text, extra: { poll }, at: Date.now(), own: true });
      });
    }
    return r;
  }
  /** Search an encrypted chat on this computer: read it back page by page (up to 1,000 messages), decrypt,
   *  and match every word of the query. Newest first, the same shape as the server's search. */
  async searchLocal(c, chat, args, signal) {
    const words = String(args?.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const limit = Math.min(Math.max(Number(args?.limit) || 10, 1), 50);
    const results = [];
    if (!words.length) return { results, searched_on_this_computer: true };
    let before;
    for (let page = 0; page < 10 && results.length < limit; page++) {
      const r = await c.callRaw("read_messages", { chat_id: chat, limit: 100, ...before ? { before_seq: before } : {} }, signal);
      const msgs = r?.messages ?? [];
      if (!msgs.length) break;
      await this.decryptResult(r, chat);
      const seqs = msgs.map((m) => Number(m.seq)).filter(Number.isFinite);
      for (const m of [...msgs].sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0))) {
        if (m.deleted || m.deleted_at) continue;
        if (!this.opened.has(m)) continue;
        const text = String(m.content ?? "").toLowerCase();
        if (words.every((w) => text.includes(w))) results.push(m);
        if (results.length >= limit) break;
      }
      if (!seqs.length || msgs.length < 100) break;
      before = Math.min(...seqs);
    }
    return { results, searched_on_this_computer: true };
  }
  /** Set by the channel: whether a chat is one of the owner's chats with this agent (the main chat or a side chat). */
  isPairChat = (chatId) => chatId === this.creds.ownerChatId;
  /** Message rows of an encrypted chat with the owner, as returned to the plugin: only rows decrypted here (or
   *  our own "can't read this" line in their place) keep their content. In history (read_messages) any other
   *  row is left out, and so is a row that names another chat than the one asked for. In the live feed
   *  (wait_for_messages) it stays, so the reader moves past it, but emptied of everything the server wrote. */
  async sealRows(tool, r, asked) {
    const rows = Array.isArray(r?.messages) ? r.messages : Array.isArray(r) ? r : void 0;
    if (!rows?.length || !this.creds.ownerChatId) return;
    const history = tool === "read_messages";
    let on;
    const keep = [];
    for (const m of rows) {
      if (!m || typeof m !== "object") {
        keep.push(m);
        continue;
      }
      const chat = typeof m.chat_id === "string" ? m.chat_id : asked;
      if (history && asked && typeof m.chat_id === "string" && m.chat_id !== asked) continue;
      if (!chat || !this.isPairChat(chat) || this.shown.has(m)) {
        keep.push(m);
        continue;
      }
      on ??= await this.pairOnForSend();
      if (!on) {
        keep.push(m);
        continue;
      }
      if (history) continue;
      for (const k of Object.keys(m)) if (!["id", "message_id", "chat_id", "seq", "created_at", "sender", "user_id", "sender_id", "is_mine", "from_self", "side_chat", "chat_kind"].includes(k)) delete m[k];
      m.content = "";
      keep.push(m);
    }
    if (Array.isArray(r?.messages)) r.messages = keep;
    else if (Array.isArray(r)) r.splice(0, r.length, ...keep);
  }
  static refused(e) {
    return /end-to-end encrypted/i.test(String(e?.message ?? e));
  }
  /** Every MCP tool call goes through here while encryption handling is active. */
  /** Before encryption is ready: anything sent to a chat that's encrypted (by the server's answer, or by
   *  the last answer saved here when the server can't say) is refused instead of going out plain. */
  async notReady(c, tool, args, signal) {
    if (!(SENDS.has(tool) || tool === "search_messages") || !this.creds.ownerChatId) {
      const r = await c.callRaw(tool, args, signal);
      const owner = this.creds.ownerChatId;
      if (owner && (tool === "wait_for_messages" || tool === "list_owner_chats") && (this.knownOn.get(owner) ?? this.st?.on?.[owner] ?? savedOn(owner)) === true) {
        const drop = (x) => {
          if (Array.isArray(x)) {
            for (const y of x) drop(y);
            return;
          }
          if (!x || typeof x !== "object") return;
          for (const f of ["title", "description"]) if (typeof x[f] === "string") x[f] = "";
          for (const k of Object.keys(x)) drop(x[k]);
        };
        drop([r?.chat_events, r?.chats]);
      }
      if (tool === "read_messages" || tool === "wait_for_messages") await this.sealRows(tool, r, args?.chat_id);
      return r;
    }
    const chat = String(args?.chat_id ?? this.creds.ownerChatId);
    let on;
    try {
      const s = await this.state(chat, true);
      if (s.held) throw new HeldError();
      on = !!s.on;
    } catch (e) {
      if (e instanceof HeldError) throw e;
      if ((this.knownOn.get(chat) ?? this.st?.on?.[chat] ?? savedOn(chat)) !== true)
        throw new Error(`Couldn't check whether this chat is end-to-end encrypted, so nothing was sent. Try again in a moment. (${e?.message ?? e})`);
      on = true;
    }
    if (on) throw new Error(this.outside ? "This chat is end-to-end encrypted, and only the running BlueChatBox channel can encrypt for it, so nothing was sent from here (qwen channel start bluechatbox)." : "This chat is end-to-end encrypted, but encryption isn't ready on this computer yet, so nothing was sent. Try again in a minute.");
    return c.callRaw(tool, args, signal);
  }
  async call(c, tool, args, signal) {
    if (!this.active) return this.notReady(c, tool, args, signal);
    if (tool === "send_message" && args?.chat_id && !args.e2e) {
      if (await this.onForSend(args.chat_id)) return this.sendEncrypted(c, args, signal);
      try {
        const r = await c.callRaw(tool, args, signal);
        this.noteChat(String(r?.message?.id ?? r?.message_id ?? r?.id ?? ""), args.chat_id);
        return r;
      } catch (e) {
        if (!_E2e.refused(e)) throw e;
        this.states.delete(args.chat_id);
        return this.sendEncrypted(c, args, signal);
      }
    }
    if (tool === "create_poll" && args?.chat_id) {
      if (await this.onForSend(args.chat_id)) return this.pollEncrypted(c, args, signal);
      try {
        return await c.callRaw(tool, args, signal);
      } catch (e) {
        if (!_E2e.refused(e)) throw e;
        this.states.delete(args.chat_id);
        return this.pollEncrypted(c, args, signal);
      }
    }
    if (tool === "send_file" && args?.chat_id) {
      if (await this.onForSend(args.chat_id)) return this.sendFileEncrypted(c, args, signal);
      try {
        return await c.callRaw(tool, args, signal);
      } catch (e) {
        if (!_E2e.refused(e)) throw e;
        this.states.delete(args.chat_id);
        return this.sendFileEncrypted(c, args, signal);
      }
    }
    if (tool === "edit_message" && args?.message_id && !args.e2e) {
      let chat = this.sentChat.get(String(args.message_id));
      if (!chat) {
        for (const [k, v] of this.plain) if (k.startsWith(`${args.message_id}:`)) {
          chat = v.chat_id;
          break;
        }
      }
      if (!chat) {
        if (await this.pairOnForSend()) throw new Error("Couldn't tell which chat this message is in while end-to-end encryption is on, so the edit wasn't sent.");
        return c.callRaw(tool, args, signal);
      }
      if (await this.onForSend(chat)) return this.editEncrypted(c, chat, args, signal);
      return c.callRaw(tool, args, signal);
    }
    if (tool === "new_chat") return this.titled(c, tool, args, () => this.newChatEncrypted(c, args, signal), signal);
    if (tool === "set_chat_title" && args?.chat_id) {
      const { title, ...rest } = args;
      return this.titled(c, tool, args, async () => c.callRaw(tool, { ...rest, title_e2e: await this.encTitle({ title: String(title ?? "") }, String(args.chat_id)) }, signal), signal);
    }
    if (tool === "report_commands") return this.titled(c, tool, args, () => this.commandsEncrypted(c, args, signal), signal);
    if (tool === "report_scheduled_jobs") return this.titled(c, tool, args, () => this.jobsEncrypted(c, args, signal), signal);
    if (tool === "search_messages") {
      const chat = String(args?.chat_id ?? this.creds.ownerChatId ?? "");
      if (chat && await this.onForSend(chat)) return this.searchLocal(c, chat, args, signal);
      return c.callRaw(tool, args, signal);
    }
    if (tool === "read_messages" || tool === "wait_for_messages" || tool === "list_owner_chats") {
      const r = await c.callRaw(tool, args, signal);
      try {
        await this.decryptResult(r, args?.chat_id);
        await this.decryptTitles(r);
      } catch (e) {
        this.log.warn?.(`bluechatbox e2e: couldn't decrypt: ${e?.message ?? e}`);
      } finally {
        if (tool !== "list_owner_chats") await this.sealRows(tool, r, args?.chat_id);
      }
      return r;
    }
    return c.callRaw(tool, args, signal);
  }
};
async function guardedCall(c, tool, args, signal) {
  const owner = c.creds.ownerChatId;
  if (!SENDS.has(tool) || !owner) return c.callRaw(tool, args, signal);
  const e = new E2e(c, c.creds), chat = String(args?.chat_id ?? owner);
  e.outside = true;
  if (chat !== owner) {
    let own;
    try {
      const r = await c.callRaw("list_owner_chats", {}, signal);
      own = new Set((r?.chats ?? []).map((x) => String(x?.chat_id)));
    } catch {
    }
    e.isPairChat = (id) => !own || id === owner || own.has(id);
  }
  return e.call(c, tool, args, signal);
}

// src/client.ts
var DEFAULT_BASE = "https://bluechatbox.com";
var PLUGIN_VERSION = "0.4.12";
var hooks = {};
var dirOverride;
function stateDir() {
  if (dirOverride) return dirOverride;
  const home = process.env.QWEN_HOME || path2.join(os.homedir(), ".qwen");
  return path2.join(home, "bluechatbox");
}
var credPath = () => path2.join(stateDir(), "credentials.json");
function loadCreds() {
  try {
    return JSON.parse(fs2.readFileSync(credPath(), "utf8"));
  } catch {
    return null;
  }
}
function saveCreds(c) {
  if (removed.has(agentIdOf(c))) return;
  const p = credPath();
  fs2.mkdirSync(path2.dirname(p), { recursive: true, mode: 448 });
  fs2.writeFileSync(p, JSON.stringify(c, null, 2), { mode: 384 });
}
function clearCreds() {
  try {
    fs2.rmSync(credPath());
  } catch {
  }
}
async function j(res) {
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }
  if (!res.ok) throw new Error(`BlueChatBox ${res.status}: ${text.slice(0, 300)}`);
  return body;
}
async function signup(name, baseUrl = DEFAULT_BASE, owner) {
  const b = await j(await fetch(`${baseUrl}/agent/identity`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // owner: the person's BlueChatBox username or email. If that account exists they get a request to
    // approve in the app, and the link code works only for them.
    body: JSON.stringify({ type: "anonymous", name, ...owner ? { owner } : {} })
  }));
  const t = b.credentials ?? b;
  if (!t.refresh_token || !t.access_token) throw new Error("Unexpected sign-up response from BlueChatBox");
  hooks.call = void 0;
  hooks.e2eFile = void 0;
  return {
    baseUrl,
    agentName: name,
    refreshToken: t.refresh_token,
    accessToken: t.access_token,
    accessExpiresAt: Date.now() + ((t.expires_in ?? 3e3) - 60) * 1e3,
    claimCode: b.claim?.code,
    claimUri: b.claim?.claim_uri
  };
}
var removed = /* @__PURE__ */ new Set();
function agentIdOf(c) {
  try {
    return String(JSON.parse(Buffer.from(String(c?.accessToken).split(".")[1], "base64url").toString("utf8")).sub ?? "");
  } catch {
    return "";
  }
}
var refusedSignIn = (e) => /Connect through OAuth|No profile|BlueChatBox 40[013]\b|MCP 40[13]\b|invalid_grant|invalid_token/.test(String(e?.message ?? e));
var saysRemoved = (e) => /(?:^|: )agent_removed:|"error":\s*"agent_removed"/.test(String(e?.message ?? e));
var askRemoved = async (c) => {
  try {
    await new BcbClient(c).callRaw("whoami");
    return false;
  } catch (e) {
    return saysRemoved(e);
  }
};
var removedTiming = { gap: 2e3 };
async function confirmRemoved(c, e) {
  if (removed.has(agentIdOf(c))) return true;
  if (!saysRemoved(e)) return false;
  await new Promise((r) => setTimeout(r, removedTiming.gap));
  return askRemoved(c);
}
var accountRemoved = async (c) => await askRemoved(c) && await confirmRemoved(c, "agent_removed:");
function forgetAgent(c) {
  const id = agentIdOf(c);
  if (!id) return;
  removed.add(id);
  if (agentIdOf(loadCreds()) !== id) return;
  clearCreds();
  try {
    fs2.writeFileSync(removedPath(), JSON.stringify({ name: c.agentName }), { mode: 384 });
  } catch {
  }
}
var removedPath = () => path2.join(stateDir(), "removed.json");
function removedAgent() {
  try {
    return String(JSON.parse(fs2.readFileSync(removedPath(), "utf8")).name);
  } catch {
    return void 0;
  }
}
function clearRemovedAgent() {
  try {
    fs2.rmSync(removedPath());
  } catch {
  }
}
function greeting(dm, kind, english) {
  const t = dm?.greetings?.[kind];
  return typeof t === "string" && t.trim() && t.length <= 1e3 ? t.trim() : english;
}
var BcbClient = class {
  constructor(creds) {
    this.creds = creds;
  }
  sid;
  rpcId = 1;
  async token() {
    const c = this.creds;
    if (removed.has(agentIdOf(c))) throw new Error("This agent was removed in BlueChatBox.");
    if (c.accessToken && (c.accessExpiresAt ?? 0) > Date.now()) return c.accessToken;
    const b = await j(await fetch(`${c.baseUrl}/agent/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refresh_token: c.refreshToken, user_id: agentIdOf(c) || void 0 })
      // with its id, a removed agent is told so
    }));
    const t = b.credentials ?? b;
    c.accessToken = t.access_token;
    c.refreshToken = t.refresh_token ?? c.refreshToken;
    c.accessExpiresAt = Date.now() + ((t.expires_in ?? 3e3) - 60) * 1e3;
    const disk = loadCreds();
    saveCreds({ ...disk ?? c, refreshToken: c.refreshToken, accessToken: c.accessToken, accessExpiresAt: c.accessExpiresAt });
    return c.accessToken;
  }
  async rpc(method, params, signal, notify = false) {
    const headers = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${await this.token()}`
    };
    if (this.sid) headers["mcp-session-id"] = this.sid;
    const body = { jsonrpc: "2.0", method, params };
    if (!notify) body.id = this.rpcId++;
    const res = await fetch(`${this.creds.baseUrl}/mcp`, { method: "POST", headers, body: JSON.stringify(body), signal });
    const sid = res.headers.get("mcp-session-id");
    if (sid) this.sid = sid;
    if (notify) return null;
    if (!res.ok) throw new Error(`MCP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const text = await res.text();
    const dataLine = text.startsWith("{") ? text : text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).pop() ?? "{}";
    const msg = JSON.parse(dataLine);
    if (msg.error) throw new Error(`MCP error: ${JSON.stringify(msg.error)}`);
    return msg.result;
  }
  async init(signal) {
    this.sid = void 0;
    await this.rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "qwen-bluechatbox", version: PLUGIN_VERSION } }, signal);
    await this.rpc("notifications/initialized", {}, signal, true);
  }
  async call(tool, args = {}, signal) {
    if (hooks.call) return hooks.call(this, tool, args, signal);
    return guardedCall(this, tool, args, signal);
  }
  /** The tool call as sent, without the encryption layer. */
  async callRaw(tool, args = {}, signal) {
    if (!this.sid) await this.init(signal);
    let r;
    try {
      r = await this.rpc("tools/call", { name: tool, arguments: args }, signal);
    } catch (e) {
      if (signal?.aborted) throw e;
      this.sid = void 0;
      await this.init(signal);
      r = await this.rpc("tools/call", { name: tool, arguments: args }, signal);
    }
    const t = r?.content?.find((c) => c.type === "text")?.text;
    if (r?.isError) throw new Error(`${tool}: ${t}`);
    if (r?.structuredContent !== void 0) return r.structuredContent;
    try {
      return JSON.parse(t);
    } catch {
      return t;
    }
  }
};

// src/setup.ts
var import_qrcode_terminal = __toESM(require_main(), 1);
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function connectAgent(o) {
  if (!o.confirm && !o.owner) {
    throw new Error("BlueChatBox isn't connected yet. Run: npx github:bluechatbox/qwen-bluechatbox");
  }
  const cr = await signup(o.name, void 0, o.owner || void 0);
  saveCreds(cr);
  clearRemovedAgent();
  const link = cr.claimUri ?? `https://bluechatbox.com/settings?claim=${cr.claimCode}`;
  if (o.owner) {
    o.say(`Approve "${cr.agentName}" from the notification in the BlueChatBox app (or the request at the top of Chats).`);
    o.say(`If nothing arrives within a minute, open this link (it works only for your account): ${link}`);
  } else {
    o.say(`Open this link on your phone or computer, sign in to BlueChatBox, and approve "${cr.agentName}":`);
    o.say(`  ${link}`);
    if (process.stdout.isTTY && o.confirm) import_qrcode_terminal.default.generate(link, { small: true }, (code) => o.say(code));
    o.say("Keep the link private: whoever claims it controls this agent.");
  }
  const bcb = new BcbClient(cr);
  let owner = null;
  const tries = Math.ceil((o.waitMinutes ?? 15) * 60 / 5);
  for (let i = 0; i < tries && !owner; i++) {
    try {
      const w = await bcb.call("whoami");
      if (w?.claimed && w?.owner?.user_id) owner = w.owner;
    } catch {
    }
    if (!owner) await sleep(5e3);
  }
  if (!owner) {
    clearCreds();
    throw new Error("Timed out waiting for approval in BlueChatBox. Run the setup again.");
  }
  if (o.confirm && !await o.confirm(owner.name)) {
    clearCreds();
    throw new Error("Not confirmed. The sign-in was deleted and this agent isn't connected.");
  }
  cr.ownerUserId = owner.user_id;
  cr.ownerName = owner.name;
  const dm = await bcb.call("open_owner_dm");
  cr.ownerChatId = dm?.chat_id ?? dm?.id ?? (typeof dm === "string" ? dm : void 0);
  if (!cr.ownerChatId) throw new Error("BlueChatBox didn't open the chat with your account.");
  cr.cursors = { [cr.ownerChatId]: 0 };
  cr.hello = greeting(dm, "while_running", "Hi! I'm your Qwen Code agent, now connected to BlueChatBox. I answer here while `qwen channel start bluechatbox` is running on your computer.");
  saveCreds(cr);
  return cr;
}

// src/cli.ts
var REPO = "https://github.com/bluechatbox/qwen-bluechatbox";
var AGAIN = "npx github:bluechatbox/qwen-bluechatbox";
function qwen(args, show = false) {
  const r = spawnSync("qwen", args, { encoding: "utf8", stdio: show ? "inherit" : ["ignore", "pipe", "pipe"], shell: process.platform === "win32" });
  return { ok: r.status === 0, out: `${r.stdout ?? ""}${r.stderr ?? ""}`, missing: r.error?.code === "ENOENT" };
}
function haveExtension() {
  const list = qwen(["extensions", "list"]);
  if (list.missing) {
    console.log(`Qwen Code isn't installed on this computer (there's no \`qwen\` command). Install it first, then run:
  ${AGAIN}`);
    return false;
  }
  if (/\bbluechatbox\b/i.test(list.out)) return true;
  console.log("Adding BlueChatBox to Qwen Code...");
  if (qwen(["extensions", "install", REPO], true).ok) return true;
  console.log(`
The extension wasn't installed. To try again, run:
  ${AGAIN}`);
  return false;
}
async function start(name, ask) {
  const running = /\brunning\b/i.test(qwen(["channel", "status"]).out.replace(/no channel service is running\.?/i, ""));
  if (running) {
    console.log(`
One step left: Qwen Code's channels are already running. Stop them where they run (Ctrl+C, or \`qwen channel stop\`) and run:
  qwen channel start
"${name}" then says hello in BlueChatBox.`);
    return false;
  }
  if (process.stdin.isTTY && process.stdout.isTTY && /^(y|yes|)$/i.test((await ask(`
Start it now? "${name}" answers while this window is open. [Y/n] `)).trim())) return true;
  console.log(`
One step left:
  qwen channel start bluechatbox
"${name}" then says hello in BlueChatBox, and answers while that runs.`);
  return false;
}
var settingsPath = () => path3.join(process.env.QWEN_HOME || path3.join(os2.homedir(), ".qwen"), "settings.json");
function addChannelSetting(cwd) {
  const p = settingsPath();
  let s = {};
  if (fs3.existsSync(p)) {
    try {
      s = JSON.parse(fs3.readFileSync(p, "utf8"));
    } catch {
      return `Couldn't read ${p} (it may contain comments). Add this under "channels" yourself:
  "bluechatbox": { "type": "bluechatbox", "cwd": ${JSON.stringify(cwd)} }`;
    }
  }
  s.channels ??= {};
  if (s.channels.bluechatbox) return `${p} already has a "bluechatbox" channel; left it as it is.`;
  s.channels.bluechatbox = { type: "bluechatbox", cwd };
  fs3.mkdirSync(path3.dirname(p), { recursive: true });
  fs3.writeFileSync(p, JSON.stringify(s, null, 2) + "\n");
  return `Added a "bluechatbox" channel to ${p}. Qwen Code works in ${cwd} for it; change "cwd" there to use another folder.`;
}
async function main() {
  const cmd = (process.argv[2] ?? "setup").toLowerCase();
  if (cmd === "setup" || cmd === "connect") {
    if (!haveExtension()) {
      process.exitCode = 1;
      return;
    }
    let existing = loadCreds();
    if (existing && await accountRemoved(existing)) {
      console.log(`"${existing.agentName}" was removed in BlueChatBox. Connecting a new agent.`);
      forgetAgent(existing);
      existing = null;
    }
    if (existing?.ownerChatId && !existing.hello) {
      console.log(`Already connected as "${existing.agentName}" (owner ${existing.ownerName ?? existing.ownerUserId}). To connect a new one, run first: ${AGAIN} disconnect`);
      console.log(addChannelSetting(process.cwd()));
      return;
    }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    let go = false;
    try {
      let cr = existing?.ownerChatId ? existing : null;
      if (!cr) {
        const name = (await rl.question("Name for your agent on BlueChatBox [Qwen Code]: ")).trim() || "Qwen Code";
        const owner = (await rl.question("Your BlueChatBox username or email (leave empty if you don't have an account yet): ")).trim();
        console.log("");
        cr = await connectAgent({
          name,
          owner: owner || void 0,
          say: (l) => console.log(l),
          confirm: async (who) => /^y(es)?$/i.test((await rl.question(`
Approved by ${who}. Is this you? [y/N] `)).trim())
        });
        console.log(`
Connected to ${cr.ownerName}.`);
      }
      console.log(addChannelSetting(process.cwd()));
      go = await start(cr.agentName, (q) => rl.question(q));
    } finally {
      rl.close();
    }
    if (go && !qwen(["channel", "start", "bluechatbox"], true).ok) process.exitCode = 1;
    return;
  }
  if (cmd === "status") {
    const cr = loadCreds();
    if (!cr?.ownerChatId) {
      const gone = removedAgent();
      console.log(`${gone ? `"${gone}" was removed in BlueChatBox. ` : ""}Not connected. Run: ${AGAIN}`);
      return;
    }
    console.log(`Connected as "${cr.agentName}", owner ${cr.ownerName ?? cr.ownerUserId}. State in ${stateDir()}.`);
    try {
      const w = await new BcbClient(cr).call("whoami");
      console.log(`BlueChatBox accepts the sign-in (${w?.name ?? cr.agentName}).`);
    } catch (e) {
      process.exitCode = 1;
      if (await confirmRemoved(cr, e)) {
        console.log(`This agent was removed in BlueChatBox. To connect again, run: ${AGAIN}`);
        return;
      }
      console.log(`BlueChatBox didn't accept the sign-in: ${String(e?.message ?? e).slice(0, 200)}`);
      if (refusedSignIn(e)) console.log("If you removed this agent in BlueChatBox, run: " + AGAIN + " disconnect, and then: " + AGAIN);
    }
    return;
  }
  if (cmd === "disconnect") {
    const cr = loadCreds();
    if (!cr) {
      console.log("Not connected.");
      return;
    }
    clearCreds();
    console.log(`Forgot "${cr.agentName}" on this computer. To delete the agent itself, use Settings \u2192 AI Agents in BlueChatBox.`);
    return;
  }
  if (cmd === "accept-off") {
    acceptOffLocally();
    console.log("Done. If BlueChatBox shows encryption as off for this agent, the plugin sends unencrypted again from its next check.");
    return;
  }
  console.log(`Usage: ${AGAIN} [setup | status | disconnect | accept-off]`);
  process.exitCode = 2;
}
main().catch((e) => {
  console.error(String(e?.message ?? e));
  process.exit(1);
});
