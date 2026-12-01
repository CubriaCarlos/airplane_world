(function () {
    'use strict';
    var SKY = window.SKY = window.SKY || {};

    SKY.nightGlowMats = [];
    SKY.registerNightGlow = function (mat, dayIntensity, nightIntensity) {
        SKY.nightGlowMats.push({
            mat: mat,
            day: dayIntensity !== undefined ? dayIntensity : 0.4,
            night: nightIntensity !== undefined ? nightIntensity : 1.5
        });
        return mat;
    };
    SKY.setNightGlow = function (amount) {
        for (var i = 0; i < SKY.nightGlowMats.length; i++) {
            var e = SKY.nightGlowMats[i];
            if (e.mat.emissiveIntensity !== undefined) {
                e.mat.emissiveIntensity = SKY.lerp(e.day, e.night, amount);
            } else if (e.mat.opacity !== undefined) {
                e.mat.opacity = SKY.lerp(e.day, e.night, amount);
            }
        }
    };

    var _tmpDir = new THREE.Vector3();
    var _tmpAxis = new THREE.Vector3();
    var _tmpCross = new THREE.Vector3();
    var _tmpMat = new THREE.Matrix4();
    var _tmpPos = new THREE.Vector3();
    var _tmpQuat = new THREE.Quaternion();
    var _tmpScale = new THREE.Vector3();
    var _tmpInvQ = new THREE.Quaternion();
    var _tmpColor = new THREE.Color();
    var _cA = new THREE.Color();
    var _cB = new THREE.Color();

    function samplePalette(palette, t, outColor) {
        t = SKY.clamp(t, 0, 1);
        if (t <= palette[0].t) {
            outColor.setHex(palette[0].c);
            return outColor;
        }
        var last = palette[palette.length - 1];
        if (t >= last.t) {
            outColor.setHex(last.c);
            return outColor;
        }
        for (var i = 0; i < palette.length - 1; i++) {
            var a = palette[i];
            var b = palette[i + 1];
            if (t >= a.t && t <= b.t) {
                var f = (t - a.t) / Math.max(0.0001, b.t - a.t);
                _cA.setHex(a.c);
                _cB.setHex(b.c);
                outColor.copy(_cA).lerp(_cB, f);
                return outColor;
            }
        }
        outColor.setHex(last.c);
        return outColor;
    }

    SKY.makePlanet = function (cfg) {
        var rand = SKY.rng(cfg.seed || 1);
        var center = cfg.center.clone();
        var radius = cfg.radius;
        var detail = cfg.detail !== undefined ? cfg.detail : 5;
        var heightFn = cfg.heightFn || function () { return radius; };

        var group = new THREE.Group();
        group.position.copy(center);

        // Random tilted spin axis
        var spinAxis = SKY.randomDir(rand);
        var spin = cfg.spin !== undefined ? cfg.spin : 0.015;

        // Build terrain mesh if palette provided (Gas giant skips standard terrain)
        if (!cfg.noTerrain) {
            var geo = new THREE.IcosahedronGeometry(radius, detail);
            var posAttr = geo.attributes.position;
            var count = posAttr.count;
            var colors = new Float32Array(count * 3);
            var hMin = cfg.hMin !== undefined ? cfg.hMin : radius * 0.94;
            var hMax = cfg.hMax !== undefined ? cfg.hMax : radius * 1.08;
            var palette = cfg.palette || [{ t: 0, c: 0x6ec97a }, { t: 1, c: 0xa8e69c }];

            for (var i = 0; i < count; i++) {
                _tmpDir.fromBufferAttribute(posAttr, i).normalize();
                var r = heightFn(_tmpDir);
                posAttr.setXYZ(i, _tmpDir.x * r, _tmpDir.y * r, _tmpDir.z * r);

                var ht = (r - hMin) / Math.max(0.001, hMax - hMin);
                samplePalette(palette, ht, _tmpColor);
                colors[i * 3] = _tmpColor.r;
                colors[i * 3 + 1] = _tmpColor.g;
                colors[i * 3 + 2] = _tmpColor.b;
            }
            geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            geo.computeVertexNormals();

            var mat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                flatShading: true,
                roughness: 0.88,
                metalness: 0.04
            });
            var mesh = new THREE.Mesh(geo, mat);
            group.add(mesh);
        }

        // Orbiting clouds on separate pivot at center
        var cloudPivot = new THREE.Group();
        cloudPivot.position.copy(center);
        var cloudAxis = SKY.randomDir(rand);
        var cloudSpeed = 0.02 + rand() * 0.025;
        var cloudCount = cfg.cloudCount !== undefined ? cfg.cloudCount : 8;

        for (var c = 0; c < cloudCount; c++) {
            var cDir = SKY.randomDir(rand);
            var alt = radius + 10 + rand() * 10;
            var cl = SKY.makeCloud(rand, 2.8 + rand() * 2.4);
            cl.position.copy(cDir).multiplyScalar(alt);
            SKY.alignToNormal(cl, cDir, rand() * Math.PI * 2);
            cloudPivot.add(cl);
        }

        var planet = {
            name: cfg.name,
            desc: cfg.desc,
            center: center,
            radius: radius,
            group: group,
            cloudPivot: cloudPivot,
            spinAxis: spinAxis,
            spin: spin,
            cloudAxis: cloudAxis,
            cloudSpeed: cloudSpeed,
            heightAt: heightFn,
            discovered: false,
            zoneR: radius * 2.2 + 50,
            fullR: radius * 1.4 + 20,
            discoveryR: radius * 1.6 + 25,
            clearance: cfg.clearance || 0,
            updaters: [],
            extraColliders: []
        };

        planet.worldToLocalDir = function (worldDir, out) {
            _tmpInvQ.copy(group.quaternion).invert();
            return (out || new THREE.Vector3()).copy(worldDir).applyQuaternion(_tmpInvQ).normalize();
        };

        planet.placeOnSurface = function (obj, dir, offset, spinAngle) {
            var d = dir.clone().normalize();
            var h = heightFn(d) + (offset || 0);
            obj.position.copy(d).multiplyScalar(h);
            SKY.alignToNormal(obj, d, spinAngle);
            group.add(obj);
            return obj;
        };

        planet.scatterInstanced = function (parts, count, filter, scaleMin, scaleMax, offset) {
            // parts: array of { geometry, material } sharing transforms
            var matrices = [];
            var attempts = 0;
            var maxAttempts = count * 12;
            while (matrices.length < count && attempts < maxAttempts) {
                attempts++;
                SKY.randomDir(rand, _tmpDir);
                var h = heightFn(_tmpDir);
                if (filter && !filter(_tmpDir, h)) continue;
                _tmpPos.copy(_tmpDir).multiplyScalar(h + (offset || 0));
                _tmpQuat.setFromUnitVectors(SKY.UP, _tmpDir);
                var spinQ = new THREE.Quaternion().setFromAxisAngle(SKY.UP, rand() * Math.PI * 2);
                _tmpQuat.multiply(spinQ);
                var sc = scaleMin + rand() * (scaleMax - scaleMin);
                _tmpScale.set(sc, sc, sc);
                var m = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
                matrices.push(m);
            }
            if (matrices.length === 0) return [];
            var meshes = [];
            for (var p = 0; p < parts.length; p++) {
                var im = new THREE.InstancedMesh(parts[p].geometry, parts[p].material, matrices.length);
                for (var k = 0; k < matrices.length; k++) {
                    im.setMatrixAt(k, matrices[k]);
                }
                im.instanceMatrix.needsUpdate = true;
                group.add(im);
                meshes.push(im);
            }
            return meshes;
        };

        planet.addWalker = function (obj, speed, startDir, extraFn) {
            var dir = (startDir || SKY.randomDir(rand)).clone().normalize();
            // Pick tangent heading perpendicular to dir
            var ref = Math.abs(dir.y) < 0.8 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
            var heading = new THREE.Vector3().crossVectors(ref, dir).normalize();
            var turnTimer = 2 + rand() * 4;
            var phase = rand() * Math.PI * 2;
            var rightV = new THREE.Vector3();
            var axisV = new THREE.Vector3();
            var mat4 = new THREE.Matrix4();

            group.add(obj);
            planet.updaters.push(function (dt, t) {
                turnTimer -= dt;
                if (turnTimer <= 0) {
                    turnTimer = 2 + rand() * 5;
                    var turnAng = (rand() - 0.5) * 1.4;
                    heading.applyAxisAngle(dir, turnAng).normalize();
                }
                axisV.crossVectors(dir, heading);
                if (axisV.lengthSq() > 0.0001) {
                    axisV.normalize();
                    var angle = (speed * dt) / radius;
                    dir.applyAxisAngle(axisV, angle).normalize();
                    heading.applyAxisAngle(axisV, angle);
                    // Re-orthogonalize heading
                    heading.addScaledVector(dir, -heading.dot(dir)).normalize();
                }

                var h = heightFn(dir);
                obj.position.copy(dir).multiplyScalar(h);
                rightV.crossVectors(dir, heading).normalize();
                mat4.makeBasis(rightV, dir, heading);
                obj.quaternion.setFromRotationMatrix(mat4);
                if (extraFn) extraFn(obj, dt, t, phase, dir, h);
            });
        };

        planet.update = function (dt, t) {
            if (spin !== 0) {
                group.rotateOnAxis(spinAxis, spin * dt);
            }
            if (cloudSpeed !== 0) {
                cloudPivot.rotateOnAxis(cloudAxis, cloudSpeed * dt);
            }
            for (var i = 0; i < planet.updaters.length; i++) {
                planet.updaters[i](dt, t);
            }
        };

        return planet;
    };

    // Helper: place object on a great circle
    function orientOnCircle(obj, normal, uVec, vVec, angle, alt, wobbleRoll) {
        var c = Math.cos(angle);
        var s = Math.sin(angle);
        var dir = _tmpDir.set(
            uVec.x * c + vVec.x * s,
            uVec.y * c + vVec.y * s,
            uVec.z * c + vVec.z * s
        ).normalize();
        // Forward tangent = d(dir)/d(angle)
        var fwd = new THREE.Vector3(
            -uVec.x * s + vVec.x * c,
            -uVec.y * s + vVec.y * c,
            -uVec.z * s + vVec.z * c
        ).normalize();
        var right = new THREE.Vector3().crossVectors(dir, fwd).normalize();
        obj.position.copy(dir).multiplyScalar(alt);
        _tmpMat.makeBasis(right, dir, fwd);
        obj.quaternion.setFromRotationMatrix(_tmpMat);
        if (wobbleRoll) {
            obj.rotateZ(wobbleRoll);
        }
    }

    // 1. VERDANT HOLLOW
    function makeVerdantHollow() {
        var r = 40;
        var rand = SKY.rng(101);
        var waterR = r * 0.995;
        var p = SKY.makePlanet({
            name: 'Verdant Hollow',
            desc: 'Windmills hum, sheep wander and a little train never stops.',
            center: new THREE.Vector3(0, 0, 0),
            radius: r,
            seed: 101,
            spin: 0.008,
            clearance: 8,
            hMin: r * 0.96,
            hMax: r * 1.07,
            heightFn: function (d) {
                var n = SKY.fbm(d.x * 2.3 + 1.2, d.y * 2.3 - 0.5, d.z * 2.3 + 0.7, 4);
                return r * (1 + n * 0.065);
            },
            palette: [
                { t: 0.0, c: 0xe6d6a3 }, // sandy shore
                { t: 0.35, c: 0x7fd67a }, // bright meadow
                { t: 0.68, c: 0x64bf6c }, // lush grass
                { t: 1.0, c: 0x99e08b }   // hilltop pastel
            ]
        });

        // Lakes sphere
        var lakeMesh = new THREE.Mesh(
            new THREE.IcosahedronGeometry(waterR, 4),
            new THREE.MeshStandardMaterial({
                color: 0x5cc8ff,
                roughness: 0.25,
                metalness: 0.05,
                transparent: true,
                opacity: 0.82
            })
        );
        p.group.add(lakeMesh);

        // Trees (2 green variants)
        var trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.4, 6);
        trunkGeo.translate(0, 0.7, 0);
        var trunkMat = new THREE.MeshStandardMaterial({ color: 0x9c6b49, flatShading: true, roughness: 0.9 });
        var crownGeo1 = new THREE.IcosahedronGeometry(1.05, 1);
        crownGeo1.translate(0, 2.0, 0);
        var crownMat1 = new THREE.MeshStandardMaterial({ color: 0x4fb866, flatShading: true, roughness: 0.85 });
        var crownMat2 = new THREE.MeshStandardMaterial({ color: 0x7ad678, flatShading: true, roughness: 0.85 });

        p.scatterInstanced(
            [{ geometry: trunkGeo, material: trunkMat }, { geometry: crownGeo1, material: crownMat1 }],
            24, function (d, h) { return h > waterR + 0.35; }, 0.85, 1.35
        );
        p.scatterInstanced(
            [{ geometry: trunkGeo, material: trunkMat }, { geometry: crownGeo1, material: crownMat2 }],
            18, function (d, h) { return h > waterR + 0.35; }, 0.8, 1.3
        );

        // Flowers
        var flowerGeo = new THREE.IcosahedronGeometry(0.28, 0);
        flowerGeo.translate(0, 0.2, 0);
        p.scatterInstanced(
            [{ geometry: flowerGeo, material: new THREE.MeshStandardMaterial({ color: 0xffb3c6, flatShading: true }) }],
            45, function (d, h) { return h > waterR + 0.2; }, 0.7, 1.3
        );
        p.scatterInstanced(
            [{ geometry: flowerGeo, material: new THREE.MeshStandardMaterial({ color: 0xffe875, flatShading: true }) }],
            40, function (d, h) { return h > waterR + 0.2; }, 0.7, 1.3
        );

        // Rocks
        var rockGeo = new THREE.DodecahedronGeometry(0.6, 0);
        rockGeo.translate(0, 0.25, 0);
        p.scatterInstanced(
            [{ geometry: rockGeo, material: new THREE.MeshStandardMaterial({ color: 0xa6adb8, flatShading: true, roughness: 0.95 }) }],
            22, function (d, h) { return h > waterR + 0.1; }, 0.6, 1.4
        );

        // 6 cute houses
        var houseMat = new THREE.MeshStandardMaterial({ color: 0xfff3e0, flatShading: true, roughness: 0.8 });
        var roofMat = new THREE.MeshStandardMaterial({ color: 0xe66a6a, flatShading: true, roughness: 0.8 });
        var winMat = SKY.registerNightGlow(new THREE.MeshStandardMaterial({
            color: 0xffe57f,
            emissive: 0xffc947,
            emissiveIntensity: 0.7
        }), 0.45, 2.0);
        for (var hi = 0; hi < 6; hi++) {
            var hDir = SKY.randomDir(rand);
            if (p.heightAt(hDir) <= waterR + 0.4) { hi--; continue; }
            var hg = new THREE.Group();
            var body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 1.8), houseMat);
            body.position.y = 0.7;
            hg.add(body);
            var roof = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.3, 4), roofMat);
            roof.position.y = 2.05;
            roof.rotation.y = Math.PI * 0.25;
            hg.add(roof);
            var win = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), winMat);
            win.position.set(0, 0.75, 0.91);
            hg.add(win);
            p.placeOnSurface(hg, hDir, -0.1, rand() * Math.PI * 2);
        }

        // 4 Windmills
        var wmTowerMat = new THREE.MeshStandardMaterial({ color: 0xf7efe3, flatShading: true });
        var wmRoofMat = new THREE.MeshStandardMaterial({ color: 0x628ec9, flatShading: true });
        var bladeMat = new THREE.MeshStandardMaterial({ color: 0xffe9ba, flatShading: true });
        var bladeHubs = [];
        for (var wi = 0; wi < 4; wi++) {
            var wDir = SKY.randomDir(rand);
            if (p.heightAt(wDir) <= waterR + 0.5) { wi--; continue; }
            var wg = new THREE.Group();
            var tower = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.25, 4.2, 7), wmTowerMat);
            tower.position.y = 2.1;
            wg.add(tower);
            var cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.1, 7), wmRoofMat);
            cap.position.y = 4.65;
            wg.add(cap);
            var hub = new THREE.Group();
            hub.position.set(0, 3.6, 0.9);
            for (var b = 0; b < 4; b++) {
                var blade = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.4, 0.08), bladeMat);
                blade.position.y = 1.25;
                var arm = new THREE.Group();
                arm.rotation.z = (b * Math.PI) / 2;
                arm.add(blade);
                hub.add(arm);
            }
            wg.add(hub);
            bladeHubs.push(hub);
            p.placeOnSurface(wg, wDir, -0.15, rand() * Math.PI * 2);
        }
        p.updaters.push(function (dt) {
            for (var i = 0; i < bladeHubs.length; i++) {
                bladeHubs[i].rotation.z += 1.5 * dt;
            }
        });

        // 15 Sheep walkers
        var sheepWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true });
        var sheepBlack = new THREE.MeshStandardMaterial({ color: 0x3b3533, flatShading: true });
        var sheepBodyGeo = new THREE.IcosahedronGeometry(0.5, 1);
        var sheepHeadGeo = new THREE.IcosahedronGeometry(0.26, 0);
        for (var si = 0; si < 15; si++) {
            var sg = new THREE.Group();
            var sb = new THREE.Mesh(sheepBodyGeo, sheepWhite);
            sb.position.y = 0.55;
            sb.scale.set(0.9, 0.85, 1.2);
            sg.add(sb);
            var sh = new THREE.Mesh(sheepHeadGeo, sheepBlack);
            sh.position.set(0, 0.72, 0.58);
            sg.add(sh);
            p.addWalker(sg, 1.6 + rand() * 0.8, null, function (obj, dt, t, phase) {
                obj.children[0].position.y = 0.55 + Math.abs(Math.sin(t * 5 + phase)) * 0.14;
            });
        }

        // Elevated Ring Railway + 4-car Train
        var railR = r * 1.07 + 2;
        var railGroup = new THREE.Group();
        railGroup.rotation.set(0.45, 0.2, 0.35);
        p.group.add(railGroup);

        var railMesh = new THREE.Mesh(
            new THREE.TorusGeometry(railR, 0.18, 6, 96),
            new THREE.MeshStandardMaterial({ color: 0x7d6e63, flatShading: true })
        );
        railMesh.rotation.x = Math.PI * 0.5;
        railGroup.add(railMesh);

        // Support posts
        var postGeo = new THREE.CylinderGeometry(0.14, 0.18, 4.5, 5);
        var postMat = new THREE.MeshStandardMaterial({ color: 0x8f7c6e, flatShading: true });
        for (var pi = 0; pi < 24; pi++) {
            var pa = (pi / 24) * Math.PI * 2;
            var post = new THREE.Mesh(postGeo, postMat);
            post.position.set(Math.cos(pa) * railR, 0, Math.sin(pa) * railR);
            var pDir = post.position.clone().normalize();
            post.position.copy(pDir).multiplyScalar(railR - 2.1);
            SKY.alignToNormal(post, pDir);
            railGroup.add(post);
        }

        var trainColors = [0xe85d5d, 0xf5b942, 0x62b6cb, 0x95d5b2];
        var trainCars = [];
        for (var tc = 0; tc < 4; tc++) {
            var car = new THREE.Group();
            var cBody = new THREE.Mesh(
                new THREE.BoxGeometry(1.1, 1.0, 2.0),
                new THREE.MeshStandardMaterial({ color: trainColors[tc], flatShading: true })
            );
            cBody.position.y = 0.65;
            car.add(cBody);
            if (tc === 0) {
                var funnel = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.22, 0.16, 0.8, 6),
                    new THREE.MeshStandardMaterial({ color: 0x403d39, flatShading: true })
                );
                funnel.position.set(0, 1.4, 0.55);
                car.add(funnel);
            }
            railGroup.add(car);
            trainCars.push(car);
        }

        var trainAngle = 0;
        var smokeTimer = 0;
        var _smokePos = new THREE.Vector3();
        var _smokeVel = new THREE.Vector3();
        var _uRail = new THREE.Vector3(1, 0, 0);
        var _vRail = new THREE.Vector3(0, 0, 1);
        var _nRail = new THREE.Vector3(0, 1, 0);

        p.updaters.push(function (dt) {
            trainAngle += 0.25 * dt;
            for (var i = 0; i < trainCars.length; i++) {
                var a = trainAngle - i * 0.06;
                orientOnCircle(trainCars[i], _nRail, _uRail, _vRail, a, railR + 0.15, 0);
            }
            smokeTimer += dt;
            if (smokeTimer > 0.18 && SKY.fxSoft) {
                smokeTimer = 0;
                trainCars[0].getWorldPosition(_smokePos);
                _smokeVel.copy(_smokePos).sub(p.center).normalize().multiplyScalar(3.5);
                _smokePos.addScaledVector(_smokeVel, 0.35);
                SKY.fxSoft.emit({
                    pos: _smokePos,
                    vel: _smokeVel,
                    color: 0xffffff,
                    size: 1.0,
                    endSize: 2.8,
                    life: 2.2,
                    alpha: 0.55,
                    drag: 0.8
                });
            }
        });

        // Flock of 8 birds
        var birdMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, side: THREE.DoubleSide, flatShading: true });
        var wingGeo = new THREE.BufferGeometry();
        wingGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
            0, 0, 0.35,  0.85, 0, -0.1,  0, 0, -0.35
        ]), 3));
        wingGeo.computeVertexNormals();
        var birds = [];
        for (var bi = 0; bi < 8; bi++) {
            var bg = new THREE.Group();
            var wR = new THREE.Mesh(wingGeo, birdMat);
            var wL = new THREE.Mesh(wingGeo, birdMat);
            wL.scale.x = -1;
            bg.add(wR);
            bg.add(wL);
            p.group.add(bg);
            birds.push({ group: bg, wR: wR, wL: wL, offset: bi * 0.22 + rand() * 0.15, phase: rand() * 6 });
        }
        var bU = new THREE.Vector3(0.6, 0.8, 0).normalize();
        var bV = new THREE.Vector3(0, 0, 1);
        var bN = new THREE.Vector3().crossVectors(bU, bV).normalize();
        bV.crossVectors(bN, bU).normalize();

        p.updaters.push(function (dt, t) {
            var baseA = t * 0.22;
            for (var i = 0; i < birds.length; i++) {
                var b = birds[i];
                var ang = baseA + b.offset;
                var alt = r + 14 + Math.sin(t * 1.4 + b.phase) * 1.5;
                orientOnCircle(b.group, bN, bU, bV, ang, alt, 0);
                var flap = Math.sin(t * 11 + b.phase) * 0.65;
                b.wR.rotation.z = flap;
                b.wL.rotation.z = -flap;
            }
        });

        return p;
    }

    // 2. AZURA
    function makeAzura() {
        var r = 45;
        var rand = SKY.rng(202);
        var islandDirs = [];
        for (var ii = 0; ii < 5; ii++) {
            islandDirs.push(SKY.randomDir(rand));
        }

        var p = SKY.makePlanet({
            name: 'Azura',
            desc: 'An ocean world. Follow the lighthouse beam and watch for whales.',
            center: new THREE.Vector3(380, 60, -120),
            radius: r,
            seed: 202,
            spin: 0.006,
            clearance: 4,
            hMin: r * 0.90,
            hMax: r * 1.12,
            heightFn: function (d) {
                var n = SKY.fbm(d.x * 2.5 + 3.1, d.y * 2.5, d.z * 2.5 - 2.0, 3);
                var bump = 0;
                for (var k = 0; k < islandDirs.length; k++) {
                    var dot = d.dot(islandDirs[k]);
                    if (dot > 0.72) {
                        var t = SKY.smoothstep(0.72, 0.98, dot);
                        bump += t * (k === 0 ? 0.14 : 0.10);
                    }
                }
                return r * (0.93 + n * 0.06 + bump);
            },
            palette: [
                { t: 0.0, c: 0x2b7a9b },
                { t: 0.44, c: 0xf7e3a8 }, // sand
                { t: 0.65, c: 0x89d97e }, // island grass
                { t: 1.0, c: 0x62ba70 }
            ]
        });

        // Animated ocean sphere
        var oceanGeo = new THREE.IcosahedronGeometry(r, 4);
        var oPos = oceanGeo.attributes.position;
        var baseDirs = new Float32Array(oPos.count * 3);
        for (var vi = 0; vi < oPos.count; vi++) {
            _tmpDir.fromBufferAttribute(oPos, vi).normalize();
            baseDirs[vi * 3] = _tmpDir.x;
            baseDirs[vi * 3 + 1] = _tmpDir.y;
            baseDirs[vi * 3 + 2] = _tmpDir.z;
        }
        var oceanMesh = new THREE.Mesh(
            oceanGeo,
            new THREE.MeshStandardMaterial({
                color: 0x3ec6e0,
                roughness: 0.2,
                metalness: 0.1,
                transparent: true,
                opacity: 0.85,
                flatShading: true
            })
        );
        p.group.add(oceanMesh);

        p.updaters.push(function (dt, t) {
            for (var i = 0; i < oPos.count; i++) {
                var bx = baseDirs[i * 3];
                var by = baseDirs[i * 3 + 1];
                var bz = baseDirs[i * 3 + 2];
                var wave = Math.sin(bx * 6 + t * 2.1) * Math.cos(bz * 6 - t * 1.7) * 0.35;
                var rr = r + wave;
                oPos.setXYZ(i, bx * rr, by * rr, bz * rr);
            }
            oPos.needsUpdate = true;
            oceanGeo.computeVertexNormals();
        });

        // Palm trees on islands
        var palmTrunk = new THREE.CylinderGeometry(0.14, 0.25, 2.6, 5);
        palmTrunk.translate(0, 1.3, 0);
        var palmLeaf = new THREE.ConeGeometry(1.25, 0.55, 5);
        palmLeaf.translate(0, 2.7, 0);
        p.scatterInstanced(
            [
                { geometry: palmTrunk, material: new THREE.MeshStandardMaterial({ color: 0xa67c52, flatShading: true }) },
                { geometry: palmLeaf, material: new THREE.MeshStandardMaterial({ color: 0x5cc96b, flatShading: true }) }
            ],
            26, function (d, h) { return h > r + 0.5; }, 0.85, 1.3
        );

        // Lighthouse on biggest island (islandDirs[0])
        var lh = new THREE.Group();
        var lhRed = new THREE.MeshStandardMaterial({ color: 0xf25f5c, flatShading: true });
        var lhWhite = new THREE.MeshStandardMaterial({ color: 0xfff8f0, flatShading: true });
        for (var seg = 0; seg < 4; seg++) {
            var segMesh = new THREE.Mesh(
                new THREE.CylinderGeometry(1.1 - seg * 0.12, 1.25 - seg * 0.12, 1.3, 8),
                seg % 2 === 0 ? lhWhite : lhRed
            );
            segMesh.position.y = 0.65 + seg * 1.3;
            lh.add(segMesh);
        }
        var lamp = new THREE.Mesh(
            new THREE.CylinderGeometry(0.75, 0.75, 0.9, 8),
            new THREE.MeshBasicMaterial({ color: 0xfff2a6 })
        );
        lamp.position.y = 5.6;
        lh.add(lamp);
        var lhCap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.9, 8), lhRed);
        lhCap.position.y = 6.45;
        lh.add(lhCap);

        var beamGroup = new THREE.Group();
        beamGroup.position.y = 5.6;
        var beamGeo = new THREE.ConeGeometry(4.5, 24, 16, 1, true);
        beamGeo.translate(0, -12, 0);
        beamGeo.rotateX(Math.PI * 0.5);
        var beamMat = SKY.registerNightGlow(new THREE.MeshBasicMaterial({
            color: 0xfff099,
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide
        }), 0.16, 0.42);
        var b1 = new THREE.Mesh(beamGeo, beamMat);
        var b2 = new THREE.Mesh(beamGeo, beamMat);
        b2.rotation.y = Math.PI;
        beamGroup.add(b1);
        beamGroup.add(b2);
        lh.add(beamGroup);
        p.placeOnSurface(lh, islandDirs[0], -0.2);

        p.updaters.push(function (dt) {
            beamGroup.rotation.y += 1.1 * dt;
        });

        // 5 Sailboats
        var hullMat = new THREE.MeshStandardMaterial({ color: 0xd97d54, flatShading: true });
        var sailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, side: THREE.DoubleSide });
        var boats = [];
        for (var bi = 0; bi < 5; bi++) {
            var bg = new THREE.Group();
            var hull = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 2.2), hullMat);
            hull.position.y = 0.2;
            bg.add(hull);
            var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 5), hullMat);
            mast.position.y = 1.4;
            bg.add(mast);
            var sail = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.8, 3), sailMat);
            sail.position.set(0, 1.5, 0.1);
            sail.scale.set(0.15, 1, 1);
            bg.add(sail);
            p.group.add(bg);

            var bn = SKY.randomDir(rand);
            var bu = new THREE.Vector3().crossVectors(bn, Math.abs(bn.y) < 0.8 ? SKY.UP : new THREE.Vector3(1, 0, 0)).normalize();
            var bv = new THREE.Vector3().crossVectors(bn, bu).normalize();
            boats.push({ mesh: bg, n: bn, u: bu, v: bv, angle: rand() * Math.PI * 2, speed: 0.06 + rand() * 0.05, phase: rand() * 6 });
        }
        p.updaters.push(function (dt, t) {
            for (var i = 0; i < boats.length; i++) {
                var b = boats[i];
                b.angle += b.speed * dt;
                orientOnCircle(b.mesh, b.n, b.u, b.v, b.angle, r + 0.15, Math.sin(t * 2.4 + b.phase) * 0.14);
            }
        });

        // 3 Breaching whales
        var whaleMat = new THREE.MeshStandardMaterial({ color: 0x4b749f, flatShading: true });
        var bellyMat = new THREE.MeshStandardMaterial({ color: 0xbde0fe, flatShading: true });
        var whales = [];
        var _splashPos = new THREE.Vector3();
        var _splashVel = new THREE.Vector3();

        for (var wi = 0; wi < 3; wi++) {
            var wg = new THREE.Group();
            var wb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), whaleMat);
            wb.scale.set(0.85, 0.85, 2.2);
            wg.add(wb);
            var wBelly = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 1), bellyMat);
            wBelly.position.set(0, -0.35, 0.2);
            wBelly.scale.set(0.75, 0.6, 1.7);
            wg.add(wBelly);
            var wTail = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 1.1), whaleMat);
            wTail.position.set(0, 0.1, -3.3);
            wg.add(wTail);
            p.group.add(wg);

            var wn = SKY.randomDir(rand);
            var wu = new THREE.Vector3().crossVectors(wn, Math.abs(wn.y) < 0.8 ? SKY.UP : new THREE.Vector3(1, 0, 0)).normalize();
            var wv = new THREE.Vector3().crossVectors(wn, wu).normalize();
            whales.push({
                mesh: wg, n: wn, u: wu, v: wv,
                angle: rand() * Math.PI * 2,
                timer: rand() * 8,
                wasOut: false
            });
        }

        function emitSplash(whaleObj) {
            if (!SKY.fxSoft) return;
            whaleObj.mesh.getWorldPosition(_splashPos);
            var upN = _splashPos.clone().sub(p.center).normalize();
            for (var s = 0; s < 14; s++) {
                _splashVel.copy(upN).multiplyScalar(6 + Math.random() * 6);
                _splashVel.x += (Math.random() - 0.5) * 6;
                _splashVel.y += (Math.random() - 0.5) * 6;
                _splashVel.z += (Math.random() - 0.5) * 6;
                SKY.fxSoft.emit({
                    pos: _splashPos,
                    vel: _splashVel,
                    color: 0xeaf8ff,
                    size: 1.4,
                    endSize: 0.4,
                    life: 1.4,
                    alpha: 0.75,
                    gravity: { center: p.center, strength: 12 }
                });
            }
        }

        p.updaters.push(function (dt) {
            for (var i = 0; i < whales.length; i++) {
                var w = whales[i];
                w.timer = (w.timer + dt) % 9.0;
                w.angle += 0.12 * dt;
                var alt = r - 2.2;
                var pitch = 0;
                var out = false;
                if (w.timer < 3.0) {
                    out = true;
                    var u = w.timer / 3.0;
                    var arc = Math.sin(u * Math.PI);
                    alt = r - 1.5 + arc * 9.5;
                    pitch = Math.cos(u * Math.PI) * 0.7;
                }
                if (out !== w.wasOut) {
                    emitSplash(w);
                    w.wasOut = out;
                }
                orientOnCircle(w.mesh, w.n, w.u, w.v, w.angle, alt, 0);
                w.mesh.rotateX(-pitch);
            }
        });

        return p;
    }

    // 3. DUNEHOLD
    function makeDunehold() {
        var r = 38;
        var rand = SKY.rng(303);
        var oasisDir = new THREE.Vector3(0.3, 0.85, 0.42).normalize();
        var p = SKY.makePlanet({
            name: 'Dunehold',
            desc: 'Golden dunes, ancient pyramids and drifting hot-air balloons.',
            center: new THREE.Vector3(-350, -40, 200),
            radius: r,
            seed: 303,
            spin: 0.007,
            clearance: 6,
            hMin: r * 0.94,
            hMax: r * 1.07,
            heightFn: function (d) {
                var ridge = Math.sin(d.x * 11 + d.z * 7) * 0.025;
                var n = SKY.fbm(d.x * 2.1, d.y * 2.1, d.z * 2.1, 3);
                var oasisDip = 0;
                var dot = d.dot(oasisDir);
                if (dot > 0.93) oasisDip = -SKY.smoothstep(0.93, 0.99, dot) * 0.05;
                return r * (1 + ridge + n * 0.045 + oasisDip);
            },
            palette: [
                { t: 0.0, c: 0xd9a86c },
                { t: 0.5, c: 0xf4c97d },
                { t: 1.0, c: 0xfbe0a6 }
            ]
        });

        // 3 Pyramids
        var pyrMat = new THREE.MeshStandardMaterial({ color: 0xe6b566, flatShading: true, roughness: 0.9 });
        var pyrDirs = [
            new THREE.Vector3(0.8, 0.3, 0.5).normalize(),
            new THREE.Vector3(-0.7, 0.5, -0.4).normalize(),
            new THREE.Vector3(0.1, -0.8, 0.5).normalize()
        ];
        for (var pi = 0; pi < 3; pi++) {
            var pyr = new THREE.Mesh(new THREE.ConeGeometry(4.2 - pi * 0.6, 5.2 - pi * 0.7, 4), pyrMat);
            pyr.position.y = 2.0;
            var pg = new THREE.Group();
            pg.add(pyr);
            p.placeOnSurface(pg, pyrDirs[pi], -0.4, rand() * Math.PI);
        }

        // Oasis pool + palms
        var oasisPool = new THREE.Mesh(
            new THREE.CylinderGeometry(3.4, 3.4, 0.3, 14),
            new THREE.MeshStandardMaterial({ color: 0x45c4d9, roughness: 0.2, transparent: true, opacity: 0.88 })
        );
        p.placeOnSurface(oasisPool, oasisDir, 0.15);

        // ~25 Cacti (stem + 2 arms)
        var cMat = new THREE.MeshStandardMaterial({ color: 0x62b56c, flatShading: true });
        var cStem = new THREE.CylinderGeometry(0.24, 0.28, 2.0, 6);
        cStem.translate(0, 1.0, 0);
        var cArm = new THREE.CylinderGeometry(0.14, 0.14, 0.9, 5);
        cArm.rotateZ(Math.PI * 0.35);
        cArm.translate(0.38, 1.25, 0);
        p.scatterInstanced(
            [{ geometry: cStem, material: cMat }, { geometry: cArm, material: cMat }],
            26, function (d) { return d.dot(oasisDir) < 0.92; }, 0.75, 1.35
        );

        // 4 Hot-air balloons
        var balloonColors = [0xff7b89, 0x7bdff2, 0xffd166, 0xb892ff];
        var balloons = [];
        for (var bi = 0; bi < 4; bi++) {
            var bg = new THREE.Group();
            var env = new THREE.Mesh(
                new THREE.SphereGeometry(2.2, 10, 8),
                new THREE.MeshStandardMaterial({ color: balloonColors[bi], flatShading: true })
            );
            env.position.y = 4.2;
            bg.add(env);
            var stripe = new THREE.Mesh(
                new THREE.CylinderGeometry(2.23, 2.23, 0.9, 10),
                new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true })
            );
            stripe.position.y = 4.2;
            bg.add(stripe);
            var basket = new THREE.Mesh(
                new THREE.BoxGeometry(0.9, 0.7, 0.9),
                new THREE.MeshStandardMaterial({ color: 0x9c6b49, flatShading: true })
            );
            basket.position.y = 0.8;
            bg.add(basket);
            var bDir = SKY.randomDir(rand);
            p.placeOnSurface(bg, bDir, 2);
            balloons.push({ mesh: bg, dir: bDir, baseH: p.heightAt(bDir), phase: rand() * Math.PI * 2 });
        }
        p.updaters.push(function (dt, t) {
            for (var i = 0; i < balloons.length; i++) {
                var b = balloons[i];
                var hOff = 3 + (Math.sin(t * 0.25 + b.phase) * 0.5 + 0.5) * 26;
                b.mesh.position.copy(b.dir).multiplyScalar(b.baseH + hOff);
                SKY.alignToNormal(b.mesh, b.dir);
                b.mesh.rotateZ(Math.sin(t * 0.9 + b.phase) * 0.08);
            }
        });

        // Dust devil walker emitting spiraling sand
        var devilGroup = new THREE.Group();
        var _dPos = new THREE.Vector3();
        var _dVel = new THREE.Vector3();
        p.addWalker(devilGroup, 5.5, null, function (obj, dt, t) {
            if (!SKY.fxSoft) return;
            obj.getWorldPosition(_dPos);
            var up = _dPos.clone().sub(p.center).normalize();
            var side = new THREE.Vector3(Math.cos(t * 12), 0, Math.sin(t * 12));
            _dVel.copy(up).multiplyScalar(6).addScaledVector(side, 4);
            SKY.fxSoft.emit({
                pos: _dPos,
                vel: _dVel,
                color: 0xf4cf8b,
                size: 1.5,
                endSize: 3.2,
                life: 1.3,
                alpha: 0.45,
                drag: 0.6
            });
        });

        // 3-Camel caravan walker
        var camelMat = new THREE.MeshStandardMaterial({ color: 0xc9965b, flatShading: true });
        var caravan = new THREE.Group();
        for (var ci = 0; ci < 3; ci++) {
            var cm = new THREE.Group();
            var cb = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 1.3), camelMat);
            cb.position.y = 0.7;
            cm.add(cb);
            var hump = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.55, 5), camelMat);
            hump.position.y = 1.25;
            cm.add(hump);
            var neck = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.7, 0.3), camelMat);
            neck.position.set(0, 1.1, 0.65);
            cm.add(neck);
            cm.position.z = -ci * 2.2;
            caravan.add(cm);
        }
        p.addWalker(caravan, 2.1);

        return p;
    }

    // 4. GLACIA
    function makeGlacia() {
        var r = 36;
        var rand = SKY.rng(404);
        var p = SKY.makePlanet({
            name: 'Glacia',
            desc: 'Snowfall, sleepy penguins and an aurora that dances over the pole.',
            center: new THREE.Vector3(120, 220, 380),
            radius: r,
            seed: 404,
            spin: 0.008,
            clearance: 5,
            hMin: r * 0.94,
            hMax: r * 1.07,
            heightFn: function (d) {
                var n = SKY.fbm(d.x * 2.4 - 1.5, d.y * 2.4, d.z * 2.4 + 2.1, 3);
                return r * (1 + n * 0.055);
            },
            palette: [
                { t: 0.0, c: 0xb7e4f9 },
                { t: 0.45, c: 0xe6f4ff },
                { t: 1.0, c: 0xffffff }
            ]
        });

        // Ice crystals
        var cryGeo = new THREE.OctahedronGeometry(0.75, 0);
        cryGeo.scale(0.6, 1.8, 0.6);
        cryGeo.translate(0, 0.8, 0);
        var cryMat = new THREE.MeshStandardMaterial({
            color: 0x72efdd,
            emissive: 0x36b5c9,
            emissiveIntensity: 0.75,
            flatShading: true,
            roughness: 0.25
        });
        p.scatterInstanced([{ geometry: cryGeo, material: cryMat }], 28, null, 0.7, 1.5);

        // Snowy pines
        var pineTrunk = new THREE.CylinderGeometry(0.15, 0.22, 1.0, 5);
        pineTrunk.translate(0, 0.5, 0);
        var pineBody = new THREE.ConeGeometry(0.95, 2.2, 6);
        pineBody.translate(0, 1.9, 0);
        var pineSnow = new THREE.ConeGeometry(0.6, 1.1, 6);
        pineSnow.translate(0, 2.6, 0);
        p.scatterInstanced(
            [
                { geometry: pineTrunk, material: new THREE.MeshStandardMaterial({ color: 0x6e5240, flatShading: true }) },
                { geometry: pineBody, material: new THREE.MeshStandardMaterial({ color: 0x457b6d, flatShading: true }) },
                { geometry: pineSnow, material: new THREE.MeshStandardMaterial({ color: 0xf4fbff, flatShading: true }) }
            ],
            30, null, 0.8, 1.35
        );

        // 4 Igloos
        var iglooMat = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, flatShading: true });
        for (var ii = 0; ii < 4; ii++) {
            var ig = new THREE.Group();
            var dome = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), iglooMat);
            ig.add(dome);
            var door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 1.0), iglooMat);
            door.position.set(0, 0.4, 1.3);
            ig.add(door);
            p.placeOnSurface(ig, SKY.randomDir(rand), -0.15, rand() * Math.PI * 2);
        }

        // 10 Penguins that waddle
        var pengBlack = new THREE.MeshStandardMaterial({ color: 0x2b2d42, flatShading: true });
        var pengWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true });
        var pengBeak = new THREE.MeshStandardMaterial({ color: 0xff9f1c, flatShading: true });
        for (var pi = 0; pi < 10; pi++) {
            var pg = new THREE.Group();
            var pb = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.9, 6), pengBlack);
            pb.position.y = 0.45;
            pg.add(pb);
            var pBelly = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.65, 0.2), pengWhite);
            pBelly.position.set(0, 0.42, 0.24);
            pg.add(pBelly);
            var beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 4), pengBeak);
            beak.rotation.x = Math.PI * 0.5;
            beak.position.set(0, 0.78, 0.36);
            pg.add(beak);
            p.addWalker(pg, 1.5 + rand() * 0.6, null, function (obj, dt, t, phase) {
                obj.rotateZ(Math.sin(t * 7 + phase) * 0.22);
            });
        }

        // Aurora rings over north pole
        var auroraUniforms = { uTime: { value: 0 } };
        var auroraMat = new THREE.ShaderMaterial({
            uniforms: auroraUniforms,
            vertexShader: [
                'uniform float uTime;',
                'varying vec2 vUv;',
                'void main() {',
                '  vUv = uv;',
                '  vec3 p = position;',
                '  p.y += sin(uv.x * 18.0 + uTime * 1.4) * 2.6 + cos(uv.x * 9.0 - uTime * 0.9) * 1.4;',
                '  p.x += sin(uv.x * 12.0 + uTime) * 1.2;',
                '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform float uTime;',
                'varying vec2 vUv;',
                'void main() {',
                '  float edgeV = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);',
                '  float shimmer = 0.6 + 0.4 * sin(vUv.x * 28.0 + uTime * 2.0);',
                '  vec3 col = mix(vec3(0.3, 0.95, 0.65), vec3(0.2, 0.85, 0.95), vUv.y);',
                '  col = mix(col, vec3(0.68, 0.42, 0.98), smoothstep(0.45, 1.0, vUv.y));',
                '  float a = edgeV * shimmer * 0.55;',
                '  gl_FragColor = vec4(col, a);',
                '}'
            ].join('\n'),
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending
        });

        for (var ai = 0; ai < 3; ai++) {
            var ar = 16 + ai * 7;
            var strip = new THREE.PlaneGeometry(ar * Math.PI * 2, 10, 64, 4);
            var sPos = strip.attributes.position;
            for (var si = 0; si < sPos.count; si++) {
                var sx = sPos.getX(si);
                var sy = sPos.getY(si);
                var ang = (sx / (ar * Math.PI * 2)) * Math.PI * 2;
                sPos.setXYZ(si, Math.cos(ang) * ar, r + 18 + ai * 5 + sy, Math.sin(ang) * ar);
            }
            strip.computeVertexNormals();
            var aMesh = new THREE.Mesh(strip, auroraMat);
            aMesh.renderOrder = 3;
            p.group.add(aMesh);
        }

        // Snowfall particles
        var snowTimer = 0;
        var _snowPos = new THREE.Vector3();
        var _snowVel = new THREE.Vector3();
        p.updaters.push(function (dt, t) {
            auroraUniforms.uTime.value = t;
            snowTimer += dt;
            if (snowTimer > 0.05 && SKY.fxSoft) {
                snowTimer = 0;
                for (var k = 0; k < 2; k++) {
                    SKY.randomDir(rand, _snowPos).multiplyScalar(r + 16 + rand() * 14).add(p.center);
                    _snowVel.copy(_snowPos).sub(p.center).normalize().multiplyScalar(-3.2);
                    SKY.fxSoft.emit({
                        pos: _snowPos,
                        vel: _snowVel,
                        color: 0xffffff,
                        size: 0.7,
                        endSize: 0.5,
                        life: 4.5,
                        alpha: 0.7,
                        gravity: { center: p.center, strength: 1.5 }
                    });
                }
            }
        });

        return p;
    }

    // 5. EMBER
    function makeEmber() {
        var r = 34;
        var rand = SKY.rng(505);
        var p = SKY.makePlanet({
            name: 'Ember',
            desc: 'A grumpy volcano that puts on a fireworks show every few seconds.',
            center: new THREE.Vector3(-200, 150, -380),
            radius: r,
            seed: 505,
            spin: 0.008,
            clearance: 8,
            hMin: r * 0.94,
            hMax: r * 1.25,
            heightFn: function (d) {
                var n = SKY.fbm(d.x * 2.5 + 4.1, d.y * 2.5, d.z * 2.5 - 1.3, 4);
                var cone = 0;
                if (d.y > 0.72) {
                    var t = SKY.smoothstep(0.72, 0.96, d.y);
                    cone = t * 0.30;
                    if (d.y > 0.96) {
                        var dip = SKY.smoothstep(0.96, 1.0, d.y);
                        cone -= dip * 0.14;
                    }
                }
                return r * (0.98 + n * 0.06 + cone);
            },
            palette: [
                { t: 0.0, c: 0x3b3340 },
                { t: 0.45, c: 0x5c4b51 },
                { t: 0.75, c: 0x7a5753 },
                { t: 1.0, c: 0xc95b3c }
            ]
        });

        // Glowing lava ocean in low areas
        var lavaMat = new THREE.MeshStandardMaterial({
            color: 0xff6b2b,
            emissive: 0xff4500,
            emissiveIntensity: 1.1,
            roughness: 0.4,
            flatShading: true
        });
        var lavaSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.985, 4), lavaMat);
        p.group.add(lavaSphere);

        // Crater glow disc + flickering light
        var craterH = p.heightAt(new THREE.Vector3(0, 1, 0));
        var craterDisc = new THREE.Mesh(
            new THREE.CircleGeometry(3.2, 16),
            new THREE.MeshBasicMaterial({ color: 0xffae34, side: THREE.DoubleSide })
        );
        craterDisc.rotation.x = -Math.PI * 0.5;
        craterDisc.position.set(0, craterH + 1.2, 0);
        p.group.add(craterDisc);

        var craterLight = new THREE.PointLight(0xff7722, 40, 80);
        craterLight.position.set(0, craterH + 5, 0);
        p.group.add(craterLight);

        // Obsidian crystal shards
        var shardGeo = new THREE.ConeGeometry(0.45, 2.2, 5);
        shardGeo.translate(0, 1.0, 0);
        var shardMat = new THREE.MeshStandardMaterial({
            color: 0x2f243a,
            emissive: 0x512b58,
            emissiveIntensity: 0.4,
            roughness: 0.2,
            flatShading: true
        });
        p.scatterInstanced([{ geometry: shardGeo, material: shardMat }], 30, function (d, h) {
            return d.y < 0.72 && h > r * 0.99;
        }, 0.7, 1.4);

        var smokeTimer = 0;
        var eruptTimer = 3.0;
        var _cWorld = new THREE.Vector3();
        var _upW = new THREE.Vector3();
        var _vel = new THREE.Vector3();

        p.updaters.push(function (dt, t) {
            lavaMat.emissiveIntensity = 0.95 + Math.sin(t * 3.0) * 0.25;
            craterLight.intensity = 35 + Math.sin(t * 9.0) * 12;

            craterDisc.getWorldPosition(_cWorld);
            _upW.copy(_cWorld).sub(p.center).normalize();

            smokeTimer += dt;
            if (smokeTimer > 0.14 && SKY.fxSoft) {
                smokeTimer = 0;
                _vel.copy(_upW).multiplyScalar(7 + Math.random() * 3);
                _vel.x += (Math.random() - 0.5) * 2.5;
                _vel.y += (Math.random() - 0.5) * 2.5;
                _vel.z += (Math.random() - 0.5) * 2.5;
                SKY.fxSoft.emit({
                    pos: _cWorld,
                    vel: _vel,
                    color: 0x6c6570,
                    size: 2.0,
                    endSize: 6.5,
                    life: 3.2,
                    alpha: 0.48,
                    drag: 0.45
                });
            }

            eruptTimer -= dt;
            if (eruptTimer <= 0) {
                eruptTimer = 6 + Math.random() * 4;
                if (SKY.audio) SKY.audio.boom();
                if (SKY.fxAdd) {
                    for (var k = 0; k < 36; k++) {
                        _vel.copy(_upW).multiplyScalar(18 + Math.random() * 14);
                        _vel.x += (Math.random() - 0.5) * 16;
                        _vel.y += (Math.random() - 0.5) * 16;
                        _vel.z += (Math.random() - 0.5) * 16;
                        SKY.fxAdd.emit({
                            pos: _cWorld,
                            vel: _vel,
                            color: k % 2 === 0 ? 0xff9f1c : 0xff4d29,
                            size: 2.2 + Math.random() * 1.4,
                            endSize: 0.3,
                            life: 2.4 + Math.random() * 1.2,
                            alpha: 0.95,
                            gravity: { center: p.center, strength: 15 },
                            drag: 0.15
                        });
                    }
                }
            }
        });

        return p;
    }

    // 6. SPORELING
    function makeSporeling() {
        var r = 30;
        var rand = SKY.rng(606);
        var p = SKY.makePlanet({
            name: 'Sporeling',
            desc: 'Bouncy glowing mushrooms breathing spores into the sky.',
            center: new THREE.Vector3(300, -180, 300),
            radius: r,
            seed: 606,
            spin: 0.01,
            clearance: 7,
            hMin: r * 0.93,
            hMax: r * 1.08,
            heightFn: function (d) {
                var n = SKY.fbm(d.x * 2.6, d.y * 2.6 + 1.8, d.z * 2.6, 3);
                return r * (1 + n * 0.06);
            },
            palette: [
                { t: 0.0, c: 0x5c4d8a },
                { t: 0.5, c: 0x7b68b5 },
                { t: 1.0, c: 0x5bc0be }
            ]
        });

        // 12 Giant glowing mushrooms
        var stemMat = new THREE.MeshStandardMaterial({ color: 0xf4e8ff, flatShading: true });
        var capColors = [0xff8fab, 0x72efdd, 0xc77dff, 0xffd166];
        var spotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        var mushrooms = [];
        for (var mi = 0; mi < 12; mi++) {
            var mg = new THREE.Group();
            var col = capColors[mi % capColors.length];
            var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 2.8, 7), stemMat);
            stem.position.y = 1.4;
            mg.add(stem);
            var capMat = new THREE.MeshStandardMaterial({
                color: col,
                emissive: col,
                emissiveIntensity: 0.45,
                flatShading: true
            });
            var cap = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
            cap.position.y = 2.5;
            mg.add(cap);
            for (var sp = 0; sp < 4; sp++) {
                var sa = (sp / 4) * Math.PI * 2 + mi;
                var spot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), spotMat);
                spot.position.set(Math.cos(sa) * 1.3, 3.3, Math.sin(sa) * 1.3);
                mg.add(spot);
            }
            var mDir = SKY.randomDir(rand);
            var sc = 0.8 + rand() * 0.7;
            mg.scale.setScalar(sc);
            p.placeOnSurface(mg, mDir, -0.2, rand() * Math.PI * 2);
            mushrooms.push({ mesh: mg, baseScale: sc, phase: rand() * Math.PI * 2, dir: mDir });
        }

        // Glowing flowers
        var gfGeo = new THREE.OctahedronGeometry(0.35, 0);
        gfGeo.translate(0, 0.35, 0);
        var gfMat = new THREE.MeshStandardMaterial({
            color: 0xa0f0ed,
            emissive: 0x52e0d6,
            emissiveIntensity: 0.7,
            flatShading: true
        });
        p.scatterInstanced([{ geometry: gfGeo, material: gfMat }], 45, null, 0.7, 1.4);

        // 3 Floating jellyfish
        var jellyMat = new THREE.MeshStandardMaterial({
            color: 0xffb3ec,
            emissive: 0xe066ff,
            emissiveIntensity: 0.4,
            transparent: true,
            opacity: 0.75,
            flatShading: true
        });
        var jellies = [];
        for (var ji = 0; ji < 3; ji++) {
            var jg = new THREE.Group();
            var bell = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), jellyMat);
            jg.add(bell);
            for (var ti = 0; ti < 4; ti++) {
                var ta = (ti / 4) * Math.PI * 2;
                var tent = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.03, 2.2, 4), jellyMat);
                tent.position.set(Math.cos(ta) * 0.65, -1.0, Math.sin(ta) * 0.65);
                jg.add(tent);
            }
            var jDir = SKY.randomDir(rand);
            p.placeOnSurface(jg, jDir, 10);
            jellies.push({ mesh: jg, dir: jDir, phase: rand() * Math.PI * 2 });
        }

        var sporeTimer = 0;
        var _sPos = new THREE.Vector3();
        var _sVel = new THREE.Vector3();
        var sporeCols = [0xff8fab, 0x72efdd, 0xffe66d];

        p.updaters.push(function (dt, t) {
            for (var i = 0; i < mushrooms.length; i++) {
                var m = mushrooms[i];
                var b = Math.sin(t * 2.2 + m.phase);
                var sy = m.baseScale * (1 + b * 0.14);
                var sxz = m.baseScale * (1 - b * 0.08);
                m.mesh.scale.set(sxz, sy, sxz);
            }
            for (var j = 0; j < jellies.length; j++) {
                var jl = jellies[j];
                var alt = r + 10 + Math.sin(t * 1.4 + jl.phase) * 2.2;
                jl.mesh.position.copy(jl.dir).multiplyScalar(alt);
                SKY.alignToNormal(jl.mesh, jl.dir);
                var pulse = 1 + Math.sin(t * 3 + jl.phase) * 0.12;
                jl.mesh.scale.set(pulse, 1 / pulse, pulse);
            }
            sporeTimer += dt;
            if (sporeTimer > 0.08 && SKY.fxAdd) {
                sporeTimer = 0;
                var pick = mushrooms[Math.floor(Math.random() * mushrooms.length)];
                pick.mesh.getWorldPosition(_sPos);
                var up = _sPos.clone().sub(p.center).normalize();
                _sPos.addScaledVector(up, 2.5);
                _sVel.copy(up).multiplyScalar(3.5 + Math.random() * 2.5);
                _sVel.x += (Math.random() - 0.5) * 2;
                _sVel.y += (Math.random() - 0.5) * 2;
                _sVel.z += (Math.random() - 0.5) * 2;
                SKY.fxAdd.emit({
                    pos: _sPos,
                    vel: _sVel,
                    color: sporeCols[Math.floor(Math.random() * sporeCols.length)],
                    size: 1.1,
                    endSize: 0.2,
                    life: 3.4,
                    alpha: 0.85,
                    drag: 0.3
                });
            }
        });

        return p;
    }

    // 7. HALO (Gas giant + rings + orbiting moon)
    function makeHalo() {
        var r = 110;
        var rand = SKY.rng(707);
        var p = SKY.makePlanet({
            name: 'Halo',
            desc: 'A gas giant wrapped in tumbling rings of ice and rock.',
            center: new THREE.Vector3(-700, 80, -100),
            radius: r,
            seed: 707,
            spin: 0.005,
            noTerrain: true,
            cloudCount: 12,
            heightFn: function () { return r; }
        });
        // Gas giant has wider discovery & gravity zones
        p.zoneR = r * 2.2 + 50;
        p.fullR = r * 1.4 + 20;
        p.discoveryR = r * 1.7 + 45;

        var sunDir = new THREE.Vector3(1, 0.6, 0.4).normalize();
        var gasUniforms = {
            uTime: { value: 0 },
            uSunDir: { value: sunDir }
        };
        var gasMat = new THREE.ShaderMaterial({
            uniforms: gasUniforms,
            vertexShader: [
                'varying vec3 vNormalW;',
                'varying vec3 vLocal;',
                'void main() {',
                '  vLocal = normalize(position);',
                '  vNormalW = normalize(mat3(modelMatrix) * normal);',
                '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform float uTime;',
                'uniform vec3 uSunDir;',
                'varying vec3 vNormalW;',
                'varying vec3 vLocal;',
                'void main() {',
                '  float y = vLocal.y;',
                '  float warp = sin(vLocal.x * 5.0 + uTime * 0.15) * 0.07 + cos(vLocal.z * 6.0 - uTime * 0.12) * 0.05;',
                '  float band = sin((y + warp) * 18.0) * 0.5 + 0.5;',
                '  float band2 = cos((y - warp * 0.8) * 9.0) * 0.5 + 0.5;',
                '  vec3 cream = vec3(0.99, 0.91, 0.80);',
                '  vec3 peach = vec3(0.96, 0.72, 0.62);',
                '  vec3 lav = vec3(0.76, 0.68, 0.92);',
                '  vec3 col = mix(cream, peach, band);',
                '  col = mix(col, lav, band2 * 0.45);',
                '  // Big pastel storm spot',
                '  float dSpot = length(vLocal - normalize(vec3(0.7, -0.25, 0.65)));',
                '  float spot = smoothstep(0.28, 0.08, dSpot);',
                '  col = mix(col, vec3(0.98, 0.55, 0.58), spot * 0.8);',
                '  float diff = max(dot(normalize(vNormalW), uSunDir), 0.0);',
                '  vec3 lit = col * (0.35 + diff * 0.85);',
                '  gl_FragColor = vec4(lit, 1.0);',
                '}'
            ].join('\n')
        });
        var gasSphere = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 36), gasMat);
        p.group.add(gasSphere);

        // Ring texture (radial stripes)
        var ringCanvas = document.createElement('canvas');
        ringCanvas.width = 256;
        ringCanvas.height = 16;
        var rCtx = ringCanvas.getContext('2d');
        for (var x = 0; x < 256; x++) {
            var u = x / 255;
            var edgeFade = Math.sin(u * Math.PI);
            var stripe = 0.5 + 0.5 * Math.sin(u * 42) * Math.cos(u * 17);
            var alpha = edgeFade * (0.25 + stripe * 0.55);
            var rCol = Math.round(230 + 25 * Math.sin(u * 12));
            var gCol = Math.round(205 + 30 * Math.cos(u * 9));
            var bCol = Math.round(235);
            rCtx.fillStyle = 'rgba(' + rCol + ',' + gCol + ',' + bCol + ',' + alpha.toFixed(3) + ')';
            rCtx.fillRect(x, 0, 1, 16);
        }
        var ringTex = new THREE.CanvasTexture(ringCanvas);

        var innerR = 150;
        var outerR = 230;
        var ringGeo = new THREE.RingGeometry(innerR, outerR, 128);
        // Remap UVs so u = radial distance [0..1]
        var rPos = ringGeo.attributes.position;
        var rUv = ringGeo.attributes.uv;
        for (var ui = 0; ui < rPos.count; ui++) {
            var vx = rPos.getX(ui);
            var vy = rPos.getY(ui);
            var dist = Math.sqrt(vx * vx + vy * vy);
            var radU = (dist - innerR) / (outerR - innerR);
            rUv.setXY(ui, radU, 0.5);
        }
        ringGeo.rotateX(Math.PI * 0.5);

        var ringHolder = new THREE.Group();
        ringHolder.rotation.set(0.26, 0.1, 0.15);
        p.group.add(ringHolder);

        var ringMesh = new THREE.Mesh(
            ringGeo,
            new THREE.MeshBasicMaterial({
                map: ringTex,
                transparent: true,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        ringMesh.renderOrder = 1;
        ringHolder.add(ringMesh);

        // ~500 Instanced orbiting rock chunks in ring plane
        var rockCount = 500;
        var chunkGeo = new THREE.DodecahedronGeometry(1, 0);
        var chunkMat = new THREE.MeshStandardMaterial({ color: 0xe2d4e8, flatShading: true, roughness: 0.8 });
        var rocks = new THREE.InstancedMesh(chunkGeo, chunkMat, rockCount);
        var rockData = [];
        var rDummy = new THREE.Object3D();
        for (var ri = 0; ri < rockCount; ri++) {
            var rad = innerR + rand() * (outerR - innerR);
            var ang = rand() * Math.PI * 2;
            var yOff = (rand() - 0.5) * 4;
            var sc = 0.7 + rand() * 2.1;
            var spd = 280 / Math.pow(rad, 1.5);
            rockData.push({ rad: rad, ang: ang, yOff: yOff, sc: sc, spd: spd, spin: rand() * 3 });
        }
        ringHolder.add(rocks);

        // Small orbiting moon (r=12) at distance 300
        var moonRadius = 12;
        var moonMesh = new THREE.Mesh(
            new THREE.IcosahedronGeometry(moonRadius, 3),
            new THREE.MeshStandardMaterial({ color: 0xd8dce8, flatShading: true, roughness: 0.9 })
        );
        p.group.add(moonMesh);

        var moonCollider = { center: new THREE.Vector3(), radius: moonRadius };
        p.extraColliders.push(moonCollider);

        var moonAngle = 0.6;
        p.updaters.push(function (dt, t) {
            gasUniforms.uTime.value = t;
            for (var i = 0; i < rockCount; i++) {
                var rd = rockData[i];
                rd.ang += rd.spd * dt;
                rDummy.position.set(Math.cos(rd.ang) * rd.rad, rd.yOff, Math.sin(rd.ang) * rd.rad);
                rDummy.rotation.set(t * 0.4 + rd.spin, t * 0.3, 0);
                rDummy.scale.setScalar(rd.sc);
                rDummy.updateMatrix();
                rocks.setMatrixAt(i, rDummy.matrix);
            }
            rocks.instanceMatrix.needsUpdate = true;

            moonAngle += 0.04 * dt;
            moonMesh.position.set(Math.cos(moonAngle) * 300, Math.sin(moonAngle * 0.5) * 28, Math.sin(moonAngle) * 300);
            moonMesh.getWorldPosition(moonCollider.center);
        });

        return p;
    }

    // 8. LITTLE ROSE
    function makeLittleRose() {
        var r = 14;
        var rand = SKY.rng(808);
        var p = SKY.makePlanet({
            name: 'Little Rose',
            desc: 'A tiny world with one big tree, one rose and a swing.',
            center: new THREE.Vector3(60, -200, -250),
            radius: r,
            seed: 808,
            detail: 4,
            spin: 0.012,
            clearance: 20,
            cloudCount: 6,
            hMin: r * 0.94,
            hMax: r * 1.06,
            heightFn: function (d) {
                var n = SKY.fbm(d.x * 3.0, d.y * 3.0, d.z * 3.0, 3);
                return r * (1 + n * 0.045);
            },
            palette: [
                { t: 0.0, c: 0x7bc96f },
                { t: 0.5, c: 0x99dc7e },
                { t: 1.0, c: 0xbef296 }
            ]
        });

        // One huge tree at north pole (~20 tall) + swinging swing
        var treeGroup = new THREE.Group();
        var trunkMat = new THREE.MeshStandardMaterial({ color: 0x8d5b4c, flatShading: true });
        var bigTrunk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 11, 7), trunkMat);
        bigTrunk.position.y = 5.5;
        treeGroup.add(bigTrunk);

        var branch = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 5.5, 6), trunkMat);
        branch.rotation.z = -Math.PI * 0.42;
        branch.position.set(2.5, 9.2, 0);
        treeGroup.add(branch);

        var leafMat = new THREE.MeshStandardMaterial({ color: 0x6cd47e, flatShading: true });
        var leafOffsets = [
            [0, 14, 0, 5.2], [3.2, 12.6, 1.5, 3.6], [-3.2, 12.8, -1.2, 3.8],
            [1.2, 13.5, -3.0, 3.5], [-1.5, 16.5, 1.2, 3.4]
        ];
        for (var li = 0; li < leafOffsets.length; li++) {
            var lo = leafOffsets[li];
            var fol = new THREE.Mesh(new THREE.IcosahedronGeometry(lo[3], 1), leafMat);
            fol.position.set(lo[0], lo[1], lo[2]);
            treeGroup.add(fol);
        }

        // Swinging swing
        var swingPivot = new THREE.Group();
        swingPivot.position.set(4.2, 9.8, 0);
        var ropeMat = new THREE.MeshBasicMaterial({ color: 0xf4e4c1 });
        var rope1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.5, 4), ropeMat);
        rope1.position.set(0, -1.75, -0.45);
        var rope2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.5, 4), ropeMat);
        rope2.position.set(0, -1.75, 0.45);
        var seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 1.1), trunkMat);
        seat.position.set(0, -3.5, 0);
        swingPivot.add(rope1);
        swingPivot.add(rope2);
        swingPivot.add(seat);
        treeGroup.add(swingPivot);
        p.placeOnSurface(treeGroup, new THREE.Vector3(0, 1, 0), -0.4);

        // Glass dome + red rose
        var roseGroup = new THREE.Group();
        var rStem = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.05, 1.1, 5),
            new THREE.MeshStandardMaterial({ color: 0x4ca64c, flatShading: true })
        );
        rStem.position.y = 0.55;
        roseGroup.add(rStem);
        var rFlower = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.32, 0),
            new THREE.MeshStandardMaterial({ color: 0xff3355, emissive: 0xaa1133, emissiveIntensity: 0.4, flatShading: true })
        );
        rFlower.position.y = 1.2;
        roseGroup.add(rFlower);
        var dome = new THREE.Mesh(
            new THREE.SphereGeometry(1.15, 12, 10),
            new THREE.MeshStandardMaterial({
                color: 0xdff6ff,
                transparent: true,
                opacity: 0.32,
                roughness: 0.1,
                depthWrite: false
            })
        );
        dome.position.y = 0.9;
        roseGroup.add(dome);
        p.placeOnSurface(roseGroup, new THREE.Vector3(0.75, 0.45, 0.5).normalize(), -0.1);

        // Little figure with flapping scarf
        var fig = new THREE.Group();
        var body = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.3, 0.85, 6),
            new THREE.MeshStandardMaterial({ color: 0x60a5fa, flatShading: true })
        );
        body.position.y = 0.45;
        fig.add(body);
        var head = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 8, 6),
            new THREE.MeshStandardMaterial({ color: 0xffe0bd, flatShading: true })
        );
        head.position.y = 1.05;
        fig.add(head);
        var scarf = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.12, 0.95),
            new THREE.MeshStandardMaterial({ color: 0xffc300, flatShading: true })
        );
        scarf.position.set(0, 0.88, -0.45);
        fig.add(scarf);
        p.placeOnSurface(fig, new THREE.Vector3(0.55, 0.55, 0.62).normalize(), -0.05);

        // Tiny house
        var th = new THREE.Group();
        var thBody = new THREE.Mesh(
            new THREE.BoxGeometry(1.4, 1.1, 1.4),
            new THREE.MeshStandardMaterial({ color: 0xfff1d6, flatShading: true })
        );
        thBody.position.y = 0.55;
        th.add(thBody);
        var thRoof = new THREE.Mesh(
            new THREE.ConeGeometry(1.25, 1.0, 4),
            new THREE.MeshStandardMaterial({ color: 0xef767a, flatShading: true })
        );
        thRoof.position.y = 1.6;
        thRoof.rotation.y = Math.PI * 0.25;
        th.add(thRoof);
        p.placeOnSurface(th, new THREE.Vector3(-0.7, 0.3, 0.65).normalize(), -0.1);

        // Street lamp
        var lampGroup = new THREE.Group();
        var lPost = new THREE.Mesh(
            new THREE.CylinderGeometry(0.07, 0.1, 2.4, 5),
            new THREE.MeshStandardMaterial({ color: 0x3b3b4f, flatShading: true })
        );
        lPost.position.y = 1.2;
        lampGroup.add(lPost);
        var lBulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 6, 6),
            new THREE.MeshBasicMaterial({ color: 0xfff3a1 })
        );
        lBulb.position.y = 2.45;
        lampGroup.add(lBulb);
        p.placeOnSurface(lampGroup, new THREE.Vector3(-0.3, -0.5, 0.8).normalize(), -0.1);

        // 3 Tiny volcanoes with smoke
        var tvMat = new THREE.MeshStandardMaterial({ color: 0x8c6d62, flatShading: true });
        var tvDirs = [
            new THREE.Vector3(0.2, -0.85, -0.48).normalize(),
            new THREE.Vector3(-0.6, -0.65, -0.45).normalize(),
            new THREE.Vector3(0.7, -0.6, -0.35).normalize()
        ];
        var tVolcanos = [];
        for (var vi = 0; vi < 3; vi++) {
            var tv = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.4, 6), tvMat);
            p.placeOnSurface(tv, tvDirs[vi], 0.5);
            tVolcanos.push(tv);
        }

        // 20 Floating paper lanterns
        var lanternMat = new THREE.MeshBasicMaterial({ color: 0xffaa44 });
        var lanternGeo = new THREE.BoxGeometry(0.42, 0.56, 0.42);
        var lanterns = [];
        for (var lni = 0; lni < 20; lni++) {
            var lm = new THREE.Mesh(lanternGeo, lanternMat);
            p.group.add(lm);
            lanterns.push({
                mesh: lm,
                dir: SKY.randomDir(rand),
                alt: r + 2 + rand() * 18,
                speed: 1.4 + rand() * 1.2,
                phase: rand() * Math.PI * 2
            });
        }

        var smokeT = 0;
        var fireflyT = 0;
        var _wPos = new THREE.Vector3();
        var _wVel = new THREE.Vector3();

        p.updaters.push(function (dt, t) {
            swingPivot.rotation.z = Math.sin(t * 2.1) * 0.45;
            scarf.rotation.y = Math.sin(t * 7.5) * 0.35;

            for (var i = 0; i < lanterns.length; i++) {
                var ln = lanterns[i];
                ln.alt += ln.speed * dt;
                if (ln.alt > r + 24) {
                    ln.alt = r + 1.5;
                    ln.dir = SKY.randomDir(rand);
                }
                ln.mesh.position.copy(ln.dir).multiplyScalar(ln.alt);
                SKY.alignToNormal(ln.mesh, ln.dir);
                ln.mesh.rotateY(t * 0.6 + ln.phase);
            }

            smokeT += dt;
            if (smokeT > 0.35 && SKY.fxSoft) {
                smokeT = 0;
                var pickV = tVolcanos[Math.floor(Math.random() * tVolcanos.length)];
                pickV.getWorldPosition(_wPos);
                _wVel.copy(_wPos).sub(p.center).normalize().multiplyScalar(2.6);
                _wPos.addScaledVector(_wVel, 0.25);
                SKY.fxSoft.emit({
                    pos: _wPos,
                    vel: _wVel,
                    color: 0xdcd6e0,
                    size: 0.65,
                    endSize: 1.8,
                    life: 2.0,
                    alpha: 0.45,
                    drag: 0.5
                });
            }

            fireflyT += dt;
            if (fireflyT > 0.12 && SKY.fxAdd) {
                fireflyT = 0;
                SKY.randomDir(rand, _wPos).multiplyScalar(r + 1.5 + Math.random() * 6).add(p.center);
                _wVel.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2);
                SKY.fxAdd.emit({
                    pos: _wPos,
                    vel: _wVel,
                    color: 0xfff275,
                    size: 0.9,
                    endSize: 0.2,
                    life: 2.2,
                    alpha: 0.9,
                    drag: 0.4
                });
            }
        });

        return p;
    }

    // Helper: build a toothed brass gear group lying in XZ plane
    function makeBrassGear(outerR, teeth, mat, hubMat) {
        var g = new THREE.Group();
        var rim = new THREE.Mesh(new THREE.TorusGeometry(outerR * 0.82, outerR * 0.14, 6, 20), mat);
        rim.rotation.x = Math.PI * 0.5;
        g.add(rim);
        var hub = new THREE.Mesh(new THREE.CylinderGeometry(outerR * 0.28, outerR * 0.28, outerR * 0.26, 8), hubMat || mat);
        g.add(hub);
        var spokeGeo = new THREE.BoxGeometry(outerR * 1.5, outerR * 0.14, outerR * 0.16);
        for (var s = 0; s < 3; s++) {
            var sp = new THREE.Mesh(spokeGeo, mat);
            sp.rotation.y = (s * Math.PI) / 3;
            g.add(sp);
        }
        var toothGeo = new THREE.BoxGeometry(outerR * 0.22, outerR * 0.2, outerR * 0.24);
        for (var t = 0; t < teeth; t++) {
            var a = (t / teeth) * Math.PI * 2;
            var tooth = new THREE.Mesh(toothGeo, mat);
            tooth.position.set(Math.cos(a) * outerR * 0.98, 0, Math.sin(a) * outerR * 0.98);
            tooth.rotation.y = -a;
            g.add(tooth);
        }
        return g;
    }

    // 9. SAKURA
    function makeSakura() {
        var r = 36;
        var rand = SKY.rng(9091);
        var waterR = r * 0.992;
        var p = SKY.makePlanet({
            name: 'Sakura',
            desc: 'Cherry blossoms drift over a quiet pagoda and a circling paper dragon.',
            center: new THREE.Vector3(260, 260, -340),
            radius: r,
            seed: 9091,
            spin: 0.007,
            clearance: 8,
            hMin: r * 0.95,
            hMax: r * 1.07,
            heightFn: function (d) {
                var n = SKY.fbm(d.x * 2.4 + 2.2, d.y * 2.4 - 1.1, d.z * 2.4 + 0.5, 4);
                return r * (1 + n * 0.06);
            },
            palette: [
                { t: 0.0, c: 0xf7d6df },
                { t: 0.35, c: 0x9cd99b },
                { t: 0.72, c: 0xb6e3a8 },
                { t: 1.0, c: 0xffd6e7 }
            ]
        });

        // Koi pond water sphere
        var pond = new THREE.Mesh(
            new THREE.IcosahedronGeometry(waterR, 4),
            new THREE.MeshStandardMaterial({
                color: 0x6dd3d6,
                roughness: 0.22,
                transparent: true,
                opacity: 0.84
            })
        );
        p.group.add(pond);

        // Cherry blossom trees (~36 instanced)
        var sTrunk = new THREE.CylinderGeometry(0.16, 0.26, 1.5, 6);
        sTrunk.translate(0, 0.75, 0);
        var sTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4b4b, flatShading: true });
        var sCrown = new THREE.IcosahedronGeometry(1.15, 1);
        sCrown.translate(0, 2.05, 0);
        var sPink1 = new THREE.MeshStandardMaterial({ color: 0xffb7d5, flatShading: true, roughness: 0.8 });
        var sPink2 = new THREE.MeshStandardMaterial({ color: 0xffd9ea, flatShading: true, roughness: 0.8 });

        p.scatterInstanced(
            [{ geometry: sTrunk, material: sTrunkMat }, { geometry: sCrown, material: sPink1 }],
            22, function (d, h) { return h > waterR + 0.35; }, 0.85, 1.4
        );
        p.scatterInstanced(
            [{ geometry: sTrunk, material: sTrunkMat }, { geometry: sCrown, material: sPink2 }],
            16, function (d, h) { return h > waterR + 0.35; }, 0.8, 1.35
        );

        // 3-Tier Pagoda on north hill
        var pagoda = new THREE.Group();
        var pagRed = new THREE.MeshStandardMaterial({ color: 0xd94848, flatShading: true });
        var pagCream = new THREE.MeshStandardMaterial({ color: 0xfff5eb, flatShading: true });
        var pagRoof = new THREE.MeshStandardMaterial({ color: 0x3b4259, flatShading: true });
        var pagGlow = SKY.registerNightGlow(new THREE.MeshStandardMaterial({
            color: 0xffe49e,
            emissive: 0xffb74d,
            emissiveIntensity: 0.7,
            flatShading: true
        }), 0.45, 1.8);
        for (var tier = 0; tier < 3; tier++) {
            var sc = 1 - tier * 0.22;
            var ty = tier * 1.65;
            var box = new THREE.Mesh(new THREE.BoxGeometry(2.4 * sc, 1.15, 2.4 * sc), pagCream);
            box.position.y = ty + 0.6;
            pagoda.add(box);
            var win = new THREE.Mesh(new THREE.BoxGeometry(2.48 * sc, 0.45, 0.8 * sc), pagGlow);
            win.position.y = ty + 0.62;
            pagoda.add(win);
            var roof = new THREE.Mesh(new THREE.ConeGeometry(2.55 * sc, 0.85, 4), pagRoof);
            roof.position.y = ty + 1.48;
            roof.rotation.y = Math.PI * 0.25;
            pagoda.add(roof);
        }
        var spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.4, 5), pagRed);
        spire.position.y = 5.6;
        pagoda.add(spire);
        p.placeOnSurface(pagoda, new THREE.Vector3(0, 1, 0), -0.15);

        // 4 Red Torii Gates
        var toriiDirs = [
            new THREE.Vector3(0.85, 0.4, 0.35).normalize(),
            new THREE.Vector3(-0.7, 0.55, 0.45).normalize(),
            new THREE.Vector3(0.25, -0.75, 0.6).normalize(),
            new THREE.Vector3(-0.35, 0.3, -0.88).normalize()
        ];
        for (var ti = 0; ti < toriiDirs.length; ti++) {
            var tg = new THREE.Group();
            var colL = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 2.6, 6), pagRed);
            colL.position.set(-0.95, 1.3, 0);
            var colR = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 2.6, 6), pagRed);
            colR.position.set(0.95, 1.3, 0);
            var topBar = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.24, 0.34), pagRed);
            topBar.position.y = 2.6;
            var midBar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 0.22), pagRed);
            midBar.position.y = 2.05;
            tg.add(colL, colR, topBar, midBar);
            p.placeOnSurface(tg, toriiDirs[ti], -0.1, rand() * Math.PI * 2);
        }

        // Circling Paper Dragon (14 undulating colorful segments)
        var dragonCols = [0xff5d73, 0xffd166, 0x6ee7b7, 0xff8fab];
        var dragonSegs = [];
        for (var di = 0; di < 14; di++) {
            var dRad = di === 0 ? 1.05 : Math.max(0.35, 0.9 - di * 0.04);
            var dCol = dragonCols[di % dragonCols.length];
            var dMat = new THREE.MeshStandardMaterial({
                color: dCol,
                emissive: dCol,
                emissiveIntensity: 0.35,
                flatShading: true
            });
            var seg = new THREE.Mesh(new THREE.IcosahedronGeometry(dRad, 1), dMat);
            if (di === 0) {
                var hornMat = new THREE.MeshBasicMaterial({ color: 0xffe680 });
                var hL = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 4), hornMat);
                hL.position.set(0.45, 0.8, 0.1);
                hL.rotation.z = -0.35;
                var hR = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 4), hornMat);
                hR.position.set(-0.45, 0.8, 0.1);
                hR.rotation.z = 0.35;
                seg.add(hL, hR);
            }
            p.group.add(seg);
            dragonSegs.push(seg);
        }
        var dU = new THREE.Vector3(0.3, 0.85, 0.42).normalize();
        var dV = new THREE.Vector3().crossVectors(dU, new THREE.Vector3(1, 0, 0)).normalize();
        var dN = new THREE.Vector3().crossVectors(dU, dV).normalize();

        // Drifting cherry blossom petals
        var petalT = 0;
        var _pPos = new THREE.Vector3();
        var _pVel = new THREE.Vector3();

        p.updaters.push(function (dt, t) {
            var baseAng = t * 0.28;
            for (var i = 0; i < dragonSegs.length; i++) {
                var a = baseAng - i * 0.048;
                var waveAlt = r + 14 + Math.sin(t * 3.5 - i * 0.55) * 2.4;
                orientOnCircle(dragonSegs[i], dN, dU, dV, a, waveAlt, 0);
            }
            petalT += dt;
            if (petalT > 0.07 && SKY.fxSoft) {
                petalT = 0;
                SKY.randomDir(rand, _pPos).multiplyScalar(r + 2 + rand() * 14).add(p.center);
                _pVel.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
                SKY.fxSoft.emit({
                    pos: _pPos,
                    vel: _pVel,
                    color: Math.random() < 0.5 ? 0xffb7d5 : 0xffe4f0,
                    size: 0.75,
                    endSize: 0.35,
                    life: 4.0,
                    alpha: 0.82,
                    drag: 0.35
                });
            }
        });

        return p;
    }

    // 10. CLOCKWORK
    function makeClockwork() {
        var r = 38;
        var rand = SKY.rng(1010);
        var p = SKY.makePlanet({
            name: 'Clockwork',
            desc: 'Giant brass gears grind softly beneath floating cogs and a ticking bell tower.',
            center: new THREE.Vector3(-420, -210, -260),
            radius: r,
            seed: 1010,
            spin: 0.005,
            clearance: 9,
            hMin: r * 0.94,
            hMax: r * 1.07,
            heightFn: function (d) {
                var step = Math.round(SKY.fbm(d.x * 2.2, d.y * 2.2, d.z * 2.2, 3) * 4) / 4;
                return r * (1 + step * 0.055);
            },
            palette: [
                { t: 0.0, c: 0x4a5568 },
                { t: 0.45, c: 0xb8864b },
                { t: 0.8, c: 0xd9a85b },
                { t: 1.0, c: 0xf2cf7e }
            ]
        });

        var brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b95c, metalness: 0.55, roughness: 0.35, flatShading: true });
        var copperMat = new THREE.MeshStandardMaterial({ color: 0xc97b53, metalness: 0.5, roughness: 0.4, flatShading: true });
        var slateMat = new THREE.MeshStandardMaterial({ color: 0x4f5d75, metalness: 0.3, roughness: 0.6, flatShading: true });
        var clockGlow = SKY.registerNightGlow(new THREE.MeshStandardMaterial({
            color: 0xfff3c4,
            emissive: 0xffd166,
            emissiveIntensity: 0.8,
            flatShading: true
        }), 0.5, 1.9);

        // 4 Giant Rotating Brass Gears mounted around equator/poles
        var gearDirs = [
            new THREE.Vector3(1, 0, 0),
            new THREE.Vector3(-1, 0, 0),
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(0, 0, -1)
        ];
        var bigGears = [];
        for (var gi = 0; gi < gearDirs.length; gi++) {
            var gear = makeBrassGear(13 + (gi % 2) * 3, 12, gi % 2 === 0 ? brassMat : copperMat, slateMat);
            p.placeOnSurface(gear, gearDirs[gi], 1.2);
            bigGears.push({ mesh: gear, speed: (gi % 2 === 0 ? 0.35 : -0.42) });
        }

        // Ticking Bell Tower with swinging pendulum at north pole
        var tower = new THREE.Group();
        var tBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.5, 3.2), slateMat);
        tBase.position.y = 3.25;
        tower.add(tBase);
        var clockFace = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 3.35, 12), clockGlow);
        clockFace.rotation.x = Math.PI * 0.5;
        clockFace.position.y = 4.9;
        tower.add(clockFace);
        var tSpire = new THREE.Mesh(new THREE.ConeGeometry(2.5, 3.8, 4), copperMat);
        tSpire.position.y = 8.4;
        tSpire.rotation.y = Math.PI * 0.25;
        tower.add(tSpire);

        var pendPivot = new THREE.Group();
        pendPivot.position.set(0, 4.4, 1.85);
        var pendRod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.0, 5), brassMat);
        pendRod.position.y = -1.5;
        var pendBob = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.25, 10), brassMat);
        pendBob.rotation.x = Math.PI * 0.5;
        pendBob.position.y = -3.0;
        pendPivot.add(pendRod, pendBob);
        tower.add(pendPivot);
        p.placeOnSurface(tower, new THREE.Vector3(0, 1, 0), -0.3);

        // 5 Floating Cog-Islands orbiting planet
        var cogIslands = [];
        for (var ci = 0; ci < 5; ci++) {
            var cg = new THREE.Group();
            var cGear = makeBrassGear(4.2, 8, brassMat, copperMat);
            cg.add(cGear);
            var dome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), clockGlow);
            dome.position.y = 0.4;
            cg.add(dome);
            p.group.add(cg);

            var cn = SKY.randomDir(rand);
            var cu = new THREE.Vector3().crossVectors(cn, Math.abs(cn.y) < 0.8 ? SKY.UP : new THREE.Vector3(1, 0, 0)).normalize();
            var cv = new THREE.Vector3().crossVectors(cn, cu).normalize();
            cogIslands.push({
                group: cg,
                gear: cGear,
                n: cn, u: cu, v: cv,
                angle: rand() * Math.PI * 2,
                speed: 0.09 + rand() * 0.06,
                alt: r + 13 + rand() * 7
            });
        }

        var steamT = 0;
        var _stPos = new THREE.Vector3();
        var _stVel = new THREE.Vector3();

        p.updaters.push(function (dt, t) {
            for (var i = 0; i < bigGears.length; i++) {
                bigGears[i].mesh.rotateY(bigGears[i].speed * dt);
            }
            pendPivot.rotation.z = Math.sin(t * 2.6) * 0.52;

            for (var j = 0; j < cogIslands.length; j++) {
                var ci = cogIslands[j];
                ci.angle += ci.speed * dt;
                orientOnCircle(ci.group, ci.n, ci.u, ci.v, ci.angle, ci.alt, 0);
                ci.gear.rotation.y += 0.9 * dt;
            }

            steamT += dt;
            if (steamT > 0.16 && SKY.fxAdd) {
                steamT = 0;
                SKY.randomDir(rand, _stPos).multiplyScalar(r + 2).add(p.center);
                _stVel.copy(_stPos).sub(p.center).normalize().multiplyScalar(5.5);
                SKY.fxAdd.emit({
                    pos: _stPos,
                    vel: _stVel,
                    color: 0xffdf80,
                    size: 1.2,
                    endSize: 0.2,
                    life: 1.8,
                    alpha: 0.75,
                    drag: 0.6
                });
            }
        });

        return p;
    }

    // 11. CLOUD ARCHIPELAGO (Floating sky islands + space waterfalls, flyable center!)
    function makeCloudArchipelago() {
        var r = 42;
        var rand = SKY.rng(1111);
        var p = SKY.makePlanet({
            name: 'Cloud Archipelago',
            desc: 'Floating sky-islands suspended by balloons, with waterfalls pouring into the stars.',
            center: new THREE.Vector3(-120, 310, 140),
            radius: r,
            seed: 1111,
            spin: 0.004,
            noTerrain: true,
            cloudCount: 12,
            heightFn: function () { return 0; } // Open starry center!
        });

        var grassMat = new THREE.MeshStandardMaterial({ color: 0x8be08b, flatShading: true, roughness: 0.85 });
        var rockMat = new THREE.MeshStandardMaterial({ color: 0x9b92a8, flatShading: true, roughness: 0.9 });
        var waterMat = new THREE.MeshBasicMaterial({
            color: 0x72e5ff,
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide
        });
        var ropeMat = new THREE.MeshBasicMaterial({ color: 0xf5deb3 });
        var balloonCols = [0xff8fab, 0x7bdff2, 0xffd166, 0xb892ff, 0x80ed99, 0xffa675, 0xa0c4ff];
        var houseMat = new THREE.MeshStandardMaterial({ color: 0xfff6e5, flatShading: true });
        var roofMat = new THREE.MeshStandardMaterial({ color: 0x628ec9, flatShading: true });

        var islandOffsets = [
            new THREE.Vector3(0, 26, 0),
            new THREE.Vector3(28, 10, 12),
            new THREE.Vector3(-26, 8, 18),
            new THREE.Vector3(16, -12, -26),
            new THREE.Vector3(-24, -14, -20),
            new THREE.Vector3(0, -28, 10),
            new THREE.Vector3(22, 16, -22)
        ];

        var islands = [];
        var waterfallPoints = [];

        for (var ii = 0; ii < islandOffsets.length; ii++) {
            var ig = new THREE.Group();
            var isSize = ii === 0 ? 11.5 : (7.5 + rand() * 3.5);

            // Top grassy cap + rocky inverted cone underside
            var cap = new THREE.Mesh(new THREE.CylinderGeometry(isSize, isSize * 0.85, 2.2, 8), grassMat);
            ig.add(cap);
            var under = new THREE.Mesh(new THREE.ConeGeometry(isSize * 0.85, isSize * 1.15, 7), rockMat);
            under.rotation.x = Math.PI;
            under.position.y = -1.1 - isSize * 0.57;
            ig.add(under);

            // Tiny cute cottage on half the islands
            if (ii % 2 === 0) {
                var hb = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 2.2), houseMat);
                hb.position.set(1.5, 2.0, 0);
                var hr = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.5, 4), roofMat);
                hr.position.set(1.5, 3.6, 0);
                hr.rotation.y = Math.PI * 0.25;
                ig.add(hb, hr);
            }

            // Tethered hot-air balloon lifting the island
            var balH = isSize * 1.15 + 6;
            var bal = new THREE.Mesh(
                new THREE.SphereGeometry(isSize * 0.45, 10, 8),
                new THREE.MeshStandardMaterial({ color: balloonCols[ii % balloonCols.length], flatShading: true })
            );
            bal.position.y = balH;
            ig.add(bal);
            var tether = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, balH - 1, 5), ropeMat);
            tether.position.y = balH * 0.5;
            ig.add(tether);

            // Waterfall pouring off the side into space on 4 islands
            if (ii < 4) {
                var wf = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 26), waterMat);
                wf.position.set(isSize * 0.88, -12.5, 0);
                ig.add(wf);
                var wfEmitter = new THREE.Object3D();
                wfEmitter.position.set(isSize * 0.88, -1, 0);
                ig.add(wfEmitter);
                waterfallPoints.push(wfEmitter);
            }

            ig.position.copy(islandOffsets[ii]);
            p.group.add(ig);

            var collider = { center: new THREE.Vector3(), radius: isSize * 0.85 };
            p.extraColliders.push(collider);
            islands.push({
                group: ig,
                basePos: islandOffsets[ii].clone(),
                phase: rand() * Math.PI * 2,
                collider: collider
            });
        }

        // Rope bridges connecting island 0 to neighbors
        for (var bi = 1; bi < 5; bi++) {
            var a = islandOffsets[0];
            var b = islandOffsets[bi];
            var len = a.distanceTo(b);
            var bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, len, 5), ropeMat);
            bridge.position.lerpVectors(a, b, 0.5);
            bridge.quaternion.setFromUnitVectors(SKY.UP, b.clone().sub(a).normalize());
            p.group.add(bridge);
        }

        var wfTimer = 0;
        var _wfPos = new THREE.Vector3();
        var _wfVel = new THREE.Vector3();
        var _wfDown = new THREE.Vector3();

        p.updaters.push(function (dt, t) {
            for (var i = 0; i < islands.length; i++) {
                var isl = islands[i];
                isl.group.position.y = isl.basePos.y + Math.sin(t * 0.9 + isl.phase) * 1.6;
                isl.group.getWorldPosition(isl.collider.center);
            }

            wfTimer += dt;
            if (wfTimer > 0.06 && SKY.fxSoft && SKY.fxAdd) {
                wfTimer = 0;
                var pick = waterfallPoints[Math.floor(Math.random() * waterfallPoints.length)];
                pick.getWorldPosition(_wfPos);
                _wfDown.set(0, -1, 0).applyQuaternion(p.group.quaternion);
                _wfVel.copy(_wfDown).multiplyScalar(14 + Math.random() * 6);
                _wfVel.x += (Math.random() - 0.5) * 2.5;
                _wfVel.z += (Math.random() - 0.5) * 2.5;
                SKY.fxSoft.emit({
                    pos: _wfPos,
                    vel: _wfVel,
                    color: 0xc2f5ff,
                    size: 1.8,
                    endSize: 3.4,
                    life: 2.0,
                    alpha: 0.55,
                    drag: 0.25
                });
                SKY.fxAdd.emit({
                    pos: _wfPos,
                    vel: _wfVel,
                    color: 0x99f3ff,
                    size: 1.2,
                    endSize: 0.2,
                    life: 1.8,
                    alpha: 0.85
                });
            }
        });

        return p;
    }

    SKY.buildPlanets = function (scene) {
        var list = [
            makeVerdantHollow(),
            makeAzura(),
            makeDunehold(),
            makeGlacia(),
            makeEmber(),
            makeSporeling(),
            makeHalo(),
            makeLittleRose(),
            makeSakura(),
            makeClockwork(),
            makeCloudArchipelago()
        ];
        for (var i = 0; i < list.length; i++) {
            scene.add(list[i].group);
            scene.add(list[i].cloudPivot);
        }
        return list;
    };
})();
