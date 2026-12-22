// Paths follow the ten CRT bezels in the 1254px artwork. Split paths leave the cables in front.
const screens: [number, number, number, number, string][] = [
  [128, 1047, 176, -.07, 'M38 1117L59 988Q63 960 92 960L228 956L211 1150L64 1141Q35 1139 38 1117Z'],
  [1114, 1046, 184, -.07, 'M1024 950L1176 941Q1203 940 1205 965L1218 1118Q1218 1146 1187 1146L1048 1154Z'],
  [201, 811, 166, -.13, 'M116 768Q120 739 150 737L293 718Q274 784 276 865L235 891L145 902Q117 904 117 881Z'],
  [1048, 831, 132, .1, 'M980 745Q1094 756 1109 778L1120 881Q1121 897 1102 898L994 903Z'],
  [844, 540, 200, .04, 'M727 633L738 471Q740 443 768 445L825 444Q842 511 899 650L870 653L851 624Z M851 445L936 458Q964 463 963 490L961 632Q960 651 930 650Q915 589 851 445Z'],
  [441, 569, 232, -.17, 'M307 680Q315 500 368 490Q452 460 581 449L561 668L536 648L429 665L413 680L378 666L348 663L329 682Z'],
  [764, 313, 164, .13, 'M667 259Q667 232 697 237Q791 244 839 264Q852 270 852 288L859 394L685 381Q673 380 672 358Z'],
  [568, 164, 174, -.37, 'M464 267L475 157Q476 134 497 123L636 62Q664 50 665 81L665 196Q612 220 602 244L512 265Z'],
  [735, 764, 194, -.09, 'M592 710Q592 688 617 685L635 851L607 856Z M641 681L815 663Q843 660 844 685L864 834Q865 852 844 853L667 866Q633 803 641 681Z'],
  [473, 1034, 273, -.06, 'M319 1142L331 948Q334 904 370 903L576 900Q615 900 616 936L620 1136Q620 1164 587 1166L354 1166Q319 1166 319 1142Z'],
];

const cycle = 7.2;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const tau = Math.PI * 2;
type Pen = CanvasRenderingContext2D;

// Spin the cassette about its vertical axis, showing the edge as the label turns away.
function cassette(c: Pen, t: number, phase: number) {
  const speed = clamp((t - .65) / 1.6);
  const angle = phase + t * 3 + speed * speed * 16;
  const face = Math.cos(angle);
  const edge = Math.sin(angle) * 9;
  c.translate(Math.sin(t * 64) * speed * 3, Math.cos(t * 55) * speed * 4);
  c.rotate(-.23 + Math.sin(t * 6 + phase) * .12);
  c.fillStyle = '#7e7088';
  c.fillRect(-36 * Math.abs(face) - Math.abs(edge), -24, 72 * Math.abs(face) + Math.abs(edge), 48);
  c.translate(edge / 2, 0);
  c.scale(face, 1);
  c.fillStyle = '#151320';
  c.strokeStyle = speed > .55 ? '#ffcf50' : '#fff9de';
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(-36, -24, 72, 48, 5);
  c.fill();
  c.stroke();
  c.fillStyle = speed > .55 ? '#ffae16' : '#fa6751';
  c.fillRect(-30, -18, 60, 8);
  c.fillStyle = '#eee9e0';
  c.fillRect(-30, -8, 60, 20);
  c.fillRect(-21, 17, 42, 4);
  for (const x of [-17, 17]) {
    c.fillStyle = '#242034';
    c.beginPath();
    c.arc(x, 2, 8, 0, tau);
    c.fill();
    c.fillStyle = '#fff';
    c.fillRect(x - 3, -1, 6, 6);
  }
}

