(function () {
    'use strict';
    var SKY = window.SKY = window.SKY || {};

    function parseQuery() {
        var out = {};
        var q = window.location.search.substring(1);
        if (!q) return out;
        var parts = q.split('&');
        for (var i = 0; i < parts.length; i++) {
            var kv = parts[i].split('=');
            if (kv[0]) out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '1');
        }
        return out;
    }

    window.addEventListener('DOMContentLoaded', function () {
        var params = parseQuery();
        var canvasHost = document.getElementById('canvas-host');

        var renderer = new THREE.WebGLRenderer({
            antialias: true,
            preserveDrawingBuffer: true
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;
        canvasHost.appendChild(renderer.domElement);

        var scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0xeef2ff, 0);

        var camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.5, 12000);

        // Lighting
        var sunDir = new THREE.Vector3(1, 0.6, 0.4).normalize();
        var dirLight = new THREE.DirectionalLight(0xfff5e4, 3.0);
        dirLight.position.copy(sunDir).multiplyScalar(1000);
        scene.add(dirLight);

        var hemiLight = new THREE.HemisphereLight(0xbfd8ff, 0x403050, 1.2);
        scene.add(hemiLight);

        var ambLight = new THREE.AmbientLight(0xffffff, 0.25);
        scene.add(ambLight);

        // Particles & Cloud Sprites
        SKY.initParticles(scene);
        SKY.initCloudSprites(scene);

        // Planets & World
        var planets = SKY.buildPlanets(scene);
        var world = SKY.buildWorld(scene, planets);
        world.momo.isWhale = true;

        var journalEntries = planets.concat([world.momo]);

        // Plane & Trails
        var plane = SKY.makePlane(scene);
        var mainTrail = new SKY.Trail({
            maxPoints: 2000,
            minDist: 1.5,
            width: 1.2,
            lifetime: 30,
            colorMode: 'rainbow'
        });
        var wingTrailL = new SKY.Trail({
            maxPoints: 300,
            minDist: 1.2,
            width: 0.25,
            lifetime: 4,
            colorMode: 'white'
        });
        var wingTrailR = new SKY.Trail({
            maxPoints: 300,
            minDist: 1.2,
            width: 0.25,
            lifetime: 4,
            colorMode: 'white'
        });
        scene.add(mainTrail.mesh);
        scene.add(wingTrailL.mesh);
        scene.add(wingTrailR.mesh);

        // UI
        var ui = SKY.initUI(journalEntries, world.rings.length, {
            onStart: function () {}
        });

        var skyWriting = params.skywrite === '1';

        // Debug / URL params
        if (params.plane !== undefined) {
            var pSteps = parseInt(params.plane, 10);
            if (!isNaN(pSteps) && pSteps > 0) {
                for (var psI = 0; psI < pSteps; psI++) plane.cycleAircraft();
            }
        }
        if (params.mood !== undefined) {
            var mIdx = parseInt(params.mood, 10);
            if (!isNaN(mIdx)) world.setSkyMood(mIdx);
        }
        if (params.warp !== undefined) {
            if (params.warp === 'whale') {
                world.update(0.01, 0.01, plane.pos);
                plane.pos.copy(world.momo.center).add(new THREE.Vector3(0, 16, -28));
                plane.f.set(0, 0, 1);
                plane.u.set(0, 1, 0);
                world.momo.discovered = true;
            } else {
                var idx = parseInt(params.warp, 10);
                if (!isNaN(idx) && planets[idx]) {
                    plane.placeOrbiting(planets[idx], 18);
                    planets[idx].discovered = true;
                }
            }
            ui.refreshJournal();
        }

        if (params.autostart === '1') {
            ui.start();
        }
        if (params.autopilot === '1') {
            plane.setAutopilot(true, planets);
        }

        function currentPlaceName() {
            if (plane.pos.distanceTo(world.momo.center) < 110) return 'Momo the Space Whale';
            if (plane.closestPlanet && plane.closestWeight > 0.15) return plane.closestPlanet.name;
            return 'the Open Sky';
        }

        function takePostcard() {
            renderer.render(scene, camera);
            var place = currentPlaceName();
            ui.snapPostcard(renderer.domElement, place);
            if (!ui.isPhotoMode()) {
                ui.toast('Postcard Snapped!', 'Greetings from ' + place + ' (saved & added to Journal)');
            }
        }

        // Input state
        var keys = {};
        var pointerDown = false;
        var ptrX = 0;
        var ptrY = 0;

        window.addEventListener('keydown', function (e) {
            if (!ui.started()) {
                ui.start();
            }
            var code = e.code;
            if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') {
                e.preventDefault();
            }
            if (e.repeat) {
                keys[code] = true;
                return;
            }
            keys[code] = true;

            if (code === 'Escape') {
                ui.togglePause();
            } else if (code === 'KeyQ') {
                plane.triggerRoll(1);
            } else if (code === 'KeyE') {
                plane.triggerRoll(-1);
            } else if (code === 'KeyV') {
                var aName = plane.cycleAircraft();
                ui.toast('Hangar', 'Now flying: ' + aName);
            } else if (code === 'KeyC') {
                var pName = plane.cyclePaint();
                ui.toast('Paint Job', pName);
            } else if (code === 'KeyB') {
                skyWriting = !skyWriting;
                ui.toast('Sky-Writing', skyWriting ? 'Smoke ON \u2014 draw shapes in the sky!' : 'Smoke OFF');
            } else if (code === 'KeyM') {
                var moodName = world.cycleSkyMood();
                ui.toast('Sky Mood', moodName);
            } else if (code === 'KeyK' || (code === 'Enter' && ui.isPhotoMode())) {
                takePostcard();
            } else if (code === 'KeyF') {
                plane.setAutopilot(!plane.autopilot, planets);
                if (plane.autopilot && plane.apTarget) {
                    var nm = plane.apTarget.discovered ? plane.apTarget.name : 'an uncharted world';
                    ui.toast('Autopilot engaged', 'Cruising toward ' + nm);
                } else {
                    ui.toast('Autopilot off', 'Manual control');
                }
            } else if (code === 'KeyT') {
                var m = mainTrail.cycleMode();
                ui.toast('Trail color', 'Mode: ' + m);
            } else if (code === 'KeyJ') {
                ui.toggleJournal();
            } else if (code === 'KeyH') {
                ui.toggleHelp();
            } else if (code === 'KeyN') {
                var muted = SKY.audio.toggleMute();
                ui.toast('Sound', muted ? 'Muted' : 'Unmuted');
            } else if (code === 'KeyP') {
                ui.togglePhoto();
            }
        });

        window.addEventListener('keyup', function (e) {
            keys[e.code] = false;
        });

        renderer.domElement.addEventListener('pointerdown', function (e) {
            if (!ui.started()) {
                ui.start();
            }
            pointerDown = true;
            ptrX = (e.clientX / window.innerWidth) * 2 - 1;
            ptrY = (e.clientY / window.innerHeight) * 2 - 1;
        });
        window.addEventListener('pointermove', function (e) {
            if (!pointerDown) return;
            ptrX = (e.clientX / window.innerWidth) * 2 - 1;
            ptrY = (e.clientY / window.innerHeight) * 2 - 1;
        });
        window.addEventListener('pointerup', function () {
            pointerDown = false;
        });

        window.addEventListener('resize', function () {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });

        // Loop state
        var simTime = 0;
        var startDiscoverTimer = 0;
        var ringsPassed = 0;
        var cloudFogSmoothed = 0;
        var planeCloudWispTimer = 0;
        var cloudSpriteCooldown = 0;
        var skyWriteTimer = 0;
        var wakeTimer = 0;
        var camOrbitMode = params.cam === 'orbit';
        var camTargetPos = new THREE.Vector3();
        var camLookTarget = new THREE.Vector3();
        var _ringSparkPos = new THREE.Vector3();
        var _ringSparkVel = new THREE.Vector3();
        var _wispVel = new THREE.Vector3();
        var _wakePos = new THREE.Vector3();
        var _wakeVel = new THREE.Vector3();
        var _rainbowMistCols = [0xffa6c9, 0xffe49e, 0xa8ffcb, 0x99e6ff, 0xd4b3ff];

        camera.position.copy(plane.pos).addScaledVector(plane.f, -16).addScaledVector(plane.u, 5);
        camera.up.copy(plane.u);
        camera.lookAt(plane.pos.clone().addScaledVector(plane.f, 12));

        function readInput() {
            var yaw = 0;
            var pitch = 0;
            if (keys.KeyA || keys.ArrowLeft) yaw -= 1;
            if (keys.KeyD || keys.ArrowRight) yaw += 1;
            if (keys.KeyW || keys.ArrowUp) pitch += 1;
            if (keys.KeyS || keys.ArrowDown) pitch -= 1;

            if (pointerDown) {
                if (Math.abs(ptrX) > 0.08) yaw = SKY.clamp(ptrX * 1.4, -1, 1);
                if (Math.abs(ptrY) > 0.08) pitch = SKY.clamp(-ptrY * 1.4, -1, 1);
            }

            return {
                yaw: yaw,
                pitch: pitch,
                boost: !!(keys.ShiftLeft || keys.ShiftRight),
                slow: !!(keys.Space || keys.ControlLeft || keys.ControlRight)
            };
        }

        function emitBurst(center, count, colors) {
            if (!SKY.fxAdd) return;
            for (var s = 0; s < count; s++) {
                _ringSparkPos.copy(center);
                _ringSparkVel.set((Math.random() - 0.5) * 28, (Math.random() - 0.5) * 28, (Math.random() - 0.5) * 28);
                SKY.fxAdd.emit({
                    pos: _ringSparkPos,
                    vel: _ringSparkVel,
                    color: colors[s % colors.length],
                    size: 2.0,
                    endSize: 0.2,
                    life: 1.5,
                    alpha: 0.95
                });
            }
        }

        var azuraPlanet = planets[1];

        function stepSimulation(dt, isPreSim) {
            simTime += dt;

            for (var i = 0; i < planets.length; i++) {
                planets[i].update(dt, simTime);
            }
            world.update(dt, simTime, plane.pos);
            world.applyLighting(dirLight, hemiLight, ambLight, dt, simTime);
            SKY.updateCloudSprites(dt, simTime);

            var inp = isPreSim ? { yaw: 0, pitch: 0, boost: false, slow: false } : readInput();
            if (!ui.started() && !isPreSim) {
                inp = { yaw: 0, pitch: 0, boost: false, slow: false };
            }
            plane.update(dt, simTime, inp, planets);

            // Use rolled trailSide so barrel rolls corkscrew the ribbon!
            mainTrail.update(plane.tailPos, plane.trailSide, simTime, dt);
            wingTrailL.update(plane.wingtipL, plane.trailSide, simTime, dt);
            wingTrailR.update(plane.wingtipR, plane.trailSide, simTime, dt);

            // Sky-Writing thick fluffy smoke
            if (skyWriting && SKY.fxSoft) {
                skyWriteTimer += dt;
                if (skyWriteTimer > 0.032) {
                    skyWriteTimer = 0;
                    _wispVel.copy(plane.f).multiplyScalar(-2.0);
                    _wispVel.x += (Math.random() - 0.5) * 0.8;
                    _wispVel.y += (Math.random() - 0.5) * 0.8;
                    _wispVel.z += (Math.random() - 0.5) * 0.8;
                    SKY.fxSoft.emit({
                        pos: plane.tailPos,
                        vel: _wispVel,
                        color: 0xffffff,
                        size: 3.6,
                        endSize: 5.8,
                        life: 24.0,
                        alpha: 0.65,
                        drag: 1.2
                    });
                }
            }

            // Surface Skimming wake over Azura's ocean
            if (azuraPlanet) {
                var dAzura = plane.pos.distanceTo(azuraPlanet.center);
                if (dAzura < azuraPlanet.radius + 16) {
                    wakeTimer += dt;
                    if (wakeTimer > 0.035 && SKY.fxSoft && SKY.fxAdd) {
                        wakeTimer = 0;
                        var upAz = _wakePos.copy(plane.pos).sub(azuraPlanet.center).normalize();
                        _wakePos.copy(azuraPlanet.center).addScaledVector(upAz, azuraPlanet.radius + 0.6);
                        _wakeVel.copy(upAz).multiplyScalar(7 + Math.random() * 4).addScaledVector(plane.f, -plane.speed * 0.2);
                        _wakeVel.addScaledVector(plane.right, (Math.random() - 0.5) * 10);
                        SKY.fxSoft.emit({
                            pos: _wakePos,
                            vel: _wakeVel,
                            color: 0xe6fbff,
                            size: 2.2,
                            endSize: 4.0,
                            life: 1.5,
                            alpha: 0.65,
                            gravity: { center: azuraPlanet.center, strength: 10 }
                        });
                        SKY.fxAdd.emit({
                            pos: _wakePos,
                            vel: _wakeVel,
                            color: 0x72efdd,
                            size: 1.4,
                            endSize: 0.25,
                            life: 1.3,
                            alpha: 0.9,
                            gravity: { center: azuraPlanet.center, strength: 10 }
                        });
                    }
                }
            }

            // Zero-pressure Sky Mail
            if (ui.started() && !isPreSim) {
                world.updateMail(dt, simTime, plane.pos, {
                    onPickup: function (dest) {
                        SKY.audio.chime([587.33, 739.99, 880]);
                        emitBurst(plane.pos, 20, [0xffe680, 0xff8fab, 0xffffff]);
                        var destName = dest.discovered ? dest.name : 'an uncharted world (marked \u2709)';
                        ui.toast('Sky Mail Picked Up!', 'Glide past ' + destName + ' to deliver');
                    },
                    onDeliver: function (dest, count) {
                        SKY.audio.mailFanfare();
                        emitBurst(plane.pos, 32, [0xffe680, 0xff8fab, 0x72efdd, 0xb892ff]);
                        var unlocked = plane.unlockNextPaint();
                        if (unlocked) {
                            ui.toast('Mail Delivered to ' + dest.name + '!', 'Unlocked paint job: ' + unlocked + ' (press C)');
                        } else {
                            ui.toast('Mail Delivered to ' + dest.name + '!', count + ' letters delivered across the skies');
                        }
                    }
                });
            }

            SKY.fxSoft.update(dt);
            SKY.fxAdd.update(dt);

            // Discovery checks
            if (ui.started() || isPreSim) {
                startDiscoverTimer += dt;
                if (!planets[0].discovered && startDiscoverTimer >= 2.0) {
                    planets[0].discovered = true;
                    if (!isPreSim) {
                        ui.toast(planets[0].name, planets[0].desc);
                        SKY.audio.chime([523.25, 659.25, 783.99, 1046.5]);
                    }
                    ui.refreshJournal();
                }

                for (var dIdx = 1; dIdx < planets.length; dIdx++) {
                    var pl = planets[dIdx];
                    if (!pl.discovered && plane.pos.distanceTo(pl.center) < pl.discoveryR) {
                        pl.discovered = true;
                        if (!isPreSim) {
                            ui.toast(pl.name, pl.desc);
                            SKY.audio.chime([523.25, 659.25, 783.99, 1046.5]);
                        }
                        ui.refreshJournal();
                    }
                }

                if (!world.momo.discovered && plane.pos.distanceTo(world.momo.center) < world.momo.discoveryR) {
                    world.momo.discovered = true;
                    if (!isPreSim) {
                        ui.toast(world.momo.name, world.momo.desc);
                        SKY.audio.chime([440, 554.37, 659.25, 880]);
                    }
                    ui.refreshJournal();
                }
            }

            // Star rings check
            for (var rIdx = 0; rIdx < world.rings.length; rIdx++) {
                var rg = world.rings[rIdx];
                if (!rg.passed && plane.pos.distanceTo(rg.center) < 7.5) {
                    rg.passed = true;
                    ringsPassed++;
                    rg.mat.color.setHex(0xcfd8e3);
                    rg.mat.emissive.setHex(0x667788);
                    rg.mat.emissiveIntensity = 0.25;
                    rg.sprite.material.opacity = 0.12;
                    plane.boostTimer = 4.0;
                    mainTrail.forceGold(4.0);
                    if (!isPreSim) {
                        SKY.audio.chime([783.99, 1174.66]);
                        ui.toast('Star Ring!', 'Golden boost (' + ringsPassed + '/' + world.rings.length + ')');
                    }
                    emitBurst(rg.center, 24, [0xffe066, 0xfff5c0]);
                }
            }

            // Cloud wisps + rainbow mist + playful cloud sprites when plane enters a puff
            if (cloudSpriteCooldown > 0) cloudSpriteCooldown -= dt;
            var planeFog = SKY.cloudFogAmount(plane.pos);
            if (planeFog > 0.05) {
                planeCloudWispTimer += dt;
                if (planeCloudWispTimer > 0.055) {
                    planeCloudWispTimer = 0;
                    _wispVel.copy(plane.f).multiplyScalar(-plane.speed * 0.2);
                    _wispVel.x += (Math.random() - 0.5) * 6;
                    _wispVel.y += (Math.random() - 0.5) * 6;
                    _wispVel.z += (Math.random() - 0.5) * 6;
                    SKY.fxSoft.emit({
                        pos: plane.pos,
                        vel: _wispVel,
                        color: 0xffffff,
                        size: 3.5,
                        endSize: 6.5,
                        life: 1.2,
                        alpha: 0.35,
                        drag: 1.0
                    });
                    // Rainbow mist sparkles
                    SKY.fxAdd.emit({
                        pos: plane.pos,
                        vel: _wispVel,
                        color: _rainbowMistCols[Math.floor(Math.random() * _rainbowMistCols.length)],
                        size: 2.0,
                        endSize: 0.3,
                        life: 1.1,
                        alpha: 0.75,
                        drag: 0.8
                    });
                }
                if (!isPreSim && planeFog > 0.2 && cloudSpriteCooldown <= 0) {
                    cloudSpriteCooldown = 5.5;
                    if (SKY.popCloudSprite(plane.pos, plane.u)) {
                        SKY.popCloudSprite(plane.pos, plane.u);
                        SKY.audio.spriteChime();
                    }
                }
            }

            // Camera update
            if (camOrbitMode && plane.closestPlanet) {
                var tgtP = plane.closestPlanet;
                var oR = tgtP.radius * 2.1 + 30;
                camera.position.set(
                    tgtP.center.x + Math.cos(simTime * 0.2) * oR,
                    tgtP.center.y + oR * 0.35,
                    tgtP.center.z + Math.sin(simTime * 0.2) * oR
                );
                camera.up.set(0, 1, 0);
                camera.lookAt(tgtP.center);
            } else {
                var isFast = plane.speed > 65;
                var backDist = isFast ? 21 : 16;
                var targetFov = isFast ? 75 : 65;
                camera.fov = SKY.damp(camera.fov, targetFov, 4, dt);
                camera.updateProjectionMatrix();

                var wOrb = plane.closestWeight || 0;
                camTargetPos.copy(plane.pos)
                    .addScaledVector(plane.f, -backDist)
                    .addScaledVector(plane.u, 5 + 4.5 * wOrb);
                if (isPreSim) {
                    camera.position.copy(camTargetPos);
                    camera.up.copy(plane.u);
                } else {
                    camera.position.lerp(camTargetPos, 1 - Math.exp(-4.5 * dt));
                    camera.up.lerp(plane.u, 1 - Math.exp(-4.5 * dt)).normalize();
                }
                camLookTarget.copy(plane.pos).addScaledVector(plane.f, 11);
                if (plane.closestPlanet && wOrb > 0.001) {
                    camLookTarget.lerp(plane.closestPlanet.center, 0.24 * wOrb);
                }
                camera.lookAt(camLookTarget);
            }

            // Camera cloud fog
            var rawCamFog = SKY.cloudFogAmount(camera.position);
            cloudFogSmoothed = SKY.damp(cloudFogSmoothed, rawCamFog, 8, dt);
            scene.fog.density = cloudFogSmoothed * 0.04;

            if (!isPreSim) {
                SKY.audio.update(
                    dt,
                    plane.speed,
                    cloudFogSmoothed,
                    plane.closestPlanet ? plane.closestPlanet.name : null,
                    plane.closestWeight,
                    plane.getAircraftId()
                );
                ui.update(dt, camera, plane, ringsPassed, cloudFogSmoothed, world.mail);
            }
        }

        // Pre-simulate ?time=S seconds at dt=1/30
        var preTime = parseFloat(params.time);
        if (!isNaN(preTime) && preTime > 0) {
            var steps = Math.min(3000, Math.round(preTime * 30));
            for (var ps = 0; ps < steps; ps++) {
                if (params.roll === '1' && ps === Math.max(0, steps - 14)) {
                    plane.triggerRoll(1);
                }
                stepSimulation(1 / 30, true);
                if (params.warp === 'whale') {
                    var ang = simTime * 0.45;
                    plane.pos.set(
                        world.momo.center.x + Math.cos(ang) * 28,
                        world.momo.center.y + 10,
                        world.momo.center.z + Math.sin(ang) * 28
                    );
                    plane.f.set(
                        world.momo.center.x - plane.pos.x,
                        -3,
                        world.momo.center.z - plane.pos.z
                    ).addScaledVector(new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)), 22).normalize();
                    plane.u.set(0, 1, 0);
                }
            }
        }

        var clock = new THREE.Clock();
        var frameCount = 0;

        function animate() {
            requestAnimationFrame(animate);
            var dt = Math.min(clock.getDelta(), 0.05);
            if (!ui.isPaused()) {
                stepSimulation(dt, false);
            }
            renderer.render(scene, camera);
            frameCount++;
            if (frameCount === 1 || frameCount % 30 === 0) {
                document.body.dataset.frames = String(frameCount);
            }
        }

        animate();
    });
})();
