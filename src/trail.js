(function () {
    'use strict';
    var SKY = window.SKY = window.SKY || {};

    var COLOR_MODES = ['rainbow', 'sunset', 'white', 'gold'];

    function Trail(opts) {
        opts = opts || {};
        this.maxPoints = opts.maxPoints || 1500;
        this.minDist = opts.minDist || 1.5;
        this.width = opts.width || 1.2;
        this.lifetime = opts.lifetime || 30;
        this.colorMode = opts.colorMode || 'rainbow';
        this.goldTimer = 0;

        this.count = 0;
        this.totalDist = 0;

        // Per-sample ring/shifted storage (newest at index 0)
        this.cx = new Float32Array(this.maxPoints);
        this.cy = new Float32Array(this.maxPoints);
        this.cz = new Float32Array(this.maxPoints);
        this.sx = new Float32Array(this.maxPoints);
        this.sy = new Float32Array(this.maxPoints);
        this.sz = new Float32Array(this.maxPoints);
        this.birth = new Float32Array(this.maxPoints);
        this.dist = new Float32Array(this.maxPoints);

        this.positions = new Float32Array(this.maxPoints * 2 * 3);
        this.colors = new Float32Array(this.maxPoints * 2 * 4);

        var indices = new Uint16Array((this.maxPoints - 1) * 6);
        for (var i = 0; i < this.maxPoints - 1; i++) {
            var v = i * 2;
            var k = i * 6;
            indices[k] = v;
            indices[k + 1] = v + 1;
            indices[k + 2] = v + 2;
            indices[k + 3] = v + 1;
            indices[k + 4] = v + 3;
            indices[k + 5] = v + 2;
        }

        this.geometry = new THREE.BufferGeometry();
        this.posAttr = new THREE.BufferAttribute(this.positions, 3);
        this.colAttr = new THREE.BufferAttribute(this.colors, 4);
        this.geometry.setAttribute('position', this.posAttr);
        this.geometry.setAttribute('color', this.colAttr);
        this.geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        this.geometry.setDrawRange(0, 0);

        this.material = new THREE.MeshBasicMaterial({
            vertexColors: true,
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false
        });

        this.mesh = new THREE.Mesh(this.geometry, this.material);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 2;
    }

    var _tmpColor = new THREE.Color();
    var _c1 = new THREE.Color(0xff9eb5); // pink
    var _c2 = new THREE.Color(0xffcfa0); // peach
    var _c3 = new THREE.Color(0xcba6f7); // lilac

    Trail.prototype.cycleMode = function () {
        var idx = COLOR_MODES.indexOf(this.colorMode);
        this.colorMode = COLOR_MODES[(idx + 1) % COLOR_MODES.length];
        return this.colorMode;
    };

    Trail.prototype.forceGold = function (seconds) {
        this.goldTimer = Math.max(this.goldTimer, seconds);
    };

    Trail.prototype.reset = function () {
        this.count = 0;
        this.totalDist = 0;
        this.geometry.setDrawRange(0, 0);
    };

    Trail.prototype._shiftRight = function () {
        var limit = Math.min(this.count, this.maxPoints - 1);
        if (limit > 0) {
            this.cx.copyWithin(1, 0, limit);
            this.cy.copyWithin(1, 0, limit);
            this.cz.copyWithin(1, 0, limit);
            this.sx.copyWithin(1, 0, limit);
            this.sy.copyWithin(1, 0, limit);
            this.sz.copyWithin(1, 0, limit);
            this.birth.copyWithin(1, 0, limit);
            this.dist.copyWithin(1, 0, limit);
        }
        if (this.count < this.maxPoints) {
            this.count++;
        }
    };

    Trail.prototype.update = function (pos, side, time, dt) {
        if (this.goldTimer > 0) {
            this.goldTimer = Math.max(0, this.goldTimer - dt);
        }

        if (this.count === 0) {
            this.cx[0] = pos.x; this.cy[0] = pos.y; this.cz[0] = pos.z;
            this.sx[0] = side.x; this.sy[0] = side.y; this.sz[0] = side.z;
            this.birth[0] = time;
            this.dist[0] = 0;
            this.count = 1;
        } else if (this.count === 1) {
            this._shiftRight();
            this.cx[0] = pos.x; this.cy[0] = pos.y; this.cz[0] = pos.z;
            this.sx[0] = side.x; this.sy[0] = side.y; this.sz[0] = side.z;
            this.birth[0] = time;
            this.dist[0] = 0;
        } else {
            var dx = pos.x - this.cx[1];
            var dy = pos.y - this.cy[1];
            var dz = pos.z - this.cz[1];
            var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (d >= this.minDist) {
                this.totalDist += d;
                this._shiftRight();
                this.dist[0] = this.totalDist;
                this.dist[1] = this.totalDist;
            }
            this.cx[0] = pos.x; this.cy[0] = pos.y; this.cz[0] = pos.z;
            this.sx[0] = side.x; this.sy[0] = side.y; this.sz[0] = side.z;
            this.birth[0] = time;
            this.dist[0] = this.totalDist + d;
        }

        // Trim expired points from tail
        var active = this.count;
        while (active > 2 && (time - this.birth[active - 1]) > this.lifetime) {
            active--;
        }
        this.count = active;

        if (active < 2) {
            this.geometry.setDrawRange(0, 0);
            return;
        }

        var mode = this.goldTimer > 0 ? 'gold' : this.colorMode;
        var posArr = this.positions;
        var colArr = this.colors;
        var halfW = this.width * 0.5;
        var life = this.lifetime;
        var headDist = this.dist[0];

        for (var i = 0; i < active; i++) {
            var age = Math.max(0, time - this.birth[i]);
            var u = SKY.clamp(age / life, 0, 1);
            var taper = 1 - u * 0.85;
            var hw = halfW * taper;

            var px = this.cx[i];
            var py = this.cy[i];
            var pz = this.cz[i];
            var sx = this.sx[i] * hw;
            var sy = this.sy[i] * hw;
            var sz = this.sz[i] * hw;

            var v3 = i * 6;
            posArr[v3] = px - sx;
            posArr[v3 + 1] = py - sy;
            posArr[v3 + 2] = pz - sz;
            posArr[v3 + 3] = px + sx;
            posArr[v3 + 4] = py + sy;
            posArr[v3 + 5] = pz + sz;

            // Fade near plane in first 2 units and fade out over lifetime
            var distFromHead = Math.max(0, headDist - this.dist[i]);
            var headFade = SKY.smoothstep(0, 2.0, distFromHead);
            var alpha = Math.pow(1 - u, 1.5) * headFade * 0.92;

            if (mode === 'rainbow') {
                var hue = ((this.dist[i] * 0.015 + time * 0.08) % 1 + 1) % 1;
                _tmpColor.setHSL(hue, 0.92, 0.62);
            } else if (mode === 'sunset') {
                var st = ((this.dist[i] * 0.016 + time * 0.06) % 1 + 1) % 1;
                if (st < 0.33) {
                    _tmpColor.copy(_c1).lerp(_c2, st / 0.33);
                } else if (st < 0.66) {
                    _tmpColor.copy(_c2).lerp(_c3, (st - 0.33) / 0.33);
                } else {
                    _tmpColor.copy(_c3).lerp(_c1, (st - 0.66) / 0.34);
                }
            } else if (mode === 'gold') {
                _tmpColor.setHex(0xffdf6b);
            } else {
                _tmpColor.setHex(0xffffff);
            }

            var c4 = i * 8;
            colArr[c4] = _tmpColor.r;
            colArr[c4 + 1] = _tmpColor.g;
            colArr[c4 + 2] = _tmpColor.b;
            colArr[c4 + 3] = alpha;
            colArr[c4 + 4] = _tmpColor.r;
            colArr[c4 + 5] = _tmpColor.g;
            colArr[c4 + 6] = _tmpColor.b;
            colArr[c4 + 7] = alpha;
        }

        this.posAttr.needsUpdate = true;
        this.colAttr.needsUpdate = true;
        this.geometry.setDrawRange(0, (active - 1) * 6);
    };

    SKY.Trail = Trail;
    SKY.TRAIL_MODES = COLOR_MODES;
})();
