// Draws the picture of a badge that someone can share: a square with the badge, what it is for and
// the day. Nothing else of yours is in it.
import {signOf} from './badgeSigns.ts';
import {pictureSays} from './numbersView.ts';
import type {Badge} from './badges.ts';

const SIZE = 1080;
const MIDDLE = SIZE / 2;
const TITLE = '"Zilla Slab", Rockwell, Georgia, serif';
const TEXT = '"Public Sans", system-ui, sans-serif';
const BLUE = '#1b3f95';
const GOLD = '#ffd76a';
const SOFT = '#d5e0fb';

function drawSign(pen: CanvasRenderingContext2D, badge: Badge, y: number) {
  const round = (size: number, color: string) => {
    pen.fillStyle = color;
    pen.beginPath();
    pen.arc(MIDDLE, y, size, 0, 2 * Math.PI);
    pen.fill();
  };
  round(214, GOLD);
  round(192, BLUE);
  round(178, '#ffffff');
  const sign = signOf(badge);
  if ('number' in sign) {
    pen.fillStyle = BLUE;
    // the digits of the other font don't stand on one line
    pen.font = `700 184px ${TEXT}`;
    pen.textBaseline = 'middle';
    pen.fillText(sign.number, MIDDLE, y + 8);
    pen.textBaseline = 'alphabetic';
    return;
  }
  const scale = 9;
  pen.save();
  pen.translate(MIDDLE - 12 * scale, y - 12 * scale);
  pen.scale(scale, scale);
  pen.strokeStyle = BLUE;
  pen.lineWidth = 1.6;
  pen.lineJoin = pen.lineCap = 'round';
  pen.stroke(new Path2D(sign.line));
  pen.restore();
}
export async function badgePicture(badge: Badge, total: number): Promise<File> {
  const {title, fact, date, name} = pictureSays(badge, total);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = BLUE;
  pen.fillRect(0, 0, SIZE, SIZE);
  pen.textAlign = 'center';
  drawSign(pen, badge, 340);
  const write = (text: string, y: number, font: string, color: string) => {
    pen.font = font;
    pen.fillStyle = color;
    pen.fillText(text, MIDDLE, y);
  };
  // on one line, so a long title is a bit smaller
  pen.font = `600 92px ${TITLE}`;
  const size = Math.min(92, (92 * 940) / pen.measureText(title).width);
  write(title, 690, `600 ${size}px ${TITLE}`, '#ffffff');
  write(fact, 768, `600 44px ${TEXT}`, '#ffffff');
  write(date, 828, `400 38px ${TEXT}`, SOFT);
  write('Ohio courthouses', SIZE - 62, `600 42px ${TITLE}`, GOLD);
  const picture = await new Promise<Blob | null>(ok => canvas.toBlob(ok, 'image/png'));
  if (!picture) throw new Error('This phone could not make the picture');
  return new File([picture], name, {type: 'image/png'});
}
