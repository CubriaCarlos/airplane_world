(function () {
    'use strict';
    var SKY = window.SKY = window.SKY || {};

    function Particles(max, blending) {
        this.max = max || 3000;
        this.cursor = 0;

        this.positions = new Float32Array(this.max * 3);
        this.colors = new Float32Array(this.max * 3);
        this.alphas = new Float32Array(this.max);
        this.sizes = new Float32Array(this.max);

        this.vx = new Float32Array(this.max);
        this.vy = new Float32Array(this.max);
        this.vz = new Float32Array(this.max);
        this.life = new Float32Array(this.max);
        this.maxLife = new Float32Array(this.max);
        this.startSize = new Float32Array(this.max);
        this.endSize = new Float32Array(this.max);
        this.startAlpha = new Float32Array(this.max);
        this.gx = new Float32Array(this.max);
        this.gy = new Float32Array(this.max);
        this.gz = new Float32Array(this.max);
        this.gStrength = new Float32Array(this.max);
        this.drag = new Float32Array(this.max);

        this.geometry = new THREE.BufferGeometry();
        this.posAttr = new THREE.BufferAttribute(this.positions, 3);
        this.colAttr = new THREE.BufferAttribute(this.colors, 3);
        this.alphaAttr = new THREE.BufferAttribute(this.alphas, 1);
        this.sizeAttr = new THREE.BufferAttribute(this.sizes, 1);

        this.geometry.setAttribute('position', this.posAttr);
        this.geometry.setAttribute('pcolor', this.colAttr);
        this.geometry.setAttribute('alpha', this.alphaAttr);
        this.geometry.setAttribute('psize', this.sizeAttr);

        this.material = new THREE.ShaderMaterial({
            uniforms: {},
            vertexShader: [
                'attribute vec3 pcolor;',
                'attribute float alpha;',
                'attribute float psize;',
                'varying vec3 vColor;',
                'varying float vAlpha;',
                'void main() {',
                '  vColor = pcolor;',
                '  vAlpha = alpha;',
                '  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
                '  float dist = max(-mvPosition.z, 0.1);',
                '  gl_PointSize = psize * (300.0 / dist);',
                '  gl_Position = projectionMatrix * mvPosition;',
                '}'
            ].join('\n'),
            fragmentShader: [
                'varying vec3 vColor;',
                'varying float vAlpha;',
                'void main() {',
                '  if (vAlpha <= 0.002) discard;',
                '  float d = length(gl_PointCoord - 0.5);',
                '  float a = smoothstep(0.5, 0.0, d) * vAlpha;',
                '  if (a <= 0.002) discard;',
                '  gl_FragColor = vec4(vColor, a);',
                '}'
            ].join('\n'),
            transparent: true,
            depthWrite: false,
            blending: blending || THREE.NormalBlending
        });

        this.points = new THREE.Points(this.geometry, this.material);
        this.points.frustumCulled = false;
    }

    var _tmpColor = new THREE.Color();

    Particles.prototype.emit = function (opts) {
        var i = this.cursor;
        this.cursor = (this.cursor + 1) % this.max;

        var i3 = i * 3;
        var pos = opts.pos;
        this.positions[i3] = pos.x;
        this.positions[i3 + 1] = pos.y;
        this.positions[i3 + 2] = pos.z;

        var vel = opts.vel;
        this.vx[i] = vel ? vel.x : 0;
        this.vy[i] = vel ? vel.y : 0;
        this.vz[i] = vel ? vel.z : 0;

        if (opts.color !== undefined) {
            if (opts.color.isColor) {
                _tmpColor.copy(opts.color);
            } else {
                _tmpColor.set(opts.color);
            }
        } else {
            _tmpColor.setHex(0xffffff);
        }
        this.colors[i3] = _tmpColor.r;
        this.colors[i3 + 1] = _tmpColor.g;
        this.colors[i3 + 2] = _tmpColor.b;

        var life = opts.life || 2;
        this.life[i] = life;
        this.maxLife[i] = life;
        this.startSize[i] = opts.size !== undefined ? opts.size : 2;
        this.endSize[i] = opts.endSize !== undefined ? opts.endSize : this.startSize[i] * 0.5;
        this.startAlpha[i] = opts.alpha !== undefined ? opts.alpha : 0.9;
        this.alphas[i] = this.startAlpha[i];
        this.sizes[i] = this.startSize[i];

        if (opts.gravity && opts.gravity.center) {
            this.gx[i] = opts.gravity.center.x;
            this.gy[i] = opts.gravity.center.y;
            this.gz[i] = opts.gravity.center.z;
            this.gStrength[i] = opts.gravity.strength || 0;
        } else {
            this.gStrength[i] = 0;
        }
        this.drag[i] = opts.drag || 0;
    };

    Particles.prototype.update = function (dt) {
        if (dt <= 0) return;
        var n = this.max;
        var pos = this.positions;
        var vx = this.vx;
        var vy = this.vy;
        var vz = this.vz;
        var life = this.life;
        var maxLife = this.maxLife;
        var sSize = this.startSize;
        var eSize = this.endSize;
        var sAlpha = this.startAlpha;
        var alphas = this.alphas;
        var sizes = this.sizes;
        var gx = this.gx;
        var gy = this.gy;
        var gz = this.gz;
        var gStr = this.gStrength;
        var drag = this.drag;

        for (var i = 0; i < n; i++) {
            var l = life[i];
            if (l <= 0) continue;
            l -= dt;
            if (l <= 0) {
                life[i] = 0;
                alphas[i] = 0;
                continue;
            }
            life[i] = l;
            var i3 = i * 3;
            var px = pos[i3];
            var py = pos[i3 + 1];
            var pz = pos[i3 + 2];

            var gs = gStr[i];
            if (gs !== 0) {
                var dx = gx[i] - px;
                var dy = gy[i] - py;
                var dz = gz[i] - pz;
                var d2 = dx * dx + dy * dy + dz * dz;
                if (d2 > 0.01) {
                    var inv = (gs * dt) / Math.sqrt(d2);
                    vx[i] += dx * inv;
                    vy[i] += dy * inv;
                    vz[i] += dz * inv;
                }
            }

            var dr = drag[i];
            if (dr > 0) {
                var damp = Math.exp(-dr * dt);
                vx[i] *= damp;
                vy[i] *= damp;
                vz[i] *= damp;
            }

            pos[i3] = px + vx[i] * dt;
            pos[i3 + 1] = py + vy[i] * dt;
            pos[i3 + 2] = pz + vz[i] * dt;

            var t = 1 - l / maxLife[i];
            // Smooth fade in briefly and fade out smoothly
            var fadeIn = t < 0.1 ? t / 0.1 : 1;
            var fadeOut = Math.pow(1 - t, 1.3);
            alphas[i] = sAlpha[i] * fadeIn * fadeOut;
            sizes[i] = sSize[i] + (eSize[i] - sSize[i]) * t;
        }

        this.posAttr.needsUpdate = true;
        this.colAttr.needsUpdate = true;
        this.alphaAttr.needsUpdate = true;
        this.sizeAttr.needsUpdate = true;
    };

    SKY.Particles = Particles;

    SKY.initParticles = function (scene) {
        SKY.fxAdd = new Particles(4500, THREE.AdditiveBlending);
        SKY.fxSoft = new Particles(6500, THREE.NormalBlending);
        scene.add(SKY.fxSoft.points);
        scene.add(SKY.fxAdd.points);
    };
})();
