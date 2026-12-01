(function () {
    'use strict';
    var SKY = window.SKY = window.SKY || {};

    SKY.buildWorld = function (scene, planets) {
        var rand = SKY.rng(909);

        // 1. Sky Dome + Moods (Dusk, Sunrise, Sunset, Midnight, Auto Cycle)
        var SKY_MOODS = [
            {
                name: 'Dreamy Dusk',
                bot: new THREE.Color(0.09, 0.11, 0.26),
                mid: new THREE.Color(0.24, 0.19, 0.44),
                top: new THREE.Color(0.18, 0.38, 0.52),
                nebA: new THREE.Color(0.45, 0.26, 0.52),
                nebB: new THREE.Color(0.20, 0.45, 0.55),
                starAlpha: 1.0,
                sunCol: new THREE.Color(0xfff5e4),
                sunInt: 3.0,
                hemiSky: new THREE.Color(0xbfd8ff),
                hemiGnd: new THREE.Color(0x403050),
                hemiInt: 1.2,
                ambInt: 0.25,
                nightGlow: 0.35
            },
            {
                name: 'Cotton-Candy Sunrise',
                bot: new THREE.Color(0.95, 0.62, 0.68),
                mid: new THREE.Color(0.68, 0.58, 0.85),
                top: new THREE.Color(0.38, 0.68, 0.88),
                nebA: new THREE.Color(0.98, 0.72, 0.62),
                nebB: new THREE.Color(0.55, 0.75, 0.95),
                starAlpha: 0.35,
                sunCol: new THREE.Color(0xffe4c4),
                sunInt: 3.4,
                hemiSky: new THREE.Color(0xffd9eb),
                hemiGnd: new THREE.Color(0x6e5575),
                hemiInt: 1.4,
                ambInt: 0.32,
                nightGlow: 0.15
            },
            {
                name: 'Golden Sunset',
                bot: new THREE.Color(0.75, 0.28, 0.34),
                mid: new THREE.Color(0.92, 0.52, 0.34),
                top: new THREE.Color(0.22, 0.20, 0.45),
                nebA: new THREE.Color(0.95, 0.45, 0.35),
                nebB: new THREE.Color(0.55, 0.25, 0.55),
                starAlpha: 0.65,
                sunCol: new THREE.Color(0xffb870),
                sunInt: 3.1,
                hemiSky: new THREE.Color(0xffc99e),
                hemiGnd: new THREE.Color(0x4a2c40),
                hemiInt: 1.15,
                ambInt: 0.24,
                nightGlow: 0.65
            },
            {
                name: 'Starry Midnight',
                bot: new THREE.Color(0.03, 0.04, 0.12),
                mid: new THREE.Color(0.08, 0.09, 0.24),
                top: new THREE.Color(0.06, 0.16, 0.30),
                nebA: new THREE.Color(0.25, 0.15, 0.48),
                nebB: new THREE.Color(0.10, 0.32, 0.48),
                starAlpha: 1.35,
                sunCol: new THREE.Color(0xa8c8ff),
                sunInt: 1.9,
                hemiSky: new THREE.Color(0x7aa2f7),
                hemiGnd: new THREE.Color(0x201838),
                hemiInt: 0.95,
                ambInt: 0.18,
                nightGlow: 1.0
            }
        ];

        var moodMode = 0; // 0..3 fixed, 4 = Auto Cycle
        var skyUniforms = {
            uTime: { value: 0 },
            uColBot: { value: SKY_MOODS[0].bot.clone() },
            uColMid: { value: SKY_MOODS[0].mid.clone() },
            uColTop: { value: SKY_MOODS[0].top.clone() },
            uNebA: { value: SKY_MOODS[0].nebA.clone() },
            uNebB: { value: SKY_MOODS[0].nebB.clone() },
            uStarAlpha: { value: SKY_MOODS[0].starAlpha }
        };
        var skyGeo = new THREE.SphereGeometry(5000, 32, 24);
        var skyMat = new THREE.ShaderMaterial({
            uniforms: skyUniforms,
            side: THREE.BackSide,
            depthWrite: false,
            vertexShader: [
                'varying vec3 vDir;',
                'void main() {',
                '  vDir = normalize(position);',
                '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform float uTime;',
                'uniform vec3 uColBot;',
                'uniform vec3 uColMid;',
                'uniform vec3 uColTop;',
                'uniform vec3 uNebA;',
                'uniform vec3 uNebB;',
                'varying vec3 vDir;',
                'void main() {',
                '  float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);',
                '  vec3 col = mix(uColBot, uColMid, smoothstep(0.05, 0.55, h));',
                '  col = mix(col, uColTop, smoothstep(0.45, 0.95, h));',
                '  float n1 = sin(vDir.x * 3.5 + vDir.z * 2.1) * cos(vDir.y * 4.0 + 0.7);',
                '  float n2 = cos(vDir.z * 5.0 - vDir.x * 2.5 + uTime * 0.01) * sin(vDir.y * 3.0);',
                '  float neb = smoothstep(0.15, 0.85, n1 * 0.5 + 0.5) * 0.22;',
                '  float neb2 = smoothstep(0.2, 0.9, n2 * 0.5 + 0.5) * 0.18;',
                '  col += uNebA * neb;',
                '  col += uNebB * neb2;',
                '  gl_FragColor = vec4(col, 1.0);',
                '}'
            ].join('\n')
        });
        var skyDome = new THREE.Mesh(skyGeo, skyMat);
        skyDome.renderOrder = -10;
        scene.add(skyDome);

        // 2. Stars (4000 points on r=4500 with twinkle shader)
        var starCount = 4000;
        var sPos = new Float32Array(starCount * 3);
        var sCol = new Float32Array(starCount * 3);
        var sSize = new Float32Array(starCount);
        var sPhase = new Float32Array(starCount);
        var starPalette = [0xffffff, 0xffe8c2, 0xc7e8ff, 0xffd1e8];
        var _c = new THREE.Color();
        var _dir = new THREE.Vector3();

        for (var i = 0; i < starCount; i++) {
            SKY.randomDir(rand, _dir);
            sPos[i * 3] = _dir.x * 4500;
            sPos[i * 3 + 1] = _dir.y * 4500;
            sPos[i * 3 + 2] = _dir.z * 4500;
            _c.setHex(starPalette[Math.floor(rand() * starPalette.length)]);
            sCol[i * 3] = _c.r;
            sCol[i * 3 + 1] = _c.g;
            sCol[i * 3 + 2] = _c.b;
            sSize[i] = 1.4 + rand() * 2.8;
            sPhase[i] = rand() * Math.PI * 2;
        }
        var starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
        starGeo.setAttribute('pcolor', new THREE.BufferAttribute(sCol, 3));
        starGeo.setAttribute('psize', new THREE.BufferAttribute(sSize, 1));
        starGeo.setAttribute('phase', new THREE.BufferAttribute(sPhase, 1));
        var starMat = new THREE.ShaderMaterial({
            uniforms: skyUniforms,
            vertexShader: [
                'attribute vec3 pcolor;',
                'attribute float psize;',
                'attribute float phase;',
                'uniform float uTime;',
                'varying vec3 vCol;',
                'varying float vTwinkle;',
                'void main() {',
                '  vCol = pcolor;',
                '  vTwinkle = 0.65 + 0.35 * sin(uTime * 1.8 + phase);',
                '  gl_PointSize = psize;',
                '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform float uStarAlpha;',
                'varying vec3 vCol;',
                'varying float vTwinkle;',
                'void main() {',
                '  float d = length(gl_PointCoord - 0.5);',
                '  float a = smoothstep(0.5, 0.05, d) * vTwinkle * uStarAlpha;',
                '  if (a < 0.02) discard;',
                '  gl_FragColor = vec4(vCol, min(a, 1.0));',
                '}'
            ].join('\n'),
            transparent: true,
            depthWrite: false
        });
        var stars = new THREE.Points(starGeo, starMat);
        stars.frustumCulled = false;
        scene.add(stars);

        // 3. Sun
        var sunDir = new THREE.Vector3(1, 0.6, 0.4).normalize();
        var sunPos = sunDir.clone().multiplyScalar(3000);
        var sunMesh = new THREE.Mesh(
            new THREE.SphereGeometry(150, 24, 18),
            new THREE.MeshBasicMaterial({ color: 0xfff2c2 })
        );
        sunMesh.position.copy(sunPos);
        scene.add(sunMesh);

        var sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
            map: SKY.dotTexture(),
            color: 0xffd28a,
            transparent: true,
            opacity: 0.75,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        }));
        sunGlow.position.copy(sunPos);
        sunGlow.scale.set(950, 950, 1);
        scene.add(sunGlow);

        // 4. Interstellar clouds (~30 clusters between random planet pairs)
        var driftClouds = [];
        for (var ci = 0; ci < 30; ci++) {
            var pA = planets[Math.floor(rand() * planets.length)];
            var pB = planets[Math.floor(rand() * planets.length)];
            if (pA === pB) pB = planets[(planets.indexOf(pA) + 1) % planets.length];
            var tSeg = 0.3 + rand() * 0.4;
            var cPos = new THREE.Vector3().lerpVectors(pA.center, pB.center, tSeg);
            cPos.x += (rand() - 0.5) * 80;
            cPos.y += (rand() - 0.5) * 80;
            cPos.z += (rand() - 0.5) * 80;
            var cl = SKY.makeCloud(rand, 8 + rand() * 8);
            cl.position.copy(cPos);
            cl.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4);
            scene.add(cl);
            driftClouds.push({
                group: cl,
                basePos: cPos.clone(),
                phase: rand() * Math.PI * 2,
                amp: 2 + rand() * 3
            });
        }

        // 5. Space Whale "Momo"
        var whalePts = [];
        for (var wi = 0; wi < planets.length; wi++) {
            var pa = planets[wi];
            var pb = planets[(wi + 1) % planets.length];
            var mid = new THREE.Vector3().lerpVectors(pa.center, pb.center, 0.5);
            mid.y += (wi % 2 === 0 ? 45 : -35);
            whalePts.push(mid);
        }
        var whaleCurve = new THREE.CatmullRomCurve3(whalePts, true);
        var whaleLen = whaleCurve.getLength();

        var momoGroup = new THREE.Group();
        var mBodyMat = new THREE.MeshStandardMaterial({ color: 0x5c85d6, emissive: 0x223866, emissiveIntensity: 0.3, flatShading: true });
        var mBellyMat = new THREE.MeshStandardMaterial({ color: 0xd0e6ff, flatShading: true });
        var mBody = new THREE.Mesh(new THREE.IcosahedronGeometry(5.5, 2), mBodyMat);
        mBody.scale.set(0.85, 0.85, 2.7);
        momoGroup.add(mBody);
        var mBelly = new THREE.Mesh(new THREE.IcosahedronGeometry(4.6, 2), mBellyMat);
        mBelly.position.set(0, -1.3, 0.8);
        mBelly.scale.set(0.75, 0.65, 2.2);
        momoGroup.add(mBelly);

        // Side fins
        var finGeo = new THREE.BoxGeometry(9, 0.4, 3.2);
        var finL = new THREE.Mesh(finGeo, mBodyMat);
        finL.position.set(-5.2, -1.0, 2.2);
        finL.rotation.set(0, 0.35, -0.2);
        var finR = new THREE.Mesh(finGeo, mBodyMat);
        finR.position.set(5.2, -1.0, 2.2);
        finR.rotation.set(0, -0.35, 0.2);
        momoGroup.add(finL);
        momoGroup.add(finR);

        // Tail flukes pivot
        var tailPivot = new THREE.Group();
        tailPivot.position.set(0, 0.2, -12.5);
        var fluke = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.55, 3.8), mBodyMat);
        fluke.position.z = -1.6;
        tailPivot.add(fluke);
        momoGroup.add(tailPivot);
        scene.add(momoGroup);

        var momo = {
            name: 'Momo the Space Whale',
            desc: 'A wandering space whale, humming as it swims between worlds.',
            group: momoGroup,
            center: new THREE.Vector3(),
            discovered: false,
            discoveryR: 70,
            radius: 16
        };

        // 6. 15 Golden Star Rings along inter-planet routes
        var ringGeo = new THREE.TorusGeometry(6, 0.5, 10, 32);
        var rings = [];
        var pairs = [
            [0, 1], [1, 0], [0, 2], [2, 0],
            [0, 3], [3, 4], [4, 0], [0, 5],
            [5, 1], [2, 6], [6, 4], [7, 0],
            [0, 8], [8, 4], [9, 10]
        ];
        for (var rIdx = 0; rIdx < pairs.length; rIdx++) {
            var pair = pairs[rIdx];
            var p0 = planets[pair[0]];
            var p1 = planets[pair[1]];
            var tRing = 0.42 + (rIdx % 3) * 0.08;
            var rPos = new THREE.Vector3().lerpVectors(p0.center, p1.center, tRing);
            rPos.x += Math.sin(rIdx * 2.3) * 26;
            rPos.y += Math.cos(rIdx * 1.7) * 22;
            rPos.z += Math.sin(rIdx * 3.1) * 26;

            var rMat = new THREE.MeshStandardMaterial({
                color: 0xffe066,
                emissive: 0xffb703,
                emissiveIntensity: 0.9,
                roughness: 0.25,
                metalness: 0.4
            });
            var rMesh = new THREE.Mesh(ringGeo, rMat);
            rMesh.position.copy(rPos);
            rMesh.lookAt(p1.center);

            var rSprite = new THREE.Sprite(new THREE.SpriteMaterial({
                map: SKY.dotTexture(),
                color: 0xffe680,
                transparent: true,
                opacity: 0.5,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            }));
            rSprite.scale.set(18, 18, 1);
            rMesh.add(rSprite);
            scene.add(rMesh);

            rings.push({
                mesh: rMesh,
                mat: rMat,
                sprite: rSprite,
                center: rPos,
                passed: false
            });
        }

        // 7. Shooting stars
        var shootTimer = 3;
        var shootingStars = [];
        var shootGeo = new THREE.BufferGeometry();
        shootGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, -90]), 3));

        function spawnShootingStar() {
            var dir = SKY.randomDir(rand);
            var pos = dir.clone().multiplyScalar(2500);
            var tang = new THREE.Vector3().crossVectors(dir, SKY.UP);
            if (tang.lengthSq() < 0.01) tang.set(1, 0, 0);
            tang.normalize().applyAxisAngle(dir, rand() * Math.PI * 2);
            var mat = new THREE.LineBasicMaterial({ color: 0xfff5d6, transparent: true, opacity: 1 });
            var line = new THREE.Line(shootGeo, mat);
            line.position.copy(pos);
            line.lookAt(pos.clone().add(tang));
            scene.add(line);
            shootingStars.push({ line: line, mat: mat, vel: tang.multiplyScalar(1400), life: 0, maxLife: 1.1 });
        }

        // 8. Zero-Pressure Sky Mail (floating glowing envelope)
        var mailGroup = new THREE.Group();
        var envBody = new THREE.Mesh(
            new THREE.BoxGeometry(3.8, 2.5, 0.45),
            new THREE.MeshStandardMaterial({ color: 0xfff8eb, emissive: 0xffe4b5, emissiveIntensity: 0.5, flatShading: true })
        );
        var envFlap = new THREE.Mesh(
            new THREE.ConeGeometry(1.9, 1.35, 3),
            new THREE.MeshStandardMaterial({ color: 0xff8fab, emissive: 0xff5d8f, emissiveIntensity: 0.35, flatShading: true })
        );
        envFlap.rotation.z = Math.PI;
        envFlap.position.set(0, 0.6, 0.25);
        var seal = new THREE.Mesh(
            new THREE.SphereGeometry(0.45, 8, 6),
            new THREE.MeshBasicMaterial({ color: 0xffd166 })
        );
        seal.position.set(0, -0.05, 0.38);
        var mailGlow = new THREE.Sprite(new THREE.SpriteMaterial({
            map: SKY.dotTexture(),
            color: 0xffe699,
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        }));
        mailGlow.scale.set(16, 16, 1);
        mailGroup.add(envBody, envFlap, seal, mailGlow);
        scene.add(mailGroup);

        var mail = {
            carrying: false,
            fromPlanet: planets[0],
            toPlanet: planets[1],
            deliveredCount: 0,
            pos: new THREE.Vector3(),
            orbitAngle: 0.8,
            respawnTimer: 0,
            mesh: mailGroup
        };

        function spawnNextMail(preferFromPlanet) {
            var fromIdx = preferFromPlanet ? planets.indexOf(preferFromPlanet) : Math.floor(Math.random() * planets.length);
            if (fromIdx < 0) fromIdx = 0;
            var toIdx = (fromIdx + 1 + Math.floor(Math.random() * (planets.length - 1))) % planets.length;
            mail.fromPlanet = planets[fromIdx];
            mail.toPlanet = planets[toIdx];
            mail.carrying = false;
            mail.orbitAngle = Math.random() * Math.PI * 2;
            mailGroup.visible = true;
        }
        // Start first letter hovering right around Verdant Hollow so player sees it early!
        mail.fromPlanet = planets[0];
        mail.toPlanet = planets[8] || planets[1]; // Sakura or Azura
        mail.orbitAngle = 0.55;

        var whaleU = 0;
        var songCooldown = 0;
        var momoSparkTimer = 0;
        var mailSparkTimer = 0;
        var _tangent = new THREE.Vector3();
        var _lookPt = new THREE.Vector3();
        var _sparkPos = new THREE.Vector3();
        var _sparkVel = new THREE.Vector3();
        var _tBot = new THREE.Color();
        var _tMid = new THREE.Color();
        var _tTop = new THREE.Color();
        var _tNebA = new THREE.Color();
        var _tNebB = new THREE.Color();
        var _tSun = new THREE.Color();
        var _tHemiS = new THREE.Color();
        var _tHemiG = new THREE.Color();
        var curNightGlow = SKY_MOODS[0].nightGlow;

        return {
            sunDir: sunDir,
            momo: momo,
            rings: rings,
            mail: mail,
            cycleSkyMood: function () {
                moodMode = (moodMode + 1) % (SKY_MOODS.length + 1);
                if (moodMode === SKY_MOODS.length) return 'Auto Cycle';
                return SKY_MOODS[moodMode].name;
            },
            setSkyMood: function (idx) {
                moodMode = idx % (SKY_MOODS.length + 1);
            },
            applyLighting: function (dirLight, hemiLight, ambLight, dt, t) {
                var mA, mB, f = 0;
                if (moodMode < SKY_MOODS.length) {
                    mA = SKY_MOODS[moodMode];
                    mB = mA;
                } else {
                    var cycle = (t / 45) % SKY_MOODS.length;
                    var iA = Math.floor(cycle);
                    var iB = (iA + 1) % SKY_MOODS.length;
                    f = cycle - iA;
                    mA = SKY_MOODS[iA];
                    mB = SKY_MOODS[iB];
                }
                _tBot.copy(mA.bot).lerp(mB.bot, f);
                _tMid.copy(mA.mid).lerp(mB.mid, f);
                _tTop.copy(mA.top).lerp(mB.top, f);
                _tNebA.copy(mA.nebA).lerp(mB.nebA, f);
                _tNebB.copy(mA.nebB).lerp(mB.nebB, f);
                _tSun.copy(mA.sunCol).lerp(mB.sunCol, f);
                _tHemiS.copy(mA.hemiSky).lerp(mB.hemiSky, f);
                _tHemiG.copy(mA.hemiGnd).lerp(mB.hemiGnd, f);

                var rate = 1 - Math.exp(-2.2 * dt);
                skyUniforms.uColBot.value.lerp(_tBot, rate);
                skyUniforms.uColMid.value.lerp(_tMid, rate);
                skyUniforms.uColTop.value.lerp(_tTop, rate);
                skyUniforms.uNebA.value.lerp(_tNebA, rate);
                skyUniforms.uNebB.value.lerp(_tNebB, rate);
                skyUniforms.uStarAlpha.value = SKY.lerp(skyUniforms.uStarAlpha.value, SKY.lerp(mA.starAlpha, mB.starAlpha, f), rate);

                dirLight.color.lerp(_tSun, rate);
                dirLight.intensity = SKY.lerp(dirLight.intensity, SKY.lerp(mA.sunInt, mB.sunInt, f), rate);
                hemiLight.color.lerp(_tHemiS, rate);
                hemiLight.groundColor.lerp(_tHemiG, rate);
                hemiLight.intensity = SKY.lerp(hemiLight.intensity, SKY.lerp(mA.hemiInt, mB.hemiInt, f), rate);
                ambLight.intensity = SKY.lerp(ambLight.intensity, SKY.lerp(mA.ambInt, mB.ambInt, f), rate);
                sunGlow.material.color.copy(dirLight.color);

                curNightGlow = SKY.lerp(curNightGlow, SKY.lerp(mA.nightGlow, mB.nightGlow, f), rate);
                if (SKY.setNightGlow) SKY.setNightGlow(curNightGlow);
            },
            updateMail: function (dt, t, planePos, callbacks) {
                if (mail.respawnTimer > 0) {
                    mail.respawnTimer -= dt;
                    if (mail.respawnTimer <= 0) {
                        spawnNextMail(mail.toPlanet);
                    }
                    return;
                }
                if (!mail.carrying) {
                    mail.orbitAngle += 0.16 * dt;
                    var fp = mail.fromPlanet;
                    var alt = fp.radius + 17;
                    mail.pos.set(
                        fp.center.x + Math.cos(mail.orbitAngle) * alt,
                        fp.center.y + Math.sin(t * 1.4) * 5 + 10,
                        fp.center.z + Math.sin(mail.orbitAngle) * alt
                    );
                    mailGroup.position.copy(mail.pos);
                    mailGroup.rotation.y = t * 1.6;
                    mailGroup.rotation.z = Math.sin(t * 2.2) * 0.2;

                    mailSparkTimer += dt;
                    if (mailSparkTimer > 0.14 && SKY.fxAdd) {
                        mailSparkTimer = 0;
                        _sparkVel.set((Math.random() - 0.5) * 4, 2 + Math.random() * 2, (Math.random() - 0.5) * 4);
                        SKY.fxAdd.emit({
                            pos: mail.pos,
                            vel: _sparkVel,
                            color: 0xffe680,
                            size: 1.4,
                            endSize: 0.2,
                            life: 1.2,
                            alpha: 0.85
                        });
                    }

                    if (planePos && planePos.distanceTo(mail.pos) < 12) {
                        mail.carrying = true;
                        mailGroup.visible = false;
                        if (callbacks && callbacks.onPickup) callbacks.onPickup(mail.toPlanet);
                    }
                } else {
                    if (planePos && planePos.distanceTo(mail.toPlanet.center) < mail.toPlanet.discoveryR) {
                        mail.carrying = false;
                        mail.deliveredCount++;
                        mail.respawnTimer = 4.0;
                        if (callbacks && callbacks.onDeliver) callbacks.onDeliver(mail.toPlanet, mail.deliveredCount);
                    }
                }
            },
            update: function (dt, t, planePos) {
                skyUniforms.uTime.value = t;

                for (var ci = 0; ci < driftClouds.length; ci++) {
                    var dc = driftClouds[ci];
                    dc.group.position.y = dc.basePos.y + Math.sin(t * 0.35 + dc.phase) * dc.amp;
                }

                // Whale swim
                whaleU = (whaleU + (12 * dt) / whaleLen) % 1;
                whaleCurve.getPointAt(whaleU, momo.center);
                whaleCurve.getTangentAt(whaleU, _tangent);
                momoGroup.position.copy(momo.center);
                momoGroup.position.y += Math.sin(t * 1.4) * 1.4;
                _lookPt.copy(momoGroup.position).add(_tangent);
                momoGroup.lookAt(_lookPt);
                tailPivot.rotation.x = Math.sin(t * 3.2) * 0.45;
                finL.rotation.z = -0.2 + Math.sin(t * 1.8) * 0.15;
                finR.rotation.z = 0.2 - Math.sin(t * 1.8) * 0.15;

                momoSparkTimer += dt;
                if (momoSparkTimer > 0.12 && SKY.fxAdd) {
                    momoSparkTimer = 0;
                    _sparkPos.copy(momoGroup.position).addScaledVector(_tangent, -12);
                    _sparkPos.x += (Math.random() - 0.5) * 6;
                    _sparkPos.y += (Math.random() - 0.5) * 4;
                    _sparkPos.z += (Math.random() - 0.5) * 6;
                    _sparkVel.copy(_tangent).multiplyScalar(-2);
                    SKY.fxAdd.emit({
                        pos: _sparkPos,
                        vel: _sparkVel,
                        color: 0x99d9ff,
                        size: 1.6,
                        endSize: 0.2,
                        life: 2.5,
                        alpha: 0.8
                    });
                }

                if (songCooldown > 0) songCooldown -= dt;
                if (planePos && songCooldown <= 0 && planePos.distanceTo(momo.center) < 150) {
                    songCooldown = 10;
                    if (SKY.audio) SKY.audio.whaleSong();
                }

                // Star rings gentle rotation
                for (var ri = 0; ri < rings.length; ri++) {
                    rings[ri].mesh.rotateZ(0.8 * dt);
                }

                // Shooting stars
                shootTimer -= dt;
                if (shootTimer <= 0) {
                    shootTimer = 4 + rand() * 5;
                    spawnShootingStar();
                }
                for (var si = shootingStars.length - 1; si >= 0; si--) {
                    var ss = shootingStars[si];
                    ss.life += dt;
                    ss.line.position.addScaledVector(ss.vel, dt);
                    ss.mat.opacity = Math.max(0, 1 - ss.life / ss.maxLife);
                    if (ss.life >= ss.maxLife) {
                        scene.remove(ss.line);
                        ss.mat.dispose();
                        shootingStars.splice(si, 1);
                    }
                }
            }
        };
    };
})();
