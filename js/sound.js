// 音。音声ファイルは使わず、その場で合成する（Web Audio）。
// 水の音（直射は高く鋭い、拡散は低く広い）、合図の笛、了解の合図、間違いの音、エンジン音、結果の音。
// 土の音：スコップを入れる「ざくっ」（play('dig')）、どべらでそぐ「ざり、ざり」（spray(on, 5)）。

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ガンの段階（1＝直射 … 5＝拡散）ごとの、水の音の作り
export function sprayTone(level) {
  const t = (clamp(level, 1, 5) - 1) / 4;
  return { frequency: 3200 - 1900 * t, q: 1.6 - 1.1 * t, gain: 0.3 - 0.1 * t };
}

// 結果の音。良いランクは上がる旋律、悪いランクは下がる旋律
export function jingle(rank) {
  const up = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  const tunes = {
    S: up, A: up.slice(0, 4), B: up.slice(0, 3),
    C: [440, 493.88, 523.25], D: [392, 349.23], E: [329.63, 261.63, 196],
  };
  const notes = tunes[rank] || tunes.C;
  return notes.map((frequency, i) => ({ frequency, seconds: i === notes.length - 1 ? 0.45 : 0.13 }));
}

// AudioCtor：window.AudioContext（無い環境では null を渡す。そのときは何もしない）
export function createSound(AudioCtor) {
  let ctx = null;
  let master = null;
  let sprayFilter = null; let sprayGain = null;
  let scrapeGain = null;          // どべらで土をそぐ音
  let noiseBuffer = null;
  let engineOsc = null; let engineGain = null;
  let muted = false;
  let spraying = false;
  let rainGain = null; let waterGain = null; let raining = false;     // 雨の音、ホースの先から水が出る音

  function unlock() {
    if (!AudioCtor) return;
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);

    // 水：白い雑音を、帯域を絞って鳴らす
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    sprayFilter = ctx.createBiquadFilter();
    sprayFilter.type = 'bandpass';
    sprayGain = ctx.createGain();
    sprayGain.gain.value = 0;
    noise.connect(sprayFilter); sprayFilter.connect(sprayGain); sprayGain.connect(master);
    noise.start();
    noiseBuffer = buffer;

    // どべらでそぐ音：ざらついた雑音（高めの「ざり」と、低めの「ごり」）を、押すたびに強く・戻すときに弱く鳴らす
    const grit = ctx.createBiquadFilter(); grit.type = 'bandpass'; grit.frequency.value = 2100; grit.Q.value = 0.8;
    const grind = ctx.createBiquadFilter(); grind.type = 'bandpass'; grind.frequency.value = 480; grind.Q.value = 1.1;
    const grindGain = ctx.createGain(); grindGain.gain.value = 0.9;
    const stroke = ctx.createGain(); stroke.gain.value = 0.42;
    scrapeGain = ctx.createGain(); scrapeGain.gain.value = 0;
    noise.connect(grit); grit.connect(stroke);
    noise.connect(grind); grind.connect(grindGain); grindGain.connect(stroke);
    stroke.connect(scrapeGain); scrapeGain.connect(master);
    const push = ctx.createOscillator(); push.type = 'sawtooth'; push.frequency.value = 2;      // 1秒に2回、押してそぐ
    const pushDepth = ctx.createGain(); pushDepth.gain.value = 0.34;
    push.connect(pushDepth); pushDepth.connect(stroke.gain); push.start();
    const rough = ctx.createOscillator(); rough.type = 'square'; rough.frequency.value = 29;    // 刃が土にひっかかる、細かいむら
    const roughDepth = ctx.createGain(); roughDepth.gain.value = 0.07;
    rough.connect(roughDepth); roughDepth.connect(stroke.gain); rough.start();

    // 雨：高めの雑音を、弱くずっと鳴らす。ホースの水：低めの雑音
    const rainHigh = ctx.createBiquadFilter(); rainHigh.type = 'highpass'; rainHigh.frequency.value = 2400;
    rainGain = ctx.createGain(); rainGain.gain.value = raining ? 0.05 : 0;
    noise.connect(rainHigh); rainHigh.connect(rainGain); rainGain.connect(master);
    const gush = ctx.createBiquadFilter(); gush.type = 'bandpass'; gush.frequency.value = 850; gush.Q.value = 0.5;
    waterGain = ctx.createGain(); waterGain.gain.value = 0;
    noise.connect(gush); gush.connect(waterGain); waterGain.connect(master);

    // エンジン：低いのこぎり波を、こもらせて鳴らす
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 46;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass'; low.frequency.value = 210;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(low); low.connect(engineGain); engineGain.connect(master);
    engineOsc.start();
  }

  // 短い音を1つ鳴らす
  function tone({ frequency, seconds, type = 'sine', gain = 0.2, at = 0, slideTo = null }) {
    const t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t0);
    if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, t0 + seconds);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + seconds + 0.03);
  }

  // 短い雑音を1つ鳴らす（土・砂利の音）。from → to：通す高さ（Hz）を動かす
  function crunch({ seconds, from, to, q = 0.9, gain = 0.2, at = 0 }) {
    const t0 = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(from, t0);
    f.frequency.exponentialRampToValueAtTime(to, t0 + seconds);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.006);
    g.gain.linearRampToValueAtTime(gain * 0.4, t0 + seconds * 0.55);      // すぐには消えず、ざらっと尾を引く
    g.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0, Math.random() * 1.6); src.stop(t0 + seconds + 0.03);
  }

  function play(name, arg) {
    if (!ctx || muted) return;
    if (name === 'click') tone({ frequency: 880, seconds: 0.05, type: 'square', gain: 0.07 });
    else if (name === 'beep') tone({ frequency: 2700, seconds: 0.06, type: 'square', gain: 0.05 });      // 受光器の音
    else if (name === 'whistle') {            // 合図の笛：ピッ、ピー
      tone({ frequency: 2350, seconds: 0.09, gain: 0.16 });
      tone({ frequency: 2350, seconds: 0.26, gain: 0.16, at: 0.13, slideTo: 2450 });
    } else if (name === 'horn') {             // ダンプのクラクション
      tone({ frequency: 330, seconds: 0.75, type: 'sawtooth', gain: 0.2 });
      tone({ frequency: 415, seconds: 0.75, type: 'sawtooth', gain: 0.16 });
    } else if (name === 'ack') {              // 了解：短いホーン
      tone({ frequency: 392, seconds: 0.2, type: 'square', gain: 0.08 });
      tone({ frequency: 494, seconds: 0.2, type: 'square', gain: 0.06 });
    } else if (name === 'dig') {              // スコップを入れる：ざくっ
      crunch({ seconds: 0.13, from: 2600, to: 650, q: 0.8, gain: 0.5 });                    // 刃が砂れきに入る
      tone({ frequency: 125, seconds: 0.1, type: 'sine', gain: 0.2, slideTo: 58 });         // 土の重み
      crunch({ seconds: 0.09, from: 900, to: 380, q: 1.1, gain: 0.22, at: 0.11 });          // こじって、土が起きる
      for (let i = 0; i < 4; i++) crunch({ seconds: 0.03, from: 2400 + Math.random() * 1500, to: 1500, q: 1.6, gain: 0.05 + Math.random() * 0.05, at: 0.33 + i * 0.045 + Math.random() * 0.03 });   // 落ちた土が底に当たる
    } else if (name === 'step') {             // 足音：ごく短い低い音
      tone({ frequency: 95, seconds: 0.06, type: 'triangle', gain: 0.07, slideTo: 60 });
    } else if (name === 'thud') {             // 掛矢で叩く・物を置く：低く短い音
      tone({ frequency: 130, seconds: 0.16, type: 'sine', gain: 0.32, slideTo: 62 });
      tone({ frequency: 310, seconds: 0.05, type: 'triangle', gain: 0.12 });
    } else if (name === 'hollow') {           // 裏に空洞があるときの、軽い音
      tone({ frequency: 420, seconds: 0.22, type: 'sine', gain: 0.22, slideTo: 300 });
    } else if (name === 'plus') {             // 安全スコアが増えた：明るい2音
      tone({ frequency: 988, seconds: 0.11, type: 'triangle', gain: 0.16 });
      tone({ frequency: 1319, seconds: 0.24, type: 'triangle', gain: 0.16, at: 0.1 });
    } else if (name === 'mistake') {
      tone({ frequency: 170, seconds: 0.38, type: 'sawtooth', gain: 0.16, slideTo: 120 });
    } else if (name === 'result') {
      let at = 0;
      for (const n of jingle(arg)) { tone({ frequency: n.frequency, seconds: n.seconds + 0.12, type: 'triangle', gain: 0.2, at }); at += n.seconds; }
    }
  }

  return {
    unlock,
    play,
    get muted() { return muted; },
    setMuted(on) {
      muted = on;
      if (master) master.gain.setTargetAtTime(on ? 0 : 0.9, ctx.currentTime, 0.02);
    },
    // 水の音。on：水を出しているか、level：ガンの段階
    spray(on, level) {
      spraying = !!(on && ctx);
      if (!ctx) return;
      const t = sprayTone(level);
      const scrape = level >= 5;            // 5＝どべらで土をそぐ（それより下は、丸のこ）
      sprayFilter.frequency.setTargetAtTime(t.frequency, ctx.currentTime, 0.05);
      sprayFilter.Q.setTargetAtTime(t.q, ctx.currentTime, 0.05);
      sprayGain.gain.setTargetAtTime(on && !scrape ? t.gain : 0, ctx.currentTime, on ? 0.03 : 0.08);
      scrapeGain.gain.setTargetAtTime(on && scrape ? 0.5 : 0, ctx.currentTime, on ? 0.03 : 0.06);
    },
    beep: true,
    // 雨の音（雨の日の作業の間、ずっと）
    rain(on) { raining = !!on; if (ctx) rainGain.gain.setTargetAtTime(on ? 0.05 : 0, ctx.currentTime, 0.3); },
    // ホースの先から、タンクへ水が出る音
    water(on) { if (ctx) waterGain.gain.setTargetAtTime(on ? 0.14 : 0, ctx.currentTime, 0.1); },
    // エンジン音。speed：ダンプの速さ、present：ダンプが場内にいるか
    engine(speed, present) {
      if (!ctx) return;
      engineOsc.frequency.setTargetAtTime(46 + clamp(speed, 0, 4) * 14, ctx.currentTime, 0.15);
      engineGain.gain.setTargetAtTime(present ? 0.05 + clamp(speed, 0, 4) * 0.02 : 0, ctx.currentTime, 0.2);
    },
    state: () => ({ unlocked: !!ctx, muted, spraying }),
  };
}
