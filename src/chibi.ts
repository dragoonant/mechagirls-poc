// Placeholder SD mecha girl, drawn from shapes and split into the same parts the generated art
// will use (back gear, back hair, body, head, weapon arm) so the rig and choreography carry over.
import { Container, Graphics } from 'pixi.js';

export type Weapon = 'sword' | 'shield' | 'gatling' | 'drone' | 'lance' | 'staff';
export interface Look {
  hair: number; hairTip: number; armor: number; trim: number; accent: number;
  weapon: Weapon; choir?: boolean; wings?: boolean;
}
export interface Chibi { view: Container; back: Container; hair: Container; body: Container; head: Container; arm: Container; drones: Graphics[] }

const SKIN = 0xffe4d2, DARK = 0x14161c, STEEL = 0x3a404c;

export function drawChibi(L: Look): Chibi {
  const view = new Container(), back = new Container(), hair = new Graphics(), body = new Container(), head = new Container(), arm = new Container();
  view.addChild(back, hair, body, head, arm);
  const drones: Graphics[] = [];

  // back gear
  const bg = new Graphics();
  if (L.wings) {
    bg.poly([-12, -80, -72, -132, -88, -122, -40, -66]).fill(L.armor);
    bg.poly([-72, -132, -100, -98, -90, -90, -62, -120]).fill(L.trim);
    bg.rect(-98, -112, 9, 50).fill(DARK); bg.rect(-86, -108, 7, 44).fill(DARK);
    bg.poly([-10, -70, -60, -38, -68, -48, -16, -80]).fill(L.trim);
    bg.circle(-54, -110, 4).fill(L.accent);
  } else if (L.choir) {
    bg.poly([-10, -84, -60, -120, -52, -84, -70, -62, -14, -60]).fill(L.trim);
    bg.poly([-14, -80, -46, -104, -42, -82]).fill(L.armor);
  } else {
    bg.roundRect(-36, -86, 24, 36, 5).fill(L.armor); bg.roundRect(-40, -78, 8, 20, 3).fill(L.trim);
    bg.circle(-24, -68, 4).fill(L.accent);
  }
  back.addChild(bg);

  // back hair, pivot at head centre
  hair.position.set(0, -104);
  hair.poly([-30, -12, -40, 38, -54, 80, -32, 70, -22, 86, -8, 50, 6, 20, 10, -10]).fill(L.hair);
  hair.poly([-40, 38, -54, 80, -32, 70, -22, 86, -12, 54]).fill(L.hairTip);

  // legs, skirt, torso
  const b = new Graphics();
  b.roundRect(-16, -36, 13, 32, 4).fill(L.armor); b.roundRect(3, -36, 13, 32, 4).fill(L.armor);
  b.roundRect(-16, -22, 13, 5, 2).fill(L.trim); b.roundRect(3, -22, 13, 5, 2).fill(L.trim);
  b.roundRect(-19, -10, 20, 10, 3).fill(L.trim); b.roundRect(2, -10, 20, 10, 3).fill(L.trim);
  b.poly([-21, -36, 21, -36, 14, -54, -14, -54]).fill(DARK);
  b.poly([8, -36, 21, -36, 15, -52]).fill(L.accent);
  b.roundRect(-15, -78, 30, 28, 7).fill(L.armor);
  b.roundRect(-9, -72, 18, 10, 4).fill(L.trim);
  b.circle(0, -58, 3.5).fill(L.accent);
  b.roundRect(-24, -80, 13, 15, 4).fill(L.trim);
  body.addChild(b);

  // head
  head.position.set(0, -104);
  const h = new Graphics();
  h.circle(0, 0, 32).fill(L.hair);
  h.ellipse(5, 6, 25, 23).fill(SKIN);
  h.poly([-24, -18, 31, -20, 29, -3, 19, -12, 12, 3, 2, -10, -6, 5, -14, -8, -24, 8]).fill(L.hair);
  const eye = L.choir ? 0xc9a24a : 0x2a1b2e;
  h.roundRect(3, 2, 8, 12, 3).fill(eye); h.roundRect(19, 2, 7, 12, 3).fill(eye);
  if (!L.choir) { h.rect(4, 9, 6, 4).fill(L.accent); h.rect(20, 9, 5, 4).fill(L.accent); h.circle(6, 5, 2).fill(0xffffff); h.circle(21, 5, 2).fill(0xffffff); }
  h.rect(11, 20, 6, 1.5).fill(0x9a5b5b);
  if (L.choir) {
    h.ellipse(0, -44, 27, 7).stroke({ width: 4, color: 0xffe9a8 });
    h.ellipse(0, -44, 27, 7).stroke({ width: 9, color: 0xffe9a8, alpha: 0.25 });
  } else {
    h.poly([-12, -28, -22, -58, -4, -32]).fill(L.accent);
    h.poly([14, -30, 20, -60, 27, -28]).fill(L.accent);
    h.roundRect(-32, -8, 11, 19, 4).fill(L.armor); h.circle(-27, 1, 3).fill(L.accent);
  }
  head.addChild(h);

  // weapon arm, pivot at shoulder. Rotation 0 = weapon pointing forward.
  arm.position.set(8, -70);
  const a = new Graphics();
  a.roundRect(-7, -7, 16, 15, 5).fill(L.trim);
  a.roundRect(0, 4, 10, 22, 4).fill(L.armor);
  switch (L.weapon) {
    case 'sword':
      a.rect(-10, 20, 24, 9).fill(DARK);
      a.poly([10, 12, 98, 16, 116, 25, 98, 34, 10, 38]).fill(STEEL);
      a.poly([16, 23, 108, 25, 16, 27]).fill(0x6fe3ff);
      a.circle(20, 25, 6).fill(L.accent); a.circle(20, 25, 3).fill(0xffffff);
      break;
    case 'shield':
      a.roundRect(12, -44, 24, 100, 9).fill(L.armor);
      a.roundRect(16, -38, 16, 88, 6).fill(L.trim);
      a.rect(22, -30, 4, 72).fill(L.accent);
      break;
    case 'gatling':
      a.roundRect(-8, 14, 34, 20, 4).fill(L.trim);
      a.rect(26, 16, 54, 4).fill(DARK); a.rect(26, 22, 54, 4).fill(DARK); a.rect(26, 28, 54, 4).fill(DARK);
      a.rect(72, 14, 6, 20).fill(STEEL); a.circle(4, 24, 4).fill(L.accent);
      break;
    case 'lance':
      a.poly([-24, 21, 96, 16, 134, 25, 96, 34, -24, 29]).fill(L.trim);
      a.poly([96, 20, 126, 25, 96, 30]).fill(L.accent);
      break;
    case 'staff':
      a.rect(6, -56, 5, 100).fill(0xd9b96a);
      a.circle(8, -66, 12).stroke({ width: 4, color: 0xffe9a8 }); a.circle(8, -66, 4).fill(0xffffff);
      break;
    case 'drone':
      a.rect(4, 18, 30, 6).fill(L.trim); a.circle(36, 21, 6).fill(L.accent);
      for (const [x, y] of [[-46, -150], [34, -160]]) {
        const d = new Graphics();
        d.roundRect(-11, -7, 22, 14, 6).fill(L.armor); d.circle(0, 0, 4).fill(L.accent); d.rect(-16, -2, 5, 4).fill(L.trim); d.rect(11, -2, 5, 4).fill(L.trim);
        d.position.set(x, y); view.addChild(d); drones.push(d);
      }
      break;
  }
  arm.addChild(a);
  return { view, back, hair, body, head, arm, drones };
}
