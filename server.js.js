// Pulsador musical: servidor sin dependencias. Las salas viven en memoria.
const http = require('http');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
// Biblioteca QR incluida: QRCode for JavaScript, (c) 2009 Kazuhiko Arase, licencia MIT; empaquetada en qrcode-terminal (Apache 2.0)
const modulosQR = {
  './QR8bitByte': function (module, exports, require) {
var QRMode = require('./QRMode');

function QR8bitByte(data) {
	this.mode = QRMode.MODE_8BIT_BYTE;
	this.data = data;
}

QR8bitByte.prototype = {

	getLength : function() {
		return this.data.length;
	},
	
	write : function(buffer) {
		for (var i = 0; i < this.data.length; i++) {
			// not JIS ...
			buffer.put(this.data.charCodeAt(i), 8);
		}
	}
};

module.exports = QR8bitByte;

  },
  './QRBitBuffer': function (module, exports, require) {
function QRBitBuffer() {
	this.buffer = [];
	this.length = 0;
}

QRBitBuffer.prototype = {

	get : function(index) {
		var bufIndex = Math.floor(index / 8);
		return ( (this.buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
	},
	
	put : function(num, length) {
		for (var i = 0; i < length; i++) {
			this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
		}
	},
	
	getLengthInBits : function() {
		return this.length;
	},
	
	putBit : function(bit) {
	
		var bufIndex = Math.floor(this.length / 8);
		if (this.buffer.length <= bufIndex) {
			this.buffer.push(0);
		}
	
		if (bit) {
			this.buffer[bufIndex] |= (0x80 >>> (this.length % 8) );
		}
	
		this.length++;
	}
};

module.exports = QRBitBuffer;

  },
  './QRErrorCorrectLevel': function (module, exports, require) {
module.exports = {
	L : 1,
	M : 0,
	Q : 3,
	H : 2
};


  },
  './QRMaskPattern': function (module, exports, require) {
module.exports = {
	PATTERN000 : 0,
	PATTERN001 : 1,
	PATTERN010 : 2,
	PATTERN011 : 3,
	PATTERN100 : 4,
	PATTERN101 : 5,
	PATTERN110 : 6,
	PATTERN111 : 7
};

  },
  './QRMath': function (module, exports, require) {
var QRMath = {

	glog : function(n) {
	
		if (n < 1) {
			throw new Error("glog(" + n + ")");
		}
		
		return QRMath.LOG_TABLE[n];
	},
	
	gexp : function(n) {
	
		while (n < 0) {
			n += 255;
		}
	
		while (n >= 256) {
			n -= 255;
		}
	
		return QRMath.EXP_TABLE[n];
	},
	
	EXP_TABLE : new Array(256),
	
	LOG_TABLE : new Array(256)

};
	
for (var i = 0; i < 8; i++) {
	QRMath.EXP_TABLE[i] = 1 << i;
}
for (var i = 8; i < 256; i++) {
	QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4]
		^ QRMath.EXP_TABLE[i - 5]
		^ QRMath.EXP_TABLE[i - 6]
		^ QRMath.EXP_TABLE[i - 8];
}
for (var i = 0; i < 255; i++) {
	QRMath.LOG_TABLE[QRMath.EXP_TABLE[i] ] = i;
}

module.exports = QRMath;

  },
  './QRMode': function (module, exports, require) {
module.exports = {
    MODE_NUMBER :       1 << 0,
    MODE_ALPHA_NUM :    1 << 1,
    MODE_8BIT_BYTE :    1 << 2,
    MODE_KANJI :        1 << 3
};

  },
  './QRPolynomial': function (module, exports, require) {
var QRMath = require('./QRMath');

function QRPolynomial(num, shift) {
	if (num.length === undefined) {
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

	get : function(index) {
		return this.num[index];
	},
	
	getLength : function() {
		return this.num.length;
	},
	
	multiply : function(e) {
	
		var num = new Array(this.getLength() + e.getLength() - 1);
	
		for (var i = 0; i < this.getLength(); i++) {
			for (var j = 0; j < e.getLength(); j++) {
				num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i) ) + QRMath.glog(e.get(j) ) );
			}
		}
	
		return new QRPolynomial(num, 0);
	},
	
	mod : function(e) {
	
		if (this.getLength() - e.getLength() < 0) {
			return this;
		}
	
		var ratio = QRMath.glog(this.get(0) ) - QRMath.glog(e.get(0) );
	
		var num = new Array(this.getLength() );
		
		for (var i = 0; i < this.getLength(); i++) {
			num[i] = this.get(i);
		}
		
		for (var x = 0; x < e.getLength(); x++) {
			num[x] ^= QRMath.gexp(QRMath.glog(e.get(x) ) + ratio);
		}
	
		// recursive call
		return new QRPolynomial(num, 0).mod(e);
	}
};

module.exports = QRPolynomial;

  },
  './QRRSBlock': function (module, exports, require) {
var QRErrorCorrectLevel = require('./QRErrorCorrectLevel');

function QRRSBlock(totalCount, dataCount) {
	this.totalCount = totalCount;
	this.dataCount  = dataCount;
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
	
	if (rsBlock === undefined) {
		throw new Error("bad rs block @ typeNumber:" + typeNumber + "/errorCorrectLevel:" + errorCorrectLevel);
	}

	var length = rsBlock.length / 3;
	
	var list = [];
	
	for (var i = 0; i < length; i++) {

		var count = rsBlock[i * 3 + 0];
		var totalCount = rsBlock[i * 3 + 1];
		var dataCount  = rsBlock[i * 3 + 2];

		for (var j = 0; j < count; j++) {
			list.push(new QRRSBlock(totalCount, dataCount) );	
		}
	}
	
	return list;
};

QRRSBlock.getRsBlockTable = function(typeNumber, errorCorrectLevel) {

	switch(errorCorrectLevel) {
	case QRErrorCorrectLevel.L :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
	case QRErrorCorrectLevel.M :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
	case QRErrorCorrectLevel.Q :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
	case QRErrorCorrectLevel.H :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
	default :
		return undefined;
	}
};

module.exports = QRRSBlock;

  },
  './QRUtil': function (module, exports, require) {
var QRMode = require('./QRMode');
var QRPolynomial = require('./QRPolynomial');
var QRMath = require('./QRMath');
var QRMaskPattern = require('./QRMaskPattern');

var QRUtil = {

    PATTERN_POSITION_TABLE : [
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

    G15 : (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0),
    G18 : (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0),
    G15_MASK : (1 << 14) | (1 << 12) | (1 << 10)    | (1 << 4) | (1 << 1),

    getBCHTypeInfo : function(data) {
        var d = data << 10;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) >= 0) {
            d ^= (QRUtil.G15 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) ) );    
        }
        return ( (data << 10) | d) ^ QRUtil.G15_MASK;
    },

    getBCHTypeNumber : function(data) {
        var d = data << 12;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) >= 0) {
            d ^= (QRUtil.G18 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) ) );    
        }
        return (data << 12) | d;
    },

    getBCHDigit : function(data) {

        var digit = 0;

        while (data !== 0) {
            digit++;
            data >>>= 1;
        }

        return digit;
    },

    getPatternPosition : function(typeNumber) {
        return QRUtil.PATTERN_POSITION_TABLE[typeNumber - 1];
    },

    getMask : function(maskPattern, i, j) {
        
        switch (maskPattern) {
            
        case QRMaskPattern.PATTERN000 : return (i + j) % 2 === 0;
        case QRMaskPattern.PATTERN001 : return i % 2 === 0;
        case QRMaskPattern.PATTERN010 : return j % 3 === 0;
        case QRMaskPattern.PATTERN011 : return (i + j) % 3 === 0;
        case QRMaskPattern.PATTERN100 : return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 === 0;
        case QRMaskPattern.PATTERN101 : return (i * j) % 2 + (i * j) % 3 === 0;
        case QRMaskPattern.PATTERN110 : return ( (i * j) % 2 + (i * j) % 3) % 2 === 0;
        case QRMaskPattern.PATTERN111 : return ( (i * j) % 3 + (i + j) % 2) % 2 === 0;

        default :
            throw new Error("bad maskPattern:" + maskPattern);
        }
    },

    getErrorCorrectPolynomial : function(errorCorrectLength) {

        var a = new QRPolynomial([1], 0);

        for (var i = 0; i < errorCorrectLength; i++) {
            a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0) );
        }

        return a;
    },

    getLengthInBits : function(mode, type) {

        if (1 <= type && type < 10) {

            // 1 - 9

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 10;
            case QRMode.MODE_ALPHA_NUM  : return 9;
            case QRMode.MODE_8BIT_BYTE  : return 8;
            case QRMode.MODE_KANJI      : return 8;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 27) {

            // 10 - 26

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 12;
            case QRMode.MODE_ALPHA_NUM  : return 11;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 10;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 41) {

            // 27 - 40

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 14;
            case QRMode.MODE_ALPHA_NUM  : return 13;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 12;
            default :
                throw new Error("mode:" + mode);
            }

        } else {
            throw new Error("type:" + type);
        }
    },

    getLostPoint : function(qrCode) {
        
        var moduleCount = qrCode.getModuleCount();
        var lostPoint = 0;
        var row = 0; 
        var col = 0;

        
        // LEVEL1
        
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

                        if (dark === qrCode.isDark(row + r, col + c) ) {
                            sameCount++;
                        }
                    }
                }

                if (sameCount > 5) {
                    lostPoint += (3 + sameCount - 5);
                }
            }
        }

        // LEVEL2

        for (row = 0; row < moduleCount - 1; row++) {
            for (col = 0; col < moduleCount - 1; col++) {
                var count = 0;
                if (qrCode.isDark(row,     col    ) ) count++;
                if (qrCode.isDark(row + 1, col    ) ) count++;
                if (qrCode.isDark(row,     col + 1) ) count++;
                if (qrCode.isDark(row + 1, col + 1) ) count++;
                if (count === 0 || count === 4) {
                    lostPoint += 3;
                }
            }
        }

        // LEVEL3

        for (row = 0; row < moduleCount; row++) {
            for (col = 0; col < moduleCount - 6; col++) {
                if (qrCode.isDark(row, col) && 
                        !qrCode.isDark(row, col + 1) && 
                         qrCode.isDark(row, col + 2) && 
                         qrCode.isDark(row, col + 3) && 
                         qrCode.isDark(row, col + 4) && 
                        !qrCode.isDark(row, col + 5) && 
                         qrCode.isDark(row, col + 6) ) {
                    lostPoint += 40;
                }
            }
        }

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount - 6; row++) {
                if (qrCode.isDark(row, col) &&
                        !qrCode.isDark(row + 1, col) &&
                         qrCode.isDark(row + 2, col) &&
                         qrCode.isDark(row + 3, col) &&
                         qrCode.isDark(row + 4, col) &&
                        !qrCode.isDark(row + 5, col) &&
                         qrCode.isDark(row + 6, col) ) {
                    lostPoint += 40;
                }
            }
        }

        // LEVEL4
        
        var darkCount = 0;

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount; row++) {
                if (qrCode.isDark(row, col) ) {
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

  },
  './index': function (module, exports, require) {
//---------------------------------------------------------------------
// QRCode for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//   http://www.opensource.org/licenses/mit-license.php
//
// The word "QR Code" is registered trademark of 
// DENSO WAVE INCORPORATED
//   http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------
// Modified to work in node for this project (and some refactoring)
//---------------------------------------------------------------------

var QR8bitByte = require('./QR8bitByte');
var QRUtil = require('./QRUtil');
var QRPolynomial = require('./QRPolynomial');
var QRRSBlock = require('./QRRSBlock');
var QRBitBuffer = require('./QRBitBuffer');

function QRCode(typeNumber, errorCorrectLevel) {
	this.typeNumber = typeNumber;
	this.errorCorrectLevel = errorCorrectLevel;
	this.modules = null;
	this.moduleCount = 0;
	this.dataCache = null;
	this.dataList = [];
}

QRCode.prototype = {
	
	addData : function(data) {
		var newData = new QR8bitByte(data);
		this.dataList.push(newData);
		this.dataCache = null;
	},
	
	isDark : function(row, col) {
		if (row < 0 || this.moduleCount <= row || col < 0 || this.moduleCount <= col) {
			throw new Error(row + "," + col);
		}
		return this.modules[row][col];
	},

	getModuleCount : function() {
		return this.moduleCount;
	},
	
	make : function() {
		// Calculate automatically typeNumber if provided is < 1
		if (this.typeNumber < 1 ){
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
					buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
					data.write(buffer);
				}
				if (buffer.getLengthInBits() <= totalDataCount * 8)
					break;
			}
			this.typeNumber = typeNumber;
		}
		this.makeImpl(false, this.getBestMaskPattern() );
	},
	
	makeImpl : function(test, maskPattern) {
		
		this.moduleCount = this.typeNumber * 4 + 17;
		this.modules = new Array(this.moduleCount);
		
		for (var row = 0; row < this.moduleCount; row++) {
			
			this.modules[row] = new Array(this.moduleCount);
			
			for (var col = 0; col < this.moduleCount; col++) {
				this.modules[row][col] = null;//(col + row) % 3;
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

	setupPositionProbePattern : function(row, col)  {
		
		for (var r = -1; r <= 7; r++) {
			
			if (row + r <= -1 || this.moduleCount <= row + r) continue;
			
			for (var c = -1; c <= 7; c++) {
				
				if (col + c <= -1 || this.moduleCount <= col + c) continue;
				
				if ( (0 <= r && r <= 6 && (c === 0 || c === 6) ) || 
                     (0 <= c && c <= 6 && (r === 0 || r === 6) ) || 
                     (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
					this.modules[row + r][col + c] = true;
				} else {
					this.modules[row + r][col + c] = false;
				}
			}		
		}		
	},
	
	getBestMaskPattern : function() {
	
		var minLostPoint = 0;
		var pattern = 0;
	
		for (var i = 0; i < 8; i++) {
			
			this.makeImpl(true, i);
	
			var lostPoint = QRUtil.getLostPoint(this);
	
			if (i === 0 || minLostPoint >  lostPoint) {
				minLostPoint = lostPoint;
				pattern = i;
			}
		}
	
		return pattern;
	},
	
	createMovieClip : function(target_mc, instance_name, depth) {
	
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

	setupTimingPattern : function() {
		
		for (var r = 8; r < this.moduleCount - 8; r++) {
			if (this.modules[r][6] !== null) {
				continue;
			}
			this.modules[r][6] = (r % 2 === 0);
		}
	
		for (var c = 8; c < this.moduleCount - 8; c++) {
			if (this.modules[6][c] !== null) {
				continue;
			}
			this.modules[6][c] = (c % 2 === 0);
		}
	},
	
	setupPositionAdjustPattern : function() {
	
		var pos = QRUtil.getPatternPosition(this.typeNumber);
		
		for (var i = 0; i < pos.length; i++) {
		
			for (var j = 0; j < pos.length; j++) {
			
				var row = pos[i];
				var col = pos[j];
				
				if (this.modules[row][col] !== null) {
					continue;
				}
				
				for (var r = -2; r <= 2; r++) {
				
					for (var c = -2; c <= 2; c++) {
					
						if (Math.abs(r) === 2 || 
                            Math.abs(c) === 2 ||
                            (r === 0 && c === 0) ) {
							this.modules[row + r][col + c] = true;
						} else {
							this.modules[row + r][col + c] = false;
						}
					}
				}
			}
		}
	},
	
	setupTypeNumber : function(test) {
	
		var bits = QRUtil.getBCHTypeNumber(this.typeNumber);
        var mod;
	
		for (var i = 0; i < 18; i++) {
			mod = (!test && ( (bits >> i) & 1) === 1);
			this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = mod;
		}
	
		for (var x = 0; x < 18; x++) {
			mod = (!test && ( (bits >> x) & 1) === 1);
			this.modules[x % 3 + this.moduleCount - 8 - 3][Math.floor(x / 3)] = mod;
		}
	},
	
	setupTypeInfo : function(test, maskPattern) {
	
		var data = (this.errorCorrectLevel << 3) | maskPattern;
		var bits = QRUtil.getBCHTypeInfo(data);
        var mod;
	
		// vertical		
		for (var v = 0; v < 15; v++) {
	
			mod = (!test && ( (bits >> v) & 1) === 1);
	
			if (v < 6) {
				this.modules[v][8] = mod;
			} else if (v < 8) {
				this.modules[v + 1][8] = mod;
			} else {
				this.modules[this.moduleCount - 15 + v][8] = mod;
			}
		}
	
		// horizontal
		for (var h = 0; h < 15; h++) {
	
			mod = (!test && ( (bits >> h) & 1) === 1);
			
			if (h < 8) {
				this.modules[8][this.moduleCount - h - 1] = mod;
			} else if (h < 9) {
				this.modules[8][15 - h - 1 + 1] = mod;
			} else {
				this.modules[8][15 - h - 1] = mod;
			}
		}
	
		// fixed module
		this.modules[this.moduleCount - 8][8] = (!test);
	
	},
	
	mapData : function(data, maskPattern) {
		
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
							dark = ( ( (data[byteIndex] >>> bitIndex) & 1) === 1);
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

QRCode.PAD0 = 0xEC;
QRCode.PAD1 = 0x11;

QRCode.createData = function(typeNumber, errorCorrectLevel, dataList) {
	
	var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectLevel);
	
	var buffer = new QRBitBuffer();
	
	for (var i = 0; i < dataList.length; i++) {
		var data = dataList[i];
		buffer.put(data.mode, 4);
		buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
		data.write(buffer);
	}

	// calc num max data.
	var totalDataCount = 0;
	for (var x = 0; x < rsBlocks.length; x++) {
		totalDataCount += rsBlocks[x].dataCount;
	}

	if (buffer.getLengthInBits() > totalDataCount * 8) {
		throw new Error("code length overflow. (" + 
            buffer.getLengthInBits() + 
            ">" +  
            totalDataCount * 8 + 
            ")");
	}

	// end code
	if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
		buffer.put(0, 4);
	}

	// padding
	while (buffer.getLengthInBits() % 8 !== 0) {
		buffer.putBit(false);
	}

	// padding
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
			dcdata[r][i] = 0xff & buffer.buffer[i + offset];
		}
		offset += dcCount;
		
		var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
		var rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);

		var modPoly = rawPoly.mod(rsPoly);
		ecdata[r] = new Array(rsPoly.getLength() - 1);
		for (var x = 0; x < ecdata[r].length; x++) {
            var modIndex = x + modPoly.getLength() - ecdata[r].length;
			ecdata[r][x] = (modIndex >= 0)? modPoly.get(modIndex) : 0;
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

  },
};
const cacheQR = {};
function pedirQR(n) {
  n = n.replace(/\.js$/, '');
  if (!cacheQR[n]) { const m = cacheQR[n] = { exports: {} }; modulosQR[n](m, m.exports, pedirQR); }
  return cacheQR[n].exports;
}
const QRCode = pedirQR('./index');
const nivelQR = pedirQR('./QRErrorCorrectLevel');

const PUERTO = process.env.PORT || 3000;
const PUBLICO = {
  'index.html': "<!DOCTYPE html>\n<html lang=\"es-AR\">\n<head>\n<meta charset=\"utf-8\">\n<title>Pulsador musical</title>\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\">\n<meta name=\"theme-color\" content=\"#ffc928\">\n<link rel=\"manifest\" href=\"/app.webmanifest\"><link rel=\"icon\" href=\"/icono.svg\">\n<link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Rubik:wght@500;700;900&display=swap\">\n<style>\n:root{--sol:#ffc928;--tinta:#1b1512;--papel:#fffaf0;--rojo:#e5322d;color-scheme:light}\n*{box-sizing:border-box;min-width:0}\nhtml,body{height:100%}\nbody{margin:0;background:var(--sol);color:var(--tinta);font:500 17px/1.45 Rubik,system-ui,sans-serif;overflow-x:clip}\n#app{min-height:100%;max-width:1040px;margin:auto;padding:max(18px,env(safe-area-inset-top)) 18px max(24px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:18px}\nh1,h2,p{margin:0}h1{font-weight:900;font-size:clamp(38px,11vw,64px);line-height:.98;letter-spacing:-.02em}h2{font-weight:900;font-size:22px;line-height:1.15}\nbutton,input{font:inherit;color:inherit}\nbutton{min-height:48px;border:0;border-radius:14px;padding:10px 18px;font-weight:700;background:var(--papel);cursor:pointer;touch-action:manipulation}\nbutton.fuerte{background:var(--tinta);color:#fff}button.si{background:#0f7a43;color:#fff}button.no{background:#c4231f;color:#fff}\nbutton.leve{background:none;text-decoration:underline;text-underline-offset:4px}\nbutton:disabled{opacity:.45;cursor:default}\n:focus-visible{outline:4px solid #1769d2;outline-offset:2px}\ninput[type=text],input[type=search]{width:100%;min-height:52px;border:3px solid var(--tinta);border-radius:14px;padding:8px 14px;background:#fff}\nform{display:grid;gap:12px}label{font-weight:700;display:grid;gap:6px}\n.fila{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.crece{flex:1}\n.panel{background:var(--papel);border-radius:20px;padding:18px;display:grid;gap:14px;align-content:start}\n.chico{font-size:15px}\n.codigo{font-weight:900;font-size:clamp(52px,16vw,88px);line-height:1;letter-spacing:.06em}\n.dos{display:grid;gap:18px;grid-template-columns:minmax(0,1fr)}\n@media(min-width:760px){.dos{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}}\n.lista{list-style:none;margin:0;padding:0;display:grid;gap:8px}\n.lista li{display:flex;align-items:center;gap:10px}\n.lista img{width:44px;height:44px;border-radius:6px;flex:none}\n.lista .t{flex:1;line-height:1.25;overflow-wrap:anywhere}\n.lista button{min-height:44px;padding:6px 14px;background:#f1e4c6}\n.punto{width:18px;height:18px;border-radius:50%;flex:none}\n.off{opacity:.5}\n.num{font-weight:900;font-size:24px;font-variant-numeric:tabular-nums}\n.disco{width:min(62vw,300px);aspect-ratio:1;border-radius:50%;margin:auto;position:relative;background:radial-gradient(circle,var(--sol) 0 4%,var(--rojo) 4.5% 17%,#8f1815 17.5% 18.5%,#1b1512 19%,#2d2521 30%,#1b1512 31%,#2d2521 45%,#1b1512 46%,#2d2521 60%,#1b1512 61%)}\n.disco::after{content:\"\";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 20deg,#fff0 0 8%,#ffffff3d 13%,#fff0 18% 58%,#ffffff2b 63%,#fff0 68%)}\n.gira{animation:g 3s linear infinite}@keyframes g{to{transform:rotate(1turn)}}\n.tapa{width:min(62vw,300px);aspect-ratio:1;border-radius:16px;margin:auto;display:block}\n.centro{text-align:center}\n.turno{color:#fff;border-radius:20px;padding:18px;text-align:center}\n.turno b{display:block;font-weight:900;font-size:clamp(36px,10vw,60px);line-height:1.05;overflow-wrap:anywhere}\n.barra{height:10px;border-radius:5px;background:#0003;overflow:hidden;margin-top:12px}.barra i{display:block;height:100%;background:#fff}\n.boton{border:0;padding:0;background:none;width:min(78vw,46vh,420px);aspect-ratio:1;border-radius:50%;position:relative;margin:auto;-webkit-user-select:none;user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent}\n.boton i{position:absolute;inset:14% 0 0;border-radius:50%;background:#1b1512}\n.boton b{position:absolute;inset:0 7% 14%;border-radius:50%;display:grid;place-items:center;font-weight:900;font-size:clamp(26px,8vw,42px);color:var(--c);background:radial-gradient(circle at 38% 26%,#fff 0 30%,#ffeeb8);box-shadow:0 26px 0 #c9b98d;transition:transform .05s,box-shadow .05s}\n.boton:active b,.boton.hundido b{transform:translateY(20px);box-shadow:0 6px 0 #c9b98d}\n.escribe{display:grid;gap:10px;text-align:left}.escribe input{color:var(--tinta)}.escribe .sug{display:flex;flex-wrap:wrap;gap:8px;max-height:206px;overflow-y:auto}.escribe .sug:empty{display:none}.opciones .escribe .sug button{min-height:44px;padding:8px 14px;background:var(--papel);color:var(--tinta);text-align:left}\n.boton.ver b{font-size:clamp(22px,6.5vw,34px);line-height:1.1;text-align:center;padding:0 12%}\n.boton:disabled{opacity:1}.boton:disabled b{background:#0003;color:#fff;box-shadow:none;transform:translateY(20px)}\nbody.jug{background:var(--c);color:#fff}\nbody.jug #app{max-width:560px}\n.jug .cab{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-weight:900;font-size:24px}\n.jug .estado{min-height:3.2em;text-align:center;font-weight:900;font-size:clamp(24px,7vw,34px);line-height:1.12;overflow-wrap:anywhere}\n.jug .panel{color:var(--tinta)}\n#aviso{position:fixed;left:16px;right:16px;bottom:max(16px,env(safe-area-inset-bottom));margin:auto;max-width:480px;background:var(--tinta);color:#fff;border-radius:14px;padding:14px 18px;font-weight:700;z-index:9}\n.elegir{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.elegir button{color:#fff;background:var(--e);min-height:56px}.elegir button[aria-pressed=true]{outline:4px solid var(--tinta);outline-offset:2px}\n.modo{gap:8px}.modo button{background:#f1e4c6;flex:1 1 auto;padding:10px 12px}.modo button[aria-pressed=true]{background:var(--tinta);color:#fff}\n.opciones{display:grid;gap:10px}.opciones button{min-height:60px;line-height:1.2;overflow-wrap:anywhere}.opciones button:not(.si,.no,.fuerte){color:var(--tinta)}.opciones button.op{min-height:66px;text-align:left}.opciones span{font-weight:500;font-size:15px}\n.valores input{width:68px;min-height:44px;border:3px solid var(--tinta);border-radius:12px;background:#fff;text-align:center;font-weight:900;font-size:20px;padding:4px;-moz-appearance:textfield;appearance:textfield}.valores input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}\n.tabla li{align-items:flex-start;padding:10px 0;border-top:2px solid #f1e4c6}.tabla li:first-child{border-top:0}.tabla .pos{font-weight:900;font-size:22px;width:1.9em;flex:none}.tabla p{font-size:16px;line-height:1.35}.tabla .mio{background:#ffe9a6;margin:0 -10px;padding:10px;border-radius:12px;border-top:0}\n#jC{min-height:0;text-align:center}#jC button{color:var(--tinta)}#jC button[aria-pressed=true]{background:var(--sol)}.marca{display:inline-block;background:var(--sol);color:var(--tinta);border-radius:8px;padding:0 7px;font-weight:700;font-size:14px;margin-left:6px}\n.con-charla #app{padding-bottom:88px}\n#abrirCharla{position:fixed;right:16px;bottom:max(16px,env(safe-area-inset-bottom));background:var(--tinta);color:#fff;z-index:5;box-shadow:0 0 0 3px #fff}\n#globos{position:fixed;bottom:calc(76px + env(safe-area-inset-bottom,0px));left:16px;right:16px;max-width:520px;margin:auto;display:grid;gap:8px;justify-items:start;pointer-events:none;z-index:7}\n.globo{background:#fff;color:var(--tinta);border-radius:16px 16px 16px 4px;padding:8px 14px;border:3px solid var(--e);max-width:100%;overflow-wrap:anywhere;line-height:1.25}\n#charla{position:fixed;inset:auto 0 0;margin:auto;max-width:560px;max-height:82%;background:var(--papel);color:var(--tinta);border-radius:20px 20px 0 0;padding:16px 16px max(16px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px;z-index:8;box-shadow:0 0 0 100vmax #0006}\n#mensajes{overflow-y:auto;display:grid;gap:8px;align-content:start;min-height:90px;flex:1 1 auto}#mensajes p{overflow-wrap:anywhere;line-height:1.3}#mensajes b{color:var(--e)}\n#rapidas{display:flex;gap:8px;overflow-x:auto;flex:none;padding-bottom:4px}#rapidas button{flex:none;background:#f1e4c6;padding:8px 14px}\n#charla form{display:flex;gap:8px;flex:none}#charla form button{flex:none}\n[hidden]{display:none!important}\n@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}\n</style>\n</head>\n<body>\n<main id=\"app\"></main>\n<button id=\"abrirCharla\" hidden></button>\n<div id=\"globos\" aria-live=\"polite\"></div>\n<section id=\"charla\" role=\"dialog\" aria-label=\"Charla\" hidden>\n  <div class=\"fila\"><h2 class=\"crece\">Charla</h2><button class=\"leve\" id=\"cerrarCharla\">Cerrar</button></div>\n  <div id=\"mensajes\"></div><div id=\"rapidas\"></div>\n  <label class=\"fila\" id=\"lEquipo\"><input type=\"checkbox\" id=\"soloEquipo\" style=\"width:24px;height:24px\"><span>Solo para mi equipo</span></label>\n  <form id=\"fCharla\"><input type=\"text\" id=\"tCharla\" maxlength=\"120\" autocomplete=\"off\" aria-label=\"Tu mensaje\" placeholder=\"Escribí algo\"><button class=\"fuerte\">Enviar</button></form>\n</section>\n<div id=\"aviso\" role=\"status\" hidden></div>\n<audio id=\"audio\" preload=\"auto\"></audio>\n<script>\n'use strict';\nconst $ = s => document.querySelector(s), app = $('#app'), audio = $('#audio');\nconst esc = v => String(v ?? '').replace(/[&<>\"']/g, c => `&#${c.charCodeAt(0)};`);\nconst guardar = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };\nconst cargar = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };\nlet yo = null;        // {rol, sala, token}\nlet est = null;       // último estado del servidor\nlet fuente = null, desfase = 0, mejorRtt = Infinity, relojAviso, bloqueoPantalla;\nconst VERSION = '__VERSION__';\n// Si el servidor se actualizó, esta página quedó vieja: se recarga una vez\nfunction revisarVersion(v) {\n  if (!v || v === VERSION) return;\n  try { if (sessionStorage.getItem('recarga') === v) return; sessionStorage.setItem('recarga', v); } catch { return; }\n  location.reload();\n}\nconst locales = new Map();   // mp3 propios: solo en este dispositivo\nlet origen = location.origin, resultados = [], espiar = false, faseVista = '', pulsado = 0, cargando = false;\n\nfunction aviso(t) { const a = $('#aviso'); a.textContent = t; a.hidden = false; clearTimeout(relojAviso); relojAviso = setTimeout(() => a.hidden = true, 3500); }\nasync function pedir(ruta, datos) {\n  let r;\n  try { r = await fetch(ruta, datos ? { method: 'POST', body: JSON.stringify(datos) } : undefined); }\n  catch { throw new Error('Sin conexión. Fijate la señal y probá de nuevo.'); }\n  const j = await r.json().catch(() => ({}));\n  if (!r.ok) throw Object.assign(new Error(j.error || 'Algo falló.'), { codigo: r.status });\n  return j;\n}\nconst mandar = (accion, mas = {}) => pedir('/api/anfitrion', { sala: yo.sala, clave: yo.token, accion, ...mas }).then(() => true, e => { aviso(e.message); return false; });\n\n// Hora del servidor: se queda con la medición de menor demora\nasync function sincronizar() {\n  const a = performance.now(), w = Date.now();\n  try {\n    const { t, version } = await pedir('/api/hora'); revisarVersion(version); const rtt = performance.now() - a;\n    if (rtt <= mejorRtt) { mejorRtt = rtt; desfase = t - (w + rtt / 2); } else mejorRtt *= 1.05;\n  } catch {}\n}\nconst ahora = () => Date.now() + desfase;\n\nfunction conectar() {\n  fuente?.close();\n  fuente = new EventSource(`/api/eventos?sala=${yo.sala}&token=${yo.token}`);\n  fuente.onmessage = e => { est = JSON.parse(e.data); pintar(); };\n  fuente.addEventListener('charla', e => { mensajes = JSON.parse(e.data); pintarCharla(); });\n  fuente.addEventListener('mensaje', e => llegoMensaje(JSON.parse(e.data)));\n  fuente.addEventListener('afuera', () => salir('Te sacaron de la sala.'));\n  fuente.onerror = async () => {\n    if (fuente.readyState !== 2) return;\n    // Cerrada del todo: la sala ya no existe o el servidor se reinició\n    const quien = yo;\n    try { if (quien.rol === 'jugador') await pedir('/api/entrar', { sala: quien.sala, token: quien.token }); else await pedir('/api/anfitrion', { sala: quien.sala, clave: quien.token, accion: 'opciones' }); }\n    catch (e) { if (e.codigo && e.codigo < 500) return salir('La sala se cerró.'); }\n    setTimeout(() => yo === quien && conectar(), 1500);\n  };\n}\nasync function pantallaPrendida() { try { bloqueoPantalla = await navigator.wakeLock?.request('screen'); } catch {} }\ndocument.addEventListener('visibilitychange', () => { if (!document.hidden && yo) { mejorRtt = Infinity; sincronizar(); conectar(); pantallaPrendida(); } });\nsetInterval(() => { if (yo && !document.hidden) sincronizar(); }, 20000);\n\nfunction arrancar(quien) {\n  yo = quien; guardar('pulsador', yo); est = null; faseVista = '';\n  if (yo.rol === 'jugador') history.replaceState(null, '', '#' + yo.sala);\n  conectar(); pantallaPrendida();\n  (async () => { for (let i = 0; i < 6; i++) await sincronizar(); })();\n}\nfunction salir(msj) {\n  fuente?.close(); audio.pause(); audio.muted = false; clearTimeout(relojTodos); toqueVisto = 0; sonidoAvisado = null; sinPermiso = false; yo = est = null; guardar('pulsador', null); locales.clear();\n  mensajes = []; sinLeer = 0; $('#charla').hidden = $('#abrirCharla').hidden = true; $('#globos').innerHTML = '';\n  document.body.className = ''; inicio(); if (msj) aviso(msj);\n}\n\n/* ---------- Charla ---------- */\nconst RAPIDAS = ['¡Vamos!', '¡Esa la sabía!', '¡Qué temazo!', '¡Robo!', 'Puro chamuyo', 'Pecho frío', 'Dale que sale', 'Me tembló el dedo', 'Subí el volumen', 'Apagá eso', '¡Revancha!'];\nlet mensajes = [], sinLeer = 0;\nconst yoSoy = () => est?.jugadores.find(j => j.id === est.yo);\nfunction pintarCharla() {\n  const hay = !!(yo && est?.extras.charla), abierta = !$('#charla').hidden;\n  if (!hay) $('#charla').hidden = true;\n  $('#abrirCharla').hidden = !hay || abierta; $('#abrirCharla').textContent = sinLeer ? `Charla (${sinLeer})` : 'Charla';\n  document.body.classList.toggle('con-charla', hay);\n  if (!hay || !abierta) return;\n  $('#lEquipo').hidden = !yoSoy()?.equipo;\n  const c = $('#mensajes'), abajo = c.scrollHeight - c.scrollTop - c.clientHeight < 60;\n  c.innerHTML = mensajes.map(m => `<p style=\"--e:${esc(m.color)}\"><b>${esc(m.nombre)}</b>${m.equipo ? ' <span class=\"chico\">(equipo)</span>' : ''}: ${esc(m.texto)}</p>`).join('') || '<p>Todavía nadie dijo nada. Arrancá vos.</p>';\n  if (abajo) c.scrollTop = c.scrollHeight;\n}\nfunction llegoMensaje(m) {\n  if (mensajes.some(x => x.id === m.id)) return;\n  mensajes.push(m); if (mensajes.length > 60) mensajes.shift();\n  if ($('#charla').hidden) {\n    if (m.de !== est?.yo || !m.de) sinLeer++;\n    const g = document.createElement('div'); g.className = 'globo'; g.style.setProperty('--e', m.color);\n    const b = document.createElement('b'); b.textContent = m.nombre + (m.equipo ? ' (equipo)' : '') + ': '; g.append(b, m.texto);\n    $('#globos').append(g); while ($('#globos').children.length > 3) $('#globos').firstChild.remove();\n    setTimeout(() => g.remove(), 4000);\n  }\n  pintarCharla();\n}\nasync function decir(texto) {\n  try { await pedir('/api/mensaje', { sala: yo.sala, token: yoSoy() ? miToken() : yo.token, texto, equipo: !$('#lEquipo').hidden && $('#soloEquipo').checked }); return true; }\n  catch (e) { aviso(e.message); return false; }\n}\n$('#rapidas').innerHTML = RAPIDAS.map(t => `<button>${esc(t)}</button>`).join('');\n$('#rapidas').onclick = async e => { if (e.target.tagName === 'BUTTON' && await decir(e.target.textContent)) cerrarCharla(); };\n$('#fCharla').onsubmit = async e => { e.preventDefault(); const t = $('#tCharla'); if (t.value.trim() && await decir(t.value)) t.value = ''; };\nfunction cerrarCharla() { $('#charla').hidden = true; pintarCharla(); }\n$('#cerrarCharla').onclick = cerrarCharla;\n$('#abrirCharla').onclick = () => { $('#charla').hidden = false; sinLeer = 0; $('#globos').innerHTML = ''; pintarCharla(); $('#mensajes').scrollTop = 1e6; };\ndocument.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#charla').hidden) cerrarCharla(); });\n\n/* ---------- Efectos de sonido, en el dispositivo que pone la música ---------- */\nlet parlante = null, conSonidos = cargar('sonidos') !== false;\nfunction prenderEfectos() { try { parlante ||= new (window.AudioContext || window.webkitAudioContext)(); parlante.resume(); } catch {} }\nfunction efecto(notas, forma, dur, vol = .18) {\n  if (!parlante || !conSonidos) return;\n  notas.forEach((n, i) => {\n    const o = parlante.createOscillator(), g = parlante.createGain(), t = parlante.currentTime + i * dur;\n    o.type = forma; o.frequency.value = n; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur * 1.6);\n    o.connect(g).connect(parlante.destination); o.start(t); o.stop(t + dur * 1.7);\n  });\n}\nlet halladoAntes = null, turnoAntes = null, musicaPendiente = false;\nfunction efectos() {\n  const f = est.fase, h = est.hallado?.parte || null, paso = f === 'respuesta' && faseVista === 'respuesta' && turnoAntes && turnoAntes !== est.turno;\n  turnoAntes = est.turno;\n  if (paso) { espiar = false; h && h !== halladoAntes ? efecto([523, 659, 784, 1047], 'triangle', .09, .25) : efecto([196, 147], 'sawtooth', .2, .12); }\n  if (f === 'respuesta' && faseVista === 'escuchar') { const i = Math.max(0, est.jugadores.findIndex(j => j.id === est.turno)); const n = 262 * 2 ** ([0, 4, 7, 9, 12, 2, 5, 11][i % 8] / 12); efecto([n, n * 1.5], 'square', .11, .12); }   // cada jugador, su bocina\n  else if (faseVista === 'respuesta' && f !== 'respuesta') (f === 'revelada' && est.resultado) || (h && h !== halladoAntes) ? efecto([523, 659, 784, 1047], 'triangle', .09, .25) : (f === 'escuchar' || f === 'revelada') && efecto([196, 147], 'sawtooth', .2, .12);\n  else if (f === 'final' && faseVista && faseVista !== 'final') efecto([523, 523, 523, 698, 880, 1047], 'triangle', .14, .25);\n  halladoAntes = h;\n}\n\n/* ---------- Inicio ---------- */\nfunction inicio() {\n  sincronizar();\n  const sala = location.hash.slice(1).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);\n  app.innerHTML = `<h1>Pulsador musical</h1>\n  <div class=\"disco gira\" aria-hidden=\"true\"></div>\n  <form class=\"panel\" id=\"fEntrar\"><h2>Entrar a jugar</h2>\n    <label for=\"cSala\">Código de la sala<input type=\"text\" id=\"cSala\" maxlength=\"4\" autocomplete=\"off\" autocapitalize=\"characters\" value=\"${esc(sala)}\" placeholder=\"ABCD\"></label>\n    <label for=\"cNombre\">Tu nombre<input type=\"text\" id=\"cNombre\" maxlength=\"14\" autocomplete=\"nickname\" value=\"${esc(cargar('nombre') || '')}\"></label>\n    <button class=\"fuerte\">Entrar</button></form>\n  ${sala ? '' : '<button id=\"bCrear\">Crear una sala y ser anfitrión</button>'}`;\n  $('#fEntrar').onsubmit = async e => {\n    e.preventDefault(); habilitarSonido();\n    const nombre = $('#cNombre').value.trim();\n    try { const r = await pedir('/api/entrar', { sala: $('#cSala').value.trim(), nombre }); guardar('nombre', nombre); arrancar({ rol: 'jugador', sala: r.sala, token: r.token }); }\n    catch (x) { aviso(x.message); }\n  };\n  const b = $('#bCrear'); if (b) b.onclick = async () => { try { const r = await pedir('/api/crear', {}); arrancar({ rol: 'anfitrion', sala: r.sala, token: r.clave }); } catch (x) { aviso(x.message); } };\n}\n\n/* ---------- Jugador ---------- */\nconst textoMal = () => `Mal${(est.vale || est.valores).mal ? ` −${(est.vale || est.valores).mal}` : ''}, ${est.fila.length ? `sigue ${esc(nombreDe(est.fila[0]))}` : 'sigue la música'}`;\nlet verDesde = 0;\n/* Respuesta escrita: sugerencias mientras se tipea */\nconst APODOS = { 'Patricio Rey y sus Redonditos de Ricota': ['Los Redondos'], 'La Mona Jiménez': ['La Mona'], 'Luis Alberto Spinetta': ['El Flaco Spinetta'], 'Red Hot Chili Peppers': ['Los Red Hot', 'RHCP'], 'Creedence Clearwater Revival': ['Creedence', 'CCR'], 'Los Fabulosos Cadillacs': ['Los Cadillacs'], 'The Rolling Stones': ['Los Rolling', 'Los Stones'], \"Guns N' Roses\": ['Los Guns'], 'Rodrigo': ['Rodrigo Bueno', 'El Potro'], 'Sandro': ['Sandro de América'], 'The Beatles': ['Los Beatles'], 'Antônio Carlos Jobim': ['Tom Jobim'], 'Chaqueño Palavecino': ['El Chaqueño'], 'WOS': ['Wos'], 'Backstreet Boys': ['BSB'] };\nconst ARTISTAS = () => [...new Set(Object.values(PACKS).flat())];\nlet pedidoSug = 0;\nconst palabrasDe = t => t.toLowerCase().normalize('NFD').replace(/\\p{M}/gu, '').replace(/['’`.]/g, '').split(/[^\\p{L}\\p{N}]+/u).filter(Boolean);\n// Igual que en el servidor: vale cualquier palabra del nombre, en cualquier orden\nfunction coincide(partes, nombre) {\n  const palabras = nombre.split(' '), junto = nombre.replaceAll(' ', '');\n  let peor = 3;\n  for (const x of partes) {\n    const n = palabras.includes(x) ? 3 : palabras.some(p => p.startsWith(x)) || junto.startsWith(x) ? 2 : x.length > 1 && junto.includes(x) ? 1 : 0;\n    if (!n) return 0;\n    peor = Math.min(peor, n);\n  }\n  return peor;\n}\nasync function sugerencias(campo) {\n  const q = campo.value.trim(), caja = app.querySelector(`.sug[data-para=\"${campo.id.slice(2)}\"]`), n = ++pedidoSug;\n  let l = [];\n  if (claveTitulo(q).length >= 2) {\n    const tipo = campo.id === 'e-artista' ? 'artista' : 'titulo', b = claveTitulo(q);\n    try { l = (await pedir(`/api/sugerir?sala=${yo.sala}&token=${miToken()}&tipo=${tipo}&q=${encodeURIComponent(q)}`)).l; } catch {}\n    if (tipo === 'artista') {   // los que cantan en las canciones cargadas más todos los de los estilos\n      const partes = palabrasDe(q), vistos = new Set(), nota = a => Math.max(...[a, ...(APODOS[a] || [])].map(x => coincide(partes, palabrasDe(x).join(' '))));\n      l = [...ARTISTAS(), ...l].map(a => [nota(a), a]).filter(([p, a]) => { const c = claveTitulo(a); return p && !vistos.has(c) && vistos.add(c); }).sort((x, y) => y[0] - x[0] || x[1].localeCompare(y[1])).slice(0, 15).map(x => x[1]);\n    }\n  }\n  if (n !== pedidoSug || !caja?.isConnected) return;\n  caja.innerHTML = l.filter(x => x !== campo.value).map(x => `<button type=\"button\" data-sug=\"${esc(x)}\">${esc(x)}</button>`).join('');\n}\nlet relojSug;\napp.addEventListener('input', e => { if (e.target.id?.startsWith('e-')) { clearTimeout(relojSug); relojSug = setTimeout(() => sugerencias(e.target), 120); } });\nfunction mandarEscrito() {\n  const f = $('#fEscribe'); if (!f || f.dataset.listo) return;\n  f.dataset.listo = 1; f.querySelectorAll('button').forEach(b => b.disabled = true);\n  pedir('/api/escribir', { sala: yo.sala, token: miToken(), titulo: $('#e-titulo')?.value || '', artista: $('#e-artista')?.value || '' })\n    .catch(x => { delete f.dataset.listo; f.querySelectorAll('button').forEach(b => b.disabled = false); aviso(x.message); });\n}\napp.addEventListener('submit', e => {\n  if (e.target.id !== 'fEscribe') return;\n  e.preventDefault();\n  if (![...e.target.querySelectorAll('input')].some(i => i.value.trim())) return aviso('Escribí algo primero.');\n  mandarEscrito();\n});\nsetInterval(() => { if ($('#fEscribe') && est?.hasta && ahora() > est.hasta) mandarEscrito(); }, 200);   // si se acaba el tiempo, va lo que haya\n// Mientras se juega escribiendo, se buscan de a poco otros artistas para tener más títulos que sugerir\nlet ampliados = 0, amplioHasta = 0;\nsetInterval(async () => {\n  if (yo?.rol !== 'anfitrion' || !est?.auto || !est.escribir || est.fase === 'sala' || est.fase === 'final' || cargando || ampliados >= 60 || Date.now() < amplioHasta) return;\n  amplioHasta = Date.now() + 9000;\n  const estilos = elegidos.size && Math.random() < .7 ? [...elegidos] : Object.keys(PACKS), k = estilos[Math.floor(Math.random() * estilos.length)];\n  const a = mezclar(PACKS[k]).find(x => !porArtista.has(x) && !yaAmplie.has(x)); if (!a) return;\n  yaAmplie.add(a); ampliados++;\n  try { await pedir(`/api/buscar?q=${encodeURIComponent(a)}&artista=1`); } catch { amplioHasta = Date.now() + 60000; }\n}, 1000);\nconst yaAmplie = new Set();\nconst FALTA = { titulo: { ya: 'Ya salió la canción', falta: '¿Quién la canta?', nadie: 'Nadie sacó el artista' }, artista: { ya: 'Ya salió el artista', falta: '¿Qué canción es?', nadie: 'Nadie sacó la canción' } };\nconst yaSalio = () => est.hallado?.texto ? `<p class=\"centro\">${FALTA[est.hallado.parte].ya}: <b>${esc(est.hallado.texto)}</b></p>` : '';\n// Tabla final con el bardeo, igual en todos los celulares\nfunction tablaFinal(yoNombre) {\n  const t = est.tabla; if (!t) return '';\n  const fila = x => `<li class=\"${x.nombre === yoNombre ? 'mio' : ''}\"><span class=\"pos\">${x.puesto}.º</span><div class=\"t\"><b><span class=\"punto\" style=\"background:${x.color};display:inline-block;width:13px;height:13px;margin-right:6px\"></span>${esc(x.nombre)}</b>${x.bien === undefined ? '' : ` <span class=\"chico\">${cuantos(x.bien, 'acierto', 'aciertos')}, ${cuantos(x.mal, 'error', 'errores')}</span>`}<p>${esc(x.frase)}</p></div><span class=\"num\">${x.puntos}</span></li>`;\n  const l = (titulo, f) => f.length ? `<h2>${titulo}</h2><ul class=\"lista tabla\">${f.map(fila).join('')}</ul>` : '';\n  return l('Los equipos', t.equipos) + l(t.equipos.length ? 'Uno por uno' : 'La tabla final', t.jugadores) + (t.premios.length ? `<h2>Los premios</h2><ul class=\"lista tabla\">${t.premios.map(x => `<li><div class=\"t\"><b>${esc(x.titulo)}: ${esc(x.nombre)}</b><p>${esc(x.detalle)}</p></div></li>`).join('')}</ul>` : '') + (t.noche.length ? `<h2>El campeonato de la noche</h2><p class=\"chico\">${t.partidas} partidas. Cuenta quién ganó cada una.</p><ul class=\"lista\">${t.noche.map(x => `<li><span class=\"punto\" style=\"background:${x.color}\"></span><span class=\"t\">${esc(x.nombre)}</span><span class=\"num\">${x.puntos}</span></li>`).join('')}</ul>` : '') + '<button class=\"fuerte\" data-comp=\"1\">Compartir la tabla</button>';\n}\nconst cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;\nasync function compartirTabla() {\n  const t = est.tabla, f = x => `${x.puesto}. ${x.nombre} (${pts(x.puntos)}): ${x.frase}`;\n  const text = ['Pulsador musical', ...(t.equipos.length ? [...t.equipos.map(f), ''] : []), ...t.jugadores.map(f), ...(t.premios.length ? ['', ...t.premios.map(x => `${x.titulo}: ${x.nombre} (${x.detalle})`)] : []), ...(t.noche.length ? ['', 'Partidas ganadas: ' + t.noche.map(x => `${x.nombre} ${x.puntos}`).join(', ')] : [])].join('\\n');\n  try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); aviso('Tabla copiada, pegala donde quieras'); } }\n  catch (e) { if (e.name !== 'AbortError') aviso('No pude compartirla. Sacale una captura.'); }\n}\nconst siguen = () => est.fila.length ? `<p class=\"centro\">${est.fila.length === 1 ? 'Sigue' : 'Siguen'}: <b>${est.fila.map(id => esc(nombreDe(id))).join(', ')}</b></p>` : '';\nconst nadie = () => est.hallado ? FALTA[est.hallado.parte].nadie : 'Nadie la sacó';\n// atributo: data-c (se corrige el que pulsó) o data-s (corrige el anfitrión)\nfunction botonesCorregir(atributo, hayArtista) {\n  const { una, dos } = est.vale || est.valores, b = (v, t, k = 'si') => `<button class=\"${k}\" data-${atributo}=\"${v}\">${t}</button>`, h = est.hallado, propio = atributo === 'c', v = propio ? 'Dije' : 'Acertó';\n  const T = b('titulo', `${v} la canción +${una}`), A = b('artista', `${v} el artista +${una}`);\n  return (h ? (h.parte === 'titulo' ? A : T) : hayArtista ? T + A + b('ambas', `${v} las dos +${dos}`) : T) + b('mal', propio ? textoMal().replace('Mal', 'Le erré') : textoMal(), 'no');\n}\n// Después de una respuesta, sigue desde donde frenó. Si ya había sonado todo, queda solo el tiempo para pulsar.\nfunction seguirMusica() {\n  clearTimeout(finMusica);\n  if (audio.ended || audio.currentTime >= est.valores.segundos - .15) musicaTerminada();\n  else audio.play().catch(() => {});\n}\n// Cada canción suena los segundos elegidos. Después quedan 5 más para pulsar; en \"juegan todos\" se muestra sola.\nconst GRACIA = 5000;\nlet finMusica;\n/* Suena en el dispositivo de cada uno */\nconst cargadas = new Map();   // url -> audio ya bajado\nlet relojTodos, toqueVisto = 0, sinPermiso = false, mudo = cargar('mudo') === true;\naudio.muted = false;\nconst bajando = new Map();\nfunction precargar(url) {\n  if (!url) return Promise.resolve();\n  if (!bajando.has(url)) {\n    if (cargadas.size > 5) for (const [k, v] of cargadas) if (k !== est?.pista && k !== est?.proxima) { if (v !== k) URL.revokeObjectURL(v); cargadas.delete(k); bajando.delete(k); }\n    cargadas.set(url, url);\n    bajando.set(url, fetch(url).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(a => { const b = new Blob([a], { type: url.endsWith('.wav') ? 'audio/wav' : 'audio/mp4' }); cargadas.set(url, URL.createObjectURL(b)); }).catch(() => { const a = new Audio(); a.preload = 'auto'; a.src = url; }));\n  }\n  return bajando.get(url);\n}\nconst fuenteDe = () => est.pista ? cargadas.get(est.pista) || est.pista : yo.rol === 'anfitrion' ? locales.get(est.canciones?.[est.actual]?.id) : null;\nlet sonidoAvisado = null;\nfunction avisarSonido(estado) {\n  if (!yo || estado === sonidoAvisado) return;\n  sonidoAvisado = estado;\n  pedir('/api/sonido', { sala: yo.sala, token: miToken(), estado }).catch(() => { sonidoAvisado = null; });\n}\nconst lleva = () => est.desde + Math.max(0, (ahora() - est.inicio) / 1000);\nconst tocaSonar = () => est?.enTodos && est.fase === 'escuchar' && ahora() >= est.inicio - 150 && lleva() < est.valores.segundos;\nfunction sonando() {\n  sinPermiso = false; avisarSonido(mudo ? 'mudo' : 'listo');\n  if (tocaSonar() && Math.abs(audio.currentTime - lleva()) > .15) audio.currentTime = lleva();   // si cargó tarde, se pone al día\n  pintar();\n}\nfunction noSuena(e) {\n  if (!e || e.name === 'AbortError') return;\n  // Lo bajado no sirve en este navegador: se prueba con la dirección directa\n  if (e.name !== 'NotAllowedError' && est?.pista && audio.src.startsWith('blob:') && audio.src === cargadas.get(est.pista)) {\n    cargadas.set(est.pista, est.pista);\n    if (tocaSonar()) { audio.src = est.pista; audio.play().then(sonando, noSuena); }\n    return;\n  }\n  sinPermiso = true; avisarSonido(e.name === 'NotAllowedError' ? 'permiso' : e.name || 'error'); pintar();\n}\n// Dentro del toque y sin esperas: es la única forma en que algunos celulares dejan sonar\nfunction sonarYa() {\n  if (!tocaSonar()) return;\n  const src = fuenteDe(); if (!src) return;\n  if (audio.src !== src) audio.src = src;\n  audio.play().then(sonando, noSuena);\n}\nfunction habilitarSonido() {\n  if (tocaSonar()) { if (audio.paused) sonarYa(); }\n  else if (!audio.src || (est?.enTodos && sinPermiso && est.fase !== 'revelada')) { audio.src = SILENCIO; audio.play().then(() => { sinPermiso = false; if (est?.enTodos) { avisarSonido('listo'); pintar(); } }, () => {}); }\n}\nfunction probarSonido() {\n  audio.muted = false; mudo = false; guardar('mudo', false);\n  audio.src = TIMBRE; audio.play().then(() => { sinPermiso = false; avisarSonido('listo'); pintar(); }, noSuena);\n}\nfunction sonarConTodos() {\n  const { toque, inicio } = est;\n  clearTimeout(relojTodos);\n  if (!fuenteDe()) return;\n  audio.pause();\n  relojTodos = setTimeout(async () => {\n    await Promise.race([precargar(est.pista), new Promise(r => setTimeout(r, 1500))]);   // recién llegado o señal lenta\n    const src = fuenteDe();\n    if (est?.toque !== toque || !tocaSonar() || !src) return;\n    if (audio.src !== src) audio.src = src;\n    audio.currentTime = lleva();\n    audio.play().then(() => { if (est?.toque === toque && est.fase === 'escuchar') sonando(); else audio.pause(); }, noSuena);\n  }, Math.max(0, inicio - ahora()));\n}\naudio.addEventListener('error', () => { if (est?.enTodos && est.fase === 'escuchar' && audio.src && audio.src !== SILENCIO) noSuena({ name: 'NotSupportedError' }); });\nfunction musicaTodos() {\n  if (!est.enTodos) return;\n  audio.muted = mudo;\n  precargar(est.pista); precargar(est.proxima);\n  if (est.fase === 'escuchar') { if (toqueVisto !== est.toque) { toqueVisto = est.toque; sonarConTodos(); } }\n  else {\n    clearTimeout(relojTodos);\n    if (est.fase === 'revelada') { if (faseVista && faseVista !== 'revelada' && !audio.ended && !sinPermiso) audio.play().catch(() => {}); }\n    else audio.pause();\n  }\n}\nconst esperando = () => est.enTodos && est.fase === 'escuchar' && ahora() < est.inicio;\nlet esperaba = false;   // cuando empieza la música se habilita el pulsador\nsetInterval(() => { const e = !!(est && yo && esperando()); if (esperaba && !e && est) pintar(); esperaba = e; }, 50);\ndocument.addEventListener('click', habilitarSonido);\nfunction musicaTerminada() {\n  clearTimeout(finMusica);\n  if (yo?.rol !== 'anfitrion' || !est?.auto || est.enTodos || est.fase !== 'escuchar') return;\n  const v = est.vuelta; finMusica = setTimeout(() => { if (est?.vuelta === v && audio.paused) saltarSola(); }, GRACIA);\n}\nsetInterval(() => {\n  if (yo && (yo.rol === 'anfitrion' || est?.enTodos) && est?.fase === 'escuchar' && est.modo === 'lista' && !audio.paused && audio.src !== SILENCIO && audio.src !== TIMBRE && audio.currentTime >= est.valores.segundos) { audio.pause(); musicaTerminada(); }\n}, 100);\nfunction tocarMusica() { clearTimeout(finMusica); if (est.fase === 'escuchar' && audio.currentTime >= est.valores.segundos) audio.currentTime = 0; return audio.play(); }\nconst miToken = () => yo.jug || yo.token;\nconst estadoSonido = j => !est.enTodos || est.fase === 'final' || j.sonido === undefined || j.conectado === false ? '' : `<br><span class=\"chico\">${{ listo: 'Con sonido', mudo: 'Lo silenció', permiso: 'Sin sonido: tiene que tocar el botón amarillo', '': 'Sonido sin probar' }[j.sonido] ?? `Sin sonido (${esc(j.sonido)})`}</span>`;\nconst textoExtras = () => { const e = est.extras; return `${e.comodin ? ` Hay un x2 por ${enEquipos() ? 'equipo' : 'jugador'} para toda la partida: duplica lo que ganás y lo que perdés.` : ''}${e.racha ? ' Desde la tercera canción seguida que acertás, sumás 1 extra.' : ''}${e.doble && est.modo === 'lista' ? ' La última canción vale doble.' : ''}`; };\nconst nombreDe = id => [...est.jugadores, ...est.equipos].find(j => j.id === id)?.nombre || 'Alguien';\nconst enEquipos = () => est.equipos.length > 0;\nconst miembros = e => est.jugadores.filter(j => j.equipo === e.id);\nconst suman = (id, n) => `${nombreDe(id)} ${enEquipos() ? 'suman' : 'suma'} ${n}`;\nfunction pintarJugador() {\n  const j = est.jugadores.find(x => x.id === est.yo); if (!j) return;\n  document.body.className = 'jug'; document.body.style.setProperty('--c', j.color);\n  if (!$('#boton')) {\n    app.innerHTML = `<div class=\"cab\"><span id=\"jN\"></span><span id=\"jP\"></span></div><p class=\"estado\" id=\"jE\" role=\"status\"></p>\n      <div id=\"jO\" class=\"opciones\"></div><button class=\"boton\" id=\"boton\"><i></i><b>¡YA!</b></button>${yo.rol === 'jugador' ? '' : '<div class=\"fila\" id=\"jH\"></div>'}<div id=\"jC\"></div><div class=\"panel\" id=\"jT\"></div>${yo.rol === 'jugador' ? '<button class=\"leve\" id=\"bSalir\">Salir de la sala</button>' : '<div class=\"centro\" id=\"jF\"></div>'}`;\n    const b = $('#boton');\n    const pulsar = () => {\n      const vez = est.vuelta + '/' + est.turno;\n      if (b.disabled || b.dataset.c || !['escuchar', 'respuesta'].includes(est.fase) || pulsado === vez) return;\n      const t = ahora(); pulsado = vez;\n      b.classList.add('hundido'); navigator.vibrate?.(60);\n      pedir('/api/pulsar', { sala: yo.sala, token: miToken(), t, ronda: est.ronda }).catch(e => { pulsado = 0; b.classList.remove('hundido'); aviso(e.message); });\n    };\n    b.addEventListener('pointerdown', pulsar);\n    b.addEventListener('keydown', e => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) pulsar(); });\n    b.addEventListener('contextmenu', e => e.preventDefault());\n    if ($('#bSalir')) $('#bSalir').onclick = () => salir();\n  }\n  const mio = est.turno === j.id, orden = tabla(), u = orden.find(x => x.id === (j.equipo || j.id)), otroMio = est.jugadores.find(x => x.id === est.turno && x.equipo && x.equipo === j.equipo);\n  const puesto = est.fila.indexOf(j.id) + 1, haceFila = est.fase === 'respuesta' && !mio && !j.bloqueado && !j.sabe && !puesto;   // mientras responde otro se puede quedar en la fila\n  $('#jN').textContent = j.nombre; $('#jP').textContent = (enEquipos() ? `${u.nombre}: ` : '') + (est.valores.meta ? `${u.puntos} de ${est.valores.meta}` : enEquipos() ? u.puntos : pts(u.puntos));\n  $('#jE').textContent = {\n    sala: '¡Estás adentro! Esperá a que arranque la música.',\n    escuchar: est.enTodos && sinPermiso && !esperando() ? 'Tu celular frenó la música. Tocá el botón amarillo.' : esperando() ? 'Atentos, que ya suena…' : j.sabe && !j.bloqueado ? 'Ya viste la respuesta. Esperá la próxima.' : j.bloqueado ? (enEquipos() ? 'Tu equipo ya erró esta. Esperen la próxima.' : 'Ya erraste esta. Esperá la próxima.') : est.hallado ? `${FALTA[est.hallado.parte].ya}. ${FALTA[est.hallado.parte].falta}` : '¿La sabés? ¡Pulsá!',\n    respuesta: mio ? est.auto && est.escribir ? est.hallado ? '¡Sos vos! Escribí lo que falta' : '¡Sos vos! Escribí lo que sepas' : est.opciones ? '¡Sos vos! ¿Cuál es?' : est.respuesta ? '¿Es lo que dijiste?' : (est.auto ? '¡Sos vos! Decila en voz alta y después tocá el botón.' : '¡Sos vos! Decí la respuesta en voz alta.') : otroMio ? `Pulsó ${otroMio.nombre}, de tu equipo` : puesto ? `Responde ${nombreDe(est.turno)}. ${puesto === 1 ? 'Si no acierta, seguís vos.' : `Estás ${puesto}.º en la fila.`}` : haceFila ? `Responde ${nombreDe(est.turno)}. Pulsá para ser ${est.fila.length ? `el ${est.fila.length + 1}.º de la fila` : 'el siguiente'}.` : est.auto && est.juez ? `${nombreDe(est.turno)} está viendo si acertó` : `${nombreDe(est.turno)} pulsó primero`,\n    revelada: est.resultado ? (est.resultado.id === u.id ? `¡Bien! +${est.resultado.puntos}` : suman(est.resultado.id, est.resultado.puntos)) : nadie(),\n    final: u.puntos === orden[0].puntos ? (orden.filter(x => x.puntos === u.puntos).length > 1 ? '¡Empate en el primer puesto!' : enEquipos() ? '¡Ganó tu equipo!' : '¡Ganaste!') : `${enEquipos() ? 'Terminaron' : 'Terminaste'} ${orden.filter(x => x.puntos > u.puntos).length + 1}.º`,\n  }[est.fase];\n  const b = $('#boton'); b.disabled = !haceFila && (est.fase !== 'escuchar' || j.bloqueado || j.sabe || esperando());\n  b.hidden = est.fase === 'final' || est.fase === 'revelada';\n  const corrijo = est.auto && !est.conOpciones && !est.escribir && est.fase === 'respuesta' && mio;\n  let op = '';\n  if (est.opciones) op = `<div class=\"barra\"><i id=\"cuenta\" style=\"width:100%\"></i></div>${est.opciones.map((o, i) => `<button class=\"op\" data-o=\"${i}\">${esc(o.titulo)}<br><span>${esc(o.artista)}</span></button>`).join('')}`;\n  else if (est.auto && est.escribir && est.fase === 'respuesta' && mio) {\n    const h = est.hallado?.parte, campo = (k, t) => `<label for=\"e-${k}\">${t}<input type=\"text\" id=\"e-${k}\" maxlength=\"100\" autocomplete=\"off\" autocapitalize=\"off\" autocorrect=\"off\" spellcheck=\"false\"></label><div class=\"sug\" data-para=\"${k}\"></div>`;\n    op = `<div class=\"barra\"><i id=\"cuenta\" style=\"width:100%\"></i></div><form class=\"escribe\" id=\"fEscribe\">${h === 'titulo' ? '' : campo('titulo', 'Canción')}${h === 'artista' ? '' : campo('artista', 'Artista o banda')}<button class=\"fuerte\">Responder</button></form>`;\n  }\n  else if (corrijo && est.respuesta) op = `<div class=\"panel centro\"><p>La respuesta es</p><h2>${esc(est.respuesta.titulo)}</h2><p>${esc(est.respuesta.artista)}</p></div>\n    ${botonesCorregir('c', est.respuesta.artista)}`;\n  if (op) b.hidden = true;\n  // Mismo botón redondo para ver la respuesta. Arranca apagado un instante, para que un doble toque no la muestre.\n  const ver = corrijo && !est.respuesta;\n  if (ver && !verDesde) { verDesde = Date.now(); setTimeout(pintar, 950); }\n  if (!ver) verDesde = 0;\n  b.classList.toggle('ver', ver); b.querySelector('b').textContent = ver ? 'Ver la respuesta' : puesto ? `${puesto}.º` : '¡YA!';\n  if (ver) { b.dataset.c = 'ver'; b.disabled = Date.now() - verDesde < 900; } else delete b.dataset.c;\n  const claveOp = op && op + est.hasta;\n  if ($('#jO').dataset.k !== claveOp) {\n    $('#jO').dataset.k = claveOp; $('#jO').innerHTML = op;\n    // Aparecen donde estaba el pulsador: medio segundo apagados, para que un toque de más no elija nada\n    const nuevos = [...$('#jO').querySelectorAll('button')]; nuevos.forEach(x => { x.disabled = true; });\n    setTimeout(() => nuevos.forEach(x => { x.disabled = false; }), 500);\n  }\n  let cm = puesto ? '<button data-fila=\"1\">Salir de la fila</button>' : !est.extras.comodin || est.fase !== 'escuchar' || b.disabled || j.comodin === 'usado' ? '' : `<button data-x2=\"1\" aria-pressed=\"${j.comodin === 'activo'}\">${j.comodin === 'activo' ? 'x2 activado. Tocá para sacarlo' : enEquipos() ? 'Usar el x2 del equipo' : 'Usar tu x2'}</button>`;\n  const miSonido = est.jugadores.find(x => x.id === est.yo)?.sonido;\n  if (est.enTodos && est.fase === 'sala') cm += `<button data-prueba=\"1\" style=\"background:${miSonido === 'listo' ? 'var(--papel)' : 'var(--sol)'}\">${miSonido === 'listo' ? 'Sonido listo. Probar de nuevo' : 'Probar el sonido'}</button>`;\n  else if (est.enTodos && est.fase !== 'final' && !(mio && est.fase === 'respuesta')) cm += sinPermiso && est.fase === 'escuchar' ? ' <button data-son=\"1\" style=\"background:var(--sol)\">Tocá para escuchar</button>' : ` <button data-mudo=\"1\">${mudo ? 'Escuchar acá' : 'Silenciar acá'}</button>`;\n  if ($('#jC').dataset.k !== cm) { $('#jC').dataset.k = cm; $('#jC').innerHTML = cm; }\n  if ($('#jH')) pintarControles($('#jH'), $('#jF'));\n  if (est.fase !== 'escuchar') b.classList.toggle('hundido', puesto > 0);\n  if (est.fase === 'sala') pulsado = 0;\n  if (mio && faseVista !== 'respuesta') navigator.vibrate?.([120, 60, 120]);\n  const c = est.cancion;\n  const eligiendo = est.fase === 'sala' && enEquipos();\n  const v = est.valores, donde = est.fase === 'sala' && est.modo === 'lista' ? `<p><b>${est.enTodos ? 'La música suena en tu dispositivo. Tocá “Probar el sonido” y subí el volumen.' : 'La música suena solo en el dispositivo que creó la sala.'}</b></p>` : '', reglas = donde + ( est.fase === 'escuchar' && est.ultima ? '<p class=\"centro\"><b>Última canción: vale doble</b></p>' : est.fase === 'sala' ? `<p>${est.auto && est.conOpciones ? `Elegir bien: +${v.una}.` : `Canción o artista: +${v.una}. Las dos: +${v.dos}.`} ${v.mal ? `Si errás: −${v.mal}.` : 'Errar no resta.'}${v.meta ? ` <b>Gana ${enEquipos() ? 'el primer equipo' : 'el primero'} que llega a ${v.meta}.</b>` : ''}${textoExtras()}</p>` : '');\n  $('#jT').innerHTML = reglas + (['escuchar', 'respuesta'].includes(est.fase) ? siguen() + yaSalio() + (est.intento ? `<p class=\"centro\">${esc(est.intento.nombre)} ${est.intento.texto ? `puso “${esc(est.intento.texto)}” y no era.` : 'no puso nada.'}</p>` : '') : '') + (eligiendo ? `<h2>Elegí tu equipo</h2><div class=\"elegir\">${est.equipos.map(e => `<button data-eq=\"${e.id}\" style=\"--e:${e.color}\" aria-pressed=\"${e.id === j.equipo}\">${esc(e.nombre)}</button>`).join('')}</div>` : '') + (c ? `<div class=\"centro\">${c.tapa ? `<img class=\"tapa\" src=\"${esc(c.tapa)}\" alt=\"\">` : ''}<h2>${esc(c.titulo)}</h2><p>${esc(c.artista)}</p></div>` : '') +\n    (est.fase === 'final' ? tablaFinal(j.nombre) : `<ul class=\"lista\">${orden.map(x => `<li class=\"${x.conectado === false ? 'off' : ''}\"><span class=\"punto\" style=\"background:${x.color}\"></span><span class=\"t\">${esc(x.nombre)}${marcas(x)}${detalle(x)}</span><span class=\"num\">${x.puntos}</span></li>`).join('')}</ul>`);\n}\nconst pts = n => `${n} ${Math.abs(n) === 1 ? 'punto' : 'puntos'}`;\nconst marcas = x => { const j = est.jugadores.find(y => y.id === x.id), activo = j ? j.comodin === 'activo' : miembros(x)[0]?.comodin === 'activo', r = j && !enEquipos() ? j.racha : 0; return (activo && est.fase !== 'sala' ? '<span class=\"marca\">x2</span>' : '') + (r >= 2 && est.fase !== 'final' ? `<span class=\"marca\">racha de ${r}</span>` : ''); };\nconst detalle = x => enEquipos() && !x.equipo ? `<br><span class=\"chico\">${esc(miembros(x).map(m => m.nombre).join(', ') || 'Sin jugadores')}</span>` : '';\nconst tabla = () => [...(enEquipos() ? est.equipos : est.jugadores)].sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre));\n\n/* ---------- Anfitrión ---------- */\nconst PACKS = {\n  'Rock nacional': 'Airbag, Soda Stereo, Gustavo Cerati, Charly García, Patricio Rey y sus Redonditos de Ricota, Fito Páez, Virus, Sumo, Divididos, Los Fabulosos Cadillacs, Andrés Calamaro, La Renga, Babasónicos, Los Auténticos Decadentes, Enanitos Verdes, Bersuit Vergarabat, Los Piojos, Serú Girán, Sui Generis, Los Abuelos de la Nada, Luis Alberto Spinetta, Attaque 77, Ratones Paranoicos, Catupecu Machu, Las Pelotas, Los Rodríguez, Los Pericos, Vilma Palma e Vampiros, G.I.T., Los Twist, Turf, Intoxicados, Callejeros, Miguel Mateos, León Gieco, Él Mató a un Policía Motorizado, Ciro y los Persas, Conociendo Rusia, No Te Va Gustar',\n  'Cumbia': 'La T y La M, Ke Personajes, Gilda, Ráfaga, Los Palmeras, La Nueva Luna, Damas Gratis, Los Ángeles Azules, Antonio Ríos, Amar Azul, Pibes Chorros, Yerba Brava, Néstor en Bloque, Karina, Leo Mattioli, Mario Luis, Daniel Agostini, Sombras, Los Charros, Rombai, Marama, Agapornis, Los Totora, El Polaco, La Delio Valdez, Grupo Red, Lía Crucet, Un Poco de Ruido, La Sonora Dinamita, Los Wawancó, Cuarteto Imperial',\n  'Cuarteto': 'Q\\' Lokura, Luck Ra, Ulises Bueno, La Mona Jiménez, Rodrigo, La Barra, Damián Córdoba, Jean Carlos, Trulalá, La K\\'onga, Banda XXI, Sabroso, Chébere, Walter Olmos, Euge Quevedo, Magui Olave',\n  'Folklore': 'Los Nocheros, Soledad, Abel Pintos, Mercedes Sosa, Chaqueño Palavecino, Los Chalchaleros, Atahualpa Yupanqui, Jorge Rojas, Luciano Pereyra, Horacio Guarany, Los Tekis, Peteco Carabajal, Los Huayra, Jorge Cafrune, Los Manseros Santiagueños, José Larralde, Los Alonsitos, Raly Barrionuevo, Dúo Coplanacu, Ahyre',\n  'Pop latino': 'Shakira, Luis Miguel, Ricky Martin, Chayanne, Paulina Rubio, Diego Torres, Julieta Venegas, Juanes, Miranda!, Thalía, Maná, Cristian Castro, Alejandro Sanz, La Oreja de Van Gogh, Jesse & Joy, Reik, Sin Bandera, Camila, Axel, Belanova, Carlos Vives, Enrique Iglesias, Gloria Trevi, Bandana, Airbag, Sebastián Yatra, Carlos Baute, David Bisbal, Morat, Camilo',\n  'Reggaetón': 'Bad Bunny, Karol G, Feid, Daddy Yankee, Don Omar, Wisin & Yandel, J Balvin, Ozuna, Maluma, Tito El Bambino, Nicky Jam, Plan B, Calle 13, Ivy Queen, Zion & Lennox, Anuel AA, Rauw Alejandro, Arcángel, Becky G, Natti Natasha, Farruko, Chino & Nacho, Rakim & Ken-Y, Héctor El Father, Anitta, Omar Courtz, Mora, Myke Towers, Quevedo, Manuel Turizo, Sech, Ryan Castro, Cris MJ',\n  'Trap y urbano argentino': 'Milo J, Luck Ra, Bizarrap, Duki, María Becerra, Nicki Nicole, Emilia, TINI, Trueno, WOS, Paulo Londra, KHEA, Cazzu, Tiago PZK, L-Gante, LIT killah, Rusherking, FMK, YSY A, Ca7riel, Neo Pistea, Lali, Bhavi, La Joaqui, Emanero, Valentino Merlo',\n  'Baladas y románticos': 'José Luis Perales, Camilo Sesto, Roberto Carlos, Julio Iglesias, José José, Ricardo Montaner, Franco De Vita, Raphael, Nino Bravo, Leo Dan, Sandro, Palito Ortega, Ricardo Arjona, Myriam Hernández, Ana Gabriel, Rocío Dúrcal, Juan Gabriel, Marco Antonio Solís, Pimpinela, Laura Pausini, Eros Ramazzotti, Sergio Denis, Valeria Lynch, José Luis Rodríguez',\n  'Rock en español': 'Los Prisioneros, Hombres G, Caifanes, Café Tacvba, Héroes del Silencio, Joaquín Sabina, Joan Manuel Serrat, Molotov, Aterciopelados, La Ley, Mägo de Oz, Duncan Dhu, Nacha Pop, El Último de la Fila, Estopa, Fito & Fitipaldis, No Te Va Gustar, La Vela Puerca, El Cuarteto de Nos, Los Bunkers, Jarabe de Palo, Zoé, Alaska y Dinarama, Radio Futura',\n  'Rock internacional': 'Queen, The Beatles, The Rolling Stones, Guns N\\' Roses, Bon Jovi, U2, The Police, AC/DC, Aerosmith, Pink Floyd, Led Zeppelin, Nirvana, Metallica, Red Hot Chili Peppers, Oasis, Creedence Clearwater Revival, The Doors, Deep Purple, KISS, Ramones, Green Day, Coldplay, Linkin Park, Foo Fighters, The Cure, R.E.M., Dire Straits, Scorpions, Pearl Jam, The Clash, BABYMETAL, ONE OK ROCK, X JAPAN, Rammstein, Måneskin, Legião Urbana, Titãs',\n  'Los 80': 'Michael Jackson, Madonna, a-ha, Cyndi Lauper, Duran Duran, Depeche Mode, Eurythmics, Wham!, Tears for Fears, Prince, Phil Collins, Pet Shop Boys, Culture Club, Whitney Houston, Roxette, Survivor, Europe, Toto, Bonnie Tyler, Rick Astley, Lionel Richie, Tina Turner, Simple Minds, INXS, Billy Idol, Talk Talk, Alphaville, The Bangles, Kim Wilde, Starship, Nena, Falco, Modern Talking, Kraftwerk, Os Paralamas do Sucesso, Umberto Tozzi, Ricchi e Poveri',\n  'Los 90': 'Backstreet Boys, Spice Girls, Britney Spears, *NSYNC, Ace of Base, Aqua, Eiffel 65, Haddaway, Corona, Snap!, 2 Unlimited, Technotronic, TLC, Mariah Carey, Céline Dion, The Cranberries, Alanis Morissette, No Doubt, 4 Non Blondes, Hanson, Vengaboys, La Bouche, Robbie Williams, Natalie Imbruglia, Savage Garden, Jamiroquai, Radiohead, The Offspring, Kaoma, Daniela Mercury, Khaled, Zucchero',\n  'Pop internacional': 'Dua Lipa, Taylor Swift, Ed Sheeran, Bruno Mars, Lady Gaga, Rihanna, Katy Perry, Adele, Justin Bieber, The Weeknd, Harry Styles, Miley Cyrus, Billie Eilish, Ariana Grande, Beyoncé, Maroon 5, Sia, Shawn Mendes, Olivia Rodrigo, Sabrina Carpenter, Justin Timberlake, Black Eyed Peas, P!nk, One Direction, Kesha, Imagine Dragons, OneRepublic, Kylie Minogue, BTS, BLACKPINK, PSY, Tyla, Rema, Burna Boy, Anitta, Stromae, Måneskin, Indila',\n  'Disco y clásicos bailables': 'ABBA, Bee Gees, Donna Summer, Gloria Gaynor, Village People, Boney M., Earth, Wind & Fire, KC & The Sunshine Band, Chic, Kool & The Gang, Sister Sledge, The Jackson 5, Diana Ross, Barry White, Stevie Wonder, Irene Cara, Baccara, Amii Stewart, The Weather Girls, Ottawan, Raffaella Carrà',\n  'Electrónica': 'Daft Punk, David Guetta, Avicii, Calvin Harris, Tiësto, Swedish House Mafia, Martin Garrix, Marshmello, The Chainsmokers, Bob Sinclar, Fatboy Slim, The Chemical Brothers, The Prodigy, Modjo, Stardust, Benny Benassi, Eric Prydz, Major Lazer, Gigi D\\'Agostino, Darude, Clean Bandit, Kygo, Alan Walker, Faithless, Kraftwerk, Black Coffee',\n  'Bachata': 'Romeo Santos, Aventura, Prince Royce, Juan Luis Guerra 4.40, Monchy & Alexandra, Xtreme, Toby Love, Zacarías Ferreira, Frank Reyes, Luis Vargas, Anthony Santos, Joe Veras, Raulín Rodríguez, Yoskar Sarante, Leslie Grace, Henry Santos, Grupo Extra, Daniel Santacruz, Vicente García, Luis Miguel del Amargue, Elvis Martínez, Héctor Acosta El Torito, Andy Andy, Dani J, Pinto Picasso',\n  'Salsa y merengue': 'Marc Anthony, Celia Cruz, Rubén Blades, Juan Luis Guerra, Elvis Crespo, Oscar D\\'León, Gilberto Santa Rosa, Willie Colón, Héctor Lavoe, Grupo Niche, Joe Arroyo, Víctor Manuelle, Jerry Rivera, Olga Tañón, Frankie Ruiz, Wilfrido Vargas, Eddie Santiago, El Gran Combo de Puerto Rico, Luis Enrique, La India, Tito Nieves, Los Hermanos Rosario, Proyecto Uno, Ilegales, Oro Sólido, Eddy Herrera, Sergio Vargas, Milly Quezada, Guayacán Orquesta, Adolescent\\'s Orquesta, DLG',\n  'Cumbia villera y RKT': 'Damas Gratis, Pibes Chorros, Yerba Brava, L-Gante, Mala Fama, Meta Guacha, Supermerk2, El Empuje, La Base, Flor de Piedra, Néstor en Bloque, El Polaco, La Repandilla, Los Gedes, DJ Alex, Bajo Palabra, Altos Cumbieros, La Joaqui, Callejero Fino, El Noba, Perro Primo, Homer el Mero Mero, Salastkbron, Alejo Isakk, DT.Bilardo',\n  'Indie argentino': 'Él Mató a un Policía Motorizado, Conociendo Rusia, Bándalos Chinos, Usted Señalemelo, Miranda!, Silvestre y La Naranja, Lo\\' Pibitos, Peces Raros, Dante Spinetta, Ca7riel, Zoe Gotusso, Marilina Bertoldi, Louta, Perras on the Beach, El Kuelgue, Las Ligas Menores, Juan Ingaramo, Eruca Sativa, Barbi Recanati, Julián Aznar, Kevin Johansen, Lisandro Aristimuño, El Zar, Nafta',\n  'Tango': 'Carlos Gardel, Astor Piazzolla, Aníbal Troilo, Julio Sosa, Roberto Goyeneche, Edmundo Rivero, Juan D\\'Arienzo, Osvaldo Pugliese, Tita Merello, Susana Rinaldi, Adriana Varela, Gotan Project, Bajofondo, Francisco Canaro, Alberto Castillo, Hugo del Carril, Ángel Vargas, Cacho Castaña, Rubén Juárez, Otros Aires, Mariano Mores, Libertad Lamarque',\n  'Boleros': 'Luis Miguel, Los Panchos, Armando Manzanero, Lucho Gatica, Olga Guillot, Bienvenido Granda, Javier Solís, Julio Jaramillo, Trío Los Panchos, Los Tres Diamantes, Benny Moré, Leo Marini, Daniel Santos, Agustín Lara, Chavela Vargas, Omara Portuondo, Ibrahim Ferrer, Buena Vista Social Club, Natalia Lafourcade, Bola de Nieve',\n  'Mexicano y corridos': 'Peso Pluma, Vicente Fernández, Christian Nodal, Alejandro Fernández, Fuerza Regida, Natanael Cano, Junior H, Grupo Frontera, Banda MS de Sergio Lizárraga, Carin León, Los Tigres del Norte, Pepe Aguilar, Ángela Aguilar, Antonio Aguilar, Joan Sebastian, Jenni Rivera, Banda El Recodo de Cruz Lizárraga, Calibre 50, José Alfredo Jiménez, Pedro Infante, Jorge Negrete, Rocío Dúrcal, Grupo Firme, Bronco, Los Temerarios, Selena, Intocable, Xavi',\n  'Reggae y ska': 'Bob Marley & The Wailers, Los Pericos, Los Cafres, Nonpalidece, Dread Mar I, Gondwana, UB40, Inner Circle, Jimmy Cliff, Peter Tosh, Sean Paul, Shaggy, Madness, Sublime, Toots & The Maytals, The Specials, Kapanga, Karamelo Santo, Cultura Profética, Zona Ganjah, Resistencia Suburbana, Steel Pulse, Third World, Big Mountain, Maxi Priest, Natiruts, SOJA, Ska-P',\n  'Punk': 'Ramones, Green Day, The Offspring, blink-182, Attaque 77, 2 Minutos, Flema, Sex Pistols, The Clash, Sum 41, Bad Religion, Misfits, Simple Plan, My Chemical Romance, Expulsados, Los Violadores, Cadena Perpetua, Árbol, Shaila, Smitten, NOFX, Rancid, Good Charlotte, Paramore, Jimmy Eat World, Avril Lavigne',\n  'Metal': 'Metallica, Iron Maiden, Black Sabbath, AC/DC, Rata Blanca, Almafuerte, Hermética, Riff, V8, Pantera, Megadeth, Slipknot, System of a Down, Korn, Judas Priest, Ozzy Osbourne, Motörhead, Rammstein, Sepultura, Slayer, Mägo de Oz, Horcas, Malón, Carajo, Rage Against the Machine, Nightwish, Evanescence, Dio, Limp Bizkit, Disturbed',\n  'Hip hop internacional': 'Eminem, 50 Cent, Snoop Dogg, 2Pac, Dr. Dre, Kanye West, JAY-Z, Drake, Kendrick Lamar, Travis Scott, Post Malone, The Notorious B.I.G., OutKast, Nelly, Cypress Hill, House of Pain, Coolio, Wiz Khalifa, Macklemore & Ryan Lewis, Nicki Minaj, Cardi B, Missy Elliott, Lil Wayne, Run-DMC, MC Hammer, Vanilla Ice, Fugees, Flo Rida, Pitbull, LMFAO',\n  'R&B y soul': 'Aretha Franklin, Marvin Gaye, Stevie Wonder, Otis Redding, Ray Charles, James Brown, Al Green, Amy Winehouse, Alicia Keys, Usher, Beyoncé, Bruno Mars, Sam Cooke, The Temptations, The Supremes, Bill Withers, Ben E. King, Percy Sledge, Lauryn Hill, John Legend, Chris Brown, Ne-Yo, Etta James, Nina Simone, Sade, Boyz II Men, Destiny\\'s Child, SZA',\n  'Los 60 y 70': 'The Beatles, Elvis Presley, The Beach Boys, Simon & Garfunkel, The Mamas & The Papas, Creedence Clearwater Revival, Elton John, David Bowie, Eagles, Fleetwood Mac, The Doors, Bob Dylan, Janis Joplin, Jimi Hendrix, Carpenters, Rod Stewart, Frank Sinatra, The Animals, The Kinks, The Monkees, Paul Anka, Cat Stevens, Supertramp, T. Rex, Queen, Led Zeppelin, The Who, Chuck Berry, Little Richard, Boston',\n  'Los 2000': 'Britney Spears, Shakira, Black Eyed Peas, Nelly Furtado, Avril Lavigne, Coldplay, Linkin Park, The Killers, Evanescence, Beyoncé, Rihanna, Justin Timberlake, Maroon 5, Gwen Stefani, P!nk, Christina Aguilera, Jennifer Lopez, Katy Perry, Lady Gaga, Kesha, Pussycat Dolls, Sean Paul, Usher, Nickelback, Gorillaz, Keane, James Blunt, Arctic Monkeys, The White Stripes, Franz Ferdinand, OutKast, Las Ketchup, t.A.T.u.',\n  'Jazz y blues': 'Louis Armstrong, Ella Fitzgerald, Frank Sinatra, Nat King Cole, Billie Holiday, B.B. King, Norah Jones, Michael Bublé, Miles Davis, Dave Brubeck, Nina Simone, Glenn Miller, Duke Ellington, Muddy Waters, Etta James, Stevie Ray Vaughan, Eric Clapton, Diana Krall, Chet Baker, John Lee Hooker, Pappo, Memphis La Blusera, La Mississippi, Ray Charles',\n  'Infantiles': 'María Elena Walsh, Piñón Fijo, Xuxa, Topa, CantaJuego, Panam, Cri-Cri, Adriana, Pipo Pescador, Los Payasos de la Tele, Parchís, Canticuénticos, Magdalena Fleitas, La Granja de Zenón, El Reino Infantil, Luis Pescetti, Duo Tiempo de Sol, Erreway, Floricienta, Chiquititas, Casi Ángeles, Patito Feo, Violetta',\n  'K-pop y J-pop': 'BTS, BLACKPINK, TWICE, EXO, Stray Kids, PSY, SEVENTEEN, Red Velvet, NewJeans, BIGBANG, LE SSERAFIM, aespa, IU, ITZY, TOMORROW X TOGETHER, SUPER JUNIOR, YOASOBI, LiSA, Ado, Kenshi Yonezu, Hikaru Utada, RADWIMPS, BABYMETAL, ONE OK ROCK, X JAPAN',\n  'Bollywood y más de Asia': 'Arijit Singh, A.R. Rahman, Shreya Ghoshal, Pritam, Badshah, Neha Kakkar, Diljit Dosanjh, Lata Mangeshkar, Kishore Kumar, Atif Aslam, Nusrat Fateh Ali Khan, Panjabi MC, Udit Narayan, Sonu Nigam, Jay Chou, Teresa Teng, Jackson Wang',\n  'Afrobeat y ritmos de África': 'Burna Boy, Wizkid, Davido, Rema, Tems, Tyla, Ayra Starr, CKay, Asake, Yemi Alade, Mr Eazi, Fela Kuti, Angélique Kidjo, Miriam Makeba, Youssou N\\'Dour, Salif Keita, Amadou & Mariam, Tinariwen, Ali Farka Touré, Master KG, Black Coffee, Khaled, Cheb Mami, Magic System, Manu Dibango, Oumou Sangaré, Ladysmith Black Mambazo',\n  'Música de Brasil': 'Os Paralamas do Sucesso, Legião Urbana, Caetano Veloso, Gilberto Gil, Jorge Ben Jor, Tim Maia, Ivete Sangalo, Daniela Mercury, Anitta, Ludmilla, Marisa Monte, Tribalistas, Sergio Mendes, Antônio Carlos Jobim, João Gilberto, Elis Regina, Michel Teló, Gusttavo Lima, Marília Mendonça, Jorge & Mateus, Xuxa, Kaoma, Skank, Titãs, Natiruts, Djavan, Rita Lee, Olodum',\n  'Francia, Italia y más Europa': 'Édith Piaf, Charles Aznavour, Stromae, Indila, Zaz, Alizée, GIMS, Françoise Hardy, Serge Gainsbourg, Jacques Brel, Vanessa Paradis, Umberto Tozzi, Al Bano & Romina Power, Domenico Modugno, Adriano Celentano, Ricchi e Poveri, Matia Bazar, Måneskin, Mahmood, Zucchero, Tiziano Ferro, Andrea Bocelli, Nena, Rammstein, Falco, Kraftwerk, O-Zone, t.A.T.u., Tarkan',\n};\nfor (const k in PACKS) PACKS[k] = PACKS[k].replace('Earth, Wind', 'Earth; Wind').split(', ').map(a => a.replace(';', ','));\n// Región de cada artista. Los estilos regionales mandan; en los demás vale la del estilo.\nconst REGIONES = { es: 'En español', en: 'En inglés', br: 'Brasil', eu: 'Europa (otros idiomas)', as: 'Asia', af: 'África' };\nconst REGION_ESTILO = { 'Reggae y ska': 'en', 'Punk': 'en', 'Metal': 'en', 'Hip hop internacional': 'en', 'R&B y soul': 'en', 'Los 60 y 70': 'en', 'Los 2000': 'en', 'Jazz y blues': 'en', 'K-pop y J-pop': 'as', 'Bollywood y más de Asia': 'as', 'Afrobeat y ritmos de África': 'af', 'Música de Brasil': 'br', 'Francia, Italia y más Europa': 'eu', 'Rock internacional': 'en', 'Los 80': 'en', 'Los 90': 'en', 'Pop internacional': 'en', 'Disco y clásicos bailables': 'en', 'Electrónica': 'en' };\nconst regionesDe = new Map([['Laura Pausini', ['es', 'eu']], ['Eros Ramazzotti', ['es', 'eu']], ['Raffaella Carrà', ['es', 'eu']], ['Modern Talking', ['en']]]);\n'Los Cafres, Nonpalidece, Dread Mar I, Gondwana, Kapanga, Karamelo Santo, Cultura Profética, Zona Ganjah, Resistencia Suburbana, Ska-P, Los Pericos, Attaque 77, 2 Minutos, Flema, Expulsados, Los Violadores, Cadena Perpetua, Árbol, Shaila, Smitten, Rata Blanca, Almafuerte, Hermética, Riff, V8, Mägo de Oz, Horcas, Malón, Carajo, Las Ketchup, Pappo, Memphis La Blusera, La Mississippi'.split(', ').forEach(a => regionesDe.set(a, ['es']));\nregionesDe.set('Shakira', ['es', 'en']); regionesDe.set('Jennifer Lopez', ['en', 'es']);\nfor (const pasada of [true, false]) for (const k in PACKS) {\n  const r = REGION_ESTILO[k] || 'es';\n  if (pasada === !['es', 'en'].includes(r)) for (const a of PACKS[k]) if (!regionesDe.has(a)) regionesDe.set(a, [r]);\n}\nconst mezclar = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };\nconst claveTitulo = t => t.toLowerCase().normalize('NFD').replace(/[^\\p{L}\\p{N}]/gu, '');\nasync function buscar(q, artista) {\n  let d;\n  try { d = await pedir(`/api/buscar?q=${encodeURIComponent(q)}${artista ? '&artista=1' : ''}`); }\n  catch {   // si Apple rechaza al servidor, se prueba desde este teléfono\n    try { d = await (await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=AR&media=music&entity=song&limit=40${artista ? '&attribute=artistTerm' : ''}`)).json(); }\n    catch { throw new Error('El buscador de música no respondió. Probá en un minuto o usá tus MP3.'); }\n  }\n  const vistos = new Set();\n  return (d.results || []).filter(x => x.previewUrl && !/karaoke|tribut|made famous|cover version|instrumental/i.test(`${x.trackName} ${x.artistName} ${x.collectionName}`))\n    .map(x => ({ id: 'i' + x.trackId, titulo: x.trackName.replace(/\\s*[([][^)\\]]*(remaster|vivo|live|version|versión|mono|stereo mix)[^)\\]]*[)\\]]/gi, '').replace(/\\s+-\\s+.*remaster.*$/i, '').trim(), artista: x.artistName, audio: x.previewUrl, tapa: (x.artworkUrl100 || '').replace('100x100', '300x300'), anio: +String(x.releaseDate || '').slice(0, 4) || 0, fama: x.fama ?? (artista ? 50 : 0), deId: x.artistId, genero: x.primaryGenreName || '' }))\n    .sort((x, y) => y.fama - x.fama)   // de cada tema queda la versión más conocida\n    .filter(x => { const k = claveTitulo(x.titulo + x.artista); return !vistos.has(k) && vistos.add(k); });\n}\nconst sumarLista = (l, catalogo, cantantes) => mandar('canciones', { canciones: l, sumar: true, catalogo, cantantes });\n// Todos los que cantan en una canción, incluidos los invitados del título. Los grupos con \"y\" o \"&\" en el nombre no se parten.\nconst SEPARA = /,|&|\\sfeat\\.?\\s|\\sft\\.?\\s|\\sx\\s|\\scon\\s|\\sy\\s/i;\nfunction cantantesDe(c, buscado) {\n  const inv = [...c.titulo.matchAll(/[([]\\s*(?:feat|ft|featuring|con|with|junto a)\\b\\.?\\s*([^)\\]]+)/gi)].flatMap(m => m[1].split(SEPARA));\n  return [...(claveTitulo(c.artista) === claveTitulo(buscado) ? [] : c.artista.split(SEPARA)), ...inv].map(x => x.trim()).filter(x => claveTitulo(x).length > 1);\n}\nconst ponerLista = l => mandar('canciones', { canciones: l });\nconst GRUPOS = [\n  ['Argentina', ['Rock nacional', 'Cumbia', 'Cuarteto', 'Trap y urbano argentino', 'Cumbia villera y RKT', 'Folklore', 'Indie argentino', 'Tango']],\n  ['Latinos', ['Reggaetón', 'Pop latino', 'Bachata', 'Salsa y merengue', 'Baladas y románticos', 'Rock en español', 'Mexicano y corridos', 'Boleros']],\n  ['Internacionales', ['Rock internacional', 'Pop internacional', 'Hip hop internacional', 'R&B y soul', 'Electrónica', 'Disco y clásicos bailables', 'Metal', 'Punk', 'Reggae y ska', 'Jazz y blues']],\n  ['Por época', ['Los 60 y 70', 'Los 80', 'Los 90', 'Los 2000']],\n  ['Del mundo y más', ['K-pop y J-pop', 'Bollywood y más de Asia', 'Afrobeat y ritmos de África', 'Música de Brasil', 'Francia, Italia y más Europa', 'Infantiles']],\n];\nconst elegidos = new Set((cargar('estilos') || []).filter(k => PACKS[k])), porArtista = new Map(), enLista = new Set(), claveDe = new Map();\nconst regiones = new Set((cargar('regiones') || []).filter(r => REGIONES[r]));\nconst todosLosEstilos = () => elegidos.size === Object.keys(PACKS).length;\n// Con todos los estilos marcados la región no se aplica. Sin ningún estilo, vale toda la región.\nfunction estilosFiltrados() {\n  const filtra = regiones.size && !todosLosEstilos(), claves = elegidos.size ? [...elegidos] : regiones.size ? Object.keys(PACKS) : [];\n  return claves.map(k => [k, filtra ? PACKS[k].filter(a => (regionesDe.get(a) || []).some(r => regiones.has(r))) : PACKS[k]]).filter(([, l]) => l.length);\n}\nlet cantidad = cargar('cantidad') || 20, avance = '';\n\n// Canciones ya jugadas en este dispositivo durante los últimos 30 días\nconst MES = 30 * 24 * 3600e3;\nconst oidas = Object.fromEntries(Object.entries(cargar('oidas') || {}).filter(([, t]) => Date.now() - t < MES));\nconst claveCancion = c => claveTitulo(c.titulo.replace(/[([][^)\\]]*[)\\]]/g, '').replace(/\\s-\\s.*$/, '') || c.titulo) + '|' + claveTitulo(c.artista.split(/,|&/)[0]);\n// Cuándo salió cada artista por última vez, para ir rotando\nconst artistasUsados = Object.fromEntries(Object.entries(cargar('artistas') || {}).filter(([, t]) => Date.now() - t < MES));\nconst cuandoSono = c => Math.max(oidas['#' + c.id] || 0, oidas[claveCancion(c)] || 0);\nfunction anotarOida(k) { oidas[k] = Date.now(); guardar('oidas', oidas); }\nfunction anotarRonda() {\n  if (est.modo !== 'lista' || !est.canciones[est.actual]) return;\n  if (est.fase === 'escuchar' && faseVista !== 'escuchar') anotarOida('#' + est.canciones[est.actual].id);\n  if (est.fase === 'revelada' && faseVista !== 'revelada' && est.cancion) anotarOida(claveCancion(est.cancion));\n}\n\n// Coincide el nombre entero o uno de los que figuran en una colaboración\nfunction esArtista(nombre, buscado) {\n  const b = claveTitulo(buscado);\n  return claveTitulo(nombre) === b || nombre.split(/,|&|\\sfeat\\.?\\s|\\sft\\.?\\s|\\sx\\s|\\scon\\s|\\sy\\s/i).some(p => claveTitulo(p) === b);\n}\n// Hay artistas distintos con el mismo nombre: se elige el que pega con el género y tiene más éxitos\nconst GENERO_ES = /latin|urban|tropical|salsa|bachata|cumbia|espa|folk|regional|mexic|ranchera|tango|balad|bolero|argent/i, GENERO_AJENO = /holiday|navid|christmas|spoken|comedy|humor|audiolib|fitness/i;\nfunction sinHomonimos(l, a) {\n  const exactos = l.filter(x => x.deId && claveTitulo(x.artista) === claveTitulo(a)), grupos = new Map();\n  exactos.forEach(x => grupos.set(x.deId, [...(grupos.get(x.deId) || []), x]));\n  if (grupos.size < 2) return l;\n  const enEs = (regionesDe.get(a) || ['es']).includes('es');\n  const nota = g => g.slice(0, 15).reduce((n, x) => n + x.fama, 0) * (enEs ? .3 + g.filter(x => GENERO_ES.test(x.genero)).length / g.length : .3 + g.filter(x => !GENERO_ES.test(x.genero)).length / g.length);\n  const mejor = [...grupos].sort((x, y) => nota(y[1]) - nota(x[1]))[0][0];\n  return l.filter(x => x.deId === mejor);\n}\nasync function temasDe(a) {\n  if (!porArtista.has(a)) {\n    const r = await buscar(a, true), b = claveTitulo(a), vistos = new Set();\n    let l = r.filter(x => esArtista(x.artista, a));\n    if (!l.length && b.length > 7) l = r.filter(x => claveTitulo(x.artista).includes(b));\n    l = sinHomonimos(l.filter(x => !GENERO_AJENO.test(x.genero)), a);\n    porArtista.set(a, l.filter(x => { const k = claveCancion(x); return !vistos.has(k) && vistos.add(k); }).slice(0, 25));   // ordenados del más al menos conocido\n  }\n  return porArtista.get(a);\n}\n// Tres opciones parecidas a una canción: otra del mismo artista y dos de otro artista del mismo estilo.\n// Quedan dos y dos, así saber quién canta no alcanza y ningún artista repetido delata la buena.\nfunction senuelosPara(c, a, estiloDe) {\n  const cerca = l => mezclar(l).sort((x, y) => (c.anio && x.anio ? Math.abs(x.anio - c.anio) : 50) - (c.anio && y.anio ? Math.abs(y.anio - c.anio) : 50));\n  const clave = claveTitulo(c.titulo), sirve = x => claveTitulo(x.titulo) !== clave;\n  const alguna = (l, n) => mezclar(cerca(l).slice(0, n * 3)).slice(0, n);   // de las más cercanas en año\n  const propias = alguna((porArtista.get(a) || []).filter(sirve), 1);\n  const otros = mezclar([...estiloDe.keys()].filter(x => x !== a && (porArtista.get(x) || []).some(sirve)));\n  const mismos = otros.filter(x => estiloDe.get(x) === estiloDe.get(a)), grupo = mismos.length ? mismos : otros;\n  const pareja = grupo.map(x => alguna(porArtista.get(x).filter(sirve), 2)).find(l => l.length === 2);\n  const l = propias.length && pareja ? [...propias, ...pareja] : [...grupo, ...otros].map(x => alguna(porArtista.get(x).filter(sirve), 1)[0]).filter((x, i, t) => t.indexOf(x) === i).slice(0, 3);\n  return l.map(({ titulo, artista }) => ({ titulo, artista }));\n}\n// Cuánto se escucha cada estilo en Argentina: los de más peso salen más seguido cuando se eligen varios\nconst PESO = { 'Bachata': 2, 'Cumbia villera y RKT': 2, 'Los 2000': 1.5, 'Salsa y merengue': 1.2, 'Mexicano y corridos': .7, 'Boleros': .5, 'Tango': .6, 'R&B y soul': .7, 'Jazz y blues': .3, 'Infantiles': .4, 'Reggaetón': 3, 'Trap y urbano argentino': 3, 'Rock nacional': 3, 'Cumbia': 3, 'Cuarteto': 2.5, 'Pop latino': 2, 'Rock internacional': 2, 'Pop internacional': 2, 'Los 80': 1.5, 'Los 90': 1.5, 'Rock en español': 1.5, 'Baladas y románticos': 1.5, 'Folklore': 1.5, 'K-pop y J-pop': .5, 'Música de Brasil': .5, 'Francia, Italia y más Europa': .4, 'Afrobeat y ritmos de África': .3, 'Bollywood y más de Asia': .2 };\n// Mezcla en la que lo de más peso tiende a quedar adelante\nconst mezclarCon = (l, peso) => l.map((x, i) => [Math.random() ** (1 / peso(x, i)), x]).sort((a, b) => b[0] - a[0]).map(x => x[1]);\nconst DESCANSO = 2 * 24 * 3600e3, CONOCIDAS = 10;\n// Primero los más conocidos del estilo; los que salieron hace menos de dos días esperan\nfunction ordenarArtistas(l) {\n  const hace = a => Date.now() - (artistasUsados[a] || 0), largo = l.length;\n  const m = mezclarCon(l, (a, i) => i < largo / 3 ? 1 : i < largo * 2 / 3 ? .6 : .35);\n  return [...m.filter(a => hace(a) > DESCANSO), ...m.filter(a => hace(a) <= DESCANSO).sort((a, b) => hace(b) - hace(a))];\n}\n// La lista sigue a los estilos elegidos: lo cargado de otros se va\nfunction sacarNoElegidos() {\n  if (!elegidos.size) return;\n  const van = est.canciones.filter(c => c.estilo && !elegidos.has(c.estilo));\n  if (!van.length) return;\n  van.forEach(c => enLista.delete(claveDe.get(c.id)));\n  mandar('soloEstilos', { estilos: [...elegidos] }).then(ok => ok && aviso(van.length === 1 ? 'Saqué 1 canción de un estilo que ya no está elegido' : `Saqué ${van.length} canciones de estilos que ya no están elegidos`));\n}\nconst resumenLista = () => { const n = new Map(); est.canciones.forEach(c => { const k = c.estilo || 'Elegidas a mano'; n.set(k, (n.get(k) || 0) + 1); }); return [...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '); };\nasync function sumarEstilos() {\n  const posibles = new Map(estilosFiltrados());\n  if (cargando || !posibles.size) return;\n  cargando = true;\n  if (!est.canciones.length) enLista.clear();\n  const quiero = Math.min(cantidad, 200 - est.canciones.length), ids = new Set(est.canciones.map(c => c.id));\n  // Tantos artistas como canciones, repartidos entre los estilos. Hasta 20 búsquedas nuevas, por el límite de Apple;\n  // los que ya se buscaron no cuentan. Van primero los que hace más que no salen.\n  const BUSQUEDAS = 20, cuantos = Math.min(BUSQUEDAS, Math.max(5, quiero));\n  // Con opciones parecidas van menos estilos por tanda, con al menos dos artistas de cada uno\n  const pesoDe = k => PESO[k] || 1, dePares = est.auto && est.conOpciones && est.parecidas;\n  const estilos = mezclarCon([...posibles.keys()], pesoDe).slice(0, dePares ? Math.floor(cuantos / 2) : undefined);\n  const filas = estilos.map(k => ordenarArtistas(posibles.get(k))), candidatos = [], artistas = [], estiloDe = new Map(), artistaDe = new Map();\n  const anotarArtista = (a, n) => { if (a && !candidatos.includes(a)) { candidatos.push(a); estiloDe.set(a, estilos[n]); } };\n  if (dePares) for (let i = 0; filas.some(f => i < f.length); i++) filas.forEach((f, n) => anotarArtista(f[i], n));\n  else for (const quedan = filas.map(f => [...f]); quedan.some(f => f.length);) {   // se sortea el estilo según su peso\n    const pesos = quedan.map((f, n) => f.length ? pesoDe(estilos[n]) : 0);\n    let x = Math.random() * pesos.reduce((a, b) => a + b, 0), n = pesos.findIndex(p => p && (x -= p) <= 0);\n    if (n < 0) n = quedan.findIndex(f => f.length);\n    anotarArtista(quedan[n].shift(), n);\n  }\n  const nuevas = [], pozos = [], repetidas = [];\n  let sig = 0, buscados = 0, falla;\n  const sumar = c => { const k = claveCancion(c); if (ids.has(c.id) || enLista.has(k)) return false; ids.add(c.id); enLista.add(k); nuevas.push(c); return true; };\n  const tarea = async () => {\n    while (sig < candidatos.length && artistas.length < quiero) {\n      const a = candidatos[sig++];\n      if (!porArtista.has(a) && ++buscados > BUSQUEDAS) continue;\n      artistas.push(a);\n      try {\n        const l = await temasDe(a); l.forEach(c => artistaDe.set(c.id, a));\n        const libres = l.filter(c => !cuandoSono(c)), conocidas = l.slice(0, CONOCIDAS);\n        // Se saca del final: primero las conocidas, y entre ellas más seguido las más escuchadas\n        const frescas = [...libres.filter(c => !conocidas.includes(c)).slice(0, 5).reverse(), ...mezclarCon(libres.filter(c => conocidas.includes(c)), (c, i) => .82 ** i).reverse()];\n        if (libres.some(c => conocidas.includes(c))) pozos.push(frescas); else artistas.splice(artistas.indexOf(a), 1);   // sin nada nuevo: que entre otro\n        repetidas.push(...l.filter(cuandoSono));\n      } catch (e) { falla = e; artistas.splice(artistas.indexOf(a), 1); }\n      avance = `Buscando… ${pozos.length} artistas`; pintar();\n    }\n  };\n  avance = 'Buscando…'; pintar();\n  await Promise.all([tarea(), tarea(), tarea()]);\n  // De a una por artista. Recién cuando todos pusieron una se pasa a la segunda.\n  for (let hubo = true; hubo && nuevas.length < quiero;) {\n    hubo = false;\n    for (const pozo of mezclar(pozos)) while (nuevas.length < quiero && pozo.length) if (sumar(pozo.pop())) { hubo = true; break; }\n  }\n  const nuevasSinRepetir = nuevas.length;\n  for (const c of repetidas.sort((a, b) => cuandoSono(a) - cuandoSono(b))) if (nuevas.length < quiero) sumar(c);\n  cargando = false; avance = '';\n  if (!nuevas.length) { pintar(); return aviso(quiero < 1 ? 'La lista está llena.' : falla?.message || 'No encontré canciones.'); }\n  const rep = nuevas.length - nuevasSinRepetir, distintos = new Set(nuevas.map(c => artistaDe.get(c.id)));\n  distintos.forEach(a => { artistasUsados[a] = Date.now(); }); guardar('artistas', artistasUsados);\n  nuevas.forEach((c, i) => { nuevas[i] = { ...c, estilo: estiloDe.get(artistaDe.get(c.id)) }; claveDe.set(c.id, claveCancion(c)); });\n  if (est.auto) nuevas.forEach((c, i) => { nuevas[i] = { ...c, alias: [artistaDe.get(c.id), ...(APODOS[artistaDe.get(c.id)] || [])].join('|'), senuelos: senuelosPara(c, artistaDe.get(c.id), estiloDe) }; });\n  const catalogo = est.auto ? artistas.flatMap(a => (porArtista.get(a) || []).map(c => c.titulo)).slice(0, 1000) : undefined;\n  const cantantes = est.auto ? [...new Set(artistas.flatMap(a => (porArtista.get(a) || []).flatMap(c => cantantesDe(c, a))))].slice(0, 1500) : undefined;\n  if (await sumarLista(nuevas, catalogo, cantantes)) aviso(`Agregué ${nuevas.length} canciones de ${distintos.size === 1 ? '1 artista' : `${distintos.size} artistas`}${rep ? `, ${rep} ya jugadas este mes` : ''}`);\n}\nasync function sumarMp3(archivos) {\n  const l = [...archivos].filter(f => f.type.startsWith('audio/') || /\\.(mp3|m4a|wav|ogg|aac)$/i.test(f.name)).map(f => {\n    const id = 'm' + Math.random().toString(36).slice(2); locales.set(id, URL.createObjectURL(f));\n    const n = f.name.replace(/\\.[^.]+$/, '').replace(/_/g, ' '), p = n.split(/\\s+-\\s+/);\n    return p.length > 1 ? { id, artista: p[0], titulo: p.slice(1).join(' - ') } : { id, titulo: n, artista: '' };\n  });\n  if (l.length) ponerLista([...est.canciones, ...l]);\n}\nasync function sonar(i) {\n  const c = est.canciones[i]; if (est.modo !== 'lista' || !c) return;\n  const src = c.audio || locales.get(c.id);\n  if (!src) return aviso('Ese MP3 se perdió al recargar la página. Pasá a la siguiente.');\n  clearTimeout(finMusica); audio.src = src; audio.currentTime = 0;\n  try { await audio.play(); } catch (e) { if (e.name !== 'AbortError') aviso('No pude reproducir esta canción. Tocá play o pasá a la siguiente.'); }\n}\n// Modo \"juegan todos\": el sonido sigue al estado que manda el servidor\nfunction hacerWav(segundos, onda) {\n  const hz = 22050, n = Math.round(hz * segundos), d = new DataView(new ArrayBuffer(44 + n * 2)), t = (o, x) => [...x].forEach((c, k) => d.setUint8(o + k, c.charCodeAt(0)));\n  t(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); t(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);\n  d.setUint32(24, hz, true); d.setUint32(28, hz * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); t(36, 'data'); d.setUint32(40, n * 2, true);\n  for (let k = 0; k < n; k++) d.setInt16(44 + k * 2, onda(k / hz) * 32767, true);\n  return URL.createObjectURL(new Blob([d.buffer], { type: 'audio/wav' }));\n}\nconst SILENCIO = hacerWav(.2, () => 0);\nconst TIMBRE = hacerWav(.7, t => Math.sin(6.283 * (t < .25 ? 660 : 880) * t) * .4 * Math.exp(-4 * (t % .25)));\nlet rondaSonada = 0;\nfunction sonidoAuto() {\n  if (!est.auto || est.enTodos || est.fase === faseVista) return;\n  if (est.fase === 'escuchar' && rondaSonada !== est.ronda) { rondaSonada = est.ronda; sonar(est.actual); }\n  else if (est.fase === 'escuchar') seguirMusica();\n  else if (est.fase === 'revelada' && !audio.ended && faseVista) audio.play().catch(() => {});\n}\nconst saltarSola = () => { if (yo?.rol === 'anfitrion' && est?.auto && !est.enTodos && est.fase === 'escuchar' && rondaSonada === est.ronda) mandar('revelar'); };\naudio.addEventListener('ended', () => { if (est && rondaSonada === est.ronda) musicaTerminada(); }); audio.addEventListener('error', saltarSola);\n// Con pulsador, Terminar va al final de la página y, mientras alguien responde, arriba no queda ningún control\nfunction pintarControles(caja, abajo) {\n  const f = est.fase;\n  if (abajo) abajo.innerHTML = f === 'final' ? '' : `${f === 'respuesta' && !est.conOpciones ? '<button class=\"leve\" data-h=\"revelar\">Saltar esta canción</button> ' : ''}<button class=\"leve\" data-h=\"terminar\">${Date.now() < terminarHasta ? '¿Seguro? Tocá otra vez para terminar' : 'Terminar la partida'}</button>`;\n  caja.innerHTML = f === 'final' ? '<button class=\"fuerte crece\" data-h=\"otra\">Jugar otra vez</button><button class=\"leve\" data-h=\"cerrar\">Cerrar la sala</button>'\n    : `${f === 'escuchar' ? '<button class=\"crece\" data-h=\"play\" id=\"play\"></button><button class=\"crece\" data-h=\"revelar\">Saltar</button>' : ''}${!abajo && f === 'respuesta' && !est.conOpciones ? '<button class=\"crece\" data-h=\"revelar\">Saltar</button>' : ''}${f === 'revelada' ? `<button class=\"crece\" data-h=\"ronda\">${est.llego ? 'Ver la tabla final' : 'Seguir'}</button>` : ''}${abajo ? '' : `<button class=\"crece\" data-h=\"terminar\">${Date.now() < terminarHasta ? '¿Seguro? Tocá otra vez' : 'Terminar'}</button>`}`;\n  caja.querySelectorAll('button:not(.leve):not(.fuerte)').forEach(b => b.style.color = 'var(--tinta)');\n  botonPlay();\n}\nlet terminarHasta = 0;\nfunction control(h) {\n  // Como quedó cerca del pulsador, terminar pide un segundo toque\n  if (h === 'terminar' && Date.now() > terminarHasta) { terminarHasta = Date.now() + 3000; pintar(); setTimeout(pintar, 3050); return; }\n  terminarHasta = 0;\n  if (h === 'play' && est.enTodos) mandar('repetir');\n  else if (h === 'play') audio.paused ? (rondaSonada === est.ronda && audio.src ? tocarMusica().catch(() => aviso('No pude reproducir.')) : (rondaSonada = est.ronda, sonar(est.actual))) : audio.pause();\n  else if (h === 'cerrar') salir();\n  else mandar(h);\n}\nasync function ronda() {\n  prenderEfectos();\n  if (est.auto || est.enTodos) { espiar = false; rondaSonada = 0; audio.src = SILENCIO; audio.play().catch(() => {}); return mandar('ronda'); }   // habilita el sonido con el toque\n  const i = est.actual + 1; espiar = false;\n  const p = sonar(i);       // dentro del toque, para que el celular permita el sonido\n  if (!await mandar('ronda')) audio.pause();\n  await p;\n}\nconst jugadoresHtml = editar => est.jugadores.length ? `<ul class=\"lista\">${(editar === 'sala' ? [...est.jugadores].sort((a, b) => String(a.equipo).localeCompare(String(b.equipo))) : tabla()).map(j => `<li class=\"${j.conectado === false ? 'off' : ''}\"><span class=\"punto\" style=\"background:${j.color}\"></span><span class=\"t\">${esc(j.nombre)}${j.conectado === false ? ' (sin señal)' : ''}${estadoSonido(j)}${j.bloqueado ? (enEquipos() ? ' (erraron)' : ' (erró)') : ''}${marcas(j)}${detalle(j)}</span>${editar === 'puntos' ? `<button data-p=\"${j.id}\" data-d=\"-1\" aria-label=\"Restar un punto a ${esc(j.nombre)}\">−</button>` : ''}<span class=\"num\">${editar === 'sala' ? '' : j.puntos}</span>${editar === 'puntos' ? `<button data-p=\"${j.id}\" data-d=\"1\" aria-label=\"Sumar un punto a ${esc(j.nombre)}\">+</button>` : ''}${editar === 'sala' && enEquipos() ? `<button data-m=\"${j.id}\" aria-label=\"Cambiar de equipo a ${esc(j.nombre)}\">Mover</button>` : ''}${editar === 'sala' ? `<button data-e=\"${j.id}\">Sacar</button>` : ''}</li>`).join('')}</ul>` : '<p>Todavía no entró nadie.</p>';\n\napp.onclick = e => {\n      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;\n      if (d.k) {\n        if (d.k === '*') { const todos = elegidos.size === Object.keys(PACKS).length; elegidos.clear(); if (!todos) Object.keys(PACKS).forEach(k => elegidos.add(k)); }\n        else if (!elegidos.delete(d.k)) elegidos.add(d.k);\n        guardar('estilos', [...elegidos]); sacarNoElegidos(); pintar();\n      }\n      if (d.comp) compartirTabla(); if (d.mez) mandar('mezclar');\n      if (d.x2) { navigator.vibrate?.(30); pedir('/api/comodin', { sala: yo.sala, token: miToken() }).catch(x => aviso(x.message)); }\n      if (d.r) { if (d.r === '*') regiones.clear(); else if (!regiones.delete(d.r)) regiones.add(d.r); guardar('regiones', [...regiones]); pintar(); }\n      if (d.cant) { cantidad = +d.cant; guardar('cantidad', cantidad); pintar(); }\n      if (d.e) mandar('echar', { id: d.e }); if (d.h) control(d.h); if (d.au) mandar('opciones', { auto: d.au === '1' });\n      if (d.sug !== undefined) { const c = $('#e-' + b.parentNode.dataset.para); c.value = d.sug; b.parentNode.innerHTML = ''; pedidoSug++; const otro = [...app.querySelectorAll('#fEscribe input')].find(x => !x.value); if (otro) otro.focus(); }\n      if (d.son) sonarYa(); if (d.fila) { pulsado = 0; pedir('/api/fila', { sala: yo.sala, token: miToken() }).catch(x => aviso(x.message)); } if (d.prueba) probarSonido();\n      if (d.mudo) { mudo = !mudo; guardar('mudo', mudo); audio.muted = mudo; avisarSonido(mudo ? 'mudo' : 'listo'); pintar(); }\n      if (d.todos) mandar('opciones', { enTodos: d.todos === '1' });\n      if (d.dif) mandar('opciones', { parecidas: d.dif === '1' });\n      if (d.op) mandar('opciones', { conOpciones: d.op === '1', escribir: d.op === '2' });\n      if (d.o) { const l = app.querySelectorAll('[data-o]'); l.forEach(x => x.disabled = true); pedir('/api/responder', { sala: yo.sala, token: miToken(), opcion: +d.o }).catch(x => { aviso(x.message); l.forEach(y => y.disabled = false); }); }\n      if (d.c) pedir('/api/corregir', { sala: yo.sala, token: miToken(), ...(d.c === 'ver' ? {} : { parte: d.c }) }).catch(x => aviso(x.message));\n      if (d.m) mandar('mover', { id: d.m }); if (d.n) mandar('opciones', { equipos: +d.n });\n      if (d.eq) pedir('/api/equipo', { sala: yo.sala, token: yo.token, equipo: d.eq }).catch(x => aviso(x.message));\n      if (d.v) mandar('valor', { cual: d.v, delta: +d.d });\n      if (d.p) mandar('puntaje', { id: d.p, delta: +d.d });\n      if (d.q) ponerLista(est.canciones.filter(c => c.id !== d.q));\n      if (d.a) { const c = resultados.find(x => x.id === d.a); if (c) ponerLista([...est.canciones, c]); }\n    };\n\nfunction pintarSala() {\n  if (!$('#hSala')) {\n    const url = `${origen}/#${est.sala}`;\n    app.innerHTML = `<div class=\"dos\" id=\"hSala\"><section class=\"panel centro\"><h2>Escaneá para entrar</h2>\n        <img id=\"qr\" alt=\"Código QR para entrar a la sala\" style=\"width:min(60vw,240px);margin:auto\" src=\"/qr.svg?u=${encodeURIComponent(url)}\"><div class=\"codigo\">${esc(est.sala)}</div><p class=\"chico\" id=\"url\" style=\"overflow-wrap:anywhere\">${esc(url)}</p></section>\n      <section class=\"panel\"><div class=\"fila modo\" role=\"group\" aria-label=\"Modo de juego\">${[['0', 'Individual'], ['2', '2 equipos'], ['3', '3'], ['4', '4']].map(([n, t]) => `<button data-n=\"${n}\"${+n > 2 ? ` aria-label=\"${n} equipos\"` : ''}>${t}</button>`).join('')}</div><h2 id=\"hN\"></h2><div id=\"hJ\"></div><button id=\"bMez\" data-mez=\"1\" style=\"background:#f1e4c6\">Mezclar los equipos</button></section></div>\n      <section class=\"panel\"><h2>Cómo se juega</h2>\n        <div class=\"fila modo\" role=\"group\" aria-label=\"Quién juega\"><button data-au=\"0\">Con anfitrión</button><button data-au=\"1\">Juegan todos</button></div><div class=\"fila modo\" id=\"hOp\" role=\"group\" aria-label=\"Cómo se responde\"><button data-op=\"0\">En voz alta</button><button data-op=\"1\">Con 4 opciones</button><button data-op=\"2\">Escribiendo</button></div><div class=\"fila modo\" id=\"hDif\" role=\"group\" aria-label=\"Cómo son las opciones\"><button data-dif=\"1\">Parecidas</button><button data-dif=\"0\">Al azar</button></div><p id=\"hExp\"></p>\n        <form id=\"fYo\" class=\"fila\"><label for=\"miNombre\" class=\"crece\">Tu nombre, para jugar vos también<input type=\"text\" id=\"miNombre\" maxlength=\"14\" value=\"${esc(cargar('nombre') || '')}\"></label><button class=\"fuerte\" style=\"align-self:end\">Sumarme</button></form></section>\n      <section class=\"panel\"><h2>La música</h2>\n        <label class=\"fila\" id=\"hLib\"><input type=\"checkbox\" id=\"libre\" style=\"width:24px;height:24px\"><span class=\"crece\">Pongo la música yo, por ejemplo con Spotify. Uso solo los pulsadores.</span></label>\n        <div id=\"hMus\" style=\"display:grid;gap:14px\"><p>¿Dónde suena?</p><div class=\"fila modo\" role=\"group\" aria-label=\"Dónde suena\"><button data-todos=\"0\">Solo acá</button><button data-todos=\"1\">En el de cada uno</button></div><p class=\"chico\" id=\"tSon\"></p><p>Elegí uno o más estilos:</p><div class=\"fila modo estilos\"><button data-k=\"*\">Todos</button></div>${GRUPOS.map(([t, l]) => `<div><p class=\"chico\" style=\"margin-bottom:6px\"><b>${t}</b></p><div class=\"fila modo estilos\">${l.map(k => `<button data-k=\"${esc(k)}\">${esc(k)}</button>`).join('')}</div></div>`).join('')}\n          <p>¿De qué región o idioma?</p><div class=\"fila modo regiones\" role=\"group\" aria-label=\"Región\"><button data-r=\"*\">Cualquiera</button>${Object.entries(REGIONES).map(([k, t]) => `<button data-r=\"${k}\">${t}</button>`).join('')}</div><p class=\"chico\" id=\"tReg\"></p>\n          <p>¿Cuántas canciones?</p><div class=\"fila modo\" role=\"group\" aria-label=\"Cantidad de canciones\">${[10, 20, 30, 50].map(n => `<button data-cant=\"${n}\">${n}</button>`).join('')}</div>\n          <button class=\"fuerte\" id=\"sumar\"></button>\n          <div class=\"fila chico\" id=\"hOid\"><span class=\"crece\" id=\"tOid\"></span><button class=\"leve\" id=\"olvidar\">Olvidarlas</button></div>\n          <form id=\"fB\" class=\"fila\"><label for=\"q\" class=\"crece\">O buscá una canción o artista<input type=\"search\" id=\"q\"></label><button class=\"fuerte\" style=\"align-self:end\">Buscar</button></form><ul class=\"lista\" id=\"hR\"></ul>\n          <label for=\"mp3\" id=\"hMp3\">O usá MP3 de este dispositivo (nombre: Artista - Canción)<input type=\"file\" id=\"mp3\" accept=\"audio/*\" multiple></label>\n          <div class=\"fila\"><h2 class=\"crece\" id=\"hC\"></h2><button class=\"leve\" id=\"verL\"></button><button class=\"leve\" id=\"vaciar\">Vaciar</button></div><p class=\"chico\" id=\"tRes\"></p><ul class=\"lista\" id=\"hL\" hidden></ul></div>\n      </section><section class=\"panel\"><h2>Puntaje</h2><ul class=\"lista valores\">${[['una', 'Acierta la canción o el artista', 'Suma'], ['dos', 'Acierta las dos', 'Suma'], ['mal', 'Se equivoca', 'Resta'], ['segundos', 'Segundos de música', 'Lo que suena cada canción. Después hay 5 segundos más para pulsar'], ['meta', 'Puntos para ganar', '0 es sin límite: se juegan todas las canciones']].map(([k, t, v]) => `<li><label class=\"t\" for=\"v-${k}\" style=\"display:block\"><span id=\"t-${k}\">${t}</span><br><span class=\"chico\" style=\"font-weight:500\">${v}</span></label><button data-v=\"${k}\" data-d=\"-1\" aria-label=\"Bajar: ${t}\">−</button><input type=\"number\" inputmode=\"numeric\" id=\"v-${k}\" min=\"${{ mal: 0, meta: 0, segundos: 3 }[k] ?? 1}\" max=\"${{ meta: 1000, segundos: 30 }[k] || 100}\"><button data-v=\"${k}\" data-d=\"1\" aria-label=\"Subir: ${t}\">+</button></li>`).join('')}</ul></section>\n      <section class=\"panel\"><h2>Extras</h2>${[['comodin', 'Comodín x2', 'Uno por partida. Duplica lo que se gana y lo que se pierde; si errar no resta, se arriesga lo que vale un acierto.'], ['racha', 'Premio por racha', 'Desde la tercera canción seguida, cada acierto suma 1 extra.'], ['doble', 'La última vale doble', 'Para que nadie se relaje.'], ['charla', 'Charla', 'Mensajes y frases rápidas entre todos o por equipo.'], ['sonidos', 'Efectos de sonido', 'Una bocina distinta por jugador, en este dispositivo.']].map(([k, t, x]) => `<label class=\"fila\"><input type=\"checkbox\" id=\"x-${k}\" style=\"width:24px;height:24px\"><span class=\"crece\">${t}<br><span class=\"chico\" style=\"font-weight:500\">${x}</span></span></label>`).join('')}</section>\n      <button class=\"fuerte\" id=\"emp\" style=\"min-height:64px;font-size:22px\">Empezar</button><button class=\"leve\" id=\"cerrar\">Cerrar la sala</button>`;\n    $('#libre').onchange = e => mandar('opciones', { modo: e.target.checked ? 'libre' : 'lista' });\n    $('#fYo').onsubmit = async e => {\n      e.preventDefault(); const nombre = $('#miNombre').value.trim();\n      try { const r = await pedir('/api/entrar', { sala: yo.sala, nombre }); yo.jug = r.token; guardar('pulsador', yo); guardar('nombre', nombre); mandar('jugar', { token: r.token }); } catch (x) { aviso(x.message); }\n    };\n    for (const k of ['una', 'dos', 'mal', 'segundos', 'meta']) $('#v-' + k).onchange = e => { const t = e.target; if (t.value === '') t.value = est.valores[k]; else mandar('valor', { cual: k, valor: +t.value }).then(() => { t.value = est.valores[k]; }); };\n    $('#mp3').onchange = e => { sumarMp3(e.target.files); e.target.value = ''; };\n    $('#fB').onsubmit = async e => { e.preventDefault(); const q = $('#q').value.trim(); if (!q) return; try { resultados = (await buscar(q)).slice(0, 15); if (!resultados.length) aviso('No encontré nada con eso.'); pintar(); } catch (x) { aviso(x.message); } };\n    $('#verL').onclick = () => { $('#hL').hidden = !$('#hL').hidden; pintar(); };\n    for (const k of ['comodin', 'racha', 'doble', 'charla']) $('#x-' + k).onchange = e => mandar('opciones', { extras: { [k]: e.target.checked } });\n    $('#x-sonidos').onchange = e => { conSonidos = e.target.checked; guardar('sonidos', conSonidos); };\n    $('#sumar').onclick = sumarEstilos;\n    $('#olvidar').onclick = () => { for (const k in oidas) delete oidas[k]; guardar('oidas', null); pintar(); aviso('Listo, pueden volver a salir todas'); };\n    $('#vaciar').onclick = () => { enLista.clear(); ponerLista([]); };\n    $('#emp').onclick = ronda; $('#cerrar').onclick = () => salir();\n  }\n  const n = est.jugadores.length, c = est.canciones.length, libre = est.modo === 'libre';\n  for (const k in est.extras) $('#x-' + k).checked = est.extras[k];\n  $('#x-sonidos').checked = conSonidos; $('#bMez').hidden = !enEquipos() || n < 2;\n  $('#hN').textContent = n === 1 ? '1 jugador' : `${n} jugadores`; $('#hJ').innerHTML = jugadoresHtml('sala');\n  app.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === est.equipos.length));\n  const vacio = est.equipos.find(e => !miembros(e).length);\n  $('#libre').checked = libre; for (const k in est.valores) if (document.activeElement !== $('#v-' + k)) $('#v-' + k).value = est.valores[k]; $('#hMus').hidden = libre;\n  $('#hC').textContent = c === 1 ? '1 canción en la lista' : `${c} canciones en la lista`;\n  const auto = est.auto, nEst = Object.keys(PACKS).length, nOid = Object.keys(oidas).filter(k => k[0] === '#').length;\n  app.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === '*' ? elegidos.size === nEst : elegidos.has(b.dataset.k)));\n  app.querySelectorAll('[data-cant]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.cant === cantidad));\n  const artistasPosibles = new Set(estilosFiltrados().flatMap(([, l]) => l)).size, sinFiltro = todosLosEstilos(), algo = elegidos.size || regiones.size;\n  app.querySelectorAll('[data-r]').forEach(b => { b.disabled = sinFiltro; b.setAttribute('aria-pressed', sinFiltro || !regiones.size ? b.dataset.r === '*' : regiones.has(b.dataset.r)); });\n  $('#tReg').textContent = sinFiltro ? 'Con todos los estilos marcados, la región no se aplica.' : !algo ? 'Podés elegir solo la región y entran todos sus artistas.' : artistasPosibles ? `Hay ${cuantos(artistasPosibles, 'artista', 'artistas')} para elegir.` : 'No hay artistas con esa combinación. Cambiá el estilo o la región.';\n  $('#sumar').disabled = cargando || !artistasPosibles;\n  $('#sumar').textContent = avance || (artistasPosibles ? `Sumar ${cantidad} canciones al azar` : algo ? 'No hay artistas con esa combinación' : 'Elegí al menos un estilo o una región');\n  $('#tRes').textContent = resumenLista(); $('#tRes').hidden = !est.canciones.length;\n  $('#hOid').hidden = !nOid;\n  $('#tOid').textContent = `${nOid === 1 ? 'Evito 1 canción ya jugada' : `Evito ${nOid} canciones ya jugadas`} en los últimos 30 días.`;\n  app.querySelectorAll('[data-au]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.au === '1') === auto));\n  const conOp = auto && est.conOpciones, minimo = conOp ? 4 : 1;\n  app.querySelectorAll('[data-op]').forEach(b => b.setAttribute('aria-pressed', b.dataset.op === (est.escribir ? '2' : est.conOpciones ? '1' : '0')));\n  app.querySelectorAll('[data-todos]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.todos === '1') === est.enTodos));\n  $('#tSon').textContent = est.enTodos ? `Cada uno lo escucha en su celular o su compu, todos a la vez. Sirve para jugar a distancia.${auto ? '' : ' Los MP3 propios suenan solo acá.'}` : 'La música sale de este dispositivo. Para cuando están todos juntos.';\n  $('#hOp').hidden = !auto; $('#hDif').hidden = !conOp;\n  app.querySelectorAll('[data-dif]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.dif === '1') === est.parecidas));\n  $('#v-dos').closest('li').hidden = conOp; $('#t-una').textContent = conOp ? 'Elige la correcta' : 'Acierta la canción o el artista';\n  $('#hExp').textContent = auto ? (conOp ? 'La app elige las canciones sin mostrarlas. El que pulsa primero tiene 10 segundos para elegir entre cuatro opciones en su celular y la app corrige sola. ' + (est.parecidas ? 'Las opciones se parecen: mismo estilo, época cercana y artistas repetidos.' : 'Las opciones salen al azar de la lista.') : est.escribir ? 'La app elige las canciones sin mostrarlas. El que pulsa primero tiene 30 segundos para escribir la canción, el artista o las dos cosas. Al poner algunas letras salen sugerencias, y vale aunque tenga algún error de tipeo.' : 'La app elige las canciones sin mostrarlas. El que pulsa primero responde en voz alta, después ve la canción y el autor en su celular y marca si acertó.') : 'Vos ponés la música y decidís si la respuesta está bien. No jugás.';\n  $('#fYo').hidden = !auto || !!est.yo;\n  for (const id of ['#hLib', '#fB', '#hR', '#hMp3']) $(id).hidden = auto;\n  if (auto) { $('#hL').hidden = true; resultados = []; }\n  $('#verL').textContent = $('#hL').hidden ? 'Ver lista' : 'Ocultar'; $('#verL').hidden = !c || auto; $('#vaciar').hidden = !c;\n  const ya = new Set(est.canciones.map(x => x.id));\n  const item = (x, b) => `<li>${x.tapa ? `<img src=\"${esc(x.tapa)}\" alt=\"\" loading=\"lazy\">` : ''}<span class=\"t\"><b>${esc(x.titulo)}</b><br>${esc(x.artista)}</span>${b}</li>`;\n  $('#hR').innerHTML = resultados.map(x => item(x, ya.has(x.id) ? '<span>Agregada</span>' : `<button data-a=\"${esc(x.id)}\">Agregar</button>`)).join('');\n  $('#hL').innerHTML = auto ? '' : est.canciones.map(x => item(x, `<button data-q=\"${esc(x.id)}\">Quitar</button>`)).join('');\n  $('#emp').disabled = !n || !!vacio || (auto && n < 2) || (!libre && c < minimo);\n  $('#emp').textContent = !n ? 'Esperando jugadores' : vacio ? `Falta gente en ${vacio.nombre}` : auto && n < 2 ? 'Hace falta otro jugador' : !libre && c < minimo ? (c ? 'Faltan canciones, sumá un estilo' : 'Elegí la música para empezar') : 'Empezar';\n}\n\n// Dispositivo que solo pone el sonido (una compu o la tele) en \"juegan todos\"\nfunction pintarParlante(t) {\n  const f = est.fase, c = est.cancion, o = tabla(), g = o.filter(j => j.puntos === o[0].puntos);\n  const izq = f === 'respuesta' ? `<div class=\"turno\" style=\"background:${t?.color || '#1b1512'}\">${est.deFila ? 'Ahora responde' : 'Pulsó primero'}<b>${esc(t?.nombre || '')}</b>${t?.comodin === 'activo' ? '<span class=\"marca\">jugó el x2</span> ' : ''}${t?.equipo ? `<span>de ${esc(nombreDe(t.equipo))}</span>` : ''}<div class=\"barra\"><i id=\"cuenta\" style=\"width:100%\"></i></div></div>${siguen()}`\n    : `${c?.tapa ? `<img class=\"tapa\" src=\"${esc(c.tapa)}\" alt=\"\">` : `<div class=\"disco ${f === 'escuchar' && !audio.paused ? 'gira' : ''}\" id=\"dis\" aria-hidden=\"true\"></div>`}<div class=\"centro\">${f === 'final' ? `<h1>${g.length > 1 ? 'Empate:' : enEquipos() ? 'Ganaron los' : 'Ganó'} ${esc(g.map(j => j.nombre).join(' y '))}</h1>` : c ? `<h2>${esc(c.titulo)}</h2><p>${esc(c.artista)}</p><p>${est.resultado ? esc(suman(est.resultado.id, est.resultado.puntos)) : nadie()}</p>` : `<h2>${est.hallado ? FALTA[est.hallado.parte].falta : '¿La saben? ¡Pulsen!'}</h2>${yaSalio()}`}</div>`;\n  app.innerHTML = `<div class=\"fila\"><h2 class=\"crece\">${f === 'final' ? 'Resultado final' : `Canción ${est.ronda} de ${est.total}${est.ultima ? ': vale doble' : ''}`}</h2><b>Sala ${esc(est.sala)}</b></div>\n    <div class=\"dos\"><section style=\"display:grid;gap:14px;align-content:start\">${izq}<div class=\"fila\" id=\"ctl\"></div></section><section class=\"panel\">${f === 'final' ? tablaFinal() : `<h2>Puntos${est.valores.meta ? `, a ${est.valores.meta}` : ''}</h2>${jugadoresHtml('')}`}</section></div>`;\n  pintarControles($('#ctl'));\n}\n\nfunction pintarPartida() {\n  const f = est.fase, lista = est.modo === 'lista', c = lista ? est.canciones[est.actual] : null, t = est.jugadores.find(j => j.id === est.turno);\n  const todos = est.jugadores.length && est.jugadores.every(j => j.bloqueado), quedan = !est.llego && (!lista || est.actual + 1 < est.total);\n  if (est.auto) return pintarParlante(t);\n  const dato = c ? `<h2>${esc(c.titulo)}</h2><p>${esc(c.artista)}</p>` : '';\n  let izq;\n  if (f === 'final') {\n    const o = tabla(), g = o.filter(j => j.puntos === o[0].puntos);\n    izq = `<div class=\"disco\" aria-hidden=\"true\"></div><h1 class=\"centro\">${g.length ? `${g.length > 1 ? 'Empate:' : enEquipos() ? 'Ganaron los' : 'Ganó'} ${esc(g.map(j => j.nombre).join(' y '))}` : 'Fin'}</h1><button class=\"fuerte\" id=\"otra\">Jugar otra vez</button><button class=\"leve\" id=\"cerrar\">Cerrar la sala</button>`;\n  } else if (f === 'respuesta') {\n    izq = `<div class=\"turno\" style=\"background:${t?.color || '#1b1512'}\">${est.deFila ? 'Ahora responde' : 'Pulsó primero'}<b>${esc(t?.nombre || '')}</b>${t?.comodin === 'activo' ? '<span class=\"marca\">jugó el x2</span> ' : ''}${t?.equipo ? `<span>de ${esc(nombreDe(t.equipo))}</span> ` : ''}${est.demora !== null ? `<span>por ${est.demora} milésimas</span>` : ''}<div class=\"barra\"><i id=\"cuenta\" style=\"width:100%\"></i></div></div>${siguen()}\n      ${c ? (espiar ? `<div class=\"centro\">${dato}</div>` : '<button id=\"espiar\">Ver la respuesta</button>') : ''}\n      <div class=\"opciones\">${botonesCorregir('s', c ? c.artista : true)}</div>`;\n  } else if (f === 'revelada') {\n    izq = `${c?.tapa ? `<img class=\"tapa\" src=\"${esc(c.tapa)}\" alt=\"\">` : '<div class=\"disco\" aria-hidden=\"true\"></div>'}<div class=\"centro\">${dato}<p>${est.resultado ? `${esc(suman(est.resultado.id, est.resultado.puntos))}` : nadie()}</p></div>\n      ${quedan ? '<button class=\"fuerte\" id=\"sig\">Siguiente canción</button>' : ''}<button ${quedan ? 'class=\"leve\"' : 'class=\"fuerte\"'} id=\"fin\">${est.llego ? 'Llegó a la meta: ver la tabla final' : 'Terminar la partida'}</button>`;\n  } else {\n    izq = `<div class=\"disco ${lista && audio.paused ? '' : 'gira'}\" id=\"dis\" aria-hidden=\"true\"></div><h2 class=\"centro\">${est.hallado && !todos ? `${FALTA[est.hallado.parte].ya}. ${FALTA[est.hallado.parte].falta}` : todos ? (enEquipos() ? 'Ya erraron todos los equipos' : 'Ya erraron todos') : 'Pulsadores abiertos'}</h2>\n      ${lista ? '<div class=\"fila\"><button class=\"crece\" id=\"play\"></button><button class=\"crece\" id=\"cero\">Desde el principio</button></div>' : '<p class=\"centro\">Poné la música. Cuando alguien pulse, pausala.</p>'}\n      <button class=\"fuerte\" id=\"rev\">${lista ? 'Nadie la sabe, mostrar' : 'Nadie la sabe'}</button>`;\n  }\n  app.innerHTML = `<div class=\"fila\"><h2 class=\"crece\">${f === 'final' ? 'Resultado final' : `Canción ${est.ronda}${lista ? ` de ${est.total}` : ''}${est.ultima ? ': vale doble' : ''}`}</h2><b>Sala ${esc(est.sala)}</b></div>\n    <div class=\"dos\"><section style=\"display:grid;gap:14px;align-content:start\">${izq}</section><section class=\"panel\">${f === 'final' ? tablaFinal() : `<h2>Puntos${est.valores.meta ? `, a ${est.valores.meta}` : ''}</h2>${jugadoresHtml('puntos')}`}</section></div>`;\n  const al = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };\n  al('#espiar', () => { espiar = true; pintar(); });\n  al('#rev', () => mandar('revelar')); al('#sig', ronda); al('#fin', () => mandar('terminar'));\n  al('#otra', () => { resultados = []; locales.clear(); enLista.clear(); mandar('otra'); }); al('#cerrar', () => salir());\n  al('#play', () => { if (est.enTodos) return mandar('repetir'); if (!audio.src) sonar(est.actual); else if (audio.paused) tocarMusica().catch(() => aviso('No pude reproducir.')); else audio.pause(); });\n  if (est.enTodos && $('#cero')) $('#cero').hidden = true;\n  al('#cero', () => { if (audio.src) { audio.currentTime = 0; audio.play().catch(() => {}); } else sonar(est.actual); });\n  app.querySelectorAll('[data-s]').forEach(b => b.onclick = async () => {\n    const parte = b.dataset.s;\n    musicaPendiente = lista && !est.enTodos && est.fila.length > 0 && parte !== 'ambas';   // le puede tocar al siguiente de la fila\n    if (lista && !est.enTodos && !musicaPendiente) seguirMusica();\n    if (!await (parte === 'mal' ? mandar('error') : mandar('acierto', { parte }))) audio.pause();\n  });\n  botonPlay();\n}\nfunction botonPlay() { const b = $('#play'); if (b) { b.textContent = est.enTodos ? 'Repetir para todos' : audio.paused ? 'Reproducir' : 'Pausar'; $('#dis')?.classList.toggle('gira', !audio.paused); } }\n['play', 'pause', 'ended'].forEach(e => audio.addEventListener(e, botonPlay));\nsetInterval(() => { const b = $('#cuenta'); if (b && est?.hasta) b.style.width = Math.max(0, Math.min(100, (est.hasta - ahora()) / est.plazo * 100)) + '%'; }, 100);\n\nfunction pintar() {\n  if (!est || !yo) return;\n  revisarVersion(est.version);\n  musicaTodos();\n  if (yo.rol === 'jugador') pintarJugador();\n  else {\n    document.body.className = '';\n    if (est.fase !== faseVista) { if (est.fase === 'respuesta') { espiar = false; navigator.vibrate?.(100); } if (['respuesta', 'final', 'sala'].includes(est.fase)) audio.pause(); }\n    efectos(); anotarRonda(); sonidoAuto();\n    if (musicaPendiente && est.fase !== faseVista && ['escuchar', 'revelada'].includes(est.fase)) { musicaPendiente = false; seguirMusica(); }\n    est.fase === 'sala' ? pintarSala() : est.auto && est.yo ? pintarJugador() : pintarPartida();\n  }\n  if (est.fase !== faseVista && (faseVista === 'sala' || est.fase === 'final' || est.fase === 'sala')) scrollTo(0, 0);\n  faseVista = est.fase;\n  pintarCharla();\n}\n\n(async () => {\n  if (['localhost', '127.0.0.1'].includes(location.hostname)) { try { const r = await pedir('/api/red'); if (r.ip) origen = `http://${r.ip}:${r.puerto}`; } catch {} }\n  const g = cargar('pulsador'), h = location.hash.slice(1).toUpperCase();\n  if (g && (!h || h === g.sala)) arrancar(g); else inicio();\n})();\n</script>\n</body>\n</html>\n",
  'icono.svg': "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><path fill=\"#ffc928\" d=\"M0 0h100v100H0z\"/><ellipse cx=\"50\" cy=\"66\" rx=\"36\" ry=\"17\" fill=\"#1b1512\"/><path fill=\"#a31c18\" d=\"M24 46v14c0 16 52 16 52 0V46z\"/><ellipse cx=\"50\" cy=\"46\" rx=\"26\" ry=\"13\" fill=\"#e5322d\"/><ellipse cx=\"43\" cy=\"41\" rx=\"11\" ry=\"4\" fill=\"#ff8a7c\"/></svg>\n",
  'app.webmanifest': "{\"name\":\"Pulsador musical\",\"short_name\":\"Pulsador\",\"start_url\":\"/\",\"display\":\"standalone\",\"background_color\":\"#ffc928\",\"theme_color\":\"#ffc928\",\"icons\":[{\"src\":\"/icono.svg\",\"sizes\":\"any\",\"type\":\"image/svg+xml\"}]}\n",
};
const COLORES = ['#e5322d', '#1769d2', '#118a4e', '#c2348b', '#d9580d', '#6b3fc4', '#087f8c', '#8a4b1f'];
const EQUIPOS = [['Rojos', '#e5322d'], ['Azules', '#1769d2'], ['Verdes', '#118a4e'], ['Naranjas', '#d9580d']];
const VENTANA = 250;        // ms que se espera por si otro pulsó antes con peor señal
const MAX_ADELANTO = 600;   // compensación máxima de señal, en ms
const SEGUNDOS_RESPUESTA = 10;
const SEGUNDOS_ESCRIBIR = 30;
const PAUSA_AUTO = 6000;    // ms que se muestra la canción antes de pasar a la siguiente
const salas = new Map();

const nuevoId = (n = 12) => crypto.randomBytes(n).toString('hex');
const texto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
class ErrorJuego extends Error { constructor(m, codigo = 400) { super(m); this.codigo = codigo; } }

function codigoSala() {
  const letras = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  let c;
  do c = Array.from({ length: 4 }, () => letras[crypto.randomInt(letras.length)]).join(''); while (salas.has(c));
  return c;
}

// Quien suma y queda bloqueado: el equipo si hay equipos, si no el jugador
const unidad = (s, j) => (s.equipos.length ? s.equipos[j.equipo] : j);
const buscarUnidad = (s, id) => (s.equipos.length ? s.equipos.find(e => e.id === id) : s.jugadores.get(id));
const integrantes = (s, i) => [...s.jugadores.values()].filter(j => j.equipo === i).length;
const equipoChico = s => s.equipos.reduce((m, e, i) => (integrantes(s, i) < integrantes(s, m) ? i : m), 0);
function repartir(s, n) {
  s.equipos = EQUIPOS.slice(0, n).map(([nombre, color], i) => ({ id: 'e' + i, nombre, color, puntos: 0, comodin: 'libre' }));
  [...s.jugadores.values()].forEach((j, i) => { j.equipo = n ? i % n : null; });
}

const conectado = (s, j) => (j.id === s.propio ? s.canales.size > 0 : j.canales.size > 0);
function mezclar(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const k = crypto.randomInt(i + 1); [a[i], a[k]] = [a[k], a[i]]; }
  return a;
}

// Que no salga el mismo artista dos veces casi seguidas
function espaciar(l) {
  const quien = c => clave((c.alias || c.artista).split('|')[0]), quedan = [...l], sale = [];
  while (quedan.length) {
    const cerca = new Set(sale.slice(-6).map(quien)), i = quedan.findIndex(c => !cerca.has(quien(c)));
    sale.push(quedan.splice(Math.max(0, i), 1)[0]);
  }
  return sale;
}

/* Modo "juegan todos": el que pulsa corrige y el servidor pasa de canción */
function programar(s, ms, fn) {
  clearTimeout(s.plazo);
  s.plazo = setTimeout(() => { if (salas.get(s.codigo) === s && s.auto) { fn(); avisar(s); } }, ms);
}
// En voz alta corrige el mismo que pulsó: dice la respuesta, la mira y marca si acertó
const puedeCorregir = (s, j) => !!j && j.id === s.turno;
const puedePulsar = (s, j) => !s.bloqueados.has(unidad(s, j).id) && !s.sabe.has(j.id);
// Con opciones: la buena y tres más de la misma lista, y corrige el servidor
const clave = t => t.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
const MIN_OPCIONES = 4;
function armarOpciones(s) {
  const buena = s.canciones[s.actual], vistos = new Set([clave(buena.titulo)]);
  // Parecidas: las que mandó el dispositivo de la sala. Si faltan, se completa al azar con la lista.
  const candidatas = [...(s.parecidas ? buena.senuelos || [] : []), ...mezclar(s.canciones)];
  const otras = candidatas.filter(c => { const k = clave(c.titulo); return !vistos.has(k) && vistos.add(k); }).slice(0, MIN_OPCIONES - 1);
  s.opciones = mezclar([buena, ...otras]);
}
/* Sonido en todos los dispositivos: arrancan juntos, a una hora fijada por el servidor */
const suenaEnTodos = s => s.enTodos && s.modo === 'lista';
const audioDe = c => (c && c.audio) || null;
function darInicio(s, espera) {
  if (s.desde >= s.valores.segundos) espera = 0;   // ya sonó todo: solo queda el tiempo para pulsar
  s.toque++;
  s.inicio = Date.now() + espera;
  if (suenaEnTodos(s) && s.auto) programar(s, espera + (s.valores.segundos - s.desde + 5) * 1000, () => acciones.revelar(s));
}
const plazoRespuesta = s => (s.auto && s.escribir ? SEGUNDOS_ESCRIBIR : SEGUNDOS_RESPUESTA) * 1000;
const opcionesPara = (s, id) => (s.auto && s.conOpciones && s.fase === 'respuesta' && id && s.turno === id ? s.opciones.map(c => ({ titulo: c.titulo, artista: c.artista })) : null);
/* Escribiendo: se acepta lo parecido (tildes, errores de tipeo, palabras de más o de menos) */
const VACIAS = new Set('el la los las un una lo al de del y e a en the an of and in to o os as da do'.split(' '));
const simple = t => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[([][^)\]]*[)\]]/g, ' ').replace(/\s-\s.*$/, ' ').replace(/['’`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function distancia(a, b) {
  let f = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const g = [i];
    for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    f = g;
  }
  return f[b.length];
}
const casi = (a, b) => a === b || distancia(a, b) <= Math.floor(Math.max(a.length, b.length) / 4);
function parecido(escrito, real, minimo) {
  const a = simple(escrito) || clave(escrito), b = simple(real) || clave(real);
  if (!a || !b) return false;
  if (casi(a.replaceAll(' ', ''), b.replaceAll(' ', ''))) return true;
  const palabras = t => { const p = t.split(' '), u = p.filter(x => !VACIAS.has(x)); return u.length ? u : p; };
  const pa = palabras(a), pb = palabras(b), usadas = new Set();
  for (const x of pa) { const i = pb.findIndex((y, k) => !usadas.has(k) && casi(x, y)); if (i >= 0) usadas.add(i); }
  const letras = l => l.reduce((n, x) => n + x.length, 0), bien = letras(pb.filter((_, i) => usadas.has(i)));
  return bien >= minimo * letras(pb) && usadas.size >= pa.length * .6;
}
const esTitulo = (t, c) => parecido(t, c.titulo, .6);
// Los que cantan: el artista, cada uno si son varios, y los invitados que figuran en el título
const SEPARA = /,|&|\sfeat\.?\s|\sft\.?\s|\sx\s|\scon\s|\sy\s/i;
const invitados = t => [...t.matchAll(/[([]\s*(?:feat|ft|featuring|con|with|junto a)\b\.?\s*([^)\]]+)/gi)].flatMap(m => m[1].split(SEPARA)).map(x => x.trim()).filter(Boolean);
const esArtista = (t, c) => {
  const inv = invitados(c.titulo);
  return [c.artista, ...(c.alias || '').split('|'), ...c.artista.split(SEPARA), ...inv, inv.length && [c.artista, ...inv].join(' ')].some(n => n && parecido(t, n, .4));
};

