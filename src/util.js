(function () {
    'use strict';
    var SKY = window.SKY = window.SKY || {};

    SKY.UP = new THREE.Vector3(0, 1, 0);

    SKY.clamp = function (x, lo, hi) {
        return x < lo ? lo : (x > hi ? hi : x);
    };

    SKY.lerp = function (a, b, t) {
        return a + (b - a) * t;
    };

    SKY.damp = function (a, b, lambda, dt) {
        return a + (b - a) * (1 - Math.exp(-lambda * dt));
    };

    SKY.smoothstep = function (edge0, edge1, x) {
        var t = SKY.clamp((x - edge0) / (edge1 - edge0), 0, 1);
        return t * t * (3 - 2 * t);
    };

    // Seeded mulberry32 PRNG returning [0, 1)
    SKY.rng = function (seed) {
        var a = (seed >>> 0) || 1;
        return function () {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            var t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    };

    function hash3(ix, iy, iz) {
        var h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
        h = (h ^ (h >>> 13)) | 0;
        h = Math.imul(h, 1274126177);
        h = h ^ (h >>> 16);
        return ((h >>> 0) / 4294967295) * 2 - 1;
    }

    function quintic(t) {
        return t * t * t * (t * (t * 6 - 15) + 10);
    }

    // 3D value noise returning [-1, 1]
    SKY.noise3 = function (x, y, z) {
        var ix = Math.floor(x);
        var iy = Math.floor(y);
        var iz = Math.floor(z);
        var fx = quintic(x - ix);
        var fy = quintic(y - iy);
        var fz = quintic(z - iz);

        var n000 = hash3(ix, iy, iz);
        var n100 = hash3(ix + 1, iy, iz);
        var n010 = hash3(ix, iy + 1, iz);
        var n110 = hash3(ix + 1, iy + 1, iz);
        var n001 = hash3(ix, iy, iz + 1);
        var n101 = hash3(ix + 1, iy, iz + 1);
        var n011 = hash3(ix, iy + 1, iz + 1);
        var n111 = hash3(ix + 1, iy + 1, iz + 1);

        var nx00 = n000 + (n100 - n000) * fx;
        var nx10 = n010 + (n110 - n010) * fx;
        var nx01 = n001 + (n101 - n001) * fx;
        var nx11 = n011 + (n111 - n011) * fx;

        var nxy0 = nx00 + (nx10 - nx00) * fy;
        var nxy1 = nx01 + (nx11 - nx01) * fy;

        return nxy0 + (nxy1 - nxy0) * fz;
    };

    SKY.fbm = function (x, y, z, oct) {
        var octaves = oct || 4;
        var sum = 0;
        var amp = 0.5;
        var freq = 1;
        var norm = 0;
        for (var i = 0; i < octaves; i++) {
            sum += amp * SKY.noise3(x * freq, y * freq, z * freq);
            norm += amp;
            amp *= 0.5;
            freq *= 2.03;
        }
        return sum / norm;
    };

    SKY.randomDir = function (rand, out) {
        var z = rand() * 2 - 1;
        var a = rand() * Math.PI * 2;
        var r = Math.sqrt(Math.max(0, 1 - z * z));
        var v = out || new THREE.Vector3();
        v.set(r * Math.cos(a), z, r * Math.sin(a));
        return v;
    };

    var _spinQ = new THREE.Quaternion();
    SKY.alignToNormal = function (obj, normal, spinAngle) {
        obj.quaternion.setFromUnitVectors(SKY.UP, normal);
        if (spinAngle) {
            _spinQ.setFromAxisAngle(SKY.UP, spinAngle);
            obj.quaternion.multiply(_spinQ);
        }
        return obj;
    };

    var _dotTex = null;
    SKY.dotTexture = function () {
        if (_dotTex) return _dotTex;
        var c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        var ctx = c.getContext('2d');
        var g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.25, 'rgba(255,255,255,0.85)');
        g.addColorStop(0.6, 'rgba(255,255,255,0.22)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        _dotTex = new THREE.CanvasTexture(c);
        return _dotTex;
    };
})();
