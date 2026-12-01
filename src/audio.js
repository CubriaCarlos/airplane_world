(function () {
    'use strict';
    var SKY = window.SKY = window.SKY || {};

    var CHORDS = [
        [110.0, 164.81, 220.0, 277.18],   // A maj9ish warm
        [130.81, 196.0, 246.94, 329.63],  // C maj7
        [146.83, 220.0, 261.63, 349.23]   // D m7
    ];

    var PLANET_THEMES = {
        'Verdant Hollow':    { notes: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25], type: 'triangle', dur: 1.4, interval: 1.7, gain: 0.048 },
        'Azura':             { notes: [293.66, 329.63, 392.0, 493.88, 587.33, 659.25], type: 'sine',     dur: 2.2, interval: 1.5, gain: 0.042 },
        'Dunehold':          { notes: [220.0, 233.08, 293.66, 329.63, 349.23, 440.0],  type: 'triangle', dur: 1.8, interval: 1.9, gain: 0.045 },
        'Glacia':            { notes: [659.25, 783.99, 987.77, 1046.5, 1318.5],        type: 'sine',     dur: 2.5, interval: 1.8, gain: 0.036 },
        'Ember':             { notes: [110.0, 130.81, 146.83, 164.81, 196.0],          type: 'triangle', dur: 1.6, interval: 2.1, gain: 0.055 },
        'Sporeling':         { notes: [349.23, 392.0, 440.0, 523.25, 587.33, 698.46],  type: 'sine',     dur: 0.65, interval: 0.95, gain: 0.048, pitchBounce: true },
        'Halo':              { notes: [130.81, 196.0, 261.63, 392.0],                  type: 'sine',     dur: 3.4, interval: 2.6, gain: 0.045 },
        'Little Rose':       { notes: [523.25, 587.33, 659.25, 783.99, 1046.5],        type: 'sine',     dur: 1.9, interval: 1.4, gain: 0.040 },
        'Sakura':            { notes: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33], type: 'triangle', dur: 1.5, interval: 1.45, gain: 0.046 },
        'Clockwork':         { notes: [392.0, 440.0, 523.25, 587.33, 659.25],          type: 'triangle', dur: 0.45, interval: 0.8, gain: 0.036 },
        'Cloud Archipelago': { notes: [440.0, 523.25, 587.33, 659.25, 783.99, 880.0],  type: 'sine',     dur: 2.1, interval: 1.5, gain: 0.042 }
    };

    var audio = {
        ctx: null,
        master: null,
        padOscs: [],
        padGain: null,
        padFilter: null,
        windGain: null,
        windFilter: null,
        started: false,
        muted: false,
        chordIdx: 0,
        chordTimer: 0,
        melodyTimer: 1.0
    };

    audio.start = function () {
        if (audio.started) {
            if (audio.ctx && audio.ctx.state === 'suspended') {
                audio.ctx.resume();
            }
            return;
        }
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
            var ctx = new AC();
            audio.ctx = ctx;
            audio.started = true;

            var master = ctx.createGain();
            master.gain.value = audio.muted ? 0 : 0.6;
            master.connect(ctx.destination);
            audio.master = master;

            // Ambient pad
            var padFilter = ctx.createBiquadFilter();
            padFilter.type = 'lowpass';
            padFilter.frequency.value = 800;
            var padGain = ctx.createGain();
            padGain.gain.value = 0.04;
            padFilter.connect(padGain);
            padGain.connect(master);
            audio.padFilter = padFilter;
            audio.padGain = padGain;

            var chord = CHORDS[0];
            for (var i = 0; i < chord.length; i++) {
                var osc = ctx.createOscillator();
                osc.type = (i % 2 === 0) ? 'triangle' : 'sine';
                osc.frequency.value = chord[i];
                osc.detune.value = (i - 1.5) * 6;
                osc.connect(padFilter);
                osc.start();
                audio.padOscs.push(osc);
            }

            // Slow LFO on pad filter
            var lfo = ctx.createOscillator();
            lfo.type = 'sine';
            lfo.frequency.value = 0.08;
            var lfoGain = ctx.createGain();
            lfoGain.gain.value = 250;
            lfo.connect(lfoGain);
            lfoGain.connect(padFilter.frequency);
            lfo.start();

            // Wind loop
            var bufLen = ctx.sampleRate * 2;
            var noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
            var data = noiseBuf.getChannelData(0);
            for (var j = 0; j < bufLen; j++) {
                data[j] = Math.random() * 2 - 1;
            }
            var windSrc = ctx.createBufferSource();
            windSrc.buffer = noiseBuf;
            windSrc.loop = true;

            var windFilter = ctx.createBiquadFilter();
            windFilter.type = 'bandpass';
            windFilter.frequency.value = 500;
            windFilter.Q.value = 1.2;

            var windGain = ctx.createGain();
            windGain.gain.value = 0.015;

            windSrc.connect(windFilter);
            windFilter.connect(windGain);
            windGain.connect(master);
            windSrc.start();

            audio.windFilter = windFilter;
            audio.windGain = windGain;
        } catch (e) {
            // Audio optional
        }
    };

    audio.toggleMute = function () {
        audio.muted = !audio.muted;
        if (audio.master && audio.ctx) {
            audio.master.gain.setTargetAtTime(audio.muted ? 0 : 0.6, audio.ctx.currentTime, 0.05);
        }
        return audio.muted;
    };

    audio.update = function (dt, speed, cloudAmount, planetName, planetWeight, aircraftId) {
        if (!audio.started || !audio.ctx) return;
        var now = audio.ctx.currentTime;

        audio.chordTimer += dt;
        if (audio.chordTimer > 20) {
            audio.chordTimer = 0;
            audio.chordIdx = (audio.chordIdx + 1) % CHORDS.length;
            var next = CHORDS[audio.chordIdx];
            for (var i = 0; i < audio.padOscs.length; i++) {
                audio.padOscs[i].frequency.setTargetAtTime(next[i], now, 2.0);
            }
        }

        if (audio.windFilter && audio.windGain) {
            var windMult = aircraftId === 'paper' ? 0.65 : (aircraftId === 'biplane' ? 1.15 : 1.0);
            var targetFreq = (aircraftId === 'paper' ? 620 : 400) + speed * 6 + cloudAmount * 220;
            var targetGain = SKY.clamp((0.01 + speed * 0.0005 + cloudAmount * 0.035) * windMult, 0.008, 0.09);
            audio.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.1);
            audio.windGain.gain.setTargetAtTime(targetGain, now, 0.1);
        }

        // Per-planet procedural musical layer
        if (!audio.muted && planetName && planetWeight > 0.25) {
            var theme = PLANET_THEMES[planetName];
            if (theme) {
                audio.melodyTimer -= dt;
                if (audio.melodyTimer <= 0) {
                    audio.melodyTimer = theme.interval * (0.75 + Math.random() * 0.6);
                    var freq = theme.notes[Math.floor(Math.random() * theme.notes.length)];
                    var osc = audio.ctx.createOscillator();
                    var g = audio.ctx.createGain();
                    osc.type = theme.type;
                    osc.frequency.setValueAtTime(freq, now);
                    if (theme.pitchBounce) {
                        osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.08);
                        osc.frequency.exponentialRampToValueAtTime(freq, now + 0.2);
                    }
                    var peak = theme.gain * SKY.clamp((planetWeight - 0.2) / 0.8, 0.1, 1.0);
                    g.gain.setValueAtTime(0.0001, now);
                    g.gain.exponentialRampToValueAtTime(peak, now + 0.035);
                    g.gain.exponentialRampToValueAtTime(0.0001, now + theme.dur);
                    osc.connect(g);
                    g.connect(audio.master);
                    osc.start(now);
                    osc.stop(now + theme.dur + 0.08);
                }
            }
        }
    };

    audio.chime = function (notes) {
        if (!audio.started || !audio.ctx || audio.muted) return;
        var ctx = audio.ctx;
        var t0 = ctx.currentTime;
        for (var i = 0; i < notes.length; i++) {
            var osc = ctx.createOscillator();
            var g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = notes[i];
            var start = t0 + i * 0.09;
            g.gain.setValueAtTime(0.0001, start);
            g.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
            osc.connect(g);
            g.connect(audio.master);
            osc.start(start);
            osc.stop(start + 1.2);
        }
    };

    audio.whaleSong = function () {
        if (!audio.started || !audio.ctx || audio.muted) return;
        var ctx = audio.ctx;
        var t0 = ctx.currentTime;
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, t0);
        osc.frequency.exponentialRampToValueAtTime(240, t0 + 0.8);
        osc.frequency.exponentialRampToValueAtTime(135, t0 + 2.2);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.4);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);
        osc.connect(g);
        g.connect(audio.master);
        osc.start(t0);
        osc.stop(t0 + 2.5);
    };

    audio.boom = function () {
        if (!audio.started || !audio.ctx || audio.muted) return;
        var ctx = audio.ctx;
        var t0 = ctx.currentTime;
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(95, t0);
        osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.5);
        g.gain.setValueAtTime(0.08, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
        osc.connect(g);
        g.connect(audio.master);
        osc.start(t0);
        osc.stop(t0 + 0.65);
    };

    audio.whoosh = function () {
        if (!audio.started || !audio.ctx || audio.muted) return;
        var ctx = audio.ctx;
        var t0 = ctx.currentTime;
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, t0);
        osc.frequency.exponentialRampToValueAtTime(520, t0 + 0.25);
        osc.frequency.exponentialRampToValueAtTime(280, t0 + 0.55);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.58);
        osc.connect(g);
        g.connect(audio.master);
        osc.start(t0);
        osc.stop(t0 + 0.62);
    };

    audio.shutter = function () {
        if (!audio.started || !audio.ctx || audio.muted) return;
        var ctx = audio.ctx;
        var t0 = ctx.currentTime;
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(900, t0);
        osc.frequency.exponentialRampToValueAtTime(260, t0 + 0.06);
        g.gain.setValueAtTime(0.11, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
        osc.connect(g);
        g.connect(audio.master);
        osc.start(t0);
        osc.stop(t0 + 0.1);
    };

    audio.spriteChime = function () {
        audio.chime([880, 1174.66, 1567.98]);
    };

    audio.mailFanfare = function () {
        audio.chime([523.25, 659.25, 783.99, 987.77, 1318.51]);
    };

    SKY.audio = audio;
})();