function programarSiguiente(s) {
  programar(s, PAUSA_AUTO, () => (s.canales.size ? acciones.ronda(s) : programarSiguiente(s)));
}
function nadieMas(s) {
  const pueden = [...s.jugadores.values()].filter(j => conectado(s, j) && puedePulsar(s, j));
  return !pueden.length;
}

// Cambia sola con cada actualización: las páginas viejas que quedaron abiertas se recargan
const leerPagina = () => (typeof PUBLICO === 'string' ? require('fs').readFileSync(path.join(PUBLICO, 'index.html'), 'utf8') : PUBLICO['index.html']);
const VERSION = crypto.createHash('sha1').update(leerPagina()).digest('hex').slice(0, 10);
const PAGINA = leerPagina().replace('__VERSION__', VERSION);

function vista(s, anfitrion) {
  const cancion = s.canciones[s.actual] || null;
  const v = {
    version: VERSION, sala: s.codigo, fase: s.fase, modo: s.modo, ronda: s.ronda, total: s.canciones.length,
    turno: s.turno, deFila: !!s.deFila, fila: s.fase === 'respuesta' ? s.fila.map(p => p.id) : [], demora: s.demora, hasta: s.hasta, resultado: s.resultado, valores: s.valores, extras: s.extras, ultima: esUltima(s), llego: s.fase === 'revelada' && llegoMeta(s), vale: s.fase === 'respuesta' ? valeAhora(s) : null, auto: s.auto, conOpciones: s.conOpciones, parecidas: s.parecidas, enTodos: suenaEnTodos(s), toque: s.toque, inicio: s.inicio, desde: s.desde,
    pista: suenaEnTodos(s) && ['escuchar', 'respuesta', 'revelada'].includes(s.fase) ? audioDe(s.canciones[s.actual]) : null,
    proxima: suenaEnTodos(s) && s.fase !== 'final' ? audioDe(s.canciones[s.actual + 1]) : null,
    escribir: s.escribir, intento: s.intento, plazo: plazoRespuesta(s), juez: s.juez, hallado: s.hallado, vuelta: s.vuelta,
    cancion: s.fase === 'revelada' && cancion ? { ...cancion, senuelos: undefined, alias: undefined } : null,
    equipos: s.equipos.map(e => ({ ...e, bloqueado: s.bloqueados.has(e.id) })),
    jugadores: [...s.jugadores.values()].map(j => ({
      id: j.id, nombre: j.nombre, color: unidad(s, j).color, puntos: j.puntos, equipo: s.equipos.length ? 'e' + j.equipo : null,
      bloqueado: s.bloqueados.has(unidad(s, j).id), sabe: s.sabe.has(j.id), comodin: unidad(s, j).comodin, racha: j.rondaBien >= s.ronda - 1 ? j.racha : 0, conectado: conectado(s, j), sonido: j.sonido,
    })),
  };
  if (s.fase === 'final') v.tabla = s.tabla;
  if (anfitrion) {
    // Si el anfitrión también juega, no recibe títulos: solo el audio que tiene que sonar
    v.canciones = s.auto ? s.canciones.map((c, i) => (i === s.actual ? { id: c.id, estilo: c.estilo, audio: c.audio } : { id: c.id, estilo: c.estilo })) : s.canciones;
    v.actual = s.actual;
    v.yo = s.propio;
    v.respuesta = respuestaPara(s, s.propio);
    v.opciones = opcionesPara(s, s.propio);
  }
  return v;
}

