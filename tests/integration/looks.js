// What is wrong with the look of the screen. phone.js uses it in every whole-app test, so a new
// screen is checked as soon as a test opens it.
// It can't judge spacing, colors, or what is drawn on the map. Those need a test of their own.

export const NONE = {top: 0, right: 0, bottom: 0, left: 0};
export const SIDEWAYS = {top: 0, right: 59, bottom: 21, left: 59};
const SIZES = [
  [320, 568, NONE], // the smallest phone
  [390, 760, NONE],
  [844, 390, SIDEWAYS], // with a camera cutout, which only Chrome can pretend to have
];

// Runs in the page. safe: the edges the phone keeps for itself
function problems(safe) {
  const wrong = [];
  const box = e => e.getBoundingClientRect();
  const style = e => getComputedStyle(e);
  const root = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
  const card = root === document.body ? document.querySelector('#card') : null;
  const towns = document.querySelector('.hits:not([hidden])');
  const all = s => [...root.querySelectorAll(s)].filter(e => box(e).width && box(e).height);
  const short = text => text.trim().replace(/\s+/g, ' ').slice(0, 30);
  const name = e =>
    `${e.id ? '#' + e.id : e.tagName.toLowerCase()} “${short(e.innerText ?? e.textContent ?? '')}”`;
  // not innerWidth, which grows when something sticks out on a phone
  const wide = document.documentElement.clientWidth;
  if (innerWidth > wide + 20 || document.documentElement.scrollWidth > wide)
    wrong.push('the page is wider than the screen');

  // where on the screen it can be seen: inside whatever scrolls it, and below a bar that stays
  const page = document.querySelector('main > .bar');
  const inView = e => {
    const seen = {top: safe.top, right: wide, bottom: innerHeight, left: 0};
    if (page && root === document.body && !page.contains(e) && !card?.contains(e))
      seen.top = Math.max(seen.top, box(page).bottom);
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (style(p).overflowY === 'visible') continue;
      const bar = [...p.querySelectorAll('header')].find(
        h => style(h).position === 'sticky' && !h.contains(e),
      );
      seen.top = Math.max(seen.top, box(p).top, bar ? box(bar).bottom : 0);
      seen.bottom = Math.min(seen.bottom, box(p).bottom);
      seen.left = Math.max(seen.left, box(p).left);
      seen.right = Math.min(seen.right, box(p).right);
    }
    return seen;
  };
  const controls = all('button,a[href],input:not([type=file]),select,textarea,summary,label.pick');
  // how solid it looks, with whatever fades the parts around it
  const solid = e => (e ? style(e).opacity * solid(e.parentElement) : 1);
  const off = ':disabled,[aria-disabled=true]';
  for (const e of controls)
    if ((e.matches(off) || e.querySelector(off)) && solid(e) > 0.75)
      wrong.push(`${name(e)} is off, but looks as if it works`);
  // such a tap goes to whatever is behind it, so nothing happens and it looks fine
  for (const e of controls)
    if (!e.matches(off) && style(e).pointerEvents === 'none') wrong.push(`${name(e)} ignores taps`);
  for (const e of controls) {
    // the list goes on behind the card, and the towns to choose from come up over what is below
    if ((card && !card.contains(e)) || (towns && !towns.contains(e))) continue;
    if (e.disabled && e.closest('.zoom')) continue;
    const {left, top, width, height} = box(e);
    const seen = inView(e);
    // far enough in that a round corner is still the button
    const inset = 4 + 0.3 * Math.min(parseFloat(style(e).borderRadius) || 0, height / 2);
    for (const x of [left + inset, left + width / 2, left + width - inset])
      for (const y of [top + inset, top + height / 2, top + height - inset]) {
        if (x <= seen.left || x >= seen.right || y <= seen.top || y >= seen.bottom) continue;
        const hit = document.elementFromPoint(x, y);
        if (hit && !e.contains(hit) && !hit.contains(e) && !hit.closest('label')?.contains(e))
          wrong.push(
            `${name(e)} is covered by ${name(hit.closest('button,a,select,header') ?? hit)}`,
          );
      }
  }
  const sides = (e, left, right) => {
    if (left < safe.left - 0.5 || right > wide - safe.right + 0.5)
      wrong.push(`${name(e)} runs past the side of the screen`);
  };
  for (const e of controls) if (!e.closest('.shots,#pics')) sides(e, box(e).left, box(e).right);

  // every word there is
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walk.nextNode()) {
    const e = walk.currentNode.parentElement;
    if (!walk.currentNode.data.trim() || e.closest('option,script,style,svg,.shots,#pics'))
      continue;
    range.selectNodeContents(walk.currentNode);
    const {left, right, width} = range.getBoundingClientRect();
    if (!width || style(e).visibility === 'hidden') continue;
    let block = e;
    while (style(block).display === 'inline') block = block.parentElement;
    // where spaces are kept, the one a line ends with may stick out, and nobody sees it
    const end = right - (style(block).whiteSpace.startsWith('pre') ? 6 : 0);
    sides(e, left, end);
    if (end > box(block).right + 1) wrong.push(`${name(e)} is cut off`);
  }
  // every choice in a list
  const pen = document.createElement('canvas').getContext('2d');
  for (const e of all('select')) {
    const {fontWeight, fontSize, paddingLeft, paddingRight} = style(e);
    // about as wide as a phone's own font. Each browser here draws a list in a different one
    pen.font = `${fontWeight} ${fontSize} Arial`;
    const arrow = 18; // what a list as wide as its longest choice keeps for it
    const room = e.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) - arrow;
    const cut = [...e.options].map(o => o.text).filter(t => pen.measureText(t).width > room);
    if (cut.length) wrong.push(`#${e.id} cuts off ${cut.length}, such as “${cut[0]}”`);
  }
  // whatever covers the page can be closed from wherever it is scrolled
  for (const over of [card, root].filter(o => o && o !== document.body)) {
    const close = over.querySelector('[aria-label="Close"]');
    if (!close) continue;
    const [x, o] = [box(close), box(over)];
    if (x.top < o.top - 1 || x.bottom > Math.min(o.bottom, innerHeight) + 1)
      wrong.push(`${name(close)} is out of reach`);
  }
  return [...new Set(wrong)];
}

