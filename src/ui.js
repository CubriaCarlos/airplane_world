(function () {
    'use strict';
    var SKY = window.SKY = window.SKY || {};

    SKY.initUI = function (entries, totalRings, callbacks) {
        var titleEl = document.getElementById('title');
        var hudStatsEl = document.getElementById('hud-stats');
        var hudApEl = document.getElementById('hud-ap');
        var hudMailEl = document.getElementById('hud-mail');
        var toastEl = document.getElementById('toast');
        var toastTitleEl = document.getElementById('toast-title');
        var toastDescEl = document.getElementById('toast-desc');
        var helpEl = document.getElementById('help');
        var journalEl = document.getElementById('journal');
        var journalListEl = document.getElementById('journal-list');
        var postcardListEl = document.getElementById('postcard-list');
        var labelsEl = document.getElementById('labels');
        var cloudFogEl = document.getElementById('cloudfog');
        var shutterEl = document.getElementById('shutter');
        var pauseEl = document.getElementById('pause');
        var errEl = document.getElementById('errors');

        // Error reporting
        function logError(msg) {
            if (!errEl) return;
            errEl.style.display = 'block';
            errEl.textContent += msg + '\n';
        }
        window.onerror = function (msg, src, line, col) {
            logError('Error: ' + msg + ' (' + src + ':' + line + ':' + col + ')');
        };
        window.addEventListener('unhandledrejection', function (e) {
            logError('Rejection: ' + (e.reason && e.reason.message ? e.reason.message : e.reason));
        });

        var labelEls = [];
        for (var i = 0; i < entries.length; i++) {
            var div = document.createElement('div');
            div.className = 'planet-label';
            labelsEl.appendChild(div);
            labelEls.push(div);
        }

        var toastTimer = 0;
        var helpTimer = 18;
        var helpForced = null;
        var photoMode = false;
        var journalOpen = false;
        var paused = false;
        var started = false;
        var postcards = [];

        function startApp() {
            if (started) return;
            started = true;
            if (titleEl) titleEl.classList.add('hidden');
            if (SKY.audio) SKY.audio.start();
            if (callbacks && callbacks.onStart) callbacks.onStart();
        }

        if (titleEl) {
            titleEl.addEventListener('pointerdown', startApp);
        }

        function renderJournal() {
            if (!journalListEl) return;
            var html = '';
            for (var i = 0; i < entries.length; i++) {
                var e = entries[i];
                if (e.discovered) {
                    html += '<div class="j-item discovered"><div class="j-name">' + e.name + '</div><div class="j-desc">' + e.desc + '</div></div>';
                } else {
                    html += '<div class="j-item"><div class="j-name">???</div><div class="j-desc">uncharted</div></div>';
                }
            }
            journalListEl.innerHTML = html;

            if (postcardListEl) {
                if (postcards.length === 0) {
                    postcardListEl.innerHTML = '<div class="j-empty">No postcards yet — press <b>K</b> anytime (or <b>Enter</b> in Photo Mode) to snap one!</div>';
                } else {
                    var pHtml = '';
                    for (var p = postcards.length - 1; p >= 0; p--) {
                        var pc = postcards[p];
                        pHtml += '<a class="pc-card" href="' + pc.url + '" download="' + pc.file + '" title="Click to save again">' +
                            '<img src="' + pc.url + '" alt="' + pc.place + '">' +
                            '<div class="pc-cap">' + pc.place + '</div></a>';
                    }
                    postcardListEl.innerHTML = pHtml;
                }
            }
        }
        renderJournal();

        function snapPostcard(glCanvas, placeName) {
            if (!glCanvas) return;
            var w = glCanvas.width;
            var h = glCanvas.height;
            var pad = Math.round(Math.min(w, h) * 0.045);
            var footer = Math.round(Math.min(w, h) * 0.13);

            var out = document.createElement('canvas');
            out.width = w + pad * 2;
            out.height = h + pad + footer;
            var ctx = out.getContext('2d');

            // Cream vintage postcard paper
            ctx.fillStyle = '#fbf6ea';
            ctx.fillRect(0, 0, out.width, out.height);

            // Slight inner shadow frame
            ctx.fillStyle = '#e7dcc8';
            ctx.fillRect(pad - 2, pad - 2, w + 4, h + 4);
            ctx.drawImage(glCanvas, pad, pad, w, h);

            // Caption left
            var titleSize = Math.max(18, Math.round(footer * 0.36));
            ctx.fillStyle = '#38344a';
            ctx.font = '700 ' + titleSize + 'px system-ui, -apple-system, sans-serif';
            ctx.textBaseline = 'middle';
            ctx.fillText('Greetings from ' + placeName, pad + 6, pad + h + footer * 0.42);

            ctx.fillStyle = '#7e768f';
            ctx.font = '500 ' + Math.round(titleSize * 0.56) + 'px system-ui, -apple-system, sans-serif';
            ctx.fillText('TINY SKIES  \u00b7  AIRMAIL POSTCARD', pad + 6, pad + h + footer * 0.74);

            // Postmark stamp right
            var sx = out.width - pad - footer * 0.48;
            var sy = pad + h + footer * 0.5;
            var sr = footer * 0.32;
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(-0.14);
            ctx.strokeStyle = '#d96b78';
            ctx.lineWidth = Math.max(2, sr * 0.09);
            ctx.beginPath();
            ctx.arc(0, 0, sr, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#d96b78';
            ctx.font = '700 ' + Math.round(sr * 0.75) + 'px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('\u2708', 0, 1);
            ctx.restore();

            var dataUrl = out.toDataURL('image/png');
            var safeName = placeName.replace(/[^a-z0-9]+/gi, '_');
            var fileName = 'TinySkies_' + safeName + '.png';

            postcards.push({ url: dataUrl, place: placeName, file: fileName });
            if (postcards.length > 12) postcards.shift();
            renderJournal();

            // Shutter flash & audio
            if (SKY.audio) SKY.audio.shutter();
            if (shutterEl) {
                shutterEl.classList.add('flash');
                setTimeout(function () { shutterEl.classList.remove('flash'); }, 180);
            }

            // Trigger download
            try {
                var a = document.createElement('a');
                a.href = dataUrl;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            } catch (e) {}
        }

        var _proj = new THREE.Vector3();

        var ui = {
            started: function () { return started; },
            start: startApp,
            isPaused: function () { return paused; },
            isPhotoMode: function () { return photoMode; },
            snapPostcard: snapPostcard,
            toast: function (title, desc) {
                if (!toastEl) return;
                toastTitleEl.textContent = title;
                toastDescEl.textContent = desc || '';
                toastEl.classList.add('visible');
                toastTimer = 4.0;
            },
            toggleHelp: function () {
                helpForced = !(helpForced !== null ? helpForced : helpEl.classList.contains('visible'));
                helpEl.classList.toggle('visible', helpForced);
            },
            toggleJournal: function () {
                journalOpen = !journalOpen;
                if (journalOpen) renderJournal();
                journalEl.classList.toggle('visible', journalOpen);
            },
            togglePhoto: function () {
                photoMode = !photoMode;
                document.body.classList.toggle('photo-mode', photoMode);
            },
            togglePause: function () {
                paused = !paused;
                pauseEl.classList.toggle('visible', paused);
            },
            refreshJournal: renderJournal,
            update: function (dt, camera, plane, ringsPassed, cloudFog, mail) {
                if (toastTimer > 0) {
                    toastTimer -= dt;
                    if (toastTimer <= 0) {
                        toastEl.classList.remove('visible');
                    }
                }
                if (started && helpForced === null && helpTimer > 0) {
                    helpTimer -= dt;
                    if (helpTimer <= 0) {
                        helpEl.classList.remove('visible');
                    }
                }

                var discCount = 0;
                for (var i = 0; i < entries.length; i++) {
                    if (entries[i].discovered) discCount++;
                }
                var mailCount = mail ? mail.deliveredCount : 0;
                hudStatsEl.textContent = 'Worlds ' + discCount + '/' + entries.length +
                    ' \u00b7 Rings ' + ringsPassed + '/' + totalRings +
                    ' \u00b7 Mail ' + mailCount;

                if (plane.autopilot && plane.apTarget) {
                    var tgtName = plane.apTarget.discovered ? plane.apTarget.name : '???';
                    hudApEl.textContent = '\u2708 Cruising to ' + tgtName;
                    hudApEl.style.display = 'block';
                } else {
                    hudApEl.style.display = 'none';
                }

                if (hudMailEl && mail) {
                    if (mail.carrying && mail.toPlanet) {
                        var destN = mail.toPlanet.discovered ? mail.toPlanet.name : 'uncharted world';
                        hudMailEl.textContent = '\u2709 Deliver letter to ' + destN;
                        hudMailEl.style.display = 'block';
                    } else if (mail.respawnTimer <= 0 && mail.fromPlanet) {
                        var fromN = mail.fromPlanet.discovered ? mail.fromPlanet.name : '???';
                        hudMailEl.textContent = '\u2709 Letter drifting near ' + fromN;
                        hudMailEl.style.display = 'block';
                    } else {
                        hudMailEl.style.display = 'none';
                    }
                }

                if (cloudFogEl) {
                    cloudFogEl.style.opacity = SKY.clamp(cloudFog, 0, 0.85).toFixed(3);
                }

                var w = window.innerWidth;
                var h = window.innerHeight;
                var padX = 76;
                var padY = 34;

                for (var k = 0; k < entries.length; k++) {
                    var ent = entries[k];
                    var el = labelEls[k];
                    if (ent.isWhale && !ent.discovered) {
                        el.style.display = 'none';
                        continue;
                    }
                    var dist = plane.pos.distanceTo(ent.center);
                    var isMailDest = mail && mail.carrying && mail.toPlanet === ent;
                    var isMailOrigin = mail && !mail.carrying && mail.respawnTimer <= 0 && mail.fromPlanet === ent;
                    if (ent.zoneR && dist < ent.zoneR * 0.9 && !isMailDest) {
                        el.style.display = 'none';
                        continue;
                    }
                    el.style.display = 'block';

                    _proj.copy(ent.center).project(camera);
                    var behind = _proj.z > 1;
                    var sx = (_proj.x * 0.5 + 0.5) * w;
                    var sy = (-_proj.y * 0.5 + 0.5) * h;

                    if (behind) {
                        sx = w - sx;
                        sy = h - sy;
                        var dx = sx - w * 0.5;
                        var dy = sy - h * 0.5;
                        var len = Math.sqrt(dx * dx + dy * dy) || 1;
                        sx = w * 0.5 + (dx / len) * Math.max(w, h);
                        sy = h * 0.5 + (dy / len) * Math.max(w, h);
                    }

                    var offscreen = behind || sx < padX || sx > w - padX || sy < padY || sy > h - padY;
                    var mailTag = isMailDest ? '\u2709 ' : (isMailOrigin ? '\u2709 ' : '');
                    var labelText = mailTag + (ent.discovered ? ent.name : '???') + ' \u00b7 ' + Math.round(dist) + 'm';
                    el.classList.toggle('mail-target', !!(isMailDest || isMailOrigin));

                    if (offscreen) {
                        var vx = sx - w * 0.5;
                        var vy = sy - h * 0.5;
                        var scaleX = (w * 0.5 - padX) / Math.max(1, Math.abs(vx));
                        var scaleY = (h * 0.5 - padY) / Math.max(1, Math.abs(vy));
                        var sc = Math.min(scaleX, scaleY);
                        sx = w * 0.5 + vx * sc;
                        sy = h * 0.5 + vy * sc;
                        var arrow = '\u25c6 ';
                        if (Math.abs(vx) > Math.abs(vy)) arrow = vx > 0 ? '\u25b6 ' : '\u25c0 ';
                        else arrow = vy > 0 ? '\u25bc ' : '\u25b2 ';
                        el.textContent = arrow + labelText;
                        el.classList.add('edge');
                    } else {
                        el.textContent = labelText;
                        el.classList.remove('edge');
                    }

                    el.style.transform = 'translate(' + Math.round(sx) + 'px,' + Math.round(sy) + 'px) translate(-50%,-50%)';
                }
            }
        };

        SKY.ui = ui;
        return ui;
    };
})();
