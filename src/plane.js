(function () {
    'use strict';
    var SKY = window.SKY = window.SKY || {};

    var AIRCRAFT_LIST = [
        { id: 'prop',     name: 'Classic Prop',    speedMult: 1.0,  turnMult: 1.0,  wingL: [3.0, 0.1, -0.3],  wingR: [-3.0, 0.1, -0.3],  tail: [0, 0.35, -3.0] },
        { id: 'paper',    name: 'Paper Airplane',  speedMult: 0.92, turnMult: 0.9,  wingL: [2.4, -0.1, -2.0], wingR: [-2.4, -0.1, -2.0], tail: [0, 0.15, -2.6] },
        { id: 'biplane',  name: 'Vintage Biplane', speedMult: 0.96, turnMult: 1.25, wingL: [2.9, 0.85, 0.2],  wingR: [-2.9, 0.85, 0.2],  tail: [0, 0.4, -2.9] },
        { id: 'seaplane', name: 'Sunny Seaplane',  speedMult: 1.04, turnMult: 1.05, wingL: [3.2, 0.72, 0.1],  wingR: [-3.2, 0.72, 0.1],  tail: [0, 0.45, -3.0] }
    ];

    var PAINT_JOBS = [
        { name: 'Classic',        primary: 0xf25c54, secondary: 0xfff5e4, accent: 0xffd166, unlocked: true },
        { name: 'Sky Pastel',     primary: 0x7bdff2, secondary: 0xffffff, accent: 0xffb3c6, unlocked: true },
        { name: 'Sakura Blossom', primary: 0xff8fab, secondary: 0xfff0f5, accent: 0xffe680, unlocked: false },
        { name: 'Starlight Gold', primary: 0x485696, secondary: 0xffdf6b, accent: 0x99f3ff, unlocked: false },
        { name: 'Mint Breeze',    primary: 0x6ee7b7, secondary: 0xf4fff8, accent: 0xffa675, unlocked: false },
        { name: 'Midnight Neon',  primary: 0x7b2cbf, secondary: 0x4cc9f0, accent: 0xff5d8f, unlocked: false }
    ];

    SKY.makePlane = function (scene) {
        var root = new THREE.Group();
        var visual = new THREE.Group();
        root.add(visual);
        scene.add(root);

        // Shared dynamic paint materials
        var primaryMat = new THREE.MeshStandardMaterial({ color: PAINT_JOBS[0].primary, roughness: 0.45, flatShading: true });
        var secondaryMat = new THREE.MeshStandardMaterial({ color: PAINT_JOBS[0].secondary, roughness: 0.5, flatShading: true });
        var accentMat = new THREE.MeshStandardMaterial({ color: PAINT_JOBS[0].accent, side: THREE.DoubleSide, flatShading: true });
        var darkMat = new THREE.MeshStandardMaterial({ color: 0x3b3b4f, roughness: 0.7, flatShading: true });
        var glassMat = new THREE.MeshStandardMaterial({
            color: 0x99e2ff,
            transparent: true,
            opacity: 0.6,
            roughness: 0.15
        });
        var skinMat = new THREE.MeshStandardMaterial({ color: 0xffe0bd });
        var paperMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide, flatShading: true });
        var paperTrimMat = new THREE.MeshStandardMaterial({ color: PAINT_JOBS[0].primary, roughness: 0.7, side: THREE.DoubleSide, flatShading: true });

        var propSpinners = [];
        var propDiscs = [];
        var scarfPivots = [];

        function makePropeller(zPos, scale) {
            var pg = new THREE.Group();
            pg.position.set(0, 0, zPos);
            pg.scale.setScalar(scale || 1);
            var blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.0, 0.05), darkMat);
            pg.add(blade);
            var disc = new THREE.Mesh(
                new THREE.CircleGeometry(1.0, 16),
                new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
            );
            pg.add(disc);
            propSpinners.push(pg);
            propDiscs.push(disc);
            return pg;
        }

        function makePilotScarf(yPos, zPos) {
            var holder = new THREE.Group();
            var head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), skinMat);
            head.position.set(0, yPos, zPos);
            holder.add(head);
            var sp = new THREE.Group();
            sp.position.set(0, yPos - 0.1, zPos - 0.25);
            var scarf = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 1.05), accentMat);
            scarf.position.z = -0.52;
            sp.add(scarf);
            holder.add(sp);
            scarfPivots.push(sp);
            return holder;
        }

        // --- 1. CLASSIC PROP ---
        var mProp = new THREE.Group();
        var fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.78, 4.4, 8), primaryMat);
        fuse.rotation.x = Math.PI * 0.5;
        mProp.add(fuse);
        var nose = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.1, 8), secondaryMat);
        nose.rotation.x = Math.PI * 0.5;
        nose.position.z = 2.7;
        mProp.add(nose);
        var tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 8), secondaryMat);
        tailCone.rotation.x = -Math.PI * 0.5;
        tailCone.position.z = -2.65;
        mProp.add(tailCone);
        var wingGeo = new THREE.BoxGeometry(3.1, 0.18, 1.5);
        var wingL = new THREE.Mesh(wingGeo, secondaryMat);
        wingL.position.set(1.5, 0.12, 0.25); wingL.rotation.z = 0.07;
        var wingR = new THREE.Mesh(wingGeo, secondaryMat);
        wingR.position.set(-1.5, 0.12, 0.25); wingR.rotation.z = -0.07;
        mProp.add(wingL, wingR);
        var tipGeo = new THREE.BoxGeometry(0.55, 0.2, 1.52);
        var tipL = new THREE.Mesh(tipGeo, primaryMat);
        tipL.position.set(2.75, 0.21, 0.25); tipL.rotation.z = 0.07;
        var tipR = new THREE.Mesh(tipGeo, primaryMat);
        tipR.position.set(-2.75, 0.21, 0.25); tipR.rotation.z = -0.07;
        mProp.add(tipL, tipR);
        var hStab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.75), primaryMat);
        hStab.position.set(0, 0.15, -2.25);
        var vFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.9), primaryMat);
        vFin.position.set(0, 0.65, -2.2);
        mProp.add(hStab, vFin);
        var canopy = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), glassMat);
        canopy.position.set(0, 0.68, 0.35); canopy.scale.set(0.85, 0.85, 1.3);
        mProp.add(canopy);
        mProp.add(makePilotScarf(0.78, 0.3));
        var wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 8);
        wheelGeo.rotateZ(Math.PI * 0.5);
        var wL = new THREE.Mesh(wheelGeo, darkMat); wL.position.set(0.6, -0.78, 0.8);
        var wR = new THREE.Mesh(wheelGeo, darkMat); wR.position.set(-0.6, -0.78, 0.8);
        mProp.add(wL, wR);
        mProp.add(makePropeller(3.3, 1.0));
        visual.add(mProp);

        // --- 2. FOLDED PAPER AIRPLANE ---
        var mPaper = new THREE.Group();
        var pGeo = new THREE.BufferGeometry();
        // Crisp folded origami dart: nose at +Z=3.2, back at -Z=2.4, wingspan 5.2
        pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
            // Left outer wing
            0, 0.25, 3.2,   2.6, 0.15, -2.2,   0.25, 0.22, -2.2,
            // Right outer wing
            0, 0.25, 3.2,   -0.25, 0.22, -2.2,  -2.6, 0.15, -2.2,
            // Left keel fold
            0, 0.25, 3.2,   0.25, 0.22, -2.2,   0, -0.75, -2.1,
            // Right keel fold
            0, 0.25, 3.2,   0, -0.75, -2.1,    -0.25, 0.22, -2.2
        ]), 3));
        pGeo.computeVertexNormals();
        var paperMesh = new THREE.Mesh(pGeo, paperMat);
        mPaper.add(paperMesh);
        // Colored racing stripe along paper dart spine
        var stripeGeo = new THREE.BufferGeometry();
        stripeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
            0, 0.28, 3.1,   0.95, 0.22, -2.2,   0.45, 0.25, -2.2,
            0, 0.28, 3.1,   -0.45, 0.25, -2.2,  -0.95, 0.22, -2.2
        ]), 3));
        stripeGeo.computeVertexNormals();
        mPaper.add(new THREE.Mesh(stripeGeo, paperTrimMat));
        mPaper.visible = false;
        visual.add(mPaper);

        // --- 3. VINTAGE BIPLANE ---
        var mBi = new THREE.Group();
        var bFuse = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 4.2, 8), primaryMat);
        bFuse.rotation.x = Math.PI * 0.5;
        mBi.add(bFuse);
        var bNose = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.65, 8), accentMat);
        bNose.rotation.x = Math.PI * 0.5; bNose.position.z = 2.4;
        mBi.add(bNose);
        var bLowWing = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.14, 1.35), secondaryMat);
        bLowWing.position.set(0, -0.25, 0.3);
        var bTopWing = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.14, 1.4), primaryMat);
        bTopWing.position.set(0, 0.92, 0.45);
        mBi.add(bLowWing, bTopWing);
        var strutGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.2, 5);
        var strutXs = [-2.0, -0.75, 0.75, 2.0];
        for (var si = 0; si < strutXs.length; si++) {
            var st = new THREE.Mesh(strutGeo, darkMat);
            st.position.set(strutXs[si], 0.34, 0.38);
            mBi.add(st);
        }
        var bHStab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.75), secondaryMat);
        bHStab.position.set(0, 0.15, -2.15);
        var bVFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 0.95), primaryMat);
        bVFin.position.set(0, 0.7, -2.1);
        mBi.add(bHStab, bVFin);
        mBi.add(makePilotScarf(0.75, -0.35));
        var bwL = new THREE.Mesh(wheelGeo, darkMat); bwL.position.set(0.75, -0.95, 0.85);
        var bwR = new THREE.Mesh(wheelGeo, darkMat); bwR.position.set(-0.75, -0.95, 0.85);
        mBi.add(bwL, bwR);
        mBi.add(makePropeller(2.85, 1.05));
        mBi.visible = false;
        visual.add(mBi);

        // --- 4. SUNNY SEAPLANE ---
        var mSea = new THREE.Group();
        var sFuse = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.15, 4.3), secondaryMat);
        mSea.add(sFuse);
        var sNose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.0, 8), primaryMat);
        sNose.rotation.x = Math.PI * 0.5; sNose.position.z = 2.6;
        mSea.add(sNose);
        var sWing = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.2, 1.55), primaryMat);
        sWing.position.set(0, 0.72, 0.15);
        mSea.add(sWing);
        var sHStab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.8), primaryMat);
        sHStab.position.set(0, 0.45, -2.25);
        var sVFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 1.0), primaryMat);
        sVFin.position.set(0, 0.95, -2.2);
        mSea.add(sHStab, sVFin);
        var sGlass = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 1.1), glassMat);
        sGlass.position.set(0, 0.3, 1.35);
        mSea.add(sGlass);
        // Twin pontoons underneath
        var pontoonGeo = new THREE.CylinderGeometry(0.28, 0.34, 3.6, 7);
        pontoonGeo.rotateX(Math.PI * 0.5);
        var pL = new THREE.Mesh(pontoonGeo, accentMat); pL.position.set(1.05, -1.15, 0.3);
        var pR = new THREE.Mesh(pontoonGeo, accentMat); pR.position.set(-1.05, -1.15, 0.3);
        var ps1 = new THREE.Mesh(strutGeo, darkMat); ps1.position.set(0.95, -0.65, 0.8); ps1.scale.y = 0.7;
        var ps2 = new THREE.Mesh(strutGeo, darkMat); ps2.position.set(-0.95, -0.65, 0.8); ps2.scale.y = 0.7;
        var ps3 = new THREE.Mesh(strutGeo, darkMat); ps3.position.set(0.95, -0.65, -0.4); ps3.scale.y = 0.7;
        var ps4 = new THREE.Mesh(strutGeo, darkMat); ps4.position.set(-0.95, -0.65, -0.4); ps4.scale.y = 0.7;
        mSea.add(pL, pR, ps1, ps2, ps3, ps4);
        mSea.add(makePropeller(3.2, 1.0));
        mSea.visible = false;
        visual.add(mSea);

        var modelGroups = [mProp, mPaper, mBi, mSea];
        var aircraftIdx = 0;
        var paintIdx = 0;

        function applyPaint(idx) {
            var pj = PAINT_JOBS[idx];
            primaryMat.color.setHex(pj.primary);
            secondaryMat.color.setHex(pj.secondary);
            accentMat.color.setHex(pj.accent);
            paperTrimMat.color.setHex(pj.primary);
        }

        // State
        var plane = {
            root: root,
            visual: visual,
            pos: new THREE.Vector3(0, 62, 0),
            f: new THREE.Vector3(0, 0, 1),
            u: new THREE.Vector3(0, 1, 0),
            right: new THREE.Vector3(-1, 0, 0),
            trailSide: new THREE.Vector3(-1, 0, 0),
            speed: 40,
            boostTimer: 0,
            autopilot: false,
            apTarget: null,
            apOrbitTimer: 0,
            closestPlanet: null,
            closestWeight: 0,
            wingtipL: new THREE.Vector3(),
            wingtipR: new THREE.Vector3(),
            tailPos: new THREE.Vector3(),
            bankAngle: 0,
            pitchAngle: 0,
            rollTimer: 0,
            rollDur: 0.85,
            rollDir: 1,
            rollAngle: 0
        };

        var _basis = new THREE.Matrix4();
        var _xAxis = new THREE.Vector3();
        var _uTarget = new THREE.Vector3();
        var _uRef = new THREE.Vector3();
        var _tangent = new THREE.Vector3();
        var _uT = new THREE.Vector3();
        var _toCenter = new THREE.Vector3();
        var _localDir = new THREE.Vector3();
        var _worldNormal = new THREE.Vector3();
        var _toTarget = new THREE.Vector3();
        var _sparkPos = new THREE.Vector3();
        var _sparkVel = new THREE.Vector3();

        function syncTransform(t) {
            plane.right.crossVectors(plane.f, plane.u).normalize();
            _xAxis.crossVectors(plane.u, plane.f).normalize();
            _basis.makeBasis(_xAxis, plane.u, plane.f);
            root.position.copy(plane.pos);
            root.quaternion.setFromRotationMatrix(_basis);

            if (t !== undefined) {
                visual.position.y = Math.sin(t * 2.5) * 0.14;
                for (var s = 0; s < scarfPivots.length; s++) {
                    scarfPivots[s].rotation.y = Math.sin(t * 14) * 0.35;
                    scarfPivots[s].rotation.x = Math.cos(t * 11) * 0.15;
                }
            }
            root.updateMatrixWorld(true);
            var cfg = AIRCRAFT_LIST[aircraftIdx];
            plane.wingtipL.set(cfg.wingL[0], cfg.wingL[1], cfg.wingL[2]).applyMatrix4(visual.matrixWorld);
            plane.wingtipR.set(cfg.wingR[0], cfg.wingR[1], cfg.wingR[2]).applyMatrix4(visual.matrixWorld);
            plane.tailPos.set(cfg.tail[0], cfg.tail[1], cfg.tail[2]).applyMatrix4(visual.matrixWorld);
            // Rolled right vector for corkscrew ribbon trail during barrel rolls
            plane.trailSide.set(-1, 0, 0).transformDirection(visual.matrixWorld).normalize();
        }

        plane.cycleAircraft = function () {
            modelGroups[aircraftIdx].visible = false;
            aircraftIdx = (aircraftIdx + 1) % AIRCRAFT_LIST.length;
            modelGroups[aircraftIdx].visible = true;
            syncTransform();
            return AIRCRAFT_LIST[aircraftIdx].name;
        };

        plane.getAircraftId = function () { return AIRCRAFT_LIST[aircraftIdx].id; };
        plane.getAircraftName = function () { return AIRCRAFT_LIST[aircraftIdx].name; };

        plane.cyclePaint = function () {
            for (var step = 1; step <= PAINT_JOBS.length; step++) {
                var cand = (paintIdx + step) % PAINT_JOBS.length;
                if (PAINT_JOBS[cand].unlocked) {
                    paintIdx = cand;
                    applyPaint(paintIdx);
                    return PAINT_JOBS[paintIdx].name;
                }
            }
            return PAINT_JOBS[paintIdx].name;
        };

        plane.unlockNextPaint = function () {
            for (var i = 0; i < PAINT_JOBS.length; i++) {
                if (!PAINT_JOBS[i].unlocked) {
                    PAINT_JOBS[i].unlocked = true;
                    paintIdx = i;
                    applyPaint(paintIdx);
                    return PAINT_JOBS[i].name;
                }
            }
            return null;
        };

        plane.triggerRoll = function (dir) {
            if (plane.rollTimer > 0) return false;
            plane.rollDir = dir >= 0 ? 1 : -1;
            plane.rollTimer = plane.rollDur;
            if (SKY.audio) SKY.audio.whoosh();
            if (SKY.fxAdd) {
                for (var i = 0; i < 14; i++) {
                    _sparkPos.copy(plane.pos);
                    _sparkVel.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
                    SKY.fxAdd.emit({
                        pos: _sparkPos,
                        vel: _sparkVel,
                        color: i % 2 === 0 ? 0xffe680 : 0xffb3ec,
                        size: 1.4,
                        endSize: 0.2,
                        life: 0.85,
                        alpha: 0.9
                    });
                }
            }
            return true;
        };

        function pickAutopilotTarget(planets) {
            var best = null;
            var bestD = Infinity;
            for (var i = 0; i < planets.length; i++) {
                if (!planets[i].discovered) {
                    var d = plane.pos.distanceTo(planets[i].center);
                    if (d < bestD) {
                        bestD = d;
                        best = planets[i];
                    }
                }
            }
            if (best) return best;
            if (!plane.apTarget) return planets[0];
            var idx = planets.indexOf(plane.apTarget);
            return planets[(idx + 1) % planets.length];
        }

        plane.setAutopilot = function (on, planets) {
            plane.autopilot = !!on;
            if (plane.autopilot && planets) {
                plane.apTarget = pickAutopilotTarget(planets);
                plane.apOrbitTimer = 0;
            } else {
                plane.apTarget = null;
            }
        };

        plane.placeOrbiting = function (planet, altOffset) {
            var minSafe = (planet.clearance || 0) + 6;
            var alt = planet.radius + Math.max(altOffset || 18, minSafe);
            plane.pos.copy(planet.center).add(new THREE.Vector3(0, alt, 0));
            plane.f.set(0, 0, 1);
            plane.u.set(0, 1, 0);
            plane.speed = 40;
            syncTransform(0);
        };

        plane.update = function (dt, t, input, planets) {
            var yawIn = input.yaw || 0;
            var pitchIn = input.pitch || 0;
            var boost = !!input.boost;
            var slow = !!input.slow;
            var cfg = AIRCRAFT_LIST[aircraftIdx];

            // Autopilot steering
            if (plane.autopilot) {
                if (Math.abs(yawIn) > 0.05 || Math.abs(pitchIn) > 0.05) {
                    plane.autopilot = false;
                    plane.apTarget = null;
                    if (SKY.ui) SKY.ui.toast('Autopilot off', 'Manual control');
                } else {
                    if (!plane.apTarget) plane.apTarget = pickAutopilotTarget(planets);
                    var tgt = plane.apTarget;
                    var distToTgt = plane.pos.distanceTo(tgt.center);
                    if (distToTgt < tgt.zoneR * 0.85) {
                        plane.apOrbitTimer += dt;
                        yawIn = 0;
                        pitchIn = 0;
                        if (plane.apOrbitTimer > 25) {
                            plane.apOrbitTimer = 0;
                            var prev = tgt;
                            plane.apTarget = pickAutopilotTarget(planets);
                            if (plane.apTarget === prev) {
                                var idx = planets.indexOf(prev);
                                plane.apTarget = planets[(idx + 1) % planets.length];
                            }
                        }
                    } else {
                        _toTarget.copy(tgt.center).sub(plane.pos).normalize();
                        plane.right.crossVectors(plane.f, plane.u).normalize();
                        yawIn = SKY.clamp(_toTarget.dot(plane.right) * 2.5, -1, 1);
                        pitchIn = SKY.clamp(_toTarget.dot(plane.u) * 2.5, -1, 1);
                    }
                }
            }

            // 1. Planet gravity/up influence
            var maxW = 0;
            var bestP = null;
            var bestD = 0;
            for (var i = 0; i < planets.length; i++) {
                var pl = planets[i];
                var d = plane.pos.distanceTo(pl.center);
                if (d < pl.zoneR) {
                    var w = SKY.smoothstep(pl.zoneR, pl.fullR, d);
                    if (w > maxW) {
                        maxW = w;
                        bestP = pl;
                        bestD = d;
                    }
                }
            }
            plane.closestPlanet = bestP;
            plane.closestWeight = maxW;

            if (bestP && maxW > 0.001) {
                _uTarget.copy(plane.pos).sub(bestP.center).normalize();
                _uRef.copy(plane.u).lerp(_uTarget, maxW).normalize();
            } else {
                _uRef.copy(plane.u);
            }

            // 2. Yaw around U_ref
            if (Math.abs(yawIn) > 0.001) {
                plane.f.applyAxisAngle(_uRef, -yawIn * 1.3 * cfg.turnMult * dt).normalize();
            }

            // 3. Pitch around right axis
            plane.right.crossVectors(plane.f, plane.u);
            if (plane.right.lengthSq() < 0.0001) {
                plane.right.set(-1, 0, 0);
            } else {
                plane.right.normalize();
            }
            if (Math.abs(pitchIn) > 0.001) {
                var pAng = pitchIn * 1.0 * cfg.turnMult * dt;
                plane.f.applyAxisAngle(plane.right, pAng).normalize();
                plane.u.applyAxisAngle(plane.right, pAng).normalize();
            }

            // 4. Altitude hold (chill orbiting)
            if (Math.abs(pitchIn) < 0.01 && maxW > 0.01 && bestP) {
                _tangent.copy(plane.f).addScaledVector(_uTarget, -plane.f.dot(_uTarget));
                if (_tangent.lengthSq() > 0.001) {
                    _tangent.normalize();
                    plane.f.lerp(_tangent, 1 - Math.exp(-10 * maxW * dt)).normalize();
                }
            }

            // 5. Auto-level toward U_ref
            _uT.copy(_uRef).addScaledVector(plane.f, -plane.f.dot(_uRef));
            if (_uT.length() > 0.05) {
                _uT.normalize();
                plane.u.lerp(_uT, Math.min(1, 3.0 * dt)).normalize();
            }
            plane.u.addScaledVector(plane.f, -plane.u.dot(plane.f)).normalize();

            // 6. Speed & advance
            if (plane.boostTimer > 0) plane.boostTimer = Math.max(0, plane.boostTimer - dt);
            var targetSpeed = 40 * cfg.speedMult;
            if (plane.boostTimer > 0) targetSpeed = 140;
            else if (boost) targetSpeed = 110 * cfg.speedMult;
            else if (slow) targetSpeed = 18;
            else if (plane.autopilot && (!plane.apTarget || plane.pos.distanceTo(plane.apTarget.center) > plane.apTarget.zoneR)) {
                targetSpeed = 85;
            }
            plane.speed = SKY.damp(plane.speed, targetSpeed, 1.5, dt);
            plane.pos.addScaledVector(plane.f, plane.speed * dt);

            // Prevent outward centrifugal chord drift when passively orbiting
            if (Math.abs(pitchIn) < 0.01 && maxW > 0.05 && bestP && bestD > 0) {
                _toCenter.copy(plane.pos).sub(bestP.center);
                var curR = _toCenter.length();
                if (curR > 0.001) {
                    var radialDot = Math.abs(plane.f.dot(_toCenter) / curR);
                    var lockW = maxW * (1 - SKY.smoothstep(0.0, 0.35, radialDot));
                    var targetR = SKY.lerp(curR, bestD, lockW);
                    plane.pos.copy(bestP.center).addScaledVector(_toCenter, targetR / curR);
                }
            }

            // 7. Soft collision (never crash)
            for (var j = 0; j < planets.length; j++) {
                var p = planets[j];
                _toCenter.copy(plane.pos).sub(p.center);
                var dist = _toCenter.length();
                if (dist < p.radius * 1.5 + p.clearance + 20) {
                    _worldNormal.copy(_toCenter).divideScalar(Math.max(0.001, dist));
                    p.worldToLocalDir(_worldNormal, _localDir);
                    var hVal = p.heightAt(_localDir);
                    if (hVal > 0.1) {
                        var minR = hVal + 4 + p.clearance;
                        if (dist < minR) {
                            plane.pos.copy(p.center).addScaledVector(_worldNormal, minR);
                            var fn = plane.f.dot(_worldNormal);
                            if (fn < 0) {
                                plane.f.addScaledVector(_worldNormal, -fn * 1.2).normalize();
                                plane.u.addScaledVector(plane.f, -plane.u.dot(plane.f)).normalize();
                            }
                            if (SKY.fxAdd) {
                                for (var s = 0; s < 3; s++) {
                                    _sparkPos.copy(plane.pos);
                                    _sparkVel.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
                                    SKY.fxAdd.emit({ pos: _sparkPos, vel: _sparkVel, color: 0xfff3a1, size: 1.3, endSize: 0.2, life: 0.7, alpha: 0.9 });
                                }
                            }
                        }
                    }
                }
                for (var ec = 0; ec < p.extraColliders.length; ec++) {
                    var col = p.extraColliders[ec];
                    _toCenter.copy(plane.pos).sub(col.center);
                    var ed = _toCenter.length();
                    var eMin = col.radius + 4;
                    if (ed < eMin && ed > 0.001) {
                        _worldNormal.copy(_toCenter).divideScalar(ed);
                        plane.pos.copy(col.center).addScaledVector(_worldNormal, eMin);
                        var efn = plane.f.dot(_worldNormal);
                        if (efn < 0) plane.f.addScaledVector(_worldNormal, -efn * 1.2).normalize();
                    }
                }
            }

            // 8. World bounds
            if (plane.pos.length() > 2200) {
                _toCenter.copy(plane.pos).normalize().multiplyScalar(-1);
                plane.f.lerp(_toCenter, Math.min(1, dt * 1.8)).normalize();
                plane.u.addScaledVector(plane.f, -plane.u.dot(plane.f)).normalize();
            }

            // 9. Barrel roll animation + visual tilt + propellers
            if (plane.rollTimer > 0) {
                plane.rollTimer = Math.max(0, plane.rollTimer - dt);
                var progress = 1 - plane.rollTimer / plane.rollDur;
                var eased = progress < 0.5
                    ? 2 * progress * progress
                    : 1 - Math.pow(-2 * progress + 2, 2) / 2;
                plane.rollAngle = plane.rollDir * eased * Math.PI * 2;
            } else {
                plane.rollAngle = 0;
            }

            plane.bankAngle = SKY.damp(plane.bankAngle, yawIn * 0.6, 6, dt);
            plane.pitchAngle = SKY.damp(plane.pitchAngle, -pitchIn * 0.15, 6, dt);
            visual.rotation.z = plane.bankAngle + plane.rollAngle;
            visual.rotation.x = plane.pitchAngle;

            var discAlpha = SKY.clamp((plane.speed - 30) / 100, 0.12, 0.38);
            for (var pi = 0; pi < propSpinners.length; pi++) {
                propSpinners[pi].rotation.z += plane.speed * 0.45 * dt;
                propDiscs[pi].material.opacity = discAlpha;
            }

            syncTransform(t);
        };

        syncTransform(0);
        return plane;
    };
})();