function respuestaPara(s, id) {
  if (!s.auto || s.fase !== 'respuesta' || !id || s.juez !== id) return null;
  const { titulo, artista } = s.canciones[s.actual];
  return { titulo, artista };
}

function avisar(s) {
  s.uso = Date.now();
  if (s.canales.size) { const va = `data: ${JSON.stringify(vista(s, true))}\n\n`; s.canales.forEach(r => r.write(va)); }
  // La parte común se arma una sola vez, así aguanta muchos jugadores
  const comun = JSON.stringify(vista(s, false)).slice(0, -1);
  s.jugadores.forEach(j => {
    if (!j.canales.size) return;
    const m = `data: ${comun},${JSON.stringify({ yo: j.id, respuesta: respuestaPara(s, j.id), opciones: opcionesPara(s, j.id) }).slice(1)}\n\n`;
    j.canales.forEach(r => r.write(m));
  });
}

/* Extras: comodín x2, racha, última doble y charla */
const EXTRAS = { comodin: true, racha: true, doble: true, charla: true };
const esUltima = s => s.extras.doble && s.modo === 'lista' && s.canciones.length > 1 && s.actual + 1 >= s.canciones.length;
const rachaSiAcierta = (s, j) => (j.rondaBien === s.ronda ? j.racha : j.rondaBien === s.ronda - 1 ? j.racha + 1 : 1);
// Cuánto vale la respuesta del que tiene el turno
function valeAhora(s) {
  const j = s.jugadores.get(s.turno), { una, dos, mal } = s.valores;
  if (!j) return { una, dos, mal };
  const x2 = unidad(s, j).comodin === 'activo', ultima = esUltima(s) ? 2 : 1, m = ultima * (x2 ? 2 : 1);
  const extra = s.extras.racha && j.rondaBien !== s.ronda && rachaSiAcierta(s, j) >= 3 ? 1 : 0;
  return { una: una * m + extra, dos: dos * m + extra, mal: x2 && !mal ? una * ultima : mal * m };   // con el x2 siempre se arriesga algo
}
const llegoMeta = s => s.valores.meta > 0 && unidades(s).some(u => u.puntos >= s.valores.meta);   // meta 0: sin límite
const gastarComodin = u => { if (u.comodin === 'activo') u.comodin = 'usado'; };
const unidades = s => (s.equipos.length ? s.equipos : [...s.jugadores.values()]);

