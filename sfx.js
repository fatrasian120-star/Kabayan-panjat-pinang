// SFX mengikuti waktu narasi:  node render.js sfx sfx.wav
const path = require('path'), cp = require('child_process');
module.exports = (total, out) => {
  const ev = [], at = (t, name, db, extra = {}) => ev.push({t, name, db, ...extra});
  at(0, 'amb_siang', -19, {dur: total, loop: true}); at(0, 'amb_malam', -27, {dur: total, loop: true});
  for (let t = .4; t < 8; t += 1.25) at(t, 'wood', -23);          // kendang
  at(0.1, 'shimmer', -19); at(2.95, 'pop', -16); for (let t = 6.3; t < 8.3; t += .3) at(t, 'clap', -26, {dur: .25});
  at(8.5, 'woodslide', -15); at(10.3, 'shimmer', -10); at(10.35, 'ding', -12);
  at(11.96, 'cloth', -16); at(12.35, 'pop', -13); at(14.85, 'cloth', -17); at(15.6, 'woodslide', -20);
  at(17.6, 'shimmer', -15); at(18.0, 'pop', -16); at(21.0, 'wood', -20); at(22.0, 'hit', -18); at(22.05, 'pop', -14);
  for (const t of [23.0, 23.3, 23.6, 24.85, 25.2, 25.55]) at(t, 'wood', -16);
  for (const [a, b] of [[23.95, 24.4], [26.08, 26.58]]) { at(a, 'woodslide', -7); at(b, 'thud', -8); at(b + .1, 'dirt', -12); at(b + .15, 'clap', -20, {dur: .7}); }
  for (let t = 27.3; t < 31.4; t += .5) at(t, 'wood', -18);
  at(28.0, 'clap', -22, {dur: 3.0}); at(31.5, 'clapbig', -12, {dur: 2.2}); at(31.55, 'popper', -14); at(31.6, 'ding', -12);
  at(33.75, 'hit', -12); at(34.2, 'pop', -13); at(35.25, 'woodslide', -16); at(35.3, 'boom', -20);
  for (const t of [37.4, 38.6, 40.0]) at(t, 'wood', -23);
  at(40.6, 'shimmer', -20); at(41.8, 'pop', -16);
  at(44.3, 'woodslide', -5); at(44.93, 'thud', -6); at(44.95, 'dirt', -9); at(45.2, 'pop', -14);
  for (let t = 45.6; t < 48.0; t += .42) at(t, 'pop', -23);
  at(48.35, 'hit', -14); at(49.45, 'pop', -13); at(50.95, 'cloth', -13); at(51.45, 'pop', -16);
  for (let t = 51.6; t < 57.4; t += .84) at(t, 'cloth', -20);       // kipasan daun
  at(57.65, 'clapbig', -11, {dur: 1.55}); at(57.7, 'popper', -13); at(57.75, 'shimmer', -12);
  const args = ['-v', 'error', '-y', '-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=r=48000:cl=stereo'], chains = [], labels = ['[0:a]'];
  ev.forEach((e, i) => {
    if (e.loop) args.push('-stream_loop', '-1');
    args.push('-i', path.join(__dirname, 'sfx', e.name + '.ogg'));
    const f = ['aformat=sample_rates=48000:channel_layouts=stereo'];
    if (e.dur) f.push(`atrim=0:${e.dur}`, 'afade=t=in:d=0.12', `afade=t=out:st=${Math.max(0, e.dur - .35).toFixed(2)}:d=0.35`);
    f.push(`volume=${e.db}dB`, `adelay=${Math.round(e.t * 1000)}:all=1`);
    chains.push(`[${i + 1}:a]${f.join(',')}[s${i}]`); labels.push(`[s${i}]`);
  });
  chains.push(`${labels.join('')}amix=inputs=${labels.length}:duration=first:normalize=0,alimiter=limit=0.89:level=false[o]`);
  cp.execFileSync('ffmpeg', [...args, '-filter_complex', chains.join(';'), '-map', '[o]', '-c:a', 'pcm_s16le', out], {stdio: 'inherit'});
  console.log('sfx:', ev.length, 'suara');
};