function drawFrame(c: Pen, t: number, masks: Path2D[]) {
  c.clearRect(0, 0, 1254, 1254);
  const restart = clamp((t - 6.65) / .55);
  screens.forEach(([x, y, size, tilt], i) => {
    const local = t - i * .105;
    const reveal = local - 3.36;
    c.save();
    c.clip(masks[i]);
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(size / 100, size / 100);
    if (reveal < 0 || restart > 0) {
      c.globalAlpha = restart || 1;
      const rank = local > 2.82 ? 'A' : local > 2.34 ? 'B' : '';
      const power = clamp((local - 1.32) * 1.1);
      const glow = c.createRadialGradient(0, 0, 4, 0, 0, 78);
      glow.addColorStop(0, rank === 'A' ? '#eb8fff' : rank ? '#7beaff' : power > .5 ? '#ffc02a' : '#76649e');
      glow.addColorStop(1, rank === 'A' ? '#7221bc' : rank ? '#1647b5' : '#161322');
      c.fillStyle = glow;
      c.fillRect(-130, -130, 260, 260);
      c.fillStyle = '#ffffff1c';
      for (let j = -95; j < 96; j += 5) c.fillRect(-120, j, 240, 1.5);
      c.fillStyle = '#fff5';
      c.fillRect(-110, ((t * 160 + i * 21) % 170) - 85, 220, 3);
      if (rank) {
        c.font = 'italic 1000 90px Arial, sans-serif';
        c.textAlign = 'center';
        c.lineWidth = 8;
        c.strokeStyle = rank === 'A' ? '#471264' : '#122968';
        c.strokeText(rank, -3, 32);
        c.fillStyle = '#fff';
        c.fillText(rank, -3, 32);
      } else if (local > 0 && !restart) {
        cassette(c, local, i * .65);
      }
    } else if (reveal < .35) {
      c.fillStyle = 'rgba(255,246,168,' + .92 * (1 - reveal / .35) + ')';
      c.fillRect(-120, -120, 240, 240);
    } else if (t > 4.85 && t < 6.35) {
      const sweep = (t - 4.85) * 1150 - x - 160;
      c.rotate(.45);
      c.fillStyle = '#ffffec99';
      c.fillRect(sweep * 100 / size, -150, 13, 300);
    }
    c.restore();
  });

  // Gold glints travel out from the tower after the last screen locks.
  for (let i = 0; i < 14; i++) {
    const progress = clamp((t - 4.15 - i * .085) / 1.15);
    if (!progress || progress === 1) continue;
    c.save();
    const side = i % 2 ? 1 : -1;
    const y = 1120 - (i * 317 % 910);
    c.translate(615 + side * (118 + y * .36 + progress * 90), y - progress * 175);
    const scale = Math.sin(progress * Math.PI) * (i % 3 ? 1 : .62);
    c.scale(scale, scale);
    c.fillStyle = '#fff080';
    c.strokeStyle = '#f39200';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(0, -54);
    for (let j = 0; j < 4; j++) {
      c.quadraticCurveTo(4, -4, 54, 0);
      c.rotate(Math.PI / 2);
    }
    c.fill();
    c.stroke();
    c.restore();
  }
}

export function mountSignalSearch(button: HTMLButtonElement) {
  const c = button.querySelector('canvas')!.getContext('2d');
  if (!c) return;
  c.scale(c.canvas.width / 1254, c.canvas.height / 1254);
  const masks = screens.map(screen => new Path2D(screen[4]));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = motion.matches;
  let visible = false;
  let elapsed = 0;
  let last = 0;
  let frame = 0;

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (now - last < 1000 / 30) return;
    if (last) elapsed = (elapsed + (now - last) / 1000) % cycle;
    last = now;
    if (c) drawFrame(c, elapsed, masks);
  }

  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (visible && !paused && !document.hidden) frame = requestAnimationFrame(tick);
    button.title = paused ? '播放调频出金动画' : '暂停调频出金动画';
    button.setAttribute('aria-label', button.title);
  }

  if (!paused) drawFrame(c, 0, masks);
  button.disabled = false;
  button.addEventListener('click', () => {
    paused = !paused;
    sync();
  });
  motion.addEventListener('change', () => {
    paused = motion.matches;
    if (paused) {
      elapsed = 0;
      c.clearRect(0, 0, 1254, 1254);
    }
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(button);
  sync();
}