function comodin({ sala, token }) {
  const s = buscarSala(sala), j = buscarJugador(s, token);
  if (!j) throw new ErrorJuego('Volvé a entrar a la sala.', 403);
  const u = unidad(s, j);
  if (!s.extras.comodin || s.fase !== 'escuchar' || s.reloj || !puedePulsar(s, j) || u.comodin === 'usado') return { ok: false };
  u.comodin = u.comodin === 'activo' ? 'libre' : 'activo';
  avisar(s);
  return { ok: true };
}

const puedeLeer = (s, m, j) => !m.equipo || (!!j && s.equipos.length > 0 && 'e' + j.equipo === m.equipo);
// Cada dispositivo avisa si pudo sonar: 'listo', 'mudo', 'permiso' o el error
function sonido({ sala, token, estado }) {
  const s = buscarSala(sala), j = buscarJugador(s, token), e = texto(estado, 40);
  if (j && j.sonido !== e) { j.sonido = e; if (e && e !== 'listo') console.log(`sonido ${s.codigo} ${j.nombre}: ${e}`); avisar(s); }
  return { ok: !!j };
}
function mensaje({ sala, token, texto: t, equipo }) {
  const s = buscarSala(sala), esHost = token === s.clave, j = esHost ? null : buscarJugador(s, token);
  if (!esHost && !j) throw new ErrorJuego('Volvé a entrar a la sala.', 403);
  if (!s.extras.charla) throw new ErrorJuego('La charla está apagada.');
  const limpio = texto(t, 120), quien = j || s;
  if (!limpio) return { ok: false };
  if (Date.now() - (quien.hablo || 0) < 700) throw new ErrorJuego('Pará un poco, che. Esperá un segundo.');
  quien.hablo = Date.now();
  if (j) j.mensajes++;
  const m = { id: ++s.nroMensaje, de: j ? j.id : null, nombre: j ? j.nombre : 'Anfitrión', color: j ? unidad(s, j).color : '#1b1512', texto: limpio, equipo: equipo && j && s.equipos.length ? 'e' + j.equipo : null };
  s.charla.push(m);
  if (s.charla.length > 40) s.charla.shift();
  const linea = `event: mensaje\ndata: ${JSON.stringify(m)}\n\n`;
  if (puedeLeer(s, m, s.jugadores.get(s.propio))) s.canales.forEach(r => r.write(linea));
  s.jugadores.forEach(x => { if (puedeLeer(s, m, x)) x.canales.forEach(r => r.write(linea)); });
  return { ok: true };
}