// What is wrong now. Something seen once may only have been on its way, so it looks twice.
export async function look(page, safe = NONE) {
  try {
    const first = await page.evaluate(problems, safe);
    if (!first.length) return [];
    await page.waitForTimeout(150);
    const second = await page.evaluate(problems, safe);
    return first.filter(p => second.includes(p)).slice(0, 8); // enough to see what happened
  } catch (e) {
    // the page was just closed, or is opening again
    if (/closed|destroyed|navigat|detached/i.test(e.message)) return [];
    throw e;
  }
}
export async function keepClear(page, safe) {
  const c = await page.context().newCDPSession(page);
  await c.send('Emulation.setSafeAreaInsetsOverride', {insets: safe});
}
// The screen a test ends on, at every size, with the menu or a card scrolled from top to end.
// It resizes the page, so it goes last. cutout: whether this browser can pretend to have one
export async function lookAround(page, cutout) {
  const wrong = [];
  for (const [width, height, edges] of SIZES) {
    const safe = cutout ? edges : NONE;
    await page.setViewportSize({width, height});
    if (safe !== NONE) await keepClear(page, safe);
    const scroll = by =>
      page.evaluate(by => {
        const e =
          [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('#card');
        if (!e) return false;
        const was = e.scrollTop;
        e.scrollTop += by;
        return e.scrollTop !== was;
      }, by);
    await scroll(-1e6);
    do for (const p of await look(page, safe)) wrong.push(`${width} by ${height}: ${p}`);
    while (await scroll(40));
  }
  return [...new Set(wrong)];
}
