const element = document.querySelector('.header');

// Parts that change while the page is scrolled.
// Each step is [how many screens the page was scrolled, then the numbers for the # marks].
const pageParts = [
  { element: document.querySelector('.image'), property: 'opacity', value: "#", steps: [[0, 1], [0.4, 0.997], [1.167, 0.234], [1.2, 0.207], [1.6, 0.05], [5.967, 0.249], [7.943, 0.02]] },
].filter(part => part.element);

function playPage(parts) {
  const at = scrollY / innerHeight;
  for (const part of parts) setPart(part, at);
}

// Shows a part as it is at this point. Parts marked smooth glide there over a few frames, as on the original.
function setPart(part, at) {
  if (!part.smooth) return part.element.style.setProperty(part.property, valueAt(part, at));
  part.target = at;
  if (part.now === undefined) part.now = at;
  if (part.gliding) return;
  part.gliding = true;
  requestAnimationFrame(function glide() {
    part.now += (part.target - part.now) * 0.12;
    if (Math.abs(part.target - part.now) < 0.0005) part.now = part.target;
    part.element.style.setProperty(part.property, valueAt(part, part.now));
    if (part.now !== part.target) requestAnimationFrame(glide);
    else part.gliding = false;
  });
}

// The value at a point along the steps. Numbers are blended, other values change at their step.
function valueAt({ value, steps }, at) {
  const next = steps.findIndex(([part]) => part > at);
  if (!value) return String(steps[next < 0 ? steps.length - 1 : Math.max(0, next - 1)][1]);
  if (next <= 0) return fill(value, steps[next < 0 ? steps.length - 1 : 0].slice(1));
  const [a, ...from] = steps[next - 1], [b, ...to] = steps[next], k = (at - a) / (b - a);
  return fill(value, from.map((n, i) => n + (to[i] - n) * k));
}

function fill(value, numbers) {
  let i = 0;
  return value.replace(/#/g, () => Math.round(numbers[i++] * 1000) / 1000);
}

let lastY = scrollY;

function onScroll() {
  const y = scrollY;

  // Changes its look after 880px, and changes back above 780px.
  if (y > 880) element.classList.add('is-scrolled');
  else if (y <= 780) element.classList.remove('is-scrolled');

  if (Math.abs(y - lastY) > 4) lastY = y;

  playPage(pageParts);
}

addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();

// Parts that slide, fade or light up the first time they are scrolled to. Each starts as it waited on the original.
// A part with a line comes in when its top reaches that far down the screen (0.5 is the middle), the rest as soon as they show.
const comingIn = [
  [document.querySelectorAll('.subtitle.subtitle-2')[0], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-3')[0], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelector('.card-title.card-title-card-title-2'), {"opacity":"0","translate":"0px 24px"}, 0.893],
  [document.querySelectorAll('.card-card.card-card-card-card-4')[0], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.card-card.card-card-card-card-4')[1], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.card-card.card-card-card-card-4')[2], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.card-card.card-card-card-card-5')[0], {"opacity":"0","translate":"0px 24px"}, 0.928],
  [document.querySelectorAll('.card-card.card-card-card-card-5')[1], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.card-card.card-card-card-card-5')[2], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.card-card.card-card-card-card-5')[3], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-2')[1], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-3')[1], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-subtitle-4')[0], {"opacity":"0","translate":"0px 24px"}, 0.906],
  [document.querySelectorAll('.subtitle.subtitle-subtitle-4')[1], {"opacity":"0","translate":"0px 24px"}, 0.906],
  [document.querySelectorAll('.card-card.card-card-card-card-6')[0], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.card-card.card-card-card-card-6')[1], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelector('.card-title.card-title-card-title-3'), {"opacity":"0","translate":"0px 24px"}, 0.906],
  [document.querySelectorAll('.subtitle.subtitle-2')[2], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-3')[2], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelector('.sgch-ms.sgch-ms-2'), {"opacity":"0"}, 0.85],
  [document.querySelector('.sgch-ms.sgch-ms-3'), {"opacity":"0"}, 0.85],
  [document.querySelector('.sgch-ms.sgch-ms-4'), {"opacity":"0"}, 0.85],
  [document.querySelector('.sgch-end'), {"opacity":"0"}, 0.85],
  [document.querySelector('.sgch-pulse'), {"opacity":"0.323721","transform":"matrix(0.875983, 0, 0, 0.875983, 0, 0)"}, 0.954],
  [document.querySelectorAll('.subtitle.subtitle-5')[0], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-6')[0], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-subtitle-7')[0], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-subtitle-7')[1], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-5')[1], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-6')[1], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.plan.plan-reveal')[0], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.plan.plan-reveal')[1], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelector('.plan.plan-main'), {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.plan.plan-reveal')[2], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelector('.subtitle.subtitle-subtitle-8'), {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelector('.subtitle.subtitle-subtitle-9'), {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-10')[0], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-10')[1], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-10')[2], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelectorAll('.subtitle.subtitle-10')[3], {"opacity":"0","translate":"0px 24px"}, 0.877],
  [document.querySelectorAll('.subtitle.subtitle-10')[4], {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelector('.ready-grow-title'), {"opacity":"0","translate":"0px 24px"}, 0.85],
  [document.querySelector('.ready-grow-subtitle'), {"opacity":"0","translate":"0px 24px"}, 0.939],
].filter(([element]) => element);

function bringIn(element, from) {
  // Its own transition if it has one, otherwise a gentle one.
  element.style.removeProperty('transition');
  const own = getComputedStyle(element).transitionDuration.split(', ').some(time => parseFloat(time) > 0);
  if (!own) element.style.transition = 'opacity 0.6s ease-out, transform 0.6s ease-out, filter 0.6s ease-out';
  for (const property of Object.keys(from)) element.style.removeProperty(property);
  if (!own) element.addEventListener('transitionend', () => element.style.removeProperty('transition'), { once: true });
}

// A part that waits pushed out of a box that clips it (a letter under a line) never shows by itself, so its box is watched.
const waitingIn = new Map();
const watcher = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    watcher.unobserve(entry.target);
    for (const [element, from] of waitingIn.get(entry.target)) bringIn(element, from);
  }
}, { threshold: 0.1 });

let waitingForLine = [];
function checkLines() {
  waitingForLine = waitingForLine.filter(([element, from, line]) => {
    if (element.getBoundingClientRect().top > line * innerHeight) return true;
    bringIn(element, from);
    return false;
  });
}

for (const [element, from, line] of comingIn) {
  element.style.transition = 'none'; // waits as it is, without easing there
  for (const [property, value] of Object.entries(from)) element.style.setProperty(property, value);
  if (line === undefined) {
    // The nearest box (up to three levels up) that clips it: a letter under a line is watched through that box.
    let box = element;
    for (let up = element.parentElement, i = 0; up && up !== document.body && i < 3; up = up.parentElement, i++) {
      const clip = getComputedStyle(up);
      if (/hidden|clip/.test(clip.overflowX + clip.overflowY)) { box = up; break; }
    }
    if (!waitingIn.has(box)) { waitingIn.set(box, []); watcher.observe(box); }
    waitingIn.get(box).push([element, from]);
  }
  else waitingForLine.push([element, from, line]);
}
if (waitingForLine.length) {
  addEventListener('scroll', checkLines, { passive: true });
  requestAnimationFrame(checkLines);
}