/* Tabla final: un bardeo para cada uno según cómo jugó. {mal} y {bien} se reemplazan. */
const BARDEO = {
  gana: ['Ganaste, pero no te agrandes que tampoco era el Gran Rex.', 'La rompiste toda. Ahora pagá la birra, maestro.', 'Crack total. Se nota que no tenés vida social.', 'Te comiste una rocola de chiquito, no hay otra.', 'Ganaste vos. Bancátela ahora que te van a tener bronca toda la noche.', 'Una bestia. Lástima que con esto no se pagan las expensas.', 'Papá de todos. Mañana les das la cuota.', 'Ganaste caminando, con estos muertos era un amistoso.'],
  segundo: ['Segundo puesto: el primero de los perdedores, papá.', 'Casi, casi... Como la Selección antes del 2021.', 'Ahí nomás, pecho frío. En la final te temblaron las patas.', 'De segundo no se acuerda ni tu vieja.', 'Olías el triunfo y te resfriaste.', 'Tan cerca y tan queso.'],
  medio: ['Ni fu ni fa. Sos el arroz blanco de la música.', 'Mitad de tabla: ni copa ni descenso, puro relleno.', 'Zafaste con lo justo, como en el colegio.', 'Viniste, picaste algo y sumaste de casualidad.', 'Más tibio que mate de sala de espera.', 'Jugaste de taquito y se notó: no le pegaste a ninguna importante.', 'Ni para ganar ni para dar lástima. Qué garrón.', 'Tenés menos chispa que encendedor de kiosco.'],
  ultimo: ['Último cómodo. Te fuiste a la B sin escalas.', 'Un desastre, che. Tenés el oído de adorno.', 'Sos más queso que la picada.', 'Te ganó hasta el que fue al baño.', 'Más perdido que perro en cancha de bochas.', 'Qué muerto, mamita. Dedicate al truco.', 'Vos escuchás música con los codos, ¿no?', 'Sos un paquete. Andá lavando los platos.', 'Shazam te bloqueó por vergüenza ajena.'],
  cero: ['Cero puntos. Ni el de la firma te dieron.', 'Te vas como viniste: sin un mango y sin un punto.', 'Cero redondo, como una fugazzeta. Pero la fugazzeta sirve.', 'No embocaste una ni con GPS.', 'Cero al as. Y encima con esa cara de saber.', 'Hiciste menos puntos que yo, que soy un celular.'],
  negativo: ['Terminaste debiendo puntos. Pasá por ventanilla y sacá número.', 'En rojo, como tarjeta en enero.', 'Lograste perder contra el que no jugó. Hay que tener talento.', 'Puntaje bajo cero, traete una campera.', 'Le debés puntos a la mesa. Se aceptan cuotas sin interés.'],
  manotazo: ['Erraste {mal}. El botón no tiene la culpa, aflojá, manija.', '{mal} pifiadas. Pulsás primero y pensás el jueves.', 'Tirás fruta a lo loco: con {mal} errores ya ponés verdulería.', '{mal} errores. Sos puro humo, no te compra ni un parrillero.', 'Mandaste {mal} cualquiera con una seguridad que da envidia.', 'Dedo rápido, cabeza en Ezeiza. {mal} errores, un poroto.'],
  mudo: ['No pulsaste ni una vez. ¿Viniste a jugar o a calentar la silla?', 'Ni tocaste el botón. Un potus participa más.', '¿Seguís ahí? Avisanos, que ya guardábamos las sillas.', 'No pulsaste nunca. Te tenemos en visto.', 'Más callado que perro en bote. Ni un pulso, che.', 'Vos viniste por la comida, no mientas.'],
  lento: ['Pulsaste, pero siempre te primerearon. Reflejos de tortuga con siesta.', 'Llegaste tarde a todas, como el bondi un domingo.', 'Tenés más demora que trámite en el ANSES.', 'Cuando vos pulsás, el tema ya pasó de moda.', 'Rápido como cajero de banco a las tres menos cinco.'],
  equipoGana: ['Equipazo. Festejen, pero sin romper los muebles.', 'Ganaron bien. A los demás ni les pidan revancha, que dan pena.', 'Una máquina. Los otros vinieron a hacer número.'],
  equipoMedio: ['Equipo de mitad de tabla: mucho amague y poco gol.', 'Ni chicha ni limonada. Un equipo tibio, tibio.', 'Juntos no hicieron uno, pero lo intentaron.'],
  equipoUltimo: ['Derechito al descenso, y con la hinchada puteando.', 'Una banda, sí, pero de quesos.', 'Se juntaron el hambre y las ganas de errar.', 'Entre todos no juntan una oreja.'],
};
function armarTabla(s) {
  const usadas = {};
  const frase = (tipo, j) => {
    if (!usadas[tipo]?.length) usadas[tipo] = mezclar(BARDEO[tipo]);
    return usadas[tipo].pop().replaceAll('{mal}', j?.mal);
  };
  const ordenar = l => {
    l.sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre));
    l.forEach(x => { x.puesto = l.filter(y => y.puntos > x.puntos).length + 1; });
    return l;
  };
  const conEquipos = s.equipos.length > 0;
  const jugadores = ordenar([...s.jugadores.values()].map(j => ({ nombre: j.nombre, color: unidad(s, j).color, puntos: conEquipos ? j.aporte : j.puntos, bien: j.bien, mal: j.mal, pulsos: j.pulsos })));
  const peor = jugadores.at(-1)?.puntos;
  for (const j of jugadores) {
    const tipo = j.puesto === 1 && j.puntos > 0 ? 'gana'
      : j.puntos < 0 ? 'negativo'
      : j.mal >= 2 && j.mal > j.bien ? 'manotazo'
      : !j.bien && !j.mal && j.puntos === 0 ? (j.pulsos ? 'lento' : 'mudo')
      : j.puntos === 0 ? 'cero'
      : j.puntos === peor ? 'ultimo'
      : j.puesto === 2 ? 'segundo' : 'medio';
    j.frase = frase(tipo, j);
  }
  const equipos = ordenar(s.equipos.map(e => ({ nombre: e.nombre, color: e.color, puntos: e.puntos })));
  const peorEquipo = equipos.at(-1)?.puntos;
  for (const e of equipos) e.frase = frase(e.puesto === 1 && e.puntos > peorEquipo ? 'equipoGana' : e.puntos === peorEquipo ? 'equipoUltimo' : 'equipoMedio');
  // Premios y campeonato de la noche
  const todos = [...s.jugadores.values()], premios = [];
  const premio = (titulo, l, valor, detalle) => {
    if (!l.length) return;
    const tope = l.reduce((m, j) => Math.max(m, valor(j)), -Infinity), g = l.filter(j => valor(j) === tope);
    premios.push({ titulo, nombre: g.slice(0, 3).map(j => j.nombre).join(', '), detalle: detalle(g[0]) });
  };
  premio('Dedo más rápido', todos.filter(j => j.rapido !== null), j => -j.rapido, j => `acertó pulsando a los ${(j.rapido / 1000).toFixed(1).replace('.', ',')} segundos`);
  premio('Mejor racha', todos.filter(j => j.mejorRacha >= 2), j => j.mejorRacha, j => `${j.mejorRacha} canciones seguidas`);
  premio('Dedo más manija', todos.filter(j => j.mal >= 2), j => j.mal, j => `${j.mal} errores`);
  premio('Lengua suelta', todos.filter(j => j.mensajes >= 5), j => j.mensajes, j => `${j.mensajes} mensajes`);
  s.partidas++;
  const lider = unidades(s).reduce((m, u) => Math.max(m, u.puntos), 0);
  if (lider > 0) todos.forEach(j => { if (unidad(s, j).puntos === lider) j.ganadas++; });
  const noche = s.partidas > 1 ? ordenar(todos.filter(j => j.ganadas).map(j => ({ nombre: j.nombre, color: unidad(s, j).color, puntos: j.ganadas }))) : [];
  return { equipos, premios, noche, partidas: s.partidas, jugadores: jugadores.map(({ pulsos, ...j }) => j) };
}

