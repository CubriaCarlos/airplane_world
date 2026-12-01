(function () {
    'use strict';
    var SKY = window.SKY = window.SKY || {};

    SKY.cloudPuffs = [];
    SKY.cloudClusters = [];

    var _puffGeo = null;
    var _cloudMat = null;

    function getPuffGeo() {
        if (!_puffGeo) {
            _puffGeo = new THREE.IcosahedronGeometry(1, 1);
        }
        return _puffGeo;
    }

    function getCloudMat() {
        if (!_cloudMat) {
            _cloudMat = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                emissive: 0x222233,
                emissiveIntensity: 0.9,
                roughness: 1.0,
                metalness: 0.0,
                flatShading: true
            });
        }
        return _cloudMat;
    }

    SKY.makeCloud = function (rand, size) {
        size = size || 4;
        var group = new THREE.Group();
        var geo = getPuffGeo();
        var mat = getCloudMat();
        var count = 4 + Math.floor(rand() * 5); // 4..8 puffs
        var puffs = [];
        var maxExtent = 0;

        for (var i = 0; i < count; i++) {
            var mesh = new THREE.Mesh(geo, mat);
            var r = (0.6 + rand() * 0.4) * size;
            var spreadX = (rand() - 0.5) * size * 2.2;
            var spreadY = (rand() - 0.3) * size * 0.55;
            var spreadZ = (rand() - 0.5) * size * 1.4;
            if (i === 0) {
                spreadX = 0;
                spreadY = size * 0.15;
                spreadZ = 0;
                r = size * 0.95;
            }
            mesh.position.set(spreadX, spreadY, spreadZ);
            // Flattened bottom, puffy top
            mesh.scale.set(r, r * 0.72, r * 0.9);
            mesh.rotation.y = rand() * Math.PI * 2;
            group.add(mesh);

            var entry = { mesh: mesh, radius: r };
            SKY.cloudPuffs.push(entry);
            puffs.push(entry);

            var ext = Math.sqrt(spreadX * spreadX + spreadY * spreadY + spreadZ * spreadZ) + r * 1.15;
            if (ext > maxExtent) maxExtent = ext;
        }

        SKY.cloudClusters.push({
            group: group,
            radius: maxExtent,
            puffs: puffs
        });

        return group;
    };

    var _clusterPos = new THREE.Vector3();
    var _puffPos = new THREE.Vector3();
    var _spriteScene = null;
    var _sprites = [];
    var _spriteCols = [0xffb3ec, 0x99f3ff, 0xfff399, 0xc3b5ff, 0xa8ffcb];
    var _spriteGeo = null;
    var _spriteWingGeo = null;

    SKY.initCloudSprites = function (scene) {
        _spriteScene = scene;
        _spriteGeo = new THREE.IcosahedronGeometry(0.65, 1);
        _spriteWingGeo = new THREE.BoxGeometry(1.5, 0.08, 0.55);
    };

    SKY.popCloudSprite = function (pos, upDir) {
        if (!_spriteScene || _sprites.length >= 16) return false;
        var col = _spriteCols[Math.floor(Math.random() * _spriteCols.length)];
        var g = new THREE.Group();
        var mat = new THREE.MeshBasicMaterial({ color: col });
        var body = new THREE.Mesh(_spriteGeo, mat);
        g.add(body);
        var wMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
        var wingL = new THREE.Mesh(_spriteWingGeo, wMat);
        wingL.position.set(0.65, 0.15, 0);
        var wingR = new THREE.Mesh(_spriteWingGeo, wMat);
        wingR.position.set(-0.65, 0.15, 0);
        g.add(wingL);
        g.add(wingR);
        var glow = new THREE.Sprite(new THREE.SpriteMaterial({
            map: SKY.dotTexture(),
            color: col,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        }));
        glow.scale.set(4.5, 4.5, 1);
        g.add(glow);

        g.position.copy(pos);
        g.position.x += (Math.random() - 0.5) * 6;
        g.position.y += (Math.random() - 0.5) * 6;
        g.position.z += (Math.random() - 0.5) * 6;
        _spriteScene.add(g);

        var vel = (upDir ? upDir.clone() : new THREE.Vector3(0, 1, 0)).multiplyScalar(5 + Math.random() * 4);
        vel.x += (Math.random() - 0.5) * 5;
        vel.y += (Math.random() - 0.5) * 5;
        vel.z += (Math.random() - 0.5) * 5;

        _sprites.push({
            group: g,
            wingL: wingL,
            wingR: wingR,
            glow: glow,
            vel: vel,
            life: 0,
            maxLife: 4.5 + Math.random() * 2,
            phase: Math.random() * Math.PI * 2,
            col: col
        });
        return true;
    };

    SKY.updateCloudSprites = function (dt, t) {
        for (var i = _sprites.length - 1; i >= 0; i--) {
            var sp = _sprites[i];
            sp.life += dt;
            sp.group.position.addScaledVector(sp.vel, dt);
            sp.vel.multiplyScalar(Math.exp(-0.4 * dt));
            sp.group.rotation.y += 2.2 * dt;
            var flap = Math.sin(t * 16 + sp.phase) * 0.7;
            sp.wingL.rotation.z = flap;
            sp.wingR.rotation.z = -flap;
            var fade = 1 - SKY.smoothstep(sp.maxLife - 1.2, sp.maxLife, sp.life);
            sp.group.scale.setScalar(0.35 + fade * 0.75);
            sp.glow.material.opacity = 0.85 * fade;

            if (SKY.fxAdd && Math.random() < 0.25) {
                SKY.fxAdd.emit({
                    pos: sp.group.position,
                    vel: new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2),
                    color: sp.col,
                    size: 1.0,
                    endSize: 0.15,
                    life: 0.9,
                    alpha: 0.8
                });
            }

            if (sp.life >= sp.maxLife) {
                _spriteScene.remove(sp.group);
                _sprites.splice(i, 1);
            }
        }
    };

    SKY.cloudFogAmount = function (pos) {
        var clusters = SKY.cloudClusters;
        var maxFog = 0;
        for (var i = 0; i < clusters.length; i++) {
            var cl = clusters[i];
            cl.group.getWorldPosition(_clusterPos);
            var skipR = Math.max(60, cl.radius + 15);
            if (pos.distanceToSquared(_clusterPos) > skipR * skipR) continue;

            var puffs = cl.puffs;
            for (var j = 0; j < puffs.length; j++) {
                var p = puffs[j];
                p.mesh.getWorldPosition(_puffPos);
                var d = pos.distanceTo(_puffPos);
                var r = p.radius * 1.1;
                if (d < r) {
                    var amt = 1 - d / r;
                    if (amt > maxFog) maxFog = amt;
                }
            }
        }
        return maxFog;
    };
})();