function buscarSala(codigo) {
  const s = salas.get(texto(codigo, 8).toUpperCase());
  if (!s) throw new ErrorJuego('Esa sala no existe o ya se cerró.', 404);
  return s;
}
function buscarJugador(s, token) {
  for (const j of s.jugadores.values()) if (j.token === token) return j;
  return null;
}
function limpiarPulsos(s) { clearTimeout(s.plazo); clearTimeout(s.reloj); s.reloj = null; s.pulsos = []; s.fila = []; }

function crear() {
  if (salas.size >= 500) throw new ErrorJuego('Hay demasiadas salas abiertas. Probá en un rato.', 503);
  const s = {
    codigo: codigoSala(), clave: nuevoId(), fase: 'sala', modo: 'lista', canciones: [], actual: -1, ronda: 0,
    jugadores: new Map(), equipos: [], bloqueados: new Set(), canales: new Set(), pulsos: [], fila: [], reloj: null,
    turno: null, demora: null, hasta: null, resultado: null, valores: { una: 1, dos: 2, mal: 0, meta: 0, segundos: 10 }, extras: { ...EXTRAS }, charla: [], nroMensaje: 0, partidas: 0, tiempo: null, hallado: null, vuelta: 0, auto: false, conOpciones: false, escribir: false, enTodos: false, toque: 0, inicio: 0, desde: 0, catalogo: new Map(), cantantes: new Map(), intento: null, parecidas: true, opciones: [], propio: null, juez: null, sabe: new Set(), plazo: null, abierta: 0, uso: Date.now(),
  };
  salas.set(s.codigo, s);
  return { sala: s.codigo, clave: s.clave };
}

function entrar({ sala, nombre, token }) {
  const s = buscarSala(sala);
  const previo = token && buscarJugador(s, token);
  if (previo) return { sala: s.codigo, id: previo.id, token: previo.token };
  const n = texto(nombre, 14);
  if (!n) throw new ErrorJuego('Escribí tu nombre.');
  if ([...s.jugadores.values()].some(j => j.nombre.toLowerCase() === n.toLowerCase()))
    throw new ErrorJuego('Ya hay alguien con ese nombre. Elegí otro.');
  const usos = c => [...s.jugadores.values()].filter(j => j.color === c).length;
  const color = COLORES.reduce((a, b) => (usos(b) < usos(a) ? b : a));
  const j = { id: nuevoId(4), token: nuevoId(), nombre: n, color, puntos: 0, bien: 0, mal: 0, pulsos: 0, aporte: 0, racha: 0, mejorRacha: 0, rondaBien: -9, rapido: null, mensajes: 0, ganadas: 0, sonido: '', comodin: 'libre', canales: new Set(), equipo: s.equipos.length ? equipoChico(s) : null };
  s.jugadores.set(j.id, j);
  avisar(s);
  return { sala: s.codigo, id: j.id, token: j.token };
}

function darTurno(s, id) {
  s.fase = 'respuesta'; s.turno = id; s.juez = null; s.deFila = false;
  s.hasta = Date.now() + plazoRespuesta(s);
  if (s.auto && s.escribir) programar(s, plazoRespuesta(s) + 1500, () => acciones.error(s));
  if (s.auto && s.conOpciones) { armarOpciones(s); programar(s, SEGUNDOS_RESPUESTA * 1000 + 500, () => acciones.error(s)); }
}
// Después de un error o de acertar una parte: le toca al siguiente de la fila. Si no hay nadie, sigue la música.
function seguirFila(s) {
  const fila = s.fila;
  let sigue = null;
  while (fila.length && !sigue) { const j = s.jugadores.get(fila.shift().id); if (j && conectado(s, j) && puedePulsar(s, j)) sigue = j; }
  limpiarPulsos(s);
  if (!sigue) { abrirRonda(s); return; }
  s.fila = fila; s.tiempo = null; s.demora = null;
  darTurno(s, sigue.id);
  s.deFila = true;
}
function salirFila({ sala, token }) {
  const s = buscarSala(sala), j = buscarJugador(s, token);
  if (!j) throw new ErrorJuego('Volvé a entrar a la sala.', 403);
  s.fila = s.fila.filter(p => p.id !== j.id);
  avisar(s);
  return { ok: true };
}
function pulsar({ sala, token, t, ronda }) {
  const llegada = Date.now();
  const s = buscarSala(sala);
  const j = buscarJugador(s, token);
  if (!j) throw new ErrorJuego('Volvé a entrar a la sala.', 403);
  if (suenaEnTodos(s) && llegada < s.inicio) return { ok: false };
  if (ronda !== s.ronda || !puedePulsar(s, j)) return { ok: false };
  const estimado = Number.isFinite(t) ? t : llegada;
  if (s.fase === 'respuesta') {   // responde otro: queda en la fila
    if (s.turno === j.id || s.fila.some(p => p.id === j.id)) return { ok: false };
    s.fila.push({ id: j.id, momento: Math.max(llegada - MAX_ADELANTO, Math.min(estimado, llegada)) });
    s.fila.sort((a, b) => a.momento - b.momento);
    j.pulsos++;
    avisar(s);
    return { ok: true, fila: true };
  }
  if (s.fase !== 'escuchar' || s.pulsos.some(p => p.id === j.id)) return { ok: false };
  const momento = Math.max(s.abierta, llegada - MAX_ADELANTO, Math.min(estimado, llegada));
  s.pulsos.push({ id: j.id, momento });
  j.pulsos++;
  if (!s.reloj) s.reloj = setTimeout(() => {
    const orden = s.pulsos.filter(p => s.jugadores.has(p.id)).sort((a, b) => a.momento - b.momento);
    limpiarPulsos(s);
    if (s.fase !== 'escuchar' || !orden.length) return;
    clearTimeout(s.plazo);
    // Dónde quedó la música, para seguir desde ahí
    if (suenaEnTodos(s)) s.desde = Math.min(s.valores.segundos, s.desde + Math.max(0, Date.now() - s.inicio) / 1000);
    s.fila = orden.slice(1);   // los que pulsaron casi a la vez ya quedan en la fila
    s.tiempo = !s.bloqueados.size && !s.hallado ? orden[0].momento - s.abierta : null;   // solo cuenta el primer pulso de la canción
    s.demora = orden[1] ? Math.round(orden[1].momento - orden[0].momento) : null;
    darTurno(s, orden[0].id);
    avisar(s);
  }, VENTANA);
  return { ok: true };
}

function responder({ sala, token, opcion }) {
  const s = buscarSala(sala);
  const j = buscarJugador(s, token);
  if (!j) throw new ErrorJuego('Volvé a entrar a la sala.', 403);
  const elegida = Number.isInteger(opcion) && s.opciones[opcion];
  if (!s.auto || !s.conOpciones || s.fase !== 'respuesta' || s.turno !== j.id || !elegida) return { ok: false };
  if (elegida === s.canciones[s.actual]) acciones.acierto(s, { parte: 'ambas' }); else acciones.error(s);
  avisar(s);
  return { ok: true };
}

function escribir({ sala, token, titulo, artista }) {
  const s = buscarSala(sala), j = buscarJugador(s, token);
  if (!j) throw new ErrorJuego('Volvé a entrar a la sala.', 403);
  if (!s.auto || !s.escribir || s.fase !== 'respuesta' || s.turno !== j.id) return { ok: false };
  const c = s.canciones[s.actual], t = texto(titulo, 120), a = texto(artista, 120), falta = s.hallado?.parte;
  const okT = falta !== 'titulo' && !!t && esTitulo(t, c), okA = falta !== 'artista' && !!a && esArtista(a, c);
  if (okT || okA) { s.intento = null; acciones.acierto(s, { parte: okT && okA ? 'ambas' : okT ? 'titulo' : 'artista' }); }
  else {
    s.intento = { nombre: j.nombre, texto: [falta !== 'titulo' && t, falta !== 'artista' && a].filter(Boolean).join(', ') };
    acciones.error(s);
  }
  avisar(s);
  return { ok: true, titulo: okT, artista: okA };
}
// Títulos que tienen esas letras, de un catálogo mucho más grande que la lista
function sugerir(q) {
  const s = buscarSala(q.get('sala'));
  if (!buscarJugador(s, q.get('token'))) throw new ErrorJuego('Volvé a entrar a la sala.', 403);
  const b = simple(texto(q.get('q'), 60)), l = [];
  if (b.replaceAll(' ', '').length < 2) return { l };
  const artista = q.get('tipo') === 'artista', vistos = new Set();
  for (const mapa of artista ? [s.cantantes, GENERAL.cantantes] : [s.catalogo, GENERAL.titulos])
    for (const [k, nombre] of mapa) { if (vistos.has(k)) continue; const p = coincide(b.split(' '), k); if (p) { vistos.add(k); l.push([p, nombre]); } }
  return { l: l.sort((x, y) => y[0] - x[0] || x[1].localeCompare(y[1])).slice(0, 15).map(x => x[1]) };
}
// Cada parte escrita tiene que estar en alguna palabra, en cualquier orden. 3: palabra entera, 2: empieza así, 1: está en el medio.
function coincide(partes, nombre) {
  const palabras = nombre.split(' '), junto = nombre.replaceAll(' ', '');
  let peor = 3;
  for (const x of partes) {
    const n = palabras.includes(x) ? 3 : palabras.some(p => p.startsWith(x)) || junto.startsWith(x) ? 2 : x.length > 1 && junto.includes(x) ? 1 : 0;
    if (!n) return 0;
    peor = Math.min(peor, n);
  }
  return peor;
}
function sumarCantantes(s, nombres) {
  for (const n of nombres) { const x = texto(n, 80), k = simple(x) || clave(x); if (k && s.cantantes.size < 3000 && !s.cantantes.has(k)) s.cantantes.set(k, x); }
}
function sumarCatalogo(s, titulos) {
  for (const t of titulos) { const k = simple(texto(t, 120)); if (k && s.catalogo.size < 3000 && !s.catalogo.has(k)) s.catalogo.set(k, texto(t, 120).replace(/\s*[([][^)\]]*[)\]]/g, '').trim() || texto(t, 120)); }
}

function corregir({ sala, token, parte }) {
  const s = buscarSala(sala);
  const j = buscarJugador(s, token);
  if (!j) throw new ErrorJuego('Volvé a entrar a la sala.', 403);
  if (!s.auto || s.conOpciones || s.escribir || s.fase !== 'respuesta' || !puedeCorregir(s, j)) return { ok: false };
  if (parte === undefined) {   // pide ver la respuesta: desde ahí ya no puede pulsar más en esta canción
    s.juez = j.id; s.sabe.add(j.id);
  } else {
    if (s.juez !== j.id || !['titulo', 'artista', 'ambas', 'mal'].includes(parte)) return { ok: false };
    if (parte === 'mal') acciones.error(s); else acciones.acierto(s, { parte });
  }
  avisar(s);
  return { ok: true };
}

function cambiarEquipo({ sala, token, equipo }) {
  const s = buscarSala(sala);
  const j = buscarJugador(s, token);
  if (!j) throw new ErrorJuego('Volvé a entrar a la sala.', 403);
  const i = s.equipos.findIndex(e => e.id === equipo);
  if (s.fase !== 'sala' || i < 0) throw new ErrorJuego('Ahora no se puede cambiar de equipo.');
  j.equipo = i;
  avisar(s);
  return { ok: true };
}

function abrirRonda(s) {
  limpiarPulsos(s);
  s.vuelta++;
  Object.assign(s, { fase: 'escuchar', turno: null, demora: null, hasta: null, resultado: null, abierta: Date.now() });
  darInicio(s, suenaEnTodos(s) ? 1500 : 0);
  s.abierta = s.inicio;
}

const acciones = {
  canciones(s, d) {
    if (s.fase !== 'sala') throw new ErrorJuego('La partida ya empezó.');
    if (!Array.isArray(d.canciones)) throw new ErrorJuego('Lista inválida.');
    const nuevas = d.canciones.slice(0, 200).map(c => ({
      id: texto(c.id, 60), titulo: texto(c.titulo, 120), artista: texto(c.artista, 120),
      audio: /^https:\/\//.test(c.audio) ? texto(c.audio, 400) : '', tapa: /^https:\/\//.test(c.tapa) ? texto(c.tapa, 400) : '',
      ...(c.estilo ? { estilo: texto(c.estilo, 40) } : {}),
      ...(s.auto && c.alias ? { alias: texto(c.alias, 120) } : {}),
      ...(s.auto && Array.isArray(c.senuelos) ? { senuelos: c.senuelos.slice(0, 3).map(x => ({ titulo: texto(x?.titulo, 120), artista: texto(x?.artista, 120) })).filter(x => x.titulo) } : {}),
    }));
    if (!d.sumar) { s.catalogo.clear(); s.cantantes.clear(); }
    if (s.auto && Array.isArray(d.cantantes)) sumarCantantes(s, d.cantantes.slice(0, 1500));
    if (s.auto) sumarCatalogo(s, [...nuevas.map(c => c.titulo), ...(Array.isArray(d.catalogo) ? d.catalogo.slice(0, 1000) : [])]);
    const ids = new Set(d.sumar ? s.canciones.map(c => c.id) : []);
    s.canciones = [...(d.sumar ? s.canciones : []), ...nuevas.filter(c => !ids.has(c.id))].slice(0, 200);
  },
  // Al cambiar de estilos se van las canciones de los que ya no están elegidos
  soloEstilos(s, d) {
    if (s.fase !== 'sala' || !Array.isArray(d.estilos)) return;
    const quedan = new Set(d.estilos.map(String));
    s.canciones = s.canciones.filter(c => !c.estilo || quedan.has(c.estilo));
  },
  opciones(s, d) {
    if (d.extras && typeof d.extras === 'object') for (const k in EXTRAS) if (typeof d.extras[k] === 'boolean' && (k === 'charla' || s.fase === 'sala')) s.extras[k] = d.extras[k];
    if (s.fase === 'sala' && typeof d.conOpciones === 'boolean') s.conOpciones = d.conOpciones;
    if (s.fase === 'sala' && typeof d.escribir === 'boolean') { s.escribir = d.escribir; if (s.escribir) s.conOpciones = false; }
    if (s.fase === 'sala' && typeof d.enTodos === 'boolean') s.enTodos = d.enTodos;
    if (s.fase === 'sala' && typeof d.parecidas === 'boolean') s.parecidas = d.parecidas;
    if (d.modo === 'lista' || d.modo === 'libre') if (s.fase === 'sala' && !s.auto) s.modo = d.modo;
    if (s.fase === 'sala' && [0, 2, 3, 4].includes(d.equipos) && d.equipos !== s.equipos.length) repartir(s, d.equipos);
    if (s.fase === 'sala' && typeof d.auto === 'boolean' && d.auto !== s.auto) {
      s.auto = d.auto; s.modo = 'lista'; s.canciones = [];   // la lista cambia de visible a secreta
      if (!s.auto) { s.jugadores.delete(s.propio); s.propio = null; }
    }
  },
  // Puntaje: "valor" fija un número, "delta" suma o resta uno
  valor(s, d) {
    if (s.fase !== 'sala' || !Object.hasOwn(s.valores, d.cual)) return;
    const n = Math.round(d.delta ? s.valores[d.cual] + Math.sign(d.delta) * (d.cual === 'meta' ? 5 : 1) : Number(d.valor));
    if (Number.isFinite(n)) {
      const [min, max] = { una: [1, 100], dos: [1, 100], mal: [0, 100], meta: [0, 1000], segundos: [3, 30] }[d.cual];
      s.valores[d.cual] = Math.max(min, Math.min(max, n));
    }
  },
  ronda(s) {
    if (s.fase !== 'sala' && s.fase !== 'revelada') return;
    if (s.fase === 'revelada' && llegoMeta(s)) return acciones.terminar(s);
    if (s.auto && s.fase === 'sala') {
      s.canciones = espaciar(mezclar(s.canciones.filter(c => c.audio)));
      if (s.jugadores.size < 2) throw new ErrorJuego('Hacen falta al menos dos jugadores.');
      if (s.conOpciones && new Set(s.canciones.map(c => clave(c.titulo))).size < MIN_OPCIONES) throw new ErrorJuego('Para jugar con opciones hacen falta al menos 4 canciones distintas. Sumá otro estilo.');
    }
    if (s.auto && s.actual + 1 >= s.canciones.length) return acciones.terminar(s);
    if (s.modo === 'lista') {
      if (s.actual + 1 >= s.canciones.length) throw new ErrorJuego('No quedan canciones.');
      s.actual++;
    }
    s.ronda++;
    s.juez = null; s.sabe.clear(); s.hallado = null; s.intento = null;
    unidades(s).forEach(u => { if (u.comodin === 'activo') u.comodin = 'libre'; });   // si no le tocó, lo recupera
    s.bloqueados.clear();
    s.desde = 0;
    abrirRonda(s);
    if (suenaEnTodos(s) && s.ronda === 1) { darInicio(s, 3500); s.abierta = s.inicio; }   // la primera necesita tiempo para cargar
  },
  repetir(s) { if (s.fase === 'escuchar' && !s.reloj && suenaEnTodos(s)) { s.desde = 0; darInicio(s, 1000); s.vuelta++; } },
  acierto(s, d) {
    if (s.fase !== 'respuesta') return;
    const vale = valeAhora(s);
    const una = d.parte === 'titulo' || d.parte === 'artista', conOp = s.auto && s.conOpciones;
    const puntos = una || conOp || s.hallado ? vale.una : vale.dos;
    const j = s.jugadores.get(s.turno);
    const u = j && unidad(s, j);
    if (u) { u.puntos += puntos; j.bien++; j.aporte += puntos; }
    if (u) {
      j.racha = rachaSiAcierta(s, j); j.rondaBien = s.ronda; j.mejorRacha = Math.max(j.mejorRacha, j.racha);
      if (s.tiempo !== null && (j.rapido === null || s.tiempo < j.rapido)) j.rapido = s.tiempo;
      gastarComodin(u);
    }
    // Acertó solo una parte: la música sigue para la que falta y vuelven a pulsar los que habían errado
    const c = s.modo === 'lista' ? s.canciones[s.actual] : null;
    if (una && !conOp && !s.hallado && !llegoMeta(s) && (!c || (c.titulo && c.artista))) {
      s.hallado = { parte: d.parte, texto: c ? c[d.parte] : '', id: u ? u.id : null, puntos };
      s.bloqueados.clear();
      seguirFila(s);
      if (s.auto && s.fase === 'escuchar' && nadieMas(s)) acciones.revelar(s);
      return;
    }
    limpiarPulsos(s);
    s.fase = 'revelada'; s.hasta = null; s.resultado = u ? { id: u.id, puntos } : null;
    if (s.auto) programarSiguiente(s);
  },
  error(s) {
    if (s.fase !== 'respuesta') return;
    const j = s.jugadores.get(s.turno);
    const u = j && unidad(s, j);
    if (u) { const { mal } = valeAhora(s); u.puntos -= mal; j.mal++; j.aporte -= mal; j.racha = 0; j.rondaBien = -9; gastarComodin(u); }
    if (u) s.bloqueados.add(u.id);
    seguirFila(s);
    if (s.auto && s.fase === 'escuchar' && nadieMas(s)) acciones.revelar(s);
  },
  revelar(s) {
    if (s.fase !== 'escuchar' && s.fase !== 'respuesta') return;
    if (s.auto && s.reloj) return;   // alguien acaba de pulsar
    limpiarPulsos(s);
    s.fase = 'revelada'; s.turno = null; s.hasta = null; s.resultado = null;
    if (s.auto) programarSiguiente(s);
  },
  terminar(s) {
    if (s.fase === 'sala' || s.fase === 'final') return;
    limpiarPulsos(s); s.fase = 'final'; s.turno = null; s.hasta = null; s.tabla = armarTabla(s);
  },
  otra(s) {
    limpiarPulsos(s);
    s.jugadores.forEach(j => Object.assign(j, { puntos: 0, bien: 0, mal: 0, pulsos: 0, aporte: 0, racha: 0, mejorRacha: 0, rondaBien: -9, rapido: null, mensajes: 0, comodin: 'libre' }));
    s.tabla = null; s.catalogo.clear(); s.cantantes.clear(); s.intento = null;
    s.equipos.forEach(e => { e.puntos = 0; e.comodin = 'libre'; });
    s.bloqueados.clear();
    Object.assign(s, { fase: 'sala', canciones: [], actual: -1, ronda: 0, turno: null, hasta: null, resultado: null, hallado: null });
  },
  mezclar(s) {
    if (s.fase !== 'sala' || !s.equipos.length) return;
    mezclar([...s.jugadores.values()]).forEach((j, i) => { j.equipo = i % s.equipos.length; });
  },
  mover(s, d) {
    const j = s.jugadores.get(d.id);
    if (j && s.fase === 'sala' && s.equipos.length) j.equipo = (j.equipo + 1) % s.equipos.length;
  },
  puntaje(s, d) { const u = buscarUnidad(s, d.id); if (u) u.puntos += d.delta > 0 ? 1 : -1; },
  jugar(s, d) { const j = buscarJugador(s, d.token); if (j && s.auto) s.propio = j.id; },
  echar(s, d) {
    const j = s.jugadores.get(d.id);
    if (!j) return;
    s.jugadores.delete(d.id);
    if (s.propio === d.id) s.propio = null;
    if (s.juez === d.id) s.juez = null;
    j.canales.forEach(r => { r.write('event: afuera\ndata: 1\n\n'); r.end(); });
    s.fila = s.fila.filter(p => p.id !== d.id);
    if (s.turno === d.id && s.fase === 'respuesta') seguirFila(s);
  },
};

function anfitrion(d) {
  const s = buscarSala(d.sala);
  if (d.clave !== s.clave) throw new ErrorJuego('No sos el anfitrión de esta sala.', 403);
  if (!Object.hasOwn(acciones, d.accion)) throw new ErrorJuego('Acción desconocida.');
  acciones[d.accion](s, d);
  avisar(s);
  return { ok: true };
}

function eventos(req, res, q) {
  const s = buscarSala(q.get('sala'));
  const token = q.get('token');
  const esAnfitrion = token === s.clave;
  const j = esAnfitrion ? null : buscarJugador(s, token);
  if (!esAnfitrion && !j) throw new ErrorJuego('Volvé a entrar a la sala.', 403);
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 1000\n\n');
  const canales = esAnfitrion ? s.canales : j.canales;
  canales.add(res);
  const lector = esAnfitrion ? s.jugadores.get(s.propio) : j;
  res.write(`event: charla\ndata: ${JSON.stringify(s.charla.filter(m => puedeLeer(s, m, lector)))}\n\n`);
  const latido = setInterval(() => res.write(': sigo acá\n\n'), 15000);
  req.on('close', () => { clearInterval(latido); canales.delete(res); if (salas.has(s.codigo)) avisar(s); });
  avisar(s);
}

// Títulos y cantantes para sugerir aunque no estén en la partida: estos fijos más todo lo que se busque
const TEMAS = "De Música Ligera|Persiana Americana|Nada Personal|En la Ciudad de la Furia|Cuando Pase el Temblor|Trátame Suavemente|Prófugos|Te Hacen Falta Vitaminas|Zona de Promesas|Crimen|Puente|Adiós|Demoliendo Hoteles|No Voy en Tren|Los Dinosaurios|Rezo por Vos|Promesas Sobre el Bidet|Seminare|Canción para Mi Muerte|Rasguña las Piedras|Confesiones de Invierno|Jijiji|La Bestia Pop|Ji Ji Ji|Un Ángel para Tu Soledad|Mi Perro Dinamita|El Pibe de los Astilleros|11 y 6|Mariposa Tecknicolor|El Amor Después del Amor|A Rodar Mi Vida|Al Lado del Camino|Dar Es Dar|Un Vestido y un Amor|Imágenes Paganas|Luna de Miel en la Mano|Wadu Wadu|Pronta Entrega|La Rubia Tarada|Mañana en el Abasto|Heroína|El Ojo Blindado|Spaghetti del Rock|Qué Ves|Ala Delta|Matador|Mal Bicho|Vasos Vacíos|Siguiendo la Luna|Flaca|Sin Documentos|Mil Horas|Loco|Te Quiero Igual|La Balada del Diablo y la Muerte|El Final Es en Donde Partí|Irresponsables|Putita|Carismático|La Guitarra|Loco Tu Forma de Ser|Cómo Me Voy a Olvidar|Corazón|Lamento Boliviano|Tu Cárcel|La Muralla Verde|Por las Noches|La Argentinidad al Palo|Sr. Cobranza|Un Pacto|El Tiempo No Para|Tan Solo|El Farolito|Muy Despacito|Bicho de Ciudad|Muchacha Ojos de Papel|Seguir Viviendo Sin Tu Amor|Bajan|Costumbres Argentinas|Himno de Mi Corazón|Arrancacorazones|Ruta 66|Will Quiere Volver|Rock del Gato|Dale!|A Veces Vuelvo|Será|Capitán América|Runaway|Loco un Poco|Salir Corriendo|Eiti Leda|Solo le Pido a Dios|Pensar en Nada|Tirá para Arriba|Llámame Si Me Necesitas|Trac Trac|Trátame Bien|Una Calle Me Separa|No Me Arrepiento de Este Amor|Fuiste|Corazón Valiente|Paisaje|Se Me Ha Perdido un Corazón|Agüita|La Ola que Viene|Bombón Asesino|Olvídala|Soy Sabalero|El Bombón|Se Te Ve la Tanga|Laura|Quiero Vitamina|Nunca Me Faltes|Mis Sentimientos|Cómo Te Voy a Olvidar|17 Años|Nunca Es Suficiente|El Listón de Tu Pelo|Una Cerveza|Loca|Arrullo de Estrellas|Tirate un Paso|Beso a Beso|Quién Se Ha Tomado Todo el Vino|La Mano de Dios|Soy Cordobés|Lo Mejor del Amor|Ocho Cuarenta|Fue lo Mejor del Amor|Cómo Olvidarla|Qué Tendrá el Petiso|Yerba Mala|Ya Me Enteré|Entre a Mi Pago Sin Golpear|Tren del Cielo|A Don Ata|Zamba para Olvidar|Alfonsina y el Mar|Gracias a la Vida|Todo Cambia|Luna Tucumana|Luna Cautiva|Zamba de Mi Esperanza|La Ley y la Trampa|Amor Salvaje|El Arriero|Merceditas|Kilómetro 11|La Telesita|Chacarera del Rancho|Guitarra Trasnochada|Sin Principio Ni Final|Oncemil|Cuando Ya No Estás|Ojos Así|Hips Don't Lie|La Tortura|Suerte|Antología|Estoy Aquí|Waka Waka|Loba|Chantaje|La Incondicional|Ahora Te Puedes Marchar|La Bikina|Suave|Culpable o No|Cuando Calienta el Sol|Livin' la Vida Loca|La Mordidita|María|Vuelve|Tal Vez|Torero|Salomé|Provócame|Tiempo de Vals|Dejaría Todo|Fiesta en América|Tratar de Estar Mejor|Color Esperanza|Sueños|Me Voy|Limón y Sal|Andar Conmigo|Eres para Mí|La Camisa Negra|A Dios le Pido|Me Enamora|Es por Ti|Don|Yo Te Diré|Perfecta|Prisionero|Oye Mi Amor|Rayando el Sol|Labios Compartidos|En el Muelle de San Blas|Clavado en un Bar|Mariposa Traicionera|Azul|No Podrás|Corazón Partío|Amiga Mía|Rosas|La Playa|20 de Enero|Jueves|Puedes Contar Conmigo|Mientes|Noviembre Sin Ti|Entra en Mi Vida|La Gota Fría|Fruta Fresca|La Bicicleta|Bailando|Experiencia Religiosa|Súbeme la Radio|Traicionera|Robarte un Beso|Un Año|Gasolina|Lo que Pasó, Pasó|Rompe|Con Calma|Dura|Limbo|Danza Kuduro|Dile|Salió el Sol|Pobre Diabla|Rakata|Llamé Pa' Verte|Noche de Sexo|Atrévete-te-te|Latinoamérica|Tití Me Preguntó|Me Porto Bonito|Yonaguni|Callaíta|Mi Gente|Ginza|Tusa|Provenza|Bichota|TQG|Felices los 4|Hawái|Borró Cassette|Travesuras|El Amante|El Perdón|Ella y Yo|Candy|Zun Da Da|Quiero Bailar|Yo Voy|Baila Baila Baila|Todo de Ti|Tattoo|Mayores|Sin Pijama|Mi Niña Bonita|Despacito|Vida de Rico|Taki Taki|She Don't Give a FO|Goteo|Givenchy|High|Animal|Ella Dice|Mamichula|Wapo Traketero|Formentera|La Triple T|Miénteme|Cupido|Sangría|Canguro|Púrpura|Adán y Eva|Nena Maldición|Rebota|Nada|La Original|Disciplina|N95|Rincón|Milagrosa|Y Cómo Es Él|Te Quiero|Un Velero Llamado Libertad|Perdóname|Algo de Mí|Vivir Así Es Morir de Amor|Amigo|Un Millón de Amigos|Detalles|Hey|Soy un Truhán, Soy un Señor|Me Olvidé de Vivir|El Triste|Lo Dudo|Gavilán o Paloma|Déjame Llorar|La Cima del Cielo|Bésame|Te Amo|No Basta|Mi Gran Noche|Como Yo Te Amo|Escándalo|Un Beso y una Flor|América, América|Te He Prometido|Rosa, Rosa|Quiero Llenarme de Ti|Trigal|La Felicidad|El Problema|Fuiste Tú|Señora de las Cuatro Décadas|Quién Dijo Ayer|Ay Amor|Simplemente Amigos|Amor Eterno|Costumbres|Querida|El Noa Noa|Hasta Que Te Conocí|Si No Te Hubieras Ido|Olvídame y Pega la Vuelta|A Esa|La Soledad|Se Fue|La Cosa Más Bella|Otra Como Tú|Si Tú Eres Mi Hombre|Qué Ganas de No Verte Nunca Más|El Baile de los que Sobran|Tren al Sur|Devuélveme a Mi Chica|Marta Tiene un Marcapasos|La Célula que Explota|Ingrata|Eres|Entre Dos Tierras|Maldito Duende|19 Días y 500 Noches|Mediterráneo|Gimme the Power|Bolero Falaz|El Duelo|Fiesta Pagana|Cien Gaviotas|Chica de Ayer|Insurrección|Como Camarón|Por la Boca Vive el Pez|Clara|A Contraluz|Yo No Sé Mañana|La Flaca|Labios Rotos|Bohemian Rhapsody|Don't Stop Me Now|We Will Rock You|We Are the Champions|Another One Bites the Dust|I Want to Break Free|Somebody to Love|Radio Ga Ga|Hey Jude|Let It Be|Yesterday|Help!|Twist and Shout|Here Comes the Sun|Come Together|Satisfaction|Angie|Paint It Black|Start Me Up|Sweet Child O' Mine|November Rain|Welcome to the Jungle|Paradise City|Livin' on a Prayer|It's My Life|Always|With or Without You|One|Beautiful Day|Every Breath You Take|Roxanne|Message in a Bottle|Back in Black|Highway to Hell|Thunderstruck|I Don't Want to Miss a Thing|Dream On|Crazy|Another Brick in the Wall|Wish You Were Here|Time|Stairway to Heaven|Whole Lotta Love|Smells Like Teen Spirit|Come as You Are|Enter Sandman|Nothing Else Matters|Californication|Under the Bridge|Otherside|Wonderwall|Don't Look Back in Anger|Have You Ever Seen the Rain|Fortunate Son|Proud Mary|Light My Fire|Smoke on the Water|I Was Made for Lovin' You|Blitzkrieg Bop|Basket Case|Boulevard of Broken Dreams|Viva la Vida|Yellow|The Scientist|In the End|Numb|Everlong|Friday I'm in Love|Boys Don't Cry|Losing My Religion|Sultans of Swing|Wind of Change|Still Loving You|Alive|Should I Stay or Should I Go|Billie Jean|Beat It|Thriller|Smooth Criminal|Black or White|Like a Virgin|La Isla Bonita|Like a Prayer|Material Girl|Vogue|Take On Me|Girls Just Want to Have Fun|Time After Time|The Reflex|Hungry Like the Wolf|Enjoy the Silence|Personal Jesus|Just Can't Get Enough|Sweet Dreams|Wake Me Up Before You Go-Go|Last Christmas|Careless Whisper|Everybody Wants to Rule the World|Shout|Purple Rain|Kiss|In the Air Tonight|Against All Odds|West End Girls|Karma Chameleon|I Will Always Love You|I Wanna Dance with Somebody|The Look|It Must Have Been Love|Listen to Your Heart|Eye of the Tiger|The Final Countdown|Africa|Hold the Line|Total Eclipse of the Heart|Never Gonna Give You Up|Hello|All Night Long|What's Love Got to Do with It|The Best|Don't You|Forever Young|Big in Japan|Eternal Flame|99 Luftballons|Everybody|I Want It That Way|Wannabe|Baby One More Time|Oops!... I Did It Again|Toxic|Bye Bye Bye|The Sign|All That She Wants|Barbie Girl|Blue (Da Ba Dee)|What Is Love|The Rhythm of the Night|Rhythm Is a Dancer|No Limit|Pump Up the Jam|No Scrubs|Hero|My Heart Will Go On|Zombie|Linger|Ironic|Don't Speak|What's Up?|MMMBop|Boom, Boom, Boom, Boom!!|Angels|Torn|Truly Madly Deeply|Virtual Insanity|Creep|Lambada|Levitating|Don't Start Now|New Rules|Shake It Off|Blank Space|Anti-Hero|Shape of You|Perfect|Uptown Funk|Just the Way You Are|Poker Face|Bad Romance|Shallow|Umbrella|Diamonds|We Found Love|Firework|Roar|Rolling in the Deep|Someone Like You|Baby|Sorry|Blinding Lights|Watermelon Sugar|As It Was|Flowers|Wrecking Ball|bad guy|Thank U, Next|Halo|Crazy in Love|Single Ladies|Moves Like Jagger|Girls Like You|Chandelier|Señorita|Drivers License|Espresso|Can't Stop the Feeling!|I Gotta Feeling|What Makes You Beautiful|TiK ToK|Radioactive|Believer|Counting Stars|Can't Get You Out of My Head|Dancing Queen|Mamma Mia|Gimme! Gimme! Gimme!|Stayin' Alive|Night Fever|Hot Stuff|I Feel Love|I Will Survive|Y.M.C.A.|Rasputin|Daddy Cool|September|Boogie Wonderland|That's the Way|Le Freak|Celebration|We Are Family|I Want You Back|Superstition|Yes Sir, I Can Boogie|It's Raining Men|Fiesta|Get Lucky|One More Time|Around the World|Titanium|Memories|Wake Me Up|Levels|Summer|Feel So Close|Don't You Worry Child|Animals|Happier|Closer|World Hold On|Praise You|Lady (Hear Me Tonight)|Music Sounds Better with You|Call on Me|Lean On|L'Amour Toujours|Sandstorm|Faded|Vivir Mi Vida|La Vida Es un Carnaval|La Negra Tiene Tumbao|Pedro Navaja|Ojalá Que Llueva Café|Burbujas de Amor|La Bilirrubina|Suavemente|Llorarás|Obsesión|Propuesta Indecente|Darte un Beso|Cali Pachanguero|La Rebelión|Devórame Otra Vez|El Cantante|Dynamite|Butter|DDU-DU DDU-DU|Kill This Love|Gangnam Style|Ai Se Eu Te Pego|Garota de Ipanema|Mas Que Nada|Envolver|Já Sei Namorar|Ilariê|La Vie en Rose|Non, Je Ne Regrette Rien|Alors on Danse|Papaoutai|Dernière Danse|Je Veux|Moi... Lolita|Gloria|Ti Amo|Felicità|Volare|Azzurro|Sarà Perché Ti Amo|Zitti e Buoni|Con te partirò|Du Hast|Rock Me Amadeus|Dragostea Din Tei|All the Things She Said|Şımarık|Aïcha|Didi|Pata Pata|Jerusalema|Water|Calm Down|Essence|Last Last|Love Nwantiti|Magic in the Air|Tunak Tunak Tun|Jai Ho".split('|');
const GENERAL = { titulos: new Map(), cantantes: new Map() };
const limpiarTitulo = t => t.replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s-\s.*$/, '').trim() || t;
function anotar(mapa, nombre, tope = 12000) { const k = simple(nombre) || clave(nombre); if (k && mapa.size < tope && !mapa.has(k)) mapa.set(k, nombre); }
TEMAS.forEach(t => anotar(GENERAL.titulos, t));
const FAMOSOS = new Set(GENERAL.titulos.keys());
function anotarBusqueda(l) {
  for (const x of l) {
    if (/karaoke|tribut|made famous|cover version|instrumental/i.test(`${x.trackName} ${x.artistName} ${x.collectionName}`)) continue;
    anotar(GENERAL.titulos, limpiarTitulo(texto(x.trackName, 120)));
    const varios = String(x.artistName).split(/,|&/); anotar(GENERAL.cantantes, texto(varios.length > 1 ? varios[0] : x.artistName, 80));
  }
}
// Apple permite unas 20 búsquedas por minuto: cada resultado se guarda un día
const buscadas = new Map();
// Deezer publica un puntaje de popularidad por tema. Si no responde, se estima con los datos de Apple.
async function popularidad(artista) {
  const p = new URLSearchParams({ q: `artist:"${artista.replace(/"/g, '')}"`, order: 'RANKING', limit: '100' });
  const r = await fetch(`https://api.deezer.com/search?${p}`, { signal: AbortSignal.timeout(4000) });
  const d = (await r.json()).data, puntos = new Map();
  for (const x of Array.isArray(d) ? d : []) {
    if (!x?.title || !x.artist?.name || !parecido(artista, x.artist.name, .6)) continue;
    const k = simple(limpiarTitulo(x.title)) || clave(x.title);
    puntos.set(k, Math.max(puntos.get(k) || 0, Number(x.rank) || 0));
  }
  return [...puntos].sort((a, b) => b[1] - a[1]).map(x => x[0]);   // del más al menos escuchado
}
// Fama de 0 a 100 dentro de cada artista. Las versiones en vivo, remix y similares quedan atrás de la original.
function ponerFama(l, orden) {
  const puesto = new Map(orden.map((k, i) => [k, i])), veces = new Map();
  const de = x => simple(limpiarTitulo(x.trackName)) || clave(x.trackName);
  l.forEach(x => veces.set(de(x), (veces.get(de(x)) || 0) + 1));   // un éxito suele estar en varios discos y compilados
  l.forEach((x, i) => {
    const k = de(x), otra = /\b(vivo|live|remix|acoustic|acústic[oa]|unplugged|sped up|slowed|demo|instrumental|sesi[oó]n|session)\b/i;
    let f = puesto.size >= 5 ? (puesto.has(k) ? 100 - puesto.get(k) * 2 : 5) : Math.max(5, 55 - i * .5) + Math.min(5, veces.get(k) - 1) * 6 + (FAMOSOS.has(k) ? 20 : 0);
    if (otra.test(x.trackName)) f -= 12; else if (otra.test(x.collectionName || '')) f -= 6;
    x.fama = Math.max(0, Math.round(f));
  });
}
async function buscar(q) {
  const termino = texto(q.get('q'), 80), artista = !!q.get('artista');
  if (!termino) return { results: [] };
  const llave = (artista ? 'a:' : 't:') + termino.toLowerCase(), previa = buscadas.get(llave);
  if (previa && Date.now() - previa.t < 24 * 3600e3) return previa.d;
  const p = new URLSearchParams({ term: termino, country: 'AR', media: 'music', entity: 'song', limit: artista ? '200' : '40' });
  if (artista) p.set('attribute', 'artistTerm');
  const [r, orden] = await Promise.all([fetch(`https://itunes.apple.com/search?${p}`, { signal: AbortSignal.timeout(8000) }), artista ? popularidad(termino).catch(e => { console.log('sin popularidad de Deezer:', e.message); return []; }) : []]);
  if (!r.ok) throw new ErrorJuego('El buscador de música no respondió.', 502);
  const d = { results: ((await r.json()).results || []).filter(x => x.previewUrl).map(({ trackId, trackName, artistName, collectionName, previewUrl, artworkUrl100, releaseDate, artistId, primaryGenreName }) => ({ trackId, trackName, artistName, collectionName, previewUrl, artworkUrl100, releaseDate, artistId, primaryGenreName })) };
  if (artista) ponerFama(d.results, orden);
  anotarBusqueda(d.results);
  buscadas.delete(llave);
  buscadas.set(llave, { t: Date.now(), d });
  if (buscadas.size > 300) buscadas.delete(buscadas.keys().next().value);
  return d;
}

function qr(res, q) {
  const url = texto(q.get('u'), 200);
  const c = new QRCode(-1, nivelQR.M);
  c.addData(url); c.make();
  const n = c.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`;
  res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
  res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 6} ${n + 6}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 6}v${n + 6}H0z"/><path d="${d}"/></svg>`);
}

function ipLocal() {
  for (const red of Object.values(os.networkInterfaces())) for (const i of red) if (i.family === 'IPv4' && !i.internal) return i.address;
  return null;
}

function leer(req) {
  return new Promise((ok, mal) => {
    let b = '', n = 0;
    req.setEncoding('utf8');
    req.on('data', c => { n += c.length; if (n > 200000) { mal(new ErrorJuego('Demasiados datos.', 413)); req.destroy(); } else b += c; });
    req.on('end', () => { try { const o = JSON.parse(b || '{}'); ok(o && typeof o === 'object' ? o : {}); } catch { mal(new ErrorJuego('Pedido inválido.')); } });
    req.on('error', mal);
  });
}

const TIPOS = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const ARCHIVOS = { '/': 'index.html', '/icono.svg': 'icono.svg', '/app.webmanifest': 'app.webmanifest' };
const POSTS = { '/api/crear': crear, '/api/entrar': entrar, '/api/pulsar': pulsar, '/api/fila': salirFila, '/api/equipo': cambiarEquipo, '/api/corregir': corregir, '/api/responder': responder, '/api/escribir': escribir, '/api/comodin': comodin, '/api/mensaje': mensaje, '/api/sonido': sonido, '/api/anfitrion': anfitrion };

const servidor = http.createServer(async (req, res) => {
  const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
  try {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'POST' && Object.hasOwn(POSTS, u.pathname)) return json(POSTS[u.pathname](await leer(req)));
    if (req.method !== 'GET') return json({ error: 'No existe.' }, 404);
    if (u.pathname === '/api/eventos') return eventos(req, res, u.searchParams);
    if (u.pathname === '/api/hora') return json({ t: Date.now(), version: VERSION });
    if (u.pathname === '/api/red') return json({ ip: ipLocal(), puerto: PUERTO });
    if (u.pathname === '/api/sugerir') return json(sugerir(u.searchParams));
    if (u.pathname === '/api/buscar') return json(await buscar(u.searchParams));
    if (u.pathname === '/qr.svg') return qr(res, u.searchParams);
    const f = Object.hasOwn(ARCHIVOS, u.pathname) && ARCHIVOS[u.pathname];
    if (!f) return json({ error: 'No existe.' }, 404);
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)], 'Cache-Control': 'no-cache' });
    if (f === 'index.html') return res.end(PAGINA);
    res.end(PUBLICO[f]);
  } catch (e) {
    if (!(e instanceof ErrorJuego)) console.error(e.message);
    if (!res.headersSent) json({ error: e instanceof ErrorJuego ? e.message : 'Algo falló. Probá de nuevo.' }, e.codigo > 399 ? e.codigo : 500);
  }
});

setInterval(() => {
  for (const [c, s] of salas) if (Date.now() - s.uso > 6 * 3600e3) {
    limpiarPulsos(s); salas.delete(c);
    s.canales.forEach(r => r.end()); s.jugadores.forEach(j => j.canales.forEach(r => r.end()));
  }
}, 600000).unref();

servidor.listen(PUERTO, () => {
  console.log(`Pulsador musical en http://localhost:${PUERTO}`);
  if (ipLocal()) console.log(`Desde los celulares (mismo wifi): http://${ipLocal()}:${PUERTO}`);
});
